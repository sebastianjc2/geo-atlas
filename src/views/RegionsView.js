import { REGIONS, flagUrl, loadRegionFeatures, shuffle } from '../data/geoLoader.js';
import { createInteractiveMap } from '../components/InteractiveMap.js';
import { renderQuizSummary } from '../components/QuizSummary.js';
import { matchSubdivisionInput } from '../utils/matching.js';
import { formatDuration } from '../utils/geoMath.js';
import { getProgress, recordRegionResult } from '../store/progress.js';

export function mountRegionsView(container, { navigate }) {
  let playMode = 'pinpoint'; // 'pinpoint' | 'fillin'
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

  function renderPicker() {
    cleanup();
    const progress = getProgress();

    container.innerHTML = `
      <div class="animate-in">
        <div class="quiz-header">
          <div class="quiz-header-left">
            <button type="button" class="btn btn-secondary btn-sm" id="reg-back">&larr; Home</button>
            <h1 class="quiz-title">States, Provinces &amp; Cities</h1>
          </div>
          <div class="segmented" id="reg-mode-toggle">
            <button type="button" class="${playMode === 'pinpoint' ? 'active' : ''}" data-mode="pinpoint">Pinpoint on Map</button>
            <button type="button" class="${playMode === 'fillin' ? 'active' : ''}" data-mode="fillin">Type All (Fill-In)</button>
          </div>
        </div>

        <p style="color:var(--ink-secondary);margin:0 0 20px;">
          Pick a country or island below to load its interactive regional map on demand.
          ${
            playMode === 'pinpoint'
              ? 'Given each state, province, or municipality, click where it belongs on the map.'
              : 'Type every state, province, or municipality in any order to fill in the entire map.'
          }
        </p>

        <div class="region-picker-grid">
          ${REGIONS.map((r) => {
            const rec = progress.regions[r.id];
            const subText = r.majorCount
              ? `${r.count} ${r.unitLabel} (${r.majorCount} Major)`
              : `${r.count} ${r.unitLabel}`;
            return `
              <button type="button" class="region-card" data-region="${r.id}">
                <div class="region-card-top">
                  <img class="flag-img region-card-flag" src="${flagUrl(r.cca2)}" alt="" />
                  <div>
                    <h3>${r.name}</h3>
                    <div class="region-card-sub">${subText}</div>
                  </div>
                </div>
                <div style="display:flex;justify-content:space-between;align-items:center;font-size:0.8rem;color:var(--ink-muted);padding-top:10px;border-top:1px solid var(--border);">
                  <span>${
                    rec
                      ? `Best: <strong style="color:var(--success)">${rec.bestAccuracy}%</strong>${
                          rec.bestTimeSec !== null ? ` · ${formatDuration(rec.bestTimeSec)}` : ''
                        }`
                      : 'Not played yet'
                  }</span>
                  <span style="color:var(--accent);font-weight:700;">Play &rarr;</span>
                </div>
              </button>
            `;
          }).join('')}
        </div>
      </div>
    `;

    container.querySelector('#reg-back').addEventListener('click', () => navigate('home'));
    container.querySelectorAll('#reg-mode-toggle button').forEach((btn) => {
      btn.addEventListener('click', () => {
        playMode = btn.dataset.mode;
        renderPicker();
      });
    });
    container.querySelectorAll('.region-card').forEach((card) => {
      card.addEventListener('click', () => {
        const meta = REGIONS.find((r) => r.id === card.dataset.region);
        if (!meta) return;
        // Default Puerto Rico to 20 Major Cities or All 78? Start with Major Cities (20) so it's immediately fun, with 1-click switch to All 78!
        const defaultMajor = Boolean(meta.majorCount);
        if (playMode === 'pinpoint') startPinpoint(meta, null, defaultMajor);
        else startFillIn(meta, defaultMajor);
      });
    });
  }

  async function startPinpoint(regionMeta, subsetIds = null, majorOnly = false) {
    cleanup();
    const hasMajorToggle = Boolean(regionMeta.majorCount) && !subsetIds;
    const activeLabel = majorOnly && regionMeta.majorLabel ? regionMeta.majorLabel : regionMeta.unitLabel;
    const expectedCount = subsetIds
      ? subsetIds.size
      : majorOnly && regionMeta.majorCount
      ? regionMeta.majorCount
      : regionMeta.count;

    container.innerHTML = `
      <div class="animate-in">
        <div class="quiz-header">
          <div class="quiz-header-left">
            <button type="button" class="btn btn-secondary btn-sm" id="reg-exit">&larr; Maps</button>
            <img class="flag-img" src="${flagUrl(regionMeta.cca2)}" alt="" width="34" height="25" />
            <h1 class="quiz-title">${regionMeta.name} · ${activeLabel}</h1>
          </div>
          <div class="quiz-stats-bar">
            ${
              hasMajorToggle
                ? `
              <div class="segmented" id="reg-scope-toggle">
                <button type="button" class="${majorOnly ? 'active' : ''}" data-scope="major">${regionMeta.majorLabel} (${regionMeta.majorCount})</button>
                <button type="button" class="${!majorOnly ? 'active' : ''}" data-scope="all">All (${regionMeta.count})</button>
              </div>
            `
                : ''
            }
            <div class="stat-pill" id="reg-progress">0 / ${expectedCount}</div>
            <div class="stat-pill" id="reg-acc">100%</div>
            <div class="stat-pill" id="reg-timer">00:00</div>
          </div>
        </div>

        <div class="card map-quiz-banner">
          <div class="map-target-box">
            <div>
              <div class="map-target-label">Click on the map to locate</div>
              <div class="map-target-name" id="reg-target-name">Loading ${regionMeta.name} map...</div>
            </div>
          </div>
          <div style="display:flex;align-items:center;gap:10px;flex-wrap:wrap;">
            <span class="map-toast info" id="reg-toast">Scroll/pinch to zoom, circular pins for small areas</span>
            <button type="button" class="btn btn-secondary btn-sm" id="reg-hint">Show Hint</button>
          </div>
        </div>

        <div id="reg-map-host"></div>
      </div>
    `;

    container.querySelector('#reg-exit').addEventListener('click', renderPicker);
    container.querySelectorAll('#reg-scope-toggle button').forEach((btn) => {
      btn.addEventListener('click', () => {
        const nextMajor = btn.dataset.scope === 'major';
        if (nextMajor !== majorOnly) startPinpoint(regionMeta, null, nextMajor);
      });
    });

    const fc = await loadRegionFeatures(regionMeta.id);
    if (!container.querySelector('#reg-map-host')) return;

    const allItems = fc.features.map((f) => f.properties);
    const byId = new Map(allItems.map((it) => [it.id, it]));
    let pool = allItems;
    if (subsetIds) pool = allItems.filter((it) => subsetIds.has(it.id));
    else if (majorOnly && regionMeta.majorCount) pool = allItems.filter((it) => it.major);

    const queue = shuffle(pool);

    let idx = 0;
    let firstTryScore = 0;
    let strikes = 0;
    let totalClicks = 0;
    let correctClicks = 0;
    const foundIds = new Set();
    const missed = [];
    const startTime = Date.now();

    const targetNameEl = container.querySelector('#reg-target-name');
    const progressEl = container.querySelector('#reg-progress');
    const accEl = container.querySelector('#reg-acc');
    const toastEl = container.querySelector('#reg-toast');
    const timerEl = container.querySelector('#reg-timer');
    const hintBtn = container.querySelector('#reg-hint');

    function updatePrompt() {
      if (idx >= queue.length) {
        cleanup();
        const dur = Math.round((Date.now() - startTime) / 1000);
        const acc = Math.round((firstTryScore / queue.length) * 100);
        if (!subsetIds) recordRegionResult(regionMeta.id, acc, dur);
        renderQuizSummary(container, {
          title: `${regionMeta.name} · ${activeLabel}`,
          subtitle: 'Pinpoint Quiz (first-try accuracy)',
          score: firstTryScore,
          total: queue.length,
          durationSec: dur,
          missed: missed.map((it) => ({
            name: it.name,
            detail: it.type || '',
          })),
          onPlayAgain: () => startPinpoint(regionMeta, null, majorOnly),
          onPracticeMissed:
            missed.length > 0
              ? () => startPinpoint(regionMeta, new Set(missed.map((m) => m.id)), false)
              : null,
          onHome: renderPicker,
        });
        return;
      }
      strikes = 0;
      targetNameEl.textContent = queue[idx].name;
      progressEl.textContent = `${idx} / ${queue.length}`;
      activeMap.setBeacon(null);
    }

    const dots = allItems
      .filter((it) => it.needsDot && it.center)
      .map((it) => ({
        id: it.id,
        name: it.name,
        coords: it.center,
      }));

    activeMap = createInteractiveMap(container.querySelector('#reg-map-host'), {
      featureCollection: fc,
      mode: 'region',
      regionMeta,
      dots,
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
          toastEl.textContent = clean ? `Correct! ${target.name}` : `Located ${target.name}`;
          idx += 1;
          accEl.textContent = `${Math.round((correctClicks / totalClicks) * 100)}%`;
          updatePrompt();
        } else {
          strikes += 1;
          const wrongName = byId.get(clickedId)?.name || 'that area';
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

  async function startFillIn(regionMeta, majorOnly = false) {
    cleanup();
    const hasMajorToggle = Boolean(regionMeta.majorCount);
    const activeLabel = majorOnly && regionMeta.majorLabel ? regionMeta.majorLabel : regionMeta.unitLabel;
    const expectedCount = majorOnly && regionMeta.majorCount ? regionMeta.majorCount : regionMeta.count;

    container.innerHTML = `
      <div class="animate-in">
        <div class="quiz-header">
          <div class="quiz-header-left">
            <button type="button" class="btn btn-secondary btn-sm" id="reg-exit">&larr; Maps</button>
            <img class="flag-img" src="${flagUrl(regionMeta.cca2)}" alt="" width="34" height="25" />
            <h1 class="quiz-title">Name ${regionMeta.name}'s ${activeLabel}</h1>
          </div>
          <div class="quiz-stats-bar">
            ${
              hasMajorToggle
                ? `
              <div class="segmented" id="reg-scope-toggle">
                <button type="button" class="${majorOnly ? 'active' : ''}" data-scope="major">${regionMeta.majorLabel} (${regionMeta.majorCount})</button>
                <button type="button" class="${!majorOnly ? 'active' : ''}" data-scope="all">All (${regionMeta.count})</button>
              </div>
            `
                : ''
            }
            <div class="stat-pill" id="reg-fill-count">0 / ${expectedCount}</div>
            <div class="stat-pill" id="reg-fill-timer">00:00</div>
          </div>
        </div>

        <div class="fillin-bar">
          <div class="fillin-input-wrap">
            <input type="text" id="reg-fill-input" class="text-input" autocomplete="off" spellcheck="false" placeholder="Type any name (accents optional, auto-matches)..." />
          </div>
          <button type="button" class="btn btn-secondary" id="reg-give-up">Give Up &amp; Reveal</button>
          <button type="button" class="btn btn-primary" id="reg-restart" style="display:none;">Play Again</button>
        </div>

        <div id="reg-map-host"></div>

        <div class="card checklist-panel">
          <div style="display:flex;justify-content:space-between;align-items:center;">
            <span class="setup-label">Checklist (${expectedCount} ${activeLabel})</span>
            <span style="font-size:0.84rem;color:var(--ink-muted);" id="reg-fill-status">Keep typing!</span>
          </div>
          <div class="checklist-grid" id="reg-checklist"></div>
        </div>
      </div>
    `;

    container.querySelector('#reg-exit').addEventListener('click', renderPicker);
    container.querySelectorAll('#reg-scope-toggle button').forEach((btn) => {
      btn.addEventListener('click', () => {
        const nextMajor = btn.dataset.scope === 'major';
        if (nextMajor !== majorOnly) startFillIn(regionMeta, nextMajor);
      });
    });

    const fc = await loadRegionFeatures(regionMeta.id);
    if (!container.querySelector('#reg-map-host')) return;

    const allItems = fc.features.map((f) => f.properties);
    const targetItems =
      majorOnly && regionMeta.majorCount ? allItems.filter((it) => it.major) : allItems;
    const byId = new Map(allItems.map((it) => [it.id, it]));
    const found = new Set();
    let ended = false;
    const startTime = Date.now();

    const inputEl = container.querySelector('#reg-fill-input');
    const countEl = container.querySelector('#reg-fill-count');
    const timerEl = container.querySelector('#reg-fill-timer');
    const statusEl = container.querySelector('#reg-fill-status');
    const checklistEl = container.querySelector('#reg-checklist');
    const giveUpBtn = container.querySelector('#reg-give-up');
    const restartBtn = container.querySelector('#reg-restart');

    const dots = allItems
      .filter((it) => it.needsDot && it.center)
      .map((it) => ({ id: it.id, name: it.name, coords: it.center }));

    activeMap = createInteractiveMap(container.querySelector('#reg-map-host'), {
      featureCollection: fc,
      mode: 'region',
      regionMeta,
      dots,
      showHoverNames: (id) => (found.has(id) || ended ? byId.get(id)?.name || null : null),
    });

    function renderChecklist() {
      checklistEl.innerHTML = targetItems
        .map((it) => {
          const isFound = found.has(it.id);
          if (isFound) {
            return `<div class="checklist-item found"><span>${it.name}</span><span>&#10003;</span></div>`;
          }
          if (ended) {
            return `<div class="checklist-item missed"><span>${it.name}</span><span>&times;</span></div>`;
          }
          return `<div class="checklist-item"><span>&bull;&bull;&bull;&bull;&bull;</span></div>`;
        })
        .join('');
    }

    function finishQuiz(won) {
      ended = true;
      if (timerId) {
        clearInterval(timerId);
        timerId = null;
      }
      inputEl.disabled = true;
      giveUpBtn.style.display = 'none';
      restartBtn.style.display = 'inline-flex';
      const dur = Math.round((Date.now() - startTime) / 1000);
      const acc = Math.round((found.size / targetItems.length) * 100);
      recordRegionResult(regionMeta.id, acc, dur);

      for (const it of targetItems) {
        if (!found.has(it.id)) activeMap.setFeatureState(it.id, 'wrong');
      }
      statusEl.textContent = won
        ? `Complete! All ${targetItems.length} named in ${formatDuration(dur)}!`
        : `Finished: ${found.size} / ${targetItems.length} (${acc}%) — missed items shown in red`;
      renderChecklist();
    }

    inputEl.addEventListener('input', () => {
      if (ended) return;
      const remaining = targetItems.filter((it) => !found.has(it.id));
      const matched = matchSubdivisionInput(inputEl.value, remaining, false);
      if (matched) {
        found.add(matched.id);
        activeMap.setFeatureState(matched.id, 'correct');
        inputEl.value = '';
        countEl.textContent = `${found.size} / ${targetItems.length}`;
        statusEl.textContent = `Found ${matched.name}!`;
        renderChecklist();
        if (found.size === targetItems.length) {
          finishQuiz(true);
        }
      }
    });

    giveUpBtn.addEventListener('click', () => finishQuiz(false));
    restartBtn.addEventListener('click', () => startFillIn(regionMeta, majorOnly));

    timerId = setInterval(() => {
      timerEl.textContent = formatDuration(Math.floor((Date.now() - startTime) / 1000));
    }, 500);

    renderChecklist();
    inputEl.focus();
  }

  renderPicker();
  return cleanup;
}
