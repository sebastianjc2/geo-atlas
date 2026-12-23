import './styles/tokens.css';
import './styles/base.css';
import './styles/views.css';

import { getProgress, getTheme, initTheme, subscribeProgress, toggleTheme } from './store/progress.js';
import { mountHomeView } from './views/HomeView.js';
import { mountCapitalsView } from './views/CapitalsView.js';
import { mountFlagsView } from './views/FlagsView.js';
import { mountMapQuizView } from './views/MapQuizView.js';
import { mountRegionsView } from './views/RegionsView.js';
import { mountNamingView } from './views/NamingView.js';
import { mountSilhouetteView } from './views/SilhouetteView.js';
import { mountNeighborsView } from './views/NeighborsView.js';
import { mountDailyView } from './views/DailyView.js';
import { mountAtlasView } from './views/AtlasView.js';
import { mountProgressView } from './views/ProgressView.js';
import { mountCitiesView } from './views/CitiesView.js';
import { mountPhysicalView } from './views/PhysicalView.js';
import { mountLandmarksView } from './views/LandmarksView.js';

const ROUTES = {
  home: mountHomeView,
  capitals: mountCapitalsView,
  flags: mountFlagsView,
  map: mountMapQuizView,
  regions: mountRegionsView,
  naming: mountNamingView,
  silhouette: mountSilhouetteView,
  neighbors: mountNeighborsView,
  cities: mountCitiesView,
  physical: mountPhysicalView,
  landmarks: mountLandmarksView,
  daily: mountDailyView,
  atlas: mountAtlasView,
  progress: mountProgressView,
};

const COMPASS_SVG = `
  <svg class="brand-mark" viewBox="0 0 64 64" fill="none" aria-hidden="true">
    <rect width="64" height="64" rx="14" fill="var(--accent)"/>
    <circle cx="32" cy="32" r="21" stroke="#F6F2E9" stroke-width="2.2" stroke-opacity="0.88"/>
    <polygon points="32,12 36.5,28 32,32 27.5,28" fill="var(--terracotta)"/>
    <polygon points="32,52 27.5,36 32,32 36.5,36" fill="#F6F2E9"/>
    <polygon points="12,32 28,27.5 32,32 28,36.5" fill="#F6F2E9" fill-opacity="0.72"/>
    <polygon points="52,32 36,36.5 32,32 36,27.5" fill="#F6F2E9" fill-opacity="0.72"/>
    <circle cx="32" cy="32" r="3" fill="#172330" stroke="#F6F2E9" stroke-width="1.5"/>
  </svg>
`;

function themeIcon(theme) {
  if (theme === 'dark') {
    return `<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="5"/><line x1="12" y1="1" x2="12" y2="3"/><line x1="12" y1="21" x2="12" y2="23"/><line x1="4.22" y1="4.22" x2="5.64" y2="5.64"/><line x1="18.36" y1="18.36" x2="19.78" y2="19.78"/><line x1="1" y1="12" x2="3" y2="12"/><line x1="21" y1="12" x2="23" y2="12"/><line x1="4.22" y1="19.78" x2="5.64" y2="18.36"/><line x1="18.36" y1="5.64" x2="19.78" y2="4.22"/></svg>`;
  }
  return `<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M21 12.79A9 9 0 1 1 11.21 3 7 7 0 0 0 21 12.79z"/></svg>`;
}

initTheme();

const appEl = document.getElementById('app');
appEl.innerHTML = `
  <div class="app-shell">
    <header class="topbar">
      <div class="topbar-inner">
        <button type="button" class="brand" id="nav-brand">
          ${COMPASS_SVG}
          <span>GeoAtlas</span>
        </button>

        <nav class="nav-links" aria-label="Main navigation">
          <button type="button" class="nav-link" data-nav="home">Home</button>
          <button type="button" class="nav-link" data-nav="atlas">Atlas</button>
          <button type="button" class="nav-link" data-nav="daily">Daily</button>
          <button type="button" class="nav-link" data-nav="progress">Progress</button>
        </nav>

        <div class="topbar-actions">
          <button type="button" class="streak-chip" id="nav-streak" title="Daily Challenge Streak" style="display:none;"></button>
          <button type="button" class="icon-btn" id="theme-toggle" title="Toggle light/dark theme" aria-label="Toggle light or dark theme">
            ${themeIcon(getTheme())}
          </button>
        </div>
      </div>
    </header>

    <main class="main-content" id="view-root"></main>
  </div>
`;

const viewRoot = document.getElementById('view-root');
const streakEl = document.getElementById('nav-streak');
const themeBtn = document.getElementById('theme-toggle');

function updateStreakChip() {
  const s = getProgress().daily.currentStreak;
  if (s > 0) {
    streakEl.textContent = `🔥 ${s}d`;
    streakEl.style.display = 'inline-flex';
  } else {
    streakEl.style.display = 'none';
  }
}
updateStreakChip();
subscribeProgress(updateStreakChip);

themeBtn.addEventListener('click', () => {
  const next = toggleTheme();
  themeBtn.innerHTML = themeIcon(next);
});

streakEl.addEventListener('click', () => navigate('daily'));
document.getElementById('nav-brand').addEventListener('click', () => navigate('home'));
document.querySelectorAll('.nav-link').forEach((btn) => {
  btn.addEventListener('click', () => navigate(btn.dataset.nav));
});

let currentCleanup = null;

function parseHash() {
  const raw = window.location.hash.replace(/^#\/?/, '');
  const [routePart, queryPart] = raw.split('?');
  const route = ROUTES[routePart] ? routePart : 'home';
  const params = {};
  if (queryPart) {
    const usp = new URLSearchParams(queryPart);
    for (const [k, v] of usp.entries()) params[k] = v;
  }
  return { route, params };
}

export function navigate(route, params = {}) {
  const qs = new URLSearchParams(params).toString();
  const targetHash = qs ? `#${route}?${qs}` : `#${route}`;
  if (window.location.hash === targetHash) {
    renderRoute();
  } else {
    window.location.hash = targetHash;
  }
}

function renderRoute() {
  const { route, params } = parseHash();

  if (currentCleanup) {
    try {
      currentCleanup();
    } catch {
      // ignore cleanup errors
    }
    currentCleanup = null;
  }

  document.querySelectorAll('.nav-link').forEach((btn) => {
    const navTarget = btn.dataset.nav;
    const isQuizHome =
      navTarget === 'home' &&
      [
        'home',
        'capitals',
        'flags',
        'map',
        'regions',
        'naming',
        'silhouette',
        'neighbors',
        'cities',
        'physical',
        'landmarks',
      ].includes(route);
    btn.classList.toggle('active', navTarget === route || isQuizHome);
  });

  window.scrollTo({ top: 0, behavior: 'instant' });
  const mountFn = ROUTES[route] || mountHomeView;
  currentCleanup = mountFn(viewRoot, { navigate, params }) || null;
}

window.addEventListener('hashchange', renderRoute);
renderRoute();
