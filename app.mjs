import { STORAGE_KEY, pageFromHash, freshLibrary, safeUrl, isLocalMedia, isBundledSource, bestSource, validateLibrary, getProgress, progressPercent, directionalIndex } from './library.mjs';
import { storeMedia, readMedia, removeMedia } from './media-store.mjs';
import { catalogUrl, validProviders, originalCatalog, openCatalog, fetchCatalog } from './discovery.mjs';

const app = document.querySelector('#app');
const editor = document.querySelector('#editor');
const player = document.querySelector('#player');
const details = document.createElement('dialog');
details.id = 'details'; details.setAttribute('aria-labelledby', 'details-title'); document.body.append(details);
const escape = (value = '') => String(value).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const icons = {
  home: '<path d="m3 10 9-7 9 7v10h-6v-6H9v6H3z"/>',
  discover: '<circle cx="12" cy="12" r="9"/><path d="m15.5 8.5-2 5-5 2 2-5z"/>',
  library: '<path d="M4 5h4v14H4zM11 5h4v14h-4zM17 6l3-1 3 13-3 1z"/>',
  settings: '<circle cx="12" cy="12" r="3"/><path d="m10 3 4 0 1 3 3 1 3 3-2 3 1 3-3 3-3-1-2 3-4-1-1-3-3-2 1-4 3-1z"/>',
  search: '<circle cx="10" cy="10" r="6"/><path d="m15 15 6 6"/>',
  plus: '<path d="M12 4v16M4 12h16"/>',
  play: '<path d="m8 4 12 8-12 8z" fill="currentColor" stroke="none"/>',
  bookmark: '<path d="M6 3h12v18l-6-4-6 4z"/>',
  close: '<path d="m5 5 14 14M19 5 5 19"/>',
  film: '<rect x="3" y="4" width="18" height="16" rx="2"/><path d="M7 4v16M17 4v16M3 9h4m-4 6h4m10-6h4m-4 6h4"/>'
};
const icon = (name) => `<svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round">${icons[name] || ''}</svg>`;
let library;
try { const data = JSON.parse(localStorage.getItem(STORAGE_KEY)); library = validateLibrary(data) ? data : freshLibrary(); }
catch { library = freshLibrary(); }
library.providers = validProviders(library.providers) ? library.providers : [];
const catalogs = new Map();
const originals = originalCatalog();
const openMovies = openCatalog();
const catalogItems = () => [originals, openMovies, ...library.providers.map((url) => catalogs.get(url)).filter(Boolean)].flatMap((catalog) => catalog.items || []);
let page = pageFromHash(globalThis.location?.hash), query = '', discoverType = 'all', current = null, toastTimer, mediaObjectUrl;
function persist() {
  try { localStorage.setItem(STORAGE_KEY, JSON.stringify(library)); return true; }
  catch { toast('Storage is unavailable. Export a backup before leaving.'); return false; }
}
function toast(message) {
  const el = document.querySelector('#toast'); el.textContent = message; el.classList.add('visible');
  clearTimeout(toastTimer); toastTimer = setTimeout(() => el.classList.remove('visible'), 3500);
}
const itemById = (id) => library.items.find((item) => item.id === id) || catalogItems().find((item) => item.id === id);
function retainItem(item) {
  const existing = library.items.find((entry) => entry.id === item.id);
  if (existing) return existing;
  const copy = structuredClone(item); library.items.push(copy); return copy;
}
async function refreshCatalogs() {
  await Promise.all(library.providers.map(async (url) => {
    try { const catalog = await fetchCatalog(url); if (library.providers.includes(url)) catalogs.set(url, catalog); }
    catch { if (library.providers.includes(url)) catalogs.set(url, { name: url, error: true, items: [] }); }
  }));
  if (!document.querySelector('dialog[open]') && document.activeElement?.id !== 'search') render();
}
const artClass = (item) => item.demo && ['orbit', 'tide', 'mountains'].includes(item.art) ? item.art : `color-${[...item.title].reduce((n, c) => n + c.codePointAt(0), 0) % 4}`;
function card(item, key = 'movie') {
  const p = getProgress(item, key);
  const poster = catalogUrl(item.poster);
  return `<button class="card" data-detail="${escape(item.id)}"><span class="card-art ${artClass(item)}">${poster ? `<img class="card-poster" src="${escape(poster)}" alt="" loading="lazy" referrerpolicy="no-referrer">` : item.demo ? '' : `<span class="monogram">${escape(item.title.slice(0, 2).toUpperCase())}</span>`}<span class="card-play">${icon('play')}</span>${p.time > 0 ? `<span class="progress"><i style="width:${progressPercent(p)}%"></i></span>` : ''}</span><span class="card-title">${escape(item.title)}</span><span class="card-meta">${escape(item.year || 'Personal')} · ${item.type === 'series' ? 'Series' : 'Film'}</span></button>`;
}
function section(title, subtitle, items, empty) {
  if (title === 'Your shelf') { items = items.filter((item) => item.saved); subtitle = `${items.length} titles`; }
  return `<section class="shelf"><div class="section-head"><div><p class="eyebrow">YOUR COLLECTION</p><h2>${escape(title)}</h2></div><span class="section-note">${escape(subtitle)}</span></div>${items.length ? `<div class="cards">${items.map((item) => card(item)).join('')}</div>` : `<div class="empty">${icon('film')}<span>${escape(empty)}</span></div>`}</section>`;
}
function providerSettings() {
  return `<div class="setting-row"><div><h3>Discovery providers</h3><p>Connect an HTTPS FrameShelf catalog you trust. Providers receive requests when the app opens.</p></div><button class="secondary" data-action="provider">Add provider</button></div>
    ${library.providers.map((url, index) => `<div class="setting-row"><div><h3>${escape(catalogs.get(url)?.name || url)}</h3><p>${catalogs.get(url)?.error ? 'Could not load. Check the URL and CORS settings.' : escape(url)}</p></div><button class="secondary" data-provider-remove="${index}">Remove</button></div>`).join('')}`;
}
function render() {
  const nav = [['home', 'Home'], ['discover', 'Discover'], ['library', 'Library'], ['settings', 'Settings']];
  const all = [...new Map([...catalogItems(), ...library.items].map((item) => [item.id, item])).values()];
  const matches = all.filter((item) => `${item.title} ${item.description || ''}`.toLowerCase().includes(query.trim().toLowerCase()));
  const filteredCatalog = (catalog) => catalog.items.filter((item) => discoverType === 'all' || item.type === discoverType);
  const featured = library.items.find((item) => item.saved && item.demo) || library.items.find((item) => item.saved);
  let content;
  if (query) content = section('Search results', `${matches.length} titles`, matches, 'No titles match your search.');
  else if (page === 'settings') content = `<section class="shelf settings"><p class="eyebrow">PREFERENCES</p><h1>Settings</h1><p>Your library stays in this browser.</p><div class="setting-row"><div><h3>Library backup</h3><p>Download or restore library details and progress as JSON. Local video files are excluded.</p></div><div class="actions"><button class="secondary" data-action="export">Export</button><button class="secondary" data-action="import">Import</button></div></div><input id="import-file" type="file" accept="application/json,.json" hidden>${providerSettings()}<div class="setting-row"><div><h3>About FrameShelf</h3><p>Independent, local-first video library · Version 1.0.0</p></div></div></section>`;
  else if (page === 'discover') content = `<section class="discover-intro"><p class="eyebrow accent">EXPLORE FRAMESHELF</p><h1>Discover</h1><p>Browse original shorts and catalogs from your trusted providers.</p></section>
    <div class="actions discover-filters">${[['all', 'All'], ['movie', 'Films'], ['series', 'Series']].map(([type, label]) => `<button class="secondary" data-filter="${type}" aria-pressed="${discoverType === type}">${label}</button>`).join('')}</div>
    ${section(originals.name, `${filteredCatalog(originals).length} titles`, filteredCatalog(originals), 'No matching titles.')}
    ${section(openMovies.name, `${filteredCatalog(openMovies).length} titles`, filteredCatalog(openMovies), 'No matching titles.')}
    ${library.providers.map((url) => { const catalog = catalogs.get(url); return catalog?.error ? `<div class="empty">Catalog unavailable: ${escape(url)} <button class="secondary" data-action="refresh-providers">Retry</button></div>` : catalog ? section(catalog.name, `${filteredCatalog(catalog).length} titles`, filteredCatalog(catalog), 'No matching titles.') : '<div class="empty">Loading catalog…</div>'; }).join('')}
    <div class="discover-actions"><button class="secondary" data-action="provider">Add a trusted provider</button></div>`;
  else if (page === 'library') { const saved = library.items.filter((item) => item.saved); content = section('Library', `${saved.length} titles`, saved, 'Save a title from Discover or add your own.'); }
  else {
    const recent = library.items.filter((item) => Object.values(item.progress).some((p) => p && p.time > 0 && p.time < p.duration - 2));
    content = `${featured ? `<section class="hero ${artClass(featured)}"><div class="hero-content"><p class="eyebrow accent"><span class="spark">✦</span> FEATURED TITLE</p><h1>${escape(featured.title)}</h1><p class="hero-meta">${escape(featured.year || 'Personal')} <span>·</span> ${featured.type === 'series' ? 'Series' : 'Film'}${featured.demo ? ' <span>·</span> Original short' : ''}</p><p class="hero-description">${escape(featured.description || 'A title from your personal library.')}</p><div class="actions"><button class="primary" data-play="${escape(featured.id)}">${icon('play')} Play</button><button class="secondary" data-detail="${escape(featured.id)}">Details</button></div></div></section>` : ''}${recent.length ? section('Continue watching', `${recent.length} titles`, recent, '') : ''}${section('Your shelf', `${library.items.length} titles`, library.items, 'Add a video to start your collection.')}`;
  }
  app.innerHTML = `<div class="layout"><aside class="sidebar"><a class="brand" href="#home" aria-label="FrameShelf home"><img class="brand-logo" src="./assets/logo.svg" alt=""></a><p class="nav-label">WORKSPACE</p><nav aria-label="Main navigation">${nav.map(([id, label]) => `<button class="nav-item ${page === id && !query ? 'active' : ''}" data-page="${id}" ${page === id && !query ? 'aria-current="page"' : ''}>${icon(id)}<span>${label}</span></button>`).join('')}</nav><div class="sidebar-foot"><span class="status-dot"></span> Local library</div></aside><main><header class="topbar"><div class="search-box">${icon('search')}<input id="search" type="search" placeholder="Search your library" aria-label="Search your library" value="${escape(query)}"></div><button class="primary add" data-action="add">${icon('plus')} <span>Add title</span></button></header><div class="content">${content}</div></main></div>`;
}
function openDetail(id) {
  const item = itemById(id); if (!item) return;
  const retained = library.items.some((entry) => entry.id === id);
  details.innerHTML = `<div class="dialog-body"><button class="close" data-close="details" aria-label="Close">${icon('close')}</button><p class="eyebrow accent">TITLE DETAILS</p><h2 id="details-title">${escape(item.title)}</h2><p class="muted">${escape(item.year || 'Personal')} · ${item.type === 'series' ? 'Series' : 'Film'}</p><p>${escape(item.description || '')}</p><div class="actions"><button class="secondary" data-save="${escape(id)}">${icon('bookmark')} ${item.saved ? 'Remove from shelf' : 'Save to shelf'}</button>${retained ? `<button class="secondary" data-edit="${escape(id)}">Edit</button><button class="secondary" data-remove="${escape(id)}">Remove title</button>` : ''}</div><div class="source-list">${item.type === 'series' ? item.episodes.map((ep) => `<button class="source" data-play="${escape(id)}" data-episode="${escape(ep.id)}">${icon('play')} ${escape(ep.title)}</button>`).join('') : item.sources.map((s, index) => `<button class="source" data-play="${escape(id)}" data-source="${index}">${icon('play')} ${escape(s.label || (s.quality ? `${s.quality}p` : `Source ${index + 1}`))}</button>`).join('')}</div></div>`;
  if (!details.open) details.showModal();
}
async function removeTitle(id) {
  const item = itemById(id); if (!item || !confirm('Remove this title and any of its unshared local video files from this device?')) return;
  const sources = (title) => [...title.sources, ...title.episodes.flatMap((ep) => ep.sources)].map((s) => s.url);
  const others = new Set(library.items.filter((entry) => entry.id !== id).flatMap(sources));
  try {
    for (const url of new Set(sources(item))) if (isLocalMedia(url) && !others.has(url)) await removeMedia(url);
    library.items = library.items.filter((entry) => entry.id !== id); persist(); details.close(); render(); toast('Title removed');
  } catch { toast('Could not remove the local file.'); }
}
function openEditor(id) {
  const item = itemById(id);
  const lines = (item?.sources || []).map((s) => `${s.quality || 0} | ${s.url}`).join('\n');
  const episodes = (item?.episodes || []).map((ep) => `${ep.title} | ${ep.sources[0]?.url || ''}`).join('\n');
  editor.innerHTML = `<form class="dialog-body" id="title-form"><button type="button" class="close" data-close="editor" aria-label="Close">${icon('close')}</button><p class="eyebrow accent">PERSONAL LIBRARY</p><h2 id="editor-title">${item ? 'Edit title' : 'Add a title'}</h2><label>Title<input name="title" required maxlength="120" value="${escape(item?.title || '')}"></label><div class="form-row"><label>Type<select name="type"><option value="movie">Film</option><option value="series" ${item?.type === 'series' ? 'selected' : ''}>Series</option></select></label><label>Year<input name="year" maxlength="4" pattern="[0-9]{4}" value="${escape(item?.year || '')}" placeholder="2026"></label></div><label>Description<textarea name="description" maxlength="1000">${escape(item?.description || '')}</textarea></label><label data-type-field="movie" ${item?.type === 'series' ? 'hidden' : ''}>Film sources<textarea name="sources" placeholder="1080 | https://example.com/video.mp4">${escape(lines)}</textarea><small>One direct video URL per line, optionally preceded by quality and |.</small></label><label data-type-field="movie" ${item?.type === 'series' ? 'hidden' : ''}>Or add a local film file<input name="file" type="file" accept="video/*"><small>Files stay in this browser and are excluded from JSON backups.</small></label><label data-type-field="series" ${item?.type === 'series' ? '' : 'hidden'}>Series episodes<textarea name="episodes" placeholder="Episode 1 | https://example.com/episode.mp4">${escape(episodes)}</textarea><small>One episode per line as title | direct video URL.</small></label><p class="form-error" role="alert"></p><button class="primary" type="submit">Save title</button></form>`;
  editor.querySelector('form').addEventListener('submit', async (event) => {
    event.preventDefault(); const data = new FormData(event.currentTarget);
    const rows = (name) => String(data.get(name)).split('\n').map((line) => line.trim()).filter(Boolean);
    const source = (url, quality = 0) => {
      if (item?.demo && isBundledSource(item.id, url)) return { url, quality, label: 'Original short' };
      const valid = safeUrl(url) || (isLocalMedia(url) ? url : null); if (!valid) throw new Error('Use a valid http or https video URL.');
      return { url: valid, quality: Number(quality) || 0 };
    };
    try {
      const type = data.get('type');
      const sources = type === 'movie' ? rows('sources').map((line) => { const parts = line.split('|').map((s) => s.trim()); return parts.length > 1 ? source(parts.slice(1).join('|'), parts[0]) : source(parts[0]); }) : [];
      const eps = type === 'series' ? rows('episodes').map((line, i) => { const [title, ...url] = line.split('|').map((s) => s.trim()); if (!title || !url.length) throw new Error('Use title | URL for each episode.'); return { id: item?.episodes[i]?.id || crypto.randomUUID(), title, sources: [source(url.join('|'))] }; }) : [];
      const title = String(data.get('title')).trim(); if (!title) throw new Error('Enter a title.');
      const file = data.get('file');
      if (type === 'movie' && file?.size) sources.push({ url: await storeMedia(file), quality: 0, label: file.name });
      if (type === 'movie' ? !sources.length : !eps.length) throw new Error('Add at least one source or episode.');
      const updated = { ...(item || {}), id: item?.id || crypto.randomUUID(), title, type, year: data.get('year'), description: data.get('description'), sources, episodes: eps, saved: item?.saved ?? true, progress: item?.progress || {} };
      if (item) library.items = library.items.map((i) => i.id === id ? updated : i); else library.items.push(updated);
      const saved = persist(); editor.close(); render(); if (saved) toast('Title saved');
    } catch (error) { editor.querySelector('.form-error').textContent = error.message; }
  });
  editor.showModal();
}
function openProvider() {
  editor.innerHTML = `<form class="dialog-body"><button type="button" class="close" data-close="editor" aria-label="Close">${icon('close')}</button><p class="eyebrow accent">DISCOVERY</p><h2>Add a trusted provider</h2><p>Enter the HTTPS URL of a FrameShelf catalog. The provider will receive requests when you open FrameShelf.</p><label>Catalog URL<input name="url" type="url" required placeholder="https://example.com/catalog.json"></label><p class="form-error" role="alert"></p><button class="primary" type="submit">Connect provider</button></form>`;
  editor.querySelector('form').addEventListener('submit', async (event) => {
    event.preventDefault();
    const form = event.currentTarget, url = catalogUrl(new FormData(form).get('url'));
    const error = form.querySelector('.form-error'), submit = form.querySelector('[type="submit"]');
    if (!url || library.providers.includes(url) || library.providers.length >= 20) {
      error.textContent = 'Enter a new HTTPS catalog URL. Up to 20 providers are supported.'; return;
    }
    submit.disabled = true; error.textContent = '';
    try {
      const catalog = await fetchCatalog(url);
      if (!editor.open) return;
      library.providers.push(url); catalogs.set(url, catalog); persist(); editor.close(); navigate('discover'); toast('Provider connected');
    } catch { error.textContent = 'Could not load this catalog. Check its format and CORS settings.'; }
    finally { submit.disabled = false; }
  });
  editor.showModal();
}
async function play(id, episodeId, sourceIndex) {
  const found = itemById(id); if (!found) return;
  const item = retainItem(found);
  const ep = item.type === 'series' ? item.episodes.find((e) => e.id === episodeId) || item.episodes.find((e) => { const p = getProgress(item, e.id); return p.time > 0 && p.time < p.duration - 2; }) || item.episodes[0] : null;
  const sources = ep ? ep.sources : item.sources; const selected = sourceIndex !== undefined ? sources[Number(sourceIndex)] : bestSource(sources);
  if (!selected) { toast('No playable source'); return; }
  let url = selected.url;
  if (isLocalMedia(url)) {
    try { const file = await readMedia(url); if (!file) throw new Error('Local file is unavailable on this device.'); url = URL.createObjectURL(file); }
    catch (error) { toast(error.message || 'Unable to open local file.'); return; }
  }
  const key = ep?.id || 'movie'; const progress = getProgress(item, key);
  if (details.open) details.close();
  const next = ep ? item.episodes[item.episodes.indexOf(ep) + 1] : null;
  current = { item, key }; player.innerHTML = `<div class="player-shell"><div class="player-head"><h2 id="player-title">${escape(ep?.title || item.title)}</h2><div class="actions">${next ? `<button class="secondary" data-next="${escape(id)}" data-episode="${escape(next.id)}">Next episode</button>` : ''}<button class="secondary" data-close="player">${icon('close')} Close</button></div></div><video controls playsinline preload="metadata"></video><p class="player-message" role="status"></p></div>`;
  const video = player.querySelector('video'); video.src = url;
  if (url.startsWith('blob:')) mediaObjectUrl = url;
  video.addEventListener('loadedmetadata', () => { if (progress.time > 0 && progress.time < video.duration - 2) video.currentTime = progress.time; });
  const save = () => { if (current && Number.isFinite(video.duration) && video.duration > 0 && Number.isFinite(video.currentTime)) { item.progress[key] = { time: video.currentTime, duration: video.duration }; persist(); } };
  let lastSave = 0;
  current.save = save;
  video.addEventListener('timeupdate', () => { if (Date.now() - lastSave >= 5000) { lastSave = Date.now(); save(); } });
  video.addEventListener('pause', save); video.addEventListener('ended', save);
  video.addEventListener('error', () => { player.querySelector('.player-message').textContent = 'This source could not be played. Check the URL and browser codec support.'; });
  player.showModal(); video.play().catch(() => {});
}
player.addEventListener('close', () => { current?.save?.(); const video = player.querySelector('video'); if (video) video.pause(); if (mediaObjectUrl) { URL.revokeObjectURL(mediaObjectUrl); mediaObjectUrl = null; } current = null; render(); });
document.addEventListener('click', (event) => {
  const button = event.target.closest('button, a.brand'); if (!button) return;
  const d = button.dataset;
  if (button.classList.contains('brand')) { event.preventDefault(); navigate('home'); }
  if (d.page) navigate(d.page);
  if (['all', 'movie', 'series'].includes(d.filter)) { discoverType = d.filter; render(); }
  if (d.detail) openDetail(d.detail);
  if (d.edit) { if (details.open) details.close(); openEditor(d.edit); }
  if (d.remove) removeTitle(d.remove);
  if (d.play) play(d.play, d.episode, d.source);
  if (d.next) { player.addEventListener('close', () => play(d.next, d.episode), { once: true }); player.close(); }
  if (d.close) document.querySelector(`#${d.close}`).close();
  if (d.save) { const found = itemById(d.save); if (found) { const item = retainItem(found); item.saved = !item.saved; persist(); render(); openDetail(item.id); } }
  if (d.action === 'add') openEditor();
  if (d.action === 'provider') openProvider();
  if (d.action === 'refresh-providers') { catalogs.clear(); render(); refreshCatalogs(); }
  if (d.providerRemove !== undefined) {
    const url = library.providers[Number(d.providerRemove)];
    if (url && confirm('Disconnect this provider? Titles already saved to your shelf will remain.')) {
      library.providers = library.providers.filter((entry) => entry !== url); catalogs.delete(url); persist(); render(); toast('Provider disconnected');
    }
  }
  if (d.action === 'export') {
    const json = JSON.stringify(library, null, 2);
    if (window.FrameShelfAndroid) { window.FrameShelfAndroid.exportBackup(json); return; }
    const url = URL.createObjectURL(new Blob([json], { type: 'application/json' }));
    const a = document.createElement('a'); a.href = url; a.download = 'frameshelf-backup.json'; a.click(); setTimeout(() => URL.revokeObjectURL(url), 1000);
  }
  if (d.action === 'import') document.querySelector('#import-file').click();
});
document.addEventListener('input', (event) => {
  if (event.target.id === 'search') {
    const position = event.target.selectionStart; query = event.target.value; render(); const input = document.querySelector('#search'); input.focus();
    if (position !== null) try { input.setSelectionRange(position, position); } catch { /* search input support varies */ }
  }
});
document.addEventListener('change', async (event) => {
  if (event.target.name === 'type' && editor.open) {
    for (const field of editor.querySelectorAll('[data-type-field]')) field.hidden = field.dataset.typeField !== event.target.value;
    return;
  }
  if (event.target.id !== 'import-file' || !event.target.files[0]) return;
  try {
    const data = JSON.parse(await event.target.files[0].text());
    if (!validateLibrary(data) || (data.providers !== undefined && !validProviders(data.providers))) throw new Error('Invalid FrameShelf backup.');
    if (confirm('Replace the current library with this backup?')) { library = data; library.providers ||= []; catalogs.clear(); const saved = persist(); render(); refreshCatalogs(); if (saved) toast('Backup restored'); }
  } catch (error) { toast(error.message || 'Unable to read backup.'); }
  event.target.value = '';
});
document.addEventListener('keydown', (event) => {
  const directions = { ArrowLeft: 'left', ArrowRight: 'right', ArrowUp: 'up', ArrowDown: 'down' };
  const direction = directions[event.key];
  if (!direction || event.altKey || event.ctrlKey || event.metaKey || event.target.closest('input, textarea, select, video, [contenteditable]')) return;
  const scope = document.querySelector('dialog[open]') || document;
  const elements = [...scope.querySelectorAll('button:not([disabled]), a[href]')].filter((el) => {
    const r = el.getBoundingClientRect(); return r.width > 0 && r.height > 0;
  });
  const active = document.activeElement, index = elements.indexOf(active);
  if (!elements.length) return;
  if (index < 0) { event.preventDefault(); elements[0].focus(); return; }
  const next = directionalIndex(active.getBoundingClientRect(), elements.map((el) => el.getBoundingClientRect()), direction);
  if (next >= 0) { event.preventDefault(); elements[next].focus(); }
});
function navigate(destination) {
  page = pageFromHash(destination); query = '';
  if (globalThis.location && location.hash !== `#${page}`) location.hash = page;
  render();
}
globalThis.addEventListener?.('hashchange', () => {
  const destination = pageFromHash(location.hash);
  if (destination !== page) { page = destination; query = ''; render(); }
});
render();
if (library.providers.length) refreshCatalogs();
if ('serviceWorker' in navigator && location.hostname !== 'appassets.frameshelf.local' && (location.protocol === 'https:' || location.hostname === '127.0.0.1' || location.hostname === 'localhost')) {
  navigator.serviceWorker.register('./sw.js').catch(() => {});
}
