/* Atomic local repository. A remote adapter can implement the same contract. */
(function(root) {
    'use strict';
    // Schema 2 stays compatible: preserve the existing 4.6 history and Blob store.
    const KEY = 'notchat-local-4.6.0';
    function storageError(error) {
        if (error?.code === 'STALE') return error;
        const wrapped = new Error(error?.name === 'QuotaExceededError' ? 'Недостаточно места. Скачайте резервную копию и освободите место в браузере.' : 'Не удалось сохранить данные. Текст остался в поле ввода — попробуйте ещё раз.');
        wrapped.code = 'STORAGE'; wrapped.cause = error; return wrapped;
    }
    function conflict() { const error = new Error('Данные изменились в другой вкладке. Обновите страницу перед продолжением.'); error.code = 'STALE'; return error; }
    const toDataURL = blob => new Promise((resolve,reject) => { const reader = new FileReader(); reader.onload = () => resolve(reader.result); reader.onerror = () => reject(reader.error); reader.readAsDataURL(blob); });
    function fromDataURL(value) { const [head, data] = value.split(','); return new Blob([Uint8Array.from(atob(data), c => c.charCodeAt(0))], { type: head.slice(5,head.indexOf(';')) }); }
    function liveFiles(...states) { const ids=new Set(); for(const state of states)for(const room of state?.rooms||[])for(const message of room.messages)if(message.file)ids.add(message.file.id);return ids; }
    class BrowserRepository {
        constructor() { this.key = KEY; this.db = null; this.fallback = false; this.writer = root.crypto?.randomUUID?.() || String(Math.random()); }
        async open() {
            let envelope;
            try { envelope = localStorage.getItem(KEY); } catch { /* IndexedDB can still be available. */ }
            if (envelope) {
                try{JSON.parse(envelope);}catch{throw new Error('Локальная история повреждена и не была изменена. Для восстановления используйте сохранённую резервную копию.');}
                this.fallback = true; this.setupSync(); return this;
            }
            try {
                if (!root.indexedDB) throw new Error('IndexedDB unavailable');
                this.db = await new Promise((resolve,reject) => {
                    const request = indexedDB.open(KEY,1);
                    request.onupgradeneeded = () => { for (const name of ['state','files','meta']) request.result.createObjectStore(name); };
                    request.onsuccess = () => resolve(request.result); request.onerror = () => reject(request.error);
                    request.onblocked = () => reject(new Error('Хранилище занято. Закройте другую вкладку NotChat и обновите страницу.'));
                });
                this.db.onversionchange = () => this.db.close();
                try { localStorage.setItem(KEY + ':mode','idb'); } catch { /* Optional marker. */ }
            } catch(error) {
                let previousMode; try { previousMode = localStorage.getItem(KEY + ':mode'); } catch {}
                if (previousMode === 'idb') throw new Error('Не удалось открыть сохранённую историю. Закройте другие вкладки NotChat и обновите страницу.');
                this.fallback = true;
            }
            this.setupSync();
            return this;
        }
        setupSync(){
            if(root.BroadcastChannel){this.channel=new BroadcastChannel(KEY);this.channel.onmessage=event=>{if(event.data.writer!==this.writer)this.external?.(event.data.revision);};}
            this.storageListener=event=>{if(event.key===KEY&&this.fallback)this.external?.();};
            root.addEventListener?.('storage',this.storageListener);
        }
        envelope() { return JSON.parse(localStorage.getItem(KEY) || '{"state":null,"files":{},"rollback":null}'); }
        read(store,key) { return new Promise((resolve,reject) => { const tx = this.db.transaction(store,'readonly'), request = tx.objectStore(store).get(key); tx.oncomplete = () => resolve(request.result); tx.onerror = tx.onabort = () => reject(tx.error || request.error); }); }
        async load() { return this.fallback ? this.envelope().state : this.read('state','main'); }
        async getFile(id) { const file = this.fallback ? this.envelope().files[id] : await this.read('files',id); return this.fallback && file ? fromDataURL(file) : file || null; }
        async rollback() { return this.fallback ? this.envelope().rollback : this.read('meta','rollback'); }
        onExternal(callback) { this.external=callback; }
        async commit(next, files, expected, options = {}) {
            try {
                for (const file of files) {
                    if (!(file.blob instanceof Blob) || file.blob.size > (this.fallback ? root.NotChatLocal.LIMITS.fallbackFile : root.NotChatLocal.LIMITS.file)) throw new Error(this.fallback ? 'В упрощённом хранилище — файлы до 1 МБ' : 'Размер файла превышает 8 МБ');
                }
                if (this.fallback) {
                    const converted = await Promise.all(files.map(async f => [f.id, await toDataURL(f.blob)]));
                    const write = () => {
                        const old = this.envelope();
                        if ((old.state?.revision || 0) !== expected) throw conflict();
                        const rollback=options.clearRollback?null:options.keepPrevious?old.state:old.rollback,live=liveFiles(next,rollback);
                        const retained=Object.fromEntries(Object.entries({...old.files,...Object.fromEntries(converted)}).filter(([id])=>live.has(id)));
                        const envelope = { state: next, files: retained, rollback };
                        localStorage.setItem(KEY,JSON.stringify(envelope));
                    };
                    if (root.navigator?.locks) await navigator.locks.request(KEY,write); else write();
                } else await new Promise((resolve,reject) => {
                    const tx = this.db.transaction(['state','files','meta'],'readwrite'); let reason;
                    const states = tx.objectStore('state'), request = states.get('main');
                    request.onsuccess = () => {
                        const old = request.result;
                        if ((old?.revision || 0) !== expected) { reason = conflict(); tx.abort(); return; }
                        const meta=tx.objectStore('meta'),previous=meta.get('rollback');
                        previous.onsuccess=()=>{
                            const rollback=options.clearRollback?null:options.keepPrevious?old:previous.result,live=liveFiles(next,rollback),blobs=tx.objectStore('files');
                            if(options.keepPrevious&&old)meta.put(old,'rollback');
                            if(options.clearRollback)meta.delete('rollback');
                            for(const file of files)blobs.put(file.blob,file.id);
                            const keys=blobs.getAllKeys();keys.onsuccess=()=>{for(const id of keys.result)if(!live.has(id))blobs.delete(id);};
                            states.put(next,'main');
                        };
                    };
                    tx.oncomplete = resolve; tx.onerror = tx.onabort = () => reject(reason || tx.error || new Error('Storage transaction failed'));
                });
                this.channel?.postMessage({ writer:this.writer, revision:next.revision });
            } catch(error) {
                if (error?.message?.includes('файлы до') || error?.message?.includes('превышает')) throw error;
                throw storageError(error);
            }
        }
        close() { this.channel?.close(); this.db?.close(); root.removeEventListener?.('storage',this.storageListener); }
    }
    Object.assign(root.NotChatLocal,{ BrowserRepository });
    if (typeof module !== 'undefined' && module.exports) module.exports = { BrowserRepository, storageError };
})(globalThis);
