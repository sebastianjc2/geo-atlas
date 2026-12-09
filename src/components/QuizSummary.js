import { flagUrl } from '../data/geoLoader.js';
import { formatDuration } from '../utils/geoMath.js';

/**
 * Render a clean, actionable end-of-quiz summary screen with missed-item review
 * and one-click "Practice Missed Items".
 */
export function renderQuizSummary(container, options) {
  const {
    title,
    subtitle = '',
    score,
    total,
    durationSec,
    missed = [], // Array of { name, detail, cca2? }
    onPlayAgain,
    onPracticeMissed = null,
    onHome,
    extraHtml = '',
  } = options;

  const accuracy = total > 0 ? Math.round((score / total) * 100) : 0;
  let headline = 'Solid run!';
  if (accuracy === 100) headline = 'Flawless Geography!';
  else if (accuracy >= 85) headline = 'Impressive Mastery!';
  else if (accuracy >= 65) headline = 'Good Progress!';
  else headline = 'Great Practice Session!';

  container.innerHTML = `
    <div class="card summary-card animate-in">
      <div>
        <div class="hero-eyebrow">${title}</div>
        <h2 style="font-size:1.9rem;margin-top:4px;">${headline}</h2>
        ${subtitle ? `<p style="color:var(--ink-secondary);margin:6px 0 0;">${subtitle}</p>` : ''}
      </div>

      <div class="summary-stats">
        <div class="summary-stat-box">
          <div class="summary-stat-num">${score} / ${total}</div>
          <div class="summary-stat-lbl">Score</div>
        </div>
        <div class="summary-stat-box">
          <div class="summary-stat-num" style="color:${accuracy >= 80 ? 'var(--success)' : accuracy >= 55 ? 'var(--warning)' : 'var(--danger)'}">${accuracy}%</div>
          <div class="summary-stat-lbl">Accuracy</div>
        </div>
        <div class="summary-stat-box">
          <div class="summary-stat-num">${formatDuration(durationSec)}</div>
          <div class="summary-stat-lbl">Time</div>
        </div>
      </div>

      ${extraHtml}

      ${
        missed.length > 0
          ? `
        <div>
          <div class="setup-label" style="margin-bottom:10px;">Missed Items to Review (${missed.length})</div>
          <div class="missed-list">
            ${missed
              .map(
                (m) => `
              <div class="missed-row">
                <div class="missed-row-left">
                  ${
                    m.cca2
                      ? `<img class="flag-img" src="${flagUrl(m.cca2)}" alt="" width="28" height="21" />`
                      : ''
                  }
                  <span>${m.name}</span>
                </div>
                <span style="color:var(--ink-secondary);font-size:0.88rem;">${m.detail || ''}</span>
              </div>
            `
              )
              .join('')}
          </div>
        </div>
      `
          : `
        <div class="feedback-bar success">
          <span>Zero misses! Every single answer was spot on.</span>
        </div>
      `
      }

      <div style="display:flex;flex-wrap:wrap;gap:10px;padding-top:8px;border-top:1px solid var(--border);">
        ${
          missed.length > 0 && onPracticeMissed
            ? `<button type="button" class="btn btn-terracotta" id="summary-drill-missed">Practice ${missed.length} Missed</button>`
            : ''
        }
        <button type="button" class="btn btn-primary" id="summary-play-again">Play Again</button>
        <button type="button" class="btn btn-secondary" id="summary-home">Back to Home</button>
      </div>
    </div>
  `;

  container.querySelector('#summary-play-again')?.addEventListener('click', onPlayAgain);
  container.querySelector('#summary-home')?.addEventListener('click', onHome);
  if (onPracticeMissed) {
    container.querySelector('#summary-drill-missed')?.addEventListener('click', onPracticeMissed);
  }
}
