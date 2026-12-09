import { REGIONS, flagUrl } from '../data/geoLoader.js';
import { formatDuration } from '../utils/geoMath.js';
import {
  getAllContinentMastery,
  getProgress,
  getWeakSpots,
  resetAllProgress,
} from '../store/progress.js';

export function mountProgressView(container, { navigate }) {
  function render() {
    const progress = getProgress();
    const continentStats = getAllContinentMastery();
    const weakSpots = getWeakSpots('World');
    const overallAcc =
      progress.totals.questionsAnswered > 0
        ? Math.round((progress.totals.questionsCorrect / progress.totals.questionsAnswered) * 100)
        : 0;

    container.innerHTML = `
      <div class="animate-in">
        <div class="quiz-header">
          <div class="quiz-header-left">
            <button type="button" class="btn btn-secondary btn-sm" id="prog-back">&larr; Home</button>
            <h1 class="quiz-title">My Geography Progress</h1>
          </div>
          <button type="button" class="btn btn-ghost btn-sm" id="prog-reset" style="color:var(--danger);">Reset Local Progress</button>
        </div>

        <div class="summary-stats" style="margin-bottom:26px;">
          <div class="card summary-stat-box" style="background:var(--surface);">
            <div class="summary-stat-num">${progress.totals.questionsAnswered}</div>
            <div class="summary-stat-lbl">Questions Answered</div>
          </div>
          <div class="card summary-stat-box" style="background:var(--surface);">
            <div class="summary-stat-num" style="color:var(--accent);">${overallAcc}%</div>
            <div class="summary-stat-lbl">Lifetime Accuracy</div>
          </div>
          <div class="card summary-stat-box" style="background:var(--surface);">
            <div class="summary-stat-num" style="color:var(--terracotta);">${progress.daily.currentStreak}d</div>
            <div class="summary-stat-lbl">Daily Streak (Best: ${progress.daily.bestStreak}d)</div>
          </div>
        </div>

        <div class="section-header">
          <h2>Mastery by Continent</h2>
          <span class="section-sub">A country counts as mastered once answered right ≥2 times with ≥75% accuracy</span>
        </div>
        <div class="progress-grid">
          ${continentStats
            .map(
              (s) => `
            <div class="card progress-card">
              <div style="display:flex;justify-content:space-between;align-items:baseline;">
                <h3 style="font-size:1.12rem;">${s.continent}</h3>
                <span class="mono" style="font-weight:700;color:var(--accent);">${s.masteryPct}%</span>
              </div>
              <div class="progress-track">
                <div class="progress-fill success" style="width:${s.masteryPct}%"></div>
              </div>
              <div style="display:flex;justify-content:space-between;font-size:0.82rem;color:var(--ink-secondary);">
                <span>${s.mastered} / ${s.total} mastered</span>
                <span>${s.accuracyPct !== null ? `${s.accuracyPct}% acc` : 'Not started'}</span>
              </div>
            </div>
          `
            )
            .join('')}
        </div>

        <div class="section-header">
          <h2>Weak Spots to Drill (${weakSpots.length})</h2>
          ${
            weakSpots.length > 0
              ? `<div style="display:flex;gap:8px;flex-wrap:wrap;">
                  <button type="button" class="btn btn-terracotta btn-sm" id="drill-cap">Drill in Capitals</button>
                  <button type="button" class="btn btn-secondary btn-sm" id="drill-flags">Drill in Flags</button>
                  <button type="button" class="btn btn-secondary btn-sm" id="drill-map">Drill on Map</button>
                </div>`
              : ''
          }
        </div>
        <div class="card" style="padding:20px;margin-bottom:28px;">
          ${
            weakSpots.length > 0
              ? `
            <div class="missed-list" style="max-height:340px;">
              ${weakSpots
                .slice(0, 30)
                .map(
                  (w) => `
                <div class="missed-row">
                  <div class="missed-row-left">
                    <img class="flag-img" src="${flagUrl(w.country.cca2)}" alt="" width="28" height="21" />
                    <div>
                      <div>${w.country.name}</div>
                      <div style="font-size:0.8rem;color:var(--ink-muted);font-weight:500;">${w.country.continent} · Capital: ${w.country.capital}</div>
                    </div>
                  </div>
                  <div class="mono" style="font-size:0.86rem;color:var(--danger);font-weight:700;">
                    ${w.accuracy}% (${w.correct}/${w.correct + w.wrong})
                  </div>
                </div>
              `
                )
                .join('')}
            </div>
          `
              : `<p style="margin:0;color:var(--ink-secondary);">No weak spots recorded yet! Play a few quizzes and any countries you miss will automatically appear here for targeted practice.</p>`
          }
        </div>

        <div class="section-header">
          <h2>States &amp; Provinces Records</h2>
          <button type="button" class="btn btn-ghost btn-sm" id="prog-regions-btn">Open Regional Maps &rarr;</button>
        </div>
        <div class="progress-grid">
          ${REGIONS.map((r) => {
            const rec = progress.regions[r.id];
            return `
              <div class="card progress-card" style="gap:8px;">
                <div style="display:flex;align-items:center;gap:10px;">
                  <img class="flag-img" src="${flagUrl(r.cca2)}" alt="" width="30" height="22" />
                  <div>
                    <div style="font-weight:700;">${r.name}</div>
                    <div style="font-size:0.78rem;color:var(--ink-muted);">${r.count} ${r.unitLabel}</div>
                  </div>
                </div>
                <div style="font-size:0.85rem;color:var(--ink-secondary);">
                  ${
                    rec
                      ? `Best: <strong style="color:var(--success)">${rec.bestAccuracy}%</strong>${
                          rec.bestTimeSec !== null ? ` · ${formatDuration(rec.bestTimeSec)}` : ''
                        } (${rec.attempts} ${rec.attempts === 1 ? 'run' : 'runs'})`
                      : 'No attempts yet'
                  }
                </div>
              </div>
            `;
          }).join('')}
        </div>
      </div>
    `;

    container.querySelector('#prog-back').addEventListener('click', () => navigate('home'));
    container.querySelector('#prog-regions-btn').addEventListener('click', () => navigate('regions'));
    container.querySelector('#drill-cap')?.addEventListener('click', () => navigate('capitals', { weak: '1' }));
    container.querySelector('#drill-flags')?.addEventListener('click', () => navigate('flags', { weak: '1' }));
    container.querySelector('#drill-map')?.addEventListener('click', () => navigate('map', { weak: '1' }));

    container.querySelector('#prog-reset').addEventListener('click', () => {
      if (window.confirm('Reset all locally saved mastery stats, streaks, and scores?')) {
        resetAllProgress();
        render();
      }
    });
  }

  render();
  return () => {};
}
