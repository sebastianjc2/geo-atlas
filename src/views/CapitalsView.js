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

export function mountCapitalsView(container, { navigate, params = {} }) {
  let continent = params.weak ? 'Weak Spots' : 'World';
  let direction = 'cap-to-country'; // 'cap-to-country' | 'country-to-cap' | 'mixed'
  let answerStyle = 'mc'; // 'mc' | 'type'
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
    if (continent === 'Weak Spots') {
      return getWeakSpots('World').map((w) => w.country);
    }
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
            <button type="button" class="btn btn-secondary btn-sm" id="cap-back">&larr; Home</button>
            <h1 class="quiz-title">Capitals Quiz</h1>
          </div>
        </div>

        <div class="card setup-panel">
          <div class="setup-row">
            <div class="setup-label">Region / Continent</div>
            <div class="pill-group" id="cap-continents">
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
            <div class="setup-label">Quiz Direction</div>
            <div class="segmented" id="cap-direction">
              <button type="button" class="${direction === 'cap-to-country' ? 'active' : ''}" data-dir="cap-to-country">Capital &rarr; Country</button>
              <button type="button" class="${direction === 'country-to-cap' ? 'active' : ''}" data-dir="country-to-cap">Country &rarr; Capital</button>
              <button type="button" class="${direction === 'mixed' ? 'active' : ''}" data-dir="mixed">Mixed</button>
            </div>
          </div>

          <div class="setup-row">
            <div class="setup-label">Answer Style</div>
            <div class="segmented" id="cap-style">
              <button type="button" class="${answerStyle === 'mc' ? 'active' : ''}" data-style="mc">Multiple Choice (4)</button>
              <button type="button" class="${answerStyle === 'type' ? 'active' : ''}" data-style="type">Type Answer</button>
            </div>
          </div>

          <div class="setup-row">
            <div class="setup-label">Number of Questions</div>
            <div class="pill-group" id="cap-size">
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
              Tip: Press <kbd class="mono">1</kbd>–<kbd class="mono">4</kbd> for quick choices and <kbd class="mono">Enter</kbd> to advance.
            </span>
            <button type="button" class="btn btn-primary btn-lg" id="cap-start" ${pool.length === 0 ? 'disabled' : ''}>
              Start Capitals Quiz &rarr;
            </button>
          </div>
        </div>
      </div>
    `;

    container.querySelector('#cap-back').addEventListener('click', () => navigate('home'));
    container.querySelectorAll('#cap-continents .pill').forEach((btn) => {
      btn.addEventListener('click', () => {
        continent = btn.dataset.continent;
        renderSetup();
      });
    });
    container.querySelectorAll('#cap-direction button').forEach((btn) => {
      btn.addEventListener('click', () => {
        direction = btn.dataset.dir;
        renderSetup();
      });
    });
    container.querySelectorAll('#cap-style button').forEach((btn) => {
      btn.addEventListener('click', () => {
        answerStyle = btn.dataset.style;
        renderSetup();
      });
    });
    container.querySelectorAll('#cap-size .pill').forEach((btn) => {
      btn.addEventListener('click', () => {
        roundSize = btn.dataset.size === 'All' ? 'All' : Number(btn.dataset.size);
        renderSetup();
      });
    });
    container.querySelector('#cap-start').addEventListener('click', () => {
      startQuiz(pool);
    });
  }

  function startQuiz(customPool) {
    clearRuntime();
    const shuffled = shuffle(customPool);
    const limit = roundSize === 'All' ? shuffled.length : Math.min(roundSize, shuffled.length);
    const queue = shuffled.slice(0, limit).map((country) => {
      const qDir =
        direction === 'mixed'
          ? Math.random() < 0.5
            ? 'cap-to-country'
            : 'country-to-cap'
          : direction;
      return { country, qDir };
    });

    const distractorPool = continent === 'Weak Spots' ? COUNTRIES : getCountriesByContinent(continent);
    const fullDistractorPool = distractorPool.length >= 6 ? distractorPool : COUNTRIES;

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
          title: `Capitals · ${continent}`,
          subtitle:
            direction === 'cap-to-country'
              ? 'Capital → Country'
              : direction === 'country-to-cap'
              ? 'Country → Capital'
              : 'Mixed Directions',
          score,
          total: queue.length,
          durationSec: dur,
          missed: missed.map((c) => ({
            name: c.name,
            detail: `Capital: ${c.capitals.join(' / ')}`,
            cca2: c.cca2,
          })),
          onPlayAgain: () => startQuiz(customPool),
          onPracticeMissed: missed.length > 0 ? () => startQuiz(missed) : null,
          onHome: () => navigate('home'),
        });
        return;
      }

      answered = false;
      const { country, qDir } = queue[idx];
      const distractors = pickDistractors(country, fullDistractorPool, 3);
      const options = shuffle([country, ...distractors]);

      const pct = Math.round((idx / queue.length) * 100);
      const isCapToCountry = qDir === 'cap-to-country';

      container.innerHTML = `
        <div class="animate-in">
          <div class="quiz-header">
            <div class="quiz-header-left">
              <button type="button" class="btn btn-secondary btn-sm" id="cap-exit">&larr; Setup</button>
              <h1 class="quiz-title">Capitals · ${continent}</h1>
            </div>
            <div class="quiz-stats-bar">
              <div class="stat-pill"><span class="lbl">Q</span> ${idx + 1}/${queue.length}</div>
              <div class="stat-pill"><span class="lbl">Score</span> ${score}</div>
              <div class="stat-pill" id="cap-timer">${formatDuration(elapsedSec)}</div>
            </div>
          </div>

          <div class="quiz-stage">
            <div class="progress-track">
              <div class="progress-fill" style="width:${pct}%"></div>
            </div>

            <div class="card prompt-card">
              <div class="prompt-kicker">
                ${isCapToCountry ? 'Which country has this capital?' : 'What is the capital of this country?'}
              </div>
              ${
                !isCapToCountry
                  ? `<img class="flag-img prompt-flag-inline" src="${flagUrl(country.cca2)}" alt="" />`
                  : ''
              }
              <div class="prompt-subject">${isCapToCountry ? country.capital : country.name}</div>
              <span class="badge badge-neutral">${country.continent} · ${country.subregion}</span>
            </div>

            ${
              answerStyle === 'mc'
                ? `
              <div class="options-grid" id="cap-options">
                ${options
                  .map(
                    (opt, i) => `
                  <button type="button" class="option-btn" data-id="${opt.id}" data-idx="${i}">
                    <span class="option-key">${i + 1}</span>
                    <span>${isCapToCountry ? opt.name : opt.capital}</span>
                  </button>
                `
                  )
                  .join('')}
              </div>
            `
                : `
              <form id="cap-type-form" style="display:flex;gap:10px;">
                <input
                  type="text"
                  id="cap-type-input"
                  class="text-input"
                  autocomplete="off"
                  spellcheck="false"
                  placeholder="${isCapToCountry ? 'Type the country name...' : 'Type the capital city...'}"
                />
                <button type="submit" class="btn btn-primary" id="cap-submit-btn">Check</button>
              </form>
            `
            }

            <div class="feedback-bar neutral" id="cap-feedback">
              <span>${answerStyle === 'mc' ? 'Select an answer (or press 1–4)' : 'Type your answer and press Enter'}</span>
              <button type="button" class="btn btn-primary btn-sm" id="cap-next" style="display:none;">
                ${idx + 1 === queue.length ? 'See Summary' : 'Next &rarr;'}
              </button>
            </div>
          </div>
        </div>
      `;

      container.querySelector('#cap-exit').addEventListener('click', renderSetup);

      const feedbackEl = container.querySelector('#cap-feedback');
      const nextBtn = container.querySelector('#cap-next');

      function advance() {
        idx += 1;
        renderQuestion();
      }
      nextBtn.addEventListener('click', advance);

      function showResult(isCorrect) {
        answered = true;
        recordCountryAttempt(country.id, 'capitals', isCorrect);
        if (isCorrect) {
          score += 1;
        } else {
          missed.push(country);
        }

        const capSummary = country.capitals.length > 1 ? country.capitals.join(' / ') : country.capital;
        feedbackEl.className = `feedback-bar ${isCorrect ? 'success' : 'danger'}`;
        feedbackEl.querySelector('span').innerHTML = isCorrect
          ? `Correct! <strong>${capSummary}</strong> is the capital of <strong>${country.name}</strong>.`
          : `Not quite — <strong>${country.name}</strong>'s capital is <strong>${capSummary}</strong>.`;
        nextBtn.style.display = 'inline-flex';
        nextBtn.focus();
      }

      if (answerStyle === 'mc') {
        const btns = [...container.querySelectorAll('#cap-options .option-btn')];
        function choose(btn) {
          if (answered || !btn) return;
          const pickedId = btn.dataset.id;
          const isCorrect = pickedId === country.id;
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
      } else {
        const input = container.querySelector('#cap-type-input');
        const form = container.querySelector('#cap-type-form');
        const submitBtn = container.querySelector('#cap-submit-btn');
        input.focus();

        form.addEventListener('submit', (e) => {
          e.preventDefault();
          if (answered) {
            advance();
            return;
          }
          const val = input.value.trim();
          const candidates = isCapToCountry ? country.aliases : country.capitals;
          const isCorrect = matchesCandidateList(val, candidates, true);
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
      }
    }

    cleanupTimer = setInterval(() => {
      elapsedSec = Math.floor((Date.now() - startTime) / 1000);
      const timerEl = container.querySelector('#cap-timer');
      if (timerEl) timerEl.textContent = formatDuration(elapsedSec);
    }, 500);

    renderQuestion();
  }

  renderSetup();
  return clearRuntime;
}
