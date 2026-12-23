import { COUNTRIES, REGIONS } from '../data/geoLoader.js';
import {
  getContinentMastery,
  getProgress,
  getTodayDailyResult,
  getWeakSpots,
} from '../store/progress.js';

const MODES = [
  {
    id: 'capitals',
    title: 'Capitals',
    desc: 'Match capitals to countries or vice-versa. Multiple choice or typing, for the whole world or any continent.',
    meta: '197 Capitals · Both Directions',
    tone: 'accent',
    icon: `<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M3 21h18"/><path d="M5 21V7l7-4 7 4v14"/><path d="M9 21v-6h6v6"/></svg>`,
  },
  {
    id: 'map',
    title: 'World & Continent Maps',
    desc: 'Given a country, pinpoint it on the zoomable map. Includes clickable markers for islands & microstates.',
    meta: 'World + 6 Continents',
    tone: 'emerald',
    icon: `<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="10"/><path d="M2 12h20"/><path d="M12 2a15.3 15.3 0 0 1 4 10 15.3 15.3 0 0 1-4 10 15.3 15.3 0 0 1-4-10 15.3 15.3 0 0 1 4-10z"/></svg>`,
  },
  {
    id: 'regions',
    title: 'States, Provinces & Cities',
    desc: 'Pinpoint or name subdivisions for Puerto Rico (78 municipalities / 20 major cities), US, Mexico, India, Canada, Brazil, Australia, China, Germany, Spain & Japan.',
    meta: `${REGIONS.length} Maps · ${REGIONS.reduce((sum, r) => sum + r.count, 0)} Regions`,
    tone: 'terracotta',
    icon: `<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polygon points="3 6 9 3 15 6 21 3 21 18 15 21 9 18 3 21"/><line x1="9" y1="3" x2="9" y2="18"/><line x1="15" y1="6" x2="15" y2="21"/></svg>`,
  },
  {
    id: 'flags',
    title: 'World Flags',
    desc: 'Identify crisp vector flags by country or pick the right flag for a country—filtered globally or by continent.',
    meta: '197 Crisp SVG Flags',
    tone: 'accent',
    icon: `<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M4 15s1-1 4-1 5 2 8 2 4-1 4-1V3s-1 1-4 1-5-2-8-2-4 1-4 1z"/><line x1="4" y1="22" x2="4" y2="15"/></svg>`,
  },
  {
    id: 'naming',
    title: 'Naming Countries',
    desc: 'Type countries to light up a blank map in real time, or name each highlighted country one by one.',
    meta: 'Fill-In Map + Highlight',
    tone: 'emerald',
    icon: `<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 20h9"/><path d="M16.5 3.5a2.121 2.121 0 1 1 3 3L7 19l-4 1 1-4L16.5 3.5z"/></svg>`,
  },
  {
    id: 'silhouette',
    title: 'Country Silhouettes',
    desc: 'Guess a country from its outline alone with compass direction & distance clues, or play quick multiple choice.',
    meta: 'Worldle-Style + MC',
    tone: 'terracotta',
    icon: `<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polygon points="12 2 19 8 16 20 7 18 4 9"/></svg>`,
  },
  {
    id: 'neighbors',
    title: 'Borders & Neighbors',
    desc: 'Given a highlighted anchor country, click every nation that shares a land border with it.',
    meta: '158 Bordering Nations',
    tone: 'accent',
    icon: `<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="3"/><circle cx="19" cy="5" r="2"/><circle cx="5" cy="19" r="2"/><circle cx="5" cy="5" r="2"/><circle cx="19" cy="19" r="2"/><line x1="14.2" y1="9.8" x2="17.5" y2="6.5"/><line x1="6.5" y1="17.5" x2="9.8" y2="14.2"/><line x1="6.5" y1="6.5" x2="9.8" y2="9.8"/><line x1="14.2" y1="14.2" x2="17.5" y2="17.5"/></svg>`,
  },
  {
    id: 'cities',
    title: 'World: 35 Major Cities',
    desc: 'Pinpoint or name 35 iconic global cities—from Tokyo, Cairo & Istanbul to New York, San Juan & Sydney.',
    meta: '35 Cities · Pinpoint & Fill-In',
    tone: 'terracotta',
    icon: `<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M21 10c0 7-9 13-9 13s-9-6-9-13a9 9 0 0 1 18 0z"/><circle cx="12" cy="10" r="3"/></svg>`,
  },
  {
    id: 'physical',
    title: 'Physical Geography',
    desc: 'Interactive world maps for Oceans & Seas, Major Rivers, Mountain Ranges, and Great Deserts.',
    meta: '4 Earth Packs · 70 Features',
    tone: 'emerald',
    icon: `<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="m8 3 4 8 5-5 5 15H2L8 3z"/></svg>`,
  },
  {
    id: 'landmarks',
    title: 'Wonders & Landmarks',
    desc: 'Locate the World Wonders & famous monuments—Machu Picchu, Petra, Taj Mahal, El Morro, Angkor Wat & more.',
    meta: '26 Landmarks · Map & Trivia',
    tone: 'accent',
    icon: `<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polygon points="12 2 15.09 8.26 22 9.27 17 14.14 18.18 21.02 12 17.77 5.82 21.02 7 14.14 2 9.27 8.91 8.26 12 2"/></svg>`,
  },
  {
    id: 'atlas',
    title: 'Atlas Explorer',
    desc: 'Study mode: click or search any country on the globe to inspect its capital, flag, borders, and your mastery.',
    meta: 'Interactive Study Map',
    tone: 'emerald',
    icon: `<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="11" cy="11" r="8"/><line x1="21" y1="21" x2="16.65" y2="16.65"/></svg>`,
  },
];

export function mountHomeView(container, { navigate }) {
  const worldMastery = getContinentMastery('World');
  const progress = getProgress();
  const todayDaily = getTodayDailyResult();
  const weakSpots = getWeakSpots('World');

  container.innerHTML = `
    <div class="animate-in">
      <section class="home-hero">
        <div class="hero-main">
          <div>
            <div class="hero-eyebrow">Interactive World Geography</div>
            <h1 class="hero-title">Learn every country, capital, flag, and border—all in one atlas.</h1>
            <p class="hero-desc">
              Practice across ${COUNTRIES.length} sovereign nations and ${REGIONS.length} regional state maps.
              Your progress and weak spots are tracked automatically in your browser.
            </p>
          </div>
          <div class="hero-actions">
            <button type="button" class="btn btn-primary btn-lg" id="home-start-map">Play World Map</button>
            <button type="button" class="btn btn-secondary btn-lg" id="home-open-atlas">Open Atlas Explorer</button>
            ${
              weakSpots.length > 0
                ? `<button type="button" class="btn btn-terracotta btn-lg" id="home-drill-weak">Drill ${weakSpots.length} Weak Spots</button>`
                : ''
            }
          </div>
        </div>

        <div class="hero-side">
          <div class="daily-banner">
            <div>
              <div class="eyebrow">Daily Expedition · 10 Questions</div>
              <h2>${todayDaily ? `Today Complete: ${todayDaily.score}/${todayDaily.total}` : 'Today’s Mixed Challenge'}</h2>
              <p>${
                todayDaily
                  ? `You're on a ${progress.daily.currentStreak}-day streak. Come back tomorrow for a fresh set—or review your score.`
                  : 'Capitals, flags, map pinpoints, and silhouettes in one quick daily run.'
              }</p>
            </div>
            <div class="daily-banner-footer">
              <span class="mono" style="font-size:0.85rem;opacity:0.9;">
                Streak: ${progress.daily.currentStreak}d · Best: ${progress.daily.bestStreak}d
              </span>
              <button type="button" class="btn btn-light btn-sm" id="home-daily-btn">
                ${todayDaily ? 'View Result' : 'Start Daily'}
              </button>
            </div>
          </div>

          <div class="card mastery-mini">
            <div class="mastery-mini-top">
              <span class="mastery-mini-label">World Mastery (${worldMastery.mastered} / ${worldMastery.total} countries)</span>
              <span class="mastery-mini-val">${worldMastery.masteryPct}%</span>
            </div>
            <div class="progress-track">
              <div class="progress-fill success" style="width:${worldMastery.masteryPct}%"></div>
            </div>
            <div style="display:flex;justify-content:space-between;align-items:center;font-size:0.82rem;color:var(--ink-muted);">
              <span>${progress.totals.questionsAnswered} questions answered${
    worldMastery.accuracyPct !== null ? ` · ${worldMastery.accuracyPct}% avg` : ''
  }</span>
              <button type="button" class="btn btn-ghost btn-sm" id="home-view-progress" style="padding:2px 8px;">Details &rarr;</button>
            </div>
          </div>
        </div>
      </section>

      <section>
        <div class="section-header">
          <h2>Quiz &amp; Study Modes</h2>
          <span class="section-sub">Filter by World or any Continent inside each mode</span>
        </div>

        <div class="mode-grid">
          ${MODES.map(
            (m) => `
            <button type="button" class="mode-card" data-route="${m.id}">
              <div>
                <div class="mode-card-head">
                  <div class="mode-icon ${m.tone === 'terracotta' ? 'terracotta' : m.tone === 'emerald' ? 'emerald' : ''}">${m.icon}</div>
                </div>
                <h3 style="margin-top:14px;">${m.title}</h3>
                <p>${m.desc}</p>
              </div>
              <div class="mode-card-meta">
                <span>${m.meta}</span>
                <span class="mode-card-cta">Open &rarr;</span>
              </div>
            </button>
          `
          ).join('')}
        </div>
      </section>
    </div>
  `;

  container.querySelector('#home-start-map').addEventListener('click', () => navigate('map'));
  container.querySelector('#home-open-atlas').addEventListener('click', () => navigate('atlas'));
  container.querySelector('#home-daily-btn').addEventListener('click', () => navigate('daily'));
  container.querySelector('#home-view-progress').addEventListener('click', () => navigate('progress'));
  container.querySelector('#home-drill-weak')?.addEventListener('click', () => navigate('capitals', { weak: '1' }));

  container.querySelectorAll('.mode-card').forEach((card) => {
    card.addEventListener('click', () => navigate(card.dataset.route));
  });

  return () => {};
}
