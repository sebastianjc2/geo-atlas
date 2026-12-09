import {
  CONTINENTS,
  COUNTRY_BY_ID,
  flagUrl,
  getCountriesByContinent,
  loadWorldFeatures,
  shuffle,
} from '../data/geoLoader.js';
import { createInteractiveMap } from '../components/InteractiveMap.js';
import { renderQuizSummary } from '../components/QuizSummary.js';
import { formatDuration } from '../utils/geoMath.js';
import {
  getWeakSpots,
  recordCountryAttempt,
  recordQuizCompletion,
} from '../store/progress.js';

export function mountMapQuizView(container, { navigate, params = {} }) {
  let continent = params.weak ? 'Weak Spots' : 'Europe';
  let roundSize = 'All';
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

  function getPool() {
    if (continent === 'Weak Spots') return getWeakSpots('World').map((w) => w.country);
    return getCountriesByContinent(continent);
  }

  function renderSetup() {
    cleanup();
    const weakCount = getWeakSpots('World').length;
    const pool = getPool();

    container.innerHTML = `
      <div class="animate-in">
        <div class="quiz-header">
          <div class="quiz-header-left">
            <button type="button" class="btn btn-secondary btn-sm" id="map-back">&larr; Home</button>
            <h1 class="quiz-title">Interactive Map Pinpoint</h1>
          </div>
        </div>

        <div class="card setup-panel">
          <div class="setup-row">
            <div class="setup-label">Map Region</div>
            <div class="pill-group" id="map-continents">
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
            <div class="setup-label">Session Length</div>
            <div class="pill-group" id="map-size">
              ${[15, 30, 'All']
                .map(
                  (sz) =>
                    `<button type="button" class="pill ${roundSize === sz ? 'active' : ''}" data-size="${sz}">${sz === 'All' ? `All (${pool.length})` : sz}</button>`
                )
                .join('')}
            </div>
          </div>

          <div class="setup-row">
            <label style="display:inline-flex;align-items:center;gap:10px;cursor:pointer;font-weight:600;">
              <input type="checkbox" id="map-flag-toggle" ${showFlagHint ? 'checked' : ''} style="width:17px;height:17px;accent-color:var(--accent);" />
              Show country flag beside target prompt
            </label>
          </div>

          <div class="setup-footer">
            <span style="color:var(--ink-secondary);font-size:0.9rem;">
              3-strike helper: after 2 misses, a pulsing beacon reveals the target so you learn it. Scroll to zoom, drag to pan.
            </span>
            <button type="button" class="btn btn-primary btn-lg" id="map-start" ${pool.length === 0 ? 'disabled' : ''}>
              Start Map Quiz &rarr;
            </button>
          </div>
        </div>
      </div>
    `;

    container.querySelector('#map-back').addEventListener('click', () => navigate('home'));
    container.querySelectorAll('#map-continents .pill').forEach((btn) => {
      btn.addEventListener('click', () => {
        continent = btn.dataset.continent;
        renderSetup();
      });
    });
    container.querySelectorAll('#map-size .pill').forEach((btn) => {
      btn.addEventListener('click', () => {
        roundSize = btn.dataset.size === 'All' ? 'All' : Number(btn.dataset.size);
        renderSetup();
      });
    });
    container.querySelector('#map-flag-toggle').addEventListener('change', (e) => {
      showFlagHint = e.target.checked;
    });
    container.querySelector('#map-start').addEventListener('click', () => startQuiz(pool));
  }

  async function startQuiz(customPool) {
    cleanup();
    const shuffled = shuffle(customPool);
    const limit = roundSize === 'All' ? shuffled.length : Math.min(roundSize, shuffled.length);
    const queue = shuffled.slice(0, limit);
    const mapContinent = continent === 'Weak Spots' ? 'World' : continent;
    const regionCountries = getCountriesByContinent(mapContinent);
    const targetIds = new Set(regionCountries.map((c) => c.id));

    container.innerHTML = `
      <div class="animate-in">
        <div class="quiz-header">
          <div class="quiz-header-left">
            <button type="button" class="btn btn-secondary btn-sm" id="map-exit">&larr; Setup</button>
            <h1 class="quiz-title">Map Pinpoint · ${continent}</h1>
          </div>
          <div class="quiz-stats-bar">
            <div class="stat-pill" id="map-progress">0 / ${queue.length}</div>
            <div class="stat-pill" id="map-acc">100%</div>
            <div class="stat-pill" id="map-timer">00:00</div>
          </div>
        </div>

        <div class="card map-quiz-banner">
          <div class="map-target-box">
            <img class="flag-img" id="map-target-flag" src="" alt="" width="44" height="33" style="${showFlagHint ? '' : 'display:none;'}" />
            <div>
              <div class="map-target-label">Click on the map to locate</div>
              <div class="map-target-name" id="map-target-name">Loading map...</div>
            </div>
          </div>
          <div style="display:flex;align-items:center;gap:10px;flex-wrap:wrap;">
            <span class="map-toast info" id="map-toast">Zoom or click circular pins for small nations</span>
            <button type="button" class="btn btn-secondary btn-sm" id="map-skip">Show Hint</button>
          </div>
        </div>

        <div id="map-canvas-host"></div>
      </div>
    `;

    container.querySelector('#map-exit').addEventListener('click', renderSetup);

    const worldFc = await loadWorldFeatures();
    if (!container.querySelector('#map-canvas-host')) return;

    let idx = 0;
    let firstTryScore = 0;
    let strikes = 0;
    let totalClicks = 0;
    let correctClicks = 0;
    const foundIds = new Set();
    const missed = [];
    const startTime = Date.now();

    const targetNameEl = container.querySelector('#map-target-name');
    const targetFlagEl = container.querySelector('#map-target-flag');
    const progressEl = container.querySelector('#map-progress');
    const accEl = container.querySelector('#map-acc');
    const toastEl = container.querySelector('#map-toast');
    const timerEl = container.querySelector('#map-timer');
    const hintBtn = container.querySelector('#map-skip');

    function updatePrompt() {
      if (idx >= queue.length) {
        cleanup();
        recordQuizCompletion();
        const dur = Math.round((Date.now() - startTime) / 1000);
        renderQuizSummary(container, {
          title: `Map Pinpoint · ${continent}`,
          subtitle: 'Scored on first-try accuracy',
          score: firstTryScore,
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

      const target = queue[idx];
      strikes = 0;
      targetNameEl.textContent = target.name;
      if (showFlagHint) {
        targetFlagEl.src = flagUrl(target.cca2);
        targetFlagEl.style.display = 'block';
      }
      progressEl.textContent = `${idx} / ${queue.length}`;
      activeMap.setBeacon(null);
    }

    const dots = regionCountries
      .filter((c) => c.needsDot)
      .map((c) => ({
        id: c.id,
        name: c.name,
        coords: [c.latlng[1], c.latlng[0]],
      }));

    activeMap = createInteractiveMap(container.querySelector('#map-canvas-host'), {
      featureCollection: worldFc,
      mode: 'world',
      continent: mapContinent,
      targetIds,
      dots,
      showHoverNames: (id) => (foundIds.has(id) ? COUNTRY_BY_ID.get(id)?.name || null : null),
      onSelect: (clickedId) => {
        if (idx >= queue.length) return;
        const target = queue[idx];
        totalClicks += 1;

        if (clickedId === target.id) {
          correctClicks += 1;
          foundIds.add(target.id);
          const cleanHit = strikes === 0;
          if (cleanHit) {
            firstTryScore += 1;
            activeMap.setFeatureState(target.id, 'correct');
          } else {
            activeMap.setFeatureState(target.id, strikes >= 2 ? 'wrong' : 'correct2');
            missed.push(target);
          }
          recordCountryAttempt(target.id, 'map', cleanHit);
          toastEl.className = 'map-toast ok';
          toastEl.textContent = cleanHit
            ? `Spot on! ${target.name}`
            : `Found ${target.name} — added to review`;
          idx += 1;
          accEl.textContent = `${Math.round((correctClicks / totalClicks) * 100)}%`;
          updatePrompt();
        } else {
          strikes += 1;
          const clickedCountry = COUNTRY_BY_ID.get(clickedId);
          const clickedName = clickedCountry ? clickedCountry.name : 'that territory';
          activeMap.flashFeature(clickedId, 'wrong', 550);
          accEl.textContent = `${Math.round((correctClicks / totalClicks) * 100)}%`;

          if (strikes >= 2) {
            activeMap.setBeacon(target.id);
            activeMap.focusOn(target.id, mapContinent === 'World' ? 3.0 : 2.2);
            toastEl.className = 'map-toast err';
            toastEl.textContent = `That's ${clickedName}. Beacon pulsing on ${target.name}!`;
          } else {
            toastEl.className = 'map-toast err';
            toastEl.textContent = `That's ${clickedName} — try again!`;
          }
        }
      },
    });

    hintBtn.addEventListener('click', () => {
      if (idx >= queue.length) return;
      const target = queue[idx];
      strikes = Math.max(strikes, 2);
      activeMap.setBeacon(target.id);
      activeMap.focusOn(target.id, mapContinent === 'World' ? 3.2 : 2.4);
      toastEl.className = 'map-toast info';
      toastEl.textContent = `Hint: Look inside the pulsing beacon for ${target.name}`;
    });

    timerId = setInterval(() => {
      timerEl.textContent = formatDuration(Math.floor((Date.now() - startTime) / 1000));
    }, 500);

    updatePrompt();
  }

  renderSetup();
  return cleanup;
}
