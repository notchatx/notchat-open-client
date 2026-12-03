(function () {
    'use strict';
    const $ = id => document.getElementById(id);
    const esc = value => String(value ?? '').replace(/[&<>"']/g, c => ({ '&':'&amp;', '<':'&lt;', '>':'&gt;', '"':'&quot;', "'":'&#39;' })[c]);
    const toneAttribute = tone => NotChatLocal.AVATAR_TONES.includes(tone) ? `data-avatar-tone="${tone}"` : '';
    const time = value => new Date(value).toLocaleString(globalThis.NotChatI18n?.lang?.() === 'en' ? 'en-US' : 'ru-RU');
    const scopes = '<option value="all">Все</option><option value="contacts">Мои контакты</option><option value="nobody">Никто</option>';

    function dialog(id, title, html, opts = {}) {
        const panel = document.createElement('dialog');
        const sheet = opts.sheet !== false;
        const back = opts.back || '';
        const closable = opts.closable !== false;
        panel.id = id;
        panel.setAttribute('aria-label', title);
        if (opts.raw) {
            panel.innerHTML = html;
        } else if (sheet) {
            panel.className = 'classic-sheet';
            const backBtn = closable ? `<button class="icon-button classic-nav-left" type="button" aria-label="${back ? 'Назад' : 'Закрыть'}" ${back ? `data-back="${esc(back)}"` : `data-close="${id}"`}><svg class="icon" viewBox="0 0 24 24"><path d="m15 5-7 7 7 7"/></svg></button>` : '';
            const rightBtn = opts.rightHtml || (closable ? `<button class="icon-button classic-nav-right" type="button" aria-label="Закрыть" data-close="${id}"><svg class="icon" viewBox="0 0 24 24"><path d="M6 6l12 12M18 6 6 18"/></svg></button>` : '');
            panel.innerHTML = `<header class="classic-topbar">${backBtn}<h2>${title}</h2>${rightBtn}</header><div class="classic-body">${html}</div>`;
        } else {
            panel.innerHTML = `<div class="dialog-heading"><h2>${title}</h2>${closable ? `<button class="icon-button" type="button" aria-label="Закрыть" data-close="${id}">×</button>` : ''}</div>${html}`;
        }
        document.body.append(panel);
        return panel;
    }
    function button(label, action, value = '', cls = 'secondary-button') {
        return `<button type="button" class="${cls}" data-feature="${action}" data-value="${esc(value)}">${label}</button>`;
    }
    function actionRow(label, action, value = '', svgPath = '', cls = '') {
        return `<button type="button" class="classic-action-row${cls ? ' ' + cls : ''}" data-feature="${action}" data-value="${esc(value)}">` +
            (svgPath ? `<svg class="icon" viewBox="0 0 24 24" aria-hidden="true">${svgPath}</svg>` : '') +
            `<span>${label}</span></button>`;
    }
    function readData(file) {
        return new Promise((resolve, reject) => {
            const reader = new FileReader();
            reader.onload = () => resolve(reader.result);
            reader.onerror = () => reject(new Error('Не удалось прочитать файл'));
            reader.readAsDataURL(file);
        });
    }

    async function resizedPhoto(file, max = 256) {
        if (!file || !/^image\/(?:png|jpeg|webp)$/.test(file.type) || file.size > 12 * 1024 * 1024) throw new Error('Выберите PNG, JPEG или WebP до 12 МБ');
        const image = await createImageBitmap(file);
        const scale = Math.min(1, max / Math.max(image.width, image.height));
        const canvas = document.createElement('canvas');
        canvas.width = Math.max(1, Math.round(image.width * scale));
        canvas.height = Math.max(1, Math.round(image.height * scale));
        canvas.getContext('2d').drawImage(image, 0, 0, canvas.width, canvas.height);
        image.close();
        return canvas.toDataURL('image/jpeg', .78);
    }

    let nativeSaving = false;
    async function save(url, name) {
        const native = globalThis.NotChatAndroid;
        if (!native || (typeof native.save !== 'function' && typeof native.beginSave !== 'function')) return false;
        if (nativeSaving) throw new Error('Завершите предыдущее сохранение');
        nativeSaving = true;
        try {
        const response = await fetch(url);
        if (!response.ok) throw new Error('Не удалось скачать файл');
        const blob = await response.blob();
        if (typeof native.beginSave !== 'function') {
            if (blob.size > 9 * 1024 * 1024) throw new Error('Обновите приложение для сохранения больших копий');
            const data = await readData(blob); native.save(name, data.slice(data.indexOf(',') + 1)); return true;
        }
        const id = crypto.randomUUID(); let started = false, settle;
        const result = new Promise(resolve => { settle = resolve; });
        const listener = event => {
            let value; try { value = JSON.parse(event.detail); } catch { return; }
            if (value.id === id) settle(value);
        };
        const cancel = () => native.cancelSave(id);
        window.addEventListener('notchat-save-result', listener);
        window.addEventListener('pagehide', cancel, { once:true });
        const accepted = value => { if (value !== 'ok') throw new Error(value || 'Не удалось передать файл в Android'); };
        try {
            accepted(native.beginSave(name, blob.size, id)); started = true;
            const chunk = 192 * 1024;
            for (let offset = 0, sequence = 0; offset < blob.size; offset += chunk, sequence++) {
                const data = await readData(blob.slice(offset, offset + chunk));
                accepted(native.appendSave(id, sequence, data.slice(data.indexOf(',') + 1)));
            }
            accepted(native.finishSave(id));
            const outcome = await result;
            if (outcome.status === 'cancelled') throw Object.assign(new Error('Сохранение отменено'), { code:'CANCELLED' });
            if (outcome.status !== 'saved') throw new Error(outcome.message || 'Не удалось сохранить файл');
            return true;
        } finally {
            window.removeEventListener('notchat-save-result', listener); window.removeEventListener('pagehide', cancel);
            if (started) native.cancelSave(id);
        }
        } finally { nativeSaving = false; }
    }

    function attach({ store, run, openDialog, selectRoom, toast, icon, copyText }) {
        const iosDialog = $('ios-dialog');
        function uiConfirm(title, message, okLabel = 'Подтвердить', danger = false) {
            if (!iosDialog) return Promise.resolve(confirm((title ? title + '\n' : '') + (message || '')));
            return new Promise(resolve => {
                $('ios-dialog-title').textContent = title || 'Подтверждение';
                $('ios-dialog-text').textContent = message || '';
                const okBtn = $('ios-dialog-confirm'), cancelBtn = $('ios-dialog-cancel');
                okBtn.textContent = okLabel;
                okBtn.classList.toggle('is-danger', Boolean(danger));
                let settled = false;
                const finish = answer => {
                    if (settled) return;
                    settled = true;
                    okBtn.onclick = cancelBtn.onclick = iosDialog.oncancel = null;
                    if (iosDialog.open) iosDialog.close();
                    resolve(answer);
                };
                okBtn.onclick = () => finish(true);
                cancelBtn.onclick = () => finish(false);
                iosDialog.oncancel = e => { e.preventDefault(); finish(false); };
                iosDialog.showModal();
            });
        }
        globalThis.NotChatConfirm = uiConfirm;
        const reservedSubdomains = new Set([
            'www', 'app', 'api', 'mail', 'smtp', 'imap', 'pop', 'ftp', 'ns1', 'ns2', 'dns',
            'cdn', 'static', 'assets', 'media', 'files', 'auth', 'login', 'signup', 'register',
            'admin', 'root', 'support', 'help', 'status', 'blog', 'docs', 'dev', 'stage', 'staging',
            'prod', 'notchat', 'notchatx', 'privacy', 'terms', 'consent', 'abuse', 'download',
            'about', 'security', 'well-known', 'acme', 'localhost', 'web', 'ws', 'wss',
            'push', 'sms', 'call', 'calls', 'rtc', 'turn', 'stun'
        ]);
        function profilePublicLink(person) {
            if (!person?.username || person.username === 'id' + person.uid) return null;
            const u = person.username.toLowerCase();
            if (!/^[a-z0-9_]{3,32}$/.test(u) || /^id[1-9][0-9]{8}$/.test(u) || reservedSubdomains.has(u)) return null;
            const host = location.hostname.toLowerCase();
            if (/^[a-z0-9]{3,32}$/.test(u) && (host === 'notchatx.com' || host.endsWith('.notchatx.com'))) {
                return { href: 'https://' + u + '.notchatx.com', label: u + '.notchatx.com' };
            }
            if (host === 'app.notchatx.com') {
                return { href: 'https://notchatx.com/@' + u, label: 'notchatx.com/@' + u };
            }
            return { href: location.origin + '/@' + u, label: location.host + '/@' + u };
        }
        const customHandle = person => person?.username && (!person.uid || person.username !== 'id' + person.uid) ? '@' + person.username : '';
        const personSub = person => [customHandle(person), person?.uid ? 'ID ' + person.uid : ''].filter(Boolean).join(' · ');

        const archiveUnlock = dialog('archive-unlock-dialog', 'Пароль истории', '<p class="classic-subtitle">Введите пароль, выбранный при восстановлении этой истории.</p><div class="classic-card"><label class="settings-field"><span>Пароль</span><input id="archive-history-password" type="password" maxlength="256" autocomplete="current-password"></label></div><div class="classic-btn-wrap">' + button('Открыть историю', 'archive-unlock', '', 'primary-button') + '</div>');
        let archiveDescriptor;
        archiveUnlock.addEventListener('close', () => { $('archive-history-password').value=''; });
        const settingsSlot = $('settings-feature-slot') || $('settings-form');
        const nativeNotifications = globalThis.NotChatAndroid;
        const browserNotifications = !nativeNotifications && globalThis.isSecureContext &&
            typeof globalThis.Notification === 'function' && !/Android|iPhone|iPad/i.test(navigator.userAgent);
        const settingRow = (label, subtitle, action, tone, svgPath, idAttr = '') =>
            `<button type="button" class="settings-menu-item" data-feature="${action}">` +
            `<span class="settings-icon-badge is-${tone}" aria-hidden="true"><svg class="icon" viewBox="0 0 24 24">${svgPath}</svg></span>` +
            `<span class="settings-menu-main"><span class="settings-menu-copy"><strong>${label}</strong>${subtitle ? `<small${idAttr ? ` id="${idAttr}"` : ''}>${subtitle}</small>` : ''}</span><span class="settings-chevron" aria-hidden="true">›</span></span></button>`;
        const personalRows = [
            settingRow('Изменить фото', 'Аватар профиля', 'avatar', 'blue', '<path d="M4 7h4l2-2h4l2 2h4a1 1 0 0 1 1 1v10a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a1 1 0 0 1 1-1Z"/><circle cx="12" cy="13" r="3.5"/>'),
            settingRow('Цвет аватара', 'Если фото не установлено', 'avatar-tone', 'gradient', '<circle cx="12" cy="12" r="9"/><circle cx="9" cy="10" r="1.2" fill="currentColor" stroke="none"/><circle cx="15" cy="10" r="1.2" fill="currentColor" stroke="none"/><circle cx="12" cy="15" r="1.2" fill="currentColor" stroke="none"/>'),
            settingRow('Фон чатов и PIN', 'Обои переписки и код-пароль', 'appearance', 'orange', '<rect x="3" y="4" width="18" height="16" rx="3"/><circle cx="8.5" cy="9.5" r="1.5"/><path d="m21 16-5-5-6 6-2-2-5 5"/>', 'settings-pin-summary'),
            settingRow('Папки с чатами', 'Свои вкладки в списке чатов', 'folders', 'sky', '<path d="M3 7a2 2 0 0 1 2-2h4l2 2h8a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V7Z"/>', 'settings-folders-summary'),
            nativeNotifications && store.availability.push ? settingRow('Уведомления Android', 'Звуки и push-уведомления', 'push', 'red', '<path d="M18 8a6 6 0 1 0-12 0c0 7-3 8-3 8h18s-3-1-3-8m-7.7 12a2 2 0 0 0 3.4 0"/>') : '',
            browserNotifications ? settingRow('Уведомления браузера', 'Оповещения в фоне', 'web-notifications', 'red', '<path d="M18 8a6 6 0 1 0-12 0c0 7-3 8-3 8h18s-3-1-3-8m-7.7 12a2 2 0 0 0 3.4 0"/>') : ''
        ].filter(Boolean).join('');
        const securityRows = [
            settingRow('Конфиденциальность и блокировки', 'Кто видит профиль, звонки, удаление', 'privacy', 'gray', '<rect x="5" y="11" width="14" height="10" rx="2"/><path d="M8 11V7a4 4 0 0 1 8 0v4"/>'),
            settingRow('Облачный пароль', 'Двухэтапная защита аккаунта', 'password', 'indigo', '<circle cx="8.5" cy="12" r="3.5"/><path d="M12 12h9m-3 0v3m-3-3v2"/>', 'settings-cloud-summary'),
            settingRow('Активные устройства', 'Управление сеансами', 'sessions', 'cyan', '<rect x="3" y="4" width="18" height="12" rx="2"/><path d="M8 20h8m-4-4v4"/>'),
            store.availability.sms ? settingRow('Номер телефона', 'Привязанный номер для входа по SMS', 'phone', 'sky', '<path d="M7 3H4v3a15 15 0 0 0 14 14h3v-3l-4.5-2-2 2a11 11 0 0 1-6.5-6.5l2-2L7 3Z"/>', 'settings-phone-summary') : '',
            settingRow('История на новом устройстве', 'Восстановление секретных чатов', 'history-recovery', 'royal', '<path d="M12 3 4 7v5c0 5 3.4 8.2 8 9 4.6-.8 8-4 8-9V7l-8-4Z"/><path d="m9 12 2 2 4-4"/>'),
            store.cache ? settingRow('Данные и память', 'Кэш переписки и вложений', 'cache', 'green', '<ellipse cx="12" cy="6" rx="8" ry="3"/><path d="M4 6v6c0 1.7 3.6 3 8 3s8-1.3 8-3V6M4 12v6c0 1.7 3.6 3 8 3s8-1.3 8-3v-6"/>', 'settings-cache-summary') : '',
            store.cache ? settingRow('Исходящие', 'Очередь отправки сообщений', 'outbox', 'amber', '<path d="m22 2-7 20-4-9-9-4 20-7Zm0 0L11 13"/>', 'settings-outbox-summary') : ''
        ].filter(Boolean).join('');
        settingsSlot.insertAdjacentHTML('beforeend',
            `<div class="feature-settings">` +
            `<div class="settings-section-title">Персонализация</div><div class="settings-card settings-menu-card">${personalRows}</div>` +
            `<div class="settings-section-title">Конфиденциальность и данные</div><div class="settings-card settings-menu-card">${securityRows}</div>` +
            `</div>`);
        const historyRecovery=dialog('history-recovery-dialog','История на новом устройстве',
            '<div class="classic-card classic-text-card"><p class="about-copy" id="history-recovery-description"></p><p class="fine-print" id="history-recovery-status" role="status"></p></div>'+
            '<form><div class="classic-card"><label class="settings-field"><span id="history-password-label">Пароль истории</span><input name="password" type="password" required minlength="12" maxlength="256" autocomplete="current-password"></label>'+
            '<label class="settings-field" hidden><span>Новый пароль истории</span><input name="nextPassword" type="password" minlength="12" maxlength="256" autocomplete="new-password" disabled></label>'+
            '<label class="settings-field"><span>Повторите пароль</span><input name="confirmation" type="password" minlength="12" maxlength="256" autocomplete="new-password"></label></div>'+
            '<p class="fine-print classic-footnote" id="history-password-help"></p><p role="alert" class="pin-error classic-footnote" hidden></p><div class="classic-btn-wrap"><button class="primary-button" type="submit">Сохранить историю</button></div></form>'+
            '<div id="history-recovery-actions" class="classic-btn-wrap" hidden>'+button('Изменить пароль истории','history-password-mode','','classic-soft-btn')+button('Отключить восстановление','history-disable-mode','','classic-danger-btn')+button('Вернуться','history-unlock-mode','','classic-soft-btn')+'</div>',
            { back: 'settings-dialog' });
        const historyForm=historyRecovery.querySelector('form'),historyStatus=$('history-recovery-status');
        let historyMode='setup',historyConfigured=false,historyReady=false,historyBusy=false;
        function historyModeView(mode){
            historyMode=mode;
            const changing=mode==='password',setup=mode==='setup',disabling=mode==='disable';
            historyForm.elements.nextPassword.closest('label').hidden=!changing;
            historyForm.elements.nextPassword.disabled=!changing;historyForm.elements.nextPassword.required=changing;
            historyForm.elements.confirmation.closest('label').hidden=!setup&&!changing;
            historyForm.elements.confirmation.disabled=!setup&&!changing;historyForm.elements.confirmation.required=setup||changing;
            historyForm.elements.password.autocomplete=setup?'new-password':'current-password';
            $('history-password-label').textContent=changing?'Текущий пароль истории':'Пароль истории';
            $('history-password-help').textContent=setup?'От 12 символов. Выберите отдельный пароль и сохраните его: без него открыть секретную историю на другом устройстве не получится.':
                changing?'Новый пароль понадобится для восстановления и синхронизации ключей. Уже открытые устройства сохранят доступ к истории.':
                disabling?'Новые сообщения перестанут сохраняться для восстановления. Уже открытая история останется на ваших устройствах.':'Это отдельный пароль, выбранный при сохранении истории.';
            $('history-recovery-description').textContent=setup?'Открывайте секретные сообщения и вложения на новом устройстве, даже если прежнее недоступно. Сервер хранит ключи только в зашифрованном виде.':
                disabling?'Отключить восстановление истории?':'Введите пароль, чтобы открыть прежние секретные сообщения в своих чатах. Личные копии из файла открываются своим паролем копии.';
            historyForm.querySelector('[type=submit]').textContent=setup?'Сохранить историю':changing?'Изменить пароль':disabling?'Отключить восстановление':historyReady?'Открыть историю':'Завершить сохранение истории';
            $('history-recovery-actions').hidden=!historyConfigured;
            historyRecovery.querySelector('[data-feature=history-password-mode]').hidden=changing||disabling;
            historyRecovery.querySelector('[data-feature=history-disable-mode]').hidden=changing||disabling;
            historyRecovery.querySelector('[data-feature=history-unlock-mode]').hidden=!changing&&!disabling;
        }
        async function loadHistoryRecovery(reset=true){
            if(historyBusy)return;
            if(reset){historyForm.reset();historyForm.querySelector('[role=alert]').hidden=true;}
            historyStatus.textContent='Проверяем сохранённую историю…';
            const descriptor=await store.recovery.descriptor();
            historyConfigured=Boolean(descriptor);historyReady=Boolean(descriptor?.ready);
            historyModeView(historyConfigured?'unlock':'setup');
            historyStatus.textContent=store.recovery.error||(historyConfigured?(historyReady?'Восстановление настроено':'Сохранение ключей истории не завершено'):'Восстановление ещё не настроено');
        }
        historyRecovery.addEventListener('cancel',event=>{if(historyBusy)event.preventDefault();});
        historyRecovery.addEventListener('close',()=>{if(!historyBusy)historyForm.reset();});
        historyForm.onsubmit=event=>{
            event.preventDefault();if(historyBusy)return;
            const mode=historyMode,password=historyForm.elements.password.value,next=historyForm.elements.nextPassword.value;
            const problem=historyForm.querySelector('[role=alert]');problem.hidden=true;
            if((mode==='setup'||mode==='password')&&historyForm.elements.confirmation.value!==(mode==='password'?next:password)){
                problem.textContent='Пароли не совпадают';problem.hidden=false;return;
            }
            run(async()=>{
                historyBusy=true;store.recovery.busy=true;historyRecovery.setAttribute('aria-busy','true');
                const controls=[...historyRecovery.querySelectorAll('input,button')],disabled=controls.map(control=>control.disabled);
                controls.forEach(control=>control.disabled=true);
                try{
                    if(store.recovery.syncTask)await store.recovery.syncTask;
                    const progress=text=>historyStatus.textContent=text;
                    if(mode==='setup')await store.recovery.enable(password,progress);
                    else if(mode==='unlock')await store.recovery.unlock(password,progress);
                    else if(mode==='password')await store.recovery.changePassword(password,next);
                    else await store.recovery.disable(password);
                    historyBusy=false;historyRecovery.close();historyForm.reset();
                    toast(mode==='setup'?'История сохранена':mode==='unlock'?'История открыта':mode==='password'?'Пароль истории изменён':'Восстановление отключено');
                }catch(error){
                    problem.textContent=error.message;problem.hidden=false;historyStatus.textContent='Действие не завершено';
                    historyBusy=false;
                    // A lost acknowledgement can leave a created key on the server.
                    try{await loadHistoryRecovery(false);}catch{}
                    throw error;
                }finally{
                    historyBusy=false;store.recovery.busy=false;historyRecovery.setAttribute('aria-busy','false');
                    controls.forEach((control,index)=>control.disabled=disabled[index]);historyModeView(historyMode);
                }
            });
        };
        const contactsFooter = $('contacts-footer-actions');
        if (contactsFooter) contactsFooter.insertAdjacentHTML('beforeend', button('Найти людей и каналы', 'directory', '', 'classic-soft-btn'));
        else $('contacts-dialog').insertAdjacentHTML('beforeend', button('Найти людей и каналы', 'directory'));
        $('message-input').insertAdjacentHTML('afterend', '<button type="button" class="icon-button feature-record" aria-label="Записать голосовое" title="Записать голосовое" data-feature="voice"></button>');
        $('message-input').nextElementSibling.innerHTML = icon('mic');
        document.querySelector('.head-actions').insertAdjacentHTML('afterbegin', '<button type="button" class="icon-button feature-call" aria-label="Позвонить" title="Позвонить" data-feature="call" hidden></button>');
        document.querySelector('.feature-call').innerHTML = icon('phone');
        const recordPanel = $('composer-wrap').insertAdjacentElement('afterbegin', document.createElement('div'));
        recordPanel.className = 'feature-recording';
        recordPanel.innerHTML = '<span class="recording-caption"><span class="recording-dot" aria-hidden="true"></span><time data-recording-time aria-label="Длительность записи">00:00</time><span class="recording-bars" aria-hidden="true"><span></span><span></span><span></span><span></span><span></span></span></span><button type="button" class="recording-cancel" data-feature="voice-cancel">Отмена</button><button type="button" class="recording-send" data-feature="voice-stop" aria-label="Отправить голосовое" title="Отправить голосовое">' + icon('send') + '</button>';
        recordPanel.hidden = true;
        const directory = dialog('directory-dialog', 'Люди и каналы', '<form id="directory-form" class="classic-search-bar"><div class="classic-search-box"><input name="q" type="search" maxlength="48" placeholder="ID, имя, @username или телефон"><button class="primary-button">Найти</button></div></form><div class="feature-results classic-card"></div>', { back: 'contacts-dialog' });
        const profilePreview = dialog('directory-profile-dialog', 'Профиль', '<div class="feature-results"></div>', { back: 'directory-dialog' });
        const reportPanel = dialog('report-dialog', 'Пожаловаться', '<div class="classic-section-title">Объект жалобы</div><div class="classic-card classic-text-card"><p class="about-copy" id="report-target"></p></div><form><div class="classic-section-title">Причина</div><div class="classic-card classic-text-card"><label class="field" style="margin:0">Что произошло?<textarea name="reason" rows="5" maxlength="4000" required placeholder="Опишите проблему"></textarea></label><p class="fine-print">Текст переписки и файлы автоматически не прикладываются.</p><p class="fine-print" role="alert" hidden></p></div><div class="classic-btn-wrap"><button class="primary-button" type="submit">Отправить жалобу</button></div></form>');
        const reportForm = reportPanel.querySelector('form'), reportRoomNames = new Map();
        let reportTarget, reportSubmission, reportBusy = false;
        function showReport(type, target) {
            if (reportBusy) return;
            const person = type === 'account' && (knownPerson(target) || previewPeople.get(target));
            const label = type === 'account' ? person?.alias || person?.name || 'Пользователь' : store.room(target)?.title || reportRoomNames.get(target) || 'Чат';
            reportTarget = { type, target }; reportSubmission = null;
            reportForm.reset(); reportForm.querySelector('[role=alert]').hidden = true;
            $('report-target').textContent = label; open(reportPanel.id);
            reportForm.elements.reason.focus();
        }
        reportPanel.addEventListener('cancel', event => { if (reportBusy) event.preventDefault(); });
        reportForm.onsubmit = event => {
            event.preventDefault(); if (reportBusy || !reportTarget) return;
            run(async () => {
                const payload = { ...reportTarget, reason:reportForm.elements.reason.value.trim() };
                if (!payload.reason) { reportForm.elements.reason.focus(); return; }
                const key = JSON.stringify(payload);
                if (reportSubmission?.key !== key) reportSubmission = { key, id:'r_' + crypto.randomUUID() };
                const message = reportForm.querySelector('[role=alert]'); message.hidden = true;
                reportBusy = true; reportPanel.setAttribute('aria-busy', 'true');
                const controls = [reportForm.elements.reason, reportForm.querySelector('[type=submit]'), reportPanel.querySelector('[data-close]')];
                controls.forEach(control => control.disabled = true);
                try {
                    await store.request('reports', { ...payload, id:reportSubmission.id });
                    reportPanel.close(); reportForm.reset(); reportSubmission = null; toast('Жалоба сохранена');
                } catch (error) { message.textContent = error.message; message.hidden = false; throw error; }
                finally { reportBusy = false; reportPanel.setAttribute('aria-busy', 'false'); controls.forEach(control => control.disabled = false); }
            });
        };
        const contactEditor = dialog('contact-editor', 'Имя контакта', '<form><div class="classic-card"><label class="settings-field"><span>Как он будет подписан у вас</span><input name="label" maxlength="80" placeholder="Имя и фамилия"></label></div><p class="fine-print classic-footnote">Оставьте поле пустым, чтобы использовать имя из профиля.</p><div class="classic-btn-wrap"><button class="primary-button">Сохранить контакт</button></div></form>', { back: 'contacts-dialog' });
        const devices = dialog('devices-dialog', 'Активные устройства', '<div class="classic-btn-wrap">' + button('Завершить все другие сеансы', 'end-others', '', 'classic-danger-btn') + '<p class="classic-subtitle" style="margin-bottom:2px">Завершает все сеансы, кроме текущего.</p></div><div class="classic-section-title">Устройства</div><div class="feature-results classic-card"></div>', { back: 'settings-dialog' });
        const password = dialog('password-dialog', 'Облачный пароль', '<p class="classic-subtitle">Защита аккаунта дополнительным паролем при входе с нового устройства.</p><form><div class="classic-card"><label class="settings-field"><span>Текущий пароль</span><input name="current" type="password" minlength="10" maxlength="128" autocomplete="current-password"></label><label class="settings-field"><span>Новый пароль</span><input name="next" type="password" required minlength="10" maxlength="128" autocomplete="new-password" placeholder="От 10 символов"></label></div><div class="classic-btn-wrap"><button class="primary-button">Сохранить пароль</button>' + button('Отключить пароль','password-remove','','classic-danger-btn') + '</div></form>', { back: 'settings-dialog' });
        const toneNames = ['Чёрный', 'Серый', 'Светло-серый', 'Белый', 'Голубой', 'Ледяной'];
        const avatarToneDialog = dialog('avatar-tone-dialog', 'Цвет аватара', `<p class="classic-subtitle">Цвет используется, когда нет фото.</p><div class="classic-card classic-text-card"><div class="avatar-tone-preview" style="margin:6px 0 14px"><span class="avatar large-avatar" data-avatar-tone-preview aria-hidden="true"></span></div><div class="avatar-tone-options" role="group" aria-label="Выберите цвет">${NotChatLocal.AVATAR_TONES.map((tone,index) => `<button type="button" data-feature="avatar-tone-select" data-value="${tone}" aria-pressed="false"><span class="avatar" data-avatar-tone="${tone}" aria-hidden="true"></span><span>${toneNames[index]}</span></button>`).join('')}</div></div><div class="classic-btn-wrap">${button('По умолчанию','avatar-tone-select','default','classic-soft-btn')}</div>`, { back: 'settings-dialog' });
        let changingAvatarTone = false;
        function renderAvatarTone() {
            const account = store.state.account, preview = avatarToneDialog.querySelector('[data-avatar-tone-preview]');
            preview.textContent = NotChatLocal.firstCharacter(account.name).toUpperCase();
            if (NotChatLocal.AVATAR_TONES.includes(account.avatarTone)) preview.dataset.avatarTone = account.avatarTone;
            else delete preview.dataset.avatarTone;
            for (const option of avatarToneDialog.querySelectorAll('[data-feature=avatar-tone-select]')) {
                option.setAttribute('aria-pressed', String(option.dataset.value === (account.avatarTone || 'default')));
                option.disabled = changingAvatarTone;
                const avatar = option.querySelector('.avatar');
                if (avatar) avatar.textContent = preview.textContent;
            }
        }
        const privacy = dialog('privacy-dialog', 'Конфиденциальность', `<div class="classic-section-title">Безопасность</div><div class="classic-card"><button type="button" class="settings-row settings-menu-item" style="padding:0 16px;min-height:48px" data-feature="appearance"><span class="settings-row-label">Код-пароль (PIN)</span><span class="settings-value-badge" id="priv-pin-val">Выкл</span></button><button type="button" class="settings-row settings-menu-item" style="padding:0 16px;min-height:48px" data-feature="password"><span class="settings-row-label">Облачный пароль</span><span class="settings-value-badge" id="priv-cloud-val">Выкл</span></button><button type="button" class="settings-row settings-menu-item" style="padding:0 16px;min-height:48px" data-feature="sessions"><span class="settings-row-label">Активные сеансы</span><span class="settings-chevron" aria-hidden="true">›</span></button></div><div class="classic-section-title">Звонки и сеть</div><div class="classic-card"><label class="settings-row settings-switch-row"><span class="settings-row-label"><strong id="priv-call-relay-label" style="display:block;font-weight:500">Скрывать IP в звонках (сервер NotChat)</strong><small id="priv-call-relay-sub" style="display:block;color:var(--secondary);font-size:12px;margin-top:2px">Весь трафик звонка идёт через ретранслятор NotChat с шифрованием DTLS-SRTP</small></span><span class="toggle-switch"><input id="priv-call-relay" type="checkbox"><span class="toggle-slider"></span></span></label></div><form><div class="classic-section-title">Конфиденциальность</div><div class="classic-card"><label class="settings-row settings-select-row"><span class="settings-row-label">Фотографии профиля</span><select name="photo">${scopes}</select></label><label class="settings-row settings-select-row"><span class="settings-row-label">Последняя активность</span><select name="seen">${scopes}</select></label><label class="settings-row settings-select-row" hidden><span class="settings-row-label">Номер телефона</span><select name="phone">${scopes}</select></label><label class="settings-row settings-select-row"><span class="settings-row-label">Звонки</span><select name="calls">${scopes}</select></label></div><div class="classic-section-title">Удаление аккаунта</div><div class="classic-card"><label class="settings-row settings-select-row"><span class="settings-row-label">Если я не захожу</span><select name="autoDelete"><option value="off">Никогда</option><option value="1m">Через 30 дней</option><option value="3m">Через 90 дней</option><option value="6m">Через 180 дней</option><option value="1y">Через 365 дней</option></select></label><label class="check-row classic-check-row" hidden><input name="confirmAutoDelete" type="checkbox" disabled><span>Подтверждаю удаление профиля, моих сообщений и вложений по истечении срока</span></label></div><div class="classic-btn-wrap"><button class="primary-button">Сохранить настройки</button>${button('Удалить аккаунт сейчас','delete-account-open','','classic-danger-btn')}</div></form><div class="classic-section-title" id="privacy-blocks-title" hidden>Чёрный список</div><div class="feature-results classic-card"></div>`, { back: 'settings-dialog' });
        const deleteAccountDialog = dialog('delete-account-dialog', 'Удаление аккаунта', '<div class="classic-card classic-text-card"><p class="about-copy">Профиль, ваши сообщения, вложения, сессии, ключи восстановления и личные архивы будут удалены безвозвратно. Сообщения других участников в общих чатах сохранятся у них.</p></div><form><div class="classic-card"><label class="settings-field"><span>Текущий пароль</span><input name="password" type="password" maxlength="128" autocomplete="current-password"></label><label class="check-row classic-check-row"><input name="confirm" type="checkbox" required><span>Подтверждаю безвозвратное удаление аккаунта</span></label></div><p role="alert" class="pin-error classic-footnote" hidden></p><div class="classic-btn-wrap"><button class="classic-danger-btn" type="submit">Удалить аккаунт навсегда</button></div></form>', { back: 'privacy-dialog' });
        deleteAccountDialog.querySelector('form').onsubmit = event => {
            event.preventDefault();
            const form = event.target, alertBox = form.querySelector('[role=alert]'), submitBtn = form.querySelector('[type=submit]');
            if (submitBtn.disabled) return;
            alertBox.hidden = true;
            submitBtn.disabled = true;
            submitBtn.textContent = 'Удаляем аккаунт…';
            run(async () => {
                try {
                    await store.deleteAccount(form.elements.password.value);
                } catch (error) {
                    submitBtn.disabled = false;
                    submitBtn.textContent = 'Удалить аккаунт навсегда';
                    alertBox.textContent = error.message;
                    alertBox.hidden = false;
                    throw error;
                }
            });
        };
        const phone = dialog('phone-dialog', 'Номер телефона', `<p class="classic-subtitle">Используется для входа в аккаунт и восстановления доступа по SMS.</p><form><div class="classic-card"><label class="settings-field"><span>Международный номер</span><input name="phone" type="tel" required maxlength="32" placeholder="+7"></label><label class="settings-field"><span>Код из SMS</span><input name="code" inputmode="numeric" maxlength="6" pattern="[0-9]{6}" required placeholder="••••••"></label></div><div class="classic-btn-wrap">${button('Получить SMS-код','phone-code','','classic-soft-btn')}<button class="primary-button">Подтвердить номер</button></div></form>`, { back: 'settings-dialog' });
        const push = dialog('push-dialog', 'Уведомления Android', '<div class="classic-card classic-text-card"><p class="about-copy">Уведомления сообщают о новой активности, когда NotChat свёрнут.</p></div><div class="classic-card"><label class="settings-row settings-switch-row"><span class="settings-row-label">Показывать текст сообщений</span><span class="toggle-switch"><input type="checkbox" id="notif-show-text" checked><span class="toggle-slider"></span></span></label><label class="settings-row settings-switch-row"><span class="settings-row-label">Показывать аватар собеседника</span><span class="toggle-switch"><input type="checkbox" id="notif-show-avatar" checked><span class="toggle-slider"></span></span></label></div><div class="classic-btn-wrap">' + button('Включить','push-on','','primary-button') + button('Разрешить полноэкранные звонки','open-call-perms','','classic-soft-btn') + button('Отключить','push-off','','classic-danger-btn') + '</div>', { back: 'settings-dialog' });
        const webNotificationDialog = browserNotifications ? dialog('web-notifications-dialog', 'Уведомления браузера',
            '<div class="classic-card classic-text-card"><p class="about-copy">Получайте уведомления, пока вкладка NotChat открыта в фоне.</p><p class="fine-print" role="status"></p></div><div class="classic-card"><label class="settings-row settings-switch-row"><span class="settings-row-label">Показывать текст сообщений</span><span class="toggle-switch"><input type="checkbox" id="web-notif-show-text" checked><span class="toggle-slider"></span></span></label><label class="settings-row settings-switch-row"><span class="settings-row-label">Показывать аватар собеседника</span><span class="toggle-switch"><input type="checkbox" id="web-notif-show-avatar" checked><span class="toggle-slider"></span></span></label></div><div class="classic-btn-wrap">' +
            button('Включить','web-notifications-on','','primary-button') + button('Отключить','web-notifications-off','','classic-danger-btn') + '</div>', { back: 'settings-dialog' }) : null;
        const appearance = dialog('appearance-dialog', 'Фон чатов и PIN', `<div class="classic-section-title">Обои чата</div><div class="classic-card"><div class="wallpaper-preview-box" id="wallpaper-preview-box"><img id="wallpaper-preview" alt="" hidden><span id="wallpaper-placeholder">Фон не установлен</span></div><div class="classic-btn-wrap"><label class="classic-soft-btn" style="cursor:pointer">Выбрать обои из галереи<input type="file" accept="image/png,image/jpeg,image/webp" id="wallpaper-file" hidden></label>${button('Синхронизировать с аккаунтом','wallpaper-sync','','classic-soft-btn')}${button('Убрать фото','wallpaper-remove','','classic-danger-btn')}</div><p class="fine-print classic-footnote" id="wallpaper-status" role="status" style="padding-bottom:14px"></p></div><div class="classic-section-title">Код-пароль (PIN)</div><div class="classic-card" id="pin-timeout-card" style="margin-bottom:12px"><label class="settings-row settings-select-row"><span class="settings-row-label">Автоблокировка</span><select id="pin-timeout-select"><option value="off">Отключена</option><option value="0">Сразу</option><option value="60">Через 1 минуту</option><option value="300">Через 5 минут</option><option value="3600">Через 1 час</option><option value="18000">Через 5 часов</option></select></label></div><form id="pin-form"><div class="classic-card"><label class="settings-field" hidden><span>Текущий PIN</span><input name="currentPin" type="password" inputmode="numeric" pattern="[0-9]{4,8}" maxlength="8" autocomplete="off"></label><label class="settings-field"><span>Новый PIN (4–8 цифр)</span><input name="pin" type="password" inputmode="numeric" pattern="[0-9]{4,8}" maxlength="8" autocomplete="off" required></label><label class="settings-field"><span>Повторите новый PIN</span><input name="confirmation" type="password" inputmode="numeric" pattern="[0-9]{4,8}" maxlength="8" autocomplete="off" required></label></div><p class="pin-error classic-footnote" id="pin-form-error" role="alert" hidden></p><div class="classic-btn-wrap"><button class="primary-button" type="submit">Сохранить PIN</button>${button('Заблокировать приложение','pin-lock','','classic-soft-btn')}${button('Отключить PIN','pin-remove','','classic-danger-btn')}</div></form>`, { back: 'settings-dialog' });
        const storage = dialog('network-storage-dialog', 'Данные и память', '<div class="classic-section-title">Использование кэша</div><div class="classic-card"><div class="storage-donut-wrap"><div class="storage-donut" id="storage-donut"><div class="storage-donut-inner"><strong id="storage-donut-val">0</strong><span id="storage-donut-unit">КБ</span></div></div></div><div class="feature-results"></div><div class="classic-btn-wrap" style="padding-top:12px">' + button('Очистить весь кэш','cache-clear','','classic-danger-btn') + '</div></div><div class="classic-section-title">Автозагрузка медиа</div><div class="classic-card"><label class="settings-row settings-switch-row"><span class="settings-row-label">Через мобильную сеть</span><span class="toggle-switch"><input type="checkbox" id="auto-mobile"><span class="toggle-slider"></span></span></label><label class="settings-row settings-switch-row"><span class="settings-row-label">Через Wi-Fi</span><span class="toggle-switch"><input type="checkbox" id="auto-wifi"><span class="toggle-slider"></span></span></label><label class="settings-row settings-switch-row"><span class="settings-row-label">В роуминге</span><span class="toggle-switch"><input type="checkbox" id="auto-roaming"><span class="toggle-slider"></span></span></label><label class="settings-row settings-switch-row"><span class="settings-row-label">Всегда по нажатию</span><span class="toggle-switch"><input type="checkbox" id="manual-media"><span class="toggle-slider"></span></span></label></div><p class="fine-print classic-footnote">Исходящие и черновики сохраняются отдельно.</p>', { back: 'settings-dialog' });
        const outbox = dialog('outbox-dialog', 'Исходящие', '<div class="feature-results classic-card"></div>', { back: 'settings-dialog' });
        const pin = dialog('pin-dialog', 'Введите код-пароль', '<div class="pin-pad-wrap"><div class="pin-pad-lock" aria-hidden="true"><svg class="icon" viewBox="0 0 24 24"><rect x="5" y="11" width="14" height="10" rx="2"/><path d="M8 11V7a4 4 0 0 1 8 0v4"/></svg></div><h2>Введите код-пароль</h2><div class="pin-dots" id="pin-pad-dots"></div><p role="alert" class="pin-error" hidden>Неверный PIN</p><div class="pin-keypad" id="pin-keypad">' + ['1','2','3','4','5','6','7','8','9'].map(d => `<button type="button" class="pin-key" data-pin-digit="${d}">${d}</button>`).join('') + '<button type="button" class="pin-key is-fn" data-pin-back="1" aria-label="Удалить">⌫</button><button type="button" class="pin-key" data-pin-digit="0">0</button><button type="button" class="pin-key is-submit" data-pin-submit="1" aria-label="Войти">✓</button></div></div>', { sheet: false, closable: false, raw: true });
        pin.className = 'pin-sheet';
        pin.addEventListener('cancel', event => event.preventDefault());
        const forward = dialog('forward-dialog', 'Переслать сообщение', '<div class="classic-section-title">Выберите чат</div><div class="feature-results classic-card"></div>');
        const secret = dialog('secret-dialog', 'Секретные сообщения', `<div class="classic-card classic-text-card"><p class="about-copy">Используйте один ключ на устройствах участников. Передайте его при личной встрече или по отдельному защищённому каналу.</p></div><form><div class="classic-card"><label class="settings-field"><span>Ключ этого чата</span><input name="key" type="password" required autocomplete="off" autocapitalize="none" spellcheck="false"></label></div><div class="classic-btn-wrap"><button class="primary-button">Сохранить ключ</button>${button('Создать новый ключ','secret-generate','','classic-soft-btn')}${button('Показать или скрыть ключ','secret-show','','classic-soft-btn')}${button('Удалить ключ с этого устройства','secret-remove','','classic-danger-btn')}</div></form>`);
        const deviceKeys = dialog('device-keys-dialog', 'Ключи устройств', '<div class="classic-card classic-text-card"><p class="about-copy">Сверьте отпечатки с собеседником лично или по другому каналу. NotChat сам зашифрует новые сообщения и вложения.</p><p class="fine-print" role="status"></p></div><div class="classic-section-title">Отпечатки устройств</div><div class="feature-results classic-card"></div><div class="classic-btn-wrap"><button class="primary-button" type="button" data-feature="device-keys-approve" disabled>Отпечатки совпадают</button></div>');
        const keyStatus = deviceKeys.querySelector('[role=status]');
        const keyApprove = deviceKeys.querySelector('[data-feature=device-keys-approve]');
        let keyReview;
        const moderation = dialog('moderation-dialog', 'Участники', '<div class="classic-section-title">Список участников</div><div class="feature-results classic-card"></div><form><div class="classic-section-title">Управление</div><div class="classic-card"><label class="settings-field"><span>ID или @username</span><input name="username" required maxlength="40" placeholder="ID (9 цифр) или @username"></label><label class="settings-row settings-select-row"><span class="settings-row-label">Действие</span><select name="operation"><option value="invite">Пригласить</option><option value="admin">Назначить администратором</option><option value="ban">Заблокировать в чате</option><option value="unban">Снять блокировку</option></select></label></div><div class="classic-btn-wrap"><button class="primary-button">Применить</button></div></form>');
        const memberActionDialog = dialog('member-action-dialog', 'Участник', '<div class="classic-card classic-text-card"><strong id="member-action-name"></strong><p class="fine-print" id="member-action-sub" style="margin-top:4px"></p></div><div class="classic-btn-wrap">' + button('Сделать администратором', 'member-promote', '', 'classic-soft-btn') + button('Удалить из чата', 'member-ban', '', 'classic-danger-btn') + '</div>', { back: 'moderation-dialog' });
        const call = dialog('call-dialog', 'Звонок',
            '<div class="call-stage">' +
            '<video class="call-remote-video" autoplay playsinline hidden></video>' +
            '<video class="call-local-video" autoplay playsinline muted hidden></video>' +
            '<div class="call-hero"><div class="call-avatar-pulse" id="call-avatar-badge">?</div><p class="call-person"></p><p class="call-status" role="status"></p><time class="call-time" aria-label="Длительность разговора" hidden>00:00</time></div>' +
            '</div>' +
            '<audio class="call-remote" autoplay></audio><audio data-call-ringtone src="4.7.1/assets/ringtone.wav" preload="none" loop></audio>' +
            '<div class="call-controls">' +
            '<button type="button" class="call-btn-circle" data-feature="call-sound" title="Включить звук" aria-label="Включить звук" hidden><svg class="icon" viewBox="0 0 24 24"><path d="M11 5 6 9H3v6h3l5 4V5Zm4.5 3.5a5 5 0 0 1 0 7"/></svg></button>' +
            '<button type="button" class="call-btn-circle is-accept" data-feature="call-accept" title="Принять" aria-label="Принять"><svg class="icon" viewBox="0 0 24 24"><path d="M7 3H3v3a15 15 0 0 0 15 15h3v-4l-5-2-2 2a12 12 0 0 1-7-7l2-2-2-5Z"/></svg></button>' +
            '<button type="button" class="call-btn-circle" data-feature="call-mute" title="Микрофон" aria-label="Отключить микрофон"><svg class="icon" viewBox="0 0 24 24"><rect x="9" y="2" width="6" height="13" rx="3"/><path d="M5 10a7 7 0 0 0 14 0m-7 7v5m-3 0h6"/></svg></button>' +
            '<button type="button" class="call-btn-circle" data-feature="call-video-toggle" title="Камера" aria-label="Камера" hidden><svg class="icon" viewBox="0 0 24 24"><rect x="2" y="6" width="14" height="12" rx="2"/><path d="m16 10 6-3v10l-6-3v-4Z"/></svg></button>' +
            '<button type="button" class="call-btn-circle" data-feature="call-flip" title="Сменить камеру" aria-label="Сменить камеру" hidden><svg class="icon" viewBox="0 0 24 24"><path d="M21 12a9 9 0 0 0-15.5-6.3M3 4v6h6M3 12a9 9 0 0 0 15.5 6.3M21 20v-6h-6"/></svg></button>' +
            '<button type="button" class="call-btn-circle is-end" data-feature="call-end" title="Завершить" aria-label="Завершить"><svg class="icon" viewBox="0 0 24 24"><path d="M12 9c-4.5 0-8.6 1.7-11 4.4l3 3.1 4-1.5v-3c1.3-.4 2.6-.6 4-.6s2.7.2 4 .6v3l4 1.5 3-3.1C20.6 10.7 16.5 9 12 9Z"/></svg></button>' +
            '</div>',
            { sheet: false, closable: false, raw: true });
        call.className = 'call-sheet';
        call.addEventListener('cancel', event => { event.preventDefault(); run(endCall); });
        let room, forwardSource, moderatedRoom, memberTarget, secretRoom, contactTarget, recording, recordingPending = false;
        let foundPeople = [];
        let connection, stream, callId, incoming, iceCount = 0, iceQueue = [], callEpoch = 0, callPhase = 'idle', callHasVideo = false, callCameraFacing = 'user';
        let voiceEpoch = 0, nativeBackground = false, connectedAt = null, callTick, incomingExpiry;
        let ringingId = null, ringingEpoch = 0, vibrationTick;
        const ringtone = call.querySelector('[data-call-ringtone]');
        ringtone.volume = 0.55;
        const accountKey = 'notchat-4.7.1:' + store.state.account.id;
        const writeLocal = (key, value) => value === null ? localStorage.removeItem(accountKey + key) : localStorage.setItem(accountKey + key, value);
        const readLocal = key => localStorage.getItem(accountKey + key);
        function syncNotifToggles() {
            const s = store.state?.account?.settings || {};
            let showText = s.notifShowText !== false;
            let showAvatar = s.notifShowAvatar !== false;
            if (globalThis.NotChatAndroid?.securityPrefs) {
                try {
                    const sec = JSON.parse(NotChatAndroid.securityPrefs() || '{}');
                    if (typeof sec.notifShowText === 'boolean') showText = sec.notifShowText;
                    if (typeof sec.notifShowAvatar === 'boolean') showAvatar = sec.notifShowAvatar;
                } catch {}
            }
            for (const id of ['notif-show-text', 'web-notif-show-text']) {
                const el = $(id);
                if (el) el.checked = showText;
            }
            for (const id of ['notif-show-avatar', 'web-notif-show-avatar']) {
                const el = $(id);
                if (el) el.checked = showAvatar;
            }
        }
        async function saveNotifPref(patch) {
            try {
                if (globalThis.NotChatAndroid?.setSecurityPrefs) {
                    NotChatAndroid.setSecurityPrefs(JSON.stringify(patch));
                }
            } catch {}
            await store.settings(patch);
            syncNotifToggles();
        }
        for (const id of ['notif-show-text', 'web-notif-show-text']) {
            $(id)?.addEventListener('change', event => run(() => saveNotifPref({ notifShowText: event.target.checked })));
        }
        for (const id of ['notif-show-avatar', 'web-notif-show-avatar']) {
            $(id)?.addEventListener('change', event => run(() => saveNotifPref({ notifShowAvatar: event.target.checked })));
        }
        const callRelayOnly = () => readLocal(':call-relay') !== 'off';
        $('priv-call-relay')?.addEventListener('change', event => {
            writeLocal(':call-relay', event.target.checked ? 'on' : 'off');
            toast(event.target.checked ? 'IP скрыт: звонки через сервер NotChat' : 'Прямое соединение с резервным ретранслятором');
        });
        const autoMobileEl = $('auto-mobile'), autoWifiEl = $('auto-wifi'), autoRoamingEl = $('auto-roaming');
        const autoPref = (key, fallback) => { const v = readLocal(key); return v === null ? fallback : v === 'on'; };
        const manualMedia = () => {
            if (readLocal(':manual-media') === 'on') return true;
            const connType = navigator.connection?.type;
            if (connType === 'cellular') return !autoPref(':auto-mobile', true);
            if (connType === 'wifi' || connType === 'ethernet') return !autoPref(':auto-wifi', true);
            return !autoPref(':auto-mobile', true) && !autoPref(':auto-wifi', true);
        };
        function syncMediaToggles() {
            $('manual-media').checked = readLocal(':manual-media') === 'on';
            if (autoMobileEl) autoMobileEl.checked = autoPref(':auto-mobile', true);
            if (autoWifiEl) autoWifiEl.checked = autoPref(':auto-wifi', true);
            if (autoRoamingEl) autoRoamingEl.checked = autoPref(':auto-roaming', false);
        }
        syncMediaToggles();
        $('manual-media').addEventListener('change', event => {
            writeLocal(':manual-media', event.target.checked ? 'on' : null);
            window.dispatchEvent(new Event('notchat-media-preference'));
        });
        for (const [el, key] of [[autoMobileEl, ':auto-mobile'], [autoWifiEl, ':auto-wifi'], [autoRoamingEl, ':auto-roaming']]) {
            el?.addEventListener('change', event => {
                writeLocal(key, event.target.checked ? 'on' : 'off');
                window.dispatchEvent(new Event('notchat-media-preference'));
            });
        }
        window.addEventListener('storage', event => {
            if (!event.key?.startsWith(accountKey + ':')) return;
            syncMediaToggles();
            window.dispatchEvent(new Event('notchat-media-preference'));
        });
        const command = (action, payload) => store.command(action, payload);
        const results = (panel, html) => { panel.querySelector('.feature-results').innerHTML = html; };
        function showOutbox() {
            const html = store.outbox.map(entry => `<div class="classic-list-row"><span class="classic-list-copy"><strong>${esc(entry.roomTitle)}</strong><small>${esc(entry.error || (store.sending === entry.id ? 'Отправляется' : 'В очереди'))}</small></span><span class="classic-row-actions">${entry.error ? button('Повторить','outbox-retry',entry.id,'classic-pill-btn') : ''}${store.sending === entry.id ? '' : button('Убрать','outbox-remove',entry.id,'classic-pill-btn is-danger')}</span></div>`).join('');
            const target = outbox.querySelector('.feature-results');
            const content = html || '<p class="classic-empty-note">Очередь отправки пуста.</p>';
            if (target.innerHTML !== content) results(outbox, content);
        }
        store.subscribe(() => { if (outbox.open) showOutbox(); });
        async function showCache() {
            const stats = await store.cacheStats();
            const format = bytes => bytes < 1024 * 1024 ? Math.round(bytes / 1024) + ' КБ' : (bytes / (1024 * 1024)).toFixed(1) + ' МБ';
            const total = Math.max(0, (stats.history || 0) + (stats.attachments || 0) + (stats.outbox || 0));
            const donut = $('storage-donut'), donutVal = $('storage-donut-val'), donutUnit = $('storage-donut-unit');
            if (donutVal && donutUnit) {
                if (total >= 1024 * 1024) {
                    donutVal.textContent = (total / (1024 * 1024)).toFixed(1);
                    donutUnit.textContent = 'МБ';
                } else {
                    donutVal.textContent = String(Math.round(total / 1024));
                    donutUnit.textContent = 'КБ';
                }
            }
            if (donut) {
                if (total > 0) {
                    const pHist = (stats.history / total) * 100;
                    const pMedia = pHist + (stats.attachments / total) * 100;
                    donut.style.background = `conic-gradient(#34c759 0% ${pHist.toFixed(1)}%, #00a3ff ${pHist.toFixed(1)}% ${pMedia.toFixed(1)}%, #ff9500 ${pMedia.toFixed(1)}% 100%)`;
                } else {
                    donut.style.background = 'conic-gradient(#34c759 0% 33%, #00a3ff 33% 66%, #ff9500 66% 100%)';
                }
            }
            const rows = [
                ['Вложения и медиа', stats.attachments, 'is-media'],
                ['Переписка', stats.history, 'is-history'],
                ['Исходящие', stats.outbox, 'is-outbox']
            ];
            results(storage, rows.map(([label, bytes, dot]) => `<div class="classic-list-row"><span class="storage-dot ${dot}" aria-hidden="true"></span><span class="classic-list-copy"><strong>${label}</strong></span><strong style="font-size:14px;color:var(--secondary)">${format(bytes)}</strong></div>`).join(''));
        }
        function open(id) {
            if (pin.open && id !== pin.id) return;
            openDialog(id);
        }
        const wallpaperInput = $('wallpaper-file'), wallpaperStatus = $('wallpaper-status');
        const wallpaperSync = appearance.querySelector('[data-feature=wallpaper-sync]');
        const wallpaperRemove = appearance.querySelector('[data-feature=wallpaper-remove]');
        let cachedWallpaper, shownWallpaper, wallpaperFetch, wallpaperBusy = false, wallpaperCacheReady = !store.cache;
        const accountWallpaper = () => (store.rawState || store.state).account.wallpaper;
        function applyWallpaper(image) {
            const raw = image || null;
            const safe = NotChatLocal.safeImageDataUrl ? NotChatLocal.safeImageDataUrl(raw) : raw;
            const data = safe || null;
            const prevImg = $('wallpaper-preview'), prevPlaceholder = $('wallpaper-placeholder');
            if (prevImg && prevPlaceholder) {
                if (data) { prevImg.src = data; prevImg.hidden = false; prevPlaceholder.hidden = true; }
                else { prevImg.removeAttribute('src'); prevImg.hidden = true; prevPlaceholder.hidden = false; }
            }
            if (shownWallpaper === data) return;
            shownWallpaper = data;
            document.querySelector('.conversation').style.setProperty('--chat-wallpaper', data ? `url("${data}")` : 'none');
        }
        function cacheWallpaper(version, image) {
            cachedWallpaper = { version, image };
            return store.cache?.saveWallpaper(store.owner, cachedWallpaper).catch(() => {});
        }
        function refreshWallpaper() {
            const local = readLocal(':wallpaper');
            const descriptor = accountWallpaper();
            wallpaperStatus.textContent = local !== null || descriptor === undefined ? 'Фон хранится на этом устройстве' :
                descriptor?.hasImage ? 'Фон сохранён в аккаунте' : 'Новый фон будет доступен на ваших устройствах';
            wallpaperSync.hidden = local === null || descriptor === undefined;
            wallpaperSync.disabled = wallpaperBusy || store.offline;
            wallpaperInput.disabled = wallpaperBusy;
            wallpaperRemove.disabled = wallpaperBusy || (local === null ? !descriptor?.hasImage : !local);
            if (local !== null) return applyWallpaper(local);
            if (!descriptor?.hasImage) {
                if (descriptor && cachedWallpaper?.version !== descriptor.version) cacheWallpaper(descriptor.version, null);
                return applyWallpaper(null);
            }
            applyWallpaper(cachedWallpaper?.image);
            const { version } = descriptor;
            if (!wallpaperCacheReady || cachedWallpaper?.version === version || wallpaperFetch === version || store.offline || wallpaperBusy) return;
            wallpaperFetch = version;
            store.request('wallpaper?version=' + encodeURIComponent(version)).then(({ image }) => {
                if (store.closed || store.invalid || accountWallpaper()?.version !== version || readLocal(':wallpaper') !== null || wallpaperBusy) return;
                cacheWallpaper(version, image);
                applyWallpaper(image);
            }).catch(() => {}).finally(() => { if (wallpaperFetch === version) wallpaperFetch = null; });
        }
        async function changeWallpaper(value) {
            if (wallpaperBusy) return;
            wallpaperBusy = true;
            refreshWallpaper();
            try {
                const image = value instanceof File ? await resizedPhoto(value, 960) : value;
                if (store.offline || accountWallpaper() === undefined) {
                    writeLocal(':wallpaper', image ?? '');
                    toast('Выбор сохранён на этом устройстве');
                    return;
                }
                try {
                    const version = await command('wallpaper', { image, expected:accountWallpaper()?.version ?? null });
                    await cacheWallpaper(version, image);
                    writeLocal(':wallpaper', null);
                    toast(image ? 'Фон сохранён в аккаунте' : 'Фон убран на всех устройствах');
                } catch (error) {
                    if (error.status !== 409 && error.code !== 'NETWORK' && !(error.status >= 500)) throw error;
                    writeLocal(':wallpaper', image ?? '');
                    if (error.status === 409) await store.request('state').then(state => store.apply(state)).catch(() => {});
                    toast(error.status === 409 ? 'Фон изменился на другом устройстве. Ваш выбор сохранён здесь.' : 'Нет связи. Выбор сохранён на этом устройстве.');
                }
            } finally {
                wallpaperBusy = false;
                refreshWallpaper();
            }
        }
        refreshWallpaper();
        store.cache?.getWallpaper(store.owner).then(record => {
            if (!cachedWallpaper) cachedWallpaper = record;
        }).catch(() => {}).finally(() => {
            wallpaperCacheReady = true;
            if (!store.closed && !store.invalid) refreshWallpaper();
        });
        store.subscribe(refreshWallpaper);
        window.addEventListener('storage', event => { if (event.key === accountKey + ':wallpaper') refreshWallpaper(); });
        wallpaperInput.onchange = event => run(() => {
            const file = event.target.files[0];
            event.target.value = '';
            if (file) return changeWallpaper(file);
        });

        async function showDirectory() {
            const data = await store.request('directory?q=' + encodeURIComponent($('directory-form').elements.q.value));
            foundPeople = data.users;
            results(directory, data.users.map(person => `<div class="classic-list-row"><span class="avatar" ${toneAttribute(person.avatarTone)}>${person.avatar ? `<img src="${esc(person.avatar)}" alt="">` : esc(NotChatLocal.firstCharacter(person.name).toUpperCase())}</span><span class="classic-list-copy"><strong>${esc(person.name)}</strong><small>${esc(personSub(person))}</small></span>${button('Профиль','person-preview',person.id,'classic-pill-btn')}</div>`).join('') +
                data.channels.map(chat => `<div class="classic-list-row"><span class="avatar">${icon('users')}</span><span class="classic-list-copy"><strong>${esc(chat.title)}</strong><small>${chat.kind === 'group' ? 'Группа' : 'Канал'}${chat.handle ? ' · @' + esc(chat.handle) : ''}</small></span>${button('Подробнее','room-preview',chat.id,'classic-pill-btn')}</div>`).join('') || '<p class="classic-empty-note">По этому запросу ничего не найдено.</p>');
        }
        $('directory-form').onsubmit = event => { event.preventDefault(); run(showDirectory); };
        const previewPeople = new Map();
        let previewPerson, previewPresenceTimer, previewEpoch = 0;
        function knownPerson(id) {
            return store.state.rooms.find(item => item.peer?.id === id)?.peer || store.state.contacts.find(person => person.id === id) || store.state.blocks.find(person => person.id === id);
        }
        function presenceLabel(person) {
            person = store.presencePerson(person);
            if (!person || person.deleted || person.online === null) return '';
            const en = globalThis.NotChatI18n?.lang?.() === 'en';
            if (person.online) return en ? 'online' : 'в сети';
            if (!Number.isSafeInteger(person.lastSeen) || person.lastSeen <= 0) return '';
            const now = store.presenceNow(), date = new Date(person.lastSeen);
            if (!store.offline && now >= person.lastSeen && now - person.lastSeen < 60000) return en ? 'last seen recently' : 'был(а) недавно';
            const locale = en ? 'en-US' : 'ru-RU';
            const at = date.toLocaleTimeString(locale, { hour:'2-digit', minute:'2-digit' });
            const today = new Date(now), yesterday = new Date(now); yesterday.setDate(yesterday.getDate() - 1);
            if (!store.offline && date.toDateString() === today.toDateString()) return (en ? 'last seen today at ' : 'был(а) сегодня в ') + at;
            if (!store.offline && date.toDateString() === yesterday.toDateString()) return (en ? 'last seen yesterday at ' : 'был(а) вчера в ') + at;
            return (en ? 'last seen ' : 'был(а) ') + date.toLocaleDateString(locale, { day:'numeric', month:'short', year:date.getFullYear() !== today.getFullYear() ? 'numeric' : undefined }) + (en ? ' at ' : ' в ') + at;
        }
        function presenceMarkup(person) {
            const label = presenceLabel(person);
            const onlineNow = !store.offline && store.presencePerson(person)?.online;
            return `<p class="classic-hero-status${onlineNow ? ' is-online' : ''}" data-person-presence="${esc(person.id)}" ${label ? '' : 'hidden'}>${esc(label)}</p>`;
        }
        function renderPeoplePresence() {
            for (const element of document.querySelectorAll('[data-person-presence]')) {
                const person = knownPerson(element.dataset.personPresence) || previewPeople.get(element.dataset.personPresence);
                const label = presenceLabel(person);
                element.textContent = label; element.hidden = !label;
                element.classList.toggle('is-online', Boolean(!store.offline && person && store.presencePerson(person)?.online));
            }
        }
        async function refreshPreviewPresence() {
            const id = previewPerson, epoch = previewEpoch;
            if (!id || (!profilePreview.open && !$('info-dialog').open)) return;
            try {
                if (!knownPerson(id) && !store.offline) {
                    const current = await store.request('presence?id=' + encodeURIComponent(id));
                    if (id === previewPerson && epoch === previewEpoch) previewPeople.set(id, { ...previewPeople.get(id), ...current });
                }
                renderPeoplePresence();
            } catch { /* Retry after reconnecting. */ }
            finally { if (id === previewPerson && epoch === previewEpoch && profilePreview.open) previewPresenceTimer = setTimeout(refreshPreviewPresence, 5000); }
        }
        profilePreview.addEventListener('close', () => { if (!profilePreview.open) { previewEpoch++; previewPerson = null; clearTimeout(previewPresenceTimer); } });
        let qrTargetUrl = '', qrTargetName = 'NotChat';
        function showQr({ title, subtitle, url }) {
            if (!globalThis.NotChatQR) return;
            qrTargetUrl = url;
            qrTargetName = title || 'NotChat';
            $('qr-svg-wrap').innerHTML = NotChatQR.svg(url, { size: 220 });
            $('qr-title').textContent = title || 'Профиль NotChat';
            $('qr-subtitle').textContent = subtitle || '';
            open('qr-dialog');
        }
        $('qr-copy-link')?.addEventListener('click', () => run(async () => {
            if (!qrTargetUrl) return;
            await copyText(qrTargetUrl);
            toast('Ссылка скопирована');
        }));
        $('qr-save-png')?.addEventListener('click', () => run(async () => {
            if (!qrTargetUrl || !globalThis.NotChatQR) return;
            const blob = await NotChatQR.toPngBlob(qrTargetUrl, 512);
            const url = URL.createObjectURL(blob);
            try {
                const savedNative = await save(url, 'notchat-qr.png').catch(() => false);
                if (!savedNative) {
                    const a = document.createElement('a');
                    a.href = url; a.download = 'notchat-qr.png';
                    document.body.append(a); a.click(); a.remove();
                }
                toast('QR-код сохранён');
            } finally {
                setTimeout(() => URL.revokeObjectURL(url), 15000);
            }
        }));

        let editingFolderId = null;
        function renderFoldersDialog() {
            const box = $('folders-body');
            if (!box) return;
            const folders = Array.isArray(store.state.settings.folders) ? store.state.settings.folders : [];
            const editing = editingFolderId ? folders.find(f => f.id === editingFolderId) : null;
            const rooms = store.state.rooms.filter(r => r.kind !== 'saved');
            const listHtml = folders.length ? folders.map(f =>
                `<div class="classic-list-row"><span class="classic-list-copy"><strong>${esc(f.name)}</strong><small>Чатов: ${f.rooms.length}</small></span><span class="classic-row-actions"><button type="button" class="classic-pill-btn" data-folder-edit="${esc(f.id)}">Изм.</button><button type="button" class="classic-pill-btn is-danger" data-folder-del="${esc(f.id)}">Удалить</button></span></div>`
            ).join('') : '<p class="classic-empty-note">Папок пока нет. Создайте первую ниже.</p>';
            const checksHtml = rooms.map(r =>
                `<label class="check-row classic-check-row"><input type="checkbox" name="folderRoom" value="${esc(r.id)}" ${editing?.rooms.includes(r.id) ? 'checked' : ''}><span>${esc(r.title)}</span></label>`
            ).join('') || '<p class="classic-empty-note">Нет доступных чатов</p>';
            box.innerHTML =
                `<div class="classic-section-title">Мои папки</div><div class="classic-card">${listHtml}</div>` +
                `<div class="classic-section-title">${editing ? 'Редактировать папку' : 'Новая папка'}</div>` +
                `<form id="folder-editor-form"><div class="classic-card"><label class="settings-field"><span>Название папки</span><input name="folderName" required maxlength="24" placeholder="Например, Работа" value="${esc(editing?.name || '')}"></label>${checksHtml}</div>` +
                `<div class="classic-btn-wrap"><button class="primary-button" type="submit">${editing ? 'Сохранить папку' : 'Создать папку'}</button>${editing ? '<button type="button" class="classic-soft-btn" id="folder-cancel-edit">Отмена</button>' : ''}</div></form>`;
            $('folder-cancel-edit')?.addEventListener('click', () => { editingFolderId = null; renderFoldersDialog(); });
            $('folder-editor-form').onsubmit = event => {
                event.preventDefault();
                const name = event.target.elements.folderName.value.trim();
                const selectedRooms = [...event.target.querySelectorAll('input[name="folderRoom"]:checked')].map(el => el.value);
                if (!name) return;
                run(async () => {
                    const current = Array.isArray(store.state.settings.folders) ? [...store.state.settings.folders] : [];
                    if (editing) {
                        const idx = current.findIndex(f => f.id === editing.id);
                        if (idx >= 0) current[idx] = { id: editing.id, name, rooms: selectedRooms };
                        editingFolderId = null;
                    } else {
                        current.push({ id: 'f_' + Math.random().toString(36).slice(2, 10), name, rooms: selectedRooms });
                    }
                    await store.settings({ folders: current });
                    renderFoldersDialog();
                    toast(editing ? 'Папка обновлена' : 'Папка создана');
                });
            };
        }
        $('folders-body')?.addEventListener('click', event => {
            const editBtn = event.target.closest('[data-folder-edit]');
            if (editBtn) { editingFolderId = editBtn.dataset.folderEdit; renderFoldersDialog(); return; }
            const delBtn = event.target.closest('[data-folder-del]');
            if (delBtn) {
                const fid = delBtn.dataset.folderDel;
                run(async () => {
                    const next = (store.state.settings.folders || []).filter(f => f.id !== fid);
                    if (editingFolderId === fid) editingFolderId = null;
                    await store.settings({ folders: next });
                    renderFoldersDialog();
                    toast('Папка удалена');
                });
            }
        });

        function showPerson(person) {
            clearTimeout(previewPresenceTimer); previewEpoch++; previewPerson = person.id; previewPeople.clear(); previewPeople.set(person.id, person);
            const handle = customHandle(person);
            const pubLink = profilePublicLink(person);
            const uidText = person.uid ? 'ID ' + person.uid : '';
            const idBase = location.hostname.toLowerCase() === 'app.notchatx.com' ? '/chat#id=' : '/4.7.1.html#id=';
            const qrUrl = pubLink ? pubLink.href : (location.origin + idBase + encodeURIComponent(person.uid || person.id));
            const title = person.alias || person.name;
            const avatarHtml = `<div class="classic-hero-avatar-wrap"><span class="avatar large-avatar" ${toneAttribute(person.avatarTone)}>${person.avatar ? `<img src="${esc(person.avatar)}" alt="">` : esc(NotChatLocal.firstCharacter(title).toUpperCase())}</span></div>`;
            const quick = `<div class="classic-quick-actions">` +
                `<button type="button" class="classic-quick-btn" data-feature="person" data-value="${esc(person.id)}">${icon('chat')}<span>Написать</span></button>` +
                `<button type="button" class="classic-quick-btn" data-feature="contact" data-value="${esc(person.id)}">${icon('users')}<span>В контакты</span></button>` +
                `<button type="button" class="classic-quick-btn" data-feature="qr-person" data-value="${esc(person.id)}"><svg class="icon" viewBox="0 0 24 24"><rect x="3" y="3" width="7" height="7" rx="1"/><rect x="14" y="3" width="7" height="7" rx="1"/><rect x="3" y="14" width="7" height="7" rx="1"/><path d="M14 14h3v3h-3zm4 4h3v3h-3zm0-4h3m-4 4v3"/></svg><span>QR-код</span></button>` +
                `</div>`;
            let infoRows = '';
            if (uidText) infoRows += `<button type="button" class="classic-info-item" data-feature="copy-handle" data-value="${esc(person.uid)}"><span class="classic-info-val is-accent">${esc(uidText)}</span><span class="classic-info-lbl">Уникальный ID</span></button>`;
            if (person.phone) infoRows += `<div class="classic-info-item"><span class="classic-info-val is-accent">${esc(person.phone)}</span><span class="classic-info-lbl">Телефон</span></div>`;
            if (handle) infoRows += `<button type="button" class="classic-info-item" data-feature="copy-handle" data-value="${esc(handle)}"><span class="classic-info-val is-accent">${esc(handle)}</span><span class="classic-info-lbl">Имя пользователя</span></button>`;
            if (pubLink) infoRows += `<button type="button" class="classic-info-item" data-feature="copy-handle" data-value="${esc(pubLink.href)}"><span class="classic-info-val is-accent">${esc(pubLink.label)}</span><span class="classic-info-lbl">Ссылка на профиль</span></button>`;
            infoRows += `<div class="classic-info-item"><span class="classic-info-val">${esc(person.bio || 'Информация не указана')}</span><span class="classic-info-lbl">О себе</span></div>`;
            const dangerCard = (!person.deleted && person.id !== store.owner) ? `<div class="classic-card">${actionRow('Пожаловаться', 'report-account', person.id, '<circle cx="12" cy="12" r="9"/><path d="M12 8v5m0 3.5h.01"/>', 'is-danger')}</div>` : '';
            previewPeople.set(person.id, { ...person, _qrUrl: qrUrl });
            results(profilePreview,
                `<div class="classic-profile-hero">${avatarHtml}<h3>${esc(title)}</h3>${presenceMarkup(person)}</div>${quick}<div class="classic-card">${infoRows}</div>${dangerCard}`);
            open(profilePreview.id); refreshPreviewPresence();
        }
        async function showRoomPreview(id) {
            previewEpoch++; previewPerson = null; clearTimeout(previewPresenceTimer);
            const chat = await store.request('room-preview?id=' + encodeURIComponent(id));
            reportRoomNames.clear(); reportRoomNames.set(chat.id, chat.title);
            const handle = chat.handle ? '@' + chat.handle : '';
            const subtitle = [chat.kind === 'group' ? 'Группа' : 'Канал', chat.memberCount + ' участн.'].filter(Boolean).join(' · ');
            const avatarHtml = `<div class="classic-hero-avatar-wrap"><span class="avatar large-avatar">${chat.avatar ? `<img src="${esc(chat.avatar)}" alt="">` : icon('users')}</span></div>`;
            const quick = `<div class="classic-quick-actions">` +
                `<button type="button" class="classic-quick-btn" data-feature="join" data-value="${esc(chat.id)}">${icon('chat')}<span>${chat.joined ? 'Открыть чат' : 'Вступить'}</span></button>` +
                (handle ? `<button type="button" class="classic-quick-btn" data-feature="copy-handle" data-value="${esc(handle)}">${icon('copy')}<span>Адрес</span></button>` : '') +
                `</div>`;
            let infoRows = '';
            if (handle) infoRows += `<button type="button" class="classic-info-item" data-feature="copy-handle" data-value="${esc(handle)}"><span class="classic-info-val is-accent">${esc(handle)}</span><span class="classic-info-lbl">Публичная ссылка</span></button>`;
            if (chat.subtitle) infoRows += `<div class="classic-info-item"><span class="classic-info-val">${esc(chat.subtitle)}</span><span class="classic-info-lbl">Описание</span></div>`;
            infoRows += `<div class="classic-info-item"><span class="classic-info-val">${chat.memberCount}</span><span class="classic-info-lbl">Участники</span></div>`;
            const dangerCard = `<div class="classic-card">${actionRow('Пожаловаться', 'report-room', chat.id, '<circle cx="12" cy="12" r="9"/><path d="M12 8v5m0 3.5h.01"/>', 'is-danger')}</div>`;
            results(profilePreview, `<div class="classic-profile-hero">${avatarHtml}<h3>${esc(chat.title)}</h3><p class="classic-hero-status">${esc(subtitle)}</p></div>${quick}<div class="classic-card">${infoRows}</div>${dangerCard}`);
            open(profilePreview.id);
        }
        async function openMention(handle) {
            const address = handle.slice(1).toLowerCase();
            if (address === store.state.account.username) { $('account-button').click(); return; }
            const data = await store.request('directory?q=' + encodeURIComponent(handle));
            const person = data.users.find(item => item.username === address);
            const chat = data.channels.find(item => item.handle === address) || store.state.rooms.find(item => item.handle === address);
            if (person) showPerson(person);
            else if (chat) await showRoomPreview(chat.id);
            else toast('Адрес не найден');
        }
        async function showDevices() {
            const list = await store.request('sessions');
            results(devices, list.map(device => `<div class="classic-list-row"><span class="settings-icon-badge ${device.current ? 'is-royal' : 'is-cyan'}" aria-hidden="true"><svg class="icon" viewBox="0 0 24 24"><rect x="3" y="4" width="18" height="12" rx="2"/><path d="M8 20h8m-4-4v4"/></svg></span><span class="classic-list-copy"><strong>${esc(device.label)}</strong><small>${device.current ? '<span style="color:var(--accent);font-weight:600">Это устройство</span> · ' : ''}${time(device.seen)}</small></span>${device.current ? '' : button('Завершить','end-device',device.id,'classic-pill-btn is-danger')}</div>`).join(''));
        }
        const privacyForm = privacy.querySelector('form');
        function syncDeletionConfirmation() {
            const { autoDelete, confirmAutoDelete } = privacyForm.elements;
            const required = autoDelete.value !== 'off' && autoDelete.value !== (store.state.account.privacy.autoDelete || 'off');
            confirmAutoDelete.checked = false;
            confirmAutoDelete.required = required;
            confirmAutoDelete.disabled = !required;
            confirmAutoDelete.closest('label').hidden = !required;
        }
        privacyForm.elements.autoDelete.addEventListener('change', syncDeletionConfirmation);
        privacyForm.onsubmit = event => {
            event.preventDefault();
            const values = Object.fromEntries(new FormData(event.target));
            values.confirmAutoDelete = privacyForm.elements.confirmAutoDelete.checked;
            run(async () => { await command('privacy', values); privacy.close(); toast('Приватность обновлена'); });
        };
        async function savePassword(data) {
            const state = await store.request('password', data);
            await store.apply(state);
            password.querySelector('form').reset();
            password.close();
            toast(data.next ? 'Пароль обновлён. Остальные сеансы завершены.' : 'Пароль отключён. Вход доступен по SMS.');
        }
        password.querySelector('form').onsubmit = event => {
            event.preventDefault();
            run(() => savePassword(Object.fromEntries(new FormData(event.target))));
        };
        function showPrivacy() {
            const form = privacy.querySelector('form');
            const pinEl = $('priv-pin-val'), cloudEl = $('priv-cloud-val');
            if (pinEl) pinEl.textContent = readLocal(':pin') ? 'Вкл' : 'Выкл';
            if (cloudEl) cloudEl.textContent = store.state.account.hasPassword ? 'Вкл' : 'Выкл';
            if ($('priv-call-relay')) $('priv-call-relay').checked = callRelayOnly();
            form.elements.photo.value = store.state.account.privacy.photo;
            form.elements.seen.value = store.state.account.privacy.seen;
            form.elements.phone.value = store.state.account.privacy.phone;
            form.elements.phone.closest('label').hidden = !store.state.account.phone;
            form.elements.calls.value = store.state.account.privacy.calls || 'all';
            form.elements.autoDelete.value = store.state.account.privacy.autoDelete || 'off';
            syncDeletionConfirmation();
            const blocksTitle = $('privacy-blocks-title');
            if (blocksTitle) blocksTitle.hidden = !store.state.blocks.length;
            results(privacy, store.state.blocks.map(person => `<div class="classic-list-row"><span class="classic-list-copy"><strong>${esc(person.name)}</strong>${personSub(person) ? `<small>${esc(personSub(person))}</small>` : ''}</span>${button('Разблокировать','unblock',person.id,'classic-pill-btn is-muted')}</div>`).join(''));
            open(privacy.id);
        }
        let contactsSignature = '';
        function contactList() {
            return [...store.state.contacts].sort((a,b) => (a.alias || a.name).localeCompare(b.alias || b.name, 'ru')).map(person =>
                `<div class="classic-list-row contact-row"><span class="avatar" ${toneAttribute(person.avatarTone)}>${person.avatar ? `<img src="${esc(person.avatar)}" alt="">` : esc(NotChatLocal.firstCharacter(person.alias || person.name).toUpperCase())}</span><span class="classic-list-copy"><strong>${esc(person.alias || person.name)}</strong><small>${esc(personSub(person))}</small></span><span class="classic-row-actions">${button('Написать','person',person.id,'classic-pill-btn')}${button('Имя','contact',person.id,'classic-pill-btn is-muted')}</span></div>`).join('') ||
                '<p class="classic-empty-note">Добавьте людей через поиск.</p>';
        }
        contactEditor.querySelector('form').onsubmit = event => {
            event.preventDefault();
            const label = event.target.elements.label.value.trim();
            run(async () => {
                await command('contact', { accountId:contactTarget, label });
                contactEditor.close();
                $('contacts-list').innerHTML = contactList();
                open('contacts-dialog');
                toast('Контакт сохранён');
            });
        };
        phone.querySelector('form').onsubmit = event => {
            event.preventDefault();
            run(async () => {
                const state = await store.request('phone/verify', Object.fromEntries(new FormData(event.target)));
                await store.apply(state);
                phone.close();
                toast('Номер подтверждён');
            });
        };
        let promptPush = false;
        window.addEventListener('notchat-push-token', event => run(async () => {
            await store.request('push', { registration:event.detail });
            writeLocal(':push', 'on');
            if (promptPush) toast('Уведомления включены');
            promptPush = false;
        }));
        window.addEventListener('notchat-push-error', event => { if (promptPush) toast(event.detail); promptPush = false; });
        if (globalThis.NotChatAndroid && store.availability.push && readLocal(':push') === 'on') NotChatAndroid.enablePush();
        syncNotifToggles();
        function showModeration() {
            const current = store.room(moderatedRoom);
            results(moderation, current.participants.map(person => {
                const actionable = current.canEdit && person.id !== store.owner && person.role !== 'owner' && !(current.myRole === 'admin' && person.role === 'admin');
                const sub = [personSub(person), person.role === 'owner' ? 'владелец' : person.role === 'admin' ? 'администратор' : ''].filter(Boolean).join(' · ');
                const body = `<span class="avatar">${esc(NotChatLocal.firstCharacter(person.name).toUpperCase())}</span><span class="classic-list-copy"><strong>${esc(person.name)}</strong><small>${esc(sub)}</small></span>${actionable ? '<span class="settings-chevron" aria-hidden="true">›</span>' : ''}`;
                return actionable ? `<button type="button" class="classic-list-row" style="width:100%;text-align:left" data-feature="member-tap" data-value="${esc(person.id)}">${body}</button>` : `<div class="classic-list-row">${body}</div>`;
            }).join(''));
            moderation.querySelector('form').hidden = !current.canEdit;
            open(moderation.id);
        }
        const keyInput = secret.querySelector('input[name=key]');
        async function reviewDeviceKeys(current) {
            const review = keyReview = { roomId:current.id, directory:null };
            keyApprove.disabled = true;
            keyStatus.textContent = 'Загружаем отпечатки…';
            results(deviceKeys, '');
            open(deviceKeys.id);
            try {
                const directory = await store.encryptionDirectory(current.id);
                if (!deviceKeys.open || keyReview !== review) return;
                review.directory = directory;
                const own = store.state.account.id;
                const hasPeer = directory.keys.some(key => key.account === directory.peer);
                results(deviceKeys, directory.keys.map(key => {
                    const label = key.kind==='recovery' ? (key.account===own?'Ваш ключ восстановления':'Ключ восстановления · '+current.title) : key.id === directory.sender.id ? 'Это устройство' : key.account === own ? 'Ваше устройство' : current.title;
                    return `<div class="classic-list-row"><span class="classic-list-copy"><strong>${esc(label)}</strong><code>${esc(key.id.match(/.{1,4}/g).join(' '))}</code></span></div>`;
                }).join(''));
                const savedDir = store.savedEncryptionDirectory?.(current.id);
                const sameAsSaved = savedDir && store.sameEncryptionDirectory?.(savedDir, directory);
                const tofuOnly = Boolean(savedDir?.tofu && sameAsSaved);
                keyStatus.textContent = hasPeer
                    ? (tofuOnly
                        ? 'Сквозное шифрование активно автоматически. Сверьте отпечатки для ручного подтверждения'
                        : (current.deviceEncryption ? 'Шифрование новых сообщений включено' : 'Подтверждение включит шифрование новых сообщений для обоих'))
                    : 'Собеседнику нужно открыть обновлённый NotChat';
                keyApprove.disabled = !hasPeer;
            } catch (error) {
                if (keyReview === review) keyStatus.textContent = error.message;
            }
        }
        secret.querySelector('form').onsubmit = event => {
            event.preventDefault();
            run(async () => {
                store.secrets.set(secretRoom, keyInput.value.trim());
                store.recovery.markChanged();
                secret.close();
                keyInput.value = '';
                await store.apply(store.rawState, true);
                toast('Секретные сообщения включены на этом устройстве');
            });
        };
        moderation.querySelector('form').onsubmit = event => {
            event.preventDefault();
            run(async () => { await command('moderate', { roomId: moderatedRoom, ...Object.fromEntries(new FormData(event.target)) }); event.target.reset(); showModeration(); toast('Состав чата обновлён'); });
        };
        async function pinHash(value, salt) {
            const key = await crypto.subtle.importKey('raw', new TextEncoder().encode(value), 'PBKDF2', false, ['deriveBits']);
            const hash = await crypto.subtle.deriveBits({ name:'PBKDF2', hash:'SHA-256', salt:new TextEncoder().encode(salt), iterations:160000 }, key, 256);
            return btoa(String.fromCharCode(...new Uint8Array(hash)));
        }
        const pinForm = $('pin-form');
        const pinFormError = $('pin-form-error');
        function showPinError(error) {
            pinFormError.textContent = error.message;
            pinFormError.hidden = false;
        }
        const validPinTimeouts = new Set(['off', '0', '60', '300', '3600', '18000']);
        const pinTimeoutLabels = { off: 'вручную', '0': 'сразу', '60': 'через 1 мин', '300': 'через 5 мин', '3600': 'через 1 ч', '18000': 'через 5 ч' };
        function pinTimeoutValue() {
            const raw = readLocal(':pin-timeout');
            return validPinTimeouts.has(raw) ? raw : '60';
        }
        const pinTimeoutSelect = $('pin-timeout-select');
        const pinTimeoutCard = $('pin-timeout-card');
        if (pinTimeoutSelect) {
            pinTimeoutSelect.addEventListener('change', () => {
                const next = validPinTimeouts.has(pinTimeoutSelect.value) ? pinTimeoutSelect.value : '60';
                writeLocal(':pin-timeout', next);
                writeLocal(':pin-bg-at', null);
                const pinSub = $('settings-pin-summary');
                if (pinSub && readLocal(':pin')) pinSub.textContent = 'Код-пароль · ' + pinTimeoutLabels[next];
                toast('Автоблокировка обновлена');
            });
        }
        function resetPinForm() {
            const enabled = Boolean(readLocal(':pin'));
            pinForm.reset();
            pinForm.elements.currentPin.required = enabled;
            pinForm.elements.currentPin.closest('label').hidden = !enabled;
            if (pinTimeoutCard) pinTimeoutCard.hidden = !enabled;
            if (pinTimeoutSelect) pinTimeoutSelect.value = pinTimeoutValue();
            appearance.querySelector('[data-feature=pin-remove]').hidden = !enabled;
            pinFormError.hidden = true;
        }
        let checkingPin = false;
        async function verifyPin(value) {
            if (checkingPin) throw new Error('Дождитесь проверки PIN');
            checkingPin = true;
            try {
                const guard = JSON.parse(readLocal(':pin-attempts') || '{}');
                if (Date.now() < guard.until) throw new Error('Подождите перед следующей попыткой');
                const saved = readLocal(':pin');
                if (!saved) throw new Error('PIN уже отключён');
                const [salt, hash] = saved.split(':');
                if (await pinHash(value, salt) !== hash) {
                    const count = (guard.count || 0) + 1;
                    writeLocal(':pin-attempts', JSON.stringify({ count, until:count >= 3 ? Date.now() + 10000 : 0 }));
                    throw new Error('Неверный PIN');
                }
                if (saved !== readLocal(':pin')) throw new Error('PIN изменился. Попробуйте снова.');
                writeLocal(':pin-attempts', null);
            } finally { checkingPin = false; }
        }
        pinForm.onsubmit = event => {
            event.preventDefault();
            const values = Object.fromEntries(new FormData(event.target));
            const submit = pinForm.querySelector('button');
            if (submit.disabled) return;
            submit.disabled = true;
            run(async () => {
                pinFormError.hidden = true;
                try {
                    if (values.pin !== values.confirmation) throw new Error('PIN и подтверждение не совпадают');
                    if (readLocal(':pin')) await verifyPin(values.currentPin);
                    const salt = crypto.randomUUID();
                    writeLocal(':pin', salt + ':' + await pinHash(values.pin, salt));
                    writeLocal(':pin-len', String(values.pin.length));
                    resetPinForm();
                    toast('PIN установлен');
                } catch (error) { showPinError(error); }
                finally { submit.disabled = false; }
            });
        };
        let pinVisibility = 0, pinBuffer = '', pinTargetLen = 4, hasExplicitPinLen = false;
        const pinDotsEl = $('pin-pad-dots'), pinErrorEl = pin.querySelector('[role=alert]');
        function renderPinDots() {
            if (!pinDotsEl) return;
            const total = Math.max(pinTargetLen, pinBuffer.length);
            pinDotsEl.innerHTML = Array.from({ length: total }, (_, idx) => `<span class="pin-dot${idx < pinBuffer.length ? ' filled' : ''}"></span>`).join('');
        }
        async function submitPinPad() {
            if (!pinBuffer || checkingPin) return;
            const value = pinBuffer, visibility = pinVisibility;
            pinErrorEl.hidden = true;
            const preGuard = JSON.parse(readLocal(':pin-attempts') || '{}');
            if (preGuard.until && Date.now() < preGuard.until) {
                pinBuffer = '';
                renderPinDots();
                pinErrorEl.textContent = 'Подождите перед следующей попыткой';
                pinErrorEl.hidden = false;
                return;
            }
            try {
                await verifyPin(value);
            } catch (failure) {
                pinBuffer = '';
                renderPinDots();
                pinErrorEl.textContent = failure.message;
                pinErrorEl.hidden = false;
                return;
            }
            pinBuffer = '';
            renderPinDots();
            if (visibility !== pinVisibility || document.hidden) return;
            pin.close();
            $('app')?.classList.remove('pin-locked');
            run(openNotification);
        }
        function pushPinDigit(d) {
            if (!pin.open || checkingPin || pinBuffer.length >= 8) return;
            pinErrorEl.hidden = true;
            pinBuffer += d;
            renderPinDots();
            if (hasExplicitPinLen && pinBuffer.length >= pinTargetLen) run(submitPinPad);
        }
        $('pin-keypad')?.addEventListener('click', event => {
            const digitBtn = event.target.closest('[data-pin-digit]');
            if (digitBtn) return pushPinDigit(digitBtn.dataset.pinDigit);
            if (event.target.closest('[data-pin-back]')) {
                pinBuffer = pinBuffer.slice(0, -1);
                renderPinDots();
                return;
            }
            if (event.target.closest('[data-pin-submit]')) run(submitPinPad);
        });
        pin.addEventListener('keydown', event => {
            if (!pin.open) return;
            if (/^[0-9]$/.test(event.key)) { event.preventDefault(); pushPinDigit(event.key); }
            else if (event.key === 'Backspace') { event.preventDefault(); pinBuffer = pinBuffer.slice(0, -1); renderPinDots(); }
            else if (event.key === 'Enter') { event.preventDefault(); run(submitPinPad); }
        });
        function lock(manual = false) {
            if (pin.open) return;
            if (!readLocal(':pin')) {
                if (manual) toast('Сначала задайте PIN');
                return;
            }
            for (const video of document.querySelectorAll('video')) if (!video.paused) video.pause();
            if (document.fullscreenElement) document.exitFullscreen().catch(() => {});
            stopVoice(true); stopRinging();
            pinBuffer = '';
            const rawLen = Number(readLocal(':pin-len'));
            hasExplicitPinLen = Number.isInteger(rawLen) && rawLen >= 4 && rawLen <= 8;
            pinTargetLen = hasExplicitPinLen ? rawLen : 4;
            pinErrorEl.hidden = true;
            renderPinDots();
            $('app')?.classList.add('pin-locked');
            pin.showModal();
            pin.querySelector('[data-pin-digit="1"]')?.focus();
        }
        let pinAwayTimer = null;
        const inSystemPicker = () => Boolean(globalThis.NotChatAndroid?.isSystemDialog?.());
        function clearPinTimers() {
            clearTimeout(pinAwayTimer);
            pinAwayTimer = null;
            writeLocal(':pin-bg-at', null);
        }
        clearPinTimers();
        lock();
        function onPinBackground() {
            if (!readLocal(':pin') || pin.open || inSystemPicker()) return;
            pinVisibility++;
            const mode = pinTimeoutValue();
            if (mode === 'off') return;
            if (mode === '0') { lock(); return; }
            const sec = Number(mode);
            if (!readLocal(':pin-bg-at')) writeLocal(':pin-bg-at', String(Date.now()));
            clearTimeout(pinAwayTimer);
            pinAwayTimer = setTimeout(() => {
                if (document.hidden && !inSystemPicker()) lock();
            }, sec * 1000);
        }
        function onPinForeground() {
            clearTimeout(pinAwayTimer);
            pinAwayTimer = null;
            const bgAtRaw = readLocal(':pin-bg-at');
            writeLocal(':pin-bg-at', null);
            if (!readLocal(':pin') || pin.open || inSystemPicker() || !bgAtRaw) return;
            const mode = pinTimeoutValue();
            if (mode === 'off') return;
            if (Date.now() - Number(bgAtRaw) >= Number(mode) * 1000) lock();
        }
        window.addEventListener('notchat-background', onPinBackground);
        window.addEventListener('notchat-foreground', onPinForeground);
        document.addEventListener('visibilitychange', () => {
            if (document.hidden) onPinBackground();
            else { onPinForeground(); run(openNotification); }
        });

        let openingNotification = false, webNotificationTarget = null;
        const pendingNotification = () => globalThis.NotChatAndroid?.pendingNotification?.() || webNotificationTarget;
        const finishNotification = token => {
            if (globalThis.NotChatAndroid) NotChatAndroid.finishNotification(token);
            else if (webNotificationTarget === token) webNotificationTarget = null;
        };
        const blockedNotification = () => store.invalid || store.closed || pin.open || $('service-status-dialog')?.open || document.hidden ||
            $('app').getAttribute('aria-busy') !== 'false' || $('attachment-dialog').getAttribute('aria-busy') === 'true';
        async function openNotification() {
            if (openingNotification || blockedNotification()) return;
            const token = pendingNotification();
            if (!token) return;
            openingNotification = true;
            try {
                const parsed = JSON.parse(token);
                const { accountId, roomId, callId: pendingCallId, callAction } = parsed;
                if (accountId !== store.state.account.id) return finishNotification(token);
                if (!store.room(roomId) && !store.offline) {
                    try { await store.apply(await store.request('state')); }
                    catch { return; }
                }
                if (blockedNotification() || pendingNotification() !== token) return;
                if (!store.room(roomId)) {
                    if (!store.offline) {
                        finishNotification(token);
                        toast('Чат из уведомления недоступен');
                    }
                    return;
                }
                document.querySelectorAll('dialog[open]').forEach(panel => panel.close());
                await selectRoom(roomId);
                finishNotification(token);
                if (pendingCallId && callAction === 'accept' && callPhase === 'idle' && !connection) {
                    try {
                        const { call: status } = await store.request('calls?id=' + encodeURIComponent(pendingCallId));
                        if (status && status.incoming && !status.ended && !status.answer) {
                            incoming = status; callPhase = 'ringing'; callEpoch++;
                            callHasVideo = Boolean(status.video);
                            call.querySelector('.call-person').textContent = status.caller || '';
                            await acceptCall();
                        }
                    } catch (err) {
                        if (err?.message) toast(err.message);
                    }
                }
            } finally {
                openingNotification = false;
                if (pendingNotification() && pendingNotification() !== token) run(openNotification);
            }
        }
        window.addEventListener('notchat-open-notification', () => run(openNotification));
        store.subscribe(() => run(openNotification));

        const browserNotices = new Map();
        let browserCursor = store.rawState?.messageCursor;
        const webNotificationsEnabled = () => Notification.permission === 'granted' && readLocal(':web-notifications') === 'on';
        function renderWebNotificationSettings() {
            const enabled = webNotificationsEnabled();
            webNotificationDialog.querySelector('[role=status]').textContent = enabled ? 'Уведомления включены' : Notification.permission === 'denied' ?
                'Уведомления заблокированы в настройках сайта в браузере' : 'Уведомления выключены';
            webNotificationDialog.querySelector('[data-feature=web-notifications-on]').hidden = enabled;
            webNotificationDialog.querySelector('[data-feature=web-notifications-off]').hidden = !enabled;
        }
        function closeBrowserNotices() {
            for (const notice of browserNotices.values()) notice.close();
            browserNotices.clear();
        }
        function observeBrowserMessages() {
            const state = store.rawState;
            if (!Number.isSafeInteger(state?.messageCursor) || state.messageCursor === browserCursor) return;
            const previous = browserCursor;
            browserCursor = state.messageCursor;
            if (!Number.isSafeInteger(previous) || !document.hidden || !webNotificationsEnabled()) return;
            const publish = () => {
                if (!document.hidden || store.invalid || store.closed || !webNotificationsEnabled()) return;
                const claimed = Number(readLocal(':web-notified-through')) || 0;
                const since = Math.max(previous, claimed <= state.messageCursor ? claimed : 0);
                let latest = since;
                const cfg = store.rawState.account?.settings || {};
                const showText = cfg.notifShowText !== false;
                const showAvatar = cfg.notifShowAvatar !== false;
                for (const room of store.rawState.rooms) {
                    if (room.blocked || room.muted || !room.unread || !Number.isSafeInteger(room.latestUnread) || room.latestUnread <= since || room.latestUnread > state.messageCursor) continue;
                    const lastMsg = [...(room.messages || [])].reverse().find(m => !m.deleted && m.author !== store.owner);
                    let bodyText = 'У вас новое сообщение';
                    if (showText && lastMsg) {
                        if (lastMsg.sealed) bodyText = '🔒 Зашифрованное сообщение';
                        else if (lastMsg.text) bodyText = lastMsg.text.slice(0, 140);
                        else if (lastMsg.file) {
                            const ft = String(lastMsg.file.type || '').toLowerCase();
                            bodyText = ft.startsWith('image/') ? '📷 Фото' : ft.startsWith('video/') ? '🎬 Видео' : ft.startsWith('audio/') ? '🎤 Голосовое сообщение' : ('📎 ' + (lastMsg.file.name || 'Файл'));
                        }
                    }
                    const iconSrc = (showAvatar && room.avatar) ? room.avatar : '/4.7.1/assets/logo.png';
                    const titleText = (showAvatar || showText) && room.title ? room.title : 'NotChat';
                    let notice;
                    try {
                        notice = new Notification(titleText, { body: bodyText, icon: iconSrc, tag:accountKey + ':' + room.id });
                    } catch { return; }
                    browserNotices.get(room.id)?.close();
                    browserNotices.set(room.id, notice);
                    notice.onclose = () => { if (browserNotices.get(room.id) === notice) browserNotices.delete(room.id); };
                    notice.onclick = () => {
                        if (store.invalid || store.closed || !webNotificationsEnabled()) return;
                        webNotificationTarget = JSON.stringify({ accountId:store.owner, roomId:room.id, tap:crypto.randomUUID() });
                        window.focus();
                        notice.close();
                        run(openNotification);
                    };
                    latest = Math.max(latest, room.latestUnread);
                }
                if (latest > since) writeLocal(':web-notified-through', String(latest));
            };
            if (navigator.locks) run(() => navigator.locks.request(accountKey + ':web-notification', publish));
            else publish();
        }
        if (browserNotifications) {
            store.subscribe(observeBrowserMessages);
            window.addEventListener('pagehide', closeBrowserNotices);
            window.addEventListener('storage', event => {
                if (event.key === accountKey + ':web-notifications' && !webNotificationsEnabled()) {
                    webNotificationTarget = null;
                    closeBrowserNotices();
                }
            });
        }

        const elapsed = milliseconds => {
            const seconds = Math.max(0, Math.floor(milliseconds / 1000));
            return String(Math.floor(seconds / 60)).padStart(2, '0') + ':' + String(seconds % 60).padStart(2, '0');
        };
        function showElapsed(element, started) {
            const duration = Math.max(0, performance.now() - started);
            element.textContent = elapsed(duration);
            element.dateTime = 'PT' + Math.floor(duration / 1000) + 'S';
        }
        async function recordVoice() {
            if (recording || recordingPending || !room || pin.open || document.hidden || nativeBackground) return;
            if (!navigator.mediaDevices?.getUserMedia || !window.MediaRecorder) throw new Error('Запись голоса недоступна на этом устройстве');
            const roomId = room.id, epoch = ++voiceEpoch;
            recordingPending = true;
            let mic;
            try {
                mic = await navigator.mediaDevices.getUserMedia({ audio: true });
                if (epoch !== voiceEpoch || pin.open || document.hidden || nativeBackground || room.id !== roomId) {
                    mic.getTracks().forEach(track => track.stop()); return;
                }
                const recorder = new MediaRecorder(mic), chunks = [];
                const state = { recorder, cancelled:false, started:performance.now() };
                recorder.ondataavailable = event => chunks.push(event.data);
                recorder.onstop = () => {
                    clearTimeout(state.timer); clearInterval(state.tick);
                    mic.getTracks().forEach(track => track.stop());
                    if (recording === state) { recording = null; recordPanel.hidden = true; }
                    if (state.cancelled) return;
                    if (!chunks.some(chunk => chunk.size)) { toast('Запись пуста. Попробуйте ещё раз.'); return; }
                    const type = recorder.mimeType.split(';')[0], extension = type.split('/')[1] || 'webm';
                    run(async () => {
                        const id = await store.sendAttachment(roomId, new File(chunks, 'Голосовое.' + extension, { type }));
                        toast(store.outbox.some(entry => entry.id === id) ? 'Голосовое добавлено в исходящие' : 'Голосовое отправлено');
                    });
                };
                recorder.onerror = () => { stopVoice(true); toast('Не удалось записать голос. Попробуйте ещё раз.'); };
                recorder.start(250);
                recording = state;
                const clock = recordPanel.querySelector('time');
                showElapsed(clock, state.started); recordPanel.hidden = false;
                state.tick = setInterval(() => { if (recording === state) showElapsed(clock, state.started); }, 250);
                state.timer = setTimeout(() => stopVoice(false), 120000);
            } catch (error) {
                mic?.getTracks().forEach(track => track.stop()); throw error;
            } finally { recordingPending = false; }
        }
        function stopVoice(cancelled) {
            if (cancelled) voiceEpoch++;
            if (!recording) return;
            recording.cancelled ||= cancelled;
            clearTimeout(recording.timer); clearInterval(recording.tick);
            if (recording.recorder.state !== 'inactive') recording.recorder.stop();
        }

        function stopRinging() {
            ringingId = null; ringingEpoch++;
            clearInterval(vibrationTick); vibrationTick = null;
            ringtone.pause();
            try { ringtone.currentTime = 0; navigator.vibrate?.(0); } catch { /* Haptics are optional. */ }
            call.querySelector('[data-feature=call-sound]').hidden = true;
        }
        function syncRinging(retry = false) {
            if (callPhase !== 'ringing' || !incoming || pin.open || document.hidden || nativeBackground || !call.open) {
                if (ringingId) stopRinging(); return;
            }
            if (ringingId === incoming.id && !retry) return;
            if (ringingId !== incoming.id) {
                stopRinging(); ringingId = incoming.id;
                const vibrate = () => { try { navigator.vibrate?.([400, 250, 400]); } catch {} };
                vibrate(); vibrationTick = setInterval(vibrate, 3000);
            }
            const epoch = ++ringingEpoch;
            ringtone.play().then(() => {
                if (epoch === ringingEpoch) call.querySelector('[data-feature=call-sound]').hidden = true;
            }).catch(() => {
                if (epoch === ringingEpoch && ringingId) call.querySelector('[data-feature=call-sound]').hidden = false;
            });
        }
        function callStatus(text) { call.querySelector('.call-status').textContent = text; }
        function syncCallVideoUi() {
            const remoteVid = call.querySelector('.call-remote-video');
            const localVid = call.querySelector('.call-local-video');
            const vTrack = stream?.getVideoTracks()[0];
            const hasRemoteVideo = Boolean(remoteVid?.srcObject && remoteVid.srcObject.getVideoTracks().some(t => t.readyState === 'live'));
            call.classList.toggle('has-remote-video', hasRemoteVideo);
            if (remoteVid) remoteVid.hidden = !hasRemoteVideo;
            if (localVid) localVid.hidden = !(vTrack && vTrack.enabled);
            const vToggle = call.querySelector('[data-feature=call-video-toggle]');
            if (vToggle) {
                vToggle.hidden = !vTrack;
                vToggle.classList.toggle('is-active', Boolean(vTrack?.enabled));
            }
            const flipBtn = call.querySelector('[data-feature=call-flip]');
            if (flipBtn) flipBtn.hidden = !(vTrack && vTrack.enabled);
        }
        function showCall(text, canAccept = false) {
            if (pin.open) return;
            callStatus(text);
            const nameText = call.querySelector('.call-person').textContent || '';
            const badge = $('call-avatar-badge');
            if (badge) badge.textContent = NotChatLocal.firstCharacter(nameText).toUpperCase();
            call.querySelector('[data-feature=call-accept]').hidden = !canAccept;
            const muteBtn = call.querySelector('[data-feature=call-mute]');
            muteBtn.hidden = canAccept;
            muteBtn.disabled = !stream;
            syncCallVideoUi();
            if (!call.open) open(call.id);
            syncRinging();
        }
        function startCallClock() {
            if (connectedAt === null) {
                connectedAt = performance.now();
                callTick = setInterval(() => { if (connectedAt !== null) showElapsed(call.querySelector('.call-time'), connectedAt); }, 500);
            }
            const clock = call.querySelector('.call-time');
            clock.hidden = false; showElapsed(clock, connectedAt);
        }
        async function prepareConnection(epoch, wantVideo = false) {
            if (!window.RTCPeerConnection || !navigator.mediaDevices?.getUserMedia) throw new Error('Звонки недоступны на этом устройстве');
            const config = await store.request('config');
            if (epoch !== callEpoch) throw new Error('Звонок завершён');
            let mediaStream;
            if (wantVideo) {
                try {
                    mediaStream = await navigator.mediaDevices.getUserMedia({ audio: true, video: { facingMode: callCameraFacing } });
                } catch {
                    mediaStream = await navigator.mediaDevices.getUserMedia({ audio: true });
                    toast('Камера недоступна — подключён аудиозвонок');
                }
            } else {
                mediaStream = await navigator.mediaDevices.getUserMedia({ audio: true });
            }
            if (epoch !== callEpoch) { mediaStream.getTracks().forEach(track => track.stop()); throw new Error('Звонок завершён'); }
            stream = mediaStream;
            callHasVideo = stream.getVideoTracks().length > 0;
            const localVid = call.querySelector('.call-local-video');
            if (localVid) localVid.srcObject = callHasVideo ? stream : null;
            const pcConfig = {
                iceServers: Array.isArray(config.iceServers) ? config.iceServers : [],
                ...(config.relayAvailable && callRelayOnly() ? { iceTransportPolicy: 'relay' } : {})
            };
            const pc = connection = new RTCPeerConnection(pcConfig);
            stream.getTracks().forEach(track => pc.addTrack(track, stream));
            pc.ontrack = event => {
                if (connection !== pc) return;
                const remoteStream = event.streams[0] || new MediaStream([event.track]);
                call.querySelector('.call-remote').srcObject = remoteStream;
                const remoteVid = call.querySelector('.call-remote-video');
                if (remoteVid) remoteVid.srcObject = remoteStream;
                syncCallVideoUi();
            };
            pc.onicecandidate = event => {
                if (connection !== pc || !event.candidate) return;
                if (!callId) iceQueue.push(event.candidate.toJSON());
                else store.request('calls', { action:'candidate', id:callId, candidate:event.candidate.toJSON() }).catch(() => {});
            };
            pc.onconnectionstatechange = () => {
                if (connection !== pc) return;
                if (pc.connectionState === 'connected') {
                    callPhase = 'connected'; stopRinging(); callStatus(callHasVideo ? 'Видеозвонок' : 'Разговор'); startCallClock();
                    call.querySelector('[data-feature=call-mute]').disabled = false;
                    syncCallVideoUi();
                }
                if (pc.connectionState === 'disconnected') callStatus('Восстанавливаем соединение…');
                if (pc.connectionState === 'failed') run(async () => { await endCall(); toast('Не удалось соединить участников'); });
            };
            syncCallVideoUi();
            return pc;
        }
        function resetCall() {
            callEpoch++; callPhase = 'idle'; callHasVideo = false; stopRinging();
            call.querySelector('.call-person').textContent = '';
            call.classList.remove('has-remote-video');
            clearInterval(callTick); clearTimeout(incomingExpiry); callTick = incomingExpiry = null; connectedAt = null;
            const clock = call.querySelector('.call-time'); clock.hidden = true; clock.textContent = '00:00'; clock.removeAttribute('datetime');
            connection?.close(); stream?.getTracks().forEach(track => track.stop());
            call.querySelector('.call-remote').srcObject = null;
            const remoteVid = call.querySelector('.call-remote-video'), localVid = call.querySelector('.call-local-video');
            if (remoteVid) { remoteVid.srcObject = null; remoteVid.hidden = true; }
            if (localVid) { localVid.srcObject = null; localVid.hidden = true; }
            connection = stream = callId = incoming = null; iceCount = 0; iceQueue = [];
            const muteBtn = call.querySelector('[data-feature=call-mute]');
            muteBtn.classList.remove('is-active');
            muteBtn.setAttribute('aria-label', 'Отключить микрофон');
            syncCallVideoUi();
            if (call.open) call.close();
        }
        async function endCall() {
            const id = callId || incoming?.id; resetCall();
            if (id) await store.request('calls', { action:'end', id });
        }
        async function startCall(withVideo = false) {
            if (callPhase !== 'idle' || connection || call.open || room?.kind !== 'personal' || room.canCall === false || pin.open) return;
            const roomId = room.id, epoch = ++callEpoch;
            callPhase = 'calling';
            callHasVideo = Boolean(withVideo);
            call.querySelector('.call-person').textContent = room.title;
            callStatus(withVideo ? 'Подключаем камеру и микрофон…' : 'Подключаем микрофон…');
            showCall(withVideo ? 'Подключаем камеру…' : 'Подключаем микрофон…');
            try {
                const pc = await prepareConnection(epoch, Boolean(withVideo));
                await pc.setLocalDescription(await pc.createOffer());
                if (epoch !== callEpoch) return;
                const { id } = await store.request('calls', { action:'start', roomId, video: Boolean(withVideo), sdp:pc.localDescription.sdp });
                if (epoch !== callEpoch) { await store.request('calls', { action:'end', id }); return; }
                callId = id; showCall('Ждём ответа…');
                await Promise.all(iceQueue.splice(0).map(candidate => store.request('calls', { action:'candidate', id, candidate })));
            } catch (error) { if (epoch === callEpoch) { resetCall(); throw error; } }
        }
        async function acceptCall() {
            if (!incoming || connection || callPhase !== 'ringing' || pin.open) return;
            const { id, offer, video } = incoming, epoch = ++callEpoch;
            callHasVideo = Boolean(video);
            callPhase = 'connecting'; stopRinging(); clearTimeout(incomingExpiry); showCall('Подключаемся…');
            try {
                const pc = await prepareConnection(epoch, Boolean(video));
                callId = id;
                await pc.setRemoteDescription({ type:'offer', sdp:offer });
                await pc.setLocalDescription(await pc.createAnswer());
                if (epoch !== callEpoch) return;
                await store.request('calls', { action:'answer', id, sdp:pc.localDescription.sdp });
                if (epoch === callEpoch && iceQueue.length) {
                    await Promise.all(iceQueue.splice(0).map(candidate => store.request('calls', { action:'candidate', id, candidate }).catch(() => {})));
                }
            } catch (error) {
                if (epoch === callEpoch) {
                    if (error.status === 409) resetCall(); // Another session may already be talking.
                    else await endCall();
                    throw error;
                }
            }
        }
        async function pollCall() {
            try {
                if (!store.closed && !store.invalid && ((!pin.open && !document.hidden && !nativeBackground) || callId || incoming)) {
                    const epoch = callEpoch, id = callId || incoming?.id;
                    const { call:status } = await store.request('calls' + (id ? '?id=' + encodeURIComponent(id) : ''));
                    if (epoch !== callEpoch) return;
                    if (callPhase === 'idle' && !callId && status && status.incoming && !status.ended && !status.answer) {
                        incoming = status; callPhase = 'ringing'; callEpoch++;
                        callHasVideo = Boolean(status.video);
                        call.querySelector('.call-person').textContent = status.caller;
                        const incomingId = status.id;
                        incomingExpiry = setTimeout(() => { if (callPhase === 'ringing' && incoming?.id === incomingId) run(endCall); }, 60000);
                        showCall((status.video ? 'Видеозвонок · ' : 'Аудиозвонок · ') + status.caller, true);
                    } else if (id && (!status || status.ended)) {
                        resetCall(); toast('Звонок завершён');
                    } else if (callPhase === 'ringing' && status?.id === incoming?.id) {
                        if (status.answer) resetCall(); // Answered from another session of this account.
                        else showCall((status.video ? 'Видеозвонок · ' : 'Аудиозвонок · ') + status.caller, true);
                    } else if (callId && status?.id === callId && connection) {
                        const pc = connection;
                        if (status.answer && !pc.remoteDescription) await pc.setRemoteDescription({ type:'answer', sdp:status.answer });
                        while (epoch === callEpoch && pc.remoteDescription && iceCount < status.candidates.length) {
                            await pc.addIceCandidate(status.candidates[iceCount++]).catch(() => {});
                        }
                    }
                }
            } catch { /* The next poll retries after reconnecting. */ }
            finally { if (!store.closed && !store.invalid) setTimeout(pollCall, 1500); }
        }
        setTimeout(pollCall, 1500);
        call.addEventListener('close', () => { if (!call.open) stopRinging(); });
        pin.addEventListener('close', () => syncRinging());
        function suspendMediaAlerts() { stopVoice(true); stopRinging(); }
        window.addEventListener('notchat-background', () => { nativeBackground = true; suspendMediaAlerts(); });
        window.addEventListener('notchat-open-notification', () => { nativeBackground = false; syncRinging(); });
        document.addEventListener('visibilitychange', () => {
            if (document.hidden) suspendMediaAlerts();
            else { syncRinging(); if (connectedAt !== null) showElapsed(call.querySelector('.call-time'), connectedAt); }
        });
        window.addEventListener('pagehide', () => {
            const id = callId || incoming?.id; suspendMediaAlerts(); resetCall();
            if (id && !globalThis.NCWeb) {
                const payload = JSON.stringify({ action:'end', id });
                const headers = { 'Content-Type':'application/json' };
                try {
                    const sig = globalThis.NotChatAndroid?.appDpopSign?.('POST', '/api/calls', payload);
                    if (sig) headers['X-DPoP'] = sig;
                } catch {}
                fetch('/api/calls', { method:'POST', credentials:'same-origin', keepalive:true, headers, body:payload }).catch(() => {});
            }
        });

        function pickAvatar(update) {
            const input = document.createElement('input');
            input.type = 'file';
            input.accept = 'image/png,image/jpeg,image/webp';
            input.onchange = () => run(async () => {
                if (!input.files[0]) return;
                await update(await resizedPhoto(input.files[0]));
                toast('Фото обновлено');
            });
            input.click();
        }
        const actions = {
            'report-account': value => showReport('account', value),
            'report-room': value => showReport('room', value),
            'archive-unlock-open': value => {
                archiveDescriptor = store.room(value || room.id)?.archiveKey;
                if (!archiveDescriptor) return;
                $('archive-history-password').value=''; open(archiveUnlock.id);
            },
            'archive-unlock': async () => {
                if (!archiveDescriptor) return;
                await store.secrets.unlockArchive(archiveDescriptor, $('archive-history-password').value);
                await store.refreshView(); archiveUnlock.close(); window.dispatchEvent(new Event('notchat-archive-unlocked')); toast('История открыта');
            },
            directory: async () => { open(directory.id); await showDirectory(); },
            folders: () => { editingFolderId = null; renderFoldersDialog(); open('folders-dialog'); },
            'qr-self': () => {
                const a = store.state.account, link = profilePublicLink(a);
                const idBase = location.hostname.toLowerCase() === 'app.notchatx.com' ? '/chat#id=' : '/4.7.1.html#id=';
                showQr({ title: a.name, subtitle: link ? link.label : (a.uid ? 'ID ' + a.uid : '@' + a.username), url: link ? link.href : (location.origin + idBase + encodeURIComponent(a.uid || a.id)) });
            },
            'qr-person': value => {
                const p = previewPeople.get(value) || knownPerson(value);
                if (!p) return;
                const link = profilePublicLink(p);
                const idBase = location.hostname.toLowerCase() === 'app.notchatx.com' ? '/chat#id=' : '/4.7.1.html#id=';
                showQr({ title: p.alias || p.name, subtitle: link ? link.label : (p.uid ? 'ID ' + p.uid : '@' + p.username), url: link ? link.href : (location.origin + idBase + encodeURIComponent(p.uid || p.id)) });
            },
            'person-preview': value => { const person = foundPeople.find(item => item.id === value || item.uid === value || item.username === value); if (person) showPerson(person); },
            'room-preview': showRoomPreview,
            mention: openMention,
            'copy-handle': async value => { await copyText(value); toast('Скопировано'); },
            person: async value => { const id = await store.create(value, 'personal', false, null, false, { peerId: value }); directory.close(); profilePreview.close(); $('contacts-dialog').close(); await selectRoom(id); },
            contact: value => {
                contactTarget = value;
                contactEditor.querySelector('input').value = store.state.contacts.find(person => person.id === value || person.username === value)?.alias || '';
                open(contactEditor.id);
            },
            'remove-contact': async value => { await command('removeContact', { accountId:value }); toast('Контакт удалён'); },
            join: async value => { const id = await command('join', { roomId:value }); directory.close(); profilePreview.close(); await selectRoom(id); },
            sessions: async () => { open(devices.id); await showDevices(); },
            password: () => {
                const form = password.querySelector('form');
                const hasPassword = store.state.account.hasPassword;
                form.reset();
                form.elements.current.required = hasPassword;
                form.elements.current.closest('label').hidden = !hasPassword;
                password.querySelector('[data-feature=password-remove]').hidden = !hasPassword || !store.state.account.phone || !store.availability.sms;
                open(password.id);
            },
            'password-remove': async () => {
                const current = password.querySelector('input[name=current]');
                if (!current.reportValidity() || !(await uiConfirm('Отключить облачный пароль?', 'Для входа будет достаточно кода из SMS.', 'Отключить', true))) return;
                await savePassword({ current:current.value, next:'' });
            },
            'end-device': async value => { await store.request('sessions', { id:value }); await showDevices(); },
            'end-others': async () => { if (await uiConfirm('Завершить сеансы?', 'Вы выйдете из аккаунта на всех остальных устройствах.', 'Завершить', true)) { await store.request('sessions', { all:true }); await showDevices(); } },
            privacy: showPrivacy,
            'delete-account-open': () => {
                const form = deleteAccountDialog.querySelector('form');
                const hasPassword = store.state.account.hasPassword;
                const submitBtn = form.querySelector('[type=submit]');
                form.reset();
                submitBtn.disabled = false;
                submitBtn.textContent = 'Удалить аккаунт навсегда';
                form.querySelector('[role=alert]').hidden = true;
                form.elements.password.closest('label').hidden = !hasPassword;
                form.elements.password.required = hasPassword;
                form.elements.password.disabled = !hasPassword;
                open(deleteAccountDialog.id);
            },
            phone: () => {
                const form = phone.querySelector('form');
                form.reset();
                form.elements.phone.value = store.state.account.phone || '';
                open(phone.id);
            },
            'phone-code': async () => {
                const number = phone.querySelector('input[name=phone]');
                if (!number.reportValidity()) return;
                await store.request('phone/request', { phone:number.value });
                toast('SMS отправлено');
            },
            push: () => { syncNotifToggles(); open(push.id); },
            'push-on': () => { promptPush = true; NotChatAndroid.enablePush(); },
            'open-call-perms': () => { NotChatAndroid?.openFullScreenIntentSettings?.(); },
            'web-notifications': () => { syncNotifToggles(); renderWebNotificationSettings(); open(webNotificationDialog.id); },
            'web-notifications-on': async () => {
                const permission = Notification.permission === 'granted' ? 'granted' : await Notification.requestPermission();
                if (permission === 'granted') writeLocal(':web-notifications', 'on');
                renderWebNotificationSettings();
            },
            'web-notifications-off': () => {
                writeLocal(':web-notifications', null);
                webNotificationTarget = null;
                closeBrowserNotices();
                renderWebNotificationSettings();
            },
            'push-off': async () => {
                await store.request('push', { registration:null });
                writeLocal(':push', null);
                toast('Уведомления отключены');
            },
            block: async value => { await command('block', { accountId:value }); $('info-dialog').close(); toast('Пользователь заблокирован'); },
            unblock: async value => { await command('unblock', { accountId:value }); showPrivacy(); },
            mute: async value => {
                const targetId = value || room?.id;
                if (!targetId) return;
                const res = await store.mute(targetId);
                toast(res?.muted ? 'Уведомления чата отключены' : 'Уведомления чата включены');
                window.dispatchEvent(new Event('notchat-info-refresh'));
                return res;
            },
            appearance: () => { refreshWallpaper(); resetPinForm(); open(appearance.id); },
            'device-keys': () => reviewDeviceKeys(room),
            'history-recovery': async()=>{open(historyRecovery.id);await loadHistoryRecovery();},
            'history-password-mode': ()=>{historyForm.reset();historyModeView('password');},
            'history-disable-mode': ()=>{historyForm.reset();historyModeView('disable');},
            'history-unlock-mode': ()=>{historyForm.reset();historyModeView('unlock');},
            'device-keys-approve': async () => {
                if (keyApprove.disabled || !keyReview?.directory) return;
                const review = keyReview;
                keyApprove.disabled = true;
                try {
                    await store.approveEncryptionDirectory(review.roomId, review.directory);
                    if (keyReview === review) deviceKeys.close();
                    toast('Ключи устройств подтверждены');
                } catch (error) { if (keyReview === review) keyStatus.textContent = error.message; }
                finally { if (keyReview === review) keyApprove.disabled = false; }
            },
            secret: () => {
                secretRoom = room.id;
                const value = store.secrets.get(secretRoom);
                keyInput.type = 'password';
                keyInput.value = value || '';
                secret.querySelector('[data-feature=secret-generate]').hidden = Boolean(value);
                secret.querySelector('[data-feature=secret-remove]').hidden = !value;
                open(secret.id);
            },
            'secret-generate': () => { keyInput.value = NotChatSecrets.generate(); keyInput.type = 'text'; keyInput.select(); },
            'secret-show': () => { keyInput.type = keyInput.type === 'password' ? 'text' : 'password'; },
            'secret-remove': async () => {
                if (!(await uiConfirm('Удалить ключ?', 'Для просмотра секретных сообщений его придётся ввести снова.', 'Удалить', true))) return;
                store.secrets.clear(secretRoom);
                window.dispatchEvent(new Event('notchat-clear-cache'));
                await store.apply(store.rawState, true);
                keyInput.value = '';
                secret.close();
            },
            'wallpaper-remove': () => changeWallpaper(null),
            'wallpaper-sync': () => {
                const local = readLocal(':wallpaper');
                if (local !== null) return changeWallpaper(local || null);
            },
            'pin-lock': () => lock(true),
            'pin-remove': async () => {
                const current = pinForm.elements.currentPin;
                if (!current.reportValidity()) return;
                try { await verifyPin(current.value); }
                catch (error) { showPinError(error); return; }
                writeLocal(':pin', null);
                clearPinTimers();
                $('app')?.classList.remove('pin-locked');
                resetPinForm();
                toast('PIN отключён');
            },
            outbox: () => { showOutbox(); open(outbox.id); },
            'outbox-retry': value => store.changePending(value, false),
            'outbox-remove': value => store.changePending(value, true),
            cache: async () => { await showCache(); open(storage.id); },
            'cache-clear': async () => {
                await store.clearCache();
                window.dispatchEvent(new CustomEvent('notchat-clear-cache', { detail:{ cleared:true } }));
                await showCache();
                toast('Кэш переписки и вложений очищен');
            },
            'avatar-tone': () => { renderAvatarTone(); open(avatarToneDialog.id); },
            'avatar-tone-select': async value => {
                if (changingAvatarTone) return;
                const tone = value === 'default' ? null : value;
                changingAvatarTone = true; renderAvatarTone();
                try { await store.avatarTone(tone); toast('Цвет аватара обновлён'); }
                finally { changingAvatarTone = false; renderAvatarTone(); }
            },
            avatar: () => pickAvatar(avatar => {
                const { name, username, bio } = store.state.account;
                return store.preferences({ name, username, bio, avatar }, {});
            }),
            'room-avatar': () => {
                const current = room;
                pickAvatar(avatar => store.updateRoom(current.id, { title:current.title, subtitle:current.description, avatar }));
            },
            forward: async value => {
                const id = await store.forward(value, forwardSource);
                forward.close();
                toast(store.outbox.some(entry => entry.id === id) ? 'Пересылка добавлена в исходящие' : 'Сообщение переслано');
            },
            moderate: () => { moderatedRoom = room.id; showModeration(); },
            'member-tap': value => {
                const current = store.room(moderatedRoom);
                const person = current?.participants?.find(p => p.id === value);
                if (!person) return;
                memberTarget = person;
                $('member-action-name').textContent = person.name;
                $('member-action-sub').textContent = personSub(person);
                memberActionDialog.querySelector('[data-feature=member-promote]').hidden = person.role === 'admin' || current.myRole !== 'owner';
                open(memberActionDialog.id);
            },
            'member-promote': async () => {
                if (!memberTarget) return;
                await command('moderate', { roomId: moderatedRoom, accountId: memberTarget.id, operation: 'admin' });
                memberActionDialog.close();
                showModeration();
                toast('Назначен администратором');
            },
            'member-ban': async () => {
                if (!memberTarget) return;
                if (!(await uiConfirm('Удалить из чата?', memberTarget.name + ' будет удалён из чата.', 'Удалить', true))) return;
                await command('moderate', { roomId: moderatedRoom, accountId: memberTarget.id, operation: 'ban' });
                memberActionDialog.close();
                showModeration();
                toast('Участник удалён из чата');
            },
            'remove-room': async value => {
                const current = room;
                const labels = { hide:'Очистить историю у себя и скрыть чат?', clearDirect:'Удалить переписку и вложения у обоих собеседников?', leave:'Покинуть чат?', deleteRoom:'Удалить чат и его историю у всех участников?' };
                if (!(await uiConfirm('Подтвердите действие', labels[value], 'Удалить', true))) return;
                await command(value, { roomId:current.id });
                $('info-dialog').close();
                await selectRoom('saved');
            },
            voice: recordVoice,
            'voice-stop': () => stopVoice(false),
            'voice-cancel': () => stopVoice(true),
            call: () => startCall(false),
            'call-video': () => startCall(true),
            'call-accept': acceptCall,
            'call-end': endCall,
            'call-sound': () => syncRinging(true),
            'call-mute': () => {
                const track = stream?.getAudioTracks()[0];
                if (!track) return;
                track.enabled = !track.enabled;
                const btn = call.querySelector('[data-feature=call-mute]');
                btn.classList.toggle('is-active', !track.enabled);
                btn.setAttribute('aria-label', track.enabled ? 'Отключить микрофон' : 'Включить микрофон');
            },
            'call-video-toggle': () => {
                const track = stream?.getVideoTracks()[0];
                if (!track) return;
                track.enabled = !track.enabled;
                syncCallVideoUi();
            },
            'call-flip': async () => {
                const oldTrack = stream?.getVideoTracks()[0];
                if (!oldTrack || !connection) return;
                callCameraFacing = callCameraFacing === 'user' ? 'environment' : 'user';
                const fresh = await navigator.mediaDevices.getUserMedia({ video: { facingMode: callCameraFacing } });
                const newTrack = fresh.getVideoTracks()[0];
                if (!newTrack) return;
                const sender = connection.getSenders().find(s => s.track === oldTrack);
                if (sender) await sender.replaceTrack(newTrack);
                stream.removeTrack(oldTrack);
                oldTrack.stop();
                stream.addTrack(newTrack);
                syncCallVideoUi();
            }
        };
        document.addEventListener('click', event => {
            const target = event.target.closest('[data-feature]');
            if (target) run(() => actions[target.dataset.feature]?.(target.dataset.value));
        });
        async function openDeepLink() {
            let ref = '';
            const nativeToken = globalThis.NotChatAndroid?.consumeDeepLink?.();
            if (nativeToken) {
                if (nativeToken.startsWith('id:') || nativeToken.startsWith('u:')) ref = nativeToken.slice(nativeToken.indexOf(':') + 1);
            }
            if (!ref) {
                const mId = location.hash.match(/^#id=([1-9][0-9]{8}|user_[a-f0-9-]{36})$/i);
                const mUser = location.hash.match(/^#(?:u=|@)([a-z0-9_]{3,32})$/i);
                if (mId) ref = mId[1];
                else if (mUser) ref = mUser[1].toLowerCase();
                if (ref && history.replaceState) {
                    try { history.replaceState(null, '', location.pathname + location.search); } catch {}
                }
            }
            if (!ref) return;
            const me = store.state.account;
            if (ref === me.id || ref === me.uid || (me.username && ref.toLowerCase() === me.username.toLowerCase())) {
                window.dispatchEvent(new Event('notchat-open-my-profile'));
                return;
            }
            try {
                const person = await store.request('user?ref=' + encodeURIComponent(ref));
                if (person) showPerson(person);
            } catch {}
        }
        window.addEventListener('hashchange', () => run(openDeepLink));
        window.addEventListener('notchat-deep-link', () => run(openDeepLink));
        run(openDeepLink);
        return {
            openNotification,
            showQr,
            showPerson,
            showRoomPreview,
            manualMedia,
            presenceText: presenceLabel,
            refreshPresence: renderPeoplePresence,
            refreshSettingsSummary() {
                const pinSub = $('settings-pin-summary');
                if (pinSub) pinSub.textContent = readLocal(':pin') ? ('Код-пароль · ' + pinTimeoutLabels[pinTimeoutValue()]) : 'Обои переписки и код-пароль';
                const foldersSub = $('settings-folders-summary');
                if (foldersSub) {
                    const n = (store.state.settings.folders || []).length;
                    foldersSub.textContent = n ? `Папок: ${n}` : 'Свои вкладки в списке чатов';
                }
                const cloudSub = $('settings-cloud-summary');
                if (cloudSub) cloudSub.textContent = store.state.account.hasPassword ? 'Облачный пароль включён' : 'Не установлен (можно задать)';
                const phoneSub = $('settings-phone-summary');
                if (phoneSub) phoneSub.textContent = store.state.account.phone || 'Не привязан';
                const outboxSub = $('settings-outbox-summary');
                if (outboxSub) outboxSub.textContent = store.outbox.length ? `В очереди: ${store.outbox.length}` : 'Очередь отправки пуста';
                const cacheSub = $('settings-cache-summary');
                if (cacheSub && store.cache) {
                    store.cacheStats().then(s => {
                        const total = (s.history || 0) + (s.attachments || 0) + (s.outbox || 0);
                        cacheSub.textContent = total < 1024 * 1024 ? Math.round(total / 1024) + ' КБ занято' : (total / (1024 * 1024)).toFixed(1) + ' МБ занято';
                    }).catch(() => {});
                }
            },
            async roomDetails({ handle, description, photo }) {
                return { handle, description, ...(photo ? { avatar:await resizedPhoto(photo) } : {}) };
            },
            contacts: contactList,
            render(current) {
                room = current;
                if (avatarToneDialog.open) renderAvatarTone();
                const nextContacts = JSON.stringify(store.state.contacts);
                if (contactsSignature !== nextContacts) {
                    contactsSignature = nextContacts;
                    if ($('contacts-dialog').open) $('contacts-list').innerHTML = contactList();
                }
                renderPeoplePresence();
                if (current.kind === 'personal' && current.peer && !current.peer.deleted) {
                    const protection = current.deviceEncryption ? 'Шифрование по ключам устройств' : store.secrets.get(current.id) ? 'Секретные сообщения' : '';
                    const activity = store.offline ? 'Соединение…' : presenceLabel(current.peer);
                    $('room-subtitle').textContent = [protection, activity || (!protection ? current.subtitle : '')].filter(Boolean).join(' · ');
                    $('room-subtitle').dataset.presence = !store.offline && store.presencePerson(current.peer)?.online ? 'online' : 'offline';
                } else delete $('room-subtitle').dataset.presence;
                document.querySelector('.feature-call').hidden = current.kind !== 'personal' || current.blocked || current.canCall === false;
                document.querySelector('.feature-record').hidden = current.readOnly || current.blocked || current.archiveLocked;
            },
            info(current) {
                if (current.restored) {
                    return '<p class="classic-subtitle">Личная копия истории. Заметки здесь видны только вам.</p>' +
                        '<div class="classic-btn-wrap">' +
                        (current.archiveLocked ? button('Открыть историю паролем','archive-unlock-open',current.id,'primary-button') : '') +
                        button('Удалить личную копию','remove-room','deleteRoom','classic-danger-btn') + '</div>';
                }
                if (current.kind === 'saved') return '';
                if (current.kind === 'personal' && current.peer) {
                    const user = current.peer;
                    if (user.deleted) return '<div class="classic-card">' + actionRow('Очистить у себя', 'remove-room', 'hide', '<path d="M3 6h18M9 6V3h6v3M5 6l1 15h12l1-15"/>', 'is-danger') + '</div>';
                    const mine = store.state.blocks.some(person => person.id === user.id);
                    const contact = store.state.contacts.some(person => person.id === user.id);
                    const bellIcon = '<path d="M10.3 3.3A6 6 0 0 1 18 9v5l2 2v1H4v-1l2-2V9c0-1 .3-2 .7-2.8M9.5 21h5M3 3l18 18"/>';
                    const contactCard = '<div class="classic-card">' + actionRow(
                        contact ? 'Удалить из контактов' : 'Добавить в контакты',
                        contact ? 'remove-contact' : 'contact',
                        user.id,
                        '<path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M19 8v6m-3-3h6"/>',
                        contact ? '' : 'is-success'
                    ) + actionRow(current.muted ? 'Включить уведомления' : 'Отключить уведомления', 'mute', current.id, bellIcon) + '</div>';
                    const secRows = [
                        ('deviceEncryption' in current && !current.blocked) ? actionRow('Ключи устройств', 'device-keys', '', '<rect x="5" y="11" width="14" height="10" rx="2"/><path d="M8 11V7a4 4 0 0 1 8 0v4"/>') : '',
                        (!current.deviceEncryption || store.secrets.get(current.id) || current.messages.some(message => message.sealed && message.sealed.version !== 2)) ? actionRow('Секретные сообщения', 'secret', '', '<path d="M12 3 4 7v5c0 5 3.4 8.2 8 9 4.6-.8 8-4 8-9V7l-8-4Z"/>') : ''
                    ].filter(Boolean).join('');
                    const secCard = secRows ? '<div class="classic-card">' + secRows + '</div>' : '';
                    const dangerRows = [
                        actionRow(mine ? 'Разблокировать' : 'Заблокировать', mine ? 'unblock' : 'block', user.id, '<circle cx="12" cy="12" r="9"/><path d="m5.6 5.6 12.8 12.8"/>', mine ? '' : 'is-danger'),
                        actionRow('Пожаловаться', 'report-account', user.id, '<circle cx="12" cy="12" r="9"/><path d="M12 8v5m0 3.5h.01"/>', 'is-danger'),
                        actionRow('Очистить у себя', 'remove-room', 'hide', '<path d="M3 6h18M9 6V3h6v3M5 6l1 15h12l1-15"/>', 'is-danger'),
                        actionRow('Очистить у обоих', 'remove-room', 'clearDirect', '<path d="M3 6h18M9 6V3h6v3M5 6l1 15h12l1-15m-7 4v7m4-7v7"/>', 'is-danger')
                    ].join('');
                    return contactCard + secCard + '<div class="classic-card">' + dangerRows + '</div>';
                }
                const bellIcon = '<path d="M10.3 3.3A6 6 0 0 1 18 9v5l2 2v1H4v-1l2-2V9c0-1 .3-2 .7-2.8M9.5 21h5M3 3l18 18"/>';
                const manageRows = [
                    actionRow(current.muted ? 'Включить уведомления' : 'Отключить уведомления', 'mute', current.id, bellIcon),
                    current.handle ? actionRow('Скопировать адрес', 'copy-handle', '@' + current.handle, '<rect x="8" y="8" width="12" height="13" rx="2"/><path d="M16 8V3H3v13h5"/>') : '',
                    actionRow('Участники', 'moderate', '', '<path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2m20 0v-2a4 4 0 0 0-3-3.9M15 3.1a4 4 0 0 1 0 7.8"/><circle cx="9" cy="7" r="4"/>'),
                    current.canEdit ? actionRow('Изменить фото чата', 'room-avatar', '', '<path d="M4 7h4l2-2h4l2 2h4a1 1 0 0 1 1 1v10a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a1 1 0 0 1 1-1Z"/><circle cx="12" cy="13" r="3.5"/>') : ''
                ].filter(Boolean).join('');
                const dangerRows = [
                    actionRow('Пожаловаться', 'report-room', current.id, '<circle cx="12" cy="12" r="9"/><path d="M12 8v5m0 3.5h.01"/>', 'is-danger'),
                    actionRow(current.myRole === 'owner' ? 'Удалить чат навсегда' : 'Покинуть чат', 'remove-room', current.myRole === 'owner' ? 'deleteRoom' : 'leave', '<path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4m7 14 5-5-5-5m5 5H9"/>', 'is-danger')
                ].join('');
                return (manageRows ? '<div class="classic-card">' + manageRows + '</div>' : '') + '<div class="classic-card">' + dangerRows + '</div>';
            },
            forward(roomId, messageId) {
                forwardSource = { roomId, messageId };
                results(forward, store.state.rooms.filter(item => !item.readOnly && !item.blocked).map(item => `<button type="button" class="classic-action-row" data-feature="forward" data-value="${esc(item.id)}"><span>${esc(item.title)}</span><span class="settings-chevron" aria-hidden="true">›</span></button>`).join('') || '<p class="classic-empty-note">Нет доступных чатов</p>');
                open(forward.id);
            }
        };
    }

    globalThis.NotChatFeatures = { attach, save };
})();
