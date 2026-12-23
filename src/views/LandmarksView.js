import { COUNTRIES, flagUrl, loadWorldFeatures, shuffle } from '../data/geoLoader.js';
import { WORLD_LANDMARKS } from '../data/worldFeatures.js';
import { createInteractiveMap } from '../components/InteractiveMap.js';
import { renderQuizSummary } from '../components/QuizSummary.js';
import { formatDuration } from '../utils/geoMath.js';
import { recordRegionResult } from '../store/progress.js';

export function mountLandmarksView(container, { navigate }) {
  let setFilter = 'all'; // 'all' | 'wonders'
  let playMode = 'pinpoint'; // 'pinpoint' | 'mc'
  let showClues = true;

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

  function getPool() {
    return setFilter === 'wonders' ? WORLD_LANDMARKS.filter((l) => l.wonder) : WORLD_LANDMARKS;
  }

  function renderSetup() {
    cleanup();
    const pool = getPool();
    const wondersCount = WORLD_LANDMARKS.filter((l) => l.wonder).length;

    container.innerHTML = `
      <div class="animate-in">
        <div class="quiz-header">
          <div class="quiz-header-left">
            <button type="button" class="btn btn-secondary btn-sm" id="lm-back">&larr; Home</button>
            <h1 class="quiz-title">World Wonders &amp; Landmarks</h1>
          </div>
        </div>

        <div class="card setup-panel">
          <div class="setup-row">
            <div class="setup-label">Landmark Set</div>
            <div class="pill-group" id="lm-set">
              <button type="button" class="pill ${setFilter === 'all' ? 'active' : ''}" data-set="all">All Landmarks<span class="pill-count">${WORLD_LANDMARKS.length}</span></button>
              <button type="button" class="pill ${setFilter === 'wonders' ? 'active' : ''}" data-set="wonders">World Wonders<span class="pill-count">${wondersCount}</span></button>
            </div>
          </div>

          <div class="setup-row">
            <div class="setup-label">Quiz Format</div>
            <div class="segmented" id="lm-mode">
              <button type="button" class="${playMode === 'pinpoint' ? 'active' : ''}" data-mode="pinpoint">Pinpoint on Map</button>
              <button type="button" class="${playMode === 'mc' ? 'active' : ''}" data-mode="mc">Which Country? (Multiple Choice)</button>
            </div>
          </div>

          <div class="setup-row">
            <label style="display:inline-flex;align-items:center;gap:10px;cursor:pointer;font-weight:600;">
              <input type="checkbox" id="lm-clue-toggle" ${showClues ? 'checked' : ''} style="width:17px;height:17px;accent-color:var(--accent);" />
              Show short historical / architectural clue
            </label>
          </div>

          <div class="setup-footer">
            <span style="color:var(--ink-secondary);font-size:0.9rem;">
              Includes the 7 New Wonders, Giza, Angkor Wat, El Morro (Puerto Rico), Sydney Opera House, and more.
            </span>
            <button type="button" class="btn btn-primary btn-lg" id="lm-start">Start Landmarks Quiz (${pool.length}) &rarr;</button>
          </div>
        </div>
      </div>
    `;

    container.querySelector('#lm-back').addEventListener('click', () => navigate('home'));
    container.querySelectorAll('#lm-set .pill').forEach((btn) => {
      btn.addEventListener('click', () => {
        setFilter = btn.dataset.set;
        renderSetup();
      });
    });
    container.querySelectorAll('#lm-mode button').forEach((btn) => {
      btn.addEventListener('click', () => {
        playMode = btn.dataset.mode;
        renderSetup();
      });
    });
    container.querySelector('#lm-clue-toggle').addEventListener('change', (e) => {
      showClues = e.target.checked;
    });
    container.querySelector('#lm-start').addEventListener('click', () => {
      if (playMode === 'pinpoint') startPinpoint(pool);
      else startMc(pool);
    });
  }

  async function startPinpoint(pool, subsetIds = null) {
    cleanup();
    const quizPool = subsetIds ? pool.filter((l) => subsetIds.has(l.id)) : pool;
    const queue = shuffle(quizPool);
    const byId = new Map(pool.map((l) => [l.id, l]));

    container.innerHTML = `
      <div class="animate-in">
        <div class="quiz-header">
          <div class="quiz-header-left">
            <button type="button" class="btn btn-secondary btn-sm" id="lm-exit">&larr; Setup</button>
            <h1 class="quiz-title">Wonders &amp; Landmarks</h1>
          </div>
          <div class="quiz-stats-bar">
            <div class="stat-pill" id="lm-progress">0 / ${queue.length}</div>
            <div class="stat-pill" id="lm-acc">100%</div>
            <div class="stat-pill" id="lm-timer">00:00</div>
          </div>
        </div>

        <div class="card map-quiz-banner">
          <div class="map-target-box">
            <div>
              <div class="map-target-label" id="lm-clue">Locate this landmark on the map</div>
              <div class="map-target-name" id="lm-target">Loading map...</div>
            </div>
          </div>
          <div style="display:flex;align-items:center;gap:10px;flex-wrap:wrap;">
            <span class="map-toast info" id="lm-toast">Click the landmark's pin on the globe</span>
            <button type="button" class="btn btn-secondary btn-sm" id="lm-hint">Show Hint</button>
          </div>
        </div>

        <div id="lm-map-host"></div>
      </div>
    `;

    container.querySelector('#lm-exit').addEventListener('click', renderSetup);
    const worldFc = await loadWorldFeatures();
    if (!container.querySelector('#lm-map-host')) return;

    let idx = 0;
    let firstTryScore = 0;
    let strikes = 0;
    let totalClicks = 0;
    let correctClicks = 0;
    const foundIds = new Set();
    const missed = [];
    const startTime = Date.now();

    const targetEl = container.querySelector('#lm-target');
    const clueEl = container.querySelector('#lm-clue');
    const progressEl = container.querySelector('#lm-progress');
    const accEl = container.querySelector('#lm-acc');
    const toastEl = container.querySelector('#lm-toast');
    const timerEl = container.querySelector('#lm-timer');
    const hintBtn = container.querySelector('#lm-hint');

    function updatePrompt() {
      if (idx >= queue.length) {
        cleanup();
        const dur = Math.round((Date.now() - startTime) / 1000);
        const acc = Math.round((firstTryScore / queue.length) * 100);
        if (!subsetIds && setFilter === 'all') recordRegionResult('landmarks_all', acc, dur);
        renderQuizSummary(container, {
          title: 'World Wonders & Landmarks',
          subtitle: 'Pinpoint Quiz (first-try accuracy)',
          score: firstTryScore,
          total: queue.length,
          durationSec: dur,
          missed: missed.map((l) => ({
            name: l.name,
            detail: `${l.countryLabel} · ${l.clue}`,
            cca2: l.cca2,
          })),
          onPlayAgain: () => startPinpoint(pool),
          onPracticeMissed:
            missed.length > 0
              ? () => startPinpoint(pool, new Set(missed.map((m) => m.id)))
              : null,
          onHome: () => navigate('home'),
        });
        return;
      }
      const target = queue[idx];
      strikes = 0;
      targetEl.textContent = target.name;
      clueEl.textContent = showClues ? target.clue : 'Click the pin on the map to locate';
      progressEl.textContent = `${idx} / ${queue.length}`;
      activeMap.setBeacon(null);
    }

    activeMap = createInteractiveMap(container.querySelector('#lm-map-host'), {
      featureCollection: worldFc,
      mode: 'world',
      continent: 'World',
      overlays: pool,
      overlayKind: 'landmark',
      showHoverNames: (id) => (foundIds.has(id) ? byId.get(id)?.name || null : null),
      onSelect: (clickedId) => {
        if (idx >= queue.length) return;
        const target = queue[idx];
        totalClicks += 1;

        if (clickedId === target.id) {
          correctClicks += 1;
          foundIds.add(target.id);
          const clean = strikes === 0;
          if (clean) {
            firstTryScore += 1;
            activeMap.setFeatureState(target.id, 'correct');
          } else {
            activeMap.setFeatureState(target.id, strikes >= 2 ? 'wrong' : 'correct2');
            missed.push(target);
          }
          toastEl.className = 'map-toast ok';
          toastEl.textContent = `${target.name} (${target.countryLabel})!`;
          idx += 1;
          accEl.textContent = `${Math.round((correctClicks / totalClicks) * 100)}%`;
          updatePrompt();
        } else {
          strikes += 1;
          const wrong = byId.get(clickedId);
          activeMap.flashFeature(clickedId, 'wrong', 550);
          accEl.textContent = `${Math.round((correctClicks / totalClicks) * 100)}%`;
          if (strikes >= 2) {
            activeMap.setFeatureState(target.id, 'hint');
            activeMap.setBeacon(target.id);
            toastEl.className = 'map-toast err';
            toastEl.textContent = `That's ${wrong?.name || 'another site'}. Beacon pulsing on ${target.name}!`;
          } else {
            toastEl.className = 'map-toast err';
            toastEl.textContent = `That's ${wrong?.name || 'another site'} — try again!`;
          }
        }
      },
    });

    hintBtn.addEventListener('click', () => {
      if (idx >= queue.length) return;
      const target = queue[idx];
      strikes = Math.max(strikes, 2);
      activeMap.setFeatureState(target.id, 'hint');
      activeMap.setBeacon(target.id);
      toastEl.className = 'map-toast info';
      toastEl.textContent = `Hint: Beacon pulsing on ${target.name}`;
    });

    timerId = setInterval(() => {
      timerEl.textContent = formatDuration(Math.floor((Date.now() - startTime) / 1000));
    }, 500);

    updatePrompt();
  }

  function startMc(pool) {
    cleanup();
    const queue = shuffle(pool);
    let idx = 0;
    let score = 0;
    const missed = [];
    const startTime = Date.now();
    let elapsedSec = 0;
    let answered = false;

    // Distinct country/territory labels for realistic distractors
    const allCountryLabels = [
      ...new Set([
        ...WORLD_LANDMARKS.map((l) => l.countryLabel),
        ...COUNTRIES.slice(0, 60).map((c) => c.name),
      ]),
    ];

    function renderQ() {
      if (idx >= queue.length) {
        cleanup();
        const dur = Math.round((Date.now() - startTime) / 1000);
        const acc = Math.round((score / queue.length) * 100);
        if (setFilter === 'all') recordRegionResult('landmarks_all', acc, dur);
        renderQuizSummary(container, {
          title: 'World Wonders & Landmarks',
          subtitle: 'Which Country? Multiple Choice',
          score,
          total: queue.length,
          durationSec: dur,
          missed: missed.map((l) => ({
            name: l.name,
            detail: `${l.countryLabel} · ${l.clue}`,
            cca2: l.cca2,
          })),
          onPlayAgain: () => startMc(pool),
          onPracticeMissed: missed.length > 0 ? () => startMc(missed) : null,
          onHome: () => navigate('home'),
        });
        return;
      }

      answered = false;
      const target = queue[idx];
      const distractors = shuffle(
        allCountryLabels.filter((lbl) => lbl !== target.countryLabel)
      ).slice(0, 3);
      const options = shuffle([target.countryLabel, ...distractors]);

      container.innerHTML = `
        <div class="animate-in">
          <div class="quiz-header">
            <div class="quiz-header-left">
              <button type="button" class="btn btn-secondary btn-sm" id="lm-exit">&larr; Setup</button>
              <h1 class="quiz-title">Wonders &amp; Landmarks</h1>
            </div>
            <div class="quiz-stats-bar">
              <div class="stat-pill"><span class="lbl">Q</span> ${idx + 1}/${queue.length}</div>
              <div class="stat-pill"><span class="lbl">Score</span> ${score}</div>
              <div class="stat-pill" id="lm-timer">${formatDuration(elapsedSec)}</div>
            </div>
          </div>

          <div class="quiz-stage">
            <div class="progress-track">
              <div class="progress-fill" style="width:${Math.round((idx / queue.length) * 100)}%"></div>
            </div>

            <div class="card prompt-card">
              <div class="prompt-kicker">Where is this landmark located?</div>
              <div class="prompt-subject">${target.name}</div>
              ${showClues ? `<p style="margin:0;color:var(--ink-secondary);max-width:46ch;">${target.clue}</p>` : ''}
            </div>

            <div class="options-grid" id="lm-opts">
              ${options
                .map(
                  (lbl, i) => `
                <button type="button" class="option-btn" data-label="${lbl}">
                  <span class="option-key">${i + 1}</span>
                  <span>${lbl}</span>
                </button>
              `
                )
                .join('')}
            </div>

            <div class="feedback-bar neutral" id="lm-fb">
              <span>Select the correct country (keys 1–4)</span>
              <button type="button" class="btn btn-primary btn-sm" id="lm-next" style="display:none;">
                ${idx + 1 === queue.length ? 'See Summary' : 'Next &rarr;'}
              </button>
            </div>
          </div>
        </div>
      `;

      container.querySelector('#lm-exit').addEventListener('click', renderSetup);
      const btns = [...container.querySelectorAll('#lm-opts .option-btn')];
      const fb = container.querySelector('#lm-fb');
      const nextBtn = container.querySelector('#lm-next');

      function advance() {
        idx += 1;
        renderQ();
      }
      nextBtn.addEventListener('click', advance);

      function choose(btn) {
        if (answered || !btn) return;
        answered = true;
        const ok = btn.dataset.label === target.countryLabel;
        if (ok) score += 1;
        else missed.push(target);

        btns.forEach((b) => {
          b.disabled = true;
          if (b.dataset.label === target.countryLabel) b.classList.add('correct');
          else if (b === btn && !ok) b.classList.add('wrong');
        });
        fb.className = `feedback-bar ${ok ? 'success' : 'danger'}`;
        fb.querySelector('span').innerHTML = ok
          ? `Correct! <strong>${target.name}</strong> is in <strong>${target.countryLabel}</strong>.`
          : `<strong>${target.name}</strong> is located in <strong>${target.countryLabel}</strong>.`;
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
      const el = container.querySelector('#lm-timer');
      if (el) el.textContent = formatDuration(elapsedSec);
    }, 500);

    renderQ();
  }

  renderSetup();
  return cleanup;
}
