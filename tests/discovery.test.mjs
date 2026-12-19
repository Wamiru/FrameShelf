import test from 'node:test';
import assert from 'node:assert/strict';
import { catalogUrl, validProviders, originalCatalog, openCatalog, parseCatalog, fetchCatalog } from '../discovery.mjs';

const address = 'https://example.com/catalog.json';
const film = { id: 'film', title: 'Film', type: 'movie', sources: [{ url: 'https://example.com/film.mp4', quality: 720 }] };
const series = { id: 'series', title: 'Series', type: 'series', episodes: [{ title: 'Pilot', sources: film.sources }] };
const catalog = { version: 1, name: 'Test catalog', items: [film, series] };

test('only public HTTPS-style catalog URLs without credentials or fragments are accepted', () => {
  for (const value of ['http://example.com', 'javascript:alert(1)', 'https://user:pass@example.com', 'https://example.com/#key']) assert.equal(catalogUrl(value), null);
  assert.equal(validProviders([address]), true);
  assert.equal(validProviders([address, address]), false);
  assert.equal(validProviders(['http://example.com/']), false);
});

test('catalogs normalize titles, sources and episodes into stable provider IDs', () => {
  const result = parseCatalog(catalog, address);
  assert.equal(result.name, 'Test catalog');
  assert.equal(result.items[0].sources[0].quality, 720);
  assert.equal(result.items[1].episodes[0].title, 'Pilot');
  assert.equal(result.items[0].id, parseCatalog(catalog, address).items[0].id);
  assert.notEqual(result.items[0].id, parseCatalog(catalog, 'https://other.example/catalog.json').items[0].id);
  assert.equal(originalCatalog().items.length, 3);
  assert.match(openCatalog().items[0].description, /Blender Foundation/);
  assert.match(openCatalog().items[0].sources[0].url, /^https:\/\/download\.blender\.org\//);
});

test('invalid catalogs and unsafe video sources are rejected', () => {
  assert.throws(() => parseCatalog({ ...catalog, items: [film, film] }, address));
  assert.throws(() => parseCatalog({ ...catalog, items: [{ ...film, sources: [{ url: 'javascript:alert(1)' }] }] }, address));
  assert.throws(() => parseCatalog({ ...catalog, items: [{ ...series, episodes: [] }] }, address));
  assert.throws(() => parseCatalog({ ...catalog, version: 2 }, address));
});

test('catalog fetch omits credentials and refuses redirects', async () => {
  const previous = globalThis.fetch;
  let options;
  globalThis.fetch = async (_url, request) => { options = request; return new Response(JSON.stringify(catalog)); };
  try {
    assert.equal((await fetchCatalog(address)).items.length, 2);
    assert.equal(options.credentials, 'omit');
    assert.equal(options.redirect, 'error');
  } finally { globalThis.fetch = previous; }
});
