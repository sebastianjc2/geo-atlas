import {
  CONTINENTS,
  COUNTRIES,
  flagUrl,
  getCountriesByContinent,
  loadWorldFeatures,
  pickDistractors,
  shuffle,
} from '../data/geoLoader.js';
import { renderSilhouette } from '../components/SilhouetteCanvas.js';
import { renderQuizSummary } from '../components/QuizSummary.js';
import { normalizeText, matchCountryInput } from '../utils/matching.js';
import {
  compassDirection,
  formatDuration,
  haversineKm,
  proximityPercent,
} from '../utils/geoMath.js';
import { recordCountryAttempt, recordQuizCompletion } from '../store/progress.js';

export function mountSilhouetteView(container, { navigate }) {
  let continent = 'World';
  let style = 'worldle'; // 'worldle' | 'mc'
  let keyHandler = null;
  let timerId = null;

  function cleanup() {
    if (keyHandler) {
      window.removeEventListener('keydown', keyHandler);
      keyHandler = null;
    }
    if (timerId) {
      clearInterval(timerId);
      timerId = null;
    }
  }

  // Only include countries with recognizable polygons (area >= 4000 km2) so silhouettes aren't tiny specks
  function getSilhouettePool(cont) {
    return getCountriesByContinent(cont).filter((c) => c.hasPolygon && c.area >= 4000);
  }

  function renderSetup() {
    cleanup();
    const pool = getSilhouettePool(continent);

    container.innerHTML = `
      <div class="animate-in">
        <div class="quiz-header">
          <div class="quiz-header-left">
            <button type="button" class="btn btn-secondary btn-sm" id="sil-back">&larr; Home</button>
            <h1 class="quiz-title">Country Silhouettes</h1>
          </div>
        </div>

        <div class="card setup-panel">
          <div class="setup-row">
            <div class="setup-label">Region / Continent</div>
            <div class="pill-group" id="sil-continents">
              ${CONTINENTS.map((c) => {
                const cnt = getSilhouettePool(c).length;
                return `<button type="button" class="pill ${continent === c ? 'active' : ''}" data-continent="${c}">${c}<span class="pill-count">${cnt}</span></button>`;
              }).join('')}
            </div>
          </div>

          <div class="setup-row">
            <div class="setup-label">Game Style</div>
            <div class="segmented" id="sil-style">
              <button type="button" class="${style === 'worldle' ? 'active' : ''}" data-style="worldle">Classic Clues (6 Guesses)</button>
              <button type="button" class="${style === 'mc' ? 'active' : ''}" data-style="mc">Quick Multiple Choice (10 Qs)</button>
            </div>
          </div>

          <div class="setup-footer">
            <span style="color:var(--ink-secondary);font-size:0.9rem;">
              ${
                style === 'worldle'
                  ? 'Guess a country from its outline—each guess gives distance (km), compass direction, and proximity %!'
                  : 'Fast-paced 10-round multiple choice recognition of country shapes.'
              }
            </span>
            <button type="button" class="btn btn-primary btn-lg" id="sil-start" ${pool.length < 4 ? 'disabled' : ''}>
              Start Silhouettes &rarr;
            </button>
          </div>
        </div>
      </div>
    `;

    container.querySelector('#sil-back').addEventListener('click', () => navigate('home'));
    container.querySelectorAll('#sil-continents .pill').forEach((btn) => {
      btn.addEventListener('click', () => {
        continent = btn.dataset.continent;
        renderSetup();
      });
    });
    container.querySelectorAll('#sil-style button').forEach((btn) => {
      btn.addEventListener('click', () => {
        style = btn.dataset.style;
        renderSetup();
      });
    });
    container.querySelector('#sil-start').addEventListener('click', () => {
      if (style === 'worldle') startWorldle(pool);
      else startMc(pool);
    });
  }

  async function startWorldle(pool) {
    cleanup();
    const worldFc = await loadWorldFeatures();
    const featById = new Map(worldFc.features.map((f) => [f.id, f]));
    const queue = shuffle(pool);
    let qIdx = 0;

    function playOne() {
      if (qIdx >= queue.length) qIdx = 0;
      const target = queue[qIdx];
      const maxGuesses = 6;
      const guesses = [];
      let done = false;
      let acIdx = -1;

      container.innerHTML = `
        <div class="animate-in">
          <div class="quiz-header">
            <div class="quiz-header-left">
              <button type="button" class="btn btn-secondary btn-sm" id="sil-exit">&larr; Setup</button>
              <h1 class="quiz-title">Silhouette Clues · ${continent}</h1>
            </div>
            <div class="quiz-stats-bar">
              <div class="stat-pill" id="sil-guesses-pill">Guess 0 / ${maxGuesses}</div>
            </div>
          </div>

          <div class="quiz-stage">
            <div class="card" style="padding:22px;display:flex;flex-direction:column;gap:16px;">
              <div class="silhouette-frame" id="sil-canvas"></div>

              <div class="autocomplete-wrap" id="sil-form-wrap">
                <form id="sil-guess-form" style="display:flex;gap:10px;">
                  <input type="text" id="sil-input" class="text-input" autocomplete="off" spellcheck="false" placeholder="Guess a country..." />
                  <button type="submit" class="btn btn-primary" id="sil-submit">Guess</button>
                </form>
                <div class="autocomplete-list" id="sil-ac" style="display:none;"></div>
              </div>

              <div class="guess-history" id="sil-history"></div>

              <div class="feedback-bar neutral" id="sil-feedback">
                <span>Guess the country from its outline (up to 6 tries)</span>
                <div style="display:flex;gap:8px;">
                  <button type="button" class="btn btn-secondary btn-sm" id="sil-giveup">Reveal</button>
                  <button type="button" class="btn btn-primary btn-sm" id="sil-next" style="display:none;">Next Silhouette &rarr;</button>
                </div>
              </div>
            </div>
          </div>
        </div>
      `;

      container.querySelector('#sil-exit').addEventListener('click', renderSetup);
      renderSilhouette(container.querySelector('#sil-canvas'), featById.get(target.id), target);

      const inputEl = container.querySelector('#sil-input');
      const acEl = container.querySelector('#sil-ac');
      const historyEl = container.querySelector('#sil-history');
      const feedbackEl = container.querySelector('#sil-feedback');
      const pillEl = container.querySelector('#sil-guesses-pill');
      const giveUpBtn = container.querySelector('#sil-giveup');
      const nextBtn = container.querySelector('#sil-next');

      let currentSuggestions = [];

      function renderSuggestions() {
        const q = normalizeText(inputEl.value);
        if (!q) {
          acEl.style.display = 'none';
          currentSuggestions = [];
          return;
        }
        const guessedIds = new Set(guesses.map((g) => g.country.id));
        currentSuggestions = COUNTRIES.filter(
          (c) =>
            !guessedIds.has(c.id) &&
            c.aliases.some((a) => normalizeText(a).includes(q))
        ).slice(0, 7);

        if (currentSuggestions.length === 0) {
          acEl.style.display = 'none';
          return;
        }
        acIdx = 0;
        acEl.innerHTML = currentSuggestions
          .map(
            (c, i) => `
          <button type="button" class="autocomplete-item ${i === acIdx ? 'active' : ''}" data-id="${c.id}">
            <img class="flag-img" src="${flagUrl(c.cca2)}" alt="" width="24" height="18" />
            <span>${c.name}</span>
          </button>
        `
          )
          .join('');
        acEl.style.display = 'block';

        acEl.querySelectorAll('.autocomplete-item').forEach((btn) => {
          btn.addEventListener('mousedown', (e) => {
            e.preventDefault();
            const chosen = COUNTRIES.find((c) => c.id === btn.dataset.id);
            if (chosen) submitGuess(chosen);
          });
        });
      }

      function endRound(won) {
        done = true;
        inputEl.disabled = true;
        container.querySelector('#sil-submit').disabled = true;
        acEl.style.display = 'none';
        giveUpBtn.style.display = 'none';
        nextBtn.style.display = 'inline-flex';
        recordCountryAttempt(target.id, 'silhouette', won);
        feedbackEl.className = `feedback-bar ${won ? 'success' : 'danger'}`;
        feedbackEl.querySelector('span').innerHTML = won
          ? `Nailed it in ${guesses.length}/${maxGuesses}! <strong>${target.name}</strong> (Capital: ${target.capital}).`
          : `It was <strong>${target.name}</strong> (${target.continent} · Capital: ${target.capital}).`;
        nextBtn.focus();
      }

      function submitGuess(country) {
        if (done || !country) return;
        if (guesses.some((g) => g.country.id === country.id)) return;

        inputEl.value = '';
        acEl.style.display = 'none';

        const isWin = country.id === target.id;
        const dist = isWin ? 0 : haversineKm(country.latlng, target.latlng);
        const dir = isWin ? { arrow: '★', label: 'HERE' } : compassDirection(country.latlng, target.latlng);
        const prox = isWin ? 100 : proximityPercent(dist);

        guesses.push({ country, dist, dir, prox, isWin });
        pillEl.textContent = `Guess ${guesses.length} / ${maxGuesses}`;

        historyEl.innerHTML = guesses
          .map(
            (g) => `
          <div class="guess-row ${g.isWin ? 'win' : ''}">
            <div style="display:flex;align-items:center;gap:10px;font-weight:600;">
              <img class="flag-img" src="${flagUrl(g.country.cca2)}" alt="" width="24" height="18" />
              <span>${g.country.name}</span>
            </div>
            <span class="mono">${g.isWin ? '0 km' : `${g.dist.toLocaleString()} km`}</span>
            <span class="badge ${g.isWin ? 'badge-success' : 'badge-accent'}">${g.dir.arrow} ${g.dir.label}</span>
            <span class="mono" style="font-weight:700;">${g.prox}%</span>
          </div>
        `
          )
          .join('');

        if (isWin) endRound(true);
        else if (guesses.length >= maxGuesses) endRound(false);
        else inputEl.focus();
      }

      inputEl.addEventListener('input', renderSuggestions);
      inputEl.addEventListener('keydown', (e) => {
        if (acEl.style.display === 'block' && currentSuggestions.length > 0) {
          if (e.key === 'ArrowDown') {
            e.preventDefault();
            acIdx = (acIdx + 1) % currentSuggestions.length;
            acEl.querySelectorAll('.autocomplete-item').forEach((el, i) => el.classList.toggle('active', i === acIdx));
          } else if (e.key === 'ArrowUp') {
            e.preventDefault();
            acIdx = (acIdx - 1 + currentSuggestions.length) % currentSuggestions.length;
            acEl.querySelectorAll('.autocomplete-item').forEach((el, i) => el.classList.toggle('active', i === acIdx));
          }
        }
      });

      container.querySelector('#sil-guess-form').addEventListener('submit', (e) => {
        e.preventDefault();
        if (done) return;
        const matched =
          matchCountryInput(inputEl.value, COUNTRIES, true) ||
          (currentSuggestions[acIdx] || currentSuggestions[0]);
        if (matched) submitGuess(matched);
      });

      giveUpBtn.addEventListener('click', () => endRound(false));
      nextBtn.addEventListener('click', () => {
        qIdx += 1;
        playOne();
      });

      inputEl.focus();
    }

    playOne();
  }

  async function startMc(pool) {
    cleanup();
    const worldFc = await loadWorldFeatures();
    const featById = new Map(worldFc.features.map((f) => [f.id, f]));
    const queue = shuffle(pool).slice(0, Math.min(10, pool.length));
    const distractorPool = pool.length >= 6 ? pool : getSilhouettePool('World');

    let idx = 0;
    let score = 0;
    const missed = [];
    const startTime = Date.now();
    let elapsedSec = 0;
    let answered = false;

    function renderQ() {
      if (idx >= queue.length) {
        cleanup();
        recordQuizCompletion();
        const dur = Math.round((Date.now() - startTime) / 1000);
        renderQuizSummary(container, {
          title: `Country Silhouettes · ${continent}`,
          score,
          total: queue.length,
          durationSec: dur,
          missed: missed.map((c) => ({
            name: c.name,
            detail: `${c.continent} · Capital: ${c.capital}`,
            cca2: c.cca2,
          })),
          onPlayAgain: () => startMc(pool),
          onPracticeMissed: missed.length > 0 ? () => startMc(missed) : null,
          onHome: () => navigate('home'),
        });
        return;
      }

      answered = false;
      const target = queue[idx];
      const options = shuffle([target, ...pickDistractors(target, distractorPool, 3)]);

      container.innerHTML = `
        <div class="animate-in">
          <div class="quiz-header">
            <div class="quiz-header-left">
              <button type="button" class="btn btn-secondary btn-sm" id="sil-exit">&larr; Setup</button>
              <h1 class="quiz-title">Silhouettes · ${continent}</h1>
            </div>
            <div class="quiz-stats-bar">
              <div class="stat-pill"><span class="lbl">Q</span> ${idx + 1}/${queue.length}</div>
              <div class="stat-pill"><span class="lbl">Score</span> ${score}</div>
              <div class="stat-pill" id="sil-timer">${formatDuration(elapsedSec)}</div>
            </div>
          </div>

          <div class="quiz-stage">
            <div class="progress-track">
              <div class="progress-fill" style="width:${Math.round((idx / queue.length) * 100)}%"></div>
            </div>
            <div class="card" style="padding:22px;">
              <div class="silhouette-frame" id="sil-mc-canvas"></div>
            </div>
            <div class="options-grid" id="sil-mc-opts">
              ${options
                .map(
                  (o, i) => `
                <button type="button" class="option-btn" data-id="${o.id}">
                  <span class="option-key">${i + 1}</span>
                  <span>${o.name}</span>
                </button>
              `
                )
                .join('')}
            </div>
            <div class="feedback-bar neutral" id="sil-mc-fb">
              <span>Which country matches this silhouette? (Keys 1–4)</span>
              <button type="button" class="btn btn-primary btn-sm" id="sil-mc-next" style="display:none;">Next &rarr;</button>
            </div>
          </div>
        </div>
      `;

      container.querySelector('#sil-exit').addEventListener('click', renderSetup);
      renderSilhouette(container.querySelector('#sil-mc-canvas'), featById.get(target.id), target);

      const btns = [...container.querySelectorAll('#sil-mc-opts .option-btn')];
      const fb = container.querySelector('#sil-mc-fb');
      const nextBtn = container.querySelector('#sil-mc-next');

      function advance() {
        idx += 1;
        renderQ();
      }
      nextBtn.addEventListener('click', advance);

      function choose(btn) {
        if (answered || !btn) return;
        answered = true;
        const ok = btn.dataset.id === target.id;
        recordCountryAttempt(target.id, 'silhouette', ok);
        if (ok) score += 1;
        else missed.push(target);

        btns.forEach((b) => {
          b.disabled = true;
          if (b.dataset.id === target.id) b.classList.add('correct');
          else if (b === btn && !ok) b.classList.add('wrong');
        });
        fb.className = `feedback-bar ${ok ? 'success' : 'danger'}`;
        fb.querySelector('span').innerHTML = ok
          ? `Spot on! That's <strong>${target.name}</strong>.`
          : `That silhouette belongs to <strong>${target.name}</strong> (${target.continent}).`;
        nextBtn.textContent = idx + 1 === queue.length ? 'See Summary' : 'Next →';
        nextBtn.style.display = 'inline-flex';
        nextBtn.focus();
      }

      btns.forEach((b) => b.addEventListener('click', () => choose(b)));
      if (keyHandler) window.removeEventListener('keydown', keyHandler);
      keyHandler = (e) => {
        if (!answered && ['1', '2', '3', '4'].includes(e.key)) choose(btns[Number(e.key) - 1]);
        else if (answered && (e.key === 'Enter' || e.key === ' ')) {
          e.preventDefault();
          advance();
        }
      };
      window.addEventListener('keydown', keyHandler);
    }

    timerId = setInterval(() => {
      elapsedSec = Math.floor((Date.now() - startTime) / 1000);
      const el = container.querySelector('#sil-timer');
      if (el) el.textContent = formatDuration(elapsedSec);
    }, 500);

    renderQ();
  }

  renderSetup();
  return cleanup;
}
