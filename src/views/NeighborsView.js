import {
  CONTINENTS,
  COUNTRIES,
  COUNTRY_BY_ID,
  flagUrl,
  getCountriesByContinent,
  loadWorldFeatures,
  shuffle,
} from '../data/geoLoader.js';
import { createInteractiveMap } from '../components/InteractiveMap.js';
import { renderQuizSummary } from '../components/QuizSummary.js';
import { formatDuration } from '../utils/geoMath.js';
import { recordCountryAttempt, recordQuizCompletion } from '../store/progress.js';

export function mountNeighborsView(container, { navigate }) {
  let continent = 'Europe';
  let roundSize = 8;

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

  function getBorderingPool(cont) {
    return getCountriesByContinent(cont).filter((c) => c.borders.length >= 2);
  }

  function renderSetup() {
    cleanup();
    const availableContinents = CONTINENTS.filter((c) => getBorderingPool(c).length >= 2);
    if (!availableContinents.includes(continent)) continent = 'World';
    const pool = getBorderingPool(continent);

    container.innerHTML = `
      <div class="animate-in">
        <div class="quiz-header">
          <div class="quiz-header-left">
            <button type="button" class="btn btn-secondary btn-sm" id="nb-back">&larr; Home</button>
            <h1 class="quiz-title">Borders &amp; Neighbors</h1>
          </div>
        </div>

        <div class="card setup-panel">
          <div class="setup-row">
            <div class="setup-label">Region / Continent</div>
            <div class="pill-group" id="nb-continents">
              ${availableContinents
                .map((c) => {
                  const cnt = getBorderingPool(c).length;
                  return `<button type="button" class="pill ${continent === c ? 'active' : ''}" data-continent="${c}">${c}<span class="pill-count">${cnt}</span></button>`;
                })
                .join('')}
            </div>
          </div>

          <div class="setup-row">
            <div class="setup-label">Rounds</div>
            <div class="pill-group" id="nb-size">
              ${[5, 8, 12]
                .map(
                  (sz) =>
                    `<button type="button" class="pill ${roundSize === sz ? 'active' : ''}" data-size="${sz}">${Math.min(sz, pool.length)} Countries</button>`
                )
                .join('')}
            </div>
          </div>

          <div class="setup-footer">
            <span style="color:var(--ink-secondary);font-size:0.9rem;">
              We highlight a country in maritime blue—click every nation that shares a land border with it!
            </span>
            <button type="button" class="btn btn-primary btn-lg" id="nb-start">Start Borders Quiz &rarr;</button>
          </div>
        </div>
      </div>
    `;

    container.querySelector('#nb-back').addEventListener('click', () => navigate('home'));
    container.querySelectorAll('#nb-continents .pill').forEach((btn) => {
      btn.addEventListener('click', () => {
        continent = btn.dataset.continent;
        renderSetup();
      });
    });
    container.querySelectorAll('#nb-size .pill').forEach((btn) => {
      btn.addEventListener('click', () => {
        roundSize = Number(btn.dataset.size);
        renderSetup();
      });
    });
    container.querySelector('#nb-start').addEventListener('click', () => startQuiz(pool));
  }

  async function startQuiz(pool) {
    cleanup();
    const queue = shuffle(pool).slice(0, Math.min(roundSize, pool.length));
    const worldFc = await loadWorldFeatures();

    container.innerHTML = `
      <div class="animate-in">
        <div class="quiz-header">
          <div class="quiz-header-left">
            <button type="button" class="btn btn-secondary btn-sm" id="nb-exit">&larr; Setup</button>
            <h1 class="quiz-title">Borders &amp; Neighbors · ${continent}</h1>
          </div>
          <div class="quiz-stats-bar">
            <div class="stat-pill" id="nb-round">Round 1 / ${queue.length}</div>
            <div class="stat-pill" id="nb-score">Clean 0</div>
            <div class="stat-pill" id="nb-timer">00:00</div>
          </div>
        </div>

        <div class="card map-quiz-banner">
          <div class="map-target-box">
            <img class="flag-img" id="nb-flag" src="" alt="" width="44" height="33" />
            <div>
              <div class="map-target-label">Click all land neighbors of</div>
              <div class="map-target-name" id="nb-anchor-name">Loading...</div>
            </div>
          </div>
          <div style="display:flex;align-items:center;gap:10px;flex-wrap:wrap;">
            <span class="map-toast info" id="nb-toast">Found 0 / 0</span>
            <button type="button" class="btn btn-secondary btn-sm" id="nb-reveal">Reveal Remaining</button>
            <button type="button" class="btn btn-primary btn-sm" id="nb-next" style="display:none;">Next Country &rarr;</button>
          </div>
        </div>

        <div id="nb-found-chips" class="neighbor-chips" style="margin-bottom:12px;"></div>
        <div id="nb-map-host"></div>
      </div>
    `;

    container.querySelector('#nb-exit').addEventListener('click', renderSetup);

    let idx = 0;
    let cleanRounds = 0;
    const missed = [];
    const startTime = Date.now();

    let foundNeighbors = new Set();
    let roundHadMistake = false;
    let roundFinished = false;

    const roundEl = container.querySelector('#nb-round');
    const scoreEl = container.querySelector('#nb-score');
    const timerEl = container.querySelector('#nb-timer');
    const flagEl = container.querySelector('#nb-flag');
    const nameEl = container.querySelector('#nb-anchor-name');
    const toastEl = container.querySelector('#nb-toast');
    const chipsEl = container.querySelector('#nb-found-chips');
    const revealBtn = container.querySelector('#nb-reveal');
    const nextBtn = container.querySelector('#nb-next');

    const dots = COUNTRIES.filter((c) => c.needsDot).map((c) => ({
      id: c.id,
      name: c.name,
      coords: [c.latlng[1], c.latlng[0]],
    }));

    activeMap = createInteractiveMap(container.querySelector('#nb-map-host'), {
      featureCollection: worldFc,
      mode: 'world',
      continent: 'World',
      dots,
      showHoverNames: (id) => {
        const anchor = queue[idx];
        if (!anchor) return null;
        if (id === anchor.id || foundNeighbors.has(id) || roundFinished) {
          return COUNTRY_BY_ID.get(id)?.name || null;
        }
        return null;
      },
      onSelect: (clickedId) => {
        if (roundFinished || idx >= queue.length) return;
        const anchor = queue[idx];
        if (clickedId === anchor.id) return;
        if (foundNeighbors.has(clickedId)) return;

        const isNeighbor = anchor.borders.includes(clickedId);
        if (isNeighbor) {
          foundNeighbors.add(clickedId);
          activeMap.setFeatureState(clickedId, 'correct');
          toastEl.className = 'map-toast ok';
          toastEl.textContent = `Found ${COUNTRY_BY_ID.get(clickedId)?.name}! (${foundNeighbors.size}/${anchor.borders.length})`;
          renderChips(anchor);

          if (foundNeighbors.size === anchor.borders.length) {
            finishRound(true);
          }
        } else {
          roundHadMistake = true;
          activeMap.flashFeature(clickedId, 'wrong', 600);
          const wrongName = COUNTRY_BY_ID.get(clickedId)?.name || 'That country';
          toastEl.className = 'map-toast err';
          toastEl.textContent = `${wrongName} doesn't border ${anchor.name}`;
        }
      },
    });

    function renderChips(anchor) {
      chipsEl.innerHTML = anchor.borders
        .map((bid) => {
          const c = COUNTRY_BY_ID.get(bid);
          if (!c) return '';
          if (foundNeighbors.has(bid)) {
            return `<span class="badge badge-success"><img class="flag-img" src="${flagUrl(c.cca2)}" alt="" width="18" height="13" /> ${c.name}</span>`;
          }
          if (roundFinished) {
            return `<span class="badge badge-danger"><img class="flag-img" src="${flagUrl(c.cca2)}" alt="" width="18" height="13" /> ${c.name}</span>`;
          }
          return `<span class="badge badge-neutral">? Neighbor</span>`;
        })
        .join('');
    }

    function finishRound(completedAll) {
      roundFinished = true;
      const anchor = queue[idx];
      const clean = completedAll && !roundHadMistake;
      recordCountryAttempt(anchor.id, 'neighbors', clean);
      if (clean) {
        cleanRounds += 1;
      } else {
        missed.push(anchor);
      }

      for (const bid of anchor.borders) {
        if (!foundNeighbors.has(bid)) {
          activeMap.setFeatureState(bid, 'wrong');
        }
      }
      renderChips(anchor);
      scoreEl.textContent = `Clean ${cleanRounds}`;
      revealBtn.style.display = 'none';
      nextBtn.textContent = idx + 1 === queue.length ? 'See Summary' : 'Next Country →';
      nextBtn.style.display = 'inline-flex';
      toastEl.className = `map-toast ${clean ? 'ok' : 'info'}`;
      toastEl.textContent = clean
        ? `All ${anchor.borders.length} neighbors found cleanly!`
        : `All ${anchor.borders.length} borders of ${anchor.name} shown`;
    }

    function loadRound() {
      if (idx >= queue.length) {
        cleanup();
        recordQuizCompletion();
        const dur = Math.round((Date.now() - startTime) / 1000);
        renderQuizSummary(container, {
          title: `Borders & Neighbors · ${continent}`,
          subtitle: 'Scored on error-free rounds',
          score: cleanRounds,
          total: queue.length,
          durationSec: dur,
          missed: missed.map((c) => ({
            name: c.name,
            detail: `Borders (${c.borders.length}): ${c.borders
              .map((b) => COUNTRY_BY_ID.get(b)?.name)
              .filter(Boolean)
              .join(', ')}`,
            cca2: c.cca2,
          })),
          onPlayAgain: () => startQuiz(pool),
          onPracticeMissed: missed.length > 0 ? () => startQuiz(missed) : null,
          onHome: () => navigate('home'),
        });
        return;
      }

      const anchor = queue[idx];
      foundNeighbors = new Set();
      roundHadMistake = false;
      roundFinished = false;

      roundEl.textContent = `Round ${idx + 1} / ${queue.length}`;
      flagEl.src = flagUrl(anchor.cca2);
      nameEl.textContent = `${anchor.name} (${anchor.borders.length} neighbors)`;
      toastEl.className = 'map-toast info';
      toastEl.textContent = `Found 0 / ${anchor.borders.length}`;
      revealBtn.style.display = 'inline-flex';
      nextBtn.style.display = 'none';

      activeMap.clearAllStates();
      activeMap.setFeatureState(anchor.id, 'active');
      activeMap.focusOn(anchor.id, 3.0);
      renderChips(anchor);
    }

    revealBtn.addEventListener('click', () => finishRound(false));
    nextBtn.addEventListener('click', () => {
      idx += 1;
      loadRound();
    });

    timerId = setInterval(() => {
      timerEl.textContent = formatDuration(Math.floor((Date.now() - startTime) / 1000));
    }, 500);

    loadRound();
  }

  renderSetup();
  return cleanup;
}
