/* UI-facing service boundary. A future remote service implements this API. */
(function(root) {
    'use strict';
    const { ChatStore, validateState, LIMITS, VERSION, uid } = root.NotChatLocal;
    const encode64 = bytes => { let value = ''; for (let i=0;i<bytes.length;i+=32768) value += String.fromCharCode(...bytes.subarray(i,i+32768)); return btoa(value); };
    const decode64 = value => {
        if(typeof value!=='string'||value.length%4!==0||/[^A-Za-z0-9+/=]/.test(value))throw new Error('Повреждён файл внутри резервной копии');
        const padding=value.indexOf('=');
        if(padding>=0&&(padding<value.length-2||/[^=]/.test(value.slice(padding))))throw new Error('Повреждён файл внутри резервной копии');
        const binary = atob(value), bytes = new Uint8Array(binary.length);
        for (let index=0;index<binary.length;index++) bytes[index]=binary.charCodeAt(index);
        return bytes;
    };
    const digest = async bytes => {
        if (!root.crypto?.subtle) throw new Error('Проверка резервной копии недоступна в этом браузере');
        return Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',bytes)), byte => byte.toString(16).padStart(2,'0')).join('');
    };
    function attachmentsOf(state) {
        const result = new Map();
        for (const room of state.rooms) for (const message of room.messages) if (message.file) {
            const previous = result.get(message.file.id);
            if (previous && (previous.size !== message.file.size || previous.type !== message.file.type)) throw new Error('Несогласованные данные вложения');
            result.set(message.file.id,message.file);
        }
        return result;
    }
    const summary = (state, files) => ({ account:state.account.username, rooms:state.rooms.length, messages:state.rooms.reduce((count,r) => count+r.messages.filter(m=>!m.deleted).length,0), files:files.length, bytes:files.reduce((count,f)=>count+f.blob.size,0) });
    function validateBackupState(state) {
        // A network snapshot combines live rooms and restored personal history.
        // The portable file's byte limit, not the local demo's item counts, bounds it.
        if (!state || typeof state !== 'object' || Array.isArray(state)) throw new Error('Некорректные или повреждённые данные NotChat');
        if (new Blob([JSON.stringify(state)]).size > LIMITS.backup) throw new Error('История превышает предел копии в 64 МБ');
        if (state.authors !== undefined && (!state.authors || typeof state.authors !== 'object' || Array.isArray(state.authors) ||
            !Object.entries(state.authors).every(([id,label]) => /^[a-zA-Z][a-zA-Z0-9_-]{0,95}$/.test(id) && typeof label === 'string' && !!label.trim() && label.length <= 80))) throw new Error('Некорректный список авторов копии');
        return validateState(state, { rooms:Infinity, messages:Infinity, unavailableReplies:true });
    }
    class BackupCodec {
        static async encode(state, getFile, options = {}) {
            const network = options.scope === 'network';
            (network ? validateBackupState : validateState)(state);
            const files = []; let total = 0;
            for (const metadata of attachmentsOf(state).values()) {
                const blob = await getFile(metadata.id);
                if (!blob || blob.size !== metadata.size) throw new Error('Не найдено вложение «' + metadata.name + '». Резервная копия не создана.');
                if ((total += blob.size) > LIMITS.backupFiles) throw new Error('В одной резервной копии — до 40 МБ вложений');
                const bytes = new Uint8Array(await blob.arrayBuffer());
                files.push({ id:metadata.id, type:metadata.type, size:bytes.length, sha256:await digest(bytes), data:encode64(bytes) });
            }
            const stateJSON = JSON.stringify(state);
            const pack = { format:'notchat-backup', formatVersion:network ? 2 : 1, ...(network ? { scope:'network' } : {}), appVersion:VERSION, createdAt:new Date().toISOString(), state, stateHash:await digest(new TextEncoder().encode(stateJSON)), files };
            const blob = new Blob([JSON.stringify(pack)],{type:'application/json'});
            if (blob.size > LIMITS.backup) throw new Error('Резервная копия превышает 64 МБ');
            return blob;
        }
        static async decode(file) {
            if (!file || file.size > LIMITS.backup) throw new Error('Выберите резервную копию NotChat размером до 64 МБ');
            let pack; try { pack = JSON.parse(await file.text()); } catch { throw new Error('Не удалось прочитать JSON резервной копии'); }
            let state, entries, legacy = false;
            const network = pack?.formatVersion === 2 && pack?.scope === 'network';
            if (pack?.format === 'notchat-backup' && (pack.formatVersion === 1 || network)) {
                state = (network ? validateBackupState : validateState)(pack.state); entries = pack.files;
                if (!Array.isArray(entries) || (!network && entries.length > LIMITS.messages)) throw new Error('Некорректный список вложений');
                if (await digest(new TextEncoder().encode(JSON.stringify(state))) !== pack.stateHash) throw new Error('История в резервной копии повреждена');
            } else if (pack?.schema === 1 && pack.version === '4.4.0') {
                state = validateState({ ...pack, schema:2, revision:0, datasetId:uid('data'), version:VERSION }); entries = []; legacy = true;
            } else throw new Error('Это не поддерживаемая резервная копия NotChat');
            const expected = attachmentsOf(state), seen = new Set(), files = []; let total = 0;
            if (entries.length !== expected.size) throw new Error(legacy && expected.size ? 'Экспорт 4.4.0 не содержит файлов. Для переноса этой истории нужна копия с вложениями.' : 'Количество вложений не совпадает с историей');
            for (const entry of entries) {
                if(!entry||typeof entry!=='object'||Array.isArray(entry))throw new Error('Некорректное вложение в резервной копии');
                const metadata = expected.get(entry.id);
                if (!metadata || seen.has(entry.id) || entry.size !== metadata.size || entry.type !== metadata.type || typeof entry.data !== 'string' || entry.data.length > Math.ceil(LIMITS.file/3)*4) throw new Error('Некорректное вложение в резервной копии');
                const bytes = decode64(entry.data);
                if (bytes.length !== metadata.size || (total+=bytes.length) > LIMITS.backupFiles || await digest(bytes) !== entry.sha256) throw new Error('Вложение «' + metadata.name + '» повреждено');
                seen.add(entry.id); files.push({id:entry.id,blob:new Blob([bytes],{type:metadata.type})});
            }
            if (seen.size !== expected.size) throw new Error(legacy ? 'Экспорт 4.4.0 не содержит файлов. Для переноса этой истории нужна копия с вложениями.' : 'В резервной копии отсутствуют вложения');
            return { state:structuredClone(state), files, summary:summary(state,files), legacy, scope:network ? 'network' : 'local', createdAt:pack.createdAt || null };
        }
    }
    class LocalChatService extends ChatStore {
        constructor(repository, clock) { super(repository,clock); this.mode = 'local'; this.capabilities = Object.freeze({ network:false, calls:false, maxFile:repository.fallback?LIMITS.fallbackFile:LIMITS.file, backup:true }); }
        setVisibleRoom(id) { this.visibleRoomId=id; }
        async sendAttachment(roomId, file, options = {}) {
            if (!(file instanceof Blob)) throw new Error('Выберите файл');
            if (file.size > this.capabilities.maxFile) throw new Error(this.backend.fallback ? 'В упрощённом хранилище — файлы до 1 МБ' : 'Размер файла превышает 8 МБ');
            const metadata = { id:uid('file'), name:String(file.name || 'Файл').slice(0,255), type:file.type || 'application/octet-stream', size:file.size };
            return this.send(roomId, options.caption || '', {file:metadata,blob:file,replyTo:options.replyTo});
        }
        async getAttachment(id) { const blob = await this.backend.getFile(id); if (!blob) throw new Error('Файл отсутствует в локальном хранилище'); return blob; }
        async createBackup() { await this.queue; return BackupCodec.encode(structuredClone(this.state),id=>this.backend.getFile(id)); }
        async inspectBackup(file) { return BackupCodec.decode(file); }
        async restoreBackup(pack) {
            // New IDs preserve all pre-restore blobs, so rollback remains possible.
            const state = structuredClone(pack.state), mapping = new Map(), files = [];
            for (const file of pack.files) { const id = uid('file'); mapping.set(file.id,id); files.push({id,blob:file.blob}); }
            for (const room of state.rooms) for (const message of room.messages) if (message.file) message.file.id = mapping.get(message.file.id);
            return this.replace(state,files,{keepPrevious:true});
        }
        async canUndoRestore() { return !!(await this.backend.rollback()); }
        async undoRestore() {
            const previous = await this.backend.rollback();
            if (!previous) throw new Error('Нет предыдущей версии данных');
            await this.replace(previous,[],{clearRollback:true});
        }
        onExternal(fn) { this.backend.onExternal?.(revision=> { if (!Number.isSafeInteger(revision) || revision > this.state.revision) fn(); }); }
        close() { this.backend.close?.(); }
    }
    async function createClient(options = {}) {
        if (options.mode && options.mode !== 'local') throw new Error('Сетевой транспорт пока не подключён');
        const repository = options.repository || await new root.NotChatLocal.BrowserRepository().open();
        const service = new LocalChatService(repository,options.clock); await service.init(); return service;
    }
    Object.assign(root.NotChatLocal,{BackupCodec,LocalChatService,createClient,attachmentsOf,validateBackupState});
    if (typeof module !== 'undefined' && module.exports) module.exports = {BackupCodec,LocalChatService,createClient,attachmentsOf,validateBackupState};
})(globalThis);
