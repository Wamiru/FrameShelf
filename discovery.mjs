import { freshLibrary, safeUrl } from './library.mjs';

export function catalogUrl(value) {
  try {
    const url = new URL(value);
    if (url.protocol !== 'https:' || url.username || url.password || url.hash || url.href.length > 2048) return null;
    return url.href;
  } catch { return null; }
}

export function validProviders(value) {
  return Array.isArray(value) && value.length <= 20 &&
    value.every((url) => typeof url === 'string' && catalogUrl(url) === url) && new Set(value).size === value.length;
}

export function originalCatalog() {
  return { name: 'FrameShelf originals', items: freshLibrary().items.map((item) => ({ ...item, saved: false })) };
}

export function openCatalog() {
  return { name: 'Open movies', items: [{
    id: 'blender-sintel-trailer', title: 'Sintel — Official Trailer', type: 'movie', year: '2010',
    description: 'The official trailer for Sintel, an independent animated short. © Blender Foundation | durian.blender.org. Creative Commons Attribution 3.0.',
    sources: [{ url: 'https://download.blender.org/durian/trailer/sintel_trailer-480p.mp4', label: 'Official trailer', quality: 480 }],
    episodes: [], progress: {}, saved: false
  }] };
}

function readSources(value) {
  if (!Array.isArray(value) || !value.length || value.length > 10) throw new Error('Each video needs 1–10 sources.');
  return value.map((source) => {
    const url = catalogUrl(source?.url);
    if (!url || !safeUrl(url)) throw new Error('Video sources must use HTTPS.');
    const quality = Number(source.quality);
    return { url, quality: Number.isFinite(quality) && quality > 0 && quality <= 8640 ? quality : 0,
      label: String(source.label || '').slice(0, 80) };
  });
}

export function parseCatalog(data, address) {
  const url = catalogUrl(address);
  if (!url || !data || data.version !== 1 || typeof data.name !== 'string' || !data.name.trim() ||
    !Array.isArray(data.items) || data.items.length > 250) throw new Error('Invalid FrameShelf catalog.');
  const ids = new Set();
  const items = data.items.map((entry) => {
    if (!entry || typeof entry.id !== 'string' || !entry.id.trim() || entry.id.length > 120 || ids.has(entry.id) ||
      typeof entry.title !== 'string' || !entry.title.trim() || entry.title.length > 120 ||
      !['movie', 'series'].includes(entry.type)) throw new Error('Invalid or duplicate catalog title.');
    ids.add(entry.id);
    const episodes = [];
    if (entry.type === 'series') {
      if (!Array.isArray(entry.episodes) || !entry.episodes.length || entry.episodes.length > 200) throw new Error('Series need 1–200 episodes.');
      entry.episodes.forEach((ep, index) => {
        if (!ep || typeof ep.title !== 'string' || !ep.title.trim()) throw new Error('Invalid episode.');
        episodes.push({ id: `episode-${index + 1}`, title: ep.title.trim().slice(0, 120), sources: readSources(ep.sources) });
      });
    }
    return { id: `provider:${encodeURIComponent(url)}:${encodeURIComponent(entry.id)}`,
      title: entry.title.trim(), type: entry.type, year: /^\d{4}$/.test(String(entry.year || '')) ? String(entry.year) : '',
      description: String(entry.description || '').slice(0, 1000), poster: catalogUrl(entry.poster) || '',
      sources: entry.type === 'movie' ? readSources(entry.sources) : [], episodes, progress: {}, saved: false };
  });
  return { name: data.name.trim().slice(0, 80), items };
}

export async function fetchCatalog(address) {
  const url = catalogUrl(address);
  if (!url) throw new Error('Enter an HTTPS catalog URL.');
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 10000);
  try {
    const response = await fetch(url, { signal: controller.signal, credentials: 'omit', redirect: 'error', referrerPolicy: 'no-referrer' });
    if (!response.ok) throw new Error('The catalog could not be loaded.');
    if (Number(response.headers.get('content-length')) > 1000000) throw new Error('Catalog is too large.');
    const text = await response.text();
    if (text.length > 1000000) throw new Error('Catalog is too large.');
    return parseCatalog(JSON.parse(text), url);
  } finally { clearTimeout(timer); }
}
