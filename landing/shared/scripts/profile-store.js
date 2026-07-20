/**
 * DEUS Profile Store — per-record IndexedDB storage for large local archives.
 * Avoids loading millions of profiles into RAM; supports cursor search & lazy detail load.
 */
(function (global) {
    'use strict';

    const DB_NAME = 'deus_docs_import';
    const DB_VERSION = 4;
    const PROFILES_STORE = 'profiles';
    const ARCHIVE_STORE = 'archive';
    const FILES_STORE = 'files';
    const META_KEY = 'profiles_meta_v3';
    const LEGACY_META_KEY = 'dossiers_meta';
    const LEGACY_KEY = 'dossiers';
    const SHARD_PREFIX = 'shard_';
    const PUT_BATCH = 5000;
    const SCAN_YIELD_EVERY = 2000;

    let dbPromise = null;

    const openDb = () => {
        if (dbPromise) return dbPromise;
        let hasTimedOut = false;
        dbPromise = new Promise((resolve, reject) => {
            const timeout = setTimeout(() => {
                hasTimedOut = true;
                console.warn('DeusProfileStore DB open timed out');
                dbPromise = null;
                reject(new Error('DB_OPEN_TIMEOUT'));
            }, 30000);
            const req = indexedDB.open(DB_NAME, DB_VERSION);
            req.onupgradeneeded = (ev) => {
                const db = ev.target.result;
                if (!db.objectStoreNames.contains(FILES_STORE)) {
                    db.createObjectStore(FILES_STORE);
                }
                if (!db.objectStoreNames.contains(ARCHIVE_STORE)) {
                    db.createObjectStore(ARCHIVE_STORE);
                }
                if (!db.objectStoreNames.contains(PROFILES_STORE)) {
                    const store = db.createObjectStore(PROFILES_STORE, { keyPath: 'id' });
                    store.createIndex('createdAt', 'createdAt', { unique: false });
                    store.createIndex('nameLower', 'nameLower', { unique: false });
                    store.createIndex('type', 'type', { unique: false });
                }
            };
            req.onsuccess = () => {
                clearTimeout(timeout);
                const db = req.result;
                if (hasTimedOut) {
                    try { db.close(); } catch (e) {}
                    return;
                }
                db.onversionchange = () => {
                    db.close();
                    dbPromise = null;
                };
                resolve(db);
            };
            req.onerror = () => {
                clearTimeout(timeout);
                if (!hasTimedOut) reject(req.error);
            };
            req.onblocked = () => {
                clearTimeout(timeout);
                console.warn('DeusProfileStore DB open blocked');
                reject(new Error('DB_BLOCKED'));
            };
        });
        return dbPromise;
    };

    const closeDb = async () => {
        if (dbPromise) {
            try {
                const db = await Promise.race([
                    dbPromise,
                    new Promise((_, r) => setTimeout(() => r(new Error('timeout')), 500))
                ]);
                if (db && typeof db.close === 'function') db.close();
            } catch (e) { /* ignore */ }
            dbPromise = null;
        }
    };

    const deleteDb = async () => {
        await closeDb();
        return new Promise((resolve, reject) => {
            const timeout = setTimeout(() => {
                console.warn('DB delete timed out');
                resolve(); // Treat timeout as success to prevent hangs
            }, 2000);
            try {
                const req = indexedDB.deleteDatabase(DB_NAME);
                req.onsuccess = () => { clearTimeout(timeout); resolve(); };
                req.onerror = () => { clearTimeout(timeout); reject(req.error); };
                req.onblocked = () => { clearTimeout(timeout); resolve(); }; // continue if blocked
            } catch (e) {
                clearTimeout(timeout);
                reject(e);
            }
        });
    };

    const txGet = (storeName, key) => openDb().then(db => new Promise((resolve, reject) => {
        const timeout = setTimeout(() => reject(new Error('TX_GET_TIMEOUT')), 30000);
        try {
            const tx = db.transaction(storeName, 'readonly');
            const req = tx.objectStore(storeName).get(key);
            req.onsuccess = () => { clearTimeout(timeout); resolve(req.result ?? null); };
            req.onerror = () => { clearTimeout(timeout); reject(req.error); };
        } catch(e) { clearTimeout(timeout); reject(e); }
    }));

    const txPut = (storeName, value, key) => openDb().then(db => new Promise((resolve, reject) => {
        const timeout = setTimeout(() => reject(new Error('TX_PUT_TIMEOUT')), 30000);
        try {
            const tx = db.transaction(storeName, 'readwrite');
            const req = key !== undefined
                ? tx.objectStore(storeName).put(value, key)
                : tx.objectStore(storeName).put(value);
            req.onsuccess = () => { clearTimeout(timeout); resolve(); };
            req.onerror = () => { clearTimeout(timeout); reject(req.error); };
        } catch(e) { clearTimeout(timeout); reject(e); }
    }));

    const txDelete = (storeName, key) => openDb().then(db => new Promise((resolve, reject) => {
        const timeout = setTimeout(() => reject(new Error('TX_DELETE_TIMEOUT')), 30000);
        try {
            const tx = db.transaction(storeName, 'readwrite');
            const req = tx.objectStore(storeName).delete(key);
            req.onsuccess = () => { clearTimeout(timeout); resolve(); };
            req.onerror = () => { clearTimeout(timeout); reject(req.error); };
        } catch(e) { clearTimeout(timeout); reject(e); }
    }));

    const txClear = (storeName) => openDb().then(db => new Promise((resolve, reject) => {
        const timeout = setTimeout(() => reject(new Error('TX_CLEAR_TIMEOUT')), 30000);
        try {
            const tx = db.transaction(storeName, 'readwrite');
            const req = tx.objectStore(storeName).clear();
            req.onsuccess = () => { clearTimeout(timeout); resolve(); };
            req.onerror = () => { clearTimeout(timeout); reject(req.error); };
        } catch(e) { clearTimeout(timeout); reject(e); }
    }));

    const normalizeRecord = (rec) => {
        const d = { ...rec };
        if (!d.id) d.id = 'dossier_' + Date.now() + '_' + Math.random().toString(36).slice(2, 7);
        if (!d.createdAt) d.createdAt = Date.now();
        if (!d.type) d.type = 'person';
        d.nameLower = String(d.name || '').toLowerCase();
        return d;
    };

    const getMeta = async () => txGet(ARCHIVE_STORE, META_KEY);

    const setMeta = async (meta) => txPut(ARCHIVE_STORE, meta, META_KEY);

    /** True if at least one profile exists (O(1) cursor step). */
    const hasAny = async () => {
        const db = await openDb();
        return new Promise((resolve, reject) => {
            const timeout = setTimeout(() => reject(new Error('HAS_ANY_TIMEOUT')), 30000);
            try {
                const tx = db.transaction(PROFILES_STORE, 'readonly');
                const req = tx.objectStore(PROFILES_STORE).openCursor();
                req.onsuccess = () => { clearTimeout(timeout); resolve(!!req.result); };
                req.onerror = () => { clearTimeout(timeout); reject(req.error); };
            } catch(e) { clearTimeout(timeout); reject(e); }
        });
    };

    const countRecords = () => openDb().then(db => new Promise((resolve, reject) => {
        const timeout = setTimeout(() => reject(new Error('COUNT_TIMEOUT')), 30000);
        try {
            const tx = db.transaction(PROFILES_STORE, 'readonly');
            const req = tx.objectStore(PROFILES_STORE).count();
            req.onsuccess = () => { clearTimeout(timeout); resolve(req.result || 0); };
            req.onerror = () => { clearTimeout(timeout); reject(req.error); };
        } catch(e) { clearTimeout(timeout); reject(e); }
    }));

    const count = async () => {
        const meta = await getMeta();
        if (meta?.count != null) return meta.count;
        return countRecords();
    };

    /** Fast count for startup: meta only, optional one-time repair if store has rows but meta is missing. */
    const getCountFast = async () => {
        const meta = await getMeta();
        if (meta?.count != null) return meta.count;
        if (!(await hasAny())) return 0;
        const n = await countRecords();
        await setMeta({ version: 3, count: n, migrated: !!meta?.migrated, updatedAt: Date.now() });
        return n;
    };

    const get = async (id) => {
        if (!id) return null;
        return txGet(PROFILES_STORE, id);
    };

    const getMany = async (ids) => {
        if (!ids?.length) return [];
        const db = await openDb();
        return new Promise((resolve, reject) => {
            const tx = db.transaction(PROFILES_STORE, 'readonly');
            const store = tx.objectStore(PROFILES_STORE);
            const out = [];
            let pending = ids.length;
            ids.forEach((id) => {
                const req = store.get(id);
                req.onsuccess = () => {
                    if (req.result) out.push(req.result);
                    pending--;
                    if (pending === 0) resolve(out);
                };
                req.onerror = () => reject(req.error);
            });
            tx.onerror = () => reject(tx.error);
        });
    };

    const put = async (record) => {
        const d = normalizeRecord(record);
        await txPut(PROFILES_STORE, d);
        return d;
    };

    const putBatch = async (records, opts = {}) => {
        if (!records?.length) return 0;
        const db = await openDb();
        let written = 0;
        for (let i = 0; i < records.length; i += PUT_BATCH) {
            const slice = records.slice(i, i + PUT_BATCH);
            await new Promise((resolve, reject) => {
                const tx = db.transaction(PROFILES_STORE, 'readwrite');
                const store = tx.objectStore(PROFILES_STORE);
                slice.forEach(rec => {
                    if (!rec?.id) return;
                    store.put(normalizeRecord(rec));
                    written++;
                });
                tx.oncomplete = () => resolve();
                tx.onerror = () => reject(tx.error);
            });
            if (opts.onProgress) opts.onProgress(Math.min(i + PUT_BATCH, records.length), records.length);
            if (opts.yieldFn) await opts.yieldFn();
        }
        const meta = await getMeta() || { version: 3, count: 0 };
        if (opts.setCount != null) meta.count = opts.setCount;
        else if (opts.incrementBy) meta.count = Math.max(0, (meta.count || 0) + opts.incrementBy);
        else meta.count = await countRecords();
        meta.updatedAt = Date.now();
        await setMeta(meta);
        return written;
    };

    const remove = async (id) => {
        await txDelete(PROFILES_STORE, id);
        const meta = await getMeta();
        if (meta) {
            meta.count = Math.max(0, (meta.count || 1) - 1);
            meta.updatedAt = Date.now();
            await setMeta(meta);
        }
    };

    const clearAll = async () => {
        await txClear(PROFILES_STORE);
        await setMeta({ version: 3, count: 0, updatedAt: Date.now() });
    };

    const incrementCount = async (delta) => {
        const meta = await getMeta() || { version: 3, count: 0 };
        meta.count = Math.max(0, (meta.count || 0) + delta);
        meta.updatedAt = Date.now();
        await setMeta(meta);
        return meta.count;
    };

    /** Iterate all profiles; callback receives (doc, index). Return false to stop. */
    const iterate = async (callback, opts = {}) => {
        const db = await openDb();
        const storeName = PROFILES_STORE;
        const indexName = opts.index || null;
        const direction = opts.direction || 'next';
        let scanned = 0;
        let totalCount = null;

        // If caller wants progress, get an approximate total count first.
        if (typeof opts.onProgress === 'function') {
            try {
                totalCount = await count();
            } catch (e) {
                totalCount = null;
            }
            // initial progress report
            try { opts.onProgress(0, totalCount); } catch (_) {}
        }

        return new Promise((resolve, reject) => {
            const tx = db.transaction(storeName, 'readonly');
            const source = indexName
                ? tx.objectStore(storeName).index(indexName)
                : tx.objectStore(storeName);
            const req = source.openCursor(null, direction);

            const step = (cursor) => {
                if (!cursor) {
                    resolve(scanned);
                    return;
                }
                scanned++;
                if (typeof opts.onProgress === 'function' && (scanned % 200 === 0 || !cursor)) {
                    try { opts.onProgress(scanned, totalCount); } catch (_) {}
                }
                const keep = callback(cursor.value, scanned - 1, cursor);
                if (keep === false) {
                    resolve(scanned);
                    return;
                }
                    if (scanned % SCAN_YIELD_EVERY === 0 && opts.yieldFn) {
                        // To avoid TransactionInactiveError we must not call cursor.continue()
                        // after an awaited asynchronous boundary on the same transaction.
                        // Instead, capture the resume key and create a new transaction after the yield.
                        const resumeKey = cursor.key;
                        opts.yieldFn().then(() => {
                            try {
                                const range = IDBKeyRange.lowerBound(resumeKey, true);
                                const tx2 = db.transaction(storeName, 'readonly');
                                const src2 = indexName ? tx2.objectStore(storeName).index(indexName) : tx2.objectStore(storeName);
                                const req2 = src2.openCursor(range, direction);
                                req2.onsuccess = (ev2) => step(ev2.target.result);
                                req2.onerror = () => reject(req2.error);
                            } catch (e) {
                                reject(e);
                            }
                        }).catch(err => reject(err));
                        return;
                    }
                    cursor.continue();
            };

            req.onsuccess = (e) => step(e.target.result);
            req.onerror = () => reject(req.error);
        });
    };

    /** Collect ids matching predicate (async, chunked yields). */
    const collectIds = async (predicate, opts = {}) => {
        const ids = [];
        let gen = opts.generation;
        await iterate((doc) => {
            if (gen != null && opts.getGeneration && opts.getGeneration() !== gen) return false;
            if (predicate(doc)) ids.push(doc.id);
            if (opts.onPartial && ids.length % 5000 === 0) opts.onPartial(ids.slice());
            return true;
        }, { yieldFn: opts.yieldFn, index: opts.index, direction: opts.direction });
        return ids;
    };

    /** Page of ids sorted by createdAt desc (default). */
    const getPageIds = async (offset, limit, sortMode = 'newest') => {
        const db = await openDb();
        const ids = [];
        const direction = sortMode === 'oldest' ? 'next' : 'prev';
        let skipped = 0;

        return new Promise((resolve, reject) => {
            const tx = db.transaction(PROFILES_STORE, 'readonly');
            const idx = tx.objectStore(PROFILES_STORE).index('createdAt');
            const req = idx.openCursor(null, direction);

            req.onsuccess = (e) => {
                const cursor = e.target.result;
                if (!cursor) {
                    resolve(ids);
                    return;
                }
                if (skipped < offset) {
                    skipped++;
                    cursor.continue();
                    return;
                }
                ids.push(cursor.value.id);
                if (ids.length >= limit) {
                    resolve(ids);
                    return;
                }
                cursor.continue();
            };
            req.onerror = () => reject(req.error);
        });
    };

    /**
     * Fast prefix search on the nameLower index.
     * Returns matching profile records (up to `limit`) whose lowercased name
     * starts with any token in the query. Results stream via `onBatch` callback.
     */
    const searchByPrefix = async (query, opts = {}) => {
        const limit = opts.limit || 200;
        const onBatch = opts.onBatch || (() => {});
        const onProgress = opts.onProgress || (() => {});
        const tokens = String(query || '').toLowerCase().trim().split(/\s+/).filter(Boolean);
        if (!tokens.length) return [];

        const db = await openDb();
        const results = [];
        const seenIds = new Set();

        for (const token of tokens) {
            if (results.length >= limit) break;
            const lower = token;
            const upper = token.slice(0, -1) + String.fromCharCode(token.charCodeAt(token.length - 1) + 1);
            const range = IDBKeyRange.bound(lower, upper, false, true);

            await new Promise((resolve, reject) => {
                const tx = db.transaction(PROFILES_STORE, 'readonly');
                const idx = tx.objectStore(PROFILES_STORE).index('nameLower');
                const req = idx.openCursor(range);
                let batchBuf = [];

                req.onsuccess = (e) => {
                    const cursor = e.target.result;
                    if (!cursor || results.length >= limit) {
                        if (batchBuf.length) {
                            results.push(...batchBuf);
                            onBatch(batchBuf, results.length);
                        }
                        resolve();
                        return;
                    }
                    const doc = cursor.value;
                    if (!seenIds.has(doc.id)) {
                        seenIds.add(doc.id);
                        batchBuf.push(doc);
                        if (batchBuf.length >= 20) {
                            results.push(...batchBuf);
                            onBatch(batchBuf, results.length);
                            batchBuf = [];
                        }
                    }
                    onProgress(results.length + batchBuf.length);
                    cursor.continue();
                };
                req.onerror = () => reject(req.error);
            });
        }
        return results;
    };

    const hasLegacyArchive = async () => {
        try {
            const archiveMeta = await txGet(ARCHIVE_STORE, LEGACY_META_KEY);
            if (archiveMeta?.shards > 0) {
                return { present: true, count: archiveMeta.count || 0, shards: archiveMeta.shards };
            }
            const legacy = await txGet(ARCHIVE_STORE, LEGACY_KEY);
            if (Array.isArray(legacy) && legacy.length) {
                return { present: true, count: legacy.length, shards: 0 };
            }
            const shard0 = await txGet(ARCHIVE_STORE, SHARD_PREFIX + '0');
            if (Array.isArray(shard0) && shard0.length) {
                let shards = 1;
                let count = shard0.length;
                for (let s = 1; s < 512; s++) {
                    const next = await txGet(ARCHIVE_STORE, SHARD_PREFIX + s);
                    if (!Array.isArray(next) || !next.length) break;
                    shards++;
                    count += next.length;
                }
                return { present: true, count, shards, orphan: true };
            }
            return { present: false, count: 0, shards: 0 };
        } catch (e) {
            console.warn('hasLegacyArchive failed:', e.message);
            return { present: false, count: 0, shards: 0 };
        }
    };

    const clearLegacyArchive = async () => {
        const db = await openDb();
        const archiveMeta = await txGet(ARCHIVE_STORE, LEGACY_META_KEY);
        if (!archiveMeta?.shards && !(await txGet(ARCHIVE_STORE, LEGACY_KEY))) return;
        await new Promise((resolve, reject) => {
            const tx = db.transaction(ARCHIVE_STORE, 'readwrite');
            const store = tx.objectStore(ARCHIVE_STORE);
            if (archiveMeta?.shards > 0) {
                for (let s = 0; s < archiveMeta.shards; s++) store.delete(SHARD_PREFIX + s);
            }
            store.delete(LEGACY_KEY);
            store.delete(LEGACY_META_KEY);
            tx.oncomplete = () => resolve();
            tx.onerror = () => reject(tx.error);
        });
    };

    /** Migrate legacy shard blobs → per-record store (streaming). Resumes if interrupted. */
    const migrateFromLegacy = async (opts = {}) => {
        const existing = await getMeta();
        const legacy = await hasLegacyArchive();

        if (existing?.migrated && !legacy.present) {
            return existing.count ?? await countRecords();
        }

        if (!legacy.present) {
            if (await hasAny()) {
                const n = await countRecords();
                await setMeta({ version: 3, count: n, migrated: true, updatedAt: Date.now() });
                return n;
            }
            return existing?.count ?? 0;
        }

        if (existing?.migrated) {
            await setMeta({ ...existing, migrated: false, updatedAt: Date.now() });
        }

        const archiveMeta = legacy.shards > 0
            ? { shards: legacy.shards, count: legacy.count }
            : null;
        let totalWritten = 0;
        const targetTotal = legacy.count || existing?.count || 0;

        const writeShard = async (shard) => {
            if (!Array.isArray(shard) || !shard.length) return;
            for (let i = 0; i < shard.length; i += PUT_BATCH) {
                const batch = shard.slice(i, i + PUT_BATCH);
                await putBatch(batch, { setCount: totalWritten });
                totalWritten += batch.length;
                if (opts.onProgress) opts.onProgress(totalWritten, targetTotal || totalWritten);
                if (opts.yieldFn) await opts.yieldFn();
            }
        };

        if (archiveMeta?.shards > 0) {
            for (let s = 0; s < archiveMeta.shards; s++) {
                const shard = await txGet(ARCHIVE_STORE, SHARD_PREFIX + s);
                await writeShard(shard);
            }
        } else {
            const legacyArr = await txGet(ARCHIVE_STORE, LEGACY_KEY);
            if (Array.isArray(legacyArr)) await writeShard(legacyArr);
        }

        const finalCount = await countRecords();
        await setMeta({ version: 3, count: finalCount, migrated: true, updatedAt: Date.now() });
        await clearLegacyArchive();
        return finalCount;
    };

    const isActive = async () => {
        const meta = await getMeta();
        return !!(meta && meta.count > 0);
    };

    global.DeusProfileStore = {
        DB_NAME,
        PROFILES_STORE,
        META_KEY,
        openDb,
        closeDb,
        getMeta,
        setMeta,
        count,
        getCountFast,
        hasAny,
        countRecords,
        get,
        getMany,
        put,
        putBatch,
        remove,
        clearAll,
        incrementCount,
        iterate,
        collectIds,
        getPageIds,
        migrateFromLegacy,
        clearLegacyArchive,
        hasLegacyArchive,
        isActive,
        normalizeRecord,
        searchByPrefix
    };
})(typeof window !== 'undefined' ? window : globalThis);
