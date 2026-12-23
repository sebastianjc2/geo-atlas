import { loadWorldFeatures, shuffle } from '../data/geoLoader.js';
import { PHYSICAL_PACKS } from '../data/worldFeatures.js';
import { createInteractiveMap } from '../components/InteractiveMap.js';
import { renderQuizSummary } from '../components/QuizSummary.js';
import { matchSubdivisionInput } from '../utils/matching.js';
import { formatDuration } from '../utils/geoMath.js';
import { getProgress, recordRegionResult } from '../store/progress.js';

const PACK_ICONS = {
  oceans: `<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M2 12c2-2 4-2 6 0s4 2 6 0 4-2 6 0"/><path d="M2 17c2-2 4-2 6 0s4 2 6 0 4-2 6 0"/><path d="M2 7c2-2 4-2 6 0s4 2 6 0 4-2 6 0"/></svg>`,
  rivers: `<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M17 3c-2 3-7 4-7 8s6 5 4 10"/><path d="M10 3c-2 3-5 4-5 8s4 5 2 10"/></svg>`,
  mountains: `<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="m8 3 4 8 5-5 5 15H2L8 3z"/></svg>`,
  deserts: `<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="8" r="4"/><path d="M2 19c4-3 8-3 12 0 2.5 1.8 5.5 1.8 8 0"/></svg>`,
};

export function mountPhysicalView(container, { navigate }) {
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
            <button type="button" class="btn btn-secondary btn-sm" id="phys-back">&larr; Home</button>
            <h1 class="quiz-title">Physical Geography</h1>
          </div>
          <div class="segmented" id="phys-mode-toggle">
            <button type="button" class="${playMode === 'pinpoint' ? 'active' : ''}" data-mode="pinpoint">Pinpoint on Map</button>
            <button type="button" class="${playMode === 'fillin' ? 'active' : ''}" data-mode="fillin">Type All (Fill-In)</button>
          </div>
        </div>

        <p style="color:var(--ink-secondary);margin:0 0 20px;">
          Master Earth's oceans, seas, rivers, mountain ranges, and deserts.
          ${
            playMode === 'pinpoint'
              ? 'Click the matching feature, river line, ridge, or pin on the map.'
              : 'Type features in any order and watch them light up across the globe.'
          }
        </p>

        <div class="mode-grid">
          ${PHYSICAL_PACKS.map((p) => {
            const rec = progress.regions[`phys_${p.id}`];
            const tone =
              p.id === 'oceans' || p.id === 'rivers'
                ? ''
                : p.id === 'mountains'
                ? 'emerald'
                : 'terracotta';
            return `
              <button type="button" class="mode-card" data-pack="${p.id}">
                <div>
                  <div class="mode-icon ${tone}">${PACK_ICONS[p.id]}</div>
                  <h3 style="margin-top:14px;">${p.title}</h3>
                  <p>${p.subtitle}</p>
                </div>
                <div class="mode-card-meta">
                  <span>${
                    rec
                      ? `Best: <strong style="color:var(--success)">${rec.bestAccuracy}%</strong> · ${formatDuration(rec.bestTimeSec ?? 0)}`
                      : `${p.items.length} Features`
                  }</span>
                  <span class="mode-card-cta">Play &rarr;</span>
                </div>
              </button>
            `;
          }).join('')}
        </div>
      </div>
    `;

    container.querySelector('#phys-back').addEventListener('click', () => navigate('home'));
    container.querySelectorAll('#phys-mode-toggle button').forEach((btn) => {
      btn.addEventListener('click', () => {
        playMode = btn.dataset.mode;
        renderPicker();
      });
    });
    container.querySelectorAll('.mode-card').forEach((card) => {
      card.addEventListener('click', () => {
        const pack = PHYSICAL_PACKS.find((p) => p.id === card.dataset.pack);
        if (!pack) return;
        if (playMode === 'pinpoint') startPinpoint(pack);
        else startFillIn(pack);
      });
    });
  }

  async function startPinpoint(pack, subsetIds = null) {
    cleanup();
    const items = pack.items;
    const byId = new Map(items.map((it) => [it.id, it]));
    const quizPool = subsetIds ? items.filter((it) => subsetIds.has(it.id)) : items;
    const queue = shuffle(quizPool);

    container.innerHTML = `
      <div class="animate-in">
        <div class="quiz-header">
          <div class="quiz-header-left">
            <button type="button" class="btn btn-secondary btn-sm" id="phys-exit">&larr; Physical Packs</button>
            <h1 class="quiz-title">${pack.title}</h1>
          </div>
          <div class="quiz-stats-bar">
            <div class="stat-pill" id="phys-progress">0 / ${queue.length}</div>
            <div class="stat-pill" id="phys-acc">100%</div>
            <div class="stat-pill" id="phys-timer">00:00</div>
          </div>
        </div>

        <div class="card map-quiz-banner">
          <div class="map-target-box">
            <div>
              <div class="map-target-label">Locate on the map</div>
              <div class="map-target-name" id="phys-target">Loading map...</div>
            </div>
          </div>
          <div style="display:flex;align-items:center;gap:10px;flex-wrap:wrap;">
            <span class="map-toast info" id="phys-toast">Tap the pin or feature line directly</span>
            <button type="button" class="btn btn-secondary btn-sm" id="phys-hint">Show Hint</button>
          </div>
        </div>

        <div id="phys-map-host"></div>
      </div>
    `;

    container.querySelector('#phys-exit').addEventListener('click', renderPicker);
    const worldFc = await loadWorldFeatures();
    if (!container.querySelector('#phys-map-host')) return;

    let idx = 0;
    let firstTryScore = 0;
    let strikes = 0;
    let totalClicks = 0;
    let correctClicks = 0;
    const foundIds = new Set();
    const missed = [];
    const startTime = Date.now();

    const targetEl = container.querySelector('#phys-target');
    const progressEl = container.querySelector('#phys-progress');
    const accEl = container.querySelector('#phys-acc');
    const toastEl = container.querySelector('#phys-toast');
    const timerEl = container.querySelector('#phys-timer');
    const hintBtn = container.querySelector('#phys-hint');

    function updatePrompt() {
      if (idx >= queue.length) {
        cleanup();
        const dur = Math.round((Date.now() - startTime) / 1000);
        const acc = Math.round((firstTryScore / queue.length) * 100);
        if (!subsetIds) recordRegionResult(`phys_${pack.id}`, acc, dur);
        renderQuizSummary(container, {
          title: `Physical Geography · ${pack.title}`,
          subtitle: 'Scored on first-try accuracy',
          score: firstTryScore,
          total: queue.length,
          durationSec: dur,
          missed: missed.map((it) => ({
            name: it.name,
            detail: it.detail,
          })),
          onPlayAgain: () => startPinpoint(pack),
          onPracticeMissed:
            missed.length > 0
              ? () => startPinpoint(pack, new Set(missed.map((m) => m.id)))
              : null,
          onHome: renderPicker,
        });
        return;
      }
      strikes = 0;
      targetEl.textContent = queue[idx].name;
      progressEl.textContent = `${idx} / ${queue.length}`;
      activeMap.setBeacon(null);
    }

    activeMap = createInteractiveMap(container.querySelector('#phys-map-host'), {
      featureCollection: worldFc,
      mode: 'world',
      continent: 'World',
      overlays: items,
      overlayKind: pack.kind,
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
          const wrongName = byId.get(clickedId)?.name || 'that feature';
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

  async function startFillIn(pack) {
    cleanup();
    const items = pack.items;
    const byId = new Map(items.map((it) => [it.id, it]));
    const found = new Set();
    let ended = false;
    const startTime = Date.now();

    container.innerHTML = `
      <div class="animate-in">
        <div class="quiz-header">
          <div class="quiz-header-left">
            <button type="button" class="btn btn-secondary btn-sm" id="phys-exit">&larr; Physical Packs</button>
            <h1 class="quiz-title">Name ${pack.title}</h1>
          </div>
          <div class="quiz-stats-bar">
            <div class="stat-pill" id="phys-fill-count">0 / ${items.length}</div>
            <div class="stat-pill" id="phys-fill-timer">00:00</div>
          </div>
        </div>

        <div class="fillin-bar">
          <div class="fillin-input-wrap">
            <input type="text" id="phys-fill-input" class="text-input" autocomplete="off" spellcheck="false" placeholder="Type a name (e.g. Sahara, Nile, Andes, Pacific)..." />
          </div>
          <button type="button" class="btn btn-secondary" id="phys-giveup">Give Up &amp; Reveal</button>
          <button type="button" class="btn btn-primary" id="phys-again" style="display:none;">Play Again</button>
        </div>

        <div id="phys-map-host"></div>

        <div class="card checklist-panel">
          <div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:8px;">
            <span class="setup-label">${pack.title} (${items.length})</span>
            <span id="phys-fill-status" style="font-size:0.85rem;color:var(--ink-secondary);">Auto-matches as you type!</span>
          </div>
          <div class="checklist-grid" id="phys-checklist"></div>
        </div>
      </div>
    `;

    container.querySelector('#phys-exit').addEventListener('click', renderPicker);
    const worldFc = await loadWorldFeatures();
    if (!container.querySelector('#phys-map-host')) return;

    const inputEl = container.querySelector('#phys-fill-input');
    const countEl = container.querySelector('#phys-fill-count');
    const timerEl = container.querySelector('#phys-fill-timer');
    const statusEl = container.querySelector('#phys-fill-status');
    const checklistEl = container.querySelector('#phys-checklist');
    const giveUpBtn = container.querySelector('#phys-giveup');
    const againBtn = container.querySelector('#phys-again');

    activeMap = createInteractiveMap(container.querySelector('#phys-map-host'), {
      featureCollection: worldFc,
      mode: 'world',
      continent: 'World',
      overlays: items,
      overlayKind: pack.kind,
      showHoverNames: (id) => (found.has(id) || ended ? byId.get(id)?.name || null : null),
    });

    function renderChecklist() {
      checklistEl.innerHTML = items
        .map((it) => {
          if (found.has(it.id)) {
            return `<div class="checklist-item found"><span>${it.name}</span><span>&#10003;</span></div>`;
          }
          if (ended) {
            return `<div class="checklist-item missed"><span>${it.name}</span><span>&times;</span></div>`;
          }
          return `<div class="checklist-item"><span>&bull;&bull;&bull;&bull;&bull;</span></div>`;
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
      const acc = Math.round((found.size / items.length) * 100);
      recordRegionResult(`phys_${pack.id}`, acc, dur);
      for (const it of items) {
        if (!found.has(it.id)) activeMap.setFeatureState(it.id, 'wrong');
      }
      statusEl.textContent = won
        ? `Complete! All ${items.length} named in ${formatDuration(dur)}!`
        : `Named ${found.size} of ${items.length} (${acc}%). Missed items highlighted in terracotta.`;
      renderChecklist();
    }

    inputEl.addEventListener('input', () => {
      if (ended) return;
      const remaining = items.filter((it) => !found.has(it.id));
      const matched = matchSubdivisionInput(inputEl.value, remaining, false);
      if (matched) {
        found.add(matched.id);
        activeMap.setFeatureState(matched.id, 'correct');
        inputEl.value = '';
        countEl.textContent = `${found.size} / ${items.length}`;
        statusEl.textContent = `Found ${matched.name}! (${matched.detail})`;
        renderChecklist();
        if (found.size === items.length) finish(true);
      }
    });

    giveUpBtn.addEventListener('click', () => finish(false));
    againBtn.addEventListener('click', () => startFillIn(pack));

    timerId = setInterval(() => {
      timerEl.textContent = formatDuration(Math.floor((Date.now() - startTime) / 1000));
    }, 500);

    renderChecklist();
    inputEl.focus();
  }

  renderPicker();
  return cleanup;
}
