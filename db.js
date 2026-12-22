const DB = (function () {
    const NAME = 'cuzdanim', VER = 3, STORE = 'kv';
    let db = null, useLS = false, ready = null;

    function open() {
        if (ready) return ready;
        ready = new Promise(resolve => {
            let done = false;
            const finish = () => { if (!done) { done = true; resolve(); } };
            const t = setTimeout(() => { if (!db) { useLS = true; finish(); } }, 2000);
            try {
                const r = indexedDB.open(NAME, VER);
                r.onupgradeneeded = e => {
                    const d = e.target.result;
                    if (!d.objectStoreNames.contains(STORE)) d.createObjectStore(STORE);
                };
                r.onsuccess = e => { db = e.target.result; clearTimeout(t); finish(); };
                r.onerror = () => { useLS = true; clearTimeout(t); finish(); };
                r.onblocked = () => { useLS = true; clearTimeout(t); finish(); };
            } catch (e) { useLS = true; clearTimeout(t); finish(); }
        });
        return ready;
    }

    function set(k, v) {
        try { localStorage.setItem('db_' + k, JSON.stringify(v)); } catch (e) { }
        if (useLS || !db) return Promise.resolve();
        return new Promise(resolve => {
            try {
                const tx = db.transaction(STORE, 'readwrite');
                tx.objectStore(STORE).put(v, k);
                tx.oncomplete = tx.onerror = tx.onabort = () => resolve();
            } catch (e) { resolve(); }
        });
    }

    function get(k) {
        if (useLS || !db) {
            try { const v = localStorage.getItem('db_' + k); return Promise.resolve(v ? JSON.parse(v) : undefined); }
            catch (e) { return Promise.resolve(); }
        }
        return new Promise(resolve => {
            try {
                const tx = db.transaction(STORE, 'readonly');
                const r = tx.objectStore(STORE).get(k);
                r.onsuccess = () => resolve(r.result);
                r.onerror = () => {
                    try { const v = localStorage.getItem('db_' + k); resolve(v ? JSON.parse(v) : undefined); }
                    catch (e) { resolve(); }
                };
            } catch (e) { resolve(); }
        });
    }

    function del(k) {
        try { localStorage.removeItem('db_' + k); } catch (e) { }
        if (useLS || !db) return Promise.resolve();
        return new Promise(resolve => {
            try {
                const tx = db.transaction(STORE, 'readwrite');
                tx.objectStore(STORE).delete(k);
                tx.oncomplete = tx.onerror = () => resolve();
            } catch (e) { resolve(); }
        });
    }

    return { open, set, get, del };
})();