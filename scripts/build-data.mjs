import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import * as topojsonClient from 'topojson-client';
import * as topojsonServer from 'topojson-server';
import * as topojsonSimplify from 'topojson-simplify';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '..');
const SCRATCH_NE_ADMIN1 =
  process.env.NE_ADMIN1_PATH ||
  '/home/antigravity/.gemini/jetski/brain/v1/default/jetski_remote_agents_3p_devbox/b69d345f-06c9-46ab-b723-c18cf89a9c26/scratch/ne_admin1.geojson';

const PUBLIC_DATA = path.join(ROOT, 'public', 'data');
const PUBLIC_REGIONS = path.join(PUBLIC_DATA, 'regions');
const PUBLIC_FLAGS = path.join(ROOT, 'public', 'flags');
const SRC_DATA = path.join(ROOT, 'src', 'data');

fs.mkdirSync(PUBLIC_REGIONS, { recursive: true });
fs.mkdirSync(PUBLIC_FLAGS, { recursive: true });
fs.mkdirSync(SRC_DATA, { recursive: true });

// ---------------------------------------------------------------------------
// 1. Build Countries Metadata & Normalized World 50m TopoJSON
// ---------------------------------------------------------------------------
const worldCountriesRaw = JSON.parse(
  fs.readFileSync(path.join(ROOT, 'node_modules/world-countries/countries.json'), 'utf8')
);
const world50Raw = JSON.parse(
  fs.readFileSync(path.join(ROOT, 'node_modules/world-atlas/countries-50m.json'), 'utf8')
);

// Sovereign states (193 UN members + Vatican City + Palestine + Kosovo + Taiwan = 197)
const selectedRaw = worldCountriesRaw.filter(
  (c) => c.independent === true || ['PSE', 'UNK', 'TWN', 'VAT'].includes(c.cca3)
);

const CONTINENT_OVERRIDES = {
  // Americas split cleanly into North America & South America
  // Subregion "South America" -> South America; North/Central/Caribbean -> North America
  CYP: 'Europe',
  ARM: 'Asia',
  AZE: 'Asia',
  GEO: 'Asia',
  TUR: 'Asia',
  KAZ: 'Asia',
  RUS: 'Europe',
  EGY: 'Africa',
};

const NAME_OVERRIDES = {
  USA: 'United States',
  GBR: 'United Kingdom',
  COD: 'DR Congo',
  COG: 'Republic of the Congo',
  CIV: 'Ivory Coast',
  CZE: 'Czechia',
  MKD: 'North Macedonia',
  SWZ: 'Eswatini',
  TLS: 'Timor-Leste',
  CPV: 'Cabo Verde',
  STP: 'São Tomé and Príncipe',
  FSM: 'Micronesia',
  PRK: 'North Korea',
  KOR: 'South Korea',
  LAO: 'Laos',
  MMR: 'Myanmar',
  PSE: 'Palestine',
  TWN: 'Taiwan',
  VAT: 'Vatican City',
  UNK: 'Kosovo',
  TUR: 'Turkey',
  BRN: 'Brunei',
  SYR: 'Syria',
  VNM: 'Vietnam',
  RUS: 'Russia',
  MDA: 'Moldova',
  TZA: 'Tanzania',
  BOL: 'Bolivia',
  VEN: 'Venezuela',
  IRN: 'Iran',
  BIH: 'Bosnia and Herzegovina',
  KNA: 'Saint Kitts and Nevis',
  LCA: 'Saint Lucia',
  VCT: 'Saint Vincent and the Grenadines',
  ATG: 'Antigua and Barbuda',
  TTO: 'Trinidad and Tobago',
  ARE: 'United Arab Emirates',
  CAF: 'Central African Republic',
  DOM: 'Dominican Republic',
  GNQ: 'Equatorial Guinea',
  GNB: 'Guinea-Bissau',
  MHL: 'Marshall Islands',
  PNG: 'Papua New Guinea',
  SLB: 'Solomon Islands',
  SSD: 'South Sudan',
  ZAF: 'South Africa',
};

const CAPITAL_OVERRIDES = {
  ZAF: ['Pretoria', 'Cape Town', 'Bloemfontein'],
  BOL: ['Sucre', 'La Paz'],
  LKA: ['Sri Jayawardenepura Kotte', 'Colombo'],
  CIV: ['Yamoussoukro', 'Abidjan'],
  NLD: ['Amsterdam', 'The Hague'],
  SWZ: ['Mbabane', 'Lobamba'],
  TZA: ['Dodoma', 'Dar es Salaam'],
  BEN: ['Porto-Novo', 'Cotonou'],
  MYS: ['Kuala Lumpur', 'Putrajaya'],
  MMR: ['Naypyidaw', 'Yangon'],
  PSE: ['Ramallah', 'East Jerusalem', 'Jerusalem'],
  NRU: ['Yaren'],
  CHE: ['Bern'],
  USA: ['Washington, D.C.'],
};

const EXTRA_ALIASES = {
  USA: ['US', 'U.S.', 'U.S.A.', 'America', 'United States of America'],
  GBR: ['UK', 'U.K.', 'Britain', 'Great Britain', 'England'],
  ARE: ['UAE', 'Emirates'],
  COD: ['DRC', 'Democratic Republic of the Congo', 'Congo-Kinshasa', 'Zaire'],
  COG: ['Congo', 'Congo-Brazzaville', 'Republic of Congo'],
  CIV: ["Cote d'Ivoire", 'Côte d’Ivoire', "Côte d'Ivoire"],
  CZE: ['Czech Republic'],
  MKD: ['Macedonia', 'FYROM'],
  SWZ: ['Swaziland'],
  TLS: ['East Timor'],
  CPV: ['Cape Verde'],
  STP: ['Sao Tome and Principe', 'Sao Tome'],
  FSM: ['Federated States of Micronesia'],
  PRK: ['DPRK', "Democratic People's Republic of Korea"],
  KOR: ['Republic of Korea', 'ROK'],
  MMR: ['Burma'],
  TUR: ['Turkiye', 'Türkiye'],
  NLD: ['Holland', 'The Netherlands'],
  VAT: ['Vatican', 'Holy See'],
  BIH: ['Bosnia', 'Bosnia & Herzegovina'],
  CAF: ['CAR'],
  DOM: ['DR'],
  PNG: ['PNG'],
  TTO: ['Trinidad', 'Trinidad & Tobago'],
  ATG: ['Antigua', 'Antigua & Barbuda'],
  KNA: ['St Kitts', 'St. Kitts and Nevis', 'Saint Kitts'],
  LCA: ['St Lucia', 'St. Lucia'],
  VCT: ['St Vincent', 'St. Vincent and the Grenadines', 'Saint Vincent'],
  BHS: ['The Bahamas'],
  GMB: ['The Gambia'],
  LAO: ["Lao People's Democratic Republic"],
  RUS: ['Russian Federation'],
  BRN: ['Brunei Darussalam'],
  KHM: ['Kampuchea'],
  SYR: ['Syrian Arab Republic'],
  VNM: ['Viet Nam'],
  TWN: ['Republic of China', 'ROC'],
  PSE: ['State of Palestine'],
  UNK: ['Republic of Kosovo'],
  MHL: ['Marshalls'],
  SLB: ['Solomons'],
  SGP: ['Republic of Singapore'],
  PHL: ['The Philippines'],
};

// Microstate / small island coordinates override for better pin placement
const LATLNG_OVERRIDES = {
  SGP: [1.3521, 103.8198],
  VAT: [41.9029, 12.4534],
  MCO: [43.7384, 7.4246],
  SMR: [43.9424, 12.4578],
  LIE: [47.166, 9.5554],
  AND: [42.5063, 1.5218],
  MLT: [35.9375, 14.3754],
  LUX: [49.8153, 6.1296],
  BHR: [26.0667, 50.5577],
  MDV: [3.2028, 73.2207],
  SYC: [-4.6796, 55.492],
  MUS: [-20.3484, 57.5522],
  COM: [-11.875, 43.8722],
  CPV: [16.0021, -24.0132],
  STP: [0.1864, 6.6131],
  TUV: [-7.1095, 177.6493],
  NRU: [-0.5228, 166.9315],
  PLW: [7.515, 134.5825],
  MHL: [7.1315, 171.1845],
  FSM: [6.8874, 158.215],
  KIR: [1.8709, -157.363],
  TON: [-21.179, -175.1982],
  WSM: [-13.759, -172.1046],
  VUT: [-15.3767, 166.9592],
  FJI: [-17.7134, 178.065],
  BRB: [13.1939, -59.5432],
  GRD: [12.1165, -61.679],
  LCA: [13.9094, -60.9789],
  VCT: [13.2528, -61.1971],
  DMA: [15.415, -61.371],
  ATG: [17.0608, -61.7964],
  KNA: [17.3578, -62.783],
  TTO: [10.6918, -61.2225],
  BRN: [4.5353, 114.7277],
  TLS: [-8.8742, 125.7275],
  QAT: [25.3548, 51.1839],
  KWT: [29.3117, 47.4818],
  LBN: [33.8547, 35.8623],
  CYP: [35.1264, 33.4299],
  PSE: [31.9522, 35.2332],
  GMB: [13.4432, -15.3101],
  DJI: [11.8251, 42.5903],
  SWZ: [-26.5225, 31.4659],
  LSO: [-29.61, 28.2336],
  RWA: [-1.9403, 29.8739],
  BDI: [-3.3731, 29.9189],
  GNQ: [1.6508, 10.2679],
  GNB: [11.8037, -15.1804],
  MNE: [42.7087, 19.3744],
  UNK: [42.6026, 20.903],
  SLV: [13.7942, -88.8965],
  BLZ: [17.1899, -88.4976],
  JAM: [18.1096, -77.2975],
  BHS: [25.0343, -77.3963],
  FRA: [46.6034, 2.2137],
  USA: [39.8283, -98.5795],
  RUS: [61.524, 105.3188],
  CAN: [56.1304, -106.3468],
  AUS: [-25.2744, 133.7751],
  NZL: [-40.9006, 174.886],
  IDN: [-2.5489, 118.0149],
  JPN: [36.2048, 138.2529],
  PHL: [12.8797, 121.774],
  MYS: [4.2105, 101.9758],
  NOR: [60.472, 8.4689],
  CHL: [-35.6751, -71.543],
  KIR: [1.4518, 172.9717],
};

function getContinent(c) {
  if (CONTINENT_OVERRIDES[c.cca3]) return CONTINENT_OVERRIDES[c.cca3];
  if (c.region === 'Americas') {
    return c.subregion === 'South America' ? 'South America' : 'North America';
  }
  return c.region; // Africa, Asia, Europe, Oceania
}

// Map ccn3 -> cca3
const ccn3ToId = new Map();
const idSet = new Set();

const countries = selectedRaw.map((c) => {
  const id = c.cca3 === 'UNK' ? 'XKX' : c.cca3;
  const cca2 = c.cca2.toLowerCase();
  if (c.ccn3) ccn3ToId.set(c.ccn3.padStart(3, '0'), id);
  idSet.add(id);

  const name = NAME_OVERRIDES[c.cca3] || c.name.common;
  const capitals = CAPITAL_OVERRIDES[c.cca3] || c.capital || [];
  const primaryCapital = capitals[0] || '';
  const latlng = LATLNG_OVERRIDES[c.cca3] || c.latlng;
  const area = Math.round(c.area || 0);

  const aliasSet = new Set([
    name,
    c.name.common,
    c.name.official,
    ...(EXTRA_ALIASES[c.cca3] || []),
  ]);
  // Add short clean alt spellings (avoid 2-letter codes except US/UK/DR handled explicitly)
  for (const alt of c.altSpellings || []) {
    if (alt.length >= 4 && !alt.includes('Republic of') && alt.length < 40) {
      aliasSet.add(alt);
    }
  }

  const needsDot =
    area < 22000 ||
    ['FJI', 'SLB', 'VUT', 'BHS', 'JAM', 'CYP', 'LBN', 'QAT', 'KWT', 'TLS', 'GMB', 'MNE', 'XKX', 'PSE', 'SWZ', 'DJI', 'SLV', 'BLZ', 'HTI', 'PRI', 'ISR'].includes(id);

  return {
    id,
    cca2,
    name,
    capital: primaryCapital,
    capitals,
    continent: getContinent(c),
    subregion: c.subregion || getContinent(c),
    latlng,
    area,
    rawBorders: (c.borders || []).map((b) => (b === 'UNK' ? 'XKX' : b)),
    aliases: [...aliasSet],
    needsDot,
  };
});

// Make borders strictly symmetric and filtered to our 197 sovereign countries
const byId = new Map(countries.map((c) => [c.id, c]));
for (const c of countries) {
  c.borders = [];
}
for (const c of countries) {
  for (const b of c.rawBorders) {
    if (byId.has(b) && b !== c.id) {
      if (!c.borders.includes(b)) c.borders.push(b);
      const other = byId.get(b);
      if (!other.borders.includes(c.id)) other.borders.push(c.id);
    }
  }
}
for (const c of countries) {
  c.borders.sort();
  delete c.rawBorders;
}

countries.sort((a, b) => a.name.localeCompare(b.name));

// Normalize world-atlas 50m TopoJSON so geometries have id = cca3 (and filter Antarctica out of quiz targets while keeping decorative or excluding)
const world50Normalized = JSON.parse(JSON.stringify(world50Raw));
const matchedInWorld = new Set();
const keptGeoms = [];

for (const geom of world50Normalized.objects.countries.geometries) {
  const numId = geom.id ? String(geom.id).padStart(3, '0') : null;
  let iso3 = numId ? ccn3ToId.get(numId) : null;
  if (!iso3 && geom.properties?.name === 'Kosovo') {
    iso3 = 'XKX';
  }
  // Exclude Antarctica from interactive map to give full focus to populated continents
  if (numId === '010') continue;

  if (iso3) {
    geom.id = iso3;
    geom.properties = { id: iso3, name: byId.get(iso3).name, sovereign: true };
    matchedInWorld.add(iso3);
  } else {
    // Non-sovereign territories (Greenland, Puerto Rico, French Guiana, Western Sahara, etc.) kept as muted background context
    geom.id = `TERR_${geom.id || geom.properties?.name || 'X'}`;
    geom.properties = {
      id: geom.id,
      name: geom.properties?.name || '',
      sovereign: false,
    };
  }
  keptGeoms.push(geom);
}
world50Normalized.objects.countries.geometries = keptGeoms;

// Mark which countries have a polygon in world50
for (const c of countries) {
  c.hasPolygon = matchedInWorld.has(c.id);
  if (!c.hasPolygon) c.needsDot = true;
}

// Copy crisp 4x3 SVG flags for all 197 countries into public/flags/
let copiedFlags = 0;
for (const c of countries) {
  const srcFlag = path.join(ROOT, 'node_modules/flag-icons/flags/4x3', `${c.cca2}.svg`);
  const dstFlag = path.join(PUBLIC_FLAGS, `${c.cca2}.svg`);
  if (fs.existsSync(srcFlag)) {
    fs.copyFileSync(srcFlag, dstFlag);
    copiedFlags++;
  } else {
    console.warn(`Missing flag SVG for ${c.id} (${c.cca2})`);
  }
}

fs.writeFileSync(path.join(SRC_DATA, 'countries.json'), JSON.stringify(countries, null, 2));
fs.writeFileSync(path.join(PUBLIC_DATA, 'world-50m.json'), JSON.stringify(world50Normalized));

console.log(`Built countries.json: ${countries.length} countries (${matchedInWorld.size} with polygons, ${copiedFlags} SVG flags)`);
const byCont = {};
for (const c of countries) byCont[c.continent] = (byCont[c.continent] || 0) + 1;
console.log('By continent:', byCont);

// ---------------------------------------------------------------------------
// 2. Build 10 Sub-National (States / Provinces) TopoJSONs
// ---------------------------------------------------------------------------
const neAdmin1 = JSON.parse(fs.readFileSync(SCRATCH_NE_ADMIN1, 'utf8'));

// Strip macrons/diacritics helper for clean display or aliases
function stripDiacritics(str) {
  return str.normalize('NFD').replace(/[\u0300-\u036f]/g, '');
}

const DEU_ENGLISH = {
  Bayern: 'Bavaria',
  'Nordrhein-Westfalen': 'North Rhine-Westphalia',
  Niedersachsen: 'Lower Saxony',
  'Baden-Württemberg': 'Baden-Württemberg',
  'Rheinland-Pfalz': 'Rhineland-Palatinate',
  Sachsen: 'Saxony',
  'Sachsen-Anhalt': 'Saxony-Anhalt',
  Thüringen: 'Thuringia',
  Hessen: 'Hesse',
  'Mecklenburg-Vorpommern': 'Mecklenburg-Vorpommern',
  'Schleswig-Holstein': 'Schleswig-Holstein',
  Brandenburg: 'Brandenburg',
  Berlin: 'Berlin',
  Hamburg: 'Hamburg',
  Bremen: 'Bremen',
  Saarland: 'Saarland',
};

const ESP_REGION_NAMES = {
  Andalucía: { name: 'Andalusia', aliases: ['Andalucia', 'Andalucía'] },
  Aragón: { name: 'Aragon', aliases: ['Aragon', 'Aragón'] },
  Asturias: { name: 'Asturias', aliases: ['Principality of Asturias'] },
  'Islas Baleares': { name: 'Balearic Islands', aliases: ['Islas Baleares', 'Illes Balears', 'Baleares'] },
  'País Vasco': { name: 'Basque Country', aliases: ['Pais Vasco', 'País Vasco', 'Euskadi'] },
  'Canary Is.': { name: 'Canary Islands', aliases: ['Islas Canarias', 'Canarias'] },
  Cantabria: { name: 'Cantabria', aliases: [] },
  'Castilla y León': { name: 'Castile and León', aliases: ['Castilla y Leon', 'Castilla y León', 'Castile and Leon'] },
  'Castilla-La Mancha': { name: 'Castilla-La Mancha', aliases: ['Castile-La Mancha'] },
  Cataluña: { name: 'Catalonia', aliases: ['Cataluna', 'Cataluña', 'Catalunya'] },
  Extremadura: { name: 'Extremadura', aliases: [] },
  Galicia: { name: 'Galicia', aliases: [] },
  'La Rioja': { name: 'La Rioja', aliases: ['Rioja'] },
  Madrid: { name: 'Community of Madrid', aliases: ['Madrid', 'Comunidad de Madrid'] },
  Murcia: { name: 'Murcia', aliases: ['Region of Murcia'] },
  'Foral de Navarra': { name: 'Navarre', aliases: ['Navarra', 'Foral de Navarra'] },
  Valenciana: { name: 'Valencian Community', aliases: ['Valencia', 'Comunidad Valenciana', 'Valenciana'] },
};

const CHN_OVERRIDES = {
  'Inner Mongol': { name: 'Inner Mongolia', aliases: ['Nei Mongol', 'Inner Mongol'] },
  Xizang: { name: 'Tibet', aliases: ['Xizang', 'Tibet Autonomous Region'] },
};

const MEX_OVERRIDES = {
  'Distrito Federal': { name: 'Mexico City', aliases: ['CDMX', 'Ciudad de Mexico', 'Distrito Federal', 'DF'] },
  México: { name: 'State of Mexico', aliases: ['Estado de Mexico', 'Edomex', 'Mexico State', 'Mexico'] },
};

const REGION_CONFIGS = [
  {
    id: 'USA',
    name: 'United States',
    cca2: 'us',
    unitLabel: 'States',
    projection: 'albersUsa',
    simplifyWeight: 0.0008,
    filter: (f) => f.properties.adm0_a3 === 'USA' && f.properties.name && f.properties.name !== 'District of Columbia',
    mapFeature: (f) => ({
      id: f.properties.postal || f.properties.iso_3166_2,
      name: f.properties.name,
      type: 'State',
      aliases: [f.properties.name, f.properties.postal].filter(Boolean),
      needsDot: ['RI', 'DE', 'CT', 'NJ', 'MD', 'MA', 'NH', 'VT', 'HI'].includes(f.properties.postal),
    }),
  },
  {
    id: 'MEX',
    name: 'Mexico',
    cca2: 'mx',
    unitLabel: 'States',
    projection: 'mercator',
    simplifyWeight: 0.0008,
    filter: (f) => f.properties.adm0_a3 === 'MEX' && Boolean(f.properties.name),
    mapFeature: (f) => {
      const ov = MEX_OVERRIDES[f.properties.name];
      const name = ov ? ov.name : f.properties.name;
      return {
        id: f.properties.iso_3166_2 || f.properties.adm1_code,
        name,
        type: f.properties.name === 'Distrito Federal' ? 'Capital City' : 'State',
        aliases: [name, stripDiacritics(name), f.properties.name, ...(ov?.aliases || [])],
        needsDot: ['Distrito Federal', 'Tlaxcala', 'Morelos', 'Aguascalientes', 'Colima', 'Querétaro'].includes(f.properties.name),
      };
    },
  },
  {
    id: 'IND',
    name: 'India',
    cca2: 'in',
    unitLabel: 'States & UTs',
    projection: 'mercator',
    simplifyWeight: 0.0008,
    filter: (f) => f.properties.adm0_a3 === 'IND' && Boolean(f.properties.name),
    mapFeature: (f) => {
      const utNames = new Set([
        'Ladakh',
        'Jammu and Kashmir',
        'Delhi',
        'Chandigarh',
        'Puducherry',
        'Lakshadweep',
        'Andaman and Nicobar',
        'Dadra and Nagar Haveli and Daman and Diu',
      ]);
      const rawName = f.properties.name;
      const displayName =
        rawName === 'Andaman and Nicobar' ? 'Andaman and Nicobar Islands' : rawName;
      const aliases = [displayName, rawName];
      if (rawName === 'Odisha') aliases.push('Orissa');
      if (rawName === 'Uttarakhand') aliases.push('Uttaranchal');
      if (rawName === 'Puducherry') aliases.push('Pondicherry');
      if (rawName === 'Delhi') aliases.push('New Delhi', 'NCT of Delhi');
      if (rawName === 'Dadra and Nagar Haveli and Daman and Diu') aliases.push('Daman and Diu', 'Dadra and Nagar Haveli');
      return {
        id: f.properties.iso_3166_2 || f.properties.adm1_code,
        name: displayName,
        type: utNames.has(rawName) ? 'Union Territory' : 'State',
        aliases,
        needsDot: [
          'Delhi',
          'Chandigarh',
          'Goa',
          'Sikkim',
          'Puducherry',
          'Lakshadweep',
          'Andaman and Nicobar',
          'Dadra and Nagar Haveli and Daman and Diu',
          'Tripura',
        ].includes(rawName),
      };
    },
  },
  {
    id: 'CAN',
    name: 'Canada',
    cca2: 'ca',
    unitLabel: 'Provinces & Territories',
    projection: 'conicConformal',
    rotate: [96, 0],
    parallels: [49, 77],
    simplifyWeight: 0.003,
    filter: (f) => f.properties.adm0_a3 === 'CAN' && Boolean(f.properties.name),
    mapFeature: (f) => {
      const name = f.properties.name === 'Québec' ? 'Quebec' : f.properties.name;
      const aliases = [name, f.properties.name, f.properties.postal].filter(Boolean);
      if (name === 'Prince Edward Island') aliases.push('PEI');
      if (name === 'Newfoundland and Labrador') aliases.push('Newfoundland');
      if (name === 'British Columbia') aliases.push('BC');
      if (name === 'Northwest Territories') aliases.push('NWT');
      return {
        id: f.properties.postal || f.properties.iso_3166_2,
        name,
        type: f.properties.type_en || 'Province',
        aliases,
        needsDot: ['Prince Edward Island', 'Nova Scotia', 'New Brunswick'].includes(name),
      };
    },
  },
  {
    id: 'BRA',
    name: 'Brazil',
    cca2: 'br',
    unitLabel: 'States',
    projection: 'mercator',
    simplifyWeight: 0.001,
    filter: (f) => f.properties.adm0_a3 === 'BRA' && Boolean(f.properties.name),
    mapFeature: (f) => {
      const name = f.properties.name === 'Distrito Federal' ? 'Federal District (Brasília)' : f.properties.name;
      return {
        id: f.properties.postal || f.properties.iso_3166_2,
        name,
        type: f.properties.name === 'Distrito Federal' ? 'Federal District' : 'State',
        aliases: [
          name,
          stripDiacritics(name),
          f.properties.name,
          stripDiacritics(f.properties.name),
          f.properties.postal,
          ...(f.properties.name === 'Distrito Federal' ? ['Distrito Federal', 'Brasilia', 'Brasília', 'DF'] : []),
        ].filter(Boolean),
        needsDot: ['Distrito Federal', 'Sergipe', 'Alagoas', 'Rio de Janeiro', 'Espírito Santo'].includes(f.properties.name),
      };
    },
  },
  {
    id: 'AUS',
    name: 'Australia',
    cca2: 'au',
    unitLabel: 'States & Territories',
    projection: 'mercator',
    simplifyWeight: 0.002,
    filter: (f) =>
      f.properties.adm0_a3 === 'AUS' &&
      Boolean(f.properties.name) &&
      !['Jervis Bay Territory', 'Macquarie Island', 'Lord Howe Island'].includes(f.properties.name),
    mapFeature: (f) => ({
      id: f.properties.postal || f.properties.iso_3166_2,
      name: f.properties.name,
      type: f.properties.type_en || 'State',
      aliases: [
        f.properties.name,
        f.properties.postal,
        ...(f.properties.name === 'Australian Capital Territory' ? ['ACT', 'Canberra'] : []),
        ...(f.properties.name === 'New South Wales' ? ['NSW'] : []),
        ...(f.properties.name === 'Western Australia' ? ['WA'] : []),
        ...(f.properties.name === 'South Australia' ? ['SA'] : []),
        ...(f.properties.name === 'Northern Territory' ? ['NT'] : []),
        ...(f.properties.name === 'Queensland' ? ['QLD'] : []),
        ...(f.properties.name === 'Victoria' ? ['VIC'] : []),
        ...(f.properties.name === 'Tasmania' ? ['TAS'] : []),
      ].filter(Boolean),
      needsDot: f.properties.name === 'Australian Capital Territory',
    }),
  },
  {
    id: 'CHN',
    name: 'China',
    cca2: 'cn',
    unitLabel: 'Provinces & Regions',
    projection: 'mercator',
    simplifyWeight: 0.0015,
    filter: (f) =>
      f.properties.adm0_a3 === 'CHN' &&
      Boolean(f.properties.name) &&
      f.properties.name !== 'Paracel Islands',
    mapFeature: (f) => {
      const ov = CHN_OVERRIDES[f.properties.name];
      const name = ov ? ov.name : f.properties.name;
      return {
        id: f.properties.iso_3166_2 || f.properties.adm1_code,
        name,
        type: f.properties.type_en || 'Province',
        aliases: [name, f.properties.name, ...(ov?.aliases || [])],
        needsDot: ['Beijing', 'Tianjin', 'Shanghai', 'Hainan', 'Ningxia'].includes(name),
      };
    },
  },
  {
    id: 'DEU',
    name: 'Germany',
    cca2: 'de',
    unitLabel: 'States (Bundesländer)',
    projection: 'mercator',
    simplifyWeight: 0.0004,
    filter: (f) => f.properties.adm0_a3 === 'DEU' && Boolean(f.properties.name),
    mapFeature: (f) => {
      const name = DEU_ENGLISH[f.properties.name] || f.properties.name;
      return {
        id: f.properties.iso_3166_2 || f.properties.adm1_code,
        name,
        type: 'State',
        aliases: [
          name,
          stripDiacritics(name),
          f.properties.name,
          stripDiacritics(f.properties.name),
        ],
        needsDot: ['Berlin', 'Hamburg', 'Bremen', 'Saarland'].includes(name),
      };
    },
  },
  {
    id: 'ESP',
    name: 'Spain',
    cca2: 'es',
    unitLabel: 'Autonomous Communities',
    projection: 'mercator',
    simplifyWeight: 0.0005,
    dissolveByRegion: true,
    filter: (f) =>
      f.properties.adm0_a3 === 'ESP' &&
      Boolean(f.properties.region) &&
      !['Ceuta', 'Melilla'].includes(f.properties.region),
  },
  {
    id: 'JPN',
    name: 'Japan',
    cca2: 'jp',
    unitLabel: 'Prefectures',
    projection: 'mercator',
    simplifyWeight: 0.0004,
    filter: (f) => f.properties.adm0_a3 === 'JPN' && Boolean(f.properties.name),
    mapFeature: (f) => {
      const cleanName = stripDiacritics(f.properties.name);
      return {
        id: f.properties.iso_3166_2 || f.properties.adm1_code,
        name: cleanName,
        type: f.properties.type_en || 'Prefecture',
        aliases: [cleanName, f.properties.name],
        needsDot: ['Tokyo', 'Osaka', 'Kagawa', 'Okinawa', 'Kanagawa', 'Nara', 'Saga'].includes(cleanName),
      };
    },
  },
];

// Helper to compute rough bounding-box center [lng, lat] for a GeoJSON geometry
function computeFeatureCenter(geom) {
  let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity;
  // For MultiPolygon, use the largest polygon (by vertex/bbox area) so islands don't drag center into ocean
  function bboxOfRing(ring) {
    let x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity;
    for (const [x, y] of ring) {
      if (x < x0) x0 = x;
      if (x > x1) x1 = x;
      if (y < y0) y0 = y;
      if (y > y1) y1 = y;
    }
    return [x0, y0, x1, y1];
  }
  if (geom.type === 'Polygon') {
    const [x0, y0, x1, y1] = bboxOfRing(geom.coordinates[0]);
    return [(x0 + x1) / 2, (y0 + y1) / 2];
  }
  if (geom.type === 'MultiPolygon') {
    let bestArea = -1;
    let bestCenter = [0, 0];
    for (const poly of geom.coordinates) {
      const [x0, y0, x1, y1] = bboxOfRing(poly[0]);
      const a = (x1 - x0) * (y1 - y0);
      if (a > bestArea) {
        bestArea = a;
        bestCenter = [(x0 + x1) / 2, (y0 + y1) / 2];
      }
    }
    return bestCenter;
  }
  return [0, 0];
}

const regionManifest = [];

for (const cfg of REGION_CONFIGS) {
  let features = [];

  if (cfg.dissolveByRegion) {
    // Convert provinces to topology, then merge by region for clean Autonomous Communities!
    const rawFeats = neAdmin1.features.filter(cfg.filter);
    const rawFc = { type: 'FeatureCollection', features: rawFeats };
    const tempTopo = topojsonServer.topology({ provinces: rawFc }, 1e5);
    const byReg = new Map();
    for (const g of tempTopo.objects.provinces.geometries) {
      const reg = g.properties.region;
      if (!byReg.has(reg)) byReg.set(reg, []);
      byReg.get(reg).push(g);
    }
    for (const [regKey, geoms] of byReg.entries()) {
      const mergedGeom = topojsonClient.merge(tempTopo, geoms);
      const meta = ESP_REGION_NAMES[regKey] || { name: regKey, aliases: [] };
      const center = computeFeatureCenter(mergedGeom);
      features.push({
        type: 'Feature',
        id: `ES-${meta.name.toUpperCase().replace(/[^A-Z]/g, '').slice(0, 6)}`,
        properties: {
          id: `ES-${meta.name.toUpperCase().replace(/[^A-Z]/g, '').slice(0, 6)}`,
          name: meta.name,
          type: 'Autonomous Community',
          aliases: [...new Set([meta.name, stripDiacritics(meta.name), ...meta.aliases])],
          needsDot: ['La Rioja', 'Cantabria', 'Community of Madrid', 'Balearic Islands', 'Canary Islands', 'Basque Country', 'Murcia'].includes(meta.name),
          center,
        },
        geometry: mergedGeom,
      });
    }
  } else {
    const rawFeats = neAdmin1.features.filter(cfg.filter);
    features = rawFeats.map((f) => {
      const meta = cfg.mapFeature(f);
      const center =
        typeof f.properties.longitude === 'number' && typeof f.properties.latitude === 'number'
          ? [f.properties.longitude, f.properties.latitude]
          : computeFeatureCenter(f.geometry);
      return {
        type: 'Feature',
        id: meta.id,
        properties: {
          id: meta.id,
          name: meta.name,
          type: meta.type,
          aliases: [...new Set(meta.aliases)],
          needsDot: Boolean(meta.needsDot),
          center,
        },
        geometry: f.geometry,
      };
    });
  }

  // Sort features alphabetically by name
  features.sort((a, b) => a.properties.name.localeCompare(b.properties.name));

  // Build compact quantized & simplified TopoJSON
  const fc = { type: 'FeatureCollection', features };
  let topo = topojsonServer.topology({ regions: fc });
  topo = topojsonSimplify.presimplify(topo);
  topo = topojsonSimplify.simplify(topo, cfg.simplifyWeight);
  topo = topojsonClient.quantize(topo, 1e4);

  const outFile = path.join(PUBLIC_REGIONS, `${cfg.id}.json`);
  const jsonStr = JSON.stringify(topo);
  fs.writeFileSync(outFile, jsonStr);

  regionManifest.push({
    id: cfg.id,
    name: cfg.name,
    cca2: cfg.cca2,
    unitLabel: cfg.unitLabel,
    count: features.length,
    projection: cfg.projection,
    rotate: cfg.rotate || null,
    parallels: cfg.parallels || null,
    file: `./data/regions/${cfg.id}.json`,
  });

  console.log(
    `Built ${cfg.id}.json: ${features.length} ${cfg.unitLabel} (${(jsonStr.length / 1024).toFixed(1)} KB)`
  );
}

// ---------------------------------------------------------------------------
// 3. Build Puerto Rico (78 Municipalities) from US Census us-atlas counties-10m
// ---------------------------------------------------------------------------
{
  const prFlagSrc = path.join(ROOT, 'node_modules/flag-icons/flags/4x3/pr.svg');
  const prFlagDst = path.join(PUBLIC_FLAGS, 'pr.svg');
  if (fs.existsSync(prFlagSrc)) fs.copyFileSync(prFlagSrc, prFlagDst);

  const usCounties = JSON.parse(
    fs.readFileSync(path.join(ROOT, 'node_modules/us-atlas/counties-10m.json'), 'utf8')
  );
  const prGeoms = usCounties.objects.counties.geometries.filter((g) =>
    String(g.id).startsWith('72')
  );
  const prFcRaw = topojsonClient.feature(usCounties, {
    type: 'GeometryCollection',
    geometries: prGeoms,
  });

  const PR_MAJOR_CITIES = new Set([
    'San Juan',
    'Bayamón',
    'Carolina',
    'Ponce',
    'Caguas',
    'Guaynabo',
    'Mayagüez',
    'Trujillo Alto',
    'Arecibo',
    'Fajardo',
    'Guayama',
    'Humacao',
    'Aguadilla',
    'Vega Baja',
    'Manatí',
    'Cayey',
    'Cabo Rojo',
    'Rincón',
    'Vieques',
    'Culebra',
  ]);

  const PR_SMALL_DOTS = new Set([
    'Cataño',
    'Hormigueros',
    'Culebra',
    'Rincón',
    'San Juan',
    'Florida',
    'Arroyo',
    'Maunabo',
    'Trujillo Alto',
    'Guaynabo',
    'Toa Baja',
    'Barceloneta',
    'Dorado',
    'Quebradillas',
    'Ceiba',
    'Vieques',
  ]);

  const prFeatures = prFcRaw.features.map((f) => {
    const name = f.properties.name;
    const id = `PR-${f.id}`;
    const center = computeFeatureCenter(f.geometry);
    const aliases = [name, stripDiacritics(name)];
    if (name === 'San Juan') aliases.push('SJ', 'Old San Juan');
    if (name === 'Mayagüez') aliases.push('Mayaguez');
    return {
      type: 'Feature',
      id,
      properties: {
        id,
        name,
        type: 'Municipality',
        major: PR_MAJOR_CITIES.has(name),
        aliases: [...new Set(aliases)],
        needsDot: PR_SMALL_DOTS.has(name),
        center,
      },
      geometry: f.geometry,
    };
  });

  prFeatures.sort((a, b) => a.properties.name.localeCompare(b.properties.name, 'es'));

  const prFc = { type: 'FeatureCollection', features: prFeatures };
  let prTopo = topojsonServer.topology({ regions: prFc });
  prTopo = topojsonSimplify.presimplify(prTopo);
  prTopo = topojsonSimplify.simplify(prTopo, 0.00001);
  prTopo = topojsonClient.quantize(prTopo, 1e4);

  const prOut = path.join(PUBLIC_REGIONS, 'PRI.json');
  const prJson = JSON.stringify(prTopo);
  fs.writeFileSync(prOut, prJson);

  // Put Puerto Rico near the top right after USA & Mexico
  regionManifest.splice(2, 0, {
    id: 'PRI',
    name: 'Puerto Rico',
    cca2: 'pr',
    unitLabel: 'Municipalities',
    majorLabel: 'Major Cities',
    majorCount: PR_MAJOR_CITIES.size,
    count: prFeatures.length,
    projection: 'mercator',
    rotate: null,
    parallels: null,
    file: './data/regions/PRI.json',
  });

  console.log(
    `Built PRI.json: ${prFeatures.length} Municipalities (${PR_MAJOR_CITIES.size} major) (${(prJson.length / 1024).toFixed(1)} KB)`
  );
}

fs.writeFileSync(path.join(SRC_DATA, 'regions.json'), JSON.stringify(regionManifest, null, 2));
console.log('All geographic datasets built successfully!');
