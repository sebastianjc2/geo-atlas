import { CONTINENTS, COUNTRIES, getCountriesByContinent } from './geoLoader.js';

// Verified country ISO-3 sets for Seterra/GeoGuessr-style themed packs
const PACK_IDS = {
  spanish: [
    'ARG', 'BOL', 'CHL', 'COL', 'CRI', 'CUB', 'DOM', 'ECU', 'SLV', 'GNQ',
    'GTM', 'HND', 'MEX', 'NIC', 'PAN', 'PRY', 'PER', 'ESP', 'URY', 'VEN',
  ],
  french: [
    'BEL', 'BEN', 'BFA', 'BDI', 'CMR', 'CAN', 'CAF', 'TCD', 'COM', 'COG',
    'COD', 'CIV', 'DJI', 'GNQ', 'FRA', 'GAB', 'GIN', 'HTI', 'LUX', 'MDG',
    'MLI', 'MCO', 'NER', 'RWA', 'SEN', 'SYC', 'CHE', 'TGO', 'VUT',
  ],
  portuguese: ['AGO', 'BRA', 'CPV', 'GNB', 'GNQ', 'MOZ', 'PRT', 'STP', 'TLS'],
  g20: [
    'ARG', 'AUS', 'BRA', 'CAN', 'CHN', 'FRA', 'DEU', 'IND', 'IDN', 'ITA',
    'JPN', 'MEX', 'RUS', 'SAU', 'ZAF', 'KOR', 'TUR', 'GBR', 'USA',
  ],
  nato: [
    'ALB', 'BEL', 'BGR', 'CAN', 'HRV', 'CZE', 'DNK', 'EST', 'FIN', 'FRA',
    'DEU', 'GRC', 'HUN', 'ISL', 'ITA', 'LVA', 'LTU', 'LUX', 'MNE', 'NLD',
    'MKD', 'NOR', 'POL', 'PRT', 'ROU', 'SVK', 'SVN', 'ESP', 'SWE', 'TUR',
    'GBR', 'USA',
  ],
  populous30: [
    'IND', 'CHN', 'USA', 'IDN', 'PAK', 'NGA', 'BRA', 'BGD', 'RUS', 'ETH',
    'MEX', 'JPN', 'EGY', 'PHL', 'COD', 'VNM', 'IRN', 'TUR', 'DEU', 'THA',
    'GBR', 'TZA', 'FRA', 'ZAF', 'ITA', 'KEN', 'MMR', 'COL', 'KOR', 'UGA',
  ],
  caribbean: [
    'ATG', 'BHS', 'BRB', 'CUB', 'DMA', 'DOM', 'GRD', 'HTI', 'JAM', 'KNA',
    'LCA', 'VCT', 'TTO',
  ],
  centralAmerica: ['BLZ', 'CRI', 'SLV', 'GTM', 'HND', 'NIC', 'PAN'],
  mediterranean: [
    'ALB', 'DZA', 'BIH', 'HRV', 'CYP', 'EGY', 'FRA', 'GRC', 'ISR', 'ITA',
    'LBN', 'LBY', 'MLT', 'MCO', 'MNE', 'MAR', 'SVN', 'ESP', 'SYR', 'TUN',
    'TUR',
  ],
};

const byId = new Map(COUNTRIES.map((c) => [c.id, c]));

const largest30Ids = [...COUNTRIES]
  .sort((a, b) => (b.area || 0) - (a.area || 0))
  .slice(0, 30)
  .map((c) => c.id);

const smallest30Ids = [...COUNTRIES]
  .filter((c) => c.area > 0)
  .sort((a, b) => a.area - b.area)
  .slice(0, 30)
  .map((c) => c.id);

export const THEMED_PACKS = [
  {
    key: 'pack:spanish',
    label: 'Spanish-Speaking',
    ids: PACK_IDS.spanish,
    mapContinent: 'World',
    customBbox: null,
  },
  {
    key: 'pack:french',
    label: 'French-Speaking',
    ids: PACK_IDS.french,
    mapContinent: 'World',
    customBbox: null,
  },
  {
    key: 'pack:portuguese',
    label: 'Portuguese-Speaking',
    ids: PACK_IDS.portuguese,
    mapContinent: 'World',
    customBbox: null,
  },
  {
    key: 'pack:g20',
    label: 'G20 Nations',
    ids: PACK_IDS.g20,
    mapContinent: 'World',
    customBbox: null,
  },
  {
    key: 'pack:nato',
    label: 'NATO Members',
    ids: PACK_IDS.nato,
    mapContinent: 'World',
    customBbox: [
      [-145, 24],
      [46, 72],
    ],
  },
  {
    key: 'pack:largest30',
    label: '30 Largest',
    ids: largest30Ids,
    mapContinent: 'World',
    customBbox: null,
  },
  {
    key: 'pack:smallest30',
    label: '30 Smallest',
    ids: smallest30Ids,
    mapContinent: 'World',
    customBbox: null,
  },
  {
    key: 'pack:populous30',
    label: '30 Most Populous',
    ids: PACK_IDS.populous30,
    mapContinent: 'World',
    customBbox: null,
  },
  {
    key: 'pack:caribbean',
    label: 'Caribbean',
    ids: PACK_IDS.caribbean,
    mapContinent: 'North America',
    customBbox: [
      [-86, 9],
      [-58, 28],
    ],
  },
  {
    key: 'pack:central-america',
    label: 'Central America',
    ids: PACK_IDS.centralAmerica,
    mapContinent: 'North America',
    customBbox: [
      [-93, 6],
      [-76, 19],
    ],
  },
  {
    key: 'pack:mediterranean',
    label: 'Mediterranean',
    ids: PACK_IDS.mediterranean,
    mapContinent: 'Europe',
    customBbox: [
      [-10, 27],
      [42, 49],
    ],
  },
];

export const PACK_BY_KEY = new Map(THEMED_PACKS.map((p) => [p.key, p]));

export function getScopeLabel(scopeKey) {
  if (scopeKey === 'Weak Spots') return 'Weak Spots';
  if (PACK_BY_KEY.has(scopeKey)) return PACK_BY_KEY.get(scopeKey).label;
  return scopeKey;
}

export function getScopeMapConfig(scopeKey) {
  if (PACK_BY_KEY.has(scopeKey)) {
    const p = PACK_BY_KEY.get(scopeKey);
    return { continent: p.mapContinent, customBbox: p.customBbox };
  }
  if (scopeKey === 'Weak Spots') {
    return { continent: 'World', customBbox: null };
  }
  return { continent: scopeKey, customBbox: null };
}

export function getCountriesForScope(scopeKey, weakSpotsList = []) {
  if (scopeKey === 'Weak Spots') {
    return weakSpotsList.map((w) => w.country);
  }
  if (PACK_BY_KEY.has(scopeKey)) {
    return PACK_BY_KEY.get(scopeKey)
      .ids.map((id) => byId.get(id))
      .filter(Boolean);
  }
  return getCountriesByContinent(scopeKey);
}

/**
 * Render consistent Continent + Themed Pack filter pills for Capitals, Maps, Flags, and Naming.
 */
export function renderScopePillsHtml(selectedScope, { weakCount = 0 } = {}) {
  const continentPills = CONTINENTS.map((c) => {
    const cnt = getCountriesByContinent(c).length;
    return `<button type="button" class="pill ${selectedScope === c ? 'active' : ''}" data-scope="${c}">${c}<span class="pill-count">${cnt}</span></button>`;
  }).join('');

  const weakPill =
    weakCount > 0
      ? `<button type="button" class="pill ${selectedScope === 'Weak Spots' ? 'active' : ''}" data-scope="Weak Spots">Weak Spots<span class="pill-count">${weakCount}</span></button>`
      : '';

  const packPills = THEMED_PACKS.map((p) => {
    const cnt = p.ids.filter((id) => byId.has(id)).length;
    return `<button type="button" class="pill ${selectedScope === p.key ? 'active' : ''}" data-scope="${p.key}">${p.label}<span class="pill-count">${cnt}</span></button>`;
  }).join('');

  return `
    <div class="setup-row">
      <div class="setup-label">Region / Continent</div>
      <div class="pill-group scope-pills">
        ${continentPills}
        ${weakPill}
      </div>
    </div>
    <div class="setup-row">
      <div class="setup-label">Themed Country Packs</div>
      <div class="pill-group scope-pills">
        ${packPills}
      </div>
    </div>
  `;
}
