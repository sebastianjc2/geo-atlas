import * as d3Geo from 'd3-geo';

/**
 * Extract the primary landmass polygon(s) for countries with distant overseas territories
 * (e.g. France -> Metropolitan France, USA -> 50 states, Netherlands -> European Netherlands)
 * so their silhouette is recognizable rather than zoomed out to the entire globe.
 */
function trimDistantOutliers(feature, anchorLatLng) {
  if (!feature || feature.geometry?.type !== 'MultiPolygon') return feature;
  const polys = feature.geometry.coordinates;
  if (polys.length <= 1) return feature;

  // Score each polygon by bbox area + distance to anchor
  const [anchorLat, anchorLng] = anchorLatLng || [0, 0];
  const scored = polys.map((poly) => {
    const ring = poly[0];
    let minX = Infinity,
      maxX = -Infinity,
      minY = Infinity,
      maxY = -Infinity;
    for (const [x, y] of ring) {
      if (x < minX) minX = x;
      if (x > maxX) maxX = x;
      if (y < minY) minY = y;
      if (y > maxY) maxY = y;
    }
    const cx = (minX + maxX) / 2;
    const cy = (minY + maxY) / 2;
    const dist = Math.hypot(cx - anchorLng, cy - anchorLat);
    const area = (maxX - minX) * (maxY - minY);
    return { poly, cx, cy, dist, area };
  });

  // Find polygon closest to anchor or largest near anchor
  const near = scored.filter((s) => s.dist < 22);
  if (near.length === 0) return feature;

  return {
    ...feature,
    geometry: {
      type: 'MultiPolygon',
      coordinates: near.map((s) => s.poly),
    },
  };
}

/**
 * Render an isolated country outline centered cleanly inside a 400x300 SVG frame.
 */
export function renderSilhouette(container, feature, country) {
  container.innerHTML = '';
  if (!feature) {
    container.innerHTML = `<div class="muted" style="padding:24px;text-align:center;">Shape preview unavailable</div>`;
    return;
  }

  const trimmed = trimDistantOutliers(feature, country?.latlng);
  const w = 400;
  const h = 300;

  // Center projection longitudinally on the country so antimeridian countries (Russia, Fiji, Kiribati) render cleanly!
  const centerLng = country?.latlng ? country.latlng[1] : 0;
  const projection = d3Geo
    .geoNaturalEarth1()
    .rotate([-centerLng, 0])
    .fitExtent(
      [
        [34, 28],
        [w - 34, h - 28],
      ],
      trimmed
    );

  const pathGen = d3Geo.geoPath(projection);
  const dAttr = pathGen(trimmed) || '';

  const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  svg.setAttribute('viewBox', `0 0 ${w} ${h}`);
  svg.setAttribute('aria-label', 'Country silhouette');

  // Subtle decorative compass crosshair lines
  svg.innerHTML = `
    <line x1="0" y1="${h / 2}" x2="${w}" y2="${h / 2}" stroke="var(--map-graticule)" stroke-width="1" stroke-dasharray="4 4"/>
    <line x1="${w / 2}" y1="0" x2="${w / 2}" y2="${h}" stroke="var(--map-graticule)" stroke-width="1" stroke-dasharray="4 4"/>
    <path class="silhouette-shape" d="${dAttr}"></path>
  `;

  container.appendChild(svg);
}
