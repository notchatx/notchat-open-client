/* NotChat 0.1.0 Public Beta Local. No requests to external services. */
(function (root) {
    'use strict';
    const VERSION = '0.1.0-beta';
    const REACTIONS = Object.freeze(['👍', '👎', '❤️', '🔥', '😂', '👏', '😢', '💩']);
    const AVATAR_TONES = Object.freeze(['black', 'graphite', 'silver', 'white', 'blue', 'ice']);
    function reactionsOf(message) {
        const reactions = { ...message.reactions };
        for (const account of message.likes || []) if (!Object.hasOwn(reactions, account)) reactions[account] = '❤️';
        return reactions;
    }
    const LIMITS = Object.freeze({ file: 8 * 1024 * 1024, fallbackFile: 1024 * 1024, backup: 64 * 1024 * 1024, backupFiles: 40 * 1024 * 1024, messages: 10000, rooms: 200 });
    const clone = value => structuredClone(value);
    const UNCHANGED = Symbol('unchanged');
    const firstCharacter = value => Array.from(String(value).trim())[0] || '';
    let sequence = 0;
    const uid = prefix => prefix + '_' + (root.crypto?.randomUUID?.() || Date.now().toString(36) + '_' + ++sequence);
    const cleanText = (value, max = 4000) => {
        const text = String(value ?? '').trim();
        if (!text) throw new Error('Введите текст');
        if (text.length > max) throw new Error(`Максимум ${max} символов`);
        return text;
    };
    function initialState(now = Date.now()) {
        const ago = minutes => now - minutes * 60000;
        const message = (id, author, text, minutes, extra = {}) => ({ id, author, text, timestamp: ago(minutes), likes: [], ...extra });
        return {
            schema: 2, version: VERSION, revision: 0, datasetId: uid('data'), updatedAt: now,
            account: { id: 'local_user', name: 'Пользователь', username: 'demo_user', bio: 'Тестовый профиль NotChat', isTest: true },
            settings: { theme: 'dark', autoReplies: true, enterToSend: true, textSize: 15 },
            activeRoom: 'alice', drafts: {},
            rooms: [
                { id: 'alice', title: 'Алиса', subtitle: 'Демо-собеседник', kind: 'personal', initials: 'А', favorite: false, unread: 0, bot: true, pinnedId: 'alice_1',
                    messages: [
                        message('alice_1', 'alice', 'Место для нашей компании. Этот чат — демонстрация: мои ответы создаются на устройстве.', 22),
                        message('alice_2', 'local_user', 'Хочу, чтобы важное не терялось среди сообщений.', 20),
                        message('alice_3', 'alice', 'Закрепим главное. А фото, ссылки и идеи можно оставить в Избранном — под рукой, когда понадобятся.', 19),
                        message('alice_4', 'alice', 'Попробуй ответить на эту реплику или прикрепить фото. Переписка и файлы сохранятся на устройстве.', 2)
                    ] },
                { id: 'lab', title: 'Лаборатория NotChat', subtitle: 'Тестовая группа · 3 участника', kind: 'group', initials: 'N', favorite: true, unread: 2, bot: true, pinnedId: null,
                    messages: [
                        message('lab_1', 'system', 'Тестовая группа для проверки новой версии', 80, { system: true }),
                        message('lab_2', 'alice', 'В этой версии есть поиск по переписке, ответы, редактирование, закрепления и локальные файлы.', 60),
                        message('lab_3', 'max', 'А ещё можно менять тему и сохранять черновик отдельно для каждого чата.', 12)
                    ] },
                { id: 'saved', title: 'Избранное', subtitle: 'Личные заметки', kind: 'saved', initials: '', favorite: true, unread: 0, bot: false, pinnedId: null,
                    messages: [message('saved_1', 'local_user', 'Место для заметок, ссылок и файлов. Чтобы быстро открыть поиск, нажми Ctrl + K.', 110)] },
                { id: 'updates', title: 'Что нового', subtitle: 'Демо-канал NotChat', kind: 'channel', initials: 'N', favorite: false, unread: 0, bot: false, pinnedId: null,
                    messages: [message('updates_1', 'system', 'NotChat 0.1.0 Public Beta\n\nДымчатое стекло, спокойные чёрно-белые поверхности и фирменный голубой. Удобная переписка на компьютере и телефоне.\n\nСохранены поиск, ответы, фотографии, файлы и резервные копии. Эта сборка работает локально: сообщения другим устройствам пока не отправляются.', 45)] }
            ]
        };
    }
    const validId = value => typeof value === 'string' && /^[a-zA-Z][a-zA-Z0-9_-]{0,95}$/.test(value) && !['constructor', 'prototype'].includes(value);
    const validTextSize = value => Number.isInteger(value) && value >= 12 && value <= 24;
    const safeImageDataUrl = value => typeof value === 'string' && /^data:image\/(?:png|jpeg|webp);base64,[A-Za-z0-9+/=]+$/.test(value) && value.length <= 8 * 1024 * 1024 ? value : null;
    function validateState(state, counts = LIMITS) {
        const fail = () => { throw new Error('Некорректные или повреждённые данные NotChat'); };
        const text = (value, max) => typeof value === 'string' && value.length <= max;
        const number = value => Number.isSafeInteger(value) && value >= 0;
        if (!state || state.schema !== 2 || !number(state.revision) || !validId(state.datasetId) || !number(state.updatedAt)) fail();
        const a = state.account, p = state.settings;
        if (!a || !validId(a.id) || !text(a.name, 40) || !a.name.trim() || !text(a.username,32) || !/^[a-z0-9_]{3,32}$/.test(a.username) || !text(a.bio, 160) || typeof a.isTest !== 'boolean') fail();
        if (a.avatarTone !== undefined && a.avatarTone !== null && !AVATAR_TONES.includes(a.avatarTone)) fail();
        if (a.avatar !== undefined && a.avatar !== null && !safeImageDataUrl(a.avatar)) fail();
        if (!p || !['light', 'dark'].includes(p.theme) || !validTextSize(p.textSize) || typeof p.autoReplies !== 'boolean' || typeof p.enterToSend !== 'boolean') fail();
        if (!Array.isArray(state.rooms) || state.rooms.length < 1 || state.rooms.length > counts.rooms || !state.drafts || typeof state.drafts !== 'object' || Array.isArray(state.drafts)) fail();
        const roomIds = new Set(), messageIds = new Set(); let count = 0;
        for (const room of state.rooms) {
            if (!room || typeof room!=='object' || !validId(room.id) || roomIds.has(room.id) || !text(room.title,48) || !room.title.trim() || !text(room.subtitle,160) || !text(room.initials,8) || !['personal','group','saved','channel'].includes(room.kind) || typeof room.favorite !== 'boolean' || typeof room.bot !== 'boolean' || !number(room.unread) || !Array.isArray(room.messages)) fail();
            if (room.avatar !== undefined && room.avatar !== null && !safeImageDataUrl(room.avatar)) fail();
            roomIds.add(room.id); const localIds = new Set(room.messages.map(m => m?.id));
            for (const m of room.messages) {
                if (++count > counts.messages || !m || typeof m!=='object' || !validId(m.id) || messageIds.has(m.id) || !validId(m.author) || !text(m.text,4000) || !number(m.timestamp) || !Array.isArray(m.likes) || m.likes.length > 100 || !m.likes.every(validId) || new Set(m.likes).size !== m.likes.length) fail();
                if (m.reactions !== undefined && (!m.reactions || typeof m.reactions !== 'object' || Array.isArray(m.reactions) || Object.keys(m.reactions).length > 100 || !Object.entries(m.reactions).every(([account, reaction]) => validId(account) && REACTIONS.includes(reaction)))) fail();
                for (const key of ['deleted','edited','demo','system']) if (key in m && typeof m[key] !== 'boolean') fail();
                if ('event' in m && (!m.system || !m.event || typeof m.event !== 'object' || Array.isArray(m.event) ||
                    !['member_joined','member_added'].includes(m.event.type) || !text(m.event.name,40) || !m.event.name.trim())) fail();
                if (m.replyTo) {
                    if (!validId(m.replyTo.id)) fail();
                    if (!(counts.unavailableReplies && m.replyTo.unavailable === true) &&
                        (!localIds.has(m.replyTo.id) || !validId(m.replyTo.author) || !text(m.replyTo.text,4000))) fail();
                }
                if (m.file && (!validId(m.file.id) || !text(m.file.name,255) || !m.file.name || !text(m.file.type,120) || !number(m.file.size) || m.file.size > LIMITS.file)) fail();
                messageIds.add(m.id);
            }
            if (room.pinnedId !== null && !room.messages.some(m => m.id === room.pinnedId && !m.deleted)) fail();
        }
        if (!roomIds.has(state.activeRoom) || !roomIds.has('saved')) fail();
        for (const [id, draft] of Object.entries(state.drafts)) if (!roomIds.has(id) || !text(draft,4000)) fail();
        return state;
    }
    function demoReply(text, name) {
        const query = text.toLocaleLowerCase('ru');
        if (/привет|здравств|hello/.test(query)) return `Привет, ${name}. Это локальный демо-ответ. Можно проверить переписку даже без интернета.`;
        if (/умеешь|возможност|помощ|help/.test(query)) return 'Попробуй ответить на сообщение, изменить свой текст, поставить реакцию или закрепить важную реплику. Поиск вверху ищет по текущему чату.';
        if (/файл|фото|картин|вложен/.test(query)) return 'Прикрепи файл кнопкой со скрепкой или перетащи его в переписку. Он сохранится только в этом браузере.';
        if (/сервер|интернет|оффлайн/.test(query)) return 'Сервер сейчас не используется. Переписка, черновики и настройки сохраняются локально. Отправки реальным людям в этом режиме нет.';
        if (/спасибо/.test(query)) return 'Пожалуйста. Можно продолжать тестирование — я отвечаю автоматически, внутри браузера.';
        return 'Сообщение сохранено на устройстве. Это автоматический демо-ответ, чтобы можно было проверить поведение чата.';
    }
    class ChatStore {
        constructor(backend, clock = () => Date.now()) { this.backend = backend; this.clock = clock; this.state = null; this.queue = Promise.resolve(); this.listeners = new Set(); this.generation = 0; this.visibleRoomId = null; }
        async init() {
            const saved = await this.backend.load();
            this.state = validateState(saved || initialState(this.clock()));
            if (!saved) {
                this.state.revision=1;
                try{await this.backend.commit(this.state,[],0);}
                catch(error){if(error.code!=='STALE')throw error;const current=await this.backend.load();if(!current)throw error;this.state=validateState(current);}
            }
            this.visibleRoomId = this.state.activeRoom;
            return this.state;
        }
        subscribe(fn) { this.listeners.add(fn); return () => this.listeners.delete(fn); }
        notify(change) { for (const listener of this.listeners) { try { listener(this.state,change); } catch {} } }
        room(id) { return this.state.rooms.find(room => room.id === id); }
        change(mutator, files = [], detail) {
            const task = this.queue.then(async () => {
                const next = clone(this.state);
                const result = mutator(next);
                if(result===UNCHANGED)return;
                next.updatedAt = this.clock();
                next.version = VERSION;
                next.revision = this.state.revision + 1;
                validateState(next);
                await this.backend.commit(next, files, this.state.revision);
                this.state = next;
                this.notify(detail);
                return clone(result);
            });
            this.queue = task.catch(() => {});
            return task;
        }
        replace(state, files, options = {}) {
            const task = this.queue.then(async () => {
                const next = validateState(clone(state));
                next.version = VERSION; next.datasetId = uid('data'); next.revision = this.state.revision + 1; next.updatedAt = this.clock();
                await this.backend.commit(next, files, this.state.revision, options);
                this.state = next; this.generation++; this.visibleRoomId = next.activeRoom; this.notify();
            });
            this.queue = task.catch(() => {}); return task;
        }
        select(id) { const previous=this.visibleRoomId;this.visibleRoomId=id;return this.change(s=>{const room=s.rooms.find(r=>r.id===id);if(!room)throw new Error('Чат не найден');if(s.activeRoom===id&&room.unread===0)return UNCHANGED;s.activeRoom=id;room.unread=0;}).catch(error=>{if(this.visibleRoomId===id)this.visibleRoomId=previous;throw error;}); }
        draft(id, text) { return this.change(s => { if (!s.rooms.some(r => r.id === id)) throw new Error('Чат не найден'); const draft=String(text).slice(0,4000);if((s.drafts[id]||'')===draft)return UNCHANGED;s.drafts[id]=draft; },[],{type:'draft',roomId:id}); }
        send(id, text, options = {}) {
            return this.change(s => {
                const room = s.rooms.find(r => r.id === id);
                if (!room || room.kind === 'channel') throw new Error('В этот чат нельзя отправлять сообщения');
                if(s.rooms.reduce((count,r)=>count+r.messages.length,0)>=LIMITS.messages)throw new Error('В локальной версии — до 10 000 сообщений. Скачайте резервную копию истории.');
                const body = options.file ? String(text || '').trim().slice(0, 4000) : cleanText(text);
                const reply = options.replyTo && room.messages.find(m => m.id === options.replyTo && !m.deleted);
                const message = { id: uid('m'), author: s.account.id, text: body, timestamp: this.clock(), likes: [],
                    ...(reply ? { replyTo: { id: reply.id, text: reply.text || reply.file?.name || 'Вложение', author: reply.author } } : {}),
                    ...(options.file ? { file: clone(options.file) } : {}) };
                room.messages.push(message); delete s.drafts[id];
                return clone(message);
            }, options.blob ? [{ id: options.file.id, blob: options.blob }] : []);
        }
        receiveDemo(id, text) {
            return this.change(s => {
                const room = s.rooms.find(r => r.id === id);
                if (!room?.bot || !s.settings.autoReplies) return null;
                if(s.rooms.reduce((count,r)=>count+r.messages.length,0)>=LIMITS.messages)return UNCHANGED;
                const message = { id: uid('demo'), author: 'alice', text: demoReply(text, s.account.name), timestamp: this.clock(), likes: [], demo: true };
                room.messages.push(message);
                if (this.visibleRoomId !== id) room.unread++;
                return clone(message);
            });
        }
        edit(roomId, messageId, text) {
            const body = cleanText(text);
            return this.change(s => {
                const m = s.rooms.find(r => r.id === roomId)?.messages.find(m => m.id === messageId && !m.deleted);
                if (!m || m.author !== s.account.id || m.file) throw new Error('Можно изменить только своё текстовое сообщение');
                m.text = body; m.edited = true;
            });
        }
        remove(roomId, messageId) {
            return this.change(s => {
                const room = s.rooms.find(r => r.id === roomId), m = room?.messages.find(m => m.id === messageId);
                if (!m || m.author !== s.account.id) throw new Error('Можно удалить только своё сообщение');
                m.deleted = true;
                if (room.pinnedId === messageId) room.pinnedId = null;
            });
        }
        restore(roomId, messageId) { return this.change(s => { const m = s.rooms.find(r => r.id === roomId)?.messages.find(m => m.id === messageId); if (m?.author === s.account.id) m.deleted = false; }); }
        react(roomId, messageId, reaction = '❤️') { return this.change(s => {
            if (!REACTIONS.includes(reaction)) throw new Error('Неизвестная реакция');
            const m = s.rooms.find(r => r.id === roomId)?.messages.find(m => m.id === messageId && !m.deleted); if (!m) return;
            const reactions = reactionsOf(m);
            if (reactions[s.account.id] === reaction) delete reactions[s.account.id];
            else reactions[s.account.id] = reaction;
            m.reactions = reactions;
            m.likes = Object.keys(reactions).filter(account => reactions[account] === '❤️');
        }); }
        pin(roomId, messageId) { return this.change(s => { const room = s.rooms.find(r => r.id === roomId); if (room && (!messageId || room.messages.some(m => m.id === messageId && !m.deleted))) room.pinnedId = messageId; }); }
        favorite(id) { return this.change(s => { const room = s.rooms.find(r => r.id === id); if (room && room.kind !== 'saved') room.favorite = !room.favorite; }); }
        create(title, kind = 'personal', bot = true) {
            const name = cleanText(title, 48);
            if (!['personal', 'group'].includes(kind)) throw new Error('Неизвестный тип чата');
            return this.change(s => {
                if (s.rooms.length >= LIMITS.rooms) throw new Error('В локальной версии — до 200 чатов');
                const id = uid('room');
                s.rooms.unshift({ id, title: name, subtitle: kind === 'group' ? 'Локальная тестовая группа' : 'Локальный контакт', kind, initials: firstCharacter(name).toUpperCase(), favorite: false, unread: 0, bot: !!bot, pinnedId: null, messages: [] });
                s.activeRoom = id;
                return id;
            });
        }
        avatarTone(tone) {
            return this.change(s => {
                if (tone !== null && !AVATAR_TONES.includes(tone)) throw new Error('Выберите цвет аватара');
                s.account.avatarTone = tone;
            });
        }
        profile(name, username, bio) {
            const displayName = cleanText(name, 40), handle = String(username).trim().replace(/^@/, '').toLowerCase();
            if (!/^[a-z0-9_]{3,32}$/.test(handle)) throw new Error('Имя пользователя: 3–32 латинские буквы, цифры или подчёркивания');
            return this.change(s => Object.assign(s.account, { name: displayName, username: handle, bio: String(bio || '').trim().slice(0, 160) }));
        }
        updateRoom(id, values) {
            return this.change(s => {
                const room = s.rooms.find(r => r.id === id);
                if (!room || !['personal','group'].includes(room.kind)) throw new Error('Этот чат нельзя изменять');
                room.title = cleanText(values.title,48); room.initials = firstCharacter(room.title).toUpperCase();
                room.subtitle = String(values.subtitle || '').trim().slice(0,120); room.bot = !!values.bot;
            });
        }
        preferences(profile, settings) {
            const name = cleanText(profile.name,40), username = String(profile.username).trim().replace(/^@/,'').toLowerCase();
            if (!/^[a-z0-9_]{3,32}$/.test(username)) throw new Error('Имя пользователя: 3–32 латинские буквы, цифры или подчёркивания');
            return this.change(s => {
                Object.assign(s.account, { name, username, bio: String(profile.bio || '').trim().slice(0,160) });
                for (const key of ['theme','autoReplies','enterToSend','textSize']) if (key in settings) s.settings[key] = settings[key];
            });
        }
        settings(values) { return this.change(s => {
            if ('theme' in values && !['light', 'dark'].includes(values.theme)) throw new Error('Неизвестная тема');
            if ('textSize' in values && !validTextSize(values.textSize)) throw new Error('Некорректный размер текста');
            for (const key of ['autoReplies', 'enterToSend']) if (key in values && typeof values[key] !== 'boolean') throw new Error('Некорректная настройка');
            for (const key of ['theme', 'autoReplies', 'enterToSend', 'textSize']) if (key in values) s.settings[key] = values[key];
        }); }
        list(query = '', filter = 'all') {
            const needle = query.trim().toLocaleLowerCase('ru');
            return this.state.rooms.filter(r => (!needle || (r.title + ' ' + r.messages.filter(m => !m.deleted).map(m => m.text).join(' ')).toLocaleLowerCase('ru').includes(needle)) && (filter !== 'unread' || r.unread > 0) && (filter !== 'favorites' || r.favorite))
                .sort((a, b) => Number(b.favorite) - Number(a.favorite) || (b.messages.at(-1)?.timestamp || 0) - (a.messages.at(-1)?.timestamp || 0));
        }
    }

    const LANG_KEY = 'notchat:lang';
    const DICT = {
        ru: {
            welcomeTitle: 'Добро пожаловать',
            welcomeSub: 'Приватный и анонимный мессенджер',
            welcomeContinue: 'Продолжить',
            authTitleLogin: 'Вход',
            authTitleRegister: 'Регистрация',
            authTitleAnonReg: 'Анонимный аккаунт',
            authTitleCloudPass: 'Облачный пароль',
            authTitleYourName: 'Ваше имя',
            authSubSms: 'Код из SMS',
            authSubAnon: 'Без номера телефона · @username и пароль или секретный ключ',
            authPhonePh: '+7 999 000-00-00',
            authCodePh: '••••••',
            authCloudPassPh: 'Облачный пароль',
            authFirstNamePh: 'Имя',
            authLastNamePh: 'Фамилия (необязательно)',
            authAnonNickPh: 'Псевдоним (необязательно)',
            authUsernamePh: '@username',
            authPassOrKeyPh: 'Пароль или секретный ключ (от 10 симв.)',
            authNext: 'Далее',
            authSignIn: 'Войти',
            authContinue: 'Продолжить',
            authChange: 'Изменить',
            authBack: 'Назад',
            authSmsResend: 'Отправить снова',
            authSmsWait: 'Повторить ({s} с)',
            authCreateAccount: 'Создать аккаунт',
            authHaveAccount: 'Уже есть аккаунт',
            authAnonSwitch: 'Анонимный вход · @username и ключ',
            authPhoneSwitch: 'Войти по номеру телефона (SMS)',
            authGenKey: 'Сгенерировать ключ',
            authCopyKey: 'Копировать',
            authCopied: 'Скопировано',
            authShowKey: 'Показать',
            authHideKey: 'Скрыть',
            authKeyWarn: 'Сохраните ключ в надёжном месте — без привязки телефона восстановить доступ невозможно.',
            authTermsPrefix: 'Принимаю',
            authTermsLink: 'Пользовательское соглашение',
            authAnd: 'и',
            authPrivacyLink: 'Политику ПДн',
            authPiiPrefix: 'Даю',
            authPiiLink: 'Согласие на обработку ПДн',
            callRelayLabel: 'Скрывать IP в звонках (сервер NotChat)',
            callRelaySub: 'Весь трафик звонка идёт через ретранслятор NotChat с шифрованием DTLS-SRTP',
            langSaved: 'Язык изменён на русский',
            anonBadgeShort: 'Анонимный режим'
        },
        en: {
            welcomeTitle: 'Welcome',
            welcomeSub: 'Private & anonymous messenger',
            welcomeContinue: 'Continue',
            authTitleLogin: 'Sign in',
            authTitleRegister: 'Create account',
            authTitleAnonReg: 'Anonymous account',
            authTitleCloudPass: 'Cloud password',
            authTitleYourName: 'Your name',
            authSubSms: 'SMS verification code',
            authSubAnon: 'No phone required · @username + password or secret access key',
            authPhonePh: '+1 555 000-0000',
            authCodePh: '••••••',
            authCloudPassPh: 'Cloud password',
            authFirstNamePh: 'First name',
            authLastNamePh: 'Last name (optional)',
            authAnonNickPh: 'Nickname (optional)',
            authUsernamePh: '@username',
            authPassOrKeyPh: 'Password or secret key (10+ chars)',
            authNext: 'Next',
            authSignIn: 'Sign in',
            authContinue: 'Continue',
            authChange: 'Change',
            authBack: 'Back',
            authSmsResend: 'Resend code',
            authSmsWait: 'Resend ({s} s)',
            authCreateAccount: 'Create anonymous account',
            authHaveAccount: 'Already have an account',
            authAnonSwitch: 'Anonymous sign-in · @username & key',
            authPhoneSwitch: 'Sign in with phone (SMS)',
            authGenKey: 'Generate key',
            authCopyKey: 'Copy',
            authCopied: 'Copied',
            authShowKey: 'Show',
            authHideKey: 'Hide',
            authKeyWarn: 'Save this key safely — accounts without a linked phone cannot recover lost credentials.',
            authTermsPrefix: 'I accept the',
            authTermsLink: 'Terms of Service',
            authAnd: 'and',
            authPrivacyLink: 'Privacy Policy',
            authPiiPrefix: 'I grant',
            authPiiLink: 'Personal Data Consent',
            callRelayLabel: 'Hide IP in calls (NotChat relay)',
            callRelaySub: 'All call media is routed through NotChat TURN/TURNS relay with DTLS-SRTP',
            langSaved: 'Language switched to English',
            anonBadgeShort: 'Anonymous mode'
        }
    };

    const RU_EN_EXACT = {
        'Главная навигация': 'Main navigation',
        'Чаты': 'Chats',
        'Избранное': 'Saved Messages',
        'Контакты': 'Contacts',
        'Сменить тему': 'Toggle theme',
        'Включить светлую тему': 'Switch to light theme',
        'Включить тёмную тему': 'Switch to dark theme',
        'Настройки': 'Settings',
        'Тестовый профиль': 'Test profile',
        'Новый чат': 'New chat',
        'Список чатов': 'Chat list',
        'Соединение…': 'Connecting…',
        'Поиск чатов, людей и каналов': 'Search chats, people & channels',
        'Фильтр чатов': 'Chat filters',
        'Все': 'All',
        'Непрочитанные': 'Unread',
        'Избранные': 'Favorites',
        'Обновить страницу': 'Reload page',
        'Переписка': 'Conversation',
        'Назад к чатам': 'Back to chats',
        'Локальная версия': 'Local version',
        'Поиск в чате': 'Search in chat',
        'Добавить в избранные': 'Add to favorites',
        'Убрать из избранных': 'Remove from favorites',
        'О чате': 'Chat info',
        'Найти сообщение в этом чате': 'Search messages in this chat',
        'Поиск сообщений': 'Search messages',
        'Закрыть поиск': 'Close search',
        'Закреплённое сообщение': 'Pinned message',
        'Открепить сообщение': 'Unpin message',
        'Открепить': 'Unpin',
        'Сообщения': 'Messages',
        'К последним': 'Jump to latest',
        'Отправка…': 'Sending…',
        'Отправка файла…': 'Sending file…',
        'Прикрепить': 'Attach',
        'Прикрепить файл': 'Attach file',
        'Фото': 'Photo',
        'Видео': 'Video',
        'Файл': 'File',
        'Черновик изменён на другом устройстве.': 'Draft was updated on another device.',
        'Сохранить мой': 'Keep mine',
        'Взять другой': 'Use remote',
        'Отменить ответ или изменение': 'Cancel reply or edit',
        'Написать сообщение…': 'Write a message…',
        'Написать сообщение': 'Write a message',
        'Текст сообщения': 'Message text',
        'Сохранить сообщение': 'Save message',
        'Отправить сообщение': 'Send message',
        'Enter — отправить · Shift + Enter — новая строка': 'Enter to send · Shift + Enter for new line',
        'Ctrl + Enter — отправить': 'Ctrl + Enter to send',
        'Это локальный демо-канал. Публикации доступны для чтения': 'This is a local demo channel. Posts are read-only.',
        'Отпустите файл в чат': 'Drop file into chat',
        'Он сохранится только на этом устройстве': 'It will be stored only on this device',
        'Файл будет отправлен в этот чат': 'File will be sent to this chat',
        'Отправить вложения': 'Send attachments',
        'Закрыть': 'Close',
        'Отправить': 'Send',
        'Назад': 'Back',
        'Создайте локальный тестовый диалог': 'Create a local test dialog',
        'Название': 'Title',
        'Например, Идеи для NotChat': 'For example, NotChat Ideas',
        'Тип чата': 'Chat type',
        'Личный чат': 'Direct chat',
        'Группа': 'Group',
        'Канал': 'Channel',
        'Включить локальные демо-ответы': 'Enable local demo replies',
        'Создать чат': 'Create chat',
        'Никто не будет приглашён. Этот чат существует только в вашем браузере': 'No one will be invited. This chat stays only in your browser.',
        'Локальный тестовый аккаунт': 'Local test account',
        'Локальный профиль': 'Local profile',
        'Локальный контакт': 'Local contact',
        'Профиль': 'Profile',
        'Профиль NotChat': 'NotChat Profile',
        'Ваше имя': 'Your name',
        'Имя пользователя': 'Username',
        '@username (необязательно)': '@username (optional)',
        'О себе': 'Bio',
        'Напишите что-нибудь…': 'Write something about yourself…',
        'Настройки чатов': 'Chat settings',
        'Язык интерфейса': 'Language',
        'Тема оформления': 'Appearance theme',
        'Светлая': 'Light',
        'Тёмная': 'Dark',
        'Размер текста сообщений': 'Message text size',
        'Отправлять по Enter': 'Send on Enter',
        'Демо-ответы автоматически': 'Automatic demo replies',
        'Сохранить изменения': 'Save changes',
        'Приложение': 'Application',
        'Резервная копия': 'Backup',
        'Экспорт и восстановление истории': 'Export & restore chat history',
        'О приложении': 'About app',
        'Версия и сведения об аккаунте': 'Version & account info',
        'Переписка и файлы сохраняются в этом браузере. Резервная копия поможет перенести их на другое устройство': 'Chats and files are saved locally. Use backups to move them to another device.',
        'Изменить чат': 'Edit chat',
        'Локальные демо-собеседники': 'Local demo contacts',
        'Люди, с которыми вы общаетесь': 'People you chat with',
        'Добавить локальный контакт': 'Add local contact',
        'Начать переписку': 'Start messaging',
        'Найти людей и каналы': 'Find people & channels',
        'Логотип NotChat': 'NotChat logo',
        'Копировать ссылку': 'Copy link',
        'Мой QR-код': 'My QR code',
        'QR-код': 'QR code',
        'Сохранить QR-код (PNG)': 'Save QR code (PNG)',
        'Папки с чатами': 'Chat folders',
        'Свои вкладки в списке чатов': 'Custom tabs in the chat list',
        'Обновить статус': 'Refresh status',
        'Разделы сети и бэкапов': 'Network & backup sections',
        'Подтверждение': 'Confirmation',
        'Отмена': 'Cancel',
        'Отменить': 'Cancel',
        'Подтвердить': 'Confirm',
        'Действия с сообщением': 'Message actions',
        'Для NotChat нужен включённый JavaScript. Подключение к интернету не требуется': 'NotChat requires JavaScript to run.',
        'Персонализация': 'Personalization',
        'Конфиденциальность и данные': 'Privacy & Data',
        'Конфиденциальность': 'Privacy',
        'Конфиденциальность и блокировки': 'Privacy & Blocking',
        'Кто видит профиль, звонки, удаление': 'Who sees profile, calls, auto-delete',
        'Изменить фото': 'Change photo',
        'Аватар профиля': 'Profile photo',
        'Цвет аватара': 'Avatar color',
        'Если фото не установлено': 'Used when no photo is set',
        'Фон чатов и PIN': 'Chat Wallpaper & PIN',
        'Обои переписки и код-пароль': 'Chat background & passcode',
        'Уведомления Android': 'Android notifications',
        'Звуки и push-уведомления': 'Sounds & push alerts',
        'Уведомления браузера': 'Browser notifications',
        'Оповещения в фоне': 'Background alerts',
        'Облачный пароль': 'Cloud password',
        'Двухэтапная защита аккаунта': 'Two-step account protection',
        'Активные устройства': 'Active devices',
        'Активные сеансы': 'Active sessions',
        'Управление сеансами': 'Manage sessions',
        'Номер телефона': 'Phone number',
        'Привязанный номер для входа по SMS': 'Linked number for SMS sign-in',
        'История на новом устройстве': 'History on a new device',
        'Восстановление секретных чатов': 'Restore secret chats',
        'Данные и память': 'Data & Storage',
        'Кэш переписки и вложений': 'Message & attachment cache',
        'Исходящие': 'Outbox',
        'Очередь отправки сообщений': 'Message send queue',
        'Выйти из аккаунта': 'Log out',
        'Выйти из аккаунта?': 'Log out?',
        'Удалить неотправленные сообщения с этого устройства и выйти?': 'Discard unsent messages on this device and log out?',
        'Выйти': 'Log out',
        'Участники': 'Members',
        'Публичный чат': 'Public chat',
        'Адрес @username': '@username address',
        'Описание': 'Description',
        'Фото чата': 'Chat photo',
        'ID или @username': 'ID or @username',
        'ID (9 цифр) или @username': 'ID (9 digits) or @username',
        'Введите уникальный ID пользователя или @username': 'Enter a unique user ID or @username',
        'Укажите адрес чата. Участников можно пригласить позже.': 'Specify the chat handle. Members can be invited later.',
        'Безопасность': 'Security',
        'Код-пароль (PIN)': 'Passcode (PIN)',
        'Защита приложения': 'App Protection',
        'Нативный щит C++ · Hardware DPoP': 'C++ Native Shield · Hardware DPoP',
        'TLS SPKI Pinning активен': 'TLS SPKI Pinning active',
        'Защита экрана (запрет скриншотов)': 'Screen shield (block screenshots)',
        'Скрывать наложения поверх окна': 'Hide non-system overlays',
        'Звонки и сеть': 'Calls & Network',
        'Скрывать IP в звонках (сервер NotChat)': 'Hide IP in calls (NotChat relay)',
        'Весь трафик звонка идёт через ретранслятор NotChat с шифрованием DTLS-SRTP': 'All call media is routed through NotChat TURN/TURNS relay with DTLS-SRTP',
        'Фотографии профиля': 'Profile photos',
        'Последняя активность': 'Last seen',
        'Звонки': 'Calls',
        'Всегда по нажатию': 'Tap to download',
        'Удаление аккаунта': 'Account deletion',
        'Если я не захожу': 'If away for',
        'Никогда': 'Never',
        'Никто': 'Nobody',
        'Мои контакты': 'My contacts',
        'Через 30 дней': 'After 30 days',
        'Через 90 дней': 'After 90 days',
        'Через 180 дней': 'After 180 days',
        'Через 365 дней': 'After 365 days',
        'Подтверждаю удаление профиля, моих сообщений и вложений по истечении срока': 'I confirm deletion of my profile, messages, and files after expiration',
        'Сохранить настройки': 'Save settings',
        'Удалить аккаунт сейчас': 'Delete account now',
        'Удалить аккаунт навсегда': 'Delete account permanently',
        'Удаляем аккаунт…': 'Deleting account…',
        'Текущий пароль': 'Current password',
        'Подтверждаю безвозвратное удаление аккаунта': 'I confirm permanent account deletion',
        'Профиль, ваши сообщения, вложения, сессии, ключи восстановления и личные архивы будут удалены безвозвратно. Сообщения других участников в общих чатах сохранятся у них.': 'Your profile, messages, files, sessions, recovery keys, and archives will be permanently deleted.',
        'Чёрный список': 'Blocked users',
        'Разблокировать': 'Unblock',
        'Заблокировать': 'Block',
        'Пользователь заблокирован': 'User blocked',
        'IP скрыт: звонки через сервер NotChat': 'IP hidden: calls via NotChat relay',
        'Прямое соединение с резервным ретранслятором': 'Direct connection with fallback relay',
        'Параметры защиты обновлены': 'Security preferences updated',
        'Приватность обновлена': 'Privacy settings updated',
        'Завершить все другие сеансы': 'Terminate all other sessions',
        'Завершает все сеансы, кроме текущего.': 'Terminates all sessions except the current one.',
        'Завершить сеансы?': 'Terminate sessions?',
        'Вы выйдете из аккаунта на всех остальных устройствах.': 'You will be signed out on all other devices.',
        'Устройства': 'Devices',
        'Это устройство': 'This device',
        'Завершить': 'Terminate',
        'Защита аккаунта дополнительным паролем при входе с нового устройства.': 'Protect your account with a cloud password when signing in from a new device.',
        'Новый пароль': 'New password',
        'От 10 символов': '10+ characters',
        'Сохранить пароль': 'Save password',
        'Отключить пароль': 'Disable password',
        'Отключить облачный пароль?': 'Disable cloud password?',
        'Для входа будет достаточно кода из SMS.': 'SMS code alone will be enough to sign in.',
        'Пароль обновлён. Остальные сеансы завершены.': 'Password updated. Other sessions terminated.',
        'Пароль отключён. Вход доступен по SMS.': 'Password disabled. SMS login enabled.',
        'Цвет используется, когда нет фото.': 'Color used when no profile photo is set.',
        'Выберите цвет': 'Choose a color',
        'Чёрный': 'Black',
        'Серый': 'Graphite',
        'Светло-серый': 'Silver',
        'Белый': 'White',
        'Голубой': 'Blue',
        'Ледяной': 'Ice',
        'По умолчанию': 'Default',
        'Цвет аватара обновлён': 'Avatar color updated',
        'Фото обновлено': 'Photo updated',
        'Обои чата': 'Chat wallpaper',
        'Фон не установлен': 'No wallpaper set',
        'Выбрать обои из галереи': 'Choose wallpaper from gallery',
        'Синхронизировать с аккаунтом': 'Sync with account',
        'Убрать фото': 'Remove photo',
        'Фон сохранён в аккаунте': 'Wallpaper saved to account',
        'Фон убран на всех устройствах': 'Wallpaper removed across devices',
        'Фон хранится на этом устройстве': 'Wallpaper stored on this device',
        'Новый фон будет доступен на ваших устройствах': 'New wallpaper will sync across your devices',
        'Фон изменился на другом устройстве. Ваш выбор сохранён здесь.': 'Wallpaper changed on another device. Your local choice is kept.',
        'Выберите PNG, JPEG или WebP до 12 МБ': 'Choose PNG, JPEG, or WebP up to 12 MB',
        'Введите код-пароль': 'Enter passcode',
        'Автоблокировка': 'Auto-lock',
        'Отключена': 'Off',
        'Сразу': 'Immediately',
        'Через 1 минуту': 'After 1 minute',
        'Через 5 минут': 'After 5 minutes',
        'Через 1 час': 'After 1 hour',
        'Через 5 часов': 'After 5 hours',
        'Автоблокировка обновлена': 'Auto-lock updated',
        'Текущий PIN': 'Current PIN',
        'Новый PIN (4–8 цифр)': 'New PIN (4–8 digits)',
        'Повторите новый PIN': 'Confirm new PIN',
        'Сохранить PIN': 'Save PIN',
        'Заблокировать приложение': 'Lock app',
        'Отключить PIN': 'Disable PIN',
        'Неверный PIN': 'Wrong PIN',
        'PIN установлен': 'PIN set',
        'PIN отключён': 'PIN disabled',
        'PIN уже отключён': 'PIN already disabled',
        'PIN и подтверждение не совпадают': 'PIN and confirmation do not match',
        'PIN изменился. Попробуйте снова.': 'PIN changed. Try again.',
        'Сначала задайте PIN': 'Set a PIN first',
        'Дождитесь проверки PIN': 'Wait for PIN verification',
        'Подождите перед следующей попыткой': 'Wait before next attempt',
        'вручную': 'manual',
        'сразу': 'immediately',
        'через 1 мин': 'after 1 min',
        'через 5 мин': 'after 5 min',
        'через 1 ч': 'after 1 h',
        'через 5 ч': 'after 5 h',
        'Использование кэша': 'Cache usage',
        'Очистить весь кэш': 'Clear all cache',
        'Кэш переписки и вложений очищен': 'Message & file cache cleared',
        'Автозагрузка медиа': 'Auto-download media',
        'Через мобильную сеть': 'Over mobile data',
        'Через Wi-Fi': 'Over Wi-Fi',
        'В роуминге': 'When roaming',
        'Исходящие и черновики сохраняются отдельно.': 'Outbox and drafts are stored separately.',
        'Очередь отправки пуста.': 'Send queue is empty.',
        'Очередь отправки пуста': 'Send queue is empty',
        'Отправляется': 'Sending',
        'В очереди': 'Queued',
        'Повторить': 'Retry',
        'Убрать': 'Remove',
        'Звонок': 'Call',
        'Видеозвонок': 'Video call',
        'Разговор': 'In call',
        'Звонок завершён': 'Call ended',
        'Подключаем камеру и микрофон…': 'Connecting camera & mic…',
        'Подключаем камеру…': 'Connecting camera…',
        'Подключаем микрофон…': 'Connecting microphone…',
        'Подключаемся…': 'Connecting…',
        'Ждём ответа…': 'Ringing…',
        'Восстанавливаем соединение…': 'Reconnecting…',
        'Не удалось соединить участников': 'Could not connect peers',
        'Камера недоступна — подключён аудиозвонок': 'Camera unavailable — audio call started',
        'Звонки недоступны на этом устройстве': 'Calls unavailable on this device',
        'Включить звук': 'Unmute speaker',
        'Выключить звук': 'Mute',
        'Принять': 'Accept',
        'Микрофон': 'Microphone',
        'Отключить микрофон': 'Mute microphone',
        'Включить микрофон': 'Unmute microphone',
        'Камера': 'Camera',
        'Сменить камеру': 'Switch camera',
        'Завершить': 'End call',
        'Международный номер': 'International format',
        'Получить SMS-код': 'Get SMS code',
        'Подтвердить номер': 'Verify number',
        'Номер подтверждён': 'Phone number verified',
        'SMS отправлено': 'SMS sent',
        'Используется для входа в аккаунт и восстановления доступа по SMS.': 'Used for account sign-in and SMS recovery.',
        'Вкл': 'On',
        'Выкл': 'Off',
        'Выключен': 'Off',
        'Активен': 'Active',
        'Включить': 'Enable',
        'Отключить': 'Disable',
        'Уведомления сообщают о новой активности, когда NotChat свёрнут.': 'Notifications alert you about new activity while NotChat is in background.',
        'Показывать текст сообщений': 'Show message preview',
        'Показывать аватар собеседника': 'Show sender avatar',
        'Разрешить полноэкранные звонки': 'Allow full-screen calls',
        'Новое сообщение': 'New message',
        'Входящий аудиозвонок': 'Incoming audio call',
        'Входящий видеозвонок': 'Incoming video call',
        'Получайте уведомления, пока вкладка NotChat открыта в фоне.': 'Receive notifications while the NotChat tab is open in background.',
        'Уведомления включены': 'Notifications enabled',
        'Уведомления выключены': 'Notifications disabled',
        'Уведомления отключены': 'Notifications muted',
        'Уведомления чата включены': 'Chat notifications enabled',
        'Уведомления чата отключены': 'Chat notifications muted',
        'Со звуком': 'Unmute',
        'Без звука': 'Mute',
        'Люди и каналы': 'People & Channels',
        'ID, имя, @username или телефон': 'ID, name, @username, or phone',
        'Найти': 'Search',
        'Открыть чат': 'Open chat',
        'Вступить': 'Join',
        'Адрес': 'Handle',
        'Публичная ссылка': 'Public link',
        'Ссылка на профиль': 'Profile link',
        'ID пользователя': 'User ID',
        'Уникальный ID (нажмите, чтобы скопировать)': 'Unique ID (tap to copy)',
        'Уникальный ID': 'Unique ID',
        'ID скопирован': 'ID copied',
        'Ссылка скопирована': 'Link copied',
        'QR-код сохранён': 'QR code saved',
        'Пожаловаться': 'Report',
        'Объект жалобы': 'Target',
        'Причина': 'Reason',
        'Что произошло?': 'What happened?',
        'Опишите проблему': 'Describe the issue',
        'Текст переписки и файлы автоматически не прикладываются.': 'Chat text and attachments are not automatically included.',
        'Отправить жалобу': 'Submit report',
        'Жалоба сохранена': 'Report submitted',
        'Имя контакта': 'Contact name',
        'Как он будет подписан у вас': 'How they appear in your contacts',
        'Имя и фамилия': 'First and last name',
        'Оставьте поле пустым, чтобы использовать имя из профиля.': 'Leave blank to use their profile name.',
        'Сохранить контакт': 'Save contact',
        'Контакт сохранён': 'Contact saved',
        'Контакт удалён': 'Contact removed',
        'Удалить из контактов': 'Remove contact',
        'Добавить в контакты': 'Add to contacts',
        'В контакты': 'Add contact',
        'Написать': 'Message',
        'Имя': 'First name',
        'Список участников': 'Members list',
        'Управление': 'Manage',
        'Действие': 'Action',
        'Пригласить': 'Invite',
        'Назначить администратором': 'Make admin',
        'Заблокировать в чате': 'Ban from chat',
        'Снять блокировку': 'Unban',
        'Применить': 'Apply',
        'Состав чата обновлён': 'Chat members updated',
        'Участник': 'Member',
        'Сделать администратором': 'Make admin',
        'Удалить из чата': 'Remove from chat',
        'Удалить из чата?': 'Remove from chat?',
        'Участник удалён из чата': 'Member removed',
        'Назначен администратором': 'Promoted to admin',
        'владелец': 'owner',
        'администратор': 'admin',
        'Секретные сообщения': 'Secret messages',
        'Используйте один ключ на устройствах участников. Передайте его при личной встрече или по отдельному защищённому каналу.': 'Use the same shared key across participant devices. Share it in person or over another trusted channel.',
        'Ключ этого чата': 'Chat secret key',
        'Сохранить ключ': 'Save key',
        'Создать новый ключ': 'Generate new key',
        'Показать или скрыть ключ': 'Show or hide key',
        'Удалить ключ с этого устройства': 'Remove key from this device',
        'Удалить ключ?': 'Remove key?',
        'Для просмотра секретных сообщений его придётся ввести снова.': 'You will need to re-enter it to view secret messages.',
        'Секретные сообщения включены на этом устройстве': 'Secret messages enabled on this device',
        'Ключи устройств': 'Device keys',
        'Сверьте отпечатки с собеседником лично или по другому каналу. NotChat сам зашифрует новые сообщения и вложения.': 'Verify key fingerprints with your peer in person or via another channel. NotChat will encrypt new messages and attachments.',
        'Отпечатки устройств': 'Device fingerprints',
        'Загружаем отпечатки…': 'Loading fingerprints…',
        'Отпечатки совпадают': 'Fingerprints match',
        'Шифрование новых сообщений включено': 'Encryption for new messages is active',
        'Подтверждение включит шифрование новых сообщений для обоих': 'Confirming enables E2EE for new messages for both sides',
        'Собеседнику нужно открыть обновлённый NotChat': 'Peer must open an updated NotChat client',
        'Ключи устройств подтверждены': 'Device keys verified',
        'Не удалось подтвердить ключи этого чата': 'Could not verify chat keys',
        'Пароль истории': 'History password',
        'Новый пароль истории': 'New history password',
        'Повторите пароль': 'Confirm password',
        'Сохранить историю': 'Save history',
        'Изменить пароль': 'Change password',
        'Отключить восстановление': 'Disable recovery',
        'Завершить сохранение истории': 'Finish saving history',
        'Открыть историю': 'Unlock history',
        'Открыть историю паролем': 'Unlock history with password',
        'Изменить пароль истории': 'Change history password',
        'Вернуться': 'Back',
        'Проверяем сохранённую историю…': 'Checking saved history…',
        'Восстановление настроено': 'Recovery configured',
        'Сохранение ключей истории не завершено': 'History key sync incomplete',
        'Восстановление ещё не настроено': 'Recovery not set up yet',
        'Пароли не совпадают': 'Passwords do not match',
        'История сохранена': 'History saved',
        'История открыта': 'History unlocked',
        'Пароль истории изменён': 'History password changed',
        'Восстановление отключено': 'Recovery disabled',
        'Действие не завершено': 'Action incomplete',
        'От 12 символов': '12+ characters',
        'От 12 символов. Выберите отдельный пароль и сохраните его: без него открыть секретную историю на другом устройстве не получится.': '12+ chars. Pick a dedicated password and keep it safe — without it, secret history cannot be unlocked on another device.',
        'Новый пароль понадобится для восстановления и синхронизации ключей. Уже открытые устройства сохранят доступ к истории.': 'The new password will be used for key recovery. Already unlocked devices keep access.',
        'Новые сообщения перестанут сохраняться для восстановления. Уже открытая история останется на ваших устройствах.': 'New messages will stop syncing for recovery. Already unlocked history stays on your devices.',
        'Это отдельный пароль, выбранный при сохранении истории.': 'Separate password chosen when enabling history backup.',
        'Открывайте секретные сообщения и вложения на новом устройстве, даже если прежнее недоступно. Сервер хранит ключи только в зашифрованном виде.': 'Unlock secret chats on a new device even if your old one is lost. The server only stores encrypted keys.',
        'Отключить восстановление истории?': 'Disable history recovery?',
        'Введите пароль, чтобы открыть прежние секретные сообщения в своих чатах. Личные копии из файла открываются своим паролем копии.': 'Enter your password to unlock prior secret messages.',
        'Введите пароль, выбранный при восстановлении этой истории.': 'Enter the password chosen when restoring this archive.',
        'Переписка, настройки и все вложения': 'Messages, settings & all attachments',
        'Пароль шифрования копии': 'Backup encryption password',
        'Пароль копии': 'Backup password',
        'От 12 символов. Этот пароль открывает файл копии и восстановленную историю на новом устройстве.': '12+ chars. This password unlocks the backup file and restored history.',
        'Скачать полную копию': 'Download full backup',
        'Выбрать копию для восстановления': 'Select backup to restore',
        'Проверить выбранный файл': 'Verify selected file',
        'Восстановление данных': 'Restore data',
        'Текущая история будет заменена. Предыдущие данные можно будет вернуть кнопкой ниже.': 'Current history will be replaced. Previous data can still be reverted below.',
        'Восстановить имя, фото и описание профиля. Имя пользователя и данные входа сохранятся.': 'Restore display name, photo, and bio. Username and login stay intact.',
        'Восстановить эту копию': 'Restore this backup',
        'Вернуть данные до восстановления': 'Revert pre-restore data',
        'Вернуть предыдущие данные?': 'Revert previous data?',
        'Удалить текущие личные копии вместе с изменениями в них и вернуть историю и настройки до восстановления?': 'Delete restored local copies and revert history & settings?',
        'Вернуть': 'Revert',
        'Копия — обычный JSON-файл без шифрования. Храните её в надёжном месте. До 8 МБ на файл, до 40 МБ вложений в одной копии; файл копии — до 64 МБ': 'Unencrypted JSON backup. Store safely. Up to 8 MB/file, 40 MB attachments total, 64 MB archive.',
        'Не удалось открыть NotChat': 'Failed to open NotChat',
        'Разрешите локальное хранение данных для этой страницы.': 'Allow local storage for this page.',
        'Попробовать снова': 'Try again',
        'Предыдущее': 'Previous',
        'Следующее': 'Next',
        'Стрелки ← → для переключения': 'Use ← → arrows to switch',
        'Проверка': 'Security check',
        'Введите код с картинки': 'Enter captcha code',
        'Обновить код': 'Refresh code',
        'Код проверки': 'Captcha image',
        'Код с картинки': 'Captcha code',
        'Ссылка на профили и каналы': 'Links',
        'Копировать': 'Copy',
        'Скопировано': 'Copied',
        'Сгенерировать ключ': 'Generate key',
        'Показать': 'Show',
        'Скрыть': 'Hide',
        'Сохраните ключ в надёжном месте — без привязки телефона восстановить доступ невозможно.': 'Save this key safely — accounts without a linked phone cannot recover lost credentials.',
        'Назад': 'Back',
        'Мои папки': 'My folders',
        'Новая папка': 'New folder',
        'Редактировать папку': 'Edit folder',
        'Название папки': 'Folder name',
        'Например, Работа': 'For example, Work',
        'Создать папку': 'Create folder',
        'Сохранить папку': 'Save folder',
        'Удалить папку': 'Delete folder',
        'Выберите чаты': 'Select chats',
        'Папка создана': 'Folder created',
        'Папка обновлена': 'Folder updated',
        'Папка удалена': 'Folder deleted',
        'Папок пока нет. Создайте первую ниже.': 'No folders yet. Create your first one below.',
        'Настройки чата': 'Chat settings',
        'Сохранить чат': 'Save chat',
        'Чат обновлён': 'Chat updated',
        'Чат открыт': 'Chat opened',
        'Локальный чат создан': 'Local chat created',
        'Настройки сохранены': 'Settings saved',
        'Восстановить': 'Restore',
        'Пересланное сообщение': 'Forwarded message',
        'Личная копия истории. Заметки здесь видны только вам.': 'Personal history copy. Notes here are visible only to you.',
        'Личное пространство для заметок и файлов.': 'Personal space for notes and files.',
        'Заметка в личной копии': 'Note in personal copy',
        'Здесь начинается переписка': 'Your conversation starts here',
        'Анонимный режим': 'Anonymous mode',
        'Анонимный аккаунт': 'Anonymous account',
        'Регистрация': 'Create account',
        'Войти': 'Sign in',
        'Далее': 'Next',
        'Продолжить': 'Continue',
        'О себе': 'Bio',
        'Телефон': 'Phone',
        'Бэкап': 'Backup',
        'Пользователь': 'User',
        'Добавьте людей через поиск.': 'Find people via search.',
        'Контактов пока нет': 'No contacts yet',
        'Вы вошли как': 'Signed in as',
        'Ответить': 'Reply',
        'Копировать': 'Copy',
        'Закрепить': 'Pin',
        'Открепить': 'Unpin',
        'Переслать': 'Forward',
        'Изменить': 'Edit',
        'Удалить': 'Delete',
        'Удалить чат': 'Delete chat',
        'Удалить чат навсегда': 'Delete chat permanently',
        'Покинуть чат': 'Leave chat',
        'Покинуть чат?': 'Leave chat?',
        'Очистить у себя': 'Clear for me',
        'Очистить у обоих': 'Clear for both',
        'Очистить всё': 'Clear all',
        'Очистить историю у себя и скрыть чат?': 'Clear history for you and hide chat?',
        'Удалить переписку и вложения у обоих собеседников?': 'Delete conversation and files for both sides?',
        'Удалить чат и его историю у всех участников?': 'Delete this chat and history for all members?',
        'Удалить личную копию': 'Delete local copy',
        'Адрес не найден': 'Handle not found',
        'Сообщение изменено': 'Message edited',
        'Сообщение удалено': 'Message deleted',
        'Сообщение переслано': 'Message forwarded',
        'Пересылка добавлена в исходящие': 'Forward queued in outbox',
        'Очищено': 'Cleared',
        'Участников': 'Members',
        'Прикрепить файлы': 'Attach files',
        'Домашний VPS / Бэкапы': 'Home VPS / Backups',
        'Что нового': "What's New",
        'Демо-канал NotChat': 'NotChat Demo Channel',
        'Демо-собеседник': 'Demo contact',
        'Тестовая группа · 3 участника': 'Test group · 3 members',
        'Локальный демо-собеседник': 'Local demo contact',
        'Анонимный вход · @username и ключ': 'Anonymous sign-in · @username & key',
        'Войти по номеру телефона (SMS)': 'Sign in with phone (SMS)',
        'Синхронизировать с аккаунтом': 'Sync with account',
        'Удалить': 'Delete',
        'Соединение…': 'Connecting…',
        'Проверка…': 'Checking…',
        'NotChat 0.1.0 Public Beta — клиент мессенджера для Android': 'NotChat 0.1.0 Public Beta — Messenger for Android',
        'Личные чаты защищены E2E по умолчанию (ECDH P-256). Подключение защищено HTTPS.': 'Personal DMs use E2E by default (ECDH P-256). Connection is secured with HTTPS.',
        'Сквозное шифрование активно автоматически. Сверьте отпечатки для ручного подтверждения': 'End-to-end encryption is active automatically. Compare fingerprints to verify manually.',
        'NotChat 0.0.1 alpha — клиент мессенджера для Android': 'NotChat 0.0.1 alpha — Messenger for Android',
        'NotChat 1.0.0 — клиент мессенджера для Android': 'NotChat 1.0.0 — Messenger for Android',
        '· на устройстве': '· on device',
        '· отвечает локально': '· local reply',
        'Аккаунт собеседника удалён': 'Peer account deleted',
        'Алиса': 'Alice',
        'Алиса печатает · демо-ответ': 'Alice is typing · demo reply',
        'Аплодисменты': 'Clap',
        'Без @username': 'No @username',
        'Браузер не разрешил копирование. Выделите текст и нажмите Ctrl+C.': 'Clipboard blocked. Select text and press Ctrl+C.',
        'В избранное': 'Add to favorites',
        'В канале публикуют администраторы': 'Only channel admins can post',
        'В копии отсутствует вложение': 'Attachment missing from backup',
        'В одной резервной копии — до 40 МБ вложений': 'Up to 40 MB of attachments per backup',
        'В резервной копии отсутствуют вложения': 'Backup contains no attachments',
        'В чате включили шифрование. Повторите отправку': 'Encryption was enabled in this chat. Please resend.',
        'В этот чат нельзя добавить вложение': 'Cannot attach files in this chat',
        'В этот чат нельзя отправить сообщение': 'Cannot send messages in this chat',
        'Ваш ключ восстановления': 'Your recovery key',
        'Ваше устройство': 'Your device',
        'Введите пароль восстановленной истории': 'Enter restored history password',
        'Введите пароль восстановленной истории перед полной копией': 'Enter restored history password before full backup',
        'Введите пароль резервной копии': 'Enter backup password',
        'Включить уведомления': 'Enable notifications',
        'Владельцы отпечатков истории не совпадают': 'History key owners do not match',
        'Вложение': 'Attachment',
        'Вложение больше не доступно': 'Attachment no longer available',
        'Вложение для секретного чата слишком большое': 'Attachment too large for secret chat',
        'Вложение ещё не загружено': 'Attachment not downloaded yet',
        'Вложение ещё не сохранено на устройстве': 'Attachment not cached on device yet',
        'Вложения добавлены в исходящие': 'Attachments added to outbox',
        'Вложения отправлены': 'Attachments sent',
        'Вложения сохранены на устройстве': 'Attachments saved on device',
        'Возвращаем предыдущие данные…': 'Reverting to previous data…',
        'Воспроизвести видео': 'Play video',
        'Воспроизвести голосовое': 'Play voice message',
        'Восстановление изменено на другом устройстве': 'Recovery updated on another device',
        'Восстановление не настроено': 'Recovery not configured',
        'Восстановление уже настроено. Введите существующий пароль истории': 'Recovery already set up. Enter existing history password',
        'Восстановление уже отключено': 'Recovery already disabled',
        'Вставьте ключ из секретного чата': 'Paste secret chat key',
        'Выберите нужный черновик в личной копии перед продолжением': 'Choose a draft in personal backup before continuing',
        'Выберите реакцию': 'Choose reaction',
        'Выберите файл': 'Select file',
        'Выберите файл резервной копии NotChat': 'Select NotChat backup file',
        'Выбор сохранён на этом устройстве': 'Choice saved on this device',
        'ГБ': 'GB',
        'Голосовое добавлено в исходящие': 'Voice note queued in outbox',
        'Голосовое отправлено': 'Voice note sent',
        'Грустно': 'Sad',
        'Данные изменились в другой вкладке. Обновите страницу перед продолжением.': 'Data changed in another tab. Reload before continuing.',
        'Данные останутся после перезагрузки страницы, но будут потеряны при очистке данных браузера. Используйте экспорт для резервной копии переписки': 'Data persists across reloads but clears with browser data. Export a backup copy to keep it safe.',
        'Даю': 'I grant',
        'Демо-чат: ответы создаются локально': 'Demo chat: replies are generated locally',
        'Длительность записи': 'Recording duration',
        'Длительность разговора': 'Call duration',
        'Для восстановления подключитесь к сети': 'Connect to the network to restore',
        'Для чата сохранены разные секретные ключи. Сначала проверьте их': 'Conflicting secret keys saved for this chat. Review them first.',
        'Для этого устройства нет ключа сообщения': 'No message key available for this device',
        'Для этого чата уже сохранён другой ключ': 'Another key is already saved for this chat',
        'До': 'Until',
        'Доверять новому ключу': 'Trust new key',
        'Дождитесь завершения отправки': 'Wait for sending to finish',
        'Доступна новая версия NotChat. Обновите приложение для продолжения работы.': 'A new NotChat version is available. Update the app to continue.',
        'Завершите предыдущее сохранение': 'Finish previous save first',
        'Загружаем messages.json и manifest.json…': 'Loading messages.json and manifest.json…',
        'Загружаем вложение…': 'Loading attachment…',
        'Загружаем…': 'Loading…',
        'Загрузить вложение': 'Load attachment',
        'Загрузка вложения отменена': 'Attachment download cancelled',
        'Задайте пароль архива .ntbackup (от 12 символов)': 'Set .ntbackup archive password (12+ chars)',
        'Закрепление обновлено': 'Pin updated',
        'Закрыть просмотр': 'Close viewer',
        'Записать голосовое': 'Record voice message',
        'Запись голоса недоступна на этом устройстве': 'Voice recording unavailable on this device',
        'Запись пуста. Попробуйте ещё раз.': 'Recording is empty. Please try again.',
        'Зарегистрируйте это устройство': 'Register this device',
        'Защищаем ключ истории…': 'Protecting history key…',
        'Изм.': 'Edited',
        'Изменение сообщения': 'Editing message',
        'Изменить фото чата': 'Change chat photo',
        'Информация не указана': 'No details provided',
        'История в резервной копии повреждена': 'History in backup is corrupted',
        'История изменена в другой вкладке. Обновите страницу перед продолжением.': 'History changed in another tab. Reload page to continue.',
        'История обновлена': 'History updated',
        'Исходное сообщение для пересылки больше недоступно. Полная копия не создана': 'Original forwarded message unavailable. Full backup aborted.',
        'Исходное сообщение недоступно': 'Original message unavailable',
        'Исходное сообщение удалено': 'Original message deleted',
        'К сообщению': 'Go to message',
        'КБ': 'KB',
        'Каналы и группы': 'Channels & groups',
        'Картинки из всех чатов': 'Images from all chats',
        'Ключ истории не совпадает с отпечатком': 'History key does not match fingerprint',
        'Код из SMS': 'SMS code',
        'Количество вложений не совпадает с историей': 'Attachment count mismatch in history',
        'Копия защищена паролем.': 'Backup is password-protected.',
        'Копия подготовлена к сохранению': 'Backup ready to save',
        'Копия проверена. Текущие данные пока не изменены': 'Backup verified. Current data unchanged.',
        'Копия — JSON-файл без шифрования.': 'Unencrypted JSON backup file.',
        'Личная копия · введите пароль истории': 'Personal backup · enter history password',
        'Личные заметки': 'Saved notes',
        'Личные заметки · только на устройстве': 'Saved notes · device only',
        'Локальная история повреждена и не была изменена. Для восстановления используйте сохранённую резервную копию.': 'Local history is corrupted and was left unchanged. Use a backup to restore.',
        'Локальные демо-ответы': 'Local demo replies',
        'Локальный чат на этом устройстве': 'Local chat on this device',
        'Люди': 'People',
        'МБ': 'MB',
        'Макс': 'Max',
        'Меню профиля': 'Profile menu',
        'Можно отправить до 16 файлов за раз': 'Up to 16 files can be sent at once',
        'На весь экран': 'Fullscreen',
        'На устройстве другой секретный ключ. Сначала проверьте ключ этого чата': 'Device holds a different secret key. Check this chat key first.',
        'На устройстве нет ключа этого чата': 'No secret key for this chat on this device',
        'На этом устройстве': 'On this device',
        'Напишите первое сообщение': 'Write your first message',
        'Напишите сообщение или прикрепите файл': 'Write a message or attach a file',
        'Например, Мой сервер EU': 'For example, My EU Server',
        'Настройки ключей превышают предел восстановления': 'Key settings exceed recovery limit',
        'Не настроен': 'Not set',
        'Не нравится': 'Dislike',
        'Не привязан': 'Not linked',
        'Не удалось выполнить действие': 'Action failed',
        'Не удалось загрузить изображение': 'Failed to load image',
        'Не удалось загрузить картинку': 'Failed to load captcha image',
        'Не удалось записать голос. Попробуйте ещё раз.': 'Failed to record audio. Please try again.',
        'Не удалось начать передачу файла': 'Failed to start file transfer',
        'Не удалось открыть секретное сообщение. Введите пароль истории или проверьте ключи перед полной копией': 'Could not open secret message. Unlock history or verify keys before full backup.',
        'Не удалось открыть сохранённую историю. Закройте другие вкладки NotChat и обновите страницу.': 'Failed to open stored history. Close other NotChat tabs and reload.',
        'Не удалось передать файл в Android': 'Failed to transfer file to Android',
        'Не удалось показать вложение. Файл можно скачать кнопкой сверху.': 'Could not preview attachment. Use download button above.',
        'Не удалось прочитать JSON резервной копии': 'Failed to parse backup JSON',
        'Не удалось прочитать скачанную копию': 'Failed to read downloaded backup',
        'Не удалось прочитать файл': 'Failed to read file',
        'Не удалось расшифровать секретное сообщение перед копированием': 'Could not decrypt secret message before copying',
        'Не удалось скачать файл': 'Failed to download file',
        'Не удалось сохранить данные. Текст остался в поле ввода — попробуйте ещё раз.': 'Failed to save data. Draft preserved — please retry.',
        'Не удалось сохранить ключ копии': 'Failed to save backup key',
        'Не удалось сохранить файл': 'Failed to save file',
        'Не установлен (можно задать)': 'Not set (optional)',
        'Неверный код с картинки': 'Incorrect captcha code',
        'Неверный пароль восстановленной истории': 'Incorrect restored history password',
        'Неверный пароль или резервная копия повреждена': 'Wrong password or corrupted backup',
        'Неверный пароль истории или повреждены данные восстановления': 'Wrong history password or damaged recovery data',
        'Недостаточно места. Скачайте резервную копию и освободите место в браузере.': 'Insufficient storage. Export a backup and free browser storage.',
        'Некорректная или неподдерживаемая защищённая копия': 'Invalid or unsupported encrypted backup',
        'Некорректное вложение в резервной копии': 'Invalid attachment in backup',
        'Некорректное сообщение': 'Invalid message',
        'Некорректные или повреждённые данные NotChat': 'Invalid or corrupted NotChat data',
        'Некорректные ключи истории': 'Invalid history keys',
        'Некорректные отпечатки истории': 'Invalid history fingerprints',
        'Некорректные параметры восстановления': 'Invalid recovery parameters',
        'Некорректные параметры защищённой копии': 'Invalid encrypted backup parameters',
        'Некорректный закрытый ключ истории': 'Invalid history private key',
        'Некорректный ключ восстановленной истории': 'Invalid restored history key',
        'Некорректный ключ истории': 'Invalid history key',
        'Некорректный публичный ключ устройства': 'Invalid device public key',
        'Некорректный секретный ключ истории': 'Invalid history secret key',
        'Некорректный список авторов копии': 'Invalid backup author list',
        'Некорректный список вложений': 'Invalid backup attachments list',
        'Некорректный хост/порт в ss://': 'Invalid host/port in ss:// URI',
        'Некорректный черновик': 'Invalid draft',
        'Неотправленные сообщения': 'Unsent messages',
        'Несогласованные данные вложения': 'Inconsistent attachment metadata',
        'Нет данных до восстановления': 'No pre-restore snapshot found',
        'Нет доступных чатов': 'No available chats',
        'Нет ключа сообщения для восстановления': 'Missing message key for recovery',
        'Нет предыдущей версии данных': 'No previous data snapshot',
        'Нет связи с NotChat. Попробуйте ещё раз.': 'Connection to NotChat failed. Try again.',
        'Нет связи. Выбор сохранён на этом устройстве.': 'Offline. Choice saved locally.',
        'Ничего не найдено': 'Nothing found',
        'Нравится': 'Like',
        'Облачный пароль включён': 'Cloud password enabled',
        'Обмен ключами в этом чате недоступен': 'Key exchange unavailable in this chat',
        'Обновите NotChat': 'Update NotChat',
        'Обновите приложение для сохранения больших копий': 'Update the app to save large backups',
        'Обновите страницу перед отправкой': 'Reload page before sending',
        'Обновить NotChat': 'Update NotChat',
        'Огонь': 'Fire',
        'Окно проверки безопасности недоступно': 'Security verification dialog unavailable',
        'Остальные вложения готовы к повторной отправке.': 'Remaining attachments are ready to retry.',
        'Отключить уведомления': 'Mute notifications',
        'Отключён': 'Disabled',
        'Откройте «Ключи устройств» в профиле чата и сверьте отпечатки': 'Open "Device Keys" in chat profile and verify fingerprints',
        'Откройте историю паролем, чтобы сохранить новые ключи': 'Unlock history with password to save new keys',
        'Открываем ключ истории…': 'Opening history key…',
        'Открыть крупнее': 'Expand',
        'Отпечатки истории не соответствуют участникам чата': 'History fingerprints do not match chat participants',
        'Отпечаток публичного ключа не совпадает': 'Public key fingerprint mismatch',
        'Отправить голосовое': 'Send voice note',
        'Отправить снова': 'Resend code',
        'Отправка в этот чат ограничена': 'Sending to this chat is restricted',
        'Отправляем вложения…': 'Sending attachments…',
        'Очередь исходящих заполнена. Отправьте или уберите предыдущие сообщения.': 'Outbox queue is full. Send or clear older messages.',
        'Ошибка': 'Error',
        'Ошибка загрузки': 'Download error',
        'ПАПКА': 'FOLDER',
        'Панели просмотра': 'Viewer controls',
        'Пароли копии не совпадают': 'Backup passwords do not match',
        'Пароль или секретный ключ': 'Password or secret key',
        'Пароль истории изменён. Введите новый пароль': 'History password changed. Enter new password',
        'Пароль копии — от 12 до 256 символов': 'Backup password must be 12–256 chars',
        'Пауза': 'Pause',
        'Переслать сообщение': 'Forward message',
        'Плохо': 'Poop',
        'По этому запросу ничего не найдено.': 'Nothing matched your search.',
        'Повреждён файл внутри резервной копии': 'Corrupted file inside backup archive',
        'Повторить загрузку': 'Retry download',
        'Подготавливаем историю и вложения…': 'Preparing history and attachments…',
        'Поддерживаются шифры AEAD: aes-256-gcm, aes-128-gcm, chacha20-poly1305': 'Supported AEAD ciphers: aes-256-gcm, aes-128-gcm, chacha20-poly1305',
        'Подключаем камеру и микрофон…': 'Connecting camera & mic…',
        'Подключаем камеру…': 'Connecting camera…',
        'Подключаем микрофон…': 'Connecting microphone…',
        'Подключаемся…': 'Connecting…',
        'Подключение защищено HTTPS. Переписка хранится на сервере.': 'Secured via HTTPS. Messages are synced on the server.',
        'Подпись к файлу': 'File caption',
        'Подробнее': 'Details',
        'Подтвердите действие': 'Confirm action',
        'Подтвердите, что вы не робот': 'Verify you are human',
        'Позвонить': 'Call',
        'Позиция видео': 'Video position',
        'Позиция воспроизведения': 'Playback position',
        'Поиск': 'Search',
        'Поиск каналов…': 'Searching channels…',
        'Поиск людей…': 'Searching people…',
        'Политику ПДн': 'Privacy Policy',
        'Получен локальный демо-ответ от Алисы': 'Received local demo reply from Alice',
        'Попробуйте другой запрос': 'Try another query',
        'Попробуйте другой запрос или фильтр': 'Try another query or filter',
        'Попробуйте изменить запрос': 'Try changing your search',
        'Поставить реакцию': 'React',
        'Предпросмотр': 'Preview',
        'Принимаю': 'I accept',
        'Принято сервером': 'Accepted by server',
        'Проверить снова': 'Check again',
        'Проверка отменена': 'Verification cancelled',
        'Проверка резервной копии недоступна в этом браузере': 'Backup verification unavailable in this browser',
        'Проверяем историю и контрольные суммы файлов…': 'Verifying history and file checksums…',
        'Профиль, папки чатов, черновики': 'Profile, chat folders, drafts',
        'Прочитано': 'Read',
        'Псевдоним': 'Nickname',
        'Псевдоним (необязательно)': 'Nickname (optional)',
        'Реакции на сообщение': 'Message reactions',
        'Русский': 'Русский',
        'Сбой передачи блока': 'Chunk transfer failed',
        'Сверьте устройство, сохранившее ключ истории': 'Verify the device that saved the history key',
        'Связь недоступна · повторить': 'Offline · retry',
        'Секретное сообщение': 'Secret message',
        'Секретное сообщение · нужен ключ': 'Secret message · key required',
        'Секретное сообщение · сверьте ключи устройств': 'Secret message · verify device keys',
        'Сервер вернул другой ключ устройства': 'Server returned a different device key',
        'Сервер временно недоступен.': 'Server temporarily unavailable.',
        'Сервер не смог выполнить действие': 'Server could not complete action',
        'Сердце': 'Heart',
        'Сетевой транспорт пока не подключён': 'Network transport not connected yet',
        'Скачать': 'Download',
        'Скачать видео': 'Download video',
        'Скачать файл': 'Download file',
        'Скачать фотографию': 'Download photo',
        'Скопировать адрес': 'Copy handle',
        'Скорость воспроизведения': 'Playback speed',
        'Смешно': 'Funny',
        'Сначала отправьте или уберите исходящие сообщения из личных копий': 'Send or clear outbox messages in personal copies first',
        'Собеседник': 'Contact',
        'Собираем переписки и настройки…': 'Collecting chats & settings…',
        'Согласие на обработку ПДн': 'Personal Data Consent',
        'Создать аккаунт': 'Create account',
        'Сообщение добавлено в исходящие': 'Message added to outbox',
        'Сообщение отправлено': 'Message sent',
        'Сообщение сохранено на устройстве': 'Message saved locally',
        'Сообщения и вложения доступны в вашем аккаунте на разных устройствах.': 'Messages and files sync across your devices.',
        'Сообщения и чаты': 'Messages & chats',
        'Сообщений не найдено': 'No messages found',
        'Сообщения сохраняются локально. Демо-ответы создаются в браузере. Связи с реальными пользователями, сетевых звонков и сквозного шифрования между устройствами в этом режиме нет.': 'Messages stay local. Demo replies run offline with no server connection.',
        'Сохранение отменено': 'Save cancelled',
        'Сохранено на этом устройстве': 'Saved on this device',
        'Список устройств изменился. Откройте проверку ключей снова': 'Device list changed. Re-open device key verification.',
        'Список устройств чата недействителен': 'Invalid chat device list',
        'Статус недоступен': 'Status unavailable',
        'Тайм-аут операции': 'Operation timed out',
        'Текущий пароль истории': 'Current history password',
        'Технические работы': 'Maintenance',
        'У вас новое сообщение': 'You have a new message',
        'Убрать из исходящих': 'Remove from outbox',
        'Убрать реакцию': 'Remove reaction',
        'Уведомления заблокированы в настройках сайта в браузере': 'Notifications are blocked in browser site settings',
        'Увеличить': 'Zoom in',
        'Увеличить фотографию': 'Zoom in photo',
        'Удал.': 'Del.',
        'Уменьшить фотографию': 'Zoom out photo',
        'Устройства изменились. Сверьте отпечатки в профиле чата': 'Devices changed. Re-verify fingerprints in chat profile',
        'Файл не найден в этом браузере': 'File not found in this browser',
        'Файл отсутствует в локальном хранилище': 'File missing from local storage',
        'Фамилия': 'Last name',
        'Фамилия (необязательно)': 'Last name (optional)',
        'Формат, шифрование и расписание': 'Format, encryption & schedule',
        'Хранение на сервере': 'Stored on server',
        'Хранилище занято. Закройте другую вкладку NotChat и обновите страницу.': 'Storage locked. Close another NotChat tab and reload.',
        'Хранилище недоступно': 'Storage unavailable',
        'Чат': 'Chat',
        'Чат из уведомления недоступен': 'Chat from notification is unavailable',
        'Чаты не найдены': 'No chats found',
        'Шифрование копии недоступно в этом браузере': 'Backup encryption unavailable in this browser',
        'Шифрование по ключам устройств': 'Device-key encryption',
        'Шифруем архив .ntbackup…': 'Encrypting .ntbackup archive…',
        'Экспорт 4.4.0 не содержит файлов. Для переноса этой истории нужна копия с вложениями.': 'Export 4.4.0 contains no files. Use a backup with attachments.',
        'Это не поддерживаемая резервная копия NotChat': 'Unsupported NotChat backup file',
        'Это сообщение нельзя переслать': 'This message cannot be forwarded',
        'Hard-порог должен быть не меньше Soft-порога': 'Hard threshold must be >= soft threshold',
        'SMS-вход пока недоступен': 'SMS sign-in is temporarily unavailable',
        'Адрес и видимость может изменить владелец': 'Only the owner can change handle or visibility',
        'Аккаунт недоступен': 'Account unavailable',
        'Аккаунт удалён из-за неактивности': 'Account deleted due to inactivity',
        'В копии — до 40 МБ вложений': 'Up to 40 MB of attachments per backup',
        'В чате включено шифрование по ключам устройств': 'Device-key encryption is enabled in this chat',
        'В чате достигнут предел в 10 000 сообщений': 'Chat limit of 10,000 messages reached',
        'Введите новый пароль от 10 до 128 символов': 'Enter new password (10–128 characters)',
        'Введите номер в международном формате': 'Enter phone number in international format',
        'Введите облачный пароль': 'Enter cloud password',
        'Введите текущий пароль': 'Enter current password',
        'Владелец может удалить чат': 'Only the owner can delete this chat',
        'Вложение не найдено': 'Attachment not found',
        'Вложение с таким ID уже существует': 'Attachment ID already exists',
        'Войдите в NotChat': 'Sign in to NotChat',
        'Восстанавливаемая история превышает доступный объём': 'Restored history exceeds size limit',
        'Восстановление изменено на другом устройстве. Обновите данные': 'Recovery changed on another device. Refresh data.',
        'Восстановление недоступно': 'Recovery unavailable',
        'Восстановление уже настроено': 'Recovery already configured',
        'Восстановленная история изменилась на другом устройстве. Откройте копию заново': 'Restored history changed on another device. Re-open backup.',
        'Выберите другого пользователя': 'Choose another user',
        'Выберите другой аккаунт': 'Choose another account',
        'Выберите участника': 'Select a member',
        'Выберите фоновое фото в формате JPEG': 'Select a JPEG wallpaper photo',
        'Выберите цвет аватара': 'Select an avatar color',
        'Данные входа изменились. Попробуйте ещё раз': 'Login credentials changed. Please try again.',
        'Действие не найдено': 'Action not found',
        'Для восстановления нужен отдельный ключ': 'Separate key required for recovery',
        'Для изменения нужен ключ секретного чата': 'Secret chat key required to edit',
        'Дневной лимит SMS исчерпан': 'Daily SMS limit reached',
        'Достигнут предел хранилища вложений': 'Attachment storage limit reached',
        'Достигнут предел числа чатов или участников': 'Chat or member limit reached',
        'Доступ с вашего IP-адреса ограничен': 'Access from your IP address is restricted',
        'За сутки можно отправить до 20 жалоб. Попробуйте позже': 'Maximum 20 reports per day. Try again later.',
        'Завершите один из сеансов с шифрованием': 'Terminate one encrypted session first',
        'Запрос слишком большой': 'Request payload too large',
        'Запросите новый код': 'Request a new code',
        'Звонок уже завершён': 'Call already ended',
        'Звонок уже принят': 'Call already answered',
        'Изменять можно текстовые сообщения': 'Only text messages can be edited',
        'Используйте от 3 до 32 латинских букв, цифр и подчёркиваний': 'Use 3–32 Latin letters, digits, or underscores',
        'История или настройки изменились во время восстановления. Повторите импорт': 'History or settings changed during restore. Retry import.',
        'Ключ восстановления изменился': 'Recovery key changed',
        'Ключ уже зарегистрирован для другого аккаунта': 'Key already registered for another account',
        'Ключ устройства для этой сессии уже привязан': 'Device key already bound to this session',
        'Ключ устройства изменился. Войдите в аккаунт заново': 'Device key changed. Sign in again.',
        'Контрольная сумма запроса не совпадает с DPoP': 'Request body digest mismatches DPoP proof',
        'Конфликт сообщения': 'Message conflict',
        'Копии или настройки изменились. Откройте резервные копии заново': 'Backups or settings changed. Re-open backups.',
        'Личная копия доступна только вам': 'Personal copy is private to you',
        'Личная копия не публикуется': 'Personal copy cannot be published',
        'Межсайтовый запрос заблокирован': 'Cross-site request blocked',
        'Можно менять только свои сообщения': 'You can only modify your own messages',
        'Можно создать до 12 папок': 'Up to 12 folders allowed',
        'На сервере идут технические работы': 'Server is under maintenance',
        'Не удалось отправить SMS': 'Failed to send SMS',
        'Не удалось прочитать вложение': 'Failed to read attachment',
        'Не удалось прочитать фоновое фото': 'Failed to read wallpaper image',
        'Неверное решение Proof-of-Work': 'Invalid Proof-of-Work solution',
        'Неверный CSRF-токен сессии': 'Invalid session CSRF token',
        'Неверный облачный пароль': 'Incorrect cloud password',
        'Недействительная подпись устройства (DPoP)': 'Invalid device DPoP signature',
        'Недействительный токен Proof-of-Work': 'Invalid Proof-of-Work token',
        'Недостаточно прав': 'Insufficient permissions',
        'Неизвестная реакция': 'Unknown reaction',
        'Неизвестное действие': 'Unknown action',
        'Некорректная папка': 'Invalid folder',
        'Некорректное состояние активности': 'Invalid presence state',
        'Некорректные данные подписи DPoP': 'Malformed DPoP payload',
        'Некорректные данные секретного сообщения': 'Invalid secret message payload',
        'Некорректные данные соединения': 'Invalid WebRTC signaling payload',
        'Некорректные настройки': 'Invalid settings',
        'Некорректный запрос': 'Malformed request',
        'Некорректный идентификатор папки': 'Invalid folder ID',
        'Некорректный ключ устройства (DPoP)': 'Invalid device DPoP key',
        'Некорректный конверт ключей': 'Invalid key envelope',
        'Некорректный номер сообщения': 'Invalid message ID',
        'Некорректный тип входа': 'Invalid sign-in type',
        'Некорректный токен устройства': 'Invalid device token',
        'Некорректный формат minversion': 'Invalid minversion format',
        'Некорректный формат подписи DPoP': 'Invalid DPoP signature format',
        'Новый код можно запросить через 90 секунд': 'You can request a new code in 90 seconds',
        'Номер уже используется': 'Phone number already in use',
        'Номер уже используется. Войдите в аккаунт': 'Phone already registered. Sign in instead.',
        'Нужны права администратора': 'Admin privileges required',
        'Обмен ключами доступен в личном чате': 'Key exchange is available in direct chats',
        'Один из участников уже занят': 'One of the participants is busy',
        'Ожидается JSON': 'JSON payload expected',
        'Откройте NotChat по основному адресу': 'Open NotChat via its primary origin',
        'Откройте личный чат': 'Open a direct chat',
        'Отправка сообщений в этот чат ограничена': 'Sending messages to this chat is restricted',
        'Отсутствует защитный заголовок веб-версии': 'Missing web security header',
        'Отсутствует криптографическая подпись запроса (DPoP)': 'Missing DPoP cryptographic signature',
        'Очистка доступна в личном чате': 'Clearing is available in direct chats',
        'Пароль должен содержать от 10 до 128 символов': 'Password must be 10 to 128 characters',
        'Пароль истории изменён. Откройте историю новым паролем': 'History password changed. Unlock with new password.',
        'Пароль уже изменён': 'Password already changed',
        'Повреждённый ключ DPoP сеанса': 'Corrupted session DPoP key',
        'Повторное использование Proof-of-Work': 'Proof-of-Work replay rejected',
        'Повторное использование подписи DPoP запрещено': 'DPoP proof replay rejected',
        'Подтвердите автоудаление аккаунта': 'Confirm account auto-deletion setting',
        'Подтвердите согласие с Пользовательским соглашением и отдельным Согласием на обработку ПДн': 'Accept the Terms of Service and Personal Data Consent',
        'Подтвердите удаление аккаунта': 'Confirm account deletion',
        'Пользователь не найден': 'User not found',
        'Проверка браузера (PoW) истекла. Повторите отправку': 'Browser Proof-of-Work expired. Retry.',
        'Проверьте SMS-код': 'Check your SMS code',
        'Проверьте данные жалобы': 'Check report fields',
        'Проверьте имя пользователя и пароль': 'Check your username and password',
        'Проверьте настройки приватности': 'Check privacy settings',
        'Проверьте номер и облачный пароль, если он установлен': 'Check your phone number and cloud password',
        'Пройдите проверку безопасности': 'Complete security verification',
        'Просроченная или неверная подпись DPoP': 'Expired or invalid DPoP signature',
        'Публиковать могут администраторы канала': 'Only channel admins can post',
        'Регистрация новых аккаунтов временно закрыта': 'New account registrations are temporarily closed',
        'С этим пользователем нельзя начать чат': 'Cannot start a chat with this user',
        'Сеанс входа истёк. Запросите SMS-код заново': 'Sign-in session expired. Request a new SMS code.',
        'Секретное сообщение должно быть полностью зашифровано': 'Secret message must be fully encrypted',
        'Секретное сообщение нельзя переслать': 'Secret message cannot be forwarded',
        'Сессия истекла. Войдите снова': 'Session expired. Sign in again.',
        'Слишком много запросов проверки. Повторите через несколько минут': 'Too many verification requests. Try again in a few minutes.',
        'Слишком много запросов. Повторите позже.': 'Too many requests. Try again later.',
        'Слишком много запросов. Попробуйте позже': 'Too many requests. Try again later.',
        'Слишком много неверных попыток. Запросите новый SMS-код': 'Too many wrong attempts. Request a new SMS code.',
        'Слишком много открытых страниц': 'Too many concurrent requests',
        'Слишком много попыток. Повторите через несколько минут': 'Too many attempts. Try again in a few minutes.',
        'Сначала зарегистрируйте ключ этого устройства': 'Register this device key first',
        'Собеседник ограничил входящие звонки': 'Recipient restricted incoming calls',
        'Собеседнику нужно открыть чат в обновлённой версии': 'Recipient must open chat in an updated version',
        'Содержимое личной копии должно быть зашифровано': 'Personal copy contents must be encrypted',
        'Сообщение зашифровано с ключом другого устройства': 'Message encrypted with another device key',
        'Сообщение изменилось. Обновите историю': 'Message changed. Refresh history.',
        'Сообщение не найдено': 'Message not found',
        'Сообщение недоступно': 'Message unavailable',
        'Сообщение с таким ID уже существует': 'Message ID already exists',
        'Список устройств изменился. Обновите ключи чата': 'Device list changed. Refresh chat keys.',
        'Страница не найдена': 'Page not found',
        'Текущий пароль неверен': 'Current password is incorrect',
        'Требуется корректный публичный ключ браузера (ECDSA P-256)': 'Valid browser public key (ECDSA P-256) required',
        'Требуется криптографическая привязка браузера (DPoP)': 'Cryptographic browser binding (DPoP) required',
        'Требуется проверка браузера (Proof-of-Work)': 'Browser Proof-of-Work required',
        'У одного из участников достигнут предел чатов': 'A participant reached their chat limit',
        'Уведомления ещё не подключены на сервере': 'Push notifications not configured on server',
        'Удалить чат может его владелец': 'Only the chat owner can delete it',
        'Укажите ID или имя пользователя': 'Specify user ID or @username',
        'Укажите latestVersion': 'Specify latestVersion',
        'Укажите до 11 других участников': 'Specify up to 11 other participants',
        'Укажите номер телефона': 'Enter phone number',
        'Укажите подтверждаемый документ': 'Specify document to confirm',
        'Укажите публичный ключ устройства': 'Specify device public key',
        'Укажите сообщение': 'Enter a message',
        'Укажите чат': 'Specify a chat',
        'Фон уже изменился на другом устройстве': 'Wallpaper already updated on another device',
        'Фоновое фото недоступно': 'Wallpaper photo unavailable',
        'Чат не найден': 'Chat not found',
        'Чат недоступен': 'Chat unavailable',
        'Чат с таким ID уже существует': 'Chat ID already exists',
        'Черновик изменён на другом устройстве': 'Draft changed on another device',
        'Эта часть списка авторов уже отличается': 'This author list segment already differs',
        'Это имя пользователя уже занято': 'This username is already taken',
        'Это не личная копия': 'Not a personal archive copy',
        'Это обращение уже сохранено с другими данными': 'Report ID already exists with different payload',
        'Это служебное сообщение': 'This is a system message',
        'Этот ID уже занят вложением': 'Attachment ID already in use',
        'Этот ID уже занят сообщением': 'Message ID already in use',
        'Этот адрес зарезервирован системой': 'This handle is reserved by the system',
        'Этот адрес уже занят': 'This handle is already taken',
        'Этот номер уже зарегистрирован. Войдите снова': 'This phone number is already registered. Sign in again.',
        'Для восстановления нужен отдельный ключ': 'A separate recovery key is required',
        'Введите название папки': 'Enter folder name',
        'Тестовая версия мессенджера, которая работает без сервера и внешних библиотек. Аккаунт': 'Test messenger mode running without a server or external libraries. Account',
        'уже создан на этом устройстве.': 'is already created on this device.',
        'История появится в личных копиях чатов и заменит предыдущие личные копии. Общая переписка с собеседниками сохранится. Восстановление можно отменить.': 'History will appear in private chat copies and replace previous private copies. Shared chat threads with contacts remain intact. Restore can be undone.',
        'Сохраняем копию и вложения…': 'Saving backup and attachments…',
        'Удалить текущие личные копии вместе с изменениями и вернуть историю и настройки до восстановления?': 'Delete current private copies along with recent changes and revert history and settings to before restore?',
        'Размер файла превышает 8 МБ': 'File size exceeds 8 MB',
        'Вход': 'Sign in',
        'Пользовательское соглашение': 'Terms of Service',
        'История превышает предел копии в 64 МБ': 'History exceeds the 64 MB backup limit',
        'Резервная копия превышает 64 МБ': 'Backup exceeds 64 MB',
        'Выберите резервную копию NotChat размером до 64 МБ': 'Choose a NotChat backup file up to 64 MB',
        'В упрощённом хранилище — файлы до 1 МБ': 'Lightweight storage supports files up to 1 MB',
        'Выберите чат': 'Select a chat',
        'Голосовое.': 'Voice message.',
        '🔒 Сервер NotChat · IP скрыт · DTLS-SRTP': '🔒 NotChat Relay · IP hidden · DTLS-SRTP',
        '🔒 Защищённый канал DTLS-SRTP': '🔒 Encrypted DTLS-SRTP tunnel',
        'Ссылка слишком длинная для QR-кода': 'Link is too long for a QR code',
        'Не удалось создать PNG': 'Failed to generate PNG',
        'Вкл (браузер)': 'On (browser)',
        'Напишите сообщение': 'Write a message',
        'Вложение должно быть не больше 8 МБ': 'Attachment must not exceed 8 MB',
        'Выберите изображение до 150 КБ': 'Choose an image up to 150 KB',
        'Бэкап:': 'Backup:',
        'в сети': 'online',
        'изменено': 'edited',
        'демо': 'demo',
        'из исходящих': 'from outbox',
        'Ответ из исходящих': 'Outbox reply',
        'сначала сверьте ключи устройств в профиле чата': 'verify device keys in chat profile first',
        'неизвестный формат шифрования': 'unknown encryption format',
        'размер вложения не совпадает': 'attachment size mismatch',
        'Слишком много запросов. Попробуйте позже.': 'Too many requests. Try again later.',
        'Аккаунт удалён': 'Account deleted',
        'Веб-версия': 'Web version',
        'Веб-версия (DPoP)': 'Web version (DPoP)',
        'Веб-версия (облачный пароль)': 'Web version (cloud password)',
        'Выход из веб-версии': 'Web sign-out',
        'Выход из приложения': 'App sign-out',
        'Для входа укажите номер телефона и код из SMS': 'Enter phone number and SMS code to sign in',
        'Для регистрации укажите номер телефона и код из SMS': 'Enter phone number and SMS code to sign up',
        'Завершено выбранное устройство': 'Selected device terminated',
        'Завершены все остальные устройства': 'All other devices terminated',
        'Идентификатор папки': 'Folder ID',
        'Имя файла': 'Filename',
        'Личная копия': 'Personal copy',
        'Неверный пароль при попытке удаления аккаунта': 'Wrong password on account deletion attempt',
        'Неверный текущий пароль при смене облачного пароля': 'Wrong current password on cloud password change',
        'Некорректный источник запроса': 'Invalid request origin',
        'Некорректный ключ устройства': 'Invalid device key',
        'Облачный пароль обновлён': 'Cloud password updated',
        'Облачный пароль снят': 'Cloud password removed',
        'Описание звонка': 'Call description',
        'Получатель жалобы': 'Report target',
        'Пользователь с таким именем не найден в NotChat': 'User with this username not found in NotChat',
        'Приложение (облачный пароль)': 'App (cloud password)',
        'Причина жалобы': 'Report reason',
        'Сервер не смог обработать запрос': 'Server could not process the request',
        'Удалённый аккаунт': 'Deleted account',
        'Ключ сообщения должен быть защищён этим устройством': 'Message key must be protected by this device',
        'Неизвестное действие восстановления': 'Unknown recovery action',
        'Некорректные зашифрованные данные восстановления': 'Invalid encrypted recovery data',
        'Некорректный ключ восстановления': 'Invalid recovery key',
        'Передайте до 50 ключей сообщений': 'Pass up to 50 message keys',
        'Слишком много получателей ключа': 'Too many key recipients',
        'Смена пароля не должна менять ключ истории': 'Password change must not alter history key',
        'Это не личная переписка': 'Not a direct chat',
        'Файл передан на диск не полностью': 'File was not completely written to disk',
        'Файл резервной копии слишком большой': 'Backup file is too large',
        'Нарушен порядок передачи файла': 'File transfer chunk out of order',
        'Не удалось открыть сохранение файла': 'Failed to open file save destination',
        'Не удалось подготовить файл': 'Failed to prepare file',
        'Не удалось прочитать часть файла': 'Failed to read file chunk',
        'Недостаточно места или не удалось подготовить файл': 'Insufficient storage or failed to prepare file',
        'Передача файла уже завершена': 'File transfer already completed',
        'Проверьте имя файла': 'Check filename',
        'Размер файла превышает предел копии': 'File size exceeds backup limit',
        'Файл передан не полностью': 'File transfer incomplete',
        'не найден в кэше (нужна сеть)': 'not found in cache (network required)',
        'Для создания групп и каналов привяжите номер телефона': 'Link a phone number to create groups and channels',
        'Выход': 'Sign out',
        'Статус': 'Status',
        'Не задан': 'Not set',
        'Включён': 'Enabled',
        'Оффлайн-режим · Кэш доступен': 'Offline mode · Cached chats available',
        'Оффлайн-режим · Сообщения уйдут при подключении': 'Offline mode · Messages will send when online',
        'Соединение восстановлено': 'Connection restored',
        'Проверяем соединение…': 'Checking connection…',
        'Обновить': 'Retry'
    };

    const RU_EN_PATTERNS = [
        [/^Оффлайн-режим · В очереди: (\d+)$/, 'Offline mode · Queued: $1'],
        [/^Без номера телефона можно писать не более (\d+) людям в день\. Привяжите номер в настройках$/, 'Without a phone number, you can message at most $1 people per day. Link your phone in Settings'],
        [/^Проверьте поле «(.+)»$/, (_, f) => 'Check the "' + translateText(f) + '" field'],
        [/^Версия ([^·]+?)(?:\s*·\s*Build (\d+))?(?:\s*·\s*(.+))?$/, (_, v, b, s) => 'Version ' + v.trim() + (b ? ' · Build ' + b : '') + (s ? ' · ' + translateText(s) : '')],
        [/^Загрузка… (\d+)% · (.+) из (.+)$/, (_, p, a, b) => 'Downloading… ' + p + '% · ' + translateText(a) + ' of ' + translateText(b)],
        [/^Загрузка… (.+)$/, (_, a) => 'Downloading… ' + translateText(a)],
        [/^Некорректное значение (.+)$/, 'Invalid value $1'],
        [/^Подключено \(([^)]+) мс\) · папка (.+)$/, 'Connected ($1 ms) · folder $2'],
        [/^Сообщения · всего (\d+)$/, 'Messages · total $1'],
        [/^Неподдерживаемый протокол:\s*(.+)$/, 'Unsupported protocol: $1'],
        [/^(.+) будет удалён из чата\.$/, '$1 will be removed from the chat.'],
        [/^Файл «(.+)» не сохранён на устройстве\. Подключитесь к сети для полной копии$/, 'File "$1" is not stored on this device. Go online for a full backup.'],
        [/^Вложение «(.+)» повреждено$/, 'Attachment "$1" is corrupted'],
        [/^Не найдено вложение «(.+)»\. Резервная копия не создана\.$/, 'Attachment "$1" not found. Backup was not created.'],
        [/^История «(.+)» не сохранена:\s*(.+)$/, (_, a, b) => 'History "' + a + '" was not saved: ' + translateText(b)],
        [/^Файл «(.+)» не найден в кэше \(нужна сеть\)$/, 'File "$1" not found in cache (network required)'],
        [/^Копия защищена паролем\. До (.+) на файл, до 40 МБ вложений; файл копии — до 64 МБ$/, 'Password-protected backup. Up to $1 per file, up to 40 MB attachments; archive up to 64 MB'],
        [/^Копия — JSON-файл без шифрования\. До (.+) на файл, до 40 МБ вложений; файл копии — до 64 МБ$/, 'Unencrypted JSON backup. Up to $1 per file, up to 40 MB attachments; archive up to 64 MB'],
        [/^Ответ:\s*(.+)$/, 'Reply: $1'],
        [/^Не все ключи истории сохранены:\s*(.+)$/, 'Not all history keys were saved: $1'],
        [/^Подготовлено чатов:\s*(.+)$/, 'Prepared chats: $1'],
        [/^Подготовлено вложений:\s*(.+)$/, 'Prepared attachments: $1'],
        [/^Сохранено вложений:\s*(.+)$/, 'Saved attachments: $1'],
        [/^Сохраняем ключи сообщений:\s*(.+)$/, 'Saving message keys: $1'],
        [/^Восстановлено сообщений:\s*(.+)$/, 'Restored messages: $1'],
        [/^Проверяем историю:\s*(.+)$/, 'Verifying history: $1'],
        [/^Полная копия подготовлена · (.+)$/, 'Full backup ready · $1'],
        [/^Отправлено:\s*(.+)$/, 'Sent: $1'],
        [/^Получено:\s*(.+)$/, 'Received: $1'],
        [/^Соединения:\s*(.+)$/, 'Connections: $1'],
        [/^Время:\s*(.+)$/, 'Time: $1'],
        [/^Активен · (.+)$/, 'Active · $1'],
        [/^(.+) · на устройстве$/, '$1 · on device'],
        [/^(.+) · отвечает локально$/, '$1 · local reply'],
        [/^Вложение «(.+)» (.+)$/, (_, a, b) => 'Attachment "' + a + '" ' + translateText(b)],
        [/^Файл «(.+)» (.+)$/, (_, a, b) => 'File "' + a + '" ' + translateText(b)],
        [/^История «(.+)» (.+)$/, (_, a, b) => 'History "' + a + '" ' + translateText(b)],
        [/^Не найдено вложение «(.+)»$/, 'Attachment "$1" not found'],
        [/^(.+) — не найдено в кэше \(нужна сеть\)$/, '$1 — not cached (network required)'],
        [/^(\d+) (?:чат|чата|чатов) · (\d+) (?:сообщение|сообщения|сообщений) · (\d+) (?:вложение|вложения|вложений)$/, '$1 chats · $2 messages · $3 files'],
        [/^(@[^ ]+) · (\d+) (?:чат|чата|чатов) · (\d+) (?:сообщение|сообщения|сообщений) · (\d+) (?:вложение|вложения|вложений) \((.+)\)$/, '$1 · $2 chats · $3 messages · $4 files ($5)'],
        [/^(\d+) сообщений · (\d+) вложений$/, '$1 messages · $2 files'],
        [/^(\d+) из (\d+) · (.+)$/, '$1 of $2 · $3'],
        [/^(\d+)\s+из\s+(\d+)$/, '$1 of $2'],
        [/^(\d+)\s+найдено$/, '$1 found'],
        [/^(\d+)\s*мс$/, '$1 ms'],
        [/^(Нравится|Не нравится|Сердце|Огонь|Смешно|Аплодисменты|Грустно|Плохо)(?::\s*(\d+))?\.\s*(Убрать реакцию|Поставить реакцию)$/, (_, name, count, act) => translateText(name) + (count ? ': ' + count : '') + '. ' + translateText(act)],
        [/^Пароль (копии|истории) — от 12 до 256 символов$/, (_, kind) => (kind === 'копии' ? 'Backup' : 'History') + ' password must be 12–256 chars'],
        [/^Ошибка загрузки:\s*(.+)$/, 'Download error: $1'],
        [/^Ошибка загрузки (.+)$/, 'Download error: $1'],
        [/^Ошибка сохранения:\s*(.+)$/, 'Save error: $1'],
        [/^Ошибка сохранения (.+)$/, 'Save error: $1'],
        [/^Не удалось сохранить файл:\s*(.+)$/, 'Failed to save file: $1'],
        [/^Аппаратный ключ Android #(.+)$/, 'Android Hardware Key #$1'],
        [/^Ключ браузера #(.+)$/, 'Browser Key #$1'],
        [/^@([^\s]+) — не найден в NotChat$/, '@$1 — not found in NotChat'],
        [/^Папок:\s*(\d+)$/, 'Folders: $1'],
        [/^Чатов:\s*(\d+)$/, 'Chats: $1'],
        [/^В очереди:\s*(\d+)$/, 'Queued: $1'],
        [/^Повторить \((\d+) с\)$/, 'Resend ($1 s)'],
        [/^Загрузить · (.+)$/, 'Download · $1'],
        [/^Ответ · (.+)$/, 'Reply · $1'],
        [/^Черновик:\s*(.+)$/, 'Draft: $1'],
        [/^Исходящее · (.+)$/, 'Outbox · $1'],
        [/^(.+) печатает…$/, '$1 typing…'],
        [/^Аудиозвонок · (.+)$/, 'Audio call · $1'],
        [/^Видеозвонок · (.+)$/, 'Video call · $1'],
        [/^Переслано от (.+)$/, 'Forwarded from $1'],
        [/^Ключ восстановления · (.+)$/, 'Recovery key · $1'],
        [/^Ссылка:\s*(.+)$/, 'Link: $1'],
        [/^Прикрепить файлы · до (.+)$/, 'Attach files · up to $1'],
        [/^Предел для файла — (.+)$/, 'File size limit — $1'],
        [/^Предпросмотр (.+)$/, 'Preview $1'],
        [/^Открыть фотографию (.+)$/, 'Open photo $1'],
        [/^Бэкап:\s*(.+)$/, 'Backup: $1'],
        [/^Вкл \((.+)\)$/, 'On ($1)'],
        [/^Код-пароль · (.+)$/, 'Passcode · $1'],
        [/^Бэкап (.+)$/, 'Backup $1'],
        [/^(\d+)\s*участн\.$/, '$1 members'],
        [/^(Группа|Канал)\s*·\s*(\d+)\s*участн\.$/, (_, k, c) => (k === 'Группа' ? 'Group' : 'Channel') + ' · ' + c + ' members'],
        [/^Подготовка вложений:\s*(\d+\/\d+)$/, 'Preparing attachments: $1'],
        [/^Загрузка файла (\d+\/\d+):\s*(.+)$/, 'Uploading file $1: $2'],
        [/^(.+?) КБ$/, '$1 KB'],
        [/^(.+?) МБ$/, '$1 MB'],
        [/^(.+?) ГБ$/, '$1 GB'],
        [/^(\d+) Б$/, '$1 B'],
        [/^(\d+) КБ занято$/, '$1 KB used'],
        [/^(.+?) МБ занято$/, '$1 MB used'],
        [/^был\(а\) в сети (.+)$/, 'last seen $1'],
        [/^был\(а\) сегодня в (.+)$/, 'last seen today at $1'],
        [/^был\(а\) вчера в (.+)$/, 'last seen yesterday at $1'],
        [/^был\(а\) недавно$/, 'last seen recently'],
        [/^был\(а\) (.+)$/, 'last seen $1'],
        [/^Вас добавили в (канал|группу)$/, (_, p) => 'You were added to the ' + (p === 'канал' ? 'channel' : 'group')],
        [/^Вы вступили в (канал|группу)$/, (_, p) => 'You joined the ' + (p === 'канал' ? 'channel' : 'group')],
        [/^(.+) добавлен\(а\) в (канал|группу)$/, (_, u, p) => u + ' was added to the ' + (p === 'канал' ? 'channel' : 'group')],
        [/^(.+) вступил\(а\) в (канал|группу)$/, (_, u, p) => u + ' joined the ' + (p === 'канал' ? 'channel' : 'group')]
    ];

    function translateText(raw) {
        if (typeof raw !== 'string' || !raw) return raw;
        const m = raw.match(/^(\s*)([\s\S]*?)(\s*)$/);
        if (!m || !m[2]) return raw;
        const core = m[2];
        if (Object.hasOwn(RU_EN_EXACT, core)) return m[1] + RU_EN_EXACT[core] + m[3];
        for (const [rx, rep] of RU_EN_PATTERNS) {
            if (rx.test(core)) {
                return m[1] + core.replace(rx, rep) + m[3];
            }
        }
        return raw;
    }

    const origText = typeof WeakMap !== 'undefined' ? new WeakMap() : null;
    const origAttrs = typeof WeakMap !== 'undefined' ? new WeakMap() : null;
    let observer = null;
    let applying = false;

    function shouldSkipTextNode(node) {
        const el = node.parentElement;
        if (!el) return true;
        if (el.closest('script,style,code,pre,textarea,[data-no-i18n],.message-text,#pin-text,#context-text,.call-person,#profile-name')) return true;
        if (el.closest('.classic-profile-hero h3')) return !origText?.has(node) && (node.nodeValue || '').trim() !== 'Избранное';
        return false;
    }

    function shouldSkipElementTree(el) {
        return Boolean(el.closest('script,style,code,pre,[data-no-i18n]'));
    }

    function syncNodeToLang(node, lang) {
        if (!node) return;
        if (node.nodeType === 3) {
            if (shouldSkipTextNode(node)) return;
            if (lang === 'en') {
                const cur = node.nodeValue || '';
                const translated = translateText(cur);
                if (translated !== cur) {
                    origText.set(node, cur);
                    node.nodeValue = translated;
                }
            } else if (origText.has(node)) {
                const saved = origText.get(node);
                if (node.nodeValue !== saved) node.nodeValue = saved;
            }
            return;
        }
        if (node.nodeType !== 1 || shouldSkipElementTree(node)) return;
        let savedMap = origAttrs.get(node);
        for (const attr of ['placeholder', 'title', 'aria-label', 'alt']) {
            if (!node.hasAttribute(attr)) continue;
            const cur = node.getAttribute(attr) || '';
            if (lang === 'en') {
                const trVal = translateText(cur);
                if (trVal !== cur) {
                    if (!savedMap) { savedMap = {}; origAttrs.set(node, savedMap); }
                    if (!(attr in savedMap)) savedMap[attr] = cur;
                    node.setAttribute(attr, trVal);
                }
            } else if (savedMap && attr in savedMap) {
                node.setAttribute(attr, savedMap[attr]);
            }
        }
        for (let ch = node.firstChild; ch; ch = ch.nextSibling) {
            syncNodeToLang(ch, lang);
        }
    }

    function hasChosenLang() {
        try {
            const v = root.localStorage?.getItem?.(LANG_KEY);
            return v === 'ru' || v === 'en';
        } catch { return false; }
    }
    function currentLang() {
        try {
            const v = root.localStorage?.getItem?.(LANG_KEY);
            return v === 'en' ? 'en' : 'ru';
        } catch { return 'ru'; }
    }
    function t(key, vars) {
        const l = currentLang();
        let str = (DICT[l] && DICT[l][key]) || DICT.ru[key] || key;
        if (vars && typeof vars === 'object') {
            for (const [k, v] of Object.entries(vars)) str = str.replaceAll('{' + k + '}', String(v));
        }
        return str;
    }
    function ensureObserver(doc, lang) {
        if (!doc?.body || typeof root.MutationObserver !== 'function') return;
        if (lang !== 'en') {
            if (observer) { observer.disconnect(); observer = null; }
            return;
        }
        if (observer) return;
        observer = new root.MutationObserver(records => {
            if (applying || currentLang() !== 'en') return;
            applying = true;
            try {
                for (const rec of records) {
                    if (rec.type === 'characterData') syncNodeToLang(rec.target, 'en');
                    else if (rec.type === 'attributes') syncNodeToLang(rec.target, 'en');
                    else if (rec.type === 'childList') {
                        for (const added of rec.addedNodes) syncNodeToLang(added, 'en');
                    }
                }
            } finally { applying = false; }
        });
        observer.observe(doc.body, {
            childList: true, subtree: true, characterData: true,
            attributes: true, attributeFilter: ['placeholder', 'title', 'aria-label', 'alt']
        });
    }
    function syncNativeLang(lang) {
        try { root.NotChatAndroid?.setSecurityPrefs?.(JSON.stringify({ lang })); } catch {}
    }
    if (typeof root.addEventListener === 'function') {
        root.addEventListener('load', () => syncNativeLang(currentLang()));
    }
    function applyDom(targetDoc = root.document) {
        if (!targetDoc?.body) return;
        const l = currentLang();
        if (targetDoc.documentElement) targetDoc.documentElement.lang = l;
        if (targetDoc === root.document) syncNativeLang(l);
        applying = true;
        try {
            syncNodeToLang(targetDoc.body, l);
            const privLabel = targetDoc.getElementById?.('priv-call-relay-label');
            const privSub = targetDoc.getElementById?.('priv-call-relay-sub');
            if (privLabel) privLabel.textContent = t('callRelayLabel');
            if (privSub) privSub.textContent = t('callRelaySub');
        } finally { applying = false; }
        ensureObserver(targetDoc, l);
    }
    function setLang(code) {
        const next = code === 'en' ? 'en' : 'ru';
        try { root.localStorage?.setItem?.(LANG_KEY, next); } catch {}
        applyDom(root.document);
        syncNativeLang(next);
        try { root.dispatchEvent?.(new CustomEvent('notchat-lang-change', { detail: { lang: next } })); } catch {}
        return next;
    }
    function generateAccessKey() {
        const alpha = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
        const rnd = new Uint8Array(24);
        root.crypto.getRandomValues(rnd);
        let raw = '';
        for (let i = 0; i < rnd.length; i++) raw += alpha[rnd[i] & 31];
        return 'NCK-' + raw.match(/.{1,4}/g).join('-');
    }
    function showWelcomeGate() {
        if (!root.document?.body || !root.localStorage || hasChosenLang()) {
            applyDom(root.document);
            return Promise.resolve(currentLang());
        }
        return new Promise(resolve => {
            const doc = root.document;
            let picked = currentLang();
            const gate = doc.createElement('section');
            gate.className = 'welcome-gate';
            gate.setAttribute('aria-label', 'Welcome');
            const renderCard = () => {
                const d = DICT[picked] || DICT.ru;
                gate.innerHTML = `
                    <div class="welcome-inner">
                        <div class="welcome-brand"><img src="4.7.1/assets/logo.png" width="46" height="33" alt=""><span>Not<span class="wordmark-accent">Chat</span></span></div>
                        <h1 class="welcome-title">${d.welcomeTitle}</h1>
                        <p class="welcome-sub">${d.welcomeSub}</p>
                        <div class="welcome-langs" role="radiogroup" aria-label="${d.welcomeTitle}">
                            <button type="button" class="welcome-lang-btn${picked === 'ru' ? ' is-active' : ''}" data-welcome-lang="ru" aria-pressed="${picked === 'ru'}"><strong>Русский</strong><small>RU</small></button>
                            <button type="button" class="welcome-lang-btn${picked === 'en' ? ' is-active' : ''}" data-welcome-lang="en" aria-pressed="${picked === 'en'}"><strong>English</strong><small>EN</small></button>
                        </div>
                        <button type="button" class="primary-button welcome-continue" data-welcome-go>${d.welcomeContinue}</button>
                    </div>`;
            };
            renderCard();
            gate.addEventListener('click', ev => {
                const langBtn = ev.target.closest('[data-welcome-lang]');
                if (langBtn) {
                    picked = langBtn.dataset.welcomeLang === 'en' ? 'en' : 'ru';
                    renderCard();
                    return;
                }
                if (ev.target.closest('[data-welcome-go]')) {
                    setLang(picked);
                    gate.remove();
                    resolve(picked);
                }
            });
            doc.body.append(gate);
            gate.querySelector('[data-welcome-go]')?.focus();
        });
    }

    root.NotChatI18n = {
        LANG_KEY,
        hasChosen: hasChosenLang,
        lang: currentLang,
        setLang,
        t,
        translateText,
        applyDom,
        generateAccessKey,
        showWelcomeGate
    };

    Object.assign(root.NotChatLocal = root.NotChatLocal || {}, { VERSION, initialState, validateState, demoReply, ChatStore, uid, LIMITS, firstCharacter, REACTIONS, reactionsOf, AVATAR_TONES, safeImageDataUrl });
    if (typeof module !== 'undefined' && module.exports) module.exports = root.NotChatLocal;
})(globalThis);
