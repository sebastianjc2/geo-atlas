import {
  CONTINENTS,
  COUNTRY_BY_ID,
  getCountriesByContinent,
  loadWorldFeatures,
  pickDistractors,
  shuffle,
} from '../data/geoLoader.js';
import { createInteractiveMap } from '../components/InteractiveMap.js';
import { renderQuizSummary } from '../components/QuizSummary.js';
import { matchCountryInput, matchesCandidateList } from '../utils/matching.js';
import { formatDuration } from '../utils/geoMath.js';
import { recordCountryAttempt, recordQuizCompletion } from '../store/progress.js';

export function mountNamingView(container, { navigate }) {
  let continent = 'Europe';
  let subMode = 'fillin'; // 'fillin' | 'highlight-type' | 'highlight-mc'
  let roundSize = 20;

  let activeMap = null;
  let timerId = null;
  let keyHandler = null;

  function cleanup() {
    if (activeMap) {
      activeMap.destroy();
      activeMap = null;
    }
    if (timerId) {
      clearInterval(timerId);
      timerId = null;
    }
    if (keyHandler) {
      window.removeEventListener('keydown', keyHandler);
      keyHandler = null;
    }
  }

  function renderSetup() {
    cleanup();
    const pool = getCountriesByContinent(continent);

    container.innerHTML = `
      <div class="animate-in">
        <div class="quiz-header">
          <div class="quiz-header-left">
            <button type="button" class="btn btn-secondary btn-sm" id="name-back">&larr; Home</button>
            <h1 class="quiz-title">Naming Countries</h1>
          </div>
        </div>

        <div class="card setup-panel">
          <div class="setup-row">
            <div class="setup-label">Region / Continent</div>
            <div class="pill-group" id="name-continents">
              ${CONTINENTS.map((c) => {
                const cnt = getCountriesByContinent(c).length;
                return `<button type="button" class="pill ${continent === c ? 'active' : ''}" data-continent="${c}">${c}<span class="pill-count">${cnt}</span></button>`;
              }).join('')}
            </div>
          </div>

          <div class="setup-row">
            <div class="setup-label">Quiz Format</div>
            <div class="segmented" id="name-mode">
              <button type="button" class="${subMode === 'fillin' ? 'active' : ''}" data-mode="fillin">Map Fill-In (Name All)</button>
              <button type="button" class="${subMode === 'highlight-type' ? 'active' : ''}" data-mode="highlight-type">Name Highlighted (Type)</button>
              <button type="button" class="${subMode === 'highlight-mc' ? 'active' : ''}" data-mode="highlight-mc">Name Highlighted (MC)</button>
            </div>
          </div>

          ${
            subMode !== 'fillin'
              ? `
            <div class="setup-row">
              <div class="setup-label">Questions</div>
              <div class="pill-group" id="name-size">
                ${[15, 25, 'All']
                  .map(
                    (sz) =>
                      `<button type="button" class="pill ${roundSize === sz ? 'active' : ''}" data-size="${sz}">${sz === 'All' ? `All (${pool.length})` : sz}</button>`
                  )
                  .join('')}
              </div>
            </div>
          `
              : ''
          }

          <div class="setup-footer">
            <span style="color:var(--ink-secondary);font-size:0.9rem;">
              ${
                subMode === 'fillin'
                  ? 'Type countries in any order—common aliases like USA, UK, DRC, Ivory Coast, and Czechia match automatically!'
                  : 'A country lights up in blue on the map—identify it by name.'
              }
            </span>
            <button type="button" class="btn btn-primary btn-lg" id="name-start">Start Naming Quiz &rarr;</button>
          </div>
        </div>
      </div>
    `;

    container.querySelector('#name-back').addEventListener('click', () => navigate('home'));
    container.querySelectorAll('#name-continents .pill').forEach((btn) => {
      btn.addEventListener('click', () => {
        continent = btn.dataset.continent;
        renderSetup();
      });
    });
    container.querySelectorAll('#name-mode button').forEach((btn) => {
      btn.addEventListener('click', () => {
        subMode = btn.dataset.mode;
        renderSetup();
      });
    });
    container.querySelectorAll('#name-size .pill').forEach((btn) => {
      btn.addEventListener('click', () => {
        roundSize = btn.dataset.size === 'All' ? 'All' : Number(btn.dataset.size);
        renderSetup();
      });
    });
    container.querySelector('#name-start').addEventListener('click', () => {
      if (subMode === 'fillin') startFillIn(pool);
      else startHighlight(pool);
    });
  }

  async function startFillIn(pool) {
    cleanup();
    const targetIds = new Set(pool.map((c) => c.id));
    const found = new Set();
    let ended = false;
    const startTime = Date.now();

    container.innerHTML = `
      <div class="animate-in">
        <div class="quiz-header">
          <div class="quiz-header-left">
            <button type="button" class="btn btn-secondary btn-sm" id="name-exit">&larr; Setup</button>
            <h1 class="quiz-title">Name Every Country · ${continent}</h1>
          </div>
          <div class="quiz-stats-bar">
            <div class="stat-pill" id="fill-count">0 / ${pool.length}</div>
            <div class="stat-pill" id="fill-timer">00:00</div>
          </div>
        </div>

        <div class="fillin-bar">
          <div class="fillin-input-wrap">
            <input type="text" id="fill-input" class="text-input" autocomplete="off" spellcheck="false" placeholder="Type any country name (auto-matches as you type)..." />
          </div>
          <button type="button" class="btn btn-secondary" id="fill-giveup">Give Up &amp; Reveal</button>
          <button type="button" class="btn btn-primary" id="fill-again" style="display:none;">Play Again</button>
        </div>

        <div id="fill-map-host"></div>

        <div class="card checklist-panel">
          <div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:8px;">
            <span class="setup-label">Countries (${pool.length})</span>
            <span id="fill-status" style="font-size:0.86rem;color:var(--ink-secondary);">Type a country name above to light up the map</span>
          </div>
          <div class="checklist-grid" id="fill-checklist"></div>
        </div>
      </div>
    `;

    container.querySelector('#name-exit').addEventListener('click', renderSetup);
    const worldFc = await loadWorldFeatures();
    if (!container.querySelector('#fill-map-host')) return;

    const inputEl = container.querySelector('#fill-input');
    const countEl = container.querySelector('#fill-count');
    const timerEl = container.querySelector('#fill-timer');
    const statusEl = container.querySelector('#fill-status');
    const checklistEl = container.querySelector('#fill-checklist');
    const giveUpBtn = container.querySelector('#fill-giveup');
    const againBtn = container.querySelector('#fill-again');

    const dots = pool
      .filter((c) => c.needsDot)
      .map((c) => ({ id: c.id, name: c.name, coords: [c.latlng[1], c.latlng[0]] }));

    activeMap = createInteractiveMap(container.querySelector('#fill-map-host'), {
      featureCollection: worldFc,
      mode: 'world',
      continent,
      targetIds,
      dots,
      showHoverNames: (id) => (found.has(id) || ended ? COUNTRY_BY_ID.get(id)?.name || null : null),
    });

    function renderChecklist() {
      checklistEl.innerHTML = pool
        .map((c) => {
          if (found.has(c.id)) {
            return `<div class="checklist-item found"><span>${c.name}</span><span>&#10003;</span></div>`;
          }
          if (ended) {
            return `<div class="checklist-item missed"><span>${c.name}</span><span>&times;</span></div>`;
          }
          return `<div class="checklist-item"><span>${c.subregion.split(' ')[0]} · &bull;&bull;&bull;</span></div>`;
        })
        .join('');
    }

    function finish(won) {
      ended = true;
      if (timerId) {
        clearInterval(timerId);
        timerId = null;
      }
      inputEl.disabled = true;
      giveUpBtn.style.display = 'none';
      againBtn.style.display = 'inline-flex';
      recordQuizCompletion();
      for (const c of pool) {
        if (!found.has(c.id)) {
          activeMap.setFeatureState(c.id, 'wrong');
          recordCountryAttempt(c.id, 'naming', false);
        }
      }
      const dur = Math.round((Date.now() - startTime) / 1000);
      statusEl.textContent = won
        ? `Incredible! All ${pool.length} countries named in ${formatDuration(dur)}!`
        : `Named ${found.size} of ${pool.length} (${Math.round((found.size / pool.length) * 100)}%). Missed countries highlighted in terracotta.`;
      renderChecklist();
    }

    inputEl.addEventListener('input', () => {
      if (ended) return;
      const remaining = pool.filter((c) => !found.has(c.id));
      const matched = matchCountryInput(inputEl.value, remaining, false);
      if (matched) {
        found.add(matched.id);
        recordCountryAttempt(matched.id, 'naming', true);
        activeMap.setFeatureState(matched.id, 'correct');
        inputEl.value = '';
        countEl.textContent = `${found.size} / ${pool.length}`;
        statusEl.textContent = `Found ${matched.name}!`;
        renderChecklist();
        if (found.size === pool.length) finish(true);
      }
    });

    giveUpBtn.addEventListener('click', () => finish(false));
    againBtn.addEventListener('click', () => startFillIn(pool));

    timerId = setInterval(() => {
      timerEl.textContent = formatDuration(Math.floor((Date.now() - startTime) / 1000));
    }, 500);

    renderChecklist();
    inputEl.focus();
  }

  async function startHighlight(pool) {
    cleanup();
    const shuffled = shuffle(pool);
    const limit = roundSize === 'All' ? shuffled.length : Math.min(roundSize, shuffled.length);
    const queue = shuffled.slice(0, limit);
    const targetIds = new Set(pool.map((c) => c.id));
    const distractorPool = pool.length >= 6 ? pool : getCountriesByContinent('World');

    container.innerHTML = `
      <div class="animate-in">
        <div class="quiz-header">
          <div class="quiz-header-left">
            <button type="button" class="btn btn-secondary btn-sm" id="hl-exit">&larr; Setup</button>
            <h1 class="quiz-title">Name Highlighted · ${continent}</h1>
          </div>
          <div class="quiz-stats-bar">
            <div class="stat-pill" id="hl-progress">1 / ${queue.length}</div>
            <div class="stat-pill" id="hl-score">Score 0</div>
            <div class="stat-pill" id="hl-timer">00:00</div>
          </div>
        </div>

        <div id="hl-map-host" style="margin-bottom:16px;"></div>

        <div class="quiz-stage" style="max-width:100%;">
          <div id="hl-answer-area"></div>
          <div class="feedback-bar neutral" id="hl-feedback">
            <span>Identify the country highlighted in maritime blue on the map</span>
            <button type="button" class="btn btn-primary btn-sm" id="hl-next" style="display:none;">Next &rarr;</button>
          </div>
        </div>
      </div>
    `;

    container.querySelector('#hl-exit').addEventListener('click', renderSetup);
    const worldFc = await loadWorldFeatures();
    if (!container.querySelector('#hl-map-host')) return;

    const dots = pool
      .filter((c) => c.needsDot)
      .map((c) => ({ id: c.id, name: c.name, coords: [c.latlng[1], c.latlng[0]] }));

    activeMap = createInteractiveMap(container.querySelector('#hl-map-host'), {
      featureCollection: worldFc,
      mode: 'world',
      continent,
      targetIds,
      dots,
      showHoverNames: false,
    });

    let idx = 0;
    let score = 0;
    let answered = false;
    const missed = [];
    const startTime = Date.now();

    const progressEl = container.querySelector('#hl-progress');
    const scoreEl = container.querySelector('#hl-score');
    const timerEl = container.querySelector('#hl-timer');
    const answerArea = container.querySelector('#hl-answer-area');
    const feedbackEl = container.querySelector('#hl-feedback');
    const nextBtn = container.querySelector('#hl-next');

    function advance() {
      idx += 1;
      renderStep();
    }
    nextBtn.addEventListener('click', advance);

    function renderStep() {
      if (idx >= queue.length) {
        cleanup();
        recordQuizCompletion();
        const dur = Math.round((Date.now() - startTime) / 1000);
        renderQuizSummary(container, {
          title: `Name Highlighted · ${continent}`,
          score,
          total: queue.length,
          durationSec: dur,
          missed: missed.map((c) => ({
            name: c.name,
            detail: `Capital: ${c.capital}`,
            cca2: c.cca2,
          })),
          onPlayAgain: () => startHighlight(pool),
          onPracticeMissed: missed.length > 0 ? () => startHighlight(missed) : null,
          onHome: () => navigate('home'),
        });
        return;
      }

      answered = false;
      const target = queue[idx];
      progressEl.textContent = `${idx + 1} / ${queue.length}`;
      scoreEl.textContent = `Score ${score}`;
      feedbackEl.className = 'feedback-bar neutral';
      feedbackEl.querySelector('span').textContent =
        subMode === 'highlight-mc'
          ? 'Which country is highlighted in blue? (Press 1–4)'
          : 'Type the highlighted country name and press Enter';
      nextBtn.style.display = 'none';

      activeMap.clearAllStates();
      activeMap.setFeatureState(target.id, 'active');
      if (target.needsDot) activeMap.setBeacon(target.id);
      activeMap.focusOn(target.id, continent === 'World' ? 2.6 : 1.9);

      function finishStep(isCorrect) {
        answered = true;
        recordCountryAttempt(target.id, 'naming', isCorrect);
        if (isCorrect) {
          score += 1;
          activeMap.setFeatureState(target.id, 'correct');
        } else {
          missed.push(target);
          activeMap.setFeatureState(target.id, 'wrong');
        }
        scoreEl.textContent = `Score ${score}`;
        feedbackEl.className = `feedback-bar ${isCorrect ? 'success' : 'danger'}`;
        feedbackEl.querySelector('span').innerHTML = isCorrect
          ? `Correct! That's <strong>${target.name}</strong> (Capital: ${target.capital}).`
          : `That highlighted country is <strong>${target.name}</strong> (Capital: ${target.capital}).`;
        nextBtn.textContent = idx + 1 === queue.length ? 'See Summary' : 'Next →';
        nextBtn.style.display = 'inline-flex';
        nextBtn.focus();
      }

      if (keyHandler) window.removeEventListener('keydown', keyHandler);

      if (subMode === 'highlight-mc') {
        const opts = shuffle([target, ...pickDistractors(target, distractorPool, 3)]);
        answerArea.innerHTML = `
          <div class="options-grid" id="hl-opts">
            ${opts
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
        `;
        const btns = [...answerArea.querySelectorAll('.option-btn')];
        function pick(btn) {
          if (answered || !btn) return;
          const ok = btn.dataset.id === target.id;
          btns.forEach((b) => {
            b.disabled = true;
            if (b.dataset.id === target.id) b.classList.add('correct');
            else if (b === btn && !ok) b.classList.add('wrong');
          });
          finishStep(ok);
        }
        btns.forEach((b) => b.addEventListener('click', () => pick(b)));
        keyHandler = (e) => {
          if (!answered && ['1', '2', '3', '4'].includes(e.key)) pick(btns[Number(e.key) - 1]);
          else if (answered && (e.key === 'Enter' || e.key === ' ')) {
            e.preventDefault();
            advance();
          }
        };
        window.addEventListener('keydown', keyHandler);
      } else {
        answerArea.innerHTML = `
          <form id="hl-form" style="display:flex;gap:10px;">
            <input type="text" id="hl-input" class="text-input" autocomplete="off" spellcheck="false" placeholder="Type the highlighted country..." />
            <button type="submit" class="btn btn-primary" id="hl-submit">Check</button>
          </form>
        `;
        const inp = answerArea.querySelector('#hl-input');
        const subBtn = answerArea.querySelector('#hl-submit');
        inp.focus();
        answerArea.querySelector('#hl-form').addEventListener('submit', (e) => {
          e.preventDefault();
          if (answered) {
            advance();
            return;
          }
          const ok = matchesCandidateList(inp.value, target.aliases, true);
          inp.disabled = true;
          subBtn.disabled = true;
          finishStep(ok);
        });
        keyHandler = (e) => {
          if (answered && e.key === 'Enter') {
            e.preventDefault();
            advance();
          }
        };
        window.addEventListener('keydown', keyHandler);
      }
    }

    timerId = setInterval(() => {
      timerEl.textContent = formatDuration(Math.floor((Date.now() - startTime) / 1000));
    }, 500);

    renderStep();
  }

  renderSetup();
  return cleanup;
}
