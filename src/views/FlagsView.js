import {
  CONTINENTS,
  COUNTRIES,
  flagUrl,
  getCountriesByContinent,
  pickDistractors,
  shuffle,
} from '../data/geoLoader.js';
import { matchesCandidateList } from '../utils/matching.js';
import { formatDuration } from '../utils/geoMath.js';
import {
  getWeakSpots,
  recordCountryAttempt,
  recordQuizCompletion,
} from '../store/progress.js';
import { renderQuizSummary } from '../components/QuizSummary.js';

export function mountFlagsView(container, { navigate, params = {} }) {
  let continent = params.weak ? 'Weak Spots' : 'World';
  let mode = 'flag-to-country'; // 'flag-to-country' | 'country-to-flag' | 'type'
  let roundSize = 15;

  let cleanupTimer = null;
  let cleanupKeys = null;

  function clearRuntime() {
    if (cleanupTimer) {
      clearInterval(cleanupTimer);
      cleanupTimer = null;
    }
    if (cleanupKeys) {
      window.removeEventListener('keydown', cleanupKeys);
      cleanupKeys = null;
    }
  }

  function getPool() {
    if (continent === 'Weak Spots') return getWeakSpots('World').map((w) => w.country);
    return getCountriesByContinent(continent);
  }

  function renderSetup() {
    clearRuntime();
    const weakCount = getWeakSpots('World').length;
    const pool = getPool();

    container.innerHTML = `
      <div class="animate-in">
        <div class="quiz-header">
          <div class="quiz-header-left">
            <button type="button" class="btn btn-secondary btn-sm" id="flag-back">&larr; Home</button>
            <h1 class="quiz-title">World Flags Quiz</h1>
          </div>
        </div>

        <div class="card setup-panel">
          <div class="setup-row">
            <div class="setup-label">Region / Continent</div>
            <div class="pill-group" id="flag-continents">
              ${CONTINENTS.map((c) => {
                const cnt = getCountriesByContinent(c).length;
                return `<button type="button" class="pill ${continent === c ? 'active' : ''}" data-continent="${c}">${c}<span class="pill-count">${cnt}</span></button>`;
              }).join('')}
              ${
                weakCount > 0
                  ? `<button type="button" class="pill ${continent === 'Weak Spots' ? 'active' : ''}" data-continent="Weak Spots">Weak Spots<span class="pill-count">${weakCount}</span></button>`
                  : ''
              }
            </div>
          </div>

          <div class="setup-row">
            <div class="setup-label">Quiz Mode</div>
            <div class="segmented" id="flag-mode">
              <button type="button" class="${mode === 'flag-to-country' ? 'active' : ''}" data-mode="flag-to-country">Flag &rarr; Country</button>
              <button type="button" class="${mode === 'country-to-flag' ? 'active' : ''}" data-mode="country-to-flag">Country &rarr; Flag</button>
              <button type="button" class="${mode === 'type' ? 'active' : ''}" data-mode="type">Flag &rarr; Type Name</button>
            </div>
          </div>

          <div class="setup-row">
            <div class="setup-label">Number of Questions</div>
            <div class="pill-group" id="flag-size">
              ${[10, 15, 25, 'All']
                .map(
                  (sz) =>
                    `<button type="button" class="pill ${roundSize === sz ? 'active' : ''}" data-size="${sz}">${sz === 'All' ? `All (${pool.length})` : sz}</button>`
                )
                .join('')}
            </div>
          </div>

          <div class="setup-footer">
            <span style="color:var(--ink-secondary);font-size:0.9rem;">
              All 197 flags render as crisp vector SVGs—press <kbd class="mono">1</kbd>–<kbd class="mono">4</kbd> for quick picks.
            </span>
            <button type="button" class="btn btn-primary btn-lg" id="flag-start" ${pool.length === 0 ? 'disabled' : ''}>
              Start Flags Quiz &rarr;
            </button>
          </div>
        </div>
      </div>
    `;

    container.querySelector('#flag-back').addEventListener('click', () => navigate('home'));
    container.querySelectorAll('#flag-continents .pill').forEach((btn) => {
      btn.addEventListener('click', () => {
        continent = btn.dataset.continent;
        renderSetup();
      });
    });
    container.querySelectorAll('#flag-mode button').forEach((btn) => {
      btn.addEventListener('click', () => {
        mode = btn.dataset.mode;
        renderSetup();
      });
    });
    container.querySelectorAll('#flag-size .pill').forEach((btn) => {
      btn.addEventListener('click', () => {
        roundSize = btn.dataset.size === 'All' ? 'All' : Number(btn.dataset.size);
        renderSetup();
      });
    });
    container.querySelector('#flag-start').addEventListener('click', () => startQuiz(pool));
  }

  function startQuiz(customPool) {
    clearRuntime();
    const shuffled = shuffle(customPool);
    const limit = roundSize === 'All' ? shuffled.length : Math.min(roundSize, shuffled.length);
    const queue = shuffled.slice(0, limit);
    const dPool = continent === 'Weak Spots' ? COUNTRIES : getCountriesByContinent(continent);
    const fullDistractorPool = dPool.length >= 6 ? dPool : COUNTRIES;

    let idx = 0;
    let score = 0;
    const missed = [];
    const startTime = Date.now();
    let elapsedSec = 0;
    let answered = false;

    function renderQuestion() {
      if (idx >= queue.length) {
        clearRuntime();
        recordQuizCompletion();
        const dur = Math.round((Date.now() - startTime) / 1000);
        renderQuizSummary(container, {
          title: `Flags · ${continent}`,
          score,
          total: queue.length,
          durationSec: dur,
          missed: missed.map((c) => ({
            name: c.name,
            detail: `${c.continent} · Capital: ${c.capital}`,
            cca2: c.cca2,
          })),
          onPlayAgain: () => startQuiz(customPool),
          onPracticeMissed: missed.length > 0 ? () => startQuiz(missed) : null,
          onHome: () => navigate('home'),
        });
        return;
      }

      answered = false;
      const country = queue[idx];
      const distractors = pickDistractors(country, fullDistractorPool, 3);
      const options = shuffle([country, ...distractors]);
      const pct = Math.round((idx / queue.length) * 100);

      container.innerHTML = `
        <div class="animate-in">
          <div class="quiz-header">
            <div class="quiz-header-left">
              <button type="button" class="btn btn-secondary btn-sm" id="flag-exit">&larr; Setup</button>
              <h1 class="quiz-title">Flags · ${continent}</h1>
            </div>
            <div class="quiz-stats-bar">
              <div class="stat-pill"><span class="lbl">Q</span> ${idx + 1}/${queue.length}</div>
              <div class="stat-pill"><span class="lbl">Score</span> ${score}</div>
              <div class="stat-pill" id="flag-timer">${formatDuration(elapsedSec)}</div>
            </div>
          </div>

          <div class="quiz-stage">
            <div class="progress-track">
              <div class="progress-fill" style="width:${pct}%"></div>
            </div>

            <div class="card prompt-card">
              <div class="prompt-kicker">
                ${
                  mode === 'country-to-flag'
                    ? 'Select the flag of this country'
                    : 'Which country does this flag belong to?'
                }
              </div>
              ${
                mode === 'country-to-flag'
                  ? `<div class="prompt-subject">${country.name}</div>
                     <span class="badge badge-neutral">${country.continent} · Capital: ${country.capital}</span>`
                  : `<img class="prompt-flag-large" src="${flagUrl(country.cca2)}" alt="Country flag to identify" />`
              }
            </div>

            ${
              mode === 'type'
                ? `
              <form id="flag-type-form" style="display:flex;gap:10px;">
                <input type="text" id="flag-type-input" class="text-input" autocomplete="off" spellcheck="false" placeholder="Type country name (e.g. Brazil, UK, South Korea)..." />
                <button type="submit" class="btn btn-primary" id="flag-submit-btn">Check</button>
              </form>
            `
                : `
              <div class="options-grid ${mode === 'country-to-flag' ? 'flag-options' : ''}" id="flag-options">
                ${options
                  .map(
                    (opt, i) => `
                  <button type="button" class="option-btn" data-id="${opt.id}">
                    <span class="option-key">${i + 1}</span>
                    ${
                      mode === 'country-to-flag'
                        ? `<img class="option-flag-img" src="${flagUrl(opt.cca2)}" alt="Flag option ${i + 1}" />`
                        : `<span>${opt.name}</span>`
                    }
                  </button>
                `
                  )
                  .join('')}
              </div>
            `
            }

            <div class="feedback-bar neutral" id="flag-feedback">
              <span>${mode === 'type' ? 'Type the country name and press Enter' : 'Choose the correct option (keys 1–4)'}</span>
              <button type="button" class="btn btn-primary btn-sm" id="flag-next" style="display:none;">
                ${idx + 1 === queue.length ? 'See Summary' : 'Next &rarr;'}
              </button>
            </div>
          </div>
        </div>
      `;

      container.querySelector('#flag-exit').addEventListener('click', renderSetup);
      const feedbackEl = container.querySelector('#flag-feedback');
      const nextBtn = container.querySelector('#flag-next');

      function advance() {
        idx += 1;
        renderQuestion();
      }
      nextBtn.addEventListener('click', advance);

      function showResult(isCorrect) {
        answered = true;
        recordCountryAttempt(country.id, 'flags', isCorrect);
        if (isCorrect) score += 1;
        else missed.push(country);

        feedbackEl.className = `feedback-bar ${isCorrect ? 'success' : 'danger'}`;
        feedbackEl.querySelector('span').innerHTML = isCorrect
          ? `Correct! That's <strong>${country.name}</strong> (Capital: ${country.capital}).`
          : `That flag belongs to <strong>${country.name}</strong> (${country.continent}).`;
        nextBtn.style.display = 'inline-flex';
        nextBtn.focus();
      }

      if (mode === 'type') {
        const input = container.querySelector('#flag-type-input');
        const form = container.querySelector('#flag-type-form');
        const submitBtn = container.querySelector('#flag-submit-btn');
        input.focus();

        form.addEventListener('submit', (e) => {
          e.preventDefault();
          if (answered) {
            advance();
            return;
          }
          const isCorrect = matchesCandidateList(input.value, country.aliases, true);
          input.disabled = true;
          submitBtn.disabled = true;
          showResult(isCorrect);
        });

        if (cleanupKeys) window.removeEventListener('keydown', cleanupKeys);
        cleanupKeys = (e) => {
          if (answered && e.key === 'Enter') {
            e.preventDefault();
            advance();
          }
        };
        window.addEventListener('keydown', cleanupKeys);
      } else {
        const btns = [...container.querySelectorAll('#flag-options .option-btn')];
        function choose(btn) {
          if (answered || !btn) return;
          const isCorrect = btn.dataset.id === country.id;
          btns.forEach((b) => {
            b.disabled = true;
            if (b.dataset.id === country.id) b.classList.add('correct');
            else if (b === btn && !isCorrect) b.classList.add('wrong');
          });
          showResult(isCorrect);
        }
        btns.forEach((btn) => btn.addEventListener('click', () => choose(btn)));

        if (cleanupKeys) window.removeEventListener('keydown', cleanupKeys);
        cleanupKeys = (e) => {
          if (!answered && ['1', '2', '3', '4'].includes(e.key)) {
            choose(btns[Number(e.key) - 1]);
          } else if (answered && (e.key === 'Enter' || e.key === ' ')) {
            e.preventDefault();
            advance();
          }
        };
        window.addEventListener('keydown', cleanupKeys);
      }
    }

    cleanupTimer = setInterval(() => {
      elapsedSec = Math.floor((Date.now() - startTime) / 1000);
      const el = container.querySelector('#flag-timer');
      if (el) el.textContent = formatDuration(elapsedSec);
    }, 500);

    renderQuestion();
  }

  renderSetup();
  return clearRuntime;
}
