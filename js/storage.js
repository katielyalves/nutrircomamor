(function (global) {
  const STORAGE_KEYS = {
    families: 'nutrir_families',
    attendances: 'nutrir_attendances',
    logged: 'nutrir_logged'
  };

  const memoryCache = {};
  let dbPromise = null;

  function getStorage() {
    try {
      if (global.localStorage) {
        return global.localStorage;
      }
    } catch (error) {
      console.warn('Armazenamento local indisponível:', error);
    }
    return null;
  }

  function isStorageAvailable() {
    return !!getStorage();
  }

  function requestPersistentStorage() {
    if (!global.navigator || !global.navigator.storage || !global.navigator.storage.persist) {
      return Promise.resolve(false);
    }

    return global.navigator.storage.persist().catch(() => false);
  }

  function openDatabase() {
    if (!global.indexedDB || typeof global.indexedDB.open !== 'function') {
      return Promise.resolve(null);
    }

    if (dbPromise) {
      return dbPromise;
    }

    dbPromise = new Promise((resolve) => {
      const request = global.indexedDB.open('nutrirDB', 1);

      request.onupgradeneeded = () => {
        const db = request.result;
        if (!db.objectStoreNames.contains('kv')) {
          db.createObjectStore('kv', { keyPath: 'key' });
        }
      };

      request.onsuccess = () => resolve(request.result);
      request.onerror = () => {
        dbPromise = null;
        resolve(null);
      };
    });

    return dbPromise;
  }

  function persistToIndexedDb(key, value) {
    return openDatabase().then((db) => {
      if (!db) {
        return false;
      }

      return new Promise((resolve) => {
        const transaction = db.transaction('kv', 'readwrite');
        const store = transaction.objectStore('kv');
        const request = store.put({ key: String(key), value });

        request.onsuccess = () => resolve(true);
        request.onerror = () => resolve(false);
      });
    });
  }

  function loadJson(key, fallback = null) {
    const cacheKey = String(key);
    if (Object.prototype.hasOwnProperty.call(memoryCache, cacheKey)) {
      return memoryCache[cacheKey];
    }

    const storage = getStorage();
    if (storage) {
      try {
        const rawValue = storage.getItem(key);
        if (rawValue === null || rawValue === undefined) {
          return fallback;
        }

        const parsedValue = JSON.parse(rawValue);
        memoryCache[cacheKey] = parsedValue;
        return parsedValue;
      } catch (error) {
        console.warn(`Não foi possível ler ${key}:`, error);
      }
    }

    return fallback;
  }

  function saveJson(key, value) {
    const storage = getStorage();
    const cacheKey = String(key);
    memoryCache[cacheKey] = value;

    if (!storage) {
      persistToIndexedDb(key, value).catch(() => undefined);
      return true;
    }

    try {
      storage.setItem(key, JSON.stringify(value));
    } catch (error) {
      console.warn(`Não foi possível salvar ${key}:`, error);
      return false;
    }

    persistToIndexedDb(key, value).catch(() => undefined);
    return true;
  }

  function removeValue(key) {
    const storage = getStorage();
    const cacheKey = String(key);
    delete memoryCache[cacheKey];

    if (!storage) {
      persistToIndexedDb(cacheKey, null).catch(() => undefined);
      return true;
    }

    try {
      storage.removeItem(key);
    } catch (error) {
      console.warn(`Não foi possível remover ${key}:`, error);
      return false;
    }

    openDatabase().then((db) => {
      if (!db) {
        return;
      }

      const transaction = db.transaction('kv', 'readwrite');
      const store = transaction.objectStore('kv');
      store.delete(String(key));
    }).catch(() => undefined);

    return true;
  }

  function initializeDatabase() {
    return openDatabase().then((db) => {
      if (!db) {
        return false;
      }

      const storage = getStorage();
      if (!storage) {
        return true;
      }

      const keysToSync = Object.values(STORAGE_KEYS);
      const syncTasks = keysToSync.map((key) => {
        try {
          const rawValue = storage.getItem(key);
          if (rawValue === null || rawValue === undefined) {
            return Promise.resolve(false);
          }
          return persistToIndexedDb(key, JSON.parse(rawValue));
        } catch (error) {
          console.warn(`Não foi possível migrar ${key}:`, error);
          return Promise.resolve(false);
        }
      });

      return Promise.all(syncTasks).then(() => true);
    });
  }

  const api = {
    STORAGE_KEYS,
    isStorageAvailable,
    requestPersistentStorage,
    loadJson,
    saveJson,
    removeValue,
    initializeDatabase,
    openDatabase,
    persistToIndexedDb
  };

  global.NutrirStorage = api;

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = api;
  }
})(typeof window !== 'undefined' ? window : globalThis);
