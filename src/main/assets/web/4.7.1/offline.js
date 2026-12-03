(function () {
    'use strict';
    const cacheLimit = 128 * 1024 * 1024;
    const queueLimit = 128 * 1024 * 1024;
    function requestResult(request) {
        return new Promise((resolve, reject) => {
            request.onsuccess = () => resolve(request.result);
            request.onerror = () => reject(request.error);
        });
    }

    class NetworkCache {
        static async open() {
            const opening = indexedDB.open('notchat-network-cache', 1);
            opening.onupgradeneeded = () => {
                const db = opening.result;
                db.createObjectStore('meta');
                db.createObjectStore('states');
                for (const name of ['files', 'outbox']) {
                    db.createObjectStore(name, { keyPath:['owner','id'] }).createIndex('owner', 'owner');
                }
            };
            return new NetworkCache(await requestResult(opening));
        }
        constructor(db) {
            this.db = db;
            db.onversionchange = () => db.close();
        }
        async transaction(names, write, work) {
            const tx = this.db.transaction(names, write ? 'readwrite' : 'readonly');
            const complete = new Promise((resolve, reject) => {
                tx.oncomplete = resolve;
                tx.onabort = () => reject(tx.error || new Error('Хранилище недоступно'));
            });
            // Observe abort even when a failed request rejects the work first.
            complete.catch(() => {});
            try {
                const result = await work(...names.map(name => tx.objectStore(name)));
                await complete;
                return result;
            } catch (error) {
                try { tx.abort(); } catch {}
                throw error;
            }
        }
        async active() {
            return this.transaction(['meta','states'], false, async (meta, states) => {
                const session = await requestResult(meta.get('active'));
                if (!session) return null;
                const state = await requestResult(states.get(session.owner));
                return state && { ...session, state };
            });
        }
        async save(state, availability) {
            const owner = state.account.id;
            return this.transaction(['meta','states','files'], true, async (meta, states, files) => {
                const session = await requestResult(meta.get('active'));
                if (!availability && session?.owner !== owner) return;
                if (availability) {
                    meta.put({ owner, availability }, 'active');
                    if (session && session.owner !== owner) {
                        states.delete(session.owner);
                        meta.delete('wallpaper:' + session.owner);
                        meta.delete('restore-view:' + session.owner);
                        for (const key of await requestResult(files.index('owner').getAllKeys(session.owner))) files.delete(key);
                    }
                }
                const previous = await requestResult(states.get(owner));
                if (previous && previous.revision > state.revision && !availability) return;
                const allowed = new Set(state.rooms.flatMap(room => room.messages.filter(message => !message.deleted && message.file).map(message => message.file.id)));
                for (const key of await requestResult(files.index('owner').getAllKeys(owner))) {
                    if (!allowed.has(key[1])) files.delete(key);
                }
                states.put(state, owner);
            });
        }
        clear(owner, { logout = false, discard = false } = {}) {
            return this.transaction(['meta','states','files','outbox'], true, async (meta, states, files, outbox) => {
                const session = await requestResult(meta.get('active'));
                if (logout && session?.owner === owner) meta.delete('active');
                if (logout) meta.delete('wallpaper:' + owner);
                if (logout) meta.delete('restore-view:' + owner);
                states.delete(owner);
                for (const key of await requestResult(files.index('owner').getAllKeys(owner))) files.delete(key);
                if (discard) for (const key of await requestResult(outbox.index('owner').getAllKeys(owner))) outbox.delete(key);
            });
        }
        getWallpaper(owner) {
            return this.transaction(['meta'], false, meta => requestResult(meta.get('wallpaper:' + owner)));
        }
        restoreView(owner, value) {
            return this.transaction(['meta'], value !== undefined, async meta => {
                if (value === undefined) return requestResult(meta.get('restore-view:' + owner));
                if ((await requestResult(meta.get('active')))?.owner === owner) meta.put(value, 'restore-view:' + owner);
            });
        }
        saveWallpaper(owner, record) {
            return this.transaction(['meta'], true, async meta => {
                if ((await requestResult(meta.get('active')))?.owner === owner) meta.put(record, 'wallpaper:' + owner);
            });
        }
        getFile(owner, id) {
            return this.transaction(['files'], false, async files => (await requestResult(files.get([owner,id])))?.blob);
        }
        saveFile(owner, id, blob) {
            if (blob.size > cacheLimit) return;
            return this.transaction(['meta','states','files'], true, async (meta, states, files) => {
                if ((await requestResult(meta.get('active')))?.owner !== owner) return;
                const state = await requestResult(states.get(owner));
                if (!state?.rooms.some(room => room.messages.some(message => !message.deleted && message.file?.id === id))) return;
                const entries = (await requestResult(files.index('owner').getAll(owner))).filter(item => item.id !== id);
                let used = entries.reduce((sum,item) => sum + item.blob.size, blob.size);
                for (const entry of entries.sort((a,b) => a.saved - b.saved)) {
                    if (used <= cacheLimit) break;
                    files.delete([owner,entry.id]);
                    used -= entry.blob.size;
                }
                files.put({ owner, id, blob, saved:Date.now() });
            });
        }
        queue(owner) {
            return this.transaction(['outbox'], false, async outbox => {
                const entries = await requestResult(outbox.index('owner').getAll(owner));
                return entries.sort((a,b) => a.created - b.created || a.id.localeCompare(b.id));
            });
        }
        add(entry) {
            return this.transaction(['outbox'], true, async outbox => {
                const items = await requestResult(outbox.index('owner').getAll(entry.owner));
                if (items.length >= 250 || items.reduce((sum,item) => sum + item.bytes, entry.bytes) > queueLimit) {
                    throw new Error('Очередь исходящих заполнена. Отправьте или уберите предыдущие сообщения.');
                }
                outbox.add(entry);
            });
        }
        setError(owner, id, error) {
            return this.transaction(['outbox'], true, async outbox => {
                const item = await requestResult(outbox.get([owner,id]));
                if (item) outbox.put({ ...item, error });
            });
        }
        retry(owner, id, payload) {
            return this.transaction(['outbox'], true, async outbox => {
                const entries = await requestResult(outbox.index('owner').getAll(owner));
                const item = entries.find(entry => entry.id === id);
                if (!item) return;
                const bytes = new Blob([JSON.stringify(payload)]).size;
                if (entries.reduce((size, entry) => size + entry.bytes, bytes - item.bytes) > queueLimit) {
                    throw new Error('Очередь исходящих заполнена. Отправьте или уберите предыдущие сообщения.');
                }
                outbox.put({ ...item, payload, bytes, error:null });
            });
        }
        remove(owner, id) {
            return this.transaction(['outbox'], true, outbox => outbox.delete([owner,id]));
        }
        stats(owner) {
            return this.transaction(['states','files','outbox'], false, async (states, files, outbox) => {
                const state = await requestResult(states.get(owner));
                const media = await requestResult(files.index('owner').getAll(owner));
                const queued = await requestResult(outbox.index('owner').getAll(owner));
                return {
                    history:state ? new Blob([JSON.stringify(state)]).size : 0,
                    attachments:media.reduce((sum,file) => sum + file.blob.size,0),
                    outbox:queued.reduce((sum,item) => sum + item.bytes,0)
                };
            });
        }
        close() { this.db.close(); }
    }

    globalThis.NotChatNetworkCache = NetworkCache;
})();
