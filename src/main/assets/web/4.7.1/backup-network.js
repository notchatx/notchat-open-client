(function (root) {
    'use strict';
    const { ProtectedBackupCodec, validateBackupState, attachmentsOf } = root.NotChatLocal;
    const mid = () => 'm_' + crypto.randomUUID();
    const bytes64 = value => Uint8Array.from(atob(value), c => c.charCodeAt(0));
    const fields = (value, names) => Object.fromEntries(names.filter(name => value[name] !== undefined).map(name => [name, structuredClone(value[name])]));
    class NetworkBackups {
        constructor(store, request) { this.store = store; this.request = request; }
        async create(password, report = () => {}) {
            const store = this.store;
            this.checkDraftConflicts();
            // Use the explicit snapshot even when a previous response advertised
            // the same revision. A full copy must not silently omit a confirmed send.
            if (!store.offline) await store.apply(await this.request('state'), true);
            this.checkDraftConflicts();
            const raw = structuredClone(store.rawState), outbox = structuredClone(store.outbox);
            for (const entry of outbox) if (!raw.rooms.some(room => room.id === entry.payload.roomId)) {
                const title=String(entry.roomTitle || 'Исходящие').slice(0,48);
                const room={id:entry.payload.roomId,title,subtitle:'Неотправленные сообщения',initials:Array.from(title)[0],kind:'group',favorite:false,bot:false,unread:0,pinnedId:null,messages:[]};
                if (entry.payload.sealed?.version===3) {
                    room.restored=true;room.archiveKey=await store.secrets.archiveDescriptor(entry.payload.sealed.keyId);
                    room.archiveDraft=await store.secrets.sealArchiveDraft(room.archiveKey.id,room.id,'');
                }
                raw.rooms.push(room);
            }
            const deleted = new Map();
            for (const room of raw.rooms) {
                const ids = new Set(room.messages.map(message => message.id));
                for (const entry of outbox.filter(entry => entry.payload.roomId === room.id && !ids.has(entry.id))) {
                    const message=store.pendingMessage(room,entry);
                    if (entry.payload.forward) {
                        const reference=entry.payload.forward,sourceRoom=raw.rooms.find(item=>item.id===reference.roomId);
                        const original=sourceRoom?.messages.find(item=>item.id===reference.messageId&&!item.deleted);
                        if (!original || original.sealed) throw new Error('Исходное сообщение для пересылки больше недоступно. Полная копия не создана');
                        message.text=original.text;message.file=original.file;
                        message.forwarded=original.forwarded || (original.author===store.owner?raw.account.name:raw.authors?.[original.author]) || 'Собеседник';
                    }
                    if (entry.payload.replyTo && !message.replyTo) message.replyTo={id:entry.payload.replyTo,unavailable:true};
                    room.messages.push(message);
                }
                for (const message of room.messages) {
                    deleted.set(message.id, !!message.deleted);
                    if (message.deleted && message.author !== store.owner && !room.restored) {
                        message.text = 'Сообщение удалено'; delete message.file; delete message.sealed;
                    }
                    // Own recoverable tombstones need their original body and file.
                    message.deleted = false;
                }
            }
            const opened = await store.secrets.openState(raw), contexts = new Map();
            const rooms = opened.rooms.map(room => {
                if (room.archiveLocked) throw new Error('Введите пароль восстановленной истории перед полной копией');
                const original = raw.rooms.find(value => value.id === room.id);
                const messages = room.messages.map(message => {
                    if (message.secretLocked) throw new Error('Не удалось открыть секретное сообщение. Введите пароль истории или проверьте ключи перед полной копией');
                    const value = fields(message, ['id','author','timestamp','text','likes','reactions','edited','system','event','replyTo','forwarded','file','importedSecret','importedPending']);
                    value.deleted = deleted.get(message.id);
                    if (message.sealed?.version !== 3 && message.sealed) value.importedSecret = true;
                    if (message.pending) value.importedPending = true;
                    if (value.file && !contexts.has(value.file.id)) contexts.set(value.file.id, { room:original, message:original.messages.find(item => item.id === message.id), file:value.file });
                    return value;
                });
                return { ...fields(room, ['id','title','subtitle','initials','favorite','avatar']), kind:room.archiveKind || room.kind,
                    bot:false, unread:0, pinnedId:messages.some(m => m.id === room.pinnedId && !m.deleted) ? room.pinnedId : null, messages };
            });
            const ids = new Set(rooms.map(room => room.id));
            const state = { schema:2, version:'4.7.1', revision:0, datasetId:raw.datasetId, updatedAt:Date.now(),
                account:{ ...fields(raw.account, ['id','name','username','bio','avatar','avatarTone']), isTest:false },
                settings:fields(raw.settings, ['theme','textSize','enterToSend','autoReplies']), authors:store.state.authors || {}, rooms,
                activeRoom:ids.has(store.state.activeRoom) ? store.state.activeRoom : 'saved',
                drafts:Object.fromEntries(Object.entries(store.state.drafts).filter(([id]) => ids.has(id))) };
            validateBackupState(state);
            let count = 0;
            return ProtectedBackupCodec.encode(state, async id => {
                const { room, message, file } = contexts.get(id);
                const queued = outbox.find(entry => entry.id === message.id)?.payload.file;
                let blob = queued ? new Blob([bytes64(queued.base64)], { type:queued.type }) : await store.cache?.getFile(store.owner, id);
                if (!blob) {
                    if (store.offline) throw new Error('Файл «' + file.name + '» не сохранён на устройстве. Подключитесь к сети для полной копии');
                    blob = await this.request('files/' + encodeURIComponent(id) + '?backup=1');
                }
                if (message.sealed?.fileIv) blob = new Blob([await store.secrets.decrypt(room.id, message.sealed.version === 3 ? id : message.id,
                    'attachment', message.sealed.fileIv, await blob.arrayBuffer(), message.sealed)], { type:file.type });
                report('Подготовлено вложений: ' + (++count) + ' из ' + contexts.size);
                return blob;
            }, password, { scope:'network' });
        }
        inspect(file, password) { return ProtectedBackupCodec.decode(file, password); }
        checkDraftConflicts() {
            if ([...this.store.dirtyArchiveDrafts.values()].some(value => value.conflict)) throw new Error('Выберите нужный черновик в личной копии перед продолжением');
        }
        checkQueue() {
            this.checkDraftConflicts();
            if (this.store.outbox.some(entry => this.store.room(entry.payload.roomId)?.restored)) throw new Error('Сначала отправьте или уберите исходящие сообщения из личных копий');
        }
        async restore(pack, password, { profile = true, report = () => {} } = {}) {
            const store = this.store;
            if (store.offline) throw new Error('Для восстановления подключитесь к сети');
            this.checkQueue(); await store.flushArchiveDrafts(); this.checkDraftConflicts();
            const source = validateBackupState(pack.state), expectedFiles = attachmentsOf(source), media = new Map(pack.files.map(file => [file.id, file.blob]));
            if (media.size !== expectedFiles.size || [...expectedFiles].some(([id, metadata]) => !(media.get(id) instanceof Blob) || media.get(id).size !== metadata.size)) throw new Error('В копии отсутствует вложение');
            const id = mid(), roomIds = new Map(source.rooms.map(room => [room.id, mid()]));
            const messageIds = new Map(source.rooms.flatMap(room => room.messages.map(message => [message.id, mid()])));
            const authorIds = new Map([[source.account.id, store.owner]]);
            const author = old => { if (!authorIds.has(old)) authorIds.set(old, 'copy_' + (authorIds.size - 1).toString(36)); return authorIds.get(old); };
            const authorName = old => (source.authors?.[old] || { alice:'Алиса', max:'Макс', system:'NotChat' }[old] || 'Собеседник').slice(0,80);
            const people = Object.entries(source.authors || {}).filter(([old]) => old !== source.account.id).map(([old,label]) => [author(old),label]);
            const descriptor = await store.secrets.createArchive(id, password), mappedFiles = new Map();
            let committed = false;
            const beforeView = { id, activeRoom:store.state.activeRoom, drafts:structuredClone(store.state.drafts) };
            try {
                const rooms = await Promise.all(source.rooms.map(async room => {
                    return { id:roomIds.get(room.id), kind:room.kind, title:room.title, subtitle:room.subtitle, favorite:room.favorite,
                        avatar:room.avatar || null, pinnedId:room.pinnedId ? messageIds.get(room.pinnedId) : null, authors:{},
                        draft:await store.secrets.sealArchiveDraft(id, roomIds.get(room.id), source.drafts[room.id] || '') };
                }));
                await store.command('backupBegin', { id, scope:'network', key:descriptor, previous:store.rawState.restoreInfo,
                    expected:{ rooms:rooms.length, messages:source.rooms.reduce((sum,room) => sum + room.messages.length,0), files:media.size, bytes:[...media.values()].reduce((sum,blob) => sum + blob.size,0), people:people.length },
                    activeRoom:roomIds.get(source.activeRoom), settings:source.settings,
                    ...(profile ? { profile:fields(source.account, ['name','bio','avatar','avatarTone']) } : {}) });
                for (let start=0;start<rooms.length;start+=50) {
                    await store.command('backupRooms',{id,rooms:rooms.slice(start,start+50)});
                    report('Подготовлено чатов: ' + Math.min(start+50,rooms.length) + ' из ' + rooms.length);
                }
                for (let start=0;start<people.length;start+=1000) await store.command('backupAuthors',{id,block:start/1000,people:Object.fromEntries(people.slice(start,start+1000))});
                let count = 0;
                for (const [old, blob] of media) {
                    const fileId = mid(), encrypted = await store.secrets.sealArchiveFile(id, fileId, new Uint8Array(await blob.arrayBuffer()));
                    await store.command('backupFile', { id, fileId, size:blob.size, base64:encrypted.data });
                    mappedFiles.set(old, { id:fileId, iv:encrypted.iv });
                    report('Сохранено вложений: ' + (++count) + ' из ' + media.size);
                }
                let messagesDone = 0;
                for (const room of source.rooms) {
                    for (let start = 0; start < room.messages.length; start += 50) {
                        const messages = await Promise.all(room.messages.slice(start,start + 50).map(async message => {
                            const targetId = messageIds.get(message.id), attached = message.file && mappedFiles.get(message.file.id);
                            const value = { id:targetId, author:author(message.author), timestamp:message.timestamp, deleted:!!message.deleted, edited:!!message.edited, system:!!message.system,
                                likes:message.likes.map(author), reactions:Object.fromEntries(Object.entries(message.reactions || {}).map(([old,reaction]) => [author(old),reaction])) };
                            if (message.author !== source.account.id) value.authorLabel = authorName(message.author);
                            if (message.system) Object.assign(value, fields(message, ['text','event']));
                            else {
                                value.sealed = await store.secrets.sealArchiveMessage(roomIds.get(room.id), targetId, message.text, message.file ? fields(message.file, ['name','type','size']) : null, id, message.forwarded);
                                if (attached) { value.file = { id:attached.id }; value.sealed.fileIv = attached.iv; }
                                if (message.importedSecret || message.sealed) value.importedSecret = true;
                                if (message.importedPending) value.importedPending = true;
                            }
                            if (message.replyTo) value.replyTo = message.replyTo.unavailable ? {id:message.replyTo.id,unavailable:true} : { id:messageIds.get(message.replyTo.id), author:author(message.replyTo.author) };
                            return value;
                        }));
                        await store.command('backupPart', { id, roomId:roomIds.get(room.id), messages });
                        messagesDone += messages.length; report('Восстановлено сообщений: ' + messagesDone);
                    }
                }
                await store.cache?.restoreView(store.owner, beforeView);
                const result = await store.command('backupCommit', { id }); committed = true;
                store.select(result.activeRoom); this.resetArchiveDrafts(); store.notify();
            } catch (error) {
                // A timed-out commit may have succeeded. Inspect authoritative state before cleanup.
                const latest = await this.request('state').catch(() => null);
                if (latest?.restoreInfo?.id === id) {
                    committed = true; await store.apply(latest, true); store.select(roomIds.get(source.activeRoom)); this.resetArchiveDrafts(); store.notify();
                } else {
                    if (latest) await store.command('backupAbort', { id }).catch(error => { if (error.status !== 404) throw error; }).then(() => store.secrets.clearArchive(id)).catch(() => {});
                    throw error;
                }
            }
            return committed;
        }
        resetArchiveDrafts() {
            for (const room of this.store.state.rooms) if (room.restored && typeof room.archiveDraft === 'string') this.store.state.drafts[room.id] = room.archiveDraft;
        }
        canUndo() {
            this.undoBaseline = this.store.rawState.restoreInfo && structuredClone(this.store.rawState.restoreInfo);
            return !!this.undoBaseline?.canUndo;
        }
        async undo() {
            this.checkQueue(); await this.store.flushArchiveDrafts(); this.checkDraftConflicts();
            const expected = this.undoBaseline;
            if (!expected?.canUndo) throw new Error('Нет данных до восстановления');
            const view = await this.store.cache?.restoreView(this.store.owner);
            const result = await this.store.command('backupUndo', { id:expected.id, version:expected.version });
            this.resetArchiveDrafts();
            if (view?.id === expected.id) {
                for (const [room,draft] of Object.entries(view.drafts)) if (this.store.room(room)) this.store.state.drafts[room] = draft;
                this.store.select(this.store.room(view.activeRoom) ? view.activeRoom : result.activeRoom);
            } else this.store.select(this.store.room(result.activeRoom) ? result.activeRoom : 'saved');
            if (!this.store.outbox.some(entry=>entry.payload.sealed?.version===3&&entry.payload.sealed.keyId===result.removedKey)) await this.store.secrets.clearArchive(result.removedKey);
            this.store.notify();
        }
    }
    root.NotChatLocal.NetworkBackups = NetworkBackups;
})(globalThis);
