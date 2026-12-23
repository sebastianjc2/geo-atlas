import * as d3Geo from 'd3-geo';
import * as d3Select from 'd3-selection';
import * as d3Zoom from 'd3-zoom';

const WIDTH = 1000;
const HEIGHT = 550;

/**
 * Clean geographic framing boxes for each continent so overseas territories
 * (e.g., French Guiana, Alaska/Chukotka antimeridian) never distort zoom framing.
 */
const CONTINENT_BOUNDS = {
  World: {
    rotate: [0, 0],
    bbox: [
      [-172, -56],
      [178, 76],
    ],
  },
  Africa: {
    rotate: [0, 0],
    bbox: [
      [-26, -37],
      [60, 38],
    ],
  },
  Asia: {
    rotate: [0, 0],
    bbox: [
      [25, -12],
      [148, 56],
    ],
  },
  Europe: {
    rotate: [0, 0],
    bbox: [
      [-25, 34],
      [48, 71],
    ],
  },
  'North America': {
    rotate: [0, 0],
    bbox: [
      [-168, 6],
      [-52, 72],
    ],
  },
  'South America': {
    rotate: [0, 0],
    bbox: [
      [-84, -57],
      [-33, 14],
    ],
  },
  Oceania: {
    rotate: [-160, 0],
    bbox: [
      [110, -48],
      [-152, 16],
    ],
  },
};

function bboxToGeoFeature([[w, s], [e, n]]) {
  // Handle antimeridian-crossing bboxes (like Oceania) via explicit multipoints
  const pts = [];
  if (w < e) {
    pts.push([w, s], [e, s], [e, n], [w, n], [(w + e) / 2, (s + n) / 2]);
  } else {
    // Crosses 180° (e.g. 110 to -152)
    pts.push([w, s], [179.9, s], [-179.9, s], [e, s], [e, n], [-179.9, n], [179.9, n], [w, n]);
  }
  return {
    type: 'MultiPoint',
    coordinates: pts,
  };
}

/**
 * Reusable interactive SVG cartographic map powered by d3-geo & d3-zoom.
 * Supports World/Continent maps as well as Sub-national Regional maps.
 */
export function createInteractiveMap(container, options) {
  const {
    featureCollection,
    mode = 'world', // 'world' | 'region'
    continent = 'World',
    regionMeta = null,
    targetIds = null, // Set<string> of interactive feature IDs (null = all sovereign/region features)
    dots = [], // Array of { id, name, coords: [lng, lat] }
    showHoverNames = false, // boolean | (id) => string | null
    onSelect = () => {},
  } = options;

  container.innerHTML = '';

  const wrapper = document.createElement('div');
  wrapper.className = 'map-wrapper';
  container.appendChild(wrapper);

  const svgEl = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  svgEl.setAttribute('viewBox', `0 0 ${WIDTH} ${HEIGHT}`);
  svgEl.setAttribute('class', 'map-svg');
  svgEl.setAttribute('role', 'img');
  svgEl.setAttribute('aria-label', 'Interactive geography map');
  wrapper.appendChild(svgEl);

  const hoverPill = document.createElement('div');
  hoverPill.className = 'map-hover-pill';
  wrapper.appendChild(hoverPill);

  const controls = document.createElement('div');
  controls.className = 'map-controls';
  controls.innerHTML = `
    <button type="button" class="map-ctrl-btn" data-zoom="in" title="Zoom in" aria-label="Zoom in">+</button>
    <button type="button" class="map-ctrl-btn" data-zoom="out" title="Zoom out" aria-label="Zoom out">&minus;</button>
    <button type="button" class="map-ctrl-btn" data-zoom="reset" title="Reset view (Esc)" aria-label="Reset view">&#8634;</button>
  `;
  wrapper.appendChild(controls);

  // Choose projection
  let projection;
  if (mode === 'region' && regionMeta) {
    if (regionMeta.projection === 'albersUsa') {
      projection = d3Geo.geoAlbersUsa();
    } else if (regionMeta.projection === 'conicConformal') {
      projection = d3Geo
        .geoConicConformal()
        .rotate(regionMeta.rotate || [96, 0])
        .parallels(regionMeta.parallels || [49, 77]);
    } else {
      projection = d3Geo.geoMercator();
    }
    projection.fitExtent(
      [
        [28, 24],
        [WIDTH - 28, HEIGHT - 24],
      ],
      featureCollection
    );
  } else {
    const cfg = CONTINENT_BOUNDS[continent] || CONTINENT_BOUNDS.World;
    projection = d3Geo.geoNaturalEarth1().rotate(cfg.rotate);
    projection.fitExtent(
      [
        [18, 16],
        [WIDTH - 18, HEIGHT - 16],
      ],
      bboxToGeoFeature(cfg.bbox)
    );
  }

  const pathGen = d3Geo.geoPath(projection);
  const svg = d3Select.select(svgEl);
  const gRoot = svg.append('g').attr('class', 'map-root');

  // Subtle cartographic graticule for world/continent maps
  if (mode === 'world') {
    const graticule = d3Geo.geoGraticule10();
    gRoot.append('path').datum(graticule).attr('class', 'map-graticule').attr('d', pathGen);
  }

  const gFeatures = gRoot.append('g').attr('class', 'map-features');
  const gDots = gRoot.append('g').attr('class', 'map-dots');
  const gBeacon = gRoot.append('g').attr('class', 'map-beacon');

  const featureStates = new Map();
  const featureById = new Map();
  const pathSelectionById = new Map();
  const dotSelectionById = new Map();

  function isInteractive(feat) {
    const id = feat.id || feat.properties?.id;
    if (!id) return false;
    if (mode === 'world' && feat.properties?.sovereign === false) return false;
    if (targetIds && !targetIds.has(id)) return false;
    return true;
  }

  function updateHoverLabel(id, defaultName) {
    if (typeof showHoverNames === 'function') {
      const label = showHoverNames(id);
      if (label) {
        hoverPill.textContent = label;
        hoverPill.classList.add('visible');
      } else {
        hoverPill.classList.remove('visible');
      }
    } else if (showHoverNames && defaultName) {
      hoverPill.textContent = defaultName;
      hoverPill.classList.add('visible');
    } else {
      hoverPill.classList.remove('visible');
    }
  }

  // Render polygons
  gFeatures
    .selectAll('path')
    .data(featureCollection.features)
    .join('path')
    .attr('d', pathGen)
    .attr('class', (d) => {
      const interactive = isInteractive(d);
      return `map-feature ${interactive ? 'interactive' : 'context'}`;
    })
    .attr('data-id', (d) => d.id || d.properties?.id || '')
    .each(function (d) {
      const id = d.id || d.properties?.id;
      if (id) {
        featureById.set(id, d);
        pathSelectionById.set(id, d3Select.select(this));
      }
    })
    .on('mouseenter', (event, d) => {
      const id = d.id || d.properties?.id;
      if (!isInteractive(d)) return;
      updateHoverLabel(id, d.properties?.name || '');
    })
    .on('mouseleave', () => {
      hoverPill.classList.remove('visible');
    })
    .on('click', (event, d) => {
      if (event.defaultPrevented) return;
      if (!isInteractive(d)) return;
      const id = d.id || d.properties?.id;
      onSelect(id, d);
    });

  // Render helper dots for microstates / small islands / tiny states
  const validDots = dots
    .filter((dot) => (!targetIds || targetIds.has(dot.id)) && projection(dot.coords))
    .map((dot) => ({
      ...dot,
      xy: projection(dot.coords),
    }));

  const BASE_DOT_R = mode === 'region' ? 5.2 : continent === 'World' ? 4.2 : 5.2;

  gDots
    .selectAll('circle')
    .data(validDots)
    .join('circle')
    .attr('class', 'map-dot')
    .attr('cx', (d) => d.xy[0])
    .attr('cy', (d) => d.xy[1])
    .attr('r', BASE_DOT_R)
    .attr('data-id', (d) => d.id)
    .each(function (d) {
      dotSelectionById.set(d.id, d3Select.select(this));
    })
    .on('mouseenter', (event, d) => {
      updateHoverLabel(d.id, d.name);
    })
    .on('mouseleave', () => {
      hoverPill.classList.remove('visible');
    })
    .on('click', (event, d) => {
      event.stopPropagation();
      if (event.defaultPrevented) return;
      onSelect(d.id, featureById.get(d.id) || null);
    });

  let currentK = 1;

  // D3 Zoom & Pan
  const zoom = d3Zoom
    .zoom()
    .scaleExtent([1, 14])
    .translateExtent([
      [-120, -80],
      [WIDTH + 120, HEIGHT + 80],
    ])
    .on('zoom', (event) => {
      const { transform } = event;
      currentK = transform.k;
      gRoot.attr('transform', transform.toString());
      const scaledR = Math.max(1.5, BASE_DOT_R / Math.pow(currentK, 0.72));
      gDots.selectAll('circle').attr('r', scaledR);
      gBeacon.selectAll('circle').attr('r', Math.max(4, 10 / Math.pow(currentK, 0.7)));
    });

  svg.call(zoom);

  function applyStateClass(el, stateName) {
    if (!el) return;
    el.classed('state-correct', stateName === 'correct')
      .classed('state-correct2', stateName === 'correct2')
      .classed('state-wrong', stateName === 'wrong')
      .classed('state-active', stateName === 'active')
      .classed('state-hint', stateName === 'hint');
  }

  function setFeatureState(id, stateName) {
    if (stateName) featureStates.set(id, stateName);
    else featureStates.delete(id);
    applyStateClass(pathSelectionById.get(id), stateName);
    applyStateClass(dotSelectionById.get(id), stateName);
  }

  const flashTimers = new Map();
  function flashFeature(id, stateName, durationMs = 650) {
    const prev = featureStates.get(id) || null;
    if (flashTimers.has(id)) clearTimeout(flashTimers.get(id));
    applyStateClass(pathSelectionById.get(id), stateName);
    applyStateClass(dotSelectionById.get(id), stateName);
    const t = setTimeout(() => {
      applyStateClass(pathSelectionById.get(id), featureStates.get(id) || prev);
      applyStateClass(dotSelectionById.get(id), featureStates.get(id) || prev);
      flashTimers.delete(id);
    }, durationMs);
    flashTimers.set(id, t);
  }

  function getPointForId(id) {
    const dot = validDots.find((d) => d.id === id);
    if (dot) return dot.xy;
    const feat = featureById.get(id);
    if (feat) {
      const c = pathGen.centroid(feat);
      if (c && Number.isFinite(c[0]) && Number.isFinite(c[1])) return c;
    }
    return null;
  }

  function setBeacon(id) {
    gBeacon.selectAll('*').remove();
    if (!id) return;
    const pt = getPointForId(id);
    if (!pt) return;
    const r = Math.max(4.5, 11 / Math.pow(currentK, 0.7));
    gBeacon
      .append('circle')
      .attr('class', 'beacon-ring')
      .attr('cx', pt[0])
      .attr('cy', pt[1])
      .attr('r', r);
    gBeacon
      .append('circle')
      .attr('class', 'beacon-ring')
      .style('animation-delay', '0.55s')
      .attr('cx', pt[0])
      .attr('cy', pt[1])
      .attr('r', r);
  }

  function focusOn(id, targetScale = 3.2) {
    const feat = featureById.get(id);
    const pt = getPointForId(id);
    if (!pt) return;

    let k = targetScale;
    let cx = pt[0];
    let cy = pt[1];

    if (feat && !validDots.some((d) => d.id === id)) {
      const [[x0, y0], [x1, y1]] = pathGen.bounds(feat);
      const dx = x1 - x0;
      const dy = y1 - y0;
      if (dx > 0 && dy > 0 && dx < WIDTH * 0.75) {
        cx = (x0 + x1) / 2;
        cy = (y0 + y1) / 2;
        k = Math.max(1.5, Math.min(6, 0.45 / Math.max(dx / WIDTH, dy / HEIGHT)));
      }
    }

    const transform = d3Zoom.zoomIdentity
      .translate(WIDTH / 2, HEIGHT / 2)
      .scale(k)
      .translate(-cx, -cy);

    svg.call(zoom.transform, transform);
  }

  function resetView() {
    svg.call(zoom.transform, d3Zoom.zoomIdentity);
  }

  controls.addEventListener('click', (e) => {
    const btn = e.target.closest('button[data-zoom]');
    if (!btn) return;
    const action = btn.dataset.zoom;
    if (action === 'in') {
      svg.call(zoom.scaleBy, 1.55);
    } else if (action === 'out') {
      svg.call(zoom.scaleBy, 1 / 1.55);
    } else if (action === 'reset') {
      resetView();
    }
  });

  function onKeyDown(e) {
    if (e.key === 'Escape') resetView();
  }
  window.addEventListener('keydown', onKeyDown);

  return {
    setFeatureState,
    flashFeature,
    setBeacon,
    focusOn,
    resetView,
    clearAllStates() {
      for (const id of [...featureStates.keys()]) {
        setFeatureState(id, null);
      }
      setBeacon(null);
    },
    destroy() {
      window.removeEventListener('keydown', onKeyDown);
      for (const t of flashTimers.values()) clearTimeout(t);
      flashTimers.clear();
    },
  };
}
