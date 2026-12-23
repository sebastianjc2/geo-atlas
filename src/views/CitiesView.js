import { flagUrl, loadWorldFeatures, shuffle } from '../data/geoLoader.js';
import { WORLD_CITIES } from '../data/worldFeatures.js';
import { createInteractiveMap } from '../components/InteractiveMap.js';
import { renderQuizSummary } from '../components/QuizSummary.js';
import { matchSubdivisionInput } from '../utils/matching.js';
import { formatDuration } from '../utils/geoMath.js';
import { recordRegionResult } from '../store/progress.js';

const CITY_SCOPES = [
  { id: 'All', label: 'All World', filter: () => true, bbox: null },
  { id: 'Americas', label: 'Americas', filter: (c) => c.region === 'Americas', bbox: [[-132, -46], [-34, 58]] },
  { id: 'Europe & Africa', label: 'Europe & Africa', filter: (c) => c.region === 'Europe & Africa', bbox: [[-28, -36], [52, 68]] },
  { id: 'Asia & Oceania', label: 'Asia & Oceania', filter: (c) => c.region === 'Asia & Oceania', bbox: [[45, -44], [178, 52]] },
];

export function mountCitiesView(container, { navigate }) {
  let scopeId = 'All';
  let playMode = 'pinpoint'; // 'pinpoint' | 'fillin'
  let showFlagHint = true;

  let activeMap = null;
  let timerId = null;

  function cleanup() {
    if (activeMap) {
      activeMap.destroy();
      activeMap = null;
    }
    if (timerId) {
      clearInterval(timerId);
      timerId = null;
    }
  }

  function getScope() {
    return CITY_SCOPES.find((s) => s.id === scopeId) || CITY_SCOPES[0];
  }

  function renderSetup() {
    cleanup();
    const sc = getScope();
    const pool = WORLD_CITIES.filter(sc.filter);

    container.innerHTML = `
      <div class="animate-in">
        <div class="quiz-header">
          <div class="quiz-header-left">
            <button type="button" class="btn btn-secondary btn-sm" id="city-back">&larr; Home</button>
            <h1 class="quiz-title">World: 35 Major Cities</h1>
          </div>
        </div>

        <div class="card setup-panel">
          <div class="setup-row">
            <div class="setup-label">Region Filter</div>
            <div class="pill-group" id="city-scopes">
              ${CITY_SCOPES.map((s) => {
                const cnt = WORLD_CITIES.filter(s.filter).length;
                return `<button type="button" class="pill ${scopeId === s.id ? 'active' : ''}" data-scope="${s.id}">${s.label}<span class="pill-count">${cnt}</span></button>`;
              }).join('')}
            </div>
          </div>

          <div class="setup-row">
            <div class="setup-label">Quiz Format</div>
            <div class="segmented" id="city-mode">
              <button type="button" class="${playMode === 'pinpoint' ? 'active' : ''}" data-mode="pinpoint">Pinpoint on Map</button>
              <button type="button" class="${playMode === 'fillin' ? 'active' : ''}" data-mode="fillin">Type All Cities (Fill-In)</button>
            </div>
          </div>

          ${
            playMode === 'pinpoint'
              ? `
            <div class="setup-row">
              <label style="display:inline-flex;align-items:center;gap:10px;cursor:pointer;font-weight:600;">
                <input type="checkbox" id="city-flag-toggle" ${showFlagHint ? 'checked' : ''} style="width:17px;height:17px;accent-color:var(--accent);" />
                Show country flag beside city name
              </label>
            </div>
          `
              : ''
          }

          <div class="setup-footer">
            <span style="color:var(--ink-secondary);font-size:0.9rem;">
              ${
                playMode === 'pinpoint'
                  ? 'Click each city’s cartographic pin on the world map. After 2 misses, an in-place beacon pulses on the city.'
                  : 'Type major world cities in any order and watch their pins light up across the globe!'
              }
            </span>
            <button type="button" class="btn btn-primary btn-lg" id="city-start">Start Cities Quiz (${pool.length}) &rarr;</button>
          </div>
        </div>
      </div>
    `;

    container.querySelector('#city-back').addEventListener('click', () => navigate('home'));
    container.querySelectorAll('#city-scopes .pill').forEach((btn) => {
      btn.addEventListener('click', () => {
        scopeId = btn.dataset.scope;
        renderSetup();
      });
    });
    container.querySelectorAll('#city-mode button').forEach((btn) => {
      btn.addEventListener('click', () => {
        playMode = btn.dataset.mode;
        renderSetup();
      });
    });
    container.querySelector('#city-flag-toggle')?.addEventListener('change', (e) => {
      showFlagHint = e.target.checked;
    });
    container.querySelector('#city-start').addEventListener('click', () => {
      if (playMode === 'pinpoint') startPinpoint(pool, sc);
      else startFillIn(pool, sc);
    });
  }

  async function startPinpoint(pool, scopeObj, subsetIds = null) {
    cleanup();
    const quizPool = subsetIds ? pool.filter((c) => subsetIds.has(c.id)) : pool;
    const queue = shuffle(quizPool);
    const byId = new Map(pool.map((c) => [c.id, c]));

    container.innerHTML = `
      <div class="animate-in">
        <div class="quiz-header">
          <div class="quiz-header-left">
            <button type="button" class="btn btn-secondary btn-sm" id="city-exit">&larr; Setup</button>
            <h1 class="quiz-title">Major Cities · ${scopeObj.label}</h1>
          </div>
          <div class="quiz-stats-bar">
            <div class="stat-pill" id="city-progress">0 / ${queue.length}</div>
            <div class="stat-pill" id="city-acc">100%</div>
            <div class="stat-pill" id="city-timer">00:00</div>
          </div>
        </div>

        <div class="card map-quiz-banner">
          <div class="map-target-box">
            <img class="flag-img" id="city-flag" alt="" width="44" height="33" style="display:none;" />
            <div>
              <div class="map-target-label">Click the pin for this city</div>
              <div class="map-target-name" id="city-target">Loading map...</div>
            </div>
          </div>
          <div style="display:flex;align-items:center;gap:10px;flex-wrap:wrap;">
            <span class="map-toast info" id="city-toast">Click any city pin on the map</span>
            <button type="button" class="btn btn-secondary btn-sm" id="city-hint">Show Hint</button>
          </div>
        </div>

        <div id="city-map-host"></div>
      </div>
    `;

    container.querySelector('#city-exit').addEventListener('click', renderSetup);
    const worldFc = await loadWorldFeatures();
    if (!container.querySelector('#city-map-host')) return;

    let idx = 0;
    let firstTryScore = 0;
    let strikes = 0;
    let totalClicks = 0;
    let correctClicks = 0;
    const foundIds = new Set();
    const missed = [];
    const startTime = Date.now();

    const targetEl = container.querySelector('#city-target');
    const flagEl = container.querySelector('#city-flag');
    const progressEl = container.querySelector('#city-progress');
    const accEl = container.querySelector('#city-acc');
    const toastEl = container.querySelector('#city-toast');
    const timerEl = container.querySelector('#city-timer');
    const hintBtn = container.querySelector('#city-hint');

    function updatePrompt() {
      if (idx >= queue.length) {
        cleanup();
        const dur = Math.round((Date.now() - startTime) / 1000);
        const acc = Math.round((firstTryScore / queue.length) * 100);
        if (!subsetIds && scopeObj.id === 'All') recordRegionResult('cities_world35', acc, dur);
        renderQuizSummary(container, {
          title: `Major Cities · ${scopeObj.label}`,
          subtitle: 'Scored on first-try accuracy',
          score: firstTryScore,
          total: queue.length,
          durationSec: dur,
          missed: missed.map((c) => ({
            name: c.name,
            detail: c.detail,
            cca2: c.cca2,
          })),
          onPlayAgain: () => startPinpoint(pool, scopeObj),
          onPracticeMissed:
            missed.length > 0
              ? () => startPinpoint(pool, scopeObj, new Set(missed.map((m) => m.id)))
              : null,
          onHome: () => navigate('home'),
        });
        return;
      }
      const target = queue[idx];
      strikes = 0;
      targetEl.textContent = target.name;
      if (showFlagHint) {
        flagEl.src = flagUrl(target.cca2);
        flagEl.style.display = 'block';
      }
      progressEl.textContent = `${idx} / ${queue.length}`;
      activeMap.setBeacon(null);
    }

    activeMap = createInteractiveMap(container.querySelector('#city-map-host'), {
      featureCollection: worldFc,
      mode: 'world',
      continent: 'World',
      customBbox: scopeObj.bbox,
      overlays: pool,
      overlayKind: 'city',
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
          toastEl.textContent = `${target.name} — ${target.detail}`;
          idx += 1;
          accEl.textContent = `${Math.round((correctClicks / totalClicks) * 100)}%`;
          updatePrompt();
        } else {
          strikes += 1;
          const wrongName = byId.get(clickedId)?.name || 'that city';
          activeMap.flashFeature(clickedId, 'wrong', 550);
          accEl.textContent = `${Math.round((correctClicks / totalClicks) * 100)}%`;
          if (strikes >= 2) {
            activeMap.setFeatureState(target.id, 'hint');
            activeMap.setBeacon(target.id);
            toastEl.className = 'map-toast err';
            toastEl.textContent = `That's ${wrongName}. Beacon pulsing on ${target.name}!`;
          } else {
            toastEl.className = 'map-toast err';
            toastEl.textContent = `That's ${wrongName} — try again!`;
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

  async function startFillIn(pool, scopeObj) {
    cleanup();
    const byId = new Map(pool.map((c) => [c.id, c]));
    const found = new Set();
    let ended = false;
    const startTime = Date.now();

    container.innerHTML = `
      <div class="animate-in">
        <div class="quiz-header">
          <div class="quiz-header-left">
            <button type="button" class="btn btn-secondary btn-sm" id="city-exit">&larr; Setup</button>
            <h1 class="quiz-title">Name Major Cities · ${scopeObj.label}</h1>
          </div>
          <div class="quiz-stats-bar">
            <div class="stat-pill" id="city-fill-count">0 / ${pool.length}</div>
            <div class="stat-pill" id="city-fill-timer">00:00</div>
          </div>
        </div>

        <div class="fillin-bar">
          <div class="fillin-input-wrap">
            <input type="text" id="city-fill-input" class="text-input" autocomplete="off" spellcheck="false" placeholder="Type any major city (e.g. Tokyo, Cairo, New York, San Juan)..." />
          </div>
          <button type="button" class="btn btn-secondary" id="city-giveup">Give Up &amp; Reveal</button>
          <button type="button" class="btn btn-primary" id="city-again" style="display:none;">Play Again</button>
        </div>

        <div id="city-map-host"></div>

        <div class="card checklist-panel">
          <div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:8px;">
            <span class="setup-label">Cities (${pool.length})</span>
            <span id="city-fill-status" style="font-size:0.85rem;color:var(--ink-secondary);">Type city names above to light up their pins</span>
          </div>
          <div class="checklist-grid" id="city-checklist"></div>
        </div>
      </div>
    `;

    container.querySelector('#city-exit').addEventListener('click', renderSetup);
    const worldFc = await loadWorldFeatures();
    if (!container.querySelector('#city-map-host')) return;

    const inputEl = container.querySelector('#city-fill-input');
    const countEl = container.querySelector('#city-fill-count');
    const timerEl = container.querySelector('#city-fill-timer');
    const statusEl = container.querySelector('#city-fill-status');
    const checklistEl = container.querySelector('#city-checklist');
    const giveUpBtn = container.querySelector('#city-giveup');
    const againBtn = container.querySelector('#city-again');

    activeMap = createInteractiveMap(container.querySelector('#city-map-host'), {
      featureCollection: worldFc,
      mode: 'world',
      continent: 'World',
      customBbox: scopeObj.bbox,
      overlays: pool,
      overlayKind: 'city',
      showHoverNames: (id) => (found.has(id) || ended ? byId.get(id)?.name || null : null),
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
          return `<div class="checklist-item"><span>${c.region.split(' ')[0]} · &bull;&bull;&bull;</span></div>`;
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
      const dur = Math.round((Date.now() - startTime) / 1000);
      const acc = Math.round((found.size / pool.length) * 100);
      if (scopeObj.id === 'All') recordRegionResult('cities_world35', acc, dur);
      for (const c of pool) {
        if (!found.has(c.id)) activeMap.setFeatureState(c.id, 'wrong');
      }
      statusEl.textContent = won
        ? `Complete! All ${pool.length} cities named in ${formatDuration(dur)}!`
        : `Named ${found.size} of ${pool.length} (${acc}%). Missed pins highlighted in terracotta.`;
      renderChecklist();
    }

    inputEl.addEventListener('input', () => {
      if (ended) return;
      const remaining = pool.filter((c) => !found.has(c.id));
      const matched = matchSubdivisionInput(inputEl.value, remaining, false);
      if (matched) {
        found.add(matched.id);
        activeMap.setFeatureState(matched.id, 'correct');
        inputEl.value = '';
        countEl.textContent = `${found.size} / ${pool.length}`;
        statusEl.textContent = `Found ${matched.name}! (${matched.detail})`;
        renderChecklist();
        if (found.size === pool.length) finish(true);
      }
    });

    giveUpBtn.addEventListener('click', () => finish(false));
    againBtn.addEventListener('click', () => startFillIn(pool, scopeObj));

    timerId = setInterval(() => {
      timerEl.textContent = formatDuration(Math.floor((Date.now() - startTime) / 1000));
    }, 500);

    renderChecklist();
    inputEl.focus();
  }

  renderSetup();
  return cleanup;
}
