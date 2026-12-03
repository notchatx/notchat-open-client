/* Portable protected backups. UI and online restoration are wired separately. */
(function (root) {
    'use strict';
    const { BackupCodec, LIMITS } = root.NotChatLocal;
    const utf8 = new TextEncoder();
    const magic = utf8.encode('NOTCHAT-BACKUP\0');
    const headerSize = magic.length + 1 + 4 + 16 + 12 + 4;
    const overhead = headerSize + 16;
    // WebCrypto PBKDF2 is available in the Android WebView as well as Chrome.
    // Work factor: https://cheatsheetseries.owasp.org/cheatsheets/Password_Storage_Cheat_Sheet.html
    const iterations = 600000;
    const problem = (message, code = 'BACKUP_FORMAT') => Object.assign(new Error(message), { code });
    function passwordBytes(password) {
        if (typeof password !== 'string' || Array.from(password).length < 12 || password.length > 256) {
            throw problem('Пароль копии — от 12 до 256 символов', 'BACKUP_PASSWORD');
        }
        return utf8.encode(password);
    }
    async function keyFor(password, salt) {
        if (!root.crypto?.subtle) throw problem('Шифрование копии недоступно в этом браузере');
        const bytes = passwordBytes(password);
        try {
            const material = await crypto.subtle.importKey('raw', bytes, 'PBKDF2', false, ['deriveKey']);
            return await crypto.subtle.deriveKey({ name:'PBKDF2', hash:'SHA-256', salt, iterations }, material,
                { name:'AES-GCM', length:256 }, false, ['encrypt','decrypt']);
        } finally { bytes.fill(0); }
    }
    function parseHeader(bytes, size) {
        if (bytes.length !== headerSize || size < overhead || size > LIMITS.backup + overhead ||
            !magic.every((byte, index) => byte === bytes[index]) || bytes[magic.length] !== 1) {
            throw problem('Некорректная или неподдерживаемая защищённая копия');
        }
        const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
        if (view.getUint32(magic.length + 1) !== iterations || view.getUint32(headerSize - 4) !== size - headerSize) {
            throw problem('Некорректные параметры защищённой копии');
        }
        const saltAt = magic.length + 5;
        return { salt:bytes.slice(saltAt, saltAt + 16), iv:bytes.slice(saltAt + 16, saltAt + 28) };
    }
    class ProtectedBackupCodec {
        static async protected(file) {
            if (!(file instanceof Blob)) throw problem('Выберите файл резервной копии NotChat');
            const start = new Uint8Array(await file.slice(0, magic.length).arrayBuffer());
            return start.length === magic.length && magic.every((byte, index) => byte === start[index]);
        }
        static async encode(state, getFile, password, options = {}) {
            // Reject a bad password before loading all attachments.
            passwordBytes(password).fill(0);
            const inner = await BackupCodec.encode(state, getFile, options);
            const header = new Uint8Array(headerSize), view = new DataView(header.buffer);
            header.set(magic); header[magic.length] = 1;
            view.setUint32(magic.length + 1, iterations);
            const saltAt = magic.length + 5;
            header.set(crypto.getRandomValues(new Uint8Array(16)), saltAt);
            header.set(crypto.getRandomValues(new Uint8Array(12)), saltAt + 16);
            view.setUint32(headerSize - 4, inner.size + 16);
            const { salt, iv } = parseHeader(header, inner.size + overhead);
            const key = await keyFor(password, salt);
            const bytes = new Uint8Array(await inner.arrayBuffer());
            try {
                const cipher = await crypto.subtle.encrypt({ name:'AES-GCM', iv, additionalData:header, tagLength:128 }, key, bytes);
                return new Blob([header, cipher], { type:'application/x-notchat-backup' });
            } finally { bytes.fill(0); }
        }
        static async decode(file, password) {
            if (!await this.protected(file)) return BackupCodec.decode(file);
            const header = new Uint8Array(await file.slice(0, headerSize).arrayBuffer());
            const { salt, iv } = parseHeader(header, file.size);
            if (password === undefined || password === null || password === '') {
                throw problem('Введите пароль резервной копии', 'BACKUP_PASSWORD_REQUIRED');
            }
            const key = await keyFor(password, salt);
            let bytes;
            try {
                bytes = new Uint8Array(await crypto.subtle.decrypt({ name:'AES-GCM', iv, additionalData:header, tagLength:128 },
                    key, await file.slice(headerSize).arrayBuffer()));
            } catch {
                throw problem('Неверный пароль или резервная копия повреждена', 'BACKUP_UNLOCK_FAILED');
            }
            try {
                const pack = await BackupCodec.decode(new Blob([bytes], { type:'application/json' }));
                return { ...pack, protected:true };
            } finally { bytes.fill(0); }
        }
    }
    root.NotChatLocal.ProtectedBackupCodec = ProtectedBackupCodec;
    if (typeof module !== 'undefined' && module.exports) module.exports = { ProtectedBackupCodec };
})(globalThis);
