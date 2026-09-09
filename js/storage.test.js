const test = require('node:test');
const assert = require('node:assert/strict');

class FakeStorage {
  constructor() {
    this.map = new Map();
  }

  getItem(key) {
    return this.map.has(key) ? this.map.get(key) : null;
  }

  setItem(key, value) {
    this.map.set(key, String(value));
  }

  removeItem(key) {
    this.map.delete(key);
  }

  clear() {
    this.map.clear();
  }

  key(index) {
    return Array.from(this.map.keys())[index] || null;
  }

  get length() {
    return this.map.size;
  }
}

test('persistência com fallback local e inicialização', async () => {
  global.localStorage = new FakeStorage();
  global.navigator = { storage: { persist: async () => true } };
  global.indexedDB = undefined;
  delete require.cache[require.resolve('./storage')];

  const storageApi = require('./storage');
  await storageApi.initializeDatabase();

  assert.equal(storageApi.saveJson('demo', { count: 1 }), true);
  assert.deepEqual(storageApi.loadJson('demo', null), { count: 1 });
  assert.equal(storageApi.loadJson('missing', 'fallback'), 'fallback');
  assert.equal(storageApi.removeValue('demo'), true);
  assert.equal(storageApi.loadJson('demo', 'fallback'), 'fallback');
});
