// Kleine IndexedDB-wrapper. Alle recepten blijven lokaal op het toestel.
const DB = (() => {
  const NAME = 'recepten';
  const STORE = 'recipes';
  let dbPromise;

  function open() {
    if (!dbPromise) {
      dbPromise = new Promise((resolve, reject) => {
        const req = indexedDB.open(NAME, 1);
        req.onupgradeneeded = () => {
          req.result.createObjectStore(STORE, { keyPath: 'id' });
        };
        req.onsuccess = () => resolve(req.result);
        req.onerror = () => reject(req.error);
      });
    }
    return dbPromise;
  }

  async function tx(mode, fn) {
    const db = await open();
    return new Promise((resolve, reject) => {
      const t = db.transaction(STORE, mode);
      const store = t.objectStore(STORE);
      const result = fn(store);
      t.oncomplete = () => resolve(result && 'result' in result ? result.result : undefined);
      t.onerror = () => reject(t.error);
    });
  }

  return {
    all: () => tx('readonly', s => s.getAll()),
    get: id => tx('readonly', s => s.get(id)),
    put: recipe => {
      // nooit een recept zonder code opslaan (dan is het niet meer te openen)
      if (recipe && (recipe.id == null || String(recipe.id).trim() === '')) recipe.id = Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
      return tx('readwrite', s => s.put(recipe));
    },
    remove: id => tx('readwrite', s => s.delete(id)),
    clear: () => {   // alles van dit toestel (bij uitloggen), ook de vinkjes en kookstappen in menu's (MenuTicks en MenuSteps in app.js)
      try { localStorage.removeItem('recepten-menu-vinkjes'); localStorage.removeItem('recepten-menu-stappen'); } catch { /* geen opslag */ }
      return tx('readwrite', s => s.clear());
    },
    async putMany(list) {
      const db = await open();
      return new Promise((resolve, reject) => {
        const t = db.transaction(STORE, 'readwrite');
        const s = t.objectStore(STORE);
        list.forEach(r => s.put(r));
        t.oncomplete = resolve;
        t.onerror = () => reject(t.error);
      });
    },
  };
})();
