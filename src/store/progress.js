import { COUNTRIES, CONTINENTS } from '../data/geoLoader.js';
import { getTodayKey } from '../utils/geoMath.js';

const STORAGE_KEY = 'geoatlas_progress_v1';
const THEME_KEY = 'geoatlas_theme_v1';

function defaultState() {
  return {
    countries: {}, // { [iso3]: { correct, wrong, streak, lastSeen, byMode: { [mode]: { correct, wrong } } } }
    regions: {}, // { [regionId]: { bestAccuracy, bestTimeSec, attempts, lastPlayed } }
    daily: {
      completed: {}, // { 'YYYY-MM-DD': { score, total, results: boolean[], durationSec } }
      currentStreak: 0,
      bestStreak: 0,
    },
    totals: {
      quizzesCompleted: 0,
      questionsAnswered: 0,
      questionsCorrect: 0,
    },
  };
}

let state = loadState();
const listeners = new Set();

function loadState() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return defaultState();
    const parsed = JSON.parse(raw);
    return {
      ...defaultState(),
      ...parsed,
      daily: { ...defaultState().daily, ...(parsed.daily || {}) },
      totals: { ...defaultState().totals, ...(parsed.totals || {}) },
    };
  } catch {
    return defaultState();
  }
}

function saveState() {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
  } catch {
    // Ignore storage quota errors
  }
  listeners.forEach((fn) => fn(state));
}

export function subscribeProgress(fn) {
  listeners.add(fn);
  return () => listeners.delete(fn);
}

export function getProgress() {
  return state;
}

export function recordCountryAttempt(countryId, mode, isCorrect) {
  if (!countryId) return;
  if (!state.countries[countryId]) {
    state.countries[countryId] = {
      correct: 0,
      wrong: 0,
      streak: 0,
      lastSeen: 0,
      byMode: {},
    };
  }
  const entry = state.countries[countryId];
  if (!entry.byMode[mode]) {
    entry.byMode[mode] = { correct: 0, wrong: 0 };
  }

  if (isCorrect) {
    entry.correct += 1;
    entry.streak = (entry.streak || 0) + 1;
    entry.byMode[mode].correct += 1;
    state.totals.questionsCorrect += 1;
  } else {
    entry.wrong += 1;
    entry.streak = 0;
    entry.byMode[mode].wrong += 1;
  }
  entry.lastSeen = Date.now();
  state.totals.questionsAnswered += 1;
  saveState();
}

export function recordQuizCompletion() {
  state.totals.quizzesCompleted += 1;
  saveState();
}

export function recordRegionResult(regionId, accuracy, durationSec) {
  const prev = state.regions[regionId] || {
    bestAccuracy: 0,
    bestTimeSec: null,
    attempts: 0,
    lastPlayed: 0,
  };
  const betterAcc = accuracy > prev.bestAccuracy;
  const sameAccFaster =
    accuracy === prev.bestAccuracy &&
    (prev.bestTimeSec === null || durationSec < prev.bestTimeSec);

  state.regions[regionId] = {
    bestAccuracy: Math.max(prev.bestAccuracy, accuracy),
    bestTimeSec: betterAcc || sameAccFaster ? durationSec : prev.bestTimeSec,
    attempts: prev.attempts + 1,
    lastPlayed: Date.now(),
  };
  state.totals.quizzesCompleted += 1;
  saveState();
}

export function recordDailyCompletion(score, total, results, durationSec) {
  const today = getTodayKey();
  if (!state.daily.completed[today]) {
    // Check yesterday for streak continuation
    const yest = new Date();
    yest.setDate(yest.getDate() - 1);
    const yKey = `${yest.getFullYear()}-${String(yest.getMonth() + 1).padStart(2, '0')}-${String(yest.getDate()).padStart(2, '0')}`;
    if (state.daily.completed[yKey]) {
      state.daily.currentStreak += 1;
    } else {
      state.daily.currentStreak = 1;
    }
    state.daily.bestStreak = Math.max(state.daily.bestStreak, state.daily.currentStreak);
  }
  state.daily.completed[today] = { score, total, results, durationSec };
  state.totals.quizzesCompleted += 1;
  saveState();
}

export function getTodayDailyResult() {
  return state.daily.completed[getTodayKey()] || null;
}

export function getCountryMastery(countryId) {
  const e = state.countries[countryId];
  if (!e) return { seen: false, mastered: false, accuracy: 0, correct: 0, wrong: 0 };
  const total = e.correct + e.wrong;
  const accuracy = total > 0 ? Math.round((e.correct / total) * 100) : 0;
  // Considered mastered when answered correctly at least twice with >=75% accuracy or active streak >= 2
  const mastered = e.correct >= 2 && (accuracy >= 75 || e.streak >= 2);
  return { seen: true, mastered, accuracy, correct: e.correct, wrong: e.wrong, streak: e.streak || 0 };
}

export function getContinentMastery(continent = 'World') {
  const pool =
    continent === 'World'
      ? COUNTRIES
      : COUNTRIES.filter((c) => c.continent === continent);
  let mastered = 0;
  let seen = 0;
  let totalCorrect = 0;
  let totalWrong = 0;
  for (const c of pool) {
    const m = getCountryMastery(c.id);
    if (m.seen) seen += 1;
    if (m.mastered) mastered += 1;
    totalCorrect += m.correct;
    totalWrong += m.wrong;
  }
  const masteryPct = pool.length ? Math.round((mastered / pool.length) * 100) : 0;
  const accuracyPct =
    totalCorrect + totalWrong > 0
      ? Math.round((totalCorrect / (totalCorrect + totalWrong)) * 100)
      : null;
  return {
    continent,
    total: pool.length,
    seen,
    mastered,
    masteryPct,
    accuracyPct,
  };
}

export function getAllContinentMastery() {
  return CONTINENTS.map((c) => getContinentMastery(c));
}

/**
 * Returns countries the user has struggled with (missed at least once and not on a recovery streak >= 3),
 * sorted worst accuracy first.
 */
export function getWeakSpots(continent = 'World') {
  const pool =
    continent === 'World'
      ? COUNTRIES
      : COUNTRIES.filter((c) => c.continent === continent);

  return pool
    .map((country) => {
      const m = getCountryMastery(country.id);
      return { country, ...m };
    })
    .filter((item) => item.wrong > 0 && (item.accuracy < 85 || item.streak < 2))
    .sort((a, b) => a.accuracy - b.accuracy || b.wrong - a.wrong);
}

export function resetAllProgress() {
  state = defaultState();
  saveState();
}

/* Theme Persistence */
export function initTheme() {
  const saved = localStorage.getItem(THEME_KEY);
  const prefersDark =
    window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches;
  const theme = saved || (prefersDark ? 'dark' : 'light');
  applyTheme(theme);
  return theme;
}

export function getTheme() {
  return document.documentElement.getAttribute('data-theme') || 'light';
}

export function applyTheme(theme) {
  document.documentElement.setAttribute('data-theme', theme);
  try {
    localStorage.setItem(THEME_KEY, theme);
  } catch {
    // ignore
  }
}

export function toggleTheme() {
  const next = getTheme() === 'dark' ? 'light' : 'dark';
  applyTheme(next);
  return next;
}
