import test from 'node:test';
import assert from 'node:assert/strict';

test('initial view and navigation render without external services', async () => {
  const handlers = {}, nodes = new Map();
  const node = (name) => {
    if (!nodes.has(name)) nodes.set(name, { innerHTML: '', classList: { add() {}, remove() {}, contains() { return false; } }, focus() {}, setAttribute() {}, addEventListener() {} });
    return nodes.get(name);
  };
  const previousDocument = globalThis.document, previousStorage = globalThis.localStorage;
  globalThis.document = {
    querySelector: node, createElement: (name) => node(name), body: { append() {} },
    addEventListener: (name, callback) => { handlers[name] = callback; }
  };
  globalThis.localStorage = { getItem: () => null, setItem() {} };
  try {
    await import('../app.mjs');
    assert.match(node('#app').innerHTML, /The Quiet Orbit/);
    const click = (dataset) => handlers.click({ target: { closest: () => ({ dataset, classList: { contains: () => false } }) } });
    click({ page: 'library' });
    assert.match(node('#app').innerHTML, /Library/);
    click({ page: 'settings' });
    assert.match(node('#app').innerHTML, /Library backup/);
  } finally {
    globalThis.document = previousDocument;
    globalThis.localStorage = previousStorage;
  }
});
