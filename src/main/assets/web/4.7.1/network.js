(function () {
    'use strict';
    if (location.protocol === 'file:') return;
    const unavailable = error => error.code === 'NETWORK' || error.status >= 500;
    const byteLength = base64 => Math.floor(base64.length * 3 / 4) - (base64.endsWith('==') ? 2 : base64.endsWith('=') ? 1 : 0);
    function attachmentPayload(file, name) {
        return new Promise((resolve, reject) => {
            const reader = new FileReader();
            reader.onload = () => resolve({ name:name.slice(0, 255), type:file.type.split(';')[0], base64:reader.result.split(',')[1] });
            reader.onerror = () => reject(new Error('Не удалось прочитать файл'));
            reader.readAsDataURL(file);
        });
    }
    const offlineAccountKey = 'notchat:offline-account';
    function offlineAccount() {
        try { return localStorage.getItem(offlineAccountKey); } catch { return null; }
    }
    function allowOffline(owner) {
        try { localStorage.setItem(offlineAccountKey, owner); } catch {}
    }
    function disallowOffline(owner) {
        try { if (offlineAccount() === owner) localStorage.removeItem(offlineAccountKey); } catch {}
    }

    let captchaClearedUntil = 0;
    let activeCaptchaPromise = null;

    function solveCaptcha(promptText) {
        if (activeCaptchaPromise) return activeCaptchaPromise;
        const dialog = document.getElementById('captcha-dialog');
        if (!dialog) return Promise.reject(new Error('Окно проверки безопасности недоступно'));
        const form = document.getElementById('captcha-form');
        const img = document.getElementById('captcha-image');
        const input = document.getElementById('captcha-input');
        const err = document.getElementById('captcha-error');
        const refresh = document.getElementById('captcha-refresh');
        const cancel = document.getElementById('captcha-cancel');
        const submit = document.getElementById('captcha-submit');
        const promptEl = document.getElementById('captcha-prompt');
        if (promptEl) promptEl.textContent = promptText || 'Введите код с картинки';

        let captchaId = '';
        async function loadChallenge() {
            refresh.disabled = true;
            try {
                const data = await request('captcha/new');
                captchaId = data.id;
                img.src = data.image;
                input.value = '';
                input.focus();
            } catch (problem) {
                err.textContent = problem.message || 'Не удалось загрузить картинку';
                err.hidden = false;
            } finally {
                refresh.disabled = false;
            }
        }

        activeCaptchaPromise = new Promise((resolve, reject) => {
            const cleanup = () => {
                form.onsubmit = null;
                refresh.onclick = null;
                cancel.onclick = null;
                dialog.oncancel = null;
                activeCaptchaPromise = null;
                if (dialog.open) dialog.close();
            };
            const abort = () => {
                cleanup();
                reject(Object.assign(new Error('Проверка отменена'), { code: 'CANCELLED' }));
            };
            cancel.onclick = abort;
            dialog.oncancel = event => { event.preventDefault(); abort(); };
            refresh.onclick = () => { err.hidden = true; loadChallenge(); };
            form.onsubmit = async event => {
                event.preventDefault();
                if (submit.disabled || !captchaId) return;
                submit.disabled = true;
                err.hidden = true;
                try {
                    const verified = await request('captcha/verify', { captchaId, captchaCode: input.value });
                    captchaClearedUntil = Date.now() + 540000;
                    cleanup();
                    resolve(verified.token);
                } catch (problem) {
                    err.textContent = problem.message || 'Неверный код с картинки';
                    err.hidden = false;
                    await loadChallenge();
                } finally {
                    submit.disabled = false;
                }
            };
            err.hidden = true;
            if (!dialog.open) dialog.showModal();
            loadChallenge();
        });
        return activeCaptchaPromise;
    }

    const toB64Url = u8 => {
        let bin = '';
        for (let i = 0; i < u8.length; i++) bin += String.fromCharCode(u8[i]);
        return btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
    };
    function hwDpopJwk() {
        try {
            const raw = globalThis.NotChatAndroid?.appDpopJwk?.();
            return raw ? JSON.parse(raw) : null;
        } catch { return null; }
    }
    async function sha256B64Url(text) {
        const bytes = new TextEncoder().encode(text || '');
        const hash = await crypto.subtle.digest('SHA-256', bytes);
        return toB64Url(new Uint8Array(hash));
    }
    async function dpopHeader(method, path, bodyStr) {
        const bridge = globalThis.NotChatAndroid;
        if (bridge?.appDpopSignHash) {
            try {
                const bh = await sha256B64Url(bodyStr);
                const sig = bridge.appDpopSignHash(method, '/api/' + path, bh);
                return sig || null;
            } catch { return null; }
        }
        if (globalThis.NCWeb?.signApiDpop) {
            try {
                return await globalThis.NCWeb.signApiDpop(method, '/api/' + path, bodyStr);
            } catch { return null; }
        }
        return null;
    }
    function dpopHeaderSync(method, path, bodyStr) {
        const bridge = globalThis.NotChatAndroid;
        if (!bridge?.appDpopSign) return null;
        try {
            return bridge.appDpopSign(method, '/api/' + path, bodyStr || '') || null;
        } catch { return null; }
    }

    async function request(path, data, _retried = false, opts = {}) {
        const isPost = data !== undefined;
        const bodyStr = isPost ? JSON.stringify(data) : '';
        const headers = {};
        const webSec = globalThis.NCWeb;
        if (webSec) {
            headers['X-NotChat-Web'] = '1';
            if (isPost) headers['X-CSRF-Token'] = webSec.csrfToken();
        }
        if (isPost) headers['Content-Type'] = 'application/json';
        const dpop = await dpopHeader(isPost ? 'POST' : 'GET', path, bodyStr);
        if (dpop) headers['X-DPoP'] = dpop;
        const timeoutMs = Number(opts?.timeoutMs) > 0 ? Number(opts.timeoutMs) : 20000;
        const timeoutSignal = AbortSignal.timeout(timeoutMs);
        const signal = opts?.signal
            ? (typeof AbortSignal.any === 'function' ? AbortSignal.any([opts.signal, timeoutSignal]) : timeoutSignal)
            : timeoutSignal;
        let response;
        try {
            response = await fetch('/api/' + path, {
                credentials: 'same-origin',
                ...(isPost ? { method: 'POST', headers, body: bodyStr } : (Object.keys(headers).length ? { headers } : {})),
                signal
            });
        } catch {
            throw Object.assign(new Error('Нет связи с NotChat. Попробуйте ещё раз.'), { code: 'NETWORK' });
        }
        if (!response.ok) {
            const problem = await response.json().catch(() => ({}));
            if (webSec && (response.status === 401 || (response.status === 403 && problem.dpopMismatch))) {
                await webSec.wipeDpopStore?.().catch(() => {});
                location.replace('/login?next=' + encodeURIComponent(location.pathname + location.search));
                throw Object.assign(new Error(problem.error || 'Требуется вход'), { status: 401 });
            }
            if (problem.captchaRequired && !_retried && !path.startsWith('captcha/')) {
                const token = await solveCaptcha(problem.error);
                const nextData = data === undefined ? undefined : { ...data, captchaToken: token };
                return request(path, nextData, true);
            }
            throw Object.assign(new Error(problem.error || 'Сервер не смог выполнить действие'), {
                status: problem.dpopMismatch ? 401 : response.status,
                captchaRequired: Boolean(problem.captchaRequired)
            });
        }
        if (response.status === 204) return null;
        return path.startsWith('files/') ? response.blob() : response.json();
    }

    function requestProgress(path, data, onProgress) {
        const bodyStr = JSON.stringify(data);
        return (async () => {
            const dpop = await dpopHeader('POST', path, bodyStr);
            return await new Promise((resolve, reject) => {
                const xhr = new XMLHttpRequest();
                xhr.open('POST', '/api/' + path, true);
                xhr.withCredentials = true;
                xhr.timeout = 60000;
                xhr.setRequestHeader('Content-Type', 'application/json');
                if (globalThis.NCWeb) {
                    xhr.setRequestHeader('X-NotChat-Web', '1');
                    xhr.setRequestHeader('X-CSRF-Token', globalThis.NCWeb.csrfToken());
                }
                if (dpop) xhr.setRequestHeader('X-DPoP', dpop);
                if (xhr.upload && typeof onProgress === 'function') {
                    xhr.upload.onprogress = e => {
                        if (e.lengthComputable && e.total > 0) {
                            onProgress(Math.min(99, Math.round((e.loaded / e.total) * 100)));
                        }
                    };
                }
                xhr.onload = () => {
                    let parsed = null;
                    try { parsed = xhr.responseText ? JSON.parse(xhr.responseText) : null; } catch {}
                    if (xhr.status >= 200 && xhr.status < 300) {
                        onProgress?.(100);
                        return resolve(parsed);
                    }
                    if (parsed?.captchaRequired) {
                        request(path, data).then(resolve, reject);
                        return;
                    }
                    reject(Object.assign(new Error(parsed?.error || 'Сервер не смог выполнить действие'), {
                        status: parsed?.dpopMismatch ? 401 : xhr.status,
                        captchaRequired: Boolean(parsed?.captchaRequired)
                    }));
                };
                xhr.onerror = () => reject(Object.assign(new Error('Нет связи с NotChat. Попробуйте ещё раз.'), { code: 'NETWORK' }));
                xhr.ontimeout = () => reject(Object.assign(new Error('Нет связи с NotChat. Попробуйте ещё раз.'), { code: 'NETWORK' }));
                xhr.send(bodyStr);
            });
        })();
    }

    class NetworkStore extends NotChatLocal.ChatStore {
        constructor(state, cache, availability, offline) {
            super(null);
            this.mode = 'network';
            this.state = state;
            this.cache = cache;
            this.availability = availability;
            this.offline = offline;
            this.owner = state.account.id;
            this.outbox = [];
            this.secrets = new NotChatSecrets(state.account.id, roomId => this.savedEncryptionDirectory(roomId)?.verified || []);
            this.protectedRoomsKey = 'notchat-device-encryption:' + this.owner;
            try { this.protectedRooms = new Set(JSON.parse(localStorage.getItem(this.protectedRoomsKey) || '[]')); }
            catch { this.protectedRooms = new Set(); }
            this.stateSerial = 0;
            this.backups = new NotChatLocal.NetworkBackups(this, request);
            this.recovery = new NotChatLocal.NetworkRecovery(this, request);
            this.dirtyArchiveDrafts = new Map();
            this.archiveDraftStorageKey = 'notchat:archive-drafts:' + this.owner;
            this.archiveDraftSending = new Set();
            try {
                const pending = JSON.parse(localStorage.getItem(this.archiveDraftStorageKey) || '{}');
                for (const [id, value] of Object.entries(pending)) if (typeof value?.text === 'string' && value.text.length <= 4000 &&
                    typeof value.expected?.iv === 'string' && typeof value.expected?.data === 'string') this.dirtyArchiveDrafts.set(id, value);
            } catch {}
            this.capabilities = { maxFile: NotChatLocal.LIMITS.file, backup:true };
            this.selectionKey = 'notchat:room:' + state.account.id;
            try {
                const previous = localStorage.getItem(this.selectionKey) || sessionStorage.getItem(this.selectionKey);
                if (this.room(previous)) this.state.activeRoom = previous;
            } catch {}
            if (cache && globalThis.BroadcastChannel) {
                this.channel = new BroadcastChannel('notchat-outbox:' + this.owner);
                this.channel.onmessage = event => {
                    if (event.data === 'logout') this.invalidate();
                    else this.refreshQueue().catch(() => {});
                };
            }
            this.pollAbort = null;
            this.timer = setTimeout(() => this.poll(), offline ? 3000 : 1500);
            this.presenceClient = 'presence_' + crypto.randomUUID();
            this.presenceSequence = 0;
            this.presenceSent = undefined;
            this.presenceSentAt = 0;
            this.presenceListeners = [];
            const listen = (target, event, listener) => {
                target.addEventListener(event, listener);
                this.presenceListeners.push(() => target.removeEventListener(event, listener));
            };
            listen(document, 'visibilitychange', () => {
                this.syncPresence();
                if (!document.hidden && this.offline) this.reconnectNow();
            });
            listen(window, 'offline', () => this.markOffline());
            listen(window, 'online', () => this.reconnectNow());
            listen(window, 'notchat-background', () => { this.presenceBackground = true; this.syncPresence(); });
            listen(window, 'notchat-open-notification', () => { this.presenceBackground = false; this.syncPresence(); });
            listen(window, 'notchat-foreground', () => {
                this.presenceBackground = false;
                this.syncPresence();
                if (this.offline) this.reconnectNow();
            });
            listen(window, 'pagehide', () => { this.presencePageHidden = true; this.close(); });
            // A page restored by the browser needs fresh IndexedDB and channel connections.
            window.addEventListener('pageshow', event => {
                if (event.persisted && this.closed) location.reload();
                else { this.presencePageHidden = false; this.syncPresence(); }
            });
            this.presenceObserver = new MutationObserver(() => this.syncPresence());
            this.presenceObserver.observe(document.body, { subtree:true, attributes:true, attributeFilter:['open','aria-busy'] });
        }

        isForeground() {
            return !this.closed && !this.invalid && !this.presenceBackground && !this.presencePageHidden && !document.hidden &&
                document.getElementById('app')?.getAttribute('aria-busy') === 'false' &&
                !document.getElementById('pin-dialog')?.open && !document.getElementById('service-status-dialog')?.open;
        }
        syncPresence() {
            const active = this.isForeground() && !this.offline;
            if (!active && this.presenceSent !== true) return;
            if (!active && globalThis.NCWeb) { this.presenceSent = false; return; }
            const now = performance.now();
            if (active === this.presenceSent && now - this.presenceSentAt < 15000) return;
            this.presenceSent = active; this.presenceSentAt = now;
            const sequence = ++this.presenceSequence;
            const body = { clientId:this.presenceClient, sequence, active };
            const rawBody = JSON.stringify(body);
            const bgDpop = active ? null : dpopHeaderSync('POST', 'presence', rawBody);
            const sent = active ? request('presence', body) : fetch('/api/presence', {
                method:'POST', credentials:'same-origin', keepalive:true,
                headers:{ 'Content-Type':'application/json', ...(bgDpop ? { 'X-DPoP': bgDpop } : {}) }, body:rawBody
            }).then(response => { if (!response.ok) throw new Error('Presence update failed'); });
            sent.catch(() => { if (sequence === this.presenceSequence && active) this.presenceSent = undefined; });
        }
        presenceNow() {
            return this.presenceReceivedAt === undefined ? Date.now() :
                this.rawState.updatedAt + performance.now() - this.presenceReceivedAt;
        }
        presencePerson(person) {
            if (!person || typeof person.online !== 'boolean') return person;
            const online = person.online && !this.offline && Number.isSafeInteger(person.presenceUntil) && person.presenceUntil > this.presenceNow();
            return online === person.online ? person : { ...person, online:false, presenceUntil:null };
        }
        schedulePresenceExpiry() {
            clearTimeout(this.presenceExpiryTimer);
            if (this.closed || this.offline || !this.rawState) return;
            const now = this.presenceNow();
            const people = [...(this.rawState.contacts || []), ...(this.rawState.blocks || []), ...this.rawState.rooms.map(room => room.peer)];
            const expiries = people.filter(person => person?.online && person.presenceUntil > now).map(person => person.presenceUntil - now);
            if (expiries.length) this.presenceExpiryTimer = setTimeout(() => {
                this.refreshView().catch(() => {}); this.schedulePresenceExpiry();
            }, Math.max(1, Math.min(...expiries) + 10));
        }

        async apply(state, force = false) {
            if (this.closed || !state || (!force && this.rawState && state.revision <= this.rawState.revision)) return;
            if (state.account.id !== this.owner) return this.invalidate();
            this.rememberProtectedRooms(state.rooms.filter(room => room.deviceEncryption).map(room => room.id));
            const changed = this.rawState !== state;
            this.rawState = state;
            if (!this.offline) this.presenceReceivedAt = performance.now();
            this.schedulePresenceExpiry();
            if (changed && !this.offline) await this.cache?.save(state).catch(() => {});
            await this.refreshView();
        }

        async refreshView() {
            if (!this.rawState || this.closed) return;
            const serial = ++this.stateSerial;
            const raw = this.rawState;
            const rooms = raw.rooms.map(room => {
                if (!room.deviceEncryption && this.protectedRooms.has(room.id)) room = { ...room, deviceEncryption:true };
                const pending = this.outbox.filter(entry => entry.payload.roomId === room.id);
                room = room.peer ? { ...room, peer:this.presencePerson(room.peer) } : room;
                if (!pending.length) return room;
                const ids = new Set(room.messages.map(message => message.id));
                return { ...room, messages:[...room.messages, ...pending.filter(entry => !ids.has(entry.id)).map(entry => this.pendingMessage(room, entry))] };
            });
            const opened = await this.secrets.openState({ ...raw, rooms,
                contacts:raw.contacts?.map(person => this.presencePerson(person)),
                blocks:raw.blocks?.map(person => this.presencePerson(person)) });
            if (serial !== this.stateSerial) return;
            const roomIds = new Set(opened.rooms.map(room => room.id));
            opened.drafts = Object.fromEntries(Object.entries(this.state.drafts).filter(([id]) => roomIds.has(id)));
            for (const room of opened.rooms) if (room.restored) {
                let pending = this.dirtyArchiveDrafts.get(room.id);
                const encrypted = raw.rooms.find(value => value.id === room.id).archiveDraft;
                if (pending && !this.archiveDraftSending.has(room.id) && room.archiveDraft === pending.text) {
                    this.dirtyArchiveDrafts.delete(room.id); pending = null;
                }
                if (pending && !this.archiveDraftSending.has(room.id) && !this.sameArchiveDraft(pending.expected, encrypted)) pending.conflict = true;
                if (pending) opened.drafts[room.id] = pending.text;
                else if (typeof room.archiveDraft === 'string') opened.drafts[room.id] = room.archiveDraft;
            }
            for (const id of this.dirtyArchiveDrafts.keys()) if (!roomIds.has(id)) this.dirtyArchiveDrafts.delete(id);
            this.persistArchiveDrafts();
            if (opened.rooms.some(room => room.id === this.state.activeRoom)) opened.activeRoom = this.state.activeRoom;
            this.state = opened;
            this.notify();
        }
        pendingMessage(room, entry) {
            const { text, file, sealed, replyTo, forward } = entry?.payload || {};
            const reply = replyTo && room.messages.find(message => message.id === replyTo && !message.deleted);
            return {
                id:entry.id, author:this.owner, timestamp:entry.created, likes:[],
                text: sealed ? 'Секретное сообщение' : forward ? 'Пересланное сообщение' : text,
                file: file ? { id:entry.id, name:file.name || '', type:file.type || '', size:byteLength(file.base64 || '') } : null,
                sealed, pending:entry.error ? 'failed' : this.sending === entry.id ? 'sending' : 'queued',
                deliveryError:entry.error,
                replyTo: reply ? { id:reply.id, author:reply.author, text:reply.text || reply.file?.name || 'Вложение' } : null
            };
        }
        async refreshQueue(broadcast = false) {
            if (!this.cache || this.closed) return;
            this.outbox = await this.cache.queue(this.owner);
            await this.refreshView();
            if (broadcast) this.channel?.postMessage('changed');
        }
        async invalidate() {
            if (this.invalid || this.closed) return;
            await this.teardownSession({ discard:false, broadcast:false });
        }
        async teardownSession({ discard = false, broadcast = true } = {}) {
            this.invalid = true;
            this.closed = true;
            this.presenceSent = false;
            clearTimeout(this.timer);
            try { this.pollAbort?.abort(); } catch {}
            this.pollAbort = null;
            clearTimeout(this.presenceExpiryTimer);
            this.presenceObserver?.disconnect();
            this.presenceListeners?.forEach(remove => remove());
            document.querySelectorAll('dialog[open]').forEach(dialog => dialog.close());
            const app = document.getElementById('app');
            if (app) app.hidden = true;
            disallowOffline(this.owner);
            if (this.cache) {
                await Promise.race([
                    this.cache.clear(this.owner, { logout:true, discard }).catch(() => {}),
                    new Promise(resolve => setTimeout(resolve, 1200))
                ]);
                try { this.cache.close(); } catch {}
                this.cache = null;
            }
            if (discard) {
                try {
                    const prefixes = [
                        `notchat-secret:${this.owner}:`,
                        `notchat-verified-devices:`,
                        `notchat-4.7.1:${this.owner}:`,
                        `notchat-network:quick-drafts:${this.owner}:`
                    ];
                    const delKeys = [];
                    for (let i = 0; i < localStorage.length; i++) {
                        const k = localStorage.key(i);
                        if (k && prefixes.some(px => k.startsWith(px))) delKeys.push(k);
                    }
                    delKeys.forEach(k => localStorage.removeItem(k));
                } catch {}
                try {
                    if (typeof indexedDB?.deleteDatabase === 'function') {
                        await Promise.race([
                            Promise.all([
                                new Promise(r => { const q = indexedDB.deleteDatabase('notchat-encryption-devices'); q.onsuccess = q.onerror = q.onblocked = r; }),
                                new Promise(r => { const q = indexedDB.deleteDatabase('notchat-archive-keys'); q.onsuccess = q.onerror = q.onblocked = r; })
                            ]),
                            new Promise(r => setTimeout(r, 400))
                        ]);
                    }
                } catch {}
            }
            if (broadcast) try { this.channel?.postMessage('logout'); } catch {}
            try { this.channel?.close(); } catch {}
            if (typeof caches !== 'undefined') {
                caches.delete('notchat-offline-v1').catch(() => {});
                try { navigator.serviceWorker?.controller?.postMessage?.({ type: 'CLEAR_OFFLINE_SHELL' }); } catch {}
            }
            if (globalThis.NCWeb) {
                await globalThis.NCWeb.wipeDpopStore?.().catch(() => {});
                location.replace('/login');
                return;
            }
            globalThis.NotChatAndroid?.persistSession?.();
            location.reload();
        }

        markOffline() {
            if (this.closed || this.invalid) return;
            try { this.pollAbort?.abort(); } catch {}
            this.pollAbort = null;
            if (!this.offline) {
                this.offline = true;
                this.refreshView().catch(() => {});
                this.notify({ type: 'connection', offline: true });
            }
        }
        reconnectNow() {
            if (this.closed || this.invalid) return;
            clearTimeout(this.timer);
            try { this.pollAbort?.abort(); } catch {}
            this.pollAbort = null;
            this.poll();
        }
        async poll() {
            if (this.closed || this.invalid) return;
            if (typeof navigator !== 'undefined' && navigator.onLine === false) {
                this.markOffline();
                this.syncPresence();
                if (!this.closed) this.timer = setTimeout(() => this.poll(), 2500);
                return;
            }
            const ctrl = new AbortController();
            this.pollAbort = ctrl;
            try {
                const state = await request('state?revision=' + this.state.revision + (this.isForeground() ? '&active=1' : ''), undefined, false, { timeoutMs: 8000, signal: ctrl.signal });
                if (this.pollAbort !== ctrl || this.closed || this.invalid) return;
                if (this.offline) {
                    this.offline = false;
                    if (!this.availability || !Object.keys(this.availability).length) {
                        request('availability', undefined, false, { timeoutMs: 5000 }).then(a => { if (a) this.availability = a; }).catch(() => {});
                    }
                    this.notify({ type: 'connection', offline: false, reconnected: true });
                    this.registerEncryptionDevice().catch(() => {});
                }
                await this.apply(state);
                await this.readVisible();
                await this.flushArchiveDrafts();
                this.drain();
            } catch (error) {
                if (error.status === 401) return this.invalidate();
                if (this.pollAbort === ctrl && !this.offline && unavailable(error)) {
                    this.offline = true;
                    await this.refreshView();
                    this.notify({ type: 'connection', offline: true });
                }
            } finally {
                if (this.pollAbort === ctrl) this.pollAbort = null;
                this.syncPresence();
                if (!this.closed && !this.invalid) await this.recovery.syncIfDirty();
                if (!this.closed && !this.pollAbort) this.timer = setTimeout(() => this.poll(), this.offline ? 3000 : 1500);
            }
        }

        async command(action, data = {}) {
            const response = await request('command', { action, ...data });
            await this.apply(response.state);
            return response.result;
        }
        request(path, data) { return request(path, data); }

        registerEncryptionDevice() {
            this.encryptionDevice ??= (async () => {
                const device = await this.secrets.registerDeviceKey();
                const registered = await request('encryption/device', { publicKey:device.publicKey });
                if (registered.id !== device.id || registered.publicKey !== device.publicKey) throw new Error('Сервер вернул другой ключ устройства');
                return device;
            })().catch(error => { this.encryptionDevice = null; throw error; });
            return this.encryptionDevice;
        }

        encryptionDirectoryKey(roomId) { return 'notchat-verified-devices:' + this.owner + ':' + roomId; }

        rememberProtectedRooms(ids) {
            const count = this.protectedRooms.size;
            for (const id of ids) this.protectedRooms.add(id);
            if (count !== this.protectedRooms.size) {
                try { localStorage.setItem(this.protectedRoomsKey, JSON.stringify([...this.protectedRooms])); } catch {}
            }
        }

        savedEncryptionDirectory(roomId) {
            try { return JSON.parse(localStorage.getItem(this.encryptionDirectoryKey(roomId))); }
            catch { return null; }
        }

        async encryptionDirectory(roomId) {
            const room = this.room(roomId);
            if (room?.kind !== 'personal' || room.blocked) throw new Error('Обмен ключами в этом чате недоступен');
            const device = await this.registerEncryptionDevice();
            const directory = await request('encryption/keys?room=' + encodeURIComponent(roomId));
            if (directory.peer !== room.peer?.id || directory.sender.id !== device.id || directory.sender.publicKey !== device.publicKey) {
                throw new Error('Не удалось подтвердить ключи этого чата');
            }
            await this.secrets.checkDeviceKeys(directory.keys);
            if (!directory.keys.some(key => key.account === this.owner && key.id === device.id) ||
                directory.keys.some(key => key.account !== this.owner && key.account !== directory.peer)) {
                throw new Error('Список устройств чата недействителен');
            }
            return directory;
        }

        sameEncryptionDirectory(before, after) {
            return before?.sender?.id === after.sender.id && before.peer === after.peer &&
                JSON.stringify(before.keys) === JSON.stringify(after.keys);
        }

        async approveEncryptionDirectory(roomId, reviewed) {
            const current = await this.encryptionDirectory(roomId);
            if (!this.sameEncryptionDirectory(reviewed, current)) throw new Error('Список устройств изменился. Откройте проверку ключей снова');
            if (!current.keys.some(key => key.account === current.peer)) throw new Error('Собеседнику нужно открыть обновлённый NotChat');
            const verified = new Map((this.savedEncryptionDirectory(roomId)?.verified || []).map(key => [key.id, key]));
            for (const { id, account } of current.keys) verified.set(id, { id, account });
            localStorage.setItem(this.encryptionDirectoryKey(roomId), JSON.stringify({ ...current, verified:[...verified.values()] }));
            this.recovery.markChanged();
            this.rememberProtectedRooms([roomId]);
            await this.refreshView();
            if (!this.rawState.rooms.find(room => room.id === roomId)?.deviceEncryption) await this.command('enableDeviceEncryption', { roomId });
        }

        async tryAutoEncryptionDirectory(roomId) {
            const room = this.room(roomId);
            if (room?.kind !== 'personal' || room.blocked || room.restored) return null;
            const saved = this.savedEncryptionDirectory(roomId);
            if (saved) {
                if (this.offline) return saved;
                let current;
                try { current = await this.encryptionDirectory(roomId); }
                catch (error) { if (unavailable(error)) return saved; throw error; }
                if (!this.sameEncryptionDirectory(saved, current)) throw new Error('Устройства изменились. Сверьте отпечатки в профиле чата');
                return current;
            }
            if (this.offline) return null;
            const current = await this.encryptionDirectory(roomId);
            if (!current.keys.some(key => key.account === current.peer)) return null;
            const verified = current.keys.map(({ id, account }) => ({ id, account }));
            localStorage.setItem(this.encryptionDirectoryKey(roomId), JSON.stringify({ ...current, verified, tofu: true }));
            this.recovery.markChanged();
            this.rememberProtectedRooms([roomId]);
            return current;
        }

        async trustedEncryptionDirectory(roomId) {
            const saved = this.savedEncryptionDirectory(roomId);
            if (!saved) {
                if (!this.offline) {
                    const auto = await this.tryAutoEncryptionDirectory(roomId).catch(() => null);
                    if (auto) return auto;
                }
                throw new Error('Откройте «Ключи устройств» в профиле чата и сверьте отпечатки');
            }
            if (this.offline) return saved;
            let current;
            try { current = await this.encryptionDirectory(roomId); }
            catch (error) { if (unavailable(error)) return saved; throw error; }
            if (!this.sameEncryptionDirectory(saved, current)) throw new Error('Устройства изменились. Сверьте отпечатки в профиле чата');
            return current;
        }

        readVisible() {
            const roomId = this.visibleRoomId;
            const room = this.room(roomId);
            if (this.isForeground() && room?.unread && this.canReadVisible?.()) {
                const last = room.messages.findLast(message => message.author !== this.owner && !message.deleted && !message.pending && !message.system);
                if (last && !last.secretLocked) return this.command('read', { roomId, messageId:last.id });
            }
        }

        setVisibleRoom(id) { this.visibleRoomId = id; }
        select(id) {
            this.state.activeRoom = id;
            try { localStorage.setItem(this.selectionKey, id); } catch {}
        }
        draft(id, text) {
            if (this.room(id)?.restored) {
                this.stageArchiveDraft(id, text);
                if (!this.offline) return this.flushArchiveDrafts().catch(error => { if (!unavailable(error)) throw error; });
                return;
            }
            const changed = (this.state.drafts[id] || '') !== text;
            this.state.drafts[id] = text;
            if (changed) this.notify({ type: 'draft' });
        }
        sameArchiveDraft(a, b) { return !!a && !!b && a.iv === b.iv && a.data === b.data; }
        persistArchiveDrafts() {
            try { localStorage.setItem(this.archiveDraftStorageKey, JSON.stringify(Object.fromEntries(this.dirtyArchiveDrafts))); } catch {}
        }
        stageArchiveDraft(id, text) {
            const room = this.room(id);
            if (!room?.restored || room.archiveLocked || (this.state.drafts[id] || '') === text) return;
            const pending = this.dirtyArchiveDrafts.get(id);
            this.dirtyArchiveDrafts.set(id, { ...pending, text, expected:pending?.expected || structuredClone(this.rawState.rooms.find(value => value.id === id).archiveDraft) });
            this.state.drafts[id] = text;
            this.persistArchiveDrafts();
            this.notify({ type:'draft' });
        }
        async resolveArchiveDraft(id, useLocal) {
            if (!this.dirtyArchiveDrafts.get(id)?.conflict) return;
            if (useLocal) {
                await this.apply(await request('state'), true);
                const pending = this.dirtyArchiveDrafts.get(id);
                if (!pending) return;
                pending.expected = structuredClone(this.rawState.rooms.find(room => room.id === id).archiveDraft);
                pending.conflict = false;
            } else this.dirtyArchiveDrafts.delete(id);
            this.persistArchiveDrafts();
            await this.refreshView();
            if (useLocal) await this.flushArchiveDrafts();
        }
        async flushArchiveDrafts() {
            if (this.offline || this.closed) return;
            if (this.archiveDraftFlush) return this.archiveDraftFlush;
            this.archiveDraftFlush = (async () => {
                while (!this.closed) {
                    const next = [...this.dirtyArchiveDrafts].find(([id, value]) => !value.conflict && !this.room(id)?.archiveLocked);
                    if (!next) break;
                    const [roomId, pending] = next, room = this.room(roomId);
                    if (!room?.restored) { this.dirtyArchiveDrafts.delete(roomId); this.persistArchiveDrafts(); continue; }
                    const draft = await this.secrets.sealArchiveDraft(room.archiveKey.id, roomId, pending.text);
                    this.archiveDraftSending.add(roomId);
                    try {
                        await this.command('archiveDraft', { roomId, draft, expected:pending.expected });
                        const current = this.dirtyArchiveDrafts.get(roomId);
                        if (current === pending) this.dirtyArchiveDrafts.delete(roomId);
                        else if (current && this.sameArchiveDraft(current.expected, pending.expected)) { current.expected = draft; current.conflict = false; }
                    } catch (error) {
                        if (error.status !== 409) throw error;
                        const current = this.dirtyArchiveDrafts.get(roomId);
                        if (current) current.conflict = true;
                        await this.apply(await request('state'), true);
                    } finally { this.archiveDraftSending.delete(roomId); this.persistArchiveDrafts(); }
                }
                await this.refreshView();
            })().finally(() => { this.archiveDraftFlush = null; });
            return this.archiveDraftFlush;
        }
        createBackup(password, report) { return this.backups.create(password, report); }
        inspectBackup(file, password) { return this.backups.inspect(file, password); }
        restoreBackup(pack, password, options) { return this.backups.restore(pack, password, options); }
        canUndoRestore() { return this.backups.canUndo(); }
        undoRestore() { return this.backups.undo(); }
        async send(roomId, text, { replyTo, file, forwarded, copyForward } = {}) {
            const room = this.room(roomId);
            const secret = room?.kind === 'personal' && this.secrets.get(roomId);
            text = text.trim();
            if (!text && !file) throw new Error('Напишите сообщение');
            const id = 'm_' + crypto.randomUUID();
            let autoDir = null;
            if (!room?.restored && !secret && !room?.deviceEncryption && room?.kind === 'personal' && !room.blocked && !this.offline) {
                autoDir = await this.tryAutoEncryptionDirectory(roomId).catch(error => {
                    if (/Устройства изменились/.test(error?.message || '')) throw error;
                    return null;
                });
            }
            const willEncryptDevices = Boolean(room?.deviceEncryption || autoDir);
            if (!room?.restored && (secret || willEncryptDevices) && file && byteLength(file.base64) > this.capabilities.maxFile - 16) {
                throw new Error('Вложение для секретного чата слишком большое');
            }
            const payload = room?.restored ? await this.secrets.sealArchive(roomId, id, text, file, room.archiveKey.id, forwarded) :
                willEncryptDevices ? await this.secrets.sealForDevices(roomId, id, text, file, autoDir || await this.trustedEncryptionDirectory(roomId), forwarded) :
                secret ? await this.secrets.seal(roomId, id, text, file, forwarded) : { text, file, ...(copyForward ? { copyForward } : {}) };
            const result = await this.enqueue({ roomId, id, replyTo, ...payload });
            if (!file && !forwarded) this.draft(roomId, '');
            return result;
        }
        async enqueue(payload) {
            const room = this.room(payload.roomId);
            if (!room || room.readOnly || room.blocked) throw new Error('В этот чат нельзя отправить сообщение');
            if (!this.cache) {
                if (payload.file) {
                    const title = payload.file.name || 'Отправка файла…';
                    window.dispatchEvent(new CustomEvent('notchat-upload-progress', { detail: { active: true, title, percent: 0 } }));
                    try {
                        const res = await requestProgress('command', { action: 'send', ...payload }, pct => {
                            window.dispatchEvent(new CustomEvent('notchat-upload-progress', { detail: { active: true, title, percent: pct } }));
                        });
                        await this.apply(res.state);
                        return res.result;
                    } finally {
                        window.dispatchEvent(new CustomEvent('notchat-upload-progress', { detail: { active: false, title: '', percent: 0 } }));
                    }
                }
                return this.command('send', payload);
            }
            const entry = { owner:this.owner, id:payload.id, roomTitle:room.title, payload, created:Date.now(),
                bytes:new Blob([JSON.stringify(payload)]).size };
            await this.cache.add(entry);
            this.outbox.push(entry);
            await this.refreshQueue(true).catch(() => {});
            this.drain();
            return payload.id;
        }
        async forward(roomId, source) {
            if (this.room(source.roomId)?.restored || this.room(roomId)?.restored) {
                const { text, file, forwarded } = await this.forwardContent(source);
                return this.send(roomId, text, { file, forwarded, copyForward:this.room(source.roomId)?.restored ? source : undefined });
            }
            const targetRoom = this.room(roomId);
            let autoE2E = false;
            if (targetRoom?.kind === 'personal' && !targetRoom.blocked && !targetRoom.deviceEncryption && !this.secrets.get(roomId) && !this.offline) {
                autoE2E = Boolean(await this.tryAutoEncryptionDirectory(roomId).catch(error => {
                    if (/Устройства изменились/.test(error?.message || '')) throw error;
                    return null;
                }));
            }
            if (!targetRoom?.deviceEncryption && !autoE2E && !this.secrets.get(roomId)) {
                return this.enqueue({ roomId, id:'m_' + crypto.randomUUID(), forward:source });
            }
            const { text, file, forwarded } = await this.forwardContent(source);
            return this.send(roomId, text, { file, forwarded });
        }
        async forwardContent(source) {
            const message = this.room(source.roomId)?.messages.find(item => item.id === source.messageId && !item.deleted && !item.pending);
            if (!message || (message.sealed && !(this.room(source.roomId)?.restored && !message.importedSecret && !message.secretLocked))) throw new Error('Это сообщение нельзя переслать');
            const file = message.file && await attachmentPayload(await this.getAttachment(message.file.id), message.file.name);
            const forwarded = message.forwarded || (message.author === this.owner ? this.state.account.name : this.state.authors?.[message.author]) || 'Собеседник';
            return { text:message.text, file, forwarded };
        }
        async drain() {
            if (!this.cache || this.draining || this.offline || this.closed || this.invalid) return;
            this.draining = true;
            const flush = async () => {
                await this.refreshQueue();
                while (!this.closed && !this.offline && !this.invalid) {
                    const next = this.outbox.find(entry => !entry.error);
                    if (!next) break;
                    this.sending = next.id;
                    await this.refreshView();
                    try {
                        if (this.room(next.payload.roomId)?.deviceEncryption && next.payload.sealed?.version !== 2) {
                            await this.cache.setError(this.owner, next.id, 'В чате включили шифрование. Повторите отправку');
                            continue;
                        }
                        if (next.payload.file) {
                            const title = next.payload.file.name || 'Отправка файла…';
                            window.dispatchEvent(new CustomEvent('notchat-upload-progress', { detail: { active: true, title, percent: 0 } }));
                            try {
                                const res = await requestProgress('command', { action: 'send', ...next.payload }, pct => {
                                    window.dispatchEvent(new CustomEvent('notchat-upload-progress', { detail: { active: true, title, percent: pct } }));
                                });
                                await this.apply(res.state);
                            } finally {
                                window.dispatchEvent(new CustomEvent('notchat-upload-progress', { detail: { active: false, title: '', percent: 0 } }));
                            }
                        } else {
                            await this.command('send', next.payload);
                        }
                        await this.cache.remove(this.owner, next.id);
                    } catch (error) {
                        if (error.status === 401) { await this.invalidate(); break; }
                        if (unavailable(error) || !error.status) {
                            this.offline = true;
                            this.notify({ type:'connection', offline: true });
                        } else await this.cache.setError(this.owner, next.id, error.message);
                    } finally {
                        this.sending = null;
                        await this.refreshQueue(true);
                    }
                }
            };
            try {
                if (navigator.locks) await navigator.locks.request('notchat-outbox:' + this.owner, { ifAvailable:true }, lock => lock && flush());
                else await flush();
            } catch {}
            finally { this.draining = false; }
        }
        async changePending(id, cancel) {
            if (!this.cache) return;
            const change = async () => {
                if (this.sending === id) throw new Error('Дождитесь завершения отправки');
                if (cancel) await this.cache.remove(this.owner, id);
                else {
                    const entry = (await this.cache.queue(this.owner)).find(item => item.id === id);
                    const payload = entry?.payload;
                    if (payload && this.room(payload.roomId)?.deviceEncryption) {
                        const directory = await this.trustedEncryptionDirectory(payload.roomId);
                        const { roomId, replyTo, sealed, file, text, forward } = payload;
                        let updated;
                        if (sealed?.version === 2) updated = { ...payload, sealed:await this.secrets.rewrapForDevices(roomId, id, sealed, directory) };
                        else {
                            const content = sealed ? await this.secrets.readLegacyPending(roomId, id, sealed, file) :
                                forward ? await this.forwardContent(forward) : { text, file };
                            const protectedContent = await this.secrets.sealForDevices(roomId, id, content.text, content.file, directory, content.forwarded);
                            if (protectedContent.file && byteLength(protectedContent.file.base64) > this.capabilities.maxFile) {
                                throw new Error('Вложение для секретного чата слишком большое');
                            }
                            updated = { roomId, id, replyTo, ...protectedContent };
                        }
                        await this.cache.retry(this.owner, id, updated);
                    } else await this.cache.setError(this.owner, id, null);
                }
            };
            if (navigator.locks) await navigator.locks.request('notchat-outbox:' + this.owner, { ifAvailable:true }, lock => {
                if (!lock) throw new Error('Дождитесь завершения отправки');
                return change();
            });
            else await change();
            await this.refreshQueue(true);
            this.drain();
        }
        async clearCache() {
            await this.cache?.clear(this.owner);
        }
        cacheStats() { return this.cache?.stats(this.owner); }
        async signOut() {
            await request('logout', {});
            await this.teardownSession({ discard:true, broadcast:true });
        }
        async forceSignOut() {
            try { await Promise.race([request('logout', {}), new Promise(r => setTimeout(r, 2500))]); } catch {}
            await this.teardownSession({ discard:true, broadcast:true });
        }
        async deleteAccount(password = '') {
            await request('account/delete', { confirm:true, password });
            await this.teardownSession({ discard:true, broadcast:true });
        }
        async sendAttachment(roomId, file, { replyTo, caption = '' } = {}) {
            if (file.size > this.capabilities.maxFile) throw new Error('Размер файла превышает 8 МБ');
            return this.send(roomId, caption, { replyTo, file:await attachmentPayload(file, file.name) });
        }
        async getAttachment(id, { cachedOnly = false } = {}) {
            const room = this.state.rooms.find(item => item.messages.some(message => !message.deleted && message.file?.id === id));
            const message = room?.messages.find(item => !item.deleted && item.file?.id === id);
            if (!message) throw new Error('Вложение больше не доступно');
            const queued = message.pending && this.outbox.find(entry => entry.id === id)?.payload.file;
            let blob = queued ? new Blob([Uint8Array.from(atob(queued.base64), c => c.charCodeAt(0))], { type:queued.type }) :
                await this.cache?.getFile(this.owner, id).catch(() => null);
            if (!blob) {
                if (cachedOnly) return null;
                if (this.offline) throw new Error('Вложение ещё не сохранено на устройстве');
                blob = await request('files/' + encodeURIComponent(id));
                await this.cache?.saveFile(this.owner, id, blob).catch(() => {});
            }
            if (message.sealed?.fileIv) {
                const bytes = await this.secrets.decrypt(room.id, message.sealed.version === 3 ? id : message.id, 'attachment', message.sealed.fileIv, await blob.arrayBuffer(), message.sealed);
                const SAFE_MEDIA_MIME = /^(?:image\/(?:png|jpeg|gif|webp|avif|bmp)|audio\/(?:webm|ogg|mp4|mpeg|wav)|video\/(?:mp4|webm))$/;
                const safeType = typeof message.file.type === 'string' && SAFE_MEDIA_MIME.test(message.file.type) ? message.file.type : 'application/octet-stream';
                return new Blob([bytes], { type: safeType });
            }
            return blob;
        }
        create(title, kind, bot, members, publicChannel, details = {}) { return this.command('create', { title, kind, members, public: publicChannel, ...details }); }
        async edit(roomId, messageId, text) {
            const room = this.room(roomId);
            const message = room?.messages.find(item => item.id === messageId);
            const previous = message?.sealed;
            const useDevices = previous ? previous.version === 2 : room?.deviceEncryption;
            const payload = room?.restored ? await this.secrets.sealArchive(roomId, messageId, text, null, room.archiveKey.id, message?.forwarded) : useDevices ? await this.secrets.sealForDevices(roomId, messageId, text, null, await this.trustedEncryptionDirectory(roomId), message?.forwarded) :
                previous || this.secrets.get(roomId) ? await this.secrets.seal(roomId, messageId, text, null, message?.forwarded) : { text };
            return this.command('edit', { roomId, messageId, ...payload });
        }
        remove(roomId, messageId) { return this.command('remove', { roomId, messageId }); }
        restore(roomId, messageId) { return this.command('restore', { roomId, messageId }); }
        react(roomId, messageId, reaction = '❤️') { return this.command('react', { roomId, messageId, reaction }); }
        pin(roomId, messageId) { return this.command('pin', { roomId, messageId }); }
        favorite(roomId) { return this.command('favorite', { roomId }); }
        mute(roomId) { return this.command('mute', { roomId }); }
        sendTyping(roomId, active) {
            if (this.offline || this.closed || this.invalid) return Promise.resolve();
            return request('typing', { roomId, active: Boolean(active) }).catch(() => {});
        }
        updateRoom(roomId, values) { return this.command('updateRoom', { roomId, ...values }); }
        preferences(profile, settings) { return this.command('preferences', { profile, settings }); }
        avatarTone(tone) { return this.command('avatarTone', { tone }); }
        settings(settings) { return this.preferences(null, settings); }
        onExternal() {}
        close() {
            this.closed = true; this.syncPresence();
            clearTimeout(this.timer); clearTimeout(this.presenceExpiryTimer);
            try { this.pollAbort?.abort(); } catch {}
            this.pollAbort = null;
            this.presenceObserver.disconnect(); this.presenceListeners.forEach(remove => remove());
            this.channel?.close(); this.cache?.close();
        }
    }

    function auth(availability) {
        const tr = (key, vars) => globalThis.NotChatI18n?.t ? globalThis.NotChatI18n.t(key, vars) : key;
        const panel = document.createElement('main');
        panel.className = 'network-auth';
        panel.innerHTML = `
            <form class="network-auth-form">
                <button type="button" class="auth-lang-pill" data-auth-lang aria-label="Language">RU / EN</button>
                <div class="network-auth-brand"><img src="4.7.1/assets/logo.png" width="62" height="44" alt=""><span>Not<span class="wordmark-accent">Chat</span></span></div>
                <div class="auth-step-header">
                    <div class="auth-lock-badge" data-auth-badge hidden aria-hidden="true">
                        <svg class="icon" viewBox="0 0 24 24"><rect x="5" y="11" width="14" height="10" rx="2"/><path d="M8 11V7a4 4 0 0 1 8 0v4"/></svg>
                    </div>
                    <h1 data-auth-title>Вход</h1>
                    <p data-auth-subtitle hidden></p>
                    <button type="button" class="text-button auth-change-phone" data-change-phone hidden>Изменить</button>
                </div>

                <label class="field" data-step="phone"><input name="phone" type="tel" placeholder="+7 999 000-00-00" aria-label="Номер телефона" maxlength="32" autocomplete="tel"></label>

                <label class="field" data-step="code" hidden><input class="auth-code-input" name="code" inputmode="numeric" maxlength="6" pattern="[0-9]{6}" placeholder="••••••" aria-label="Код из SMS" autocomplete="one-time-code"></label>

                <label class="field" data-step="password" hidden><input name="password" type="password" maxlength="128" autocomplete="current-password" placeholder="Облачный пароль" aria-label="Облачный пароль"></label>

                <div data-step="profile" hidden>
                    <label class="field"><input name="firstName" maxlength="24" autocomplete="given-name" placeholder="Имя" aria-label="Имя"></label>
                    <label class="field"><input name="lastName" maxlength="24" autocomplete="family-name" placeholder="Фамилия (необязательно)" aria-label="Фамилия"></label>
                    <label class="check-row" data-consent-row hidden><input name="acceptTerms" type="checkbox" disabled><span data-consent-terms>Принимаю <a href="/terms" target="_blank" rel="noopener">Пользовательское соглашение</a> и <a href="/privacy" target="_blank" rel="noopener">Политику ПДн</a></span></label>
                    <label class="check-row" data-consent-row hidden><input name="acceptPii" type="checkbox" disabled><span data-consent-pii>Даю <a href="/consent" target="_blank" rel="noopener">Согласие на обработку ПДн</a></span></label>
                </div>

                <div data-step="legacy" hidden>
                    <div class="auth-anon-pill" data-anon-pill></div>
                    <label class="field" data-legacy-name hidden><input name="name" maxlength="40" autocomplete="off" placeholder="Псевдоним (необязательно)" aria-label="Псевдоним"></label>
                    <label class="field"><input name="username" maxlength="33" pattern="@?[a-zA-Z0-9_]{3,32}" placeholder="@username" aria-label="Имя пользователя" autocomplete="username" autocapitalize="none" spellcheck="false"></label>
                    <label class="field"><input name="legacyPassword" type="password" maxlength="128" placeholder="Пароль или секретный ключ" aria-label="Пароль" autocomplete="off"></label>
                    <div class="auth-key-tools" data-key-tools>
                        <button type="button" class="auth-key-btn" data-key-gen hidden>Сгенерировать ключ</button>
                        <button type="button" class="auth-key-btn" data-key-copy hidden>Копировать</button>
                        <button type="button" class="auth-key-btn" data-key-toggle>Показать</button>
                    </div>
                    <p class="auth-key-warn" data-key-warn hidden></p>
                    <label class="check-row" data-legacy-consent hidden><input name="legacyAcceptTerms" type="checkbox" disabled><span data-leg-terms>Принимаю <a href="/terms" target="_blank" rel="noopener">Пользовательское соглашение</a> и <a href="/privacy" target="_blank" rel="noopener">Политику ПДн</a></span></label>
                    <label class="check-row" data-legacy-consent hidden><input name="legacyAcceptPii" type="checkbox" disabled><span data-leg-pii>Даю <a href="/consent" target="_blank" rel="noopener">Согласие на обработку ПДн</a></span></label>
                </div>

                <p class="network-auth-error" role="alert" hidden></p>
                <button class="primary-button" type="submit">Далее</button>
                <button class="text-button" type="button" data-sms-resend hidden>Отправить снова</button>
                <button class="text-button" type="button" data-back-phone hidden>Назад</button>
                <button class="text-button" type="button" data-legacy-toggle hidden>Создать аккаунт</button>
                <button class="secondary-button auth-anon-btn" type="button" data-mode-switch hidden>Анонимный вход · @username и ключ</button>
            </form>`;
        const app = document.getElementById('app');
        app.hidden = true;
        document.body.append(panel);
        panel.addEventListener('click', event => {
            const link = event.target.closest('a[href^="/"]');
            if (!link) return;
            event.stopPropagation();
            if (globalThis.NotChatAndroid?.openPage) {
                event.preventDefault();
                globalThis.NotChatAndroid.openPage(link.getAttribute('href'));
            }
        });
        const form = panel.querySelector('form');
        const langPill = form.querySelector('[data-auth-lang]');
        const titleEl = form.querySelector('[data-auth-title]');
        const subtitleEl = form.querySelector('[data-auth-subtitle]');
        const badgeEl = form.querySelector('[data-auth-badge]');
        const changePhoneBtn = form.querySelector('[data-change-phone]');
        const resendBtn = form.querySelector('[data-sms-resend]');
        const backPhoneBtn = form.querySelector('[data-back-phone]');
        const legacyToggleBtn = form.querySelector('[data-legacy-toggle]');
        const modeSwitchBtn = form.querySelector('[data-mode-switch]');
        const anonPill = form.querySelector('[data-anon-pill]');
        const keyGenBtn = form.querySelector('[data-key-gen]');
        const keyCopyBtn = form.querySelector('[data-key-copy]');
        const keyToggleBtn = form.querySelector('[data-key-toggle]');
        const keyWarnEl = form.querySelector('[data-key-warn]');
        const submit = form.querySelector('[type=submit]');
        const error = form.querySelector('[role=alert]');
        const phoneStepEl = form.querySelector('[data-step="phone"]');
        const codeStepEl = form.querySelector('[data-step="code"]');
        const passwordStepEl = form.querySelector('[data-step="password"]');
        const profileStepEl = form.querySelector('[data-step="profile"]');
        const legacyStepEl = form.querySelector('[data-step="legacy"]');
        const consentRows = [...profileStepEl.querySelectorAll('[data-consent-row]')];
        const legacyConsentRows = [...legacyStepEl.querySelectorAll('[data-legacy-consent]')];
        const { phone, code, password, firstName, lastName, acceptTerms, acceptPii, name, username, legacyPassword, legacyAcceptTerms, legacyAcceptPii } = form.elements;
        const phoneRequired = Boolean(availability.requirePhone);
        const captchaRequired = Boolean(availability.requireCaptcha);
        const consentRequired = Boolean(availability.requireConsent);
        const smsAvailable = Boolean(availability.sms || phoneRequired);

        let step = phoneRequired ? 'phone' : 'legacy';
        let legacyRegister = false;
        let activePhone = '';
        let authTicket = '';
        let smsCooldownUntil = 0, smsCooldownTimer = 0;
        let lastAutoCode = '';

        function applyStaticAuthI18n() {
            const lang = globalThis.NotChatI18n?.lang?.() || 'ru';
            langPill.textContent = lang === 'en' ? 'RU / EN' : 'EN / RU';
            phone.placeholder = tr('authPhonePh');
            password.placeholder = tr('authCloudPassPh');
            firstName.placeholder = tr('authFirstNamePh');
            lastName.placeholder = tr('authLastNamePh');
            name.placeholder = tr('authAnonNickPh');
            username.placeholder = tr('authUsernamePh');
            legacyPassword.placeholder = tr('authPassOrKeyPh');
            changePhoneBtn.textContent = tr('authChange');
            backPhoneBtn.textContent = tr('authBack');
            anonPill.textContent = tr('authSubAnon');
            keyGenBtn.textContent = tr('authGenKey');
            keyCopyBtn.textContent = tr('authCopyKey');
            keyToggleBtn.textContent = legacyPassword.type === 'text' ? tr('authHideKey') : tr('authShowKey');
            keyWarnEl.textContent = tr('authKeyWarn');
            const termsHtml = `${tr('authTermsPrefix')} <a href="/terms" target="_blank" rel="noopener">${tr('authTermsLink')}</a> ${tr('authAnd')} <a href="/privacy" target="_blank" rel="noopener">${tr('authPrivacyLink')}</a>`;
            const piiHtml = `${tr('authPiiPrefix')} <a href="/consent" target="_blank" rel="noopener">${tr('authPiiLink')}</a>`;
            const cTerms = form.querySelector('[data-consent-terms]');
            const cPii = form.querySelector('[data-consent-pii]');
            const lTerms = form.querySelector('[data-leg-terms]');
            const lPii = form.querySelector('[data-leg-pii]');
            if (cTerms) cTerms.innerHTML = termsHtml;
            if (cPii) cPii.innerHTML = piiHtml;
            if (lTerms) lTerms.innerHTML = termsHtml;
            if (lPii) lPii.innerHTML = piiHtml;
        }

        function clearCooldown() {
            clearTimeout(smsCooldownTimer);
            smsCooldownTimer = 0;
        }
        function tickSmsCooldown() {
            const left = Math.ceil((smsCooldownUntil - Date.now()) / 1000);
            if (left > 0 && panel.isConnected && step === 'code') {
                resendBtn.disabled = true;
                resendBtn.textContent = tr('authSmsWait', { s: left });
                smsCooldownTimer = setTimeout(tickSmsCooldown, 1000);
            } else {
                smsCooldownTimer = 0;
                resendBtn.disabled = false;
                resendBtn.textContent = tr('authSmsResend');
            }
        }
        function setGroup(container, visible, requiredMap = {}) {
            container.hidden = !visible;
            for (const input of container.querySelectorAll('input')) {
                input.disabled = !visible;
                if (Object.hasOwn(requiredMap, input.name)) {
                    input.required = Boolean(visible && requiredMap[input.name]);
                }
            }
        }
        function syncView(focusTarget = true) {
            applyStaticAuthI18n();
            error.hidden = true;
            setGroup(phoneStepEl, step === 'phone', { phone: true });
            setGroup(codeStepEl, step === 'code', { code: true });
            setGroup(passwordStepEl, step === 'password', { password: true });
            setGroup(profileStepEl, step === 'profile', {
                firstName: true,
                lastName: false,
                acceptTerms: consentRequired,
                acceptPii: consentRequired
            });
            if (step === 'profile') {
                for (const row of consentRows) row.hidden = !consentRequired;
                acceptTerms.disabled = !consentRequired;
                acceptPii.disabled = !consentRequired;
            }
            setGroup(legacyStepEl, step === 'legacy', {
                name: false,
                username: true,
                legacyPassword: true,
                legacyAcceptTerms: legacyRegister && consentRequired,
                legacyAcceptPii: legacyRegister && consentRequired
            });
            if (step === 'legacy') {
                form.querySelector('[data-legacy-name]').hidden = !legacyRegister;
                name.disabled = !legacyRegister;
                keyGenBtn.hidden = !legacyRegister;
                keyCopyBtn.hidden = !legacyRegister;
                keyWarnEl.hidden = !legacyRegister;
                for (const row of legacyConsentRows) row.hidden = !(legacyRegister && consentRequired);
                legacyAcceptTerms.disabled = !(legacyRegister && consentRequired);
                legacyAcceptPii.disabled = !(legacyRegister && consentRequired);
            }

            badgeEl.hidden = step !== 'password';
            changePhoneBtn.hidden = step !== 'code';
            resendBtn.hidden = step !== 'code';
            backPhoneBtn.hidden = step !== 'password' && step !== 'profile';
            legacyToggleBtn.hidden = step !== 'legacy';
            modeSwitchBtn.hidden = phoneRequired || !smsAvailable || (step !== 'phone' && step !== 'legacy');

            if (step === 'phone') {
                titleEl.textContent = tr('authTitleLogin');
                subtitleEl.textContent = '';
                subtitleEl.hidden = true;
                submit.textContent = tr('authNext');
                modeSwitchBtn.textContent = tr('authAnonSwitch');
                if (focusTarget) phone.focus();
            } else if (step === 'code') {
                titleEl.textContent = activePhone || phone.value;
                subtitleEl.textContent = tr('authSubSms');
                subtitleEl.hidden = false;
                submit.textContent = tr('authNext');
                tickSmsCooldown();
                if (focusTarget) code.focus();
            } else if (step === 'password') {
                titleEl.textContent = tr('authTitleCloudPass');
                subtitleEl.textContent = '';
                subtitleEl.hidden = true;
                submit.textContent = tr('authSignIn');
                if (focusTarget) password.focus();
            } else if (step === 'profile') {
                titleEl.textContent = tr('authTitleYourName');
                subtitleEl.textContent = '';
                subtitleEl.hidden = true;
                submit.textContent = tr('authContinue');
                if (focusTarget) firstName.focus();
            } else {
                titleEl.textContent = legacyRegister ? tr('authTitleAnonReg') : tr('authTitleLogin');
                subtitleEl.textContent = tr('anonBadgeShort');
                subtitleEl.hidden = false;
                submit.textContent = legacyRegister ? tr('authContinue') : tr('authSignIn');
                legacyToggleBtn.textContent = legacyRegister ? tr('authHaveAccount') : tr('authCreateAccount');
                modeSwitchBtn.textContent = tr('authPhoneSwitch');
                if (focusTarget) username.focus();
            }
        }
        syncView(false);

        langPill.onclick = () => {
            const cur = globalThis.NotChatI18n?.lang?.() || 'ru';
            globalThis.NotChatI18n?.setLang?.(cur === 'ru' ? 'en' : 'ru');
            syncView(false);
        };
        keyToggleBtn.onclick = () => {
            legacyPassword.type = legacyPassword.type === 'password' ? 'text' : 'password';
            keyToggleBtn.textContent = legacyPassword.type === 'text' ? tr('authHideKey') : tr('authShowKey');
        };
        keyGenBtn.onclick = () => {
            const generated = globalThis.NotChatI18n?.generateAccessKey?.() || ('NCK-' + crypto.randomUUID().slice(0, 18).toUpperCase());
            legacyPassword.value = generated;
            legacyPassword.type = 'text';
            keyToggleBtn.textContent = tr('authHideKey');
            keyCopyBtn.textContent = tr('authCopyKey');
        };
        keyCopyBtn.onclick = async () => {
            if (!legacyPassword.value) return;
            try {
                await navigator.clipboard?.writeText?.(legacyPassword.value);
                keyCopyBtn.textContent = tr('authCopied');
                setTimeout(() => { keyCopyBtn.textContent = tr('authCopyKey'); }, 1800);
            } catch {}
        };

        function resetToPhone() {
            clearCooldown();
            authTicket = '';
            code.value = '';
            password.value = '';
            lastAutoCode = '';
            step = 'phone';
            syncView(true);
        }
        changePhoneBtn.onclick = resetToPhone;
        backPhoneBtn.onclick = resetToPhone;
        modeSwitchBtn.onclick = () => {
            if (step === 'legacy') {
                step = 'phone';
            } else {
                step = 'legacy';
                legacyRegister = false;
            }
            syncView(true);
        };
        legacyToggleBtn.onclick = () => {
            legacyRegister = !legacyRegister;
            syncView(true);
        };

        async function startPhoneChallenge(targetPhone) {
            let captchaToken;
            if (captchaRequired && Date.now() >= captchaClearedUntil) {
                captchaToken = await solveCaptcha('Введите код с картинки');
            }
            const res = await request('auth/phone/start', {
                phone: targetPhone,
                ...(captchaToken ? { captchaToken } : {})
            });
            activePhone = res.phone || targetPhone;
            smsCooldownUntil = Date.now() + (res.resendAfter || 90) * 1000;
            clearCooldown();
        }

        resendBtn.onclick = async () => {
            if (resendBtn.disabled || step !== 'code') return;
            resendBtn.disabled = true;
            error.hidden = true;
            try {
                await startPhoneChallenge(activePhone || phone.value);
                tickSmsCooldown();
            } catch (problem) {
                if (problem?.code !== 'CANCELLED') {
                    error.textContent = problem.message;
                    error.hidden = false;
                }
            } finally {
                if (Date.now() >= smsCooldownUntil) resendBtn.disabled = false;
            }
        };

        code.addEventListener('input', () => {
            const digits = code.value.replace(/\D/g, '').slice(0, 6);
            if (code.value !== digits) code.value = digits;
            if (digits.length === 6 && step === 'code' && !submit.disabled && digits !== lastAutoCode) {
                lastAutoCode = digits;
                form.requestSubmit();
            }
        });

        function finishAuth(state) {
            clearCooldown();
            panel.remove();
            app.hidden = false;
            return state;
        }

        return new Promise(resolve => {
            form.onsubmit = async event => {
                event.preventDefault();
                if (submit.disabled) return;
                submit.disabled = changePhoneBtn.disabled = backPhoneBtn.disabled = legacyToggleBtn.disabled = modeSwitchBtn.disabled = true;
                error.hidden = true;
                try {
                    if (step === 'phone') {
                        await startPhoneChallenge(phone.value);
                        code.value = '';
                        lastAutoCode = '';
                        authTicket = '';
                        step = 'code';
                        syncView(true);
                        return;
                    }
                    if (step === 'code') {
                        const dpopJwk = hwDpopJwk();
                        const result = await request('auth/phone/verify', {
                            phone: activePhone || phone.value,
                            code: code.value,
                            ...(dpopJwk ? { dpopJwk } : {})
                        });
                        if (result.step === 'done') {
                            resolve(finishAuth(result.state));
                            return;
                        }
                        authTicket = result.authTicket;
                        if (result.step === 'password') {
                            password.value = '';
                            step = 'password';
                        } else {
                            firstName.value = '';
                            lastName.value = '';
                            acceptTerms.checked = false;
                            acceptPii.checked = false;
                            step = 'profile';
                        }
                        syncView(true);
                        return;
                    }
                    if (step === 'password') {
                        const dpopJwk = hwDpopJwk();
                        const result = await request('auth/phone/complete', {
                            authTicket,
                            password: password.value,
                            ...(dpopJwk ? { dpopJwk } : {})
                        });
                        resolve(finishAuth(result.state));
                        return;
                    }
                    if (step === 'profile') {
                        const consents = consentRequired ? {
                            ...(acceptTerms.checked ? { terms: '4.0', privacy: '4.0' } : {}),
                            ...(acceptPii.checked ? { pii: '4.0' } : {})
                        } : undefined;
                        const dpopJwk = hwDpopJwk();
                        const result = await request('auth/phone/complete', {
                            authTicket,
                            firstName: firstName.value,
                            lastName: lastName.value,
                            ...(consents ? { consents } : {}),
                            ...(dpopJwk ? { dpopJwk } : {})
                        });
                        resolve(finishAuth(result.state));
                        return;
                    }
                    // Anonymous / legacy username+password/key mode
                    const payload = {
                        username: username.value,
                        password: legacyPassword.value
                    };
                    const dpopJwk = hwDpopJwk();
                    if (dpopJwk) payload.dpopJwk = dpopJwk;
                    if (legacyRegister) {
                        const cleanNick = (name.value || '').trim();
                        payload.name = cleanNick || String(username.value || '').trim().replace(/^@+/, '') || 'Anonymous';
                        if (consentRequired && (legacyAcceptTerms.checked || legacyAcceptPii.checked)) {
                            payload.consents = {
                                ...(legacyAcceptTerms.checked ? { terms: '4.0', privacy: '4.0' } : {}),
                                ...(legacyAcceptPii.checked ? { pii: '4.0' } : {})
                            };
                        }
                    }
                    if (captchaRequired && Date.now() >= captchaClearedUntil) {
                        payload.captchaToken = await solveCaptcha('Подтвердите, что вы не робот');
                    }
                    const state = await request(legacyRegister ? 'register' : 'login', payload);
                    resolve(finishAuth(state));
                } catch (problem) {
                    if (problem?.code !== 'CANCELLED') {
                        error.textContent = problem.message;
                        error.hidden = false;
                        if (problem?.status === 401 && (step === 'password' || step === 'profile') && /истёк/i.test(problem.message || '')) {
                            authTicket = '';
                        }
                    }
                } finally {
                    submit.disabled = changePhoneBtn.disabled = backPhoneBtn.disabled = legacyToggleBtn.disabled = modeSwitchBtn.disabled = false;
                }
            };
        });
    }

    function configure(store) {
        const $ = selector => document.querySelector(selector);
        const form = $('#new-form');
        const title = form.elements.title;
        const members = document.createElement('label');
        members.className = 'settings-field';
        members.innerHTML = '<span>Участники</span><input name="members" maxlength="400" placeholder="@anna, @max" autocapitalize="none" spellcheck="false">';
        form.elements.bot.closest('label').replaceWith(members);
        form.elements.kind.add(new Option('Канал', 'channel'));
        const visibility = document.createElement('label');
        visibility.className = 'settings-row settings-switch-row';
        visibility.innerHTML = '<span class="settings-row-label">Публичный чат</span><span class="toggle-switch"><input name="publicChannel" type="checkbox"><span class="toggle-slider"></span></span>';
        const details = document.createElement('div');
        details.className = 'classic-group-flush';
        details.innerHTML = '<label class="settings-field"><span>Адрес @username</span><input name="roomHandle" maxlength="33" pattern="@?[a-zA-Z0-9_]{3,32}" autocomplete="off" spellcheck="false" autocapitalize="none" placeholder="@my_chat"></label><label class="settings-field"><span>Описание</span><input name="description" maxlength="120"></label><label class="settings-field"><span>Фото чата</span><input name="roomAvatar" type="file" accept="image/png,image/jpeg,image/webp"></label>';
        details.append(visibility);
        members.after(details);
        const syncKind = () => {
            const group = form.elements.kind.value === 'group';
            const channel = form.elements.kind.value === 'channel';
            const labelSpan = title.closest('label').querySelector('span') || title.closest('label').firstChild;
            labelSpan.textContent = group || channel ? 'Название' : 'ID или @username';
            title.placeholder = group || channel ? 'Название' : 'ID (9 цифр) или @username';
            members.hidden = !group && !channel;
            details.hidden = !group && !channel;
            for (const field of details.querySelectorAll('input')) field.disabled = details.hidden;
            form.elements.roomHandle.required = !details.hidden;
            form.elements.publicChannel.checked = channel;
            $('#new-dialog .classic-subtitle, #new-dialog .dialog-heading p').textContent = details.hidden ?
                'Введите уникальный ID пользователя или @username' : 'Укажите адрес чата. Участников можно пригласить позже.';
        };
        form.elements.kind.addEventListener('change', syncKind);
        form.addEventListener('reset', () => queueMicrotask(syncKind));
        syncKind();
        const newFinePrint = $('#new-dialog .fine-print');
        if (newFinePrint) newFinePrint.hidden = true;
        const contactsSub = $('#contacts-dialog .classic-subtitle, #contacts-dialog .dialog-heading p');
        if (contactsSub) contactsSub.textContent = 'Люди, с которыми вы общаетесь';
        $('#contacts-dialog [data-action=new].primary-button').textContent = 'Начать переписку';
        $('#room-form [name=bot]').closest('label').hidden = true;
        const roomWrap = $('#room-form .classic-btn-wrap') || $('#room-form [type=submit]');
        roomWrap.insertAdjacentHTML('beforebegin',
            '<div id="edit-room-address" class="classic-card" hidden><label class="settings-field"><span>Адрес @username</span><input name="roomHandle" maxlength="33" pattern="@?[a-zA-Z0-9_]{3,32}" autocomplete="off" spellcheck="false" autocapitalize="none"></label><label class="settings-row settings-switch-row"><span class="settings-row-label">Публичный чат</span><span class="toggle-switch"><input name="publicChannel" type="checkbox"><span class="toggle-slider"></span></span></label></div>');
        $('#settings-form [name=autoReplies]').closest('label').hidden = true;
        const acc = store.state.account;
        const customUser = acc.username && acc.username !== 'id' + acc.uid ? '@' + acc.username : '';
        $('#settings-form .profile-summary div span').textContent = customUser || (acc.uid ? 'ID ' + acc.uid : '@' + acc.username);
        $('#settings-form .fine-print').hidden = true;
        const logoutSlot = $('#settings-logout-slot');
        const backup = $('#settings-form [data-action=backup]');
        const logout = document.createElement('button');
        logout.type = 'button';
        if (logoutSlot) {
            logout.className = 'settings-menu-item is-danger';
            logout.innerHTML = '<span class="settings-icon-badge is-red" aria-hidden="true"><svg class="icon" viewBox="0 0 24 24"><path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4m7 14 5-5-5-5m5 5H9"/></svg></span><span class="settings-menu-main"><span class="settings-menu-copy"><strong>Выйти из аккаунта</strong></span></span>';
            const card = document.createElement('div');
            card.className = 'settings-card settings-logout-card';
            card.append(logout);
            logoutSlot.replaceChildren(card);
            logoutSlot.hidden = false;
        } else {
            logout.className = backup.className;
            backup.insertAdjacentElement('afterend', logout);
            logout.textContent = 'Выйти из аккаунта';
        }
        logout.onclick = async () => {
            if (store.outbox.length) {
                const ok = await (globalThis.NotChatConfirm
                    ? globalThis.NotChatConfirm('Выйти из аккаунта?', 'Удалить неотправленные сообщения с этого устройства и выйти?', 'Выйти', true)
                    : Promise.resolve(confirm('Удалить неотправленные сообщения с этого устройства и выйти?')));
                if (!ok) return;
            }
            logout.disabled = true;
            try { await store.signOut(); }
            catch (error) {
                const label = logout.querySelector('strong');
                if (label) label.textContent = error.message;
                else logout.textContent = error.message;
                logout.disabled = false;
            }
        };
        const about = $('#about-dialog');
        about.querySelector('h2').textContent = 'NotChat Open Client 0.1.0-beta';
        const [description, storage] = about.querySelectorAll('.about-copy');
        const account = $('#about-account');
        description.replaceChildren('Вы вошли как ', account, '.');
        storage.textContent = 'Сообщения и вложения доступны в вашем аккаунте на разных устройствах.';
        about.querySelector('.fine-print').textContent = 'Личные чаты защищены E2E по умолчанию (ECDH P-256). Подключение защищено HTTPS.';
        const send = $('#send-button');
        send.title = 'Отправить сообщение';
        send.setAttribute('aria-label', send.title);
        $('#drop-overlay span:last-child').textContent = 'Файл будет отправлен в этот чат';
    }

    globalThis.NotChatNetwork = {
        async connect() {
            const webSec = globalThis.NCWeb;
            const welcomeTask = !webSec && globalThis.NotChatI18n?.showWelcomeGate ? globalThis.NotChatI18n.showWelcomeGate() : Promise.resolve();
            const withTimeout = (promise, ms) => Promise.race([
                promise,
                new Promise((_, reject) => setTimeout(() => reject(new Error('timeout')), ms))
            ]);
            const loadLocal = async () => {
                const db = await withTimeout(NotChatNetworkCache.open(), 1500).catch(() => null);
                const active = db ? await withTimeout(db.active(), 1500).catch(() => null) : null;
                return { cache: db, saved: active };
            };
            const localRes = await loadLocal();
            const { cache, saved } = localRes;
            const hasOfflineCache = Boolean(saved && saved.owner === offlineAccount());
            let status, snapshot, state, offline = false;
            if (hasOfflineCache && typeof navigator !== 'undefined' && navigator.onLine === false) {
                await welcomeTask;
                state = saved.state;
                offline = true;
            } else {
                const reqOpts = hasOfflineCache ? { timeoutMs: 1400 } : {};
                [status, snapshot] = await Promise.allSettled([
                    request('availability', undefined, false, reqOpts),
                    request('state', undefined, false, reqOpts)
                ]);
                await welcomeTask;
                if (snapshot.status === 'fulfilled') state = snapshot.value;
                else if (snapshot.reason.status === 401) {
                    disallowOffline(saved?.owner);
                    if (saved && cache) await withTimeout(cache.clear(saved.owner, { logout:true }), 1000).catch(() => {});
                    if (webSec) {
                        await webSec.wipeDpopStore?.().catch(() => {});
                        location.replace('/login?next=' + encodeURIComponent(location.pathname + location.search));
                        return await new Promise(() => {});
                    }
                    state = await auth(status?.value || saved?.availability || {});
                } else if (unavailable(snapshot.reason) && hasOfflineCache) {
                    state = saved.state;
                    offline = true;
                } else {
                    cache?.close();
                    throw snapshot.reason;
                }
            }
            const availability = status?.value || saved?.availability || {};
            globalThis.NotChatI18n?.applyDom?.(document);
            if (!offline && cache) {
                await cache.save(state, availability).then(() => allowOffline(state.account.id)).catch(() => {});
            }
            if (!offline && !webSec) {
                globalThis.NotChatAndroid?.persistSession?.();
                if (snapshot.status === 'fulfilled') {
                    const bindJwk = hwDpopJwk();
                    if (bindJwk) request('dpop/bind', { dpopJwk: bindJwk }).catch(() => {});
                }
            }
            const store = new NetworkStore(state, cache, availability, offline);
            configure(store);
            await store.refreshQueue();
            await store.apply(state, true);
            if (!offline) store.registerEncryptionDevice().catch(() => {});
            return store;
        }
    };
})();
