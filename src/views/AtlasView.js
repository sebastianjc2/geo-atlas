import {
  CONTINENTS,
  COUNTRIES,
  COUNTRY_BY_ID,
  flagUrl,
  getCountriesByContinent,
  loadWorldFeatures,
} from '../data/geoLoader.js';
import { createInteractiveMap } from '../components/InteractiveMap.js';
import { normalizeText } from '../utils/matching.js';
import { formatArea } from '../utils/geoMath.js';
import { getCountryMastery } from '../store/progress.js';

export function mountAtlasView(container, { navigate }) {
  let continent = 'World';
  let selectedId = 'JPN';
  let activeMap = null;

  function cleanup() {
    if (activeMap) {
      activeMap.destroy();
      activeMap = null;
    }
  }

  async function render() {
    cleanup();
    const worldFc = await loadWorldFeatures();
    const pool = getCountriesByContinent(continent);
    const targetIds = new Set(pool.map((c) => c.id));
    if (!targetIds.has(selectedId)) {
      selectedId = pool[0]?.id || 'FRA';
    }

    container.innerHTML = `
      <div class="animate-in">
        <div class="quiz-header">
          <div class="quiz-header-left">
            <button type="button" class="btn btn-secondary btn-sm" id="atlas-back">&larr; Home</button>
            <h1 class="quiz-title">Atlas Explorer</h1>
          </div>
          <div class="autocomplete-wrap" style="width:min(320px,100%);">
            <input type="text" id="atlas-search" class="text-input" style="padding:8px 14px;font-size:0.92rem;" placeholder="Search any country or capital..." autocomplete="off" />
            <div class="autocomplete-list" id="atlas-ac" style="display:none;"></div>
          </div>
        </div>

        <div class="pill-group" id="atlas-continents" style="margin-bottom:16px;">
          ${CONTINENTS.map((c) => {
            const cnt = getCountriesByContinent(c).length;
            return `<button type="button" class="pill ${continent === c ? 'active' : ''}" data-continent="${c}">${c}<span class="pill-count">${cnt}</span></button>`;
          }).join('')}
        </div>

        <div class="atlas-layout">
          <div id="atlas-map-host"></div>
          <aside class="card atlas-drawer" id="atlas-drawer"></aside>
        </div>
      </div>
    `;

    container.querySelector('#atlas-back').addEventListener('click', () => navigate('home'));
    container.querySelectorAll('#atlas-continents .pill').forEach((btn) => {
      btn.addEventListener('click', () => {
        continent = btn.dataset.continent;
        render();
      });
    });

    const dots = pool
      .filter((c) => c.needsDot)
      .map((c) => ({ id: c.id, name: c.name, coords: [c.latlng[1], c.latlng[0]] }));

    activeMap = createInteractiveMap(container.querySelector('#atlas-map-host'), {
      featureCollection: worldFc,
      mode: 'world',
      continent,
      targetIds,
      dots,
      showHoverNames: true,
      onSelect: (id) => {
        selectCountry(id, false);
      },
    });

    const drawerEl = container.querySelector('#atlas-drawer');

    function selectCountry(id, shouldFocus = false) {
      const c = COUNTRY_BY_ID.get(id);
      if (!c) return;
      selectedId = id;

      activeMap.clearAllStates();
      activeMap.setFeatureState(id, 'active');
      for (const bid of c.borders) {
        if (targetIds.has(bid)) activeMap.setFeatureState(bid, 'correct2');
      }
      if (shouldFocus) {
        activeMap.focusOn(id, continent === 'World' ? 3.2 : 2.2);
      }

      const m = getCountryMastery(id);
      const capStr = c.capitals.length > 1 ? c.capitals.join(' · ') : c.capital;

      drawerEl.innerHTML = `
        <div class="atlas-country-head">
          <img class="flag-img atlas-flag" src="${flagUrl(c.cca2)}" alt="Flag of ${c.name}" />
          <div>
            <h2 style="font-size:1.45rem;">${c.name}</h2>
            <div style="font-size:0.86rem;color:var(--ink-secondary);margin-top:2px;">${c.continent} · ${c.subregion}</div>
          </div>
        </div>

        <div class="atlas-facts">
          <div class="fact-box">
            <div class="fact-label">Capital${c.capitals.length > 1 ? 's' : ''}</div>
            <div class="fact-val">${capStr}</div>
          </div>
          <div class="fact-box">
            <div class="fact-label">Area</div>
            <div class="fact-val mono">${formatArea(c.area)}</div>
          </div>
          <div class="fact-box">
            <div class="fact-label">Coordinates</div>
            <div class="fact-val mono">${c.latlng[0].toFixed(1)}°, ${c.latlng[1].toFixed(1)}°</div>
          </div>
          <div class="fact-box">
            <div class="fact-label">Your Mastery</div>
            <div class="fact-val">
              ${
                m.seen
                  ? `<span style="color:${m.mastered ? 'var(--success)' : 'var(--warning)'}">${m.accuracy}%</span> <span style="font-size:0.8rem;color:var(--ink-muted);">(${m.correct}/${m.correct + m.wrong})</span>`
                  : `<span style="color:var(--ink-muted);">Not quizzed yet</span>`
              }
            </div>
          </div>
        </div>

        <div>
          <div class="setup-label" style="margin-bottom:8px;">Land Neighbors (${c.borders.length})</div>
          ${
            c.borders.length > 0
              ? `
            <div class="neighbor-chips">
              ${c.borders
                .map((bid) => {
                  const nb = COUNTRY_BY_ID.get(bid);
                  if (!nb) return '';
                  return `
                    <button type="button" class="neighbor-chip" data-nb="${bid}">
                      <img class="flag-img" src="${flagUrl(nb.cca2)}" alt="" width="18" height="13" />
                      ${nb.name}
                    </button>
                  `;
                })
                .join('')}
            </div>
          `
              : `<span style="font-size:0.88rem;color:var(--ink-muted);">Island or maritime nation (no land borders)</span>`
          }
        </div>

        <div style="padding-top:12px;border-top:1px solid var(--border);display:flex;gap:8px;flex-wrap:wrap;">
          <button type="button" class="btn btn-primary btn-sm" id="atlas-focus-btn">Zoom to Country</button>
          <button type="button" class="btn btn-secondary btn-sm" id="atlas-quiz-btn">Quiz ${c.continent}</button>
        </div>
      `;

      drawerEl.querySelectorAll('.neighbor-chip').forEach((chip) => {
        chip.addEventListener('click', () => {
          const nbId = chip.dataset.nb;
          const nb = COUNTRY_BY_ID.get(nbId);
          if (nb && continent !== 'World' && nb.continent !== continent) {
            continent = 'World';
            selectedId = nbId;
            render();
          } else {
            selectCountry(nbId, true);
          }
        });
      });

      drawerEl.querySelector('#atlas-focus-btn').addEventListener('click', () => {
        activeMap.focusOn(id, 3.6);
      });
      drawerEl.querySelector('#atlas-quiz-btn').addEventListener('click', () => {
        navigate('map');
      });
    }

    // Search autocomplete
    const searchInput = container.querySelector('#atlas-search');
    const acEl = container.querySelector('#atlas-ac');

    searchInput.addEventListener('input', () => {
      const q = normalizeText(searchInput.value);
      if (!q) {
        acEl.style.display = 'none';
        return;
      }
      const matches = COUNTRIES.filter(
        (c) =>
          c.aliases.some((a) => normalizeText(a).includes(q)) ||
          c.capitals.some((cap) => normalizeText(cap).includes(q))
      ).slice(0, 8);

      if (!matches.length) {
        acEl.style.display = 'none';
        return;
      }
      acEl.innerHTML = matches
        .map(
          (c) => `
        <button type="button" class="autocomplete-item" data-id="${c.id}">
          <img class="flag-img" src="${flagUrl(c.cca2)}" alt="" width="24" height="18" />
          <span><strong>${c.name}</strong> <span style="color:var(--ink-muted);font-size:0.84rem;">· ${c.capital}</span></span>
        </button>
      `
        )
        .join('');
      acEl.style.display = 'block';

      acEl.querySelectorAll('.autocomplete-item').forEach((btn) => {
        btn.addEventListener('mousedown', (e) => {
          e.preventDefault();
          const chosenId = btn.dataset.id;
          const chosen = COUNTRY_BY_ID.get(chosenId);
          searchInput.value = '';
          acEl.style.display = 'none';
          if (chosen && continent !== 'World' && chosen.continent !== continent) {
            continent = 'World';
            selectedId = chosenId;
            render();
          } else {
            selectCountry(chosenId, true);
          }
        });
      });
    });

    searchInput.addEventListener('blur', () => {
      setTimeout(() => {
        acEl.style.display = 'none';
      }, 150);
    });

    selectCountry(selectedId, false);
  }

  render();
  return cleanup;
}
