export const STORAGE_KEY = 'frameshelf.library.v1';

export function pageFromHash(hash = '') {
  const page = hash.replace(/^#/, '');
  return ['home', 'discover', 'library', 'settings'].includes(page) ? page : 'home';
}

export const sample = {
  id: 'quiet-orbit', title: 'The Quiet Orbit', type: 'movie', year: '2026',
  description: 'A short, original animated study of a planet drifting through a distant field of stars.',
  art: 'orbit', saved: true, demo: true, sources: [{ url: './media/quiet-orbit.mp4', label: 'Original short', quality: 540 }],
  episodes: [], progress: {}
};

const demos = [sample, {
  id: 'tidal-light', title: 'Tidal Light', type: 'movie', year: '2026',
  description: 'An original animated study of sunlight on a quiet sea.', art: 'tide', saved: true, demo: true,
  sources: [{ url: './media/tidal-light.mp4', label: 'Original short', quality: 540 }], episodes: [], progress: {}
}, {
  id: 'paper-mountains', title: 'Paper Mountains', type: 'movie', year: '2026',
  description: 'An original animated study of layered mountain shapes at dusk.', art: 'mountains', saved: true, demo: true,
  sources: [{ url: './media/paper-mountains.mp4', label: 'Original short', quality: 540 }], episodes: [], progress: {}
}];

export function isBundledSource(id, url) {
  return demos.some((demo) => demo.id === id && demo.sources.some((source) => source.url === url));
}

export function freshLibrary() {
  return { version: 1, items: structuredClone(demos) };
}

export function safeUrl(value) {
  try {
    const url = new URL(value);
    return ['https:', 'http:'].includes(url.protocol) && !url.username && !url.password ? url.href : null;
  } catch { return null; }
}

export function isLocalMedia(value) {
  return typeof value === 'string' && /^local:[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(value);
}

export function bestSource(sources = []) {
  return [...sources].sort((a, b) => (Number(b.quality) || 0) - (Number(a.quality) || 0))[0] || null;
}

export function validateLibrary(data) {
  if (!data || data.version !== 1 || !Array.isArray(data.items) || data.items.length > 1000) return false;
  const ids = new Set();
  return data.items.every((item) => {
    if (!item || typeof item.id !== 'string' || !item.id || ids.has(item.id) ||
      typeof item.title !== 'string' || !item.title.trim() || !['movie', 'series'].includes(item.type) ||
      !Array.isArray(item.sources) || !Array.isArray(item.episodes) || !item.progress || typeof item.progress !== 'object') return false;
    ids.add(item.id);
    const validSources = (sources) => Array.isArray(sources) && sources.every((source) => source &&
      (safeUrl(source.url) || isLocalMedia(source.url) || (item.demo === true && isBundledSource(item.id, source.url))));
    return validSources(item.sources) && item.episodes.every((ep) => ep && typeof ep.id === 'string' &&
      typeof ep.title === 'string' && validSources(ep.sources));
  });
}

export function getProgress(item, key = 'movie') {
  if (key === 'movie' && item.type === 'series') {
    const episode = item.episodes.find((ep) => item.progress?.[ep.id]?.time > 0 && item.progress[ep.id].time < item.progress[ep.id].duration - 2);
    if (episode) key = episode.id;
  }
  const p = item.progress?.[key];
  return p && Number.isFinite(p.time) && Number.isFinite(p.duration) && p.duration > 0 ? p : { time: 0, duration: 0 };
}

export function progressPercent(progress) {
  return progress.duration > 0 ? Math.min(100, Math.max(0, progress.time / progress.duration * 100)) : 0;
}

export function directionalIndex(origin, candidates, direction) {
  const horizontal = direction === 'left' || direction === 'right';
  const sign = direction === 'left' || direction === 'up' ? -1 : 1;
  const center = (r) => ({ x: (r.left + r.right) / 2, y: (r.top + r.bottom) / 2 });
  const a = center(origin);
  let best = -1, score = Infinity;
  candidates.forEach((rect, index) => {
    const b = center(rect), along = (horizontal ? b.x - a.x : b.y - a.y) * sign;
    const across = Math.abs(horizontal ? b.y - a.y : b.x - a.x);
    if (along <= 1) return;
    const overlap = horizontal ? Math.min(origin.bottom, rect.bottom) - Math.max(origin.top, rect.top) : Math.min(origin.right, rect.right) - Math.max(origin.left, rect.left);
    const distance = along + across * (overlap > 0 ? 1 : 4) + (overlap > 0 ? 0 : 40);
    if (distance < score) { score = distance; best = index; }
  });
  return best;
}
