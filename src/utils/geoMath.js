const EARTH_RADIUS_KM = 6371;

function toRad(deg) {
  return (deg * Math.PI) / 180;
}

function toDeg(rad) {
  return (rad * 180) / Math.PI;
}

/**
 * Great-circle distance in kilometers between [lat1, lng1] and [lat2, lng2].
 */
export function haversineKm([lat1, lng1], [lat2, lng2]) {
  const dLat = toRad(lat2 - lat1);
  const dLng = toRad(lng2 - lng1);
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLng / 2) ** 2;
  return Math.round(2 * EARTH_RADIUS_KM * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a)));
}

/**
 * Compass bearing & arrow from guess [lat1, lng1] toward target [lat2, lng2].
 */
export function compassDirection([lat1, lng1], [lat2, lng2]) {
  const phi1 = toRad(lat1);
  const phi2 = toRad(lat2);
  const dLambda = toRad(lng2 - lng1);
  const y = Math.sin(dLambda) * Math.cos(phi2);
  const x =
    Math.cos(phi1) * Math.sin(phi2) -
    Math.sin(phi1) * Math.cos(phi2) * Math.cos(dLambda);
  const bearing = (toDeg(Math.atan2(y, x)) + 360) % 360;

  const dirs = [
    { label: 'N', arrow: '↑' },
    { label: 'NE', arrow: '↗' },
    { label: 'E', arrow: '→' },
    { label: 'SE', arrow: '↘' },
    { label: 'S', arrow: '↓' },
    { label: 'SW', arrow: '↙' },
    { label: 'W', arrow: '←' },
    { label: 'NW', arrow: '↖' },
  ];
  const idx = Math.round(bearing / 45) % 8;
  return dirs[idx];
}

export function proximityPercent(distanceKm) {
  const maxDist = 20000;
  return Math.max(0, Math.min(100, Math.round((1 - distanceKm / maxDist) * 100)));
}

/**
 * Deterministic PRNG (Mulberry32) from string seed (e.g. "2026-12-08").
 */
export function createSeededRng(seedStr) {
  let h = 2166136261 >>> 0;
  for (let i = 0; i < seedStr.length; i++) {
    h ^= seedStr.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  let a = h >>> 0;
  return function rng() {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function getTodayKey() {
  const d = new Date();
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

export function formatDuration(seconds) {
  const s = Math.max(0, Math.floor(seconds));
  const mins = Math.floor(s / 60);
  const rem = s % 60;
  return `${String(mins).padStart(2, '0')}:${String(rem).padStart(2, '0')}`;
}

export function formatArea(areaKm2) {
  if (!areaKm2) return '—';
  return `${Number(areaKm2).toLocaleString()} km²`;
}
