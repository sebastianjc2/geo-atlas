import {
  COUNTRIES,
  COUNTRY_BY_ID,
  flagUrl,
  loadWorldFeatures,
  pickDistractors,
  shuffle,
} from '../data/geoLoader.js';
import { createInteractiveMap } from '../components/InteractiveMap.js';
import { renderSilhouette } from '../components/SilhouetteCanvas.js';
import { renderQuizSummary } from '../components/QuizSummary.js';
import { createSeededRng, formatDuration, getTodayKey } from '../utils/geoMath.js';
import {
  getProgress,
  getTodayDailyResult,
  recordCountryAttempt,
  recordDailyCompletion,
} from '../store/progress.js';

function buildDailyQuestions(dateKey) {
  const rng = createSeededRng(`geoatlas-daily-${dateKey}`);
  const poolAll = shuffle(COUNTRIES, rng);
  const poolSil = shuffle(
    COUNTRIES.filter((c) => c.hasPolygon && c.area >= 12000),
    rng
  );
  const used = new Set();

  function takeFrom(arr) {
    for (const c of arr) {
      if (!used.has(c.id)) {
        used.add(c.id);
        return c;
      }
    }
    return arr[0];
  }

  const questions = [
    { type: 'cap-to-country', label: 'Capital → Country', country: takeFrom(poolAll) },
    { type: 'country-to-cap', label: 'Country → Capital', country: takeFrom(poolAll) },
    { type: 'flag', label: 'World Flag', country: takeFrom(poolAll) },
    { type: 'silhouette', label: 'Silhouette', country: takeFrom(poolSil) },
    { type: 'map', label: 'Map Pinpoint', country: takeFrom(poolSil) },
    { type: 'cap-to-country', label: 'Capital → Country', country: takeFrom(poolAll) },
    { type: 'flag', label: 'World Flag', country: takeFrom(poolAll) },
    { type: 'country-to-cap', label: 'Country → Capital', country: takeFrom(poolAll) },
    { type: 'silhouette', label: 'Silhouette', country: takeFrom(poolSil) },
    { type: 'map', label: 'Map Pinpoint', country: takeFrom(poolSil) },
  ];

  // Attach deterministic MC options
  return questions.map((q) => {
    const dPool = q.type === 'silhouette' ? poolSil : COUNTRIES;
    const opts = shuffle([q.country, ...pickDistractors(q.country, dPool, 3, rng)], rng);
    return { ...q, options: opts };
  });
}

export function mountDailyView(container, { navigate }) {
  const todayKey = getTodayKey();
  const existing = getTodayDailyResult();
  const progress = getProgress();

  let activeMap = null;
  let keyHandler = null;
  let timerId = null;

  function cleanup() {
    if (activeMap) {
      activeMap.destroy();
      activeMap = null;
    }
    if (keyHandler) {
      window.removeEventListener('keydown', keyHandler);
      keyHandler = null;
    }
    if (timerId) {
      clearInterval(timerId);
      timerId = null;
    }
  }

  function renderAlreadyCompleted(res) {
    cleanup();
    const squares = (res.results || []).map((r) => (r ? '🟩' : '🟥')).join('');
    const shareText = `GeoAtlas Daily (${todayKey})\nScore: ${res.score}/${res.total} · ${formatDuration(res.durationSec)}\n${squares}`;

    renderQuizSummary(container, {
      title: `Daily Challenge · ${todayKey}`,
      subtitle: `Current Streak: ${progress.daily.currentStreak} day(s) · Best: ${progress.daily.bestStreak} day(s)`,
      score: res.score,
      total: res.total,
      durationSec: res.durationSec || 0,
      missed: [],
      extraHtml: `
        <div style="padding:16px;border-radius:var(--radius-md);background:var(--bg-subtle);display:flex;flex-direction:column;gap:12px;">
          <div class="setup-label">Today's Pattern</div>
          <div style="font-size:1.4rem;letter-spacing:3px;">${squares}</div>
          <div>
            <button type="button" class="btn btn-secondary btn-sm" id="daily-copy">Copy Shareable Result</button>
            <span id="daily-copied-msg" style="margin-left:10px;font-size:0.85rem;color:var(--success);"></span>
          </div>
        </div>
      `,
      onPlayAgain: () => startDailyRun(),
      onHome: () => navigate('home'),
    });

    container.querySelector('#daily-copy')?.addEventListener('click', async () => {
      try {
        await navigator.clipboard.writeText(shareText);
        const msg = container.querySelector('#daily-copied-msg');
        if (msg) msg.textContent = 'Copied to clipboard!';
      } catch {
        // fallback ignored
      }
    });
  }

  async function startDailyRun() {
    cleanup();
    const questions = buildDailyQuestions(todayKey);
    const worldFc = await loadWorldFeatures();
    const featById = new Map(worldFc.features.map((f) => [f.id, f]));

    let idx = 0;
    const results = [];
    const missed = [];
    const startTime = Date.now();
    let elapsedSec = 0;
    let answered = false;

    function renderStep() {
      if (activeMap) {
        activeMap.destroy();
        activeMap = null;
      }
      if (keyHandler) {
        window.removeEventListener('keydown', keyHandler);
        keyHandler = null;
      }

      if (idx >= questions.length) {
        cleanup();
        const dur = Math.round((Date.now() - startTime) / 1000);
        const score = results.filter(Boolean).length;
        recordDailyCompletion(score, questions.length, results, dur);
        const squares = results.map((r) => (r ? '🟩' : '🟥')).join('');
        const shareText = `GeoAtlas Daily (${todayKey})\nScore: ${score}/${questions.length} · ${formatDuration(dur)}\n${squares}`;

        renderQuizSummary(container, {
          title: `Daily Challenge · ${todayKey}`,
          subtitle: `Streak: ${getProgress().daily.currentStreak} day(s) · Best: ${getProgress().daily.bestStreak} day(s)`,
          score,
          total: questions.length,
          durationSec: dur,
          missed: missed.map((q) => ({
            name: q.country.name,
            detail: `${q.label} · Capital: ${q.country.capital}`,
            cca2: q.country.cca2,
          })),
          extraHtml: `
            <div style="padding:16px;border-radius:var(--radius-md);background:var(--bg-subtle);display:flex;flex-direction:column;gap:10px;">
              <div class="setup-label">Today's Expedition Grid</div>
              <div style="font-size:1.35rem;letter-spacing:3px;">${squares}</div>
              <div>
                <button type="button" class="btn btn-secondary btn-sm" id="daily-copy">Copy Shareable Result</button>
                <span id="daily-copied-msg" style="margin-left:10px;font-size:0.85rem;color:var(--success);"></span>
              </div>
            </div>
          `,
          onPlayAgain: () => startDailyRun(),
          onHome: () => navigate('home'),
        });

        container.querySelector('#daily-copy')?.addEventListener('click', async () => {
          try {
            await navigator.clipboard.writeText(shareText);
            const msg = container.querySelector('#daily-copied-msg');
            if (msg) msg.textContent = 'Copied!';
          } catch {
            // ignore
          }
        });
        return;
      }

      answered = false;
      const q = questions[idx];
      const c = q.country;

      const dotsHtml = questions
        .map((_, i) => {
          let cls = '';
          if (i < results.length) cls = results[i] ? 'pass' : 'fail';
          else if (i === idx) cls = 'current';
          return `<div class="daily-dot ${cls}">${i + 1}</div>`;
        })
        .join('');

      container.innerHTML = `
        <div class="animate-in">
          <div class="quiz-header">
            <div class="quiz-header-left">
              <button type="button" class="btn btn-secondary btn-sm" id="daily-exit">&larr; Home</button>
              <h1 class="quiz-title">Daily Challenge · ${todayKey}</h1>
            </div>
            <div class="quiz-stats-bar">
              <div class="daily-dots">${dotsHtml}</div>
              <div class="stat-pill" id="daily-timer">${formatDuration(elapsedSec)}</div>
            </div>
          </div>

          <div class="${q.type === 'map' ? '' : 'quiz-stage'}">
            ${
              q.type === 'map'
                ? `
              <div class="card map-quiz-banner">
                <div class="map-target-box">
                  <img class="flag-img" src="${flagUrl(c.cca2)}" alt="" width="44" height="33" />
                  <div>
                    <div class="map-target-label">Question ${idx + 1} · Map Pinpoint</div>
                    <div class="map-target-name">Click ${c.name} on the map</div>
                  </div>
                </div>
                <div style="display:flex;align-items:center;gap:10px;">
                  <span class="map-toast info" id="daily-map-toast">One shot—click carefully!</span>
                  <button type="button" class="btn btn-primary btn-sm" id="daily-next" style="display:none;">
                    ${idx + 1 === questions.length ? 'Finish Daily' : 'Next &rarr;'}
                  </button>
                </div>
              </div>
              <div id="daily-map-host"></div>
            `
                : `
              <div class="card prompt-card">
                <div class="prompt-kicker">Question ${idx + 1} of 10 · ${q.label}</div>
                ${
                  q.type === 'cap-to-country'
                    ? `<div class="prompt-subject">${c.capital}</div><span class="badge badge-neutral">Which country has this capital?</span>`
                    : q.type === 'country-to-cap'
                    ? `<img class="flag-img prompt-flag-inline" src="${flagUrl(c.cca2)}" alt="" /><div class="prompt-subject">${c.name}</div><span class="badge badge-neutral">What is the capital?</span>`
                    : q.type === 'flag'
                    ? `<img class="prompt-flag-large" src="${flagUrl(c.cca2)}" alt="Flag" />`
                    : `<div class="silhouette-frame" id="daily-sil-canvas"></div>`
                }
              </div>

              <div class="options-grid" id="daily-options">
                ${q.options
                  .map(
                    (opt, i) => `
                  <button type="button" class="option-btn" data-id="${opt.id}">
                    <span class="option-key">${i + 1}</span>
                    <span>${q.type === 'country-to-cap' ? opt.capital : opt.name}</span>
                  </button>
                `
                  )
                  .join('')}
              </div>

              <div class="feedback-bar neutral" id="daily-fb">
                <span>Choose an answer (keys 1–4)</span>
                <button type="button" class="btn btn-primary btn-sm" id="daily-next" style="display:none;">
                  ${idx + 1 === questions.length ? 'Finish Daily' : 'Next &rarr;'}
                </button>
              </div>
            `
            }
          </div>
        </div>
      `;

      container.querySelector('#daily-exit').addEventListener('click', () => navigate('home'));
      const nextBtn = container.querySelector('#daily-next');
      function advance() {
        idx += 1;
        renderStep();
      }
      nextBtn.addEventListener('click', advance);

      if (q.type === 'map') {
        const toastEl = container.querySelector('#daily-map-toast');
        const dots = COUNTRIES.filter((x) => x.needsDot).map((x) => ({
          id: x.id,
          name: x.name,
          coords: [x.latlng[1], x.latlng[0]],
        }));
        activeMap = createInteractiveMap(container.querySelector('#daily-map-host'), {
          featureCollection: worldFc,
          mode: 'world',
          continent: 'World',
          dots,
          onSelect: (clickedId) => {
            if (answered) return;
            answered = true;
            const ok = clickedId === c.id;
            results.push(ok);
            recordCountryAttempt(c.id, 'map', ok);
            if (ok) {
              activeMap.setFeatureState(c.id, 'correct');
              toastEl.className = 'map-toast ok';
              toastEl.textContent = `Spot on! ${c.name}`;
            } else {
              missed.push(q);
              activeMap.setFeatureState(clickedId, 'wrong');
              activeMap.setFeatureState(c.id, 'hint');
              activeMap.setBeacon(c.id);
              activeMap.focusOn(c.id, 2.8);
              toastEl.className = 'map-toast err';
              toastEl.textContent = `That's ${COUNTRY_BY_ID.get(clickedId)?.name || 'wrong'} — ${c.name} is pulsing!`;
            }
            nextBtn.style.display = 'inline-flex';
            nextBtn.focus();
          },
        });
      } else {
        if (q.type === 'silhouette') {
          renderSilhouette(container.querySelector('#daily-sil-canvas'), featById.get(c.id), c);
        }
        const btns = [...container.querySelectorAll('#daily-options .option-btn')];
        const fb = container.querySelector('#daily-fb');

        function choose(btn) {
          if (answered || !btn) return;
          answered = true;
          const ok = btn.dataset.id === c.id;
          results.push(ok);
          const modeKey =
            q.type === 'flag' ? 'flags' : q.type === 'silhouette' ? 'silhouette' : 'capitals';
          recordCountryAttempt(c.id, modeKey, ok);
          if (!ok) missed.push(q);

          btns.forEach((b) => {
            b.disabled = true;
            if (b.dataset.id === c.id) b.classList.add('correct');
            else if (b === btn && !ok) b.classList.add('wrong');
          });
          fb.className = `feedback-bar ${ok ? 'success' : 'danger'}`;
          fb.querySelector('span').innerHTML = ok
            ? `Correct! <strong>${c.name}</strong> · Capital: ${c.capital}`
            : `Answer: <strong>${c.name}</strong> · Capital: ${c.capital}`;
          nextBtn.style.display = 'inline-flex';
          nextBtn.focus();
        }

        btns.forEach((b) => b.addEventListener('click', () => choose(b)));
        keyHandler = (e) => {
          if (!answered && ['1', '2', '3', '4'].includes(e.key)) choose(btns[Number(e.key) - 1]);
          else if (answered && (e.key === 'Enter' || e.key === ' ')) {
            e.preventDefault();
            advance();
          }
        };
        window.addEventListener('keydown', keyHandler);
      }
    }

    timerId = setInterval(() => {
      elapsedSec = Math.floor((Date.now() - startTime) / 1000);
      const el = container.querySelector('#daily-timer');
      if (el) el.textContent = formatDuration(elapsedSec);
    }, 500);

    renderStep();
  }

  if (existing) {
    renderAlreadyCompleted(existing);
  } else {
    startDailyRun();
  }

  return cleanup;
}
