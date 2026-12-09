import * as topojson from 'topojson-client';
import countriesData from './countries.json';
import regionsData from './regions.json';

export const COUNTRIES = countriesData;
export const REGIONS = regionsData;

export const CONTINENTS = [
  'World',
  'Africa',
  'Asia',
  'Europe',
  'North America',
  'South America',
  'Oceania',
];

export const COUNTRY_BY_ID = new Map(COUNTRIES.map((c) => [c.id, c]));

export function flagUrl(cca2) {
  return `./flags/${cca2.toLowerCase()}.svg`;
}

export function getCountriesByContinent(continent) {
  if (!continent || continent === 'World') return COUNTRIES;
  return COUNTRIES.filter((c) => c.continent === continent);
}

export function shuffle(list, rng = Math.random) {
  const arr = [...list];
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

/**
 * Pick 3 smart distractors preferentially from the same subregion/continent
 * so multiple-choice options feel realistic and educational.
 */
export function pickDistractors(target, pool, count = 3, rng = Math.random) {
  const others = pool.filter((c) => c.id !== target.id);
  const sameSub = shuffle(
    others.filter((c) => c.subregion === target.subregion),
    rng
  );
  const sameCont = shuffle(
    others.filter((c) => c.continent === target.continent && c.subregion !== target.subregion),
    rng
  );
  const rest = shuffle(
    others.filter((c) => c.continent !== target.continent),
    rng
  );

  const chosen = [];
  for (const bucket of [sameSub, sameCont, rest]) {
    for (const item of bucket) {
      if (chosen.length >= count) break;
      if (item.capital !== target.capital) {
        chosen.push(item);
      }
    }
    if (chosen.length >= count) break;
  }
  return chosen;
}

let worldFeatureCollectionCache = null;
const regionFeatureCollectionCache = new Map();

export async function loadWorldFeatures() {
  if (worldFeatureCollectionCache) return worldFeatureCollectionCache;
  const res = await fetch('./data/world-50m.json');
  if (!res.ok) throw new Error('Failed to load world map data');
  const topo = await res.json();
  const fc = topojson.feature(topo, topo.objects.countries);
  worldFeatureCollectionCache = fc;
  return fc;
}

export async function loadRegionFeatures(regionId) {
  if (regionFeatureCollectionCache.has(regionId)) {
    return regionFeatureCollectionCache.get(regionId);
  }
  const meta = REGIONS.find((r) => r.id === regionId);
  if (!meta) throw new Error(`Unknown region: ${regionId}`);
  const res = await fetch(meta.file);
  if (!res.ok) throw new Error(`Failed to load region map for ${regionId}`);
  const topo = await res.json();
  const fc = topojson.feature(topo, topo.objects.regions);
  regionFeatureCollectionCache.set(regionId, fc);
  return fc;
}
