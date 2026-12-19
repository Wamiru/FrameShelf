import test from 'node:test';
import assert from 'node:assert/strict';
import { freshLibrary } from '../library.mjs';

test('initial view and navigation render without external services', async () => {
  const handlers = {}, nodes = new Map();
  const node = (name) => {
    if (!nodes.has(name)) nodes.set(name, { innerHTML: '', classList: { add() {}, remove() {}, contains() { return false; } }, focus() {}, setAttribute() {}, addEventListener() {} });
    return nodes.get(name);
  };
  const previousDocument = globalThis.document, previousStorage = globalThis.localStorage;
  const previousLocation = globalThis.location, previousListener = globalThis.addEventListener;
  globalThis.document = {
    querySelector: node, createElement: (name) => node(name), body: { append() {} },
    addEventListener: (name, callback) => { handlers[name] = callback; }
  };
  const library = freshLibrary(); library.items[1].saved = false;
  globalThis.localStorage = { getItem: () => JSON.stringify(library), setItem() {} };
  let hash = '#home';
  globalThis.location = { get hash() { return hash; }, set hash(value) { hash = value.startsWith('#') ? value : `#${value}`; } };
  globalThis.addEventListener = (name, callback) => { handlers[name] = callback; };
  try {
    await import('../app.mjs');
    assert.match(node('#app').innerHTML, /The Quiet Orbit/);
    assert.doesNotMatch(node('#app').innerHTML, /Tidal Light/);
    const click = (dataset) => handlers.click({ target: { closest: () => ({ dataset, classList: { contains: () => false } }) } });
    click({ page: 'library' });
    assert.match(node('#app').innerHTML, /Library/);
    assert.doesNotMatch(node('#app').innerHTML, /Tidal Light/);
    assert.equal(location.hash, '#library');
    click({ page: 'discover' });
    assert.match(node('#app').innerHTML, /FrameShelf originals/);
    assert.match(node('#app').innerHTML, /Tidal Light/);
    click({ filter: 'series' });
    assert.doesNotMatch(node('#app').innerHTML, /Tidal Light/);
    click({ filter: 'all' });
    click({ page: 'settings' });
    assert.match(node('#app').innerHTML, /Library backup/);
    location.hash = '#library'; handlers.hashchange();
    assert.doesNotMatch(node('#app').innerHTML, /Tidal Light/);
    assert.match(node('#app').innerHTML, /<h2>Library<\/h2>/);
  } finally {
    globalThis.document = previousDocument;
    globalThis.localStorage = previousStorage;
    globalThis.location = previousLocation;
    globalThis.addEventListener = previousListener;
  }
});
