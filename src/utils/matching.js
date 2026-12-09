/**
 * Normalize strings for forgiving geography input matching:
 * strips diacritics, punctuation, leading "the ", collapses whitespace.
 */
export function normalizeText(str) {
  if (!str) return '';
  return str
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/['’`.,\-–—()&]/g, ' ')
    .replace(/\bthe\b/g, ' ')
    .replace(/\bsaint\b/g, 'st')
    .replace(/\s+/g, ' ')
    .trim();
}

/**
 * Simple Levenshtein distance for small typo tolerance on longer names.
 */
export function editDistance(a, b) {
  if (a === b) return 0;
  if (!a.length) return b.length;
  if (!b.length) return a.length;
  const m = a.length;
  const n = b.length;
  let prev = Array.from({ length: n + 1 }, (_, j) => j);
  for (let i = 1; i <= m; i++) {
    const curr = [i];
    for (let j = 1; j <= n; j++) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      curr[j] = Math.min(prev[j] + 1, curr[j - 1] + 1, prev[j - 1] + cost);
    }
    prev = curr;
  }
  return prev[n];
}

export function matchesCandidateList(input, candidates, allowFuzzy = false) {
  const norm = normalizeText(input);
  if (!norm) return false;

  for (const cand of candidates) {
    const nc = normalizeText(cand);
    if (!nc) continue;
    if (norm === nc) return true;
    if (allowFuzzy && nc.length >= 6 && Math.abs(norm.length - nc.length) <= 1) {
      if (editDistance(norm, nc) <= 1) return true;
    }
  }
  return false;
}

export function matchCountryInput(input, countries, allowFuzzy = false) {
  const norm = normalizeText(input);
  if (!norm) return null;

  // Exact alias match first
  for (const c of countries) {
    for (const alias of c.aliases) {
      if (normalizeText(alias) === norm) return c;
    }
  }

  if (allowFuzzy && norm.length >= 5) {
    for (const c of countries) {
      for (const alias of c.aliases) {
        const na = normalizeText(alias);
        if (na.length >= 6 && editDistance(norm, na) <= 1) return c;
      }
    }
  }
  return null;
}

export function matchSubdivisionInput(input, items, allowFuzzy = false) {
  const norm = normalizeText(input);
  if (!norm) return null;

  for (const item of items) {
    const candidates = item.aliases || [item.name];
    for (const alias of candidates) {
      if (normalizeText(alias) === norm) return item;
    }
  }

  if (allowFuzzy && norm.length >= 5) {
    for (const item of items) {
      const candidates = item.aliases || [item.name];
      for (const alias of candidates) {
        const na = normalizeText(alias);
        if (na.length >= 6 && editDistance(norm, na) <= 1) return item;
      }
    }
  }
  return null;
}
