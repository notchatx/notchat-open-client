(function () {
    'use strict';

    function fromBase64(value) {
        const binary=atob(value), bytes=new Uint8Array(binary.length);
        for(let index=0;index<binary.length;index++)bytes[index]=binary.charCodeAt(index);
        return bytes;
    }
    function toBase64(bytes) {
        const chunks = [];
        for (let offset = 0; offset < bytes.length; offset += 32768) chunks.push(String.fromCharCode(...bytes.subarray(offset, offset + 32768)));
        return btoa(chunks.join(''));
    }
    const utf8 = new TextEncoder(), decoded = new TextDecoder();
    const SAFE_MEDIA_MIME = /^(?:image\/(?:png|jpeg|gif|webp|avif|bmp)|audio\/(?:webm|ogg|mp4|mpeg|wav)|video\/(?:mp4|webm))$/;
    const curve = { name:'ECDH', namedCurve:'P-256' };
    const wrapSalt = utf8.encode('NotChat device envelope v2');
    const messageAAD = (room, id, kind) => utf8.encode(room + '/' + id + '/' + kind);
    const importMessageKey = bytes => crypto.subtle.importKey('raw', bytes, 'AES-GCM', false, ['encrypt', 'decrypt']);

    function result(request) {
        return new Promise((resolve, reject) => {
            request.onsuccess = () => resolve(request.result);
            request.onerror = () => reject(request.error);
        });
    }

    async function deviceRecord(account, candidate) {
        const opening = indexedDB.open('notchat-encryption-devices', 1);
        opening.onupgradeneeded = () => opening.result.createObjectStore('keys');
        const db = await result(opening);
        try {
            const transaction = db.transaction('keys', candidate ? 'readwrite' : 'readonly');
            const finished = new Promise((resolve, reject) => {
                transaction.oncomplete = resolve;
                transaction.onabort = () => reject(transaction.error);
            });
            const store = transaction.objectStore('keys');
            const lookup = store.get(account);
            const record = new Promise((resolve, reject) => {
                lookup.onsuccess = () => {
                    if (!lookup.result && candidate) store.add(candidate, account);
                    resolve(lookup.result || candidate || null);
                };
                lookup.onerror = () => reject(lookup.error);
            });
            const [key] = await Promise.all([record, finished]);
            return key;
        } finally { db.close(); }
    }

    async function archiveRecord(account, id, value) {
        const opening = indexedDB.open('notchat-archive-keys', 1);
        opening.onupgradeneeded = () => opening.result.createObjectStore('keys');
        const db = await result(opening);
        try {
            const tx = db.transaction('keys', value === undefined ? 'readonly' : 'readwrite');
            const finished = new Promise((resolve, reject) => { tx.oncomplete = resolve; tx.onabort = () => reject(tx.error || new Error('Не удалось сохранить ключ копии')); });
            const key = account + '/' + id, store = tx.objectStore('keys');
            const operation = value === undefined ? result(store.get(key)) : value === null ? result(store.delete(key)) : result(store.put(value, key));
            const [record] = await Promise.all([operation, finished]);
            return value === undefined ? record : value;
        } finally { db.close(); }
    }
    const archiveCheck = new Uint8Array(32);
    archiveCheck.set(utf8.encode('NotChat archive check v1'));
    const archiveContext = (account, id) => utf8.encode('NotChat/' + account + '/' + id + '/archive-key');
    const archiveFileAAD = (keyId, fileId) => utf8.encode('NotChat/archive-file/' + keyId + '/' + fileId);
    async function deriveArchiveKey(password, salt, label = 'копии') {
        if (typeof password !== 'string' || Array.from(password).length < 12 || password.length > 256) throw new Error('Пароль '+label+' — от 12 до 256 символов');
        const bytes = utf8.encode(password);
        try {
            const material = await crypto.subtle.importKey('raw', bytes, 'PBKDF2', false, ['deriveKey']);
            return await crypto.subtle.deriveKey({ name:'PBKDF2', hash:'SHA-256', salt, iterations:600000 }, material,
                { name:'AES-GCM', length:256 }, false, ['encrypt','decrypt']);
        } finally { bytes.fill(0); }
    }

    async function fingerprint(bytes) {
        const digest = new Uint8Array(await crypto.subtle.digest('SHA-256', bytes));
        return Array.from(digest, byte => byte.toString(16).padStart(2, '0')).join('');
    }

    async function importPublicDevice(device) {
        if (!device || typeof device.publicKey !== 'string' || !/^[a-zA-Z0-9+/]{87}=$/.test(device.publicKey)) {
            throw new Error('Некорректный публичный ключ устройства');
        }
        const bytes = fromBase64(device.publicKey);
        if (toBase64(bytes) !== device.publicKey || await fingerprint(bytes) !== device.id) {
            throw new Error('Отпечаток публичного ключа не совпадает');
        }
        return crypto.subtle.importKey('raw', bytes, curve, false, []);
    }

    async function wrapKey(privateKey, publicKey, context) {
        const shared = new Uint8Array(await crypto.subtle.deriveBits({ name:'ECDH', public:publicKey }, privateKey, 256));
        try {
            const material = await crypto.subtle.importKey('raw', shared, 'HKDF', false, ['deriveKey']);
            return await crypto.subtle.deriveKey({ name:'HKDF', hash:'SHA-256', salt:wrapSalt, info:context }, material,
                { name:'AES-GCM', length:256 }, false, ['encrypt', 'decrypt']);
        } finally { shared.fill(0); }
    }

    function wrapContext(room, id, sender, recipient) {
        return utf8.encode(JSON.stringify([room, id, sender, recipient]));
    }

    async function encryptBytes(key, payload, additionalData) {
        const iv = crypto.getRandomValues(new Uint8Array(12));
        const data = await crypto.subtle.encrypt({ name:'AES-GCM', iv, additionalData }, key, payload);
        return { iv:toBase64(iv), data:toBase64(new Uint8Array(data)) };
    }

    function decryptBytes(key, bytes, nonce, additionalData) {
        return crypto.subtle.decrypt({ name:'AES-GCM', iv:fromBase64(nonce), additionalData }, key, bytes);
    }

    const recoveryAAD = (account,id,kind) => utf8.encode(JSON.stringify(['NotChat recovery v1',account,id,kind]));
    function recoveryState(value) {
        const room = id => typeof id==='string' && /^[a-zA-Z][a-zA-Z0-9_-]{0,95}$/.test(id);
        const plain = value => value && typeof value==='object' && !Array.isArray(value);
        if (!plain(value) || value.version!==1 || !plain(value.verified) || !plain(value.legacy)) throw new Error('Некорректные ключи истории');
        for(const [id,keys] of Object.entries(value.verified)) if(!room(id) || !Array.isArray(keys) || keys.some(key=>
            !key || !/^[a-f0-9]{64}$/.test(key.id) || !room(key.account)) || new Set(keys.map(key=>key.id)).size!==keys.length) throw new Error('Некорректные отпечатки истории');
        for(const [id,key] of Object.entries(value.legacy)) if(!room(id) || typeof key!=='string' ||
            !/^[a-zA-Z0-9+/]{43}=$/.test(key) || toBase64(fromBase64(key))!==key) throw new Error('Некорректный секретный ключ истории');
        const bytes=utf8.encode(JSON.stringify(value));
        if(bytes.length>6*1024*1024-16) throw new Error('Настройки ключей превышают предел восстановления');
        return value;
    }
    async function recoveryDescriptor(value) {
        await importPublicDevice(value);
        const canonical=(text,length)=>typeof text==='string'&&fromBase64(text).length===length&&toBase64(fromBase64(text))===text;
        if(!canonical(value.salt,16)||!canonical(value.iv,12)||typeof value.data!=='string'||value.data.length>8192||
            !canonical(value.data,fromBase64(value.data).length)||fromBase64(value.data).length<16||
            !canonical(value.stateIv,12)||typeof value.stateData!=='string'||value.stateData.length>8*1024*1024||
            !canonical(value.stateData,fromBase64(value.stateData).length)||fromBase64(value.stateData).length<16) throw new Error('Некорректные параметры восстановления');
        return value;
    }
    async function recoveryPrivate(jwk, descriptor) {
        const unurl=value=>fromBase64(value.replace(/-/g,'+').replace(/_/g,'/')+'=');
        if(!jwk || jwk.kty!=='EC'||jwk.crv!=='P-256'||!['x','y','d'].every(name=>typeof jwk[name]==='string'&&/^[A-Za-z0-9_-]{43}$/.test(jwk[name]))) throw new Error('Некорректный закрытый ключ истории');
        const point=new Uint8Array(65);point[0]=4;point.set(unurl(jwk.x),1);point.set(unurl(jwk.y),33);
        if(toBase64(point)!==descriptor.publicKey)throw new Error('Ключ истории не совпадает с отпечатком');
        return crypto.subtle.importKey('jwk',jwk,curve,false,['deriveBits']);
    }

    class SecretChats {
        constructor(account, verifiedDevices = () => []) {
            this.account = account;
            this.verifiedDevices = verifiedDevices;
            this.prefix = 'notchat-secret:' + account + ':';
            this.keys = new Map();
            this.archiveKeys = new Map();
            this.recoveryKeys = new Map();
        }
        async prepareRecovery(password,state) {
            recoveryState(state);
            const pair=await crypto.subtle.generateKey(curve,true,['deriveBits']);
            const point=new Uint8Array(await crypto.subtle.exportKey('raw',pair.publicKey)),id=await fingerprint(point);
            const jwk=await crypto.subtle.exportKey('jwk',pair.privateKey),salt=crypto.getRandomValues(new Uint8Array(16));
            const passwordKey=await deriveArchiveKey(password,salt,'истории');
            const bytes=utf8.encode(JSON.stringify(jwk));
            try {
                const encrypted=await encryptBytes(passwordKey,bytes,recoveryAAD(this.account,id,'private'));
                const encryptedState=await encryptBytes(passwordKey,utf8.encode(JSON.stringify(state)),recoveryAAD(this.account,id,'state'));
                const descriptor={id,publicKey:toBase64(point),salt:toBase64(salt),iv:encrypted.iv,data:encrypted.data,stateIv:encryptedState.iv,stateData:encryptedState.data};
                return {account:this.account,descriptor,passwordKey,privateKey:await recoveryPrivate(jwk,descriptor),state};
            } finally {bytes.fill(0);jwk.d='';}
        }
        async openRecovery(descriptor,password) {
            await recoveryDescriptor(descriptor);
            const passwordKey=await deriveArchiveKey(password,fromBase64(descriptor.salt),'истории');
            let bytes;
            try {
                bytes=new Uint8Array(await decryptBytes(passwordKey,fromBase64(descriptor.data),descriptor.iv,recoveryAAD(this.account,descriptor.id,'private')));
                const jwk=JSON.parse(decoded.decode(bytes));
                try {
                    const privateKey=await recoveryPrivate(jwk,descriptor);
                    const record={account:this.account,descriptor,passwordKey,privateKey};
                    record.state=await this.openRecoveryState(record,descriptor);
                    return record;
                } finally {if(jwk)jwk.d='';}
            } catch {throw new Error('Неверный пароль истории или повреждены данные восстановления');}
            finally {bytes?.fill(0);}
        }
        async openRecoveryState(record,descriptor=record.descriptor) {
            if(record.account!==this.account || record.descriptor.id!==descriptor.id || record.descriptor.salt!==descriptor.salt) throw new Error('Пароль истории изменён. Введите новый пароль');
            const bytes=new Uint8Array(await decryptBytes(record.passwordKey,fromBase64(descriptor.stateData),descriptor.stateIv,recoveryAAD(this.account,descriptor.id,'state')));
            try{return recoveryState(JSON.parse(decoded.decode(bytes)))}finally{bytes.fill(0)}
        }
        async sealRecoveryState(record,state) {
            recoveryState(state);
            const value=await encryptBytes(record.passwordKey,utf8.encode(JSON.stringify(state)),recoveryAAD(this.account,record.descriptor.id,'state'));
            return {...record.descriptor,stateIv:value.iv,stateData:value.data};
        }
        async rekeyRecovery(descriptor,current,next) {
            const record=await this.openRecovery(descriptor,current),salt=crypto.getRandomValues(new Uint8Array(16)),passwordKey=await deriveArchiveKey(next,salt,'истории');
            const bytes=new Uint8Array(await decryptBytes(record.passwordKey,fromBase64(descriptor.data),descriptor.iv,recoveryAAD(this.account,descriptor.id,'private')));
            try {
                const encrypted=await encryptBytes(passwordKey,bytes,recoveryAAD(this.account,descriptor.id,'private'));
                const state=await encryptBytes(passwordKey,utf8.encode(JSON.stringify(record.state)),recoveryAAD(this.account,descriptor.id,'state'));
                return {...record,passwordKey,descriptor:{...descriptor,salt:toBase64(salt),iv:encrypted.iv,data:encrypted.data,stateIv:state.iv,stateData:state.data}};
            } finally {bytes.fill(0);}
        }
        async rememberRecovery(record) {
            if(record.account!==this.account || record.privateKey.extractable || record.passwordKey.extractable) throw new Error('Некорректный ключ истории');
            await recoveryDescriptor(record.descriptor);
            const saved={account:this.account,descriptor:record.descriptor,privateKey:record.privateKey,passwordKey:record.passwordKey};
            await archiveRecord(this.account,'recovery:'+record.descriptor.id,saved);
            this.recoveryKeys.set(record.descriptor.id,Promise.resolve(saved));
        }
        recoveryRecord(id) {
            if(!/^[a-f0-9]{64}$/.test(id))return Promise.resolve(null);
            if(!this.recoveryKeys.has(id))this.recoveryKeys.set(id,archiveRecord(this.account,'recovery:'+id).catch(error=>{this.recoveryKeys.delete(id);throw error}));
            return this.recoveryKeys.get(id);
        }
        async recoveryRecipient(room,id,envelope,recipient) {
            const bytes=await this.unwrapBytes(room,id,envelope);
            try {
                const device=await this.readDevice();
                if(!device || bytes.length!==32)throw new Error('Нет ключа сообщения для восстановления');
                const sender={id:device.id,publicKey:device.publicKey},context=await this.recoveryWrapContext(room,id,sender.id,recipient.id,envelope);
                const key=await wrapKey(device.privateKey,await importPublicDevice(recipient),context);
                return {id:recipient.id,sender,recovery:this.account,...await encryptBytes(key,bytes,context)};
            } finally {bytes.fill(0);}
        }
        sealedHash(sealed) {
            return fingerprint(utf8.encode(JSON.stringify([sealed.version||0,sealed.iv,sealed.data,sealed.fileIv||null,sealed.sender?[sealed.sender.id,sealed.sender.publicKey]:null])));
        }
        async recoveryWrapContext(room,id,sender,recipient,sealed) {
            return utf8.encode(JSON.stringify([room,id,sender,recipient,'NotChat recovery wrap v1',await this.sealedHash(sealed)]));
        }
        async createArchive(id, password) {
            const salt = crypto.getRandomValues(new Uint8Array(16)), key = await deriveArchiveKey(password, salt);
            const check = await encryptBytes(key, archiveCheck, archiveContext(this.account, id));
            const descriptor = { id, salt:toBase64(salt), iv:check.iv, check:check.data };
            await archiveRecord(this.account, id, { key, descriptor });
            this.archiveKeys.set(id, Promise.resolve({ key, descriptor }));
            return descriptor;
        }
        async unlockArchive(descriptor, password) {
            if (!descriptor || !/^m_[a-f0-9-]{36}$/.test(descriptor.id) ||
                typeof descriptor.salt !== 'string' || fromBase64(descriptor.salt).length !== 16 ||
                typeof descriptor.iv !== 'string' || fromBase64(descriptor.iv).length !== 12 ||
                typeof descriptor.check !== 'string' || fromBase64(descriptor.check).length !== 48) throw new Error('Некорректный ключ восстановленной истории');
            const key = await deriveArchiveKey(password, fromBase64(descriptor.salt));
            try {
                const check = new Uint8Array(await decryptBytes(key, fromBase64(descriptor.check), descriptor.iv, archiveContext(this.account, descriptor.id)));
                if (check.length !== archiveCheck.length || !check.every((byte, index) => byte === archiveCheck[index])) throw new Error();
            } catch { throw new Error('Неверный пароль восстановленной истории'); }
            await archiveRecord(this.account, descriptor.id, { key, descriptor });
            this.archiveKeys.set(descriptor.id, Promise.resolve({ key, descriptor }));
        }
        async archiveKey(id, descriptor) {
            if (!this.archiveKeys.has(id)) {
                const pending = archiveRecord(this.account, id).catch(error => { if (this.archiveKeys.get(id) === pending) this.archiveKeys.delete(id); throw error; });
                this.archiveKeys.set(id, pending);
            }
            const record = await this.archiveKeys.get(id);
            if (!record || (descriptor && !['id','salt','iv','check'].every(field => record.descriptor[field] === descriptor[field]))) {
                throw Object.assign(new Error('Введите пароль восстановленной истории'), { code:'ARCHIVE_LOCKED' });
            }
            return record.key;
        }
        async clearArchive(id) { this.archiveKeys.delete(id); await archiveRecord(this.account, id, null); }
        async archiveDescriptor(id) {
            await this.archiveKey(id);
            return structuredClone((await this.archiveKeys.get(id)).descriptor);
        }
        async sealArchiveFile(keyId, fileId, bytes) {
            return encryptBytes(await this.archiveKey(keyId), bytes, archiveFileAAD(keyId, fileId));
        }
        async sealArchiveDraft(keyId, roomId, text) {
            return encryptBytes(await this.archiveKey(keyId), utf8.encode(text), utf8.encode('NotChat/archive-draft/' + keyId + '/' + roomId));
        }
        async sealArchiveMessage(room, id, text, file, keyId, forwarded) {
            return { version:3, keyId, ...await encryptBytes(await this.archiveKey(keyId),
                utf8.encode(JSON.stringify({ text, file, forwarded })), messageAAD(room, id, 'message')) };
        }
        async sealArchive(room, id, text, file, keyId, forwarded) {
            const bytes = file && fromBase64(file.base64);
            const metadata = file ? { name:file.name, type:file.type, size:bytes.length } : null;
            const sealed = await this.sealArchiveMessage(room, id, text, metadata, keyId, forwarded);
            let attachment;
            if (file) {
                const encrypted = await this.sealArchiveFile(keyId, id, bytes);
                sealed.fileIv = encrypted.iv;
                attachment = { name:'encrypted.bin', type:'application/octet-stream', base64:encrypted.data };
            }
            return { text:'', sealed, file:attachment };
        }
        async readDevice() {
            this.deviceRead ??= deviceRecord(this.account).catch(error => { this.deviceRead = null; throw error; });
            return this.deviceRead;
        }
        async registerDeviceKey() {
            const existing = await this.readDevice();
            if (existing) return { id:existing.id, publicKey:existing.publicKey };
            this.deviceCreation ??= (async () => {
                const pair = await crypto.subtle.generateKey(curve, false, ['deriveBits']);
                const publicBytes = new Uint8Array(await crypto.subtle.exportKey('raw', pair.publicKey));
                const key = await deviceRecord(this.account, {
                    id:await fingerprint(publicBytes), publicKey:toBase64(publicBytes), privateKey:pair.privateKey
                });
                this.deviceRead = Promise.resolve(key);
                return { id:key.id, publicKey:key.publicKey };
            })().finally(() => { this.deviceCreation = null; });
            return this.deviceCreation;
        }
        get(room) { return localStorage.getItem(this.prefix + room); }
        static generate() { return toBase64(crypto.getRandomValues(new Uint8Array(32))); }
        set(room, value) {
            if (!/^[a-zA-Z0-9+/]{43}=$/.test(value) || toBase64(fromBase64(value)) !== value) throw new Error('Вставьте ключ из секретного чата');
            const current = this.get(room);
            if (current && current !== value) throw new Error('Для этого чата уже сохранён другой ключ');
            localStorage.setItem(this.prefix + room, value);
            this.keys.delete(room);
        }
        clear(room) {
            localStorage.removeItem(this.prefix + room);
            this.keys.delete(room);
        }
        key(room) {
            if (!this.keys.has(room)) {
                const value = this.get(room);
                if (!value) throw new Error('На устройстве нет ключа этого чата');
                this.keys.set(room, importMessageKey(fromBase64(value)));
            }
            return this.keys.get(room);
        }
        async unwrapBytes(room, id, envelope) {
            const device = await this.readDevice();
            let recipient = device && envelope.recipients?.find(entry => entry.id === device.id), privateKey=device?.privateKey;
            if(!recipient) for(const entry of envelope.recipients || []) if(entry.recovery===this.account){
                const record=await this.recoveryRecord(entry.id);
                if(record){recipient=entry;privateKey=record.privateKey;break;}
            }
            if (!recipient || !privateKey) throw new Error('Для этого устройства нет ключа сообщения');
            const sender=recipient.sender||envelope.sender;
            if(recipient.sender && sender.id!==device?.id && !this.verifiedDevices(room).some(key=>key.id===sender.id&&key.account===this.account)) throw new Error('Сверьте устройство, сохранившее ключ истории');
            const context = recipient.sender ? await this.recoveryWrapContext(room,id,sender.id,recipient.id,envelope) : wrapContext(room, id, sender.id, recipient.id);
            const key = await wrapKey(privateKey, await importPublicDevice(sender), context);
            return new Uint8Array(await decryptBytes(key, fromBase64(recipient.data), recipient.iv, context));
        }
        async unwrap(room, id, envelope) {
            const bytes = await this.unwrapBytes(room, id, envelope);
            try { return await importMessageKey(bytes); }
            finally { bytes.fill(0); }
        }
        async decrypt(room, id, kind, nonce, bytes, envelope) {
            const key = await (envelope?.version === 3 ? this.archiveKey(envelope.keyId) : envelope?.version === 2 ? this.unwrap(room, id, envelope) : this.key(room));
            const aad = envelope?.version === 3 && kind === 'attachment' ? archiveFileAAD(envelope.keyId, id) : messageAAD(room, id, kind);
            return decryptBytes(key, bytes, nonce, aad);
        }
        async sealWithKey(key, room, id, text, file, forwarded) {
            const bytes = file && fromBase64(file.base64);
            const metadata = file ? { name:file.name, type:file.type, size:bytes.length } : null;
            const sealed = await encryptBytes(key, utf8.encode(JSON.stringify({ text, file:metadata, forwarded })), messageAAD(room, id, 'message'));
            let attachment;
            if (file) {
                const encrypted = await encryptBytes(key, bytes, messageAAD(room, id, 'attachment'));
                sealed.fileIv = encrypted.iv;
                attachment = { name:'encrypted.bin', type:'application/octet-stream', base64:encrypted.data };
            }
            return { text:'', sealed, file:attachment };
        }
        async seal(room, id, text, file, forwarded) {
            return this.sealWithKey(await this.key(room), room, id, text, file, forwarded);
        }
        async checkDeviceKeys(keys) {
            if (!Array.isArray(keys) || keys.length > 18 || new Set(keys.map(key => key.id)).size !== keys.length) {
                throw new Error('Список устройств чата недействителен');
            }
            await Promise.all(keys.map(importPublicDevice));
        }
        async deviceRecipients(room, id, bytes, directory) {
            const device = await this.readDevice();
            const { sender, peer, keys } = directory;
            if (!device || sender.id !== device.id || sender.publicKey !== device.publicKey || peer === this.account ||
                keys.length > 18 || new Set(keys.map(key => key.id)).size !== keys.length ||
                !keys.some(key => key.id === device.id && key.account === this.account) ||
                !keys.some(key => key.account === peer) || keys.some(key => ![this.account, peer].includes(key.account))) {
                throw new Error('Список устройств чата недействителен');
            }
            const recipients = await Promise.all(keys.map(async recipient => {
                const context = wrapContext(room, id, sender.id, recipient.id);
                const key = await wrapKey(device.privateKey, await importPublicDevice(recipient), context);
                return { id:recipient.id, ...await encryptBytes(key, bytes, context), ...(recipient.kind==='recovery'?{recovery:recipient.account}:{}) };
            }));
            return { version:2, sender, recipients };
        }
        async sealForDevices(room, id, text, file, directory, forwarded) {
            const bytes = crypto.getRandomValues(new Uint8Array(32));
            try {
                const envelopes = await this.deviceRecipients(room, id, bytes, directory);
                const payload = await this.sealWithKey(await importMessageKey(bytes), room, id, text, file, forwarded);
                Object.assign(payload.sealed, envelopes);
                return payload;
            } finally { bytes.fill(0); }
        }
        async rewrapForDevices(room, id, envelope, directory) {
            const bytes = await this.unwrapBytes(room, id, envelope);
            try { return { ...envelope, ...await this.deviceRecipients(room, id, bytes, directory) }; }
            finally { bytes.fill(0); }
        }
        async openMessage(room, id, sealed) {
            const plain = await this.decrypt(room, id, 'message', sealed.iv, fromBase64(sealed.data), sealed);
            const opened = JSON.parse(decoded.decode(plain));
            if (typeof opened.text !== 'string' || opened.text.length > 4000 || (opened.file &&
                (typeof opened.file.name !== 'string' || typeof opened.file.type !== 'string' || !Number.isSafeInteger(opened.file.size)))) {
                throw new Error('Некорректное сообщение');
            }
            if (opened.file && !SAFE_MEDIA_MIME.test(opened.file.type)) {
                opened.file = { ...opened.file, type: 'application/octet-stream' };
            }
            return opened;
        }
        async readLegacyPending(room, id, sealed, file) {
            const opened = await this.openMessage(room, id, sealed);
            if (!file) return opened;
            const bytes = await this.decrypt(room, id, 'attachment', sealed.fileIv, fromBase64(file.base64));
            return { ...opened, file:{ ...opened.file, base64:toBase64(new Uint8Array(bytes)) } };
        }
        async openState(state) {
            const rooms = await Promise.all(state.rooms.map(async room => {
                if (!room.messages.some(message => message.sealed) && !room.restored) return room;
                if (room.restored) {
                    try {
                        const key = await this.archiveKey(room.archiveKey.id, room.archiveKey);
                        const draft = decoded.decode(await decryptBytes(key, fromBase64(room.archiveDraft.data), room.archiveDraft.iv,
                            utf8.encode('NotChat/archive-draft/' + room.archiveKey.id + '/' + room.id)));
                        if (draft.length > 4000) throw new Error('Некорректный черновик');
                        room = { ...room, archiveDraft:draft, archiveLocked:false };
                    } catch { room = { ...room, archiveDraft:undefined, archiveLocked:true }; }
                }
                const verified = new Map(this.verifiedDevices(room.id).map(key => [key.id, key.account]));
                const ownDevice = room.messages.some(message => message.sealed?.version === 2) ? await this.readDevice().catch(() => null) : null;
                const messages = await Promise.all(room.messages.map(async message => {
                    if (!message.sealed) return message;
                    try {
                        if (message.deleted) return { ...message, file:null };
                        if (message.sealed.version === 3) await this.archiveKey(message.sealed.keyId, room.archiveKey);
                        if (message.sealed.version === 2 && verified.get(message.sealed.sender?.id) !== message.author &&
                            !(message.author === this.account && ownDevice?.id === message.sealed.sender?.id)) {
                            return { ...message, text:'Секретное сообщение · сверьте ключи устройств', file:null, secretLocked:true };
                        }
                        const opened = await this.openMessage(room.id, message.id, message.sealed);
                        const forwarded = typeof opened.forwarded === 'string' ? opened.forwarded.slice(0, 80) : message.forwarded;
                        return { ...message, text:opened.text, forwarded, file:message.file && opened.file ? { ...opened.file, id:message.file.id } : null };
                    } catch {
                        return { ...message, text:message.sealed.version === 3 ? 'Личная копия · введите пароль истории' : 'Секретное сообщение · нужен ключ', file:null, secretLocked:true };
                    }
                }));
                const byId = new Map(messages.map(message => [message.id, message]));
                return { ...room, messages:messages.map(message => {
                    const source = byId.get(message.replyTo?.id);
                    return !source?.sealed || source.secretLocked || source.deleted ? message :
                        { ...message, replyTo:{ ...message.replyTo, text:source.text || source.file?.name || 'Вложение' } };
                }) };
            }));
            return { ...state, rooms };
        }
    }

    globalThis.NotChatSecrets = SecretChats;
})();
