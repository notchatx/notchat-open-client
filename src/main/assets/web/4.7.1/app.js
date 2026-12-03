(function () {
    'use strict';
    const $ = id => document.getElementById(id);
    const escape = text => String(text ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
    const paths = {
        chat: '<path d="M21 11.5a8.4 8.4 0 0 1-.9 3.8 8.5 8.5 0 0 1-7.6 4.7 8.4 8.4 0 0 1-3.8-.9L3 21l1.9-5.7a8.4 8.4 0 0 1-.9-3.8 8.5 8.5 0 0 1 4.7-7.6A8.4 8.4 0 0 1 12.5 3h.5a8.5 8.5 0 0 1 8 8v.5Z"/>',
        bookmark: '<path d="M6 4h12v17l-6-4-6 4V4Z"/>', users: '<path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2m20 0v-2a4 4 0 0 0-3-3.9M15 3.1a4 4 0 0 1 0 7.8"/><circle cx="9" cy="7" r="4"/>',
        search: '<circle cx="10.5" cy="10.5" r="6.5"/><path d="m16 16 5 5"/>', compose: '<path d="M12 4H5a2 2 0 0 0-2 2v13a2 2 0 0 0 2 2h13a2 2 0 0 0 2-2v-7m-5-9 4 4M10 16l4-1L22 7l-4-4-8 8v5Z"/>',
        moon: '<path d="M21 13A9 9 0 0 1 11 3a9 9 0 1 0 10 10Z"/>', sun: '<circle cx="12" cy="12" r="4"/><path d="M12 2v2m0 16v2M2 12h2m16 0h2M5 5l1 1m12 12 1 1M5 19l1-1M18 6l1-1"/>',
        settings: '<path d="m9 3-.6 3L6 7 3 6l-2 4 2.5 2L3 15l3 3 2.4-.5L10 21h4l1.6-3.5L18 18l3-3-.5-3L23 10l-2-4-3 1-2.4-1-.6-3H9Z"/><circle cx="12" cy="12" r="3"/>',
        attach: '<path d="m21 11-8 8a6 6 0 0 1-8.5-8.5l8-8a4 4 0 0 1 5.6 5.6l-8 8a2 2 0 0 1-2.8-2.8l7.5-7.5"/>', send: '<path d="m22 2-7 20-4-9-9-4 20-7Zm0 0L11 13"/>',
        close: '<path d="m6 6 12 12M6 18 18 6"/>', back: '<path d="m15 5-7 7 7 7"/>', chevron: '<path d="m9 5 7 7-7 7"/>', info: '<circle cx="12" cy="12" r="9"/><path d="M12 11v6m0-10h.01"/>',
        star: '<path d="m12 3 2.8 5.7 6.2.9-4.5 4.4 1.1 6.2-5.6-3-5.6 3 1.1-6.2L3 9.6l6.2-.9L12 3Z"/>', pin: '<path d="m16 3 5 5-4 1-4 4v4l-2 2-6-6 2-2h4l4-4 1-4ZM8 16l-5 5"/>',
        reply: '<path d="m9 4-7 7 7 7m-7-7h12a7 7 0 0 1 7 7v2"/>', edit: '<path d="m16 3 5 5-12 12-6 1 1-6L16 3Zm-2 2 5 5"/>', trash: '<path d="M3 6h18M9 6V3h6v3M5 6l1 15h12l1-15M10 10v7m4-7v7"/>',
        heart: '<path d="M20.8 4.6a5.5 5.5 0 0 0-7.8 0L12 5.7l-1.1-1.1a5.5 5.5 0 0 0-7.8 7.8L12 21l8.8-8.6a5.5 5.5 0 0 0 0-7.8Z"/>',
        file: '<path d="M14 2H5v20h14V7l-5-5Zm0 0v6h5M8 13h8m-8 4h5"/>', download: '<path d="M12 3v12m-5-5 5 5 5-5M4 16v5h16v-5"/>', check: '<path d="m5 12 4 4L19 6"/>'
    };
    paths.more = '<circle cx="5" cy="12" r="1"/><circle cx="12" cy="12" r="1"/><circle cx="19" cy="12" r="1"/>';
    paths.copy = '<rect x="8" y="8" width="12" height="13" rx="2"/><path d="M16 8V3H3v13h5"/>';
    paths.mic = '<rect x="9" y="2" width="6" height="13" rx="3"/><path d="M5 10a7 7 0 0 0 14 0m-7 7v5m-3 0h6"/>';
    paths.phone = '<path d="M7 3H3v3a15 15 0 0 0 15 15h3v-4l-5-2-2 2a12 12 0 0 1-7-7l2-2-2-5Z"/>';
    paths.zoom = '<circle cx="10" cy="10" r="6"/><path d="m15 15 6 6M7 10h6m-3-3v6"/>';
    paths.read = '<path d="m3 12 4 4L17 6m-6 10 10-10"/>';
    paths.bellOff = '<path d="M10.3 3.3A6 6 0 0 1 18 9v5l2 2v1H4v-1l2-2V9c0-1 .3-2 .7-2.8M9.5 21h5M3 3l18 18"/>';
    paths.video = '<rect x="2" y="6" width="14" height="12" rx="2"/><path d="m16 10 6-4v12l-6-4"/>';
    paths.qr = '<rect x="3" y="3" width="7" height="7" rx="1"/><rect x="14" y="3" width="7" height="7" rx="1"/><rect x="3" y="14" width="7" height="7" rx="1"/><path d="M14 14h3v3h-3zm4 4h3v3h-3zm-4 3h2m2-7h3v2"/>';
    paths.sync = '<path d="M21 12a9 9 0 0 1-15.4 6.4M3 12a9 9 0 0 1 15.4-6.4M21 5v6h-6M3 19v-6h6"/>';
    const hasCustomHandle = s => Boolean(s?.account?.username && s.account.username !== 'id' + s.account.uid);
    const reservedSubdomains = new Set([
        'www', 'app', 'api', 'mail', 'smtp', 'imap', 'pop', 'ftp', 'ns1', 'ns2', 'dns',
        'cdn', 'static', 'assets', 'media', 'files', 'auth', 'login', 'signup', 'register',
        'admin', 'root', 'support', 'help', 'status', 'blog', 'docs', 'dev', 'stage', 'staging',
        'prod', 'notchat', 'notchatx', 'privacy', 'terms', 'consent', 'abuse', 'download',
        'about', 'security', 'well-known', 'acme', 'localhost', 'web', 'ws', 'wss',
        'push', 'sms', 'call', 'calls', 'rtc', 'turn', 'stun'
    ]);
    function profilePublicLink(personOrHandle) {
        let u = '';
        if (typeof personOrHandle === 'string') u = personOrHandle.trim().replace(/^@+/, '').toLowerCase();
        else if (personOrHandle?.username && personOrHandle.username !== 'id' + personOrHandle.uid) u = personOrHandle.username.toLowerCase();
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
    function updateProfileLinkPreview() {
        const preview = $('profile-link-preview'), input = $('settings-form')?.elements?.username;
        if (!preview || !input) return;
        const link = online() ? profilePublicLink(input.value) : null;
        preview.hidden = !link;
        if (link) preview.textContent = 'Ссылка: ' + link.label;
    }
    const icon = name => `<svg class="icon" viewBox="0 0 24 24" aria-hidden="true">${paths[name] || paths.chat}</svg>`;
    document.querySelectorAll('[data-icon]').forEach(node => { node.innerHTML = icon(node.dataset.icon); });
    const mobileQuery = window.matchMedia('(max-width: 720px), (max-height: 560px) and (pointer: coarse), (max-height: 540px) and (max-width: 1024px)');
    const isMobileLayout = () => mobileQuery.matches;
    function syncViewport() {
        const viewport=window.visualViewport;
        if(isMobileLayout()&&viewport&&Math.abs(viewport.scale-1)<0.01)document.documentElement.style.setProperty('--app-height',Math.round(viewport.height)+'px');
        else document.documentElement.style.removeProperty('--app-height');
    }
    syncViewport();
    window.addEventListener('resize',syncViewport);
    window.addEventListener('orientationchange',()=>{syncViewport();requestAnimationFrame(syncViewport);setTimeout(syncViewport,120);});
    window.visualViewport?.addEventListener('resize',syncViewport);
    mobileQuery.addEventListener?.('change',syncViewport);
    const ui = { room: null, lastChat: null, filter: 'all', query: '', messageQuery: '', reply: null, edit: null, beforeEdit: '', inputRoom: null, messageSignature: '', sending: false, knownMessages: null };
    let store, features, draftTimer, toastTimer, pendingBackup, backupBusy = false, photoToken = 0, toastKind='info';
    let draftKey = '';
    const photos = { items: [], index: 0 };
    let menuTrigger = null;
    let quickDrafts = {};
    window.addEventListener('resize', () => {
        if (!ui.room) return;
        store.setVisibleRoom(isMobileChatList() ? null : ui.room);
        renderNavigation();
    });
    const typing = new Map(), urls = new Map(), urlLoads = new Map();
    let checkedManualAttachments = new WeakSet();
    let urlGeneration=0;
    const timeline = new NotChatLocal.MessageTimeline($('messages'));
    timeline.onPosition=position=>{$('latest-button').hidden=position.atBottom||!position.total;};
    const composerResize = new ResizeObserver(() => {
        document.querySelector('.conversation').style.setProperty('--composer-height', ($('composer-wrap').offsetHeight + $('readonly-notice').offsetHeight) + 'px');
    });
    composerResize.observe($('composer-wrap')); composerResize.observe($('readonly-notice'));
    const online = () => store.mode === 'network';
    const authorName = id => id === store.state.account.id ? store.state.account.name : (store.state.authors?.[id] || { alice: 'Алиса', max: 'Макс', system: 'NotChat' }[id] || 'Собеседник');
    const firstCharacter=NotChatLocal.firstCharacter;
    const toneAttribute = tone => NotChatLocal.AVATAR_TONES.includes(tone) ? `data-avatar-tone="${tone}"` : '';
    function applyAvatarTone(element, tone) {
        if (NotChatLocal.AVATAR_TONES.includes(tone)) element.dataset.avatarTone = tone;
        else delete element.dataset.avatarTone;
    }
    const safeAvatar = value => NotChatLocal.safeImageDataUrl ? NotChatLocal.safeImageDataUrl(value) : value;
    const roomAvatar = room => { const src = safeAvatar(room.avatar); return src ? `<img src="${escape(src)}" alt="">` : room.id === 'updates' ? '<img class="avatar-logo" src="4.7.1/assets/logo.png" alt="" width="32" height="24">' : room.kind === 'saved' ? icon('bookmark') : ['group','channel'].includes(room.kind) ? icon('users') : escape(room.initials || firstCharacter(room.title)); };
    const currentLocale = () => globalThis.NotChatI18n?.lang?.() === 'en' ? 'en-US' : 'ru-RU';
    const time = timestamp => new Intl.DateTimeFormat(currentLocale(), { hour: '2-digit', minute: '2-digit' }).format(timestamp);
    const dayFormat = { format: timestamp => new Intl.DateTimeFormat(currentLocale(), { day: 'numeric', month: 'long' }).format(timestamp) };
    const size = bytes => {
        const en = globalThis.NotChatI18n?.lang?.() === 'en';
        if (bytes < 1024) return bytes + (en ? ' B' : ' Б');
        if (bytes < 1024 * 1024) return Math.round(bytes / 1024) + (en ? ' KB' : ' КБ');
        return (bytes / 1024 / 1024).toFixed(1) + (en ? ' MB' : ' МБ');
    };
    const countLabel=(count,forms)=>count+' '+forms[count%100>=11&&count%100<=14?2:count%10===1?0:count%10>=2&&count%10<=4?1:2];
    const VOICE_BARS = 28;
    const voiceWaveCache = new Map();
    const voiceWaveLoads = new Map();
    let voiceDecodeCtx = null;
    function formatVoiceTime(sec) {
        if (!Number.isFinite(sec) || sec < 0) return '0:00';
        const total = Math.round(sec);
        return Math.floor(total / 60) + ':' + String(total % 60).padStart(2, '0');
    }
    function seedVoiceBars(seedText) {
        let h = 2166136261;
        const text = String(seedText || 'voice');
        for (let i = 0; i < text.length; i++) h = Math.imul(h ^ text.charCodeAt(i), 16777619);
        const bars = [];
        for (let i = 0; i < VOICE_BARS; i++) {
            h = Math.imul(h ^ (i + 17), 16777619);
            const env = Math.sin(((i + 1) / (VOICE_BARS + 1)) * Math.PI);
            const rand = ((h >>> 0) % 100) / 100;
            bars.push(Math.round(22 + (0.28 + env * 0.72) * (24 + rand * 54)));
        }
        return bars;
    }
    function voicePlayerMarkup(m) {
        const isVoice = /^Голосовое\b|^voice\b/i.test(m.file.name || '');
        const cached = voiceWaveCache.get(m.file.id);
        const bars = cached ? cached.peaks : seedVoiceBars(m.file.id);
        const dur = cached ? formatVoiceTime(cached.duration) : '0:00';
        const barHtml = bars.map(h => `<span class="voice-bar" style="height:${h}%"></span>`).join('');
        const title = isVoice ? '' : `<div class="voice-title">${escape(m.file.name)}</div>`;
        const dl = isVoice ? '' : `<button type="button" class="voice-dl" data-message-action="file" data-mid="${escape(m.id)}" title="Скачать файл" aria-label="Скачать файл">${icon('download')}</button>`;
        return `<div class="voice-player" data-voice-player data-fid="${escape(m.file.id)}"${cached ? ` data-duration="${cached.duration}"` : ''}><audio preload="metadata" data-media-file="${escape(m.file.id)}"></audio><button type="button" class="voice-play" data-voice-toggle aria-label="Воспроизвести голосовое"><svg class="icon voice-icon-play" viewBox="0 0 24 24" aria-hidden="true"><path d="M8 5.2v13.6L19.2 12 8 5.2Z" fill="currentColor" stroke="none"/></svg><svg class="icon voice-icon-pause" viewBox="0 0 24 24" aria-hidden="true"><rect x="6.5" y="5" width="3.8" height="14" rx="1.6" fill="currentColor" stroke="none"/><rect x="13.7" y="5" width="3.8" height="14" rx="1.6" fill="currentColor" stroke="none"/></svg></button><div class="voice-track">${title}<div class="voice-wave" data-voice-seek role="slider" tabindex="0" aria-label="Позиция воспроизведения" aria-valuemin="0" aria-valuemax="100" aria-valuenow="0">${barHtml}</div><div class="voice-foot"><span class="voice-time" data-voice-time>${dur}</span><span class="voice-meta-dot">·</span><span class="voice-size">${size(m.file.size)}</span>${dl}<button type="button" class="voice-speed" data-voice-speed aria-label="Скорость воспроизведения">1×</button></div></div></div>`;
    }
    function voiceDuration(player, audio) {
        if (Number.isFinite(audio.duration) && audio.duration > 0) return audio.duration;
        const saved = Number(player.dataset.duration);
        return Number.isFinite(saved) && saved > 0 ? saved : 0;
    }
    function paintVoice(player, ratioOverride) {
        const audio = player.querySelector('audio');
        if (!audio) return;
        const dur = voiceDuration(player, audio);
        const playing = !audio.paused && !audio.ended;
        player.classList.toggle('is-playing', playing);
        const btn = player.querySelector('[data-voice-toggle]');
        if (btn) btn.setAttribute('aria-label', playing ? 'Пауза' : 'Воспроизвести голосовое');
        const ratio = ratioOverride !== undefined ? ratioOverride : dur > 0 ? Math.max(0, Math.min(1, audio.currentTime / dur)) : 0;
        const bars = player.querySelectorAll('.voice-bar');
        const activeCount = Math.round(ratio * bars.length);
        for (let i = 0; i < bars.length; i++) bars[i].classList.toggle('played', i < activeCount);
        const wave = player.querySelector('[data-voice-seek]');
        if (wave) wave.setAttribute('aria-valuenow', String(Math.round(ratio * 100)));
        const label = player.querySelector('[data-voice-time]');
        if (label) label.textContent = (playing || audio.currentTime > 0.05) ? formatVoiceTime(ratioOverride !== undefined ? ratioOverride * dur : audio.currentTime) : formatVoiceTime(dur);
    }
    function applyVoicePeaks(player, info) {
        if (!info || !player?.isConnected) return;
        player.dataset.duration = String(info.duration);
        const bars = player.querySelectorAll('.voice-bar');
        for (let i = 0; i < bars.length && i < info.peaks.length; i++) bars[i].style.height = info.peaks[i] + '%';
        paintVoice(player);
    }
    async function decodeVoiceWaveform(fileId, url) {
        if (voiceWaveCache.has(fileId)) return voiceWaveCache.get(fileId);
        if (voiceWaveLoads.has(fileId)) return voiceWaveLoads.get(fileId);
        const task = (async () => {
            const Ctx = window.AudioContext || window.webkitAudioContext;
            if (!Ctx) return null;
            const res = await fetch(url);
            const buf = await res.arrayBuffer();
            if (!voiceDecodeCtx) voiceDecodeCtx = new Ctx();
            const decoded = await voiceDecodeCtx.decodeAudioData(buf.slice(0));
            const channel = decoded.getChannelData(0);
            const step = Math.max(1, Math.floor(channel.length / VOICE_BARS));
            const raw = [];
            let maxPeak = 0.01;
            for (let i = 0; i < VOICE_BARS; i++) {
                let peak = 0;
                const start = i * step, end = Math.min(channel.length, start + step);
                for (let j = start; j < end; j += Math.max(1, Math.floor((end - start) / 48))) {
                    const v = Math.abs(channel[j]);
                    if (v > peak) peak = v;
                }
                raw.push(peak);
                if (peak > maxPeak) maxPeak = peak;
            }
            const peaks = raw.map(v => Math.round(18 + Math.pow(v / maxPeak, 0.7) * 82));
            const info = { peaks, duration: decoded.duration };
            voiceWaveCache.set(fileId, info);
            return info;
        })().catch(() => null).finally(() => voiceWaveLoads.delete(fileId));
        voiceWaveLoads.set(fileId, task);
        return task;
    }
    const videoHideTimers = new WeakMap();
    function pauseOtherMedia(except) {
        for (const el of document.querySelectorAll('#messages audio, #messages video, #photo-video')) {
            if (el !== except && !el.paused) el.pause();
        }
    }
    function videoPlayerMarkup(m) {
        const fileSize = size(m.file.size);
        return `<div class="video-player" data-video-player data-fid="${escape(m.file.id)}" data-size="${escape(fileSize)}"><video playsinline preload="metadata" data-media-file="${escape(m.file.id)}"></video><div class="video-surface" data-video-surface></div><div class="video-top"><span class="video-pill" data-video-badge>${escape(fileSize)}</span><button type="button" class="video-btn video-dl" data-message-action="file" data-mid="${escape(m.id)}" title="Скачать видео" aria-label="Скачать видео">${icon('download')}</button></div><button type="button" class="video-center-play" data-video-toggle aria-label="Воспроизвести видео"><svg class="icon video-icon-play" viewBox="0 0 24 24" aria-hidden="true"><path d="M8 5.2v13.6L19.2 12 8 5.2Z" fill="currentColor" stroke="none"/></svg><svg class="icon video-icon-pause" viewBox="0 0 24 24" aria-hidden="true"><rect x="6.5" y="5" width="3.8" height="14" rx="1.6" fill="currentColor" stroke="none"/><rect x="13.7" y="5" width="3.8" height="14" rx="1.6" fill="currentColor" stroke="none"/></svg></button><div class="video-controls"><div class="video-seek" data-video-seek role="slider" tabindex="0" aria-label="Позиция видео" aria-valuemin="0" aria-valuemax="100" aria-valuenow="0"><div class="video-track"><div class="video-buf" data-video-buf></div><div class="video-fill" data-video-fill></div><div class="video-thumb" data-video-thumb></div></div></div><div class="video-row"><button type="button" class="video-ctl" data-video-toggle aria-label="Воспроизвести видео"><svg class="icon video-icon-play" viewBox="0 0 24 24" aria-hidden="true"><path d="M8 5.2v13.6L19.2 12 8 5.2Z" fill="currentColor" stroke="none"/></svg><svg class="icon video-icon-pause" viewBox="0 0 24 24" aria-hidden="true"><rect x="6.5" y="5" width="3.8" height="14" rx="1.6" fill="currentColor" stroke="none"/><rect x="13.7" y="5" width="3.8" height="14" rx="1.6" fill="currentColor" stroke="none"/></svg></button><span class="video-time" data-video-time>0:00</span><div class="video-right"><button type="button" class="video-ctl" data-video-mute aria-label="Выключить звук"><svg class="icon video-icon-vol" viewBox="0 0 24 24" aria-hidden="true"><path d="M11 5 6 9H3v6h3l5 4V5Z"/><path d="M15.5 8.5a5 5 0 0 1 0 7M18.5 5.5a9 9 0 0 1 0 13"/></svg><svg class="icon video-icon-muted" viewBox="0 0 24 24" aria-hidden="true"><path d="M11 5 6 9H3v6h3l5 4V5Z"/><path d="m22 9-6 6m0-6 6 6"/></svg></button><button type="button" class="video-speed" data-video-speed aria-label="Скорость воспроизведения">1×</button><button type="button" class="video-ctl" data-message-action="video" data-mid="${escape(m.id)}" title="Открыть крупнее" aria-label="Открыть крупнее"><svg class="icon" viewBox="0 0 24 24" aria-hidden="true"><path d="M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5"/></svg></button></div></div></div></div>`;
    }
    function videoDuration(video) {
        return Number.isFinite(video?.duration) && video.duration > 0 ? video.duration : 0;
    }
    function paintVideo(player, ratioOverride) {
        const video = player?.querySelector('video');
        if (!video) return;
        const dur = videoDuration(video);
        const playing = !video.paused && !video.ended;
        player.classList.toggle('is-playing', playing);
        player.classList.toggle('is-muted', Boolean(video.muted || video.volume === 0));
        for (const btn of player.querySelectorAll('[data-video-toggle]')) {
            btn.setAttribute('aria-label', playing ? 'Пауза' : 'Воспроизвести видео');
        }
        const muteBtn = player.querySelector('[data-video-mute]');
        if (muteBtn) muteBtn.setAttribute('aria-label', (video.muted || video.volume === 0) ? 'Включить звук' : 'Выключить звук');
        const ratio = ratioOverride !== undefined ? ratioOverride : dur > 0 ? Math.max(0, Math.min(1, video.currentTime / dur)) : 0;
        const pct = (ratio * 100).toFixed(2) + '%';
        const fill = player.querySelector('[data-video-fill]');
        if (fill) fill.style.width = pct;
        const thumb = player.querySelector('[data-video-thumb]');
        if (thumb) thumb.style.left = pct;
        const buf = player.querySelector('[data-video-buf]');
        if (buf && dur > 0 && video.buffered?.length) {
            const end = video.buffered.end(video.buffered.length - 1);
            buf.style.width = Math.max(0, Math.min(100, (end / dur) * 100)).toFixed(2) + '%';
        } else if (buf && ratioOverride === undefined && !dur) {
            buf.style.width = '0%';
        }
        const seek = player.querySelector('[data-video-seek]');
        if (seek) seek.setAttribute('aria-valuenow', String(Math.round(ratio * 100)));
        const curSec = ratioOverride !== undefined ? ratioOverride * dur : video.currentTime;
        const timeEl = player.querySelector('[data-video-time]');
        if (timeEl) timeEl.textContent = dur > 0 ? ((playing || curSec > 0.05) ? formatVoiceTime(curSec) + ' / ' + formatVoiceTime(dur) : formatVoiceTime(dur)) : '0:00';
        const badge = player.querySelector('[data-video-badge]');
        if (badge) {
            const sz = player.dataset.size || '';
            badge.textContent = dur > 0 ? (sz ? formatVoiceTime(dur) + ' · ' + sz : formatVoiceTime(dur)) : (sz || '0:00');
        }
    }
    function showVideoControls(player, autoHide = true) {
        if (!player) return;
        player.classList.remove('controls-hidden');
        clearTimeout(videoHideTimers.get(player));
        const video = player.querySelector('video');
        if (autoHide && video && !video.paused && !video.ended) {
            videoHideTimers.set(player, setTimeout(() => {
                if (player.isConnected && !video.paused && !video.ended && !player.classList.contains('is-seeking')) {
                    player.classList.add('controls-hidden');
                }
            }, 2600));
        }
    }
    function bindVideoPlayer(video) {
        const player = video?.closest('[data-video-player]');
        if (!player) return;
        if (!video.dataset.videoBound) {
            video.dataset.videoBound = '1';
            const sync = () => paintVideo(player);
            video.addEventListener('loadedmetadata', sync);
            video.addEventListener('durationchange', sync);
            video.addEventListener('timeupdate', sync);
            video.addEventListener('progress', sync);
            video.addEventListener('volumechange', sync);
            video.addEventListener('ratechange', sync);
            video.addEventListener('play', () => {
                pauseOtherMedia(video);
                showVideoControls(player, true);
                const step = () => {
                    if (!video.isConnected || video.paused || video.ended) return;
                    paintVideo(player);
                    requestAnimationFrame(step);
                };
                sync();
                requestAnimationFrame(step);
            });
            video.addEventListener('pause', () => {
                clearTimeout(videoHideTimers.get(player));
                player.classList.remove('controls-hidden');
                sync();
            });
            video.addEventListener('ended', () => {
                clearTimeout(videoHideTimers.get(player));
                player.classList.remove('controls-hidden');
                sync();
            });
        }
        paintVideo(player);
    }
    function bindVoiceAudio(audio, url) {
        const player = audio.closest('[data-voice-player]');
        if (!player) return;
        if (!audio.dataset.voiceBound) {
            audio.dataset.voiceBound = '1';
            const sync = () => paintVoice(player);
            audio.addEventListener('loadedmetadata', sync);
            audio.addEventListener('durationchange', sync);
            audio.addEventListener('timeupdate', sync);
            audio.addEventListener('play', () => {
                pauseOtherMedia(audio);
                const step = () => {
                    if (!audio.isConnected || audio.paused || audio.ended) return;
                    paintVoice(player);
                    requestAnimationFrame(step);
                };
                sync();
                requestAnimationFrame(step);
            });
            audio.addEventListener('pause', sync);
            audio.addEventListener('ended', () => { audio.currentTime = 0; sync(); });
        }
        const fid = player.dataset.fid;
        if (fid && url) decodeVoiceWaveform(fid, url).then(info => applyVoicePeaks(player, info));
    }
    function toast(text, action, label = 'Отменить', kind='info') {
        toastKind=kind;
        clearTimeout(toastTimer); $('toast-text').textContent = text; $('toast').hidden = false;
        $('toast-action').hidden = !action; $('toast-action').textContent = label;
        $('toast-action').onclick = action ? () => { $('toast').hidden = true; run(action); } : null;
        toastTimer = setTimeout(() => { $('toast').hidden = true; }, action ? 8000 : 5000);
    }
    function failed(error) {
        if(error.code==='CANCELLED')return;
        if (error.code === 'STORAGE' || error.code === 'STALE') { ui.saveError = error.message; ui.stale = error.code === 'STALE'; saved(); }
        toast(error.message || 'Не удалось выполнить действие',null,'Отменить','error');
    }
    function run(action) { Promise.resolve().then(action).catch(failed); }
    function saved() {
        $('sidebar-error').hidden = !ui.saveError;
        $('save-status').textContent = ui.saveError || '';
        $('sidebar-reload').hidden = !ui.stale;
        $('persistence-banner').hidden = !ui.saveError; $('persistence-text').textContent = ui.saveError || '';
        $('reload-button').hidden = !ui.stale;
    }
    const dialogHistory = [];
    function openDialog(id, pushHistory = true) {
        if ($('pin-dialog')?.open || $('service-status-dialog')?.open || (id !== 'attachment-dialog' && $('attachment-dialog').getAttribute('aria-busy') === 'true')) return;
        hideMenu();
        const openDialogs = Array.from(document.querySelectorAll('dialog[open]'));
        if (pushHistory) {
            const currentOpen = openDialogs.at(-1);
            if (currentOpen && currentOpen.id && currentOpen.id !== id && !['pin-dialog', 'service-status-dialog', 'attachment-dialog'].includes(currentOpen.id)) {
                if (dialogHistory.at(-1) !== currentOpen.id) dialogHistory.push(currentOpen.id);
                if (dialogHistory.length > 16) dialogHistory.shift();
            }
        }
        openDialogs.forEach(dialog => dialog.close());
        const panel = $(id);
        panel.showModal();
        if (panel.classList.contains('settings-dialog') || panel.classList.contains('classic-sheet')) {
            panel.scrollTop = 0;
            panel.querySelector('button:not(:disabled)')?.focus();
        } else {
            (panel.querySelector('input:not([type="checkbox"])') || panel.querySelector('button:not(:disabled)'))?.focus();
        }
    }
    function closeContext(restore = true) {
        if (ui.edit && restore) $('message-input').value = ui.beforeEdit;
        ui.reply = null; ui.edit = null; ui.beforeEdit = ''; renderContext(); resizeInput();
    }
    function renderContext() {
        const room = store.room(ui.room), m = room?.messages.find(m => m.id === (ui.edit || ui.reply));
        $('compose-context').hidden = !m;
        if (m) { $('context-title').textContent = ui.edit ? 'Изменение сообщения' : 'Ответ · ' + authorName(m.author); $('context-text').textContent = m.text || m.file?.name || 'Вложение'; }
    }
    function systemMessageText(message, room) {
        if (!['member_joined','member_added'].includes(message.event?.type) || typeof message.event.name !== 'string') return message.text;
        const mine = message.author === store.state.account.id, added = message.event.type === 'member_added';
        const place = room.kind === 'channel' ? 'канал' : 'группу';
        const name = message.event.name;
        return mine ? (added ? 'Вас добавили в ' : 'Вы вступили в ') + place : name + (added ? ' добавлен(а) в ' : ' вступил(а) в ') + place;
    }
    const globalSearch = { timer: null, seq: 0, loading: false, dirQ: '', users: [], channels: [] };
    function triggerDirectorySearch(q) {
        clearTimeout(globalSearch.timer);
        const trimmed = q.trim();
        if (!trimmed || !online() || !store?.request) {
            globalSearch.loading = false;
            if (!trimmed) { globalSearch.dirQ = ''; globalSearch.users = []; globalSearch.channels = []; }
            return;
        }
        if (globalSearch.dirQ === trimmed && !globalSearch.loading) return;
        globalSearch.loading = true;
        const seq = ++globalSearch.seq;
        globalSearch.timer = setTimeout(async () => {
            try {
                const res = await store.request('directory?q=' + encodeURIComponent(trimmed));
                if (seq !== globalSearch.seq) return;
                globalSearch.dirQ = trimmed;
                globalSearch.users = Array.isArray(res?.users) ? res.users : [];
                globalSearch.channels = Array.isArray(res?.channels) ? res.channels : [];
            } catch {
                if (seq !== globalSearch.seq) return;
                globalSearch.dirQ = trimmed;
                globalSearch.users = [];
                globalSearch.channels = [];
            } finally {
                if (seq === globalSearch.seq) {
                    globalSearch.loading = false;
                    if (ui.query.trim() === trimmed) renderRooms();
                }
            }
        }, 220);
    }
    function roomRowMarkup(room) {
        const last = room.messages.filter(m => !m.deleted).at(-1);
        const draft = store.state.drafts[room.id];
        const preview = draft ? 'Черновик: ' + draft : (last?.pending ? 'Исходящее · ' : '') + (last?.file?.name || (last?.system ? systemMessageText(last, room) : last?.text) || 'Напишите первое сообщение');
        const mutedMark = room.muted ? `<span class="room-muted" aria-label="Уведомления отключены">${icon('bellOff')}</span>` : '';
        return `<button class="room-row ${room.id === ui.room ? 'active' : ''}" data-room="${escape(room.id)}" aria-label="${escape(room.title)}" ${room.id === ui.room ? 'aria-current="true"' : ''}><span class="avatar ${escape(room.id)}" ${toneAttribute(room.avatarTone)}>${roomAvatar(room)}</span><span class="room-copy"><span class="room-top"><span class="room-name">${escape(room.title)}${mutedMark}</span><span class="room-time">${last ? time(last.timestamp) : ''}</span></span><span class="room-preview"><span class="preview-text">${escape(preview)}</span>${room.unread ? `<span class="unread-count">${room.unread}</span>` : room.favorite ? `<span class="room-favorite">${icon('pin')}</span>` : ''}</span></span></button>`;
    }
    function renderRooms() {
        const folders = Array.isArray(store.state.settings?.folders) ? store.state.settings.folders : [];
        const folderHost = $('folder-filters');
        if (folderHost) {
            folderHost.innerHTML = folders.map(f => `<button data-filter="folder:${escape(f.id)}">${escape(f.name || f.title || '')}</button>`).join('');
        }
        const rawQuery = ui.query.trim();
        if (rawQuery) {
            const qLower = rawQuery.toLowerCase();
            const qRawHandle = qLower.startsWith('@') ? qLower.slice(1) : qLower;
            const localRooms = store.list(ui.query, 'all');
            const users = globalSearch.dirQ === rawQuery ? globalSearch.users : [];
            const channels = globalSearch.dirQ === rawQuery ? globalSearch.channels : [];
            const msgHits = [];
            for (const r of store.state.rooms) {
                if (r.archiveLocked || r.restored) continue;
                for (let i = r.messages.length - 1; i >= 0; i--) {
                    const m = r.messages[i];
                    if (m.deleted || m.system) continue;
                    const body = m.text || m.file?.name || '';
                    if (body && body.toLowerCase().includes(qLower)) {
                        msgHits.push({ room: r, msg: m, body });
                        if (msgHits.length >= 40) break;
                    }
                }
            }
            msgHits.sort((a, b) => (b.msg.timestamp || 0) - (a.msg.timestamp || 0));
            const topMsgs = msgHits.slice(0, 20);
            const parts = [];
            if (localRooms.length) {
                parts.push(`<div class="search-section-head"><span>Чаты</span><span>${localRooms.length}</span></div><div class="search-group">${localRooms.map(roomRowMarkup).join('')}</div>`);
            }
            if (users.length || (globalSearch.loading && qRawHandle.length >= 1)) {
                parts.push(`<div class="search-section-head"><span>Люди</span>${users.length ? `<span>${users.length}</span>` : ''}</div><div class="search-group">` +
                    (users.length ? users.map((u, idx) => {
                        const sub = [u.username ? '@' + u.username : '', u.uid ? 'ID ' + u.uid : ''].filter(Boolean).join(' · ') || 'Пользователь';
                        const av = safeAvatar(u.avatar) ? `<img src="${escape(safeAvatar(u.avatar))}" alt="">` : escape(firstCharacter(u.name || u.username || '?'));
                        return `<button class="room-row" data-search-person="${idx}" aria-label="${escape(u.name || u.username)}"><span class="avatar" ${toneAttribute(u.avatarTone || u.id)}>${av}</span><span class="room-copy"><span class="room-top"><span class="room-name">${escape(u.name || u.username)}</span></span><span class="room-preview"><span class="preview-text">${escape(sub)}</span></span></span></button>`;
                    }).join('') : '<div class="search-loading-note">Поиск людей…</div>') +
                    '</div>');
            }
            if (channels.length || (globalSearch.loading && qRawHandle.length >= 1)) {
                parts.push(`<div class="search-section-head"><span>Каналы и группы</span>${channels.length ? `<span>${channels.length}</span>` : ''}</div><div class="search-group">` +
                    (channels.length ? channels.map(c => {
                        const sub = [c.kind === 'group' ? 'Группа' : 'Канал', c.handle ? '@' + c.handle : '', c.memberCount ? c.memberCount + ' участн.' : ''].filter(Boolean).join(' · ');
                        const av = safeAvatar(c.avatar) ? `<img src="${escape(safeAvatar(c.avatar))}" alt="">` : icon('users');
                        return `<button class="room-row" data-search-room="${escape(c.id)}" aria-label="${escape(c.title)}"><span class="avatar" ${toneAttribute(c.avatarTone || c.id)}>${av}</span><span class="room-copy"><span class="room-top"><span class="room-name">${escape(c.title)}</span></span><span class="room-preview"><span class="preview-text">${escape(sub)}</span></span></span></button>`;
                    }).join('') : '<div class="search-loading-note">Поиск каналов…</div>') +
                    '</div>');
            }
            if (topMsgs.length) {
                parts.push(`<div class="search-section-head"><span>Сообщения</span><span>${topMsgs.length}</span></div><div class="search-group">` +
                    topMsgs.map(hit => {
                        const snippet = hit.body.length > 90 ? hit.body.slice(0, 90) + '…' : hit.body;
                        return `<button class="room-row" data-search-msg-room="${escape(hit.room.id)}" data-search-msg-id="${escape(hit.msg.id)}" aria-label="${escape(hit.room.title)}"><span class="avatar ${escape(hit.room.id)}" ${toneAttribute(hit.room.avatarTone)}>${roomAvatar(hit.room)}</span><span class="room-copy"><span class="room-top"><span class="room-name">${escape(hit.room.title)}</span><span class="room-time">${time(hit.msg.timestamp)}</span></span><span class="room-preview"><span class="preview-text">${escape(snippet)}</span></span></span></button>`;
                    }).join('') +
                    '</div>');
            }
            $('room-list').innerHTML = parts.join('') || '<div class="empty-state"><strong>Ничего не найдено</strong>Попробуйте изменить запрос</div>';
        } else {
            let rooms;
            if (ui.filter.startsWith('folder:')) {
                const folder = folders.find(f => 'folder:' + f.id === ui.filter);
                if (!folder) { ui.filter = 'all'; rooms = store.list('', 'all'); }
                else {
                    const allow = new Set(folder.rooms || []);
                    rooms = store.list('', 'all').filter(r => allow.has(r.id));
                }
            } else {
                rooms = store.list('', ui.filter);
            }
            $('room-list').innerHTML = rooms.map(roomRowMarkup).join('') || '<div class="empty-state"><strong>Чаты не найдены</strong>Попробуйте другой запрос или фильтр</div>';
        }
        document.querySelectorAll('[data-filter]').forEach(button => {button.classList.toggle('selected', button.dataset.filter === ui.filter);button.setAttribute('aria-pressed',String(button.dataset.filter===ui.filter));});
    }
    function highlighted(text) {
        if (!ui.messageQuery) return escape(text);
        const query = ui.messageQuery.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
        return String(text).split(new RegExp('(' + query + ')', 'gi')).map((part, i) => i % 2 ? '<mark>' + escape(part) + '</mark>' : escape(part)).join('');
    }
    function messageText(value) {
        if (!features) return highlighted(value);
        let offset = 0, result = '';
        for (const match of value.matchAll(/(^|[^\p{L}\p{N}_@])(@[a-z0-9_]{3,32})(?![a-z0-9_])/giu)) {
            const start = match.index + match[1].length;
            result += highlighted(value.slice(offset,start));
            result += `<button type="button" class="mention" data-feature="mention" data-value="${escape(match[2])}">${highlighted(match[2])}</button>`;
            offset = start + match[2].length;
        }
        return result + highlighted(value.slice(offset));
    }
    const reactionLabels = ['Нравится', 'Не нравится', 'Сердце', 'Огонь', 'Смешно', 'Аплодисменты', 'Грустно', 'Плохо'];
    function reactionButtons(message, picker = false) {
        const selected = NotChatLocal.reactionsOf(message), own = selected[store.state.account.id];
        return NotChatLocal.REACTIONS.map((reaction, index) => {
            const count = Object.values(selected).filter(value => value === reaction).length;
            if (!picker && !count) return '';
            const active = own === reaction, label = reactionLabels[index] + (picker ? '' : ': ' + count);
            return `<button type="button" class="${picker ? 'reaction-option' : 'reaction'}${active ? ' own' : ''}" data-message-action="react" data-mid="${escape(message.id)}" data-reaction="${reaction}" ${picker ? `role="menuitemradio" aria-checked="${active}"` : `aria-pressed="${active}"`} aria-label="${label}. ${active ? 'Убрать реакцию' : 'Поставить реакцию'}" title="${label}"><span aria-hidden="true">${reaction}</span>${picker ? '' : `<span>${count}</span>`}</button>`;
        }).join('');
    }
    function tool(action, name, label, id) { return `<button type="button" role="menuitem" data-message-action="${action}" data-mid="${escape(id)}">${icon(name)}<span>${label}</span></button>`; }
    const deliveryLabel = read => read ? 'Прочитано' : 'Принято сервером';
    const photoDate = { format: ts => new Intl.DateTimeFormat(currentLocale(), { day:'numeric', month:'short', year:'numeric', hour:'2-digit', minute:'2-digit' }).format(ts) };
    function renderMessages(force = false) {
        const room = store.room(ui.room);
        const manual = Boolean(features?.manualMedia());
        const mediaStamp = manual ? 'manual:' + urlGeneration : 'automatic';
        const authors = JSON.stringify([store.state.authors || {}, store.state.authorTones || {}]);
        const signature = ui.room + ui.messageQuery + JSON.stringify(room.messages) + store.state.account.name + store.state.settings.textSize + authors + mediaStamp;
        if (!force && signature === ui.messageSignature) return;
        const switched = ui.lastRenderedRoom !== ui.room; ui.lastRenderedRoom = ui.room;
        const focusedMessage = document.activeElement?.closest('[data-message-id]')?.dataset.messageId;
        ui.messageSignature = signature;
        const query = ui.messageQuery.toLocaleLowerCase('ru');
        const messages = room.messages.filter(m => !m.deleted && (!query || ((m.system ? systemMessageText(m, room) : m.text) + ' ' + (m.file?.name || '')).toLocaleLowerCase('ru').includes(query)));
        $('search-count').textContent = query ? messages.length + ' найдено' : '';
        let day = '';
        const entries = messages.map(m => {
            const date = dayFormat.format(m.timestamp);
            const heading = date !== day ? date : ''; day=date;
            return {id:m.id,message:m,day:heading};
        });
        const freshIds = new Set();
        if (switched || !ui.knownMessages) {
            ui.knownMessages = new Set(entries.map(e => e.id));
        } else {
            for (const e of entries) {
                if (!ui.knownMessages.has(e.id)) { freshIds.add(e.id); ui.knownMessages.add(e.id); }
            }
        }
        if (switched && !isMobileLayout()) {
            const box = $('messages');
            box.classList.remove('room-fade');
            void box.offsetWidth;
            box.classList.add('room-fade');
        }
        if(!entries.length){timeline.empty(`<div class="empty-state"><span class="empty-mark"><img src="4.7.1/assets/logo.png" alt="" width="48" height="36"></span><strong>${query ? 'Сообщения не найдены' : 'Здесь начинается переписка'}</strong>${query ? 'Попробуйте другой запрос' : 'Напишите сообщение или прикрепите файл'}</div>`);return;}
        timeline.set(entries, (entry,index,stampOnly) => {
            const m=entry.message;
            if (stampOnly) {
                const { read, ...content } = m;
                return JSON.stringify(content)+entry.day+ui.messageQuery+authorName(m.author)+(m.replyTo ? authorName(m.replyTo.author) : '')+room.kind+(store.state.authorTones?.[m.author] || '')+mediaStamp;
            }
            const heading=entry.day?`<div class="day-label">${escape(entry.day)}</div>`:'';
            if (m.system) return heading + `<div class="system-message" role="note" tabindex="-1" id="message-${escape(m.id)}" data-message-id="${escape(m.id)}">${escape(systemMessageText(m, room))}</div>`;
            const mine = m.author === store.state.account.id;
            const delivery = m.importedPending ? '<span>из исходящих</span>' : !mine ? '' : m.pending ? (m.pending === 'failed' ?
                `<button type="button" class="message-retry" title="${escape(m.deliveryError)}" data-message-action="retry" data-mid="${escape(m.id)}">Повторить</button>` :
                `<span>${m.pending === 'sending' ? 'Отправляется' : 'В очереди'}</span>`) :
                online() ? `<span data-receipt role="img" aria-label="${deliveryLabel(m.read)}" title="${deliveryLabel(m.read)}">${icon(m.read ? 'read' : 'check')}</span>` :
                    `<span title="Сохранено на этом устройстве">${icon('check')}</span>`;
            const toolbar = `<button class="message-menu-button" data-message-action="menu" data-mid="${escape(m.id)}" aria-label="Действия с сообщением" aria-haspopup="menu">${icon('more')}</button>`;
            const reply = m.replyTo ? `<button class="reply-snippet" data-jump="${escape(m.replyTo.id)}"><strong>${m.replyTo.unavailable?'Исходное сообщение недоступно':escape(authorName(m.replyTo.author))}</strong><span>${m.replyTo.unavailable?'Ответ из исходящих':escape(m.replyTo.text)}</span></button>` : '';
            const preview = m.file && isPhoto(m.file);
            const isAudio = Boolean(m.file?.type?.startsWith('audio/'));
            const isVid = Boolean(m.file && isVideo(m.file));
            const file = m.file && !isAudio && !isVid ? `${preview ? `<button class="image-button" data-message-action="photo" data-mid="${escape(m.id)}" aria-label="Открыть фотографию ${escape(m.file.name)}"><img class="image-attachment" data-local-image="${escape(m.file.id)}" alt="${escape(m.file.name)}" loading="lazy"></button>` : ''}<button class="file-card" data-message-action="file" data-mid="${escape(m.id)}" title="Скачать файл"><span class="file-icon">${icon('file')}</span><span><strong>${escape(m.file.name)}</strong><small>${size(m.file.size)}${online() ? '' : ' · на устройстве'}</small></span>${icon('download')}</button>` : '';
            const media = isAudio ? voicePlayerMarkup(m) : isVid ? videoPlayerMarkup(m) : '';
            const attachment = manual && m.file ? `<div data-manual-attachment="${escape(m.file.id)}"><button type="button" class="file-card" data-message-action="load-attachment" data-mid="${escape(m.id)}"><span class="file-icon">${icon('download')}</span><span><strong>${escape(m.file.name)}</strong><small data-load-status>Загрузить · ${size(m.file.size)}</small></span></button><div data-loaded-attachment hidden>${media}${file}</div></div>` : media + file;
            return heading + `<article tabindex="0" aria-label="${escape(authorName(m.author))}: ${escape((m.text || m.file?.name || '').slice(0,100))}" class="message-row ${mine ? 'mine' : ''}${freshIds.has(m.id) ? ' msg-pop' : ''}" id="message-${escape(m.id)}" data-message-id="${escape(m.id)}">${!mine ? `<span class="message-avatar ${m.author==='system'?'message-brand':''}" ${toneAttribute(store.state.authorTones?.[m.author])}>${m.author==='system'?'<img src="4.7.1/assets/logo.png" alt="" width="24" height="18">':escape(firstCharacter(authorName(m.author)))}</span>` : ''}<div class="message-body"><div class="message-bubble">${!mine && room.kind === 'group' ? `<div class="message-author">${escape(authorName(m.author))}</div>` : ''}${m.forwarded ? `<div class="forwarded-label">Переслано от ${escape(m.forwarded)}</div>` : ''}${reply}${attachment}${m.text ? `<div class="message-text ${m.file ? 'message-file-text' : ''}">${messageText(m.text)}</div>` : ''}<div class="message-meta">${m.edited ? '<span>изменено</span>' : ''}${!mine && !online() ? '<span>демо</span>' : ''}<time>${time(m.timestamp)}</time>${delivery}</div></div>${toolbar}${Object.keys(NotChatLocal.reactionsOf(m)).length ? `<div class="message-reactions" role="group" aria-label="Реакции на сообщение">${reactionButtons(m)}</div>` : ''}</div></article>`;
        },{reset:switched||force,geometry:store.state.datasetId+'|'+ui.messageQuery});
        if (online()) {
            // Refresh the receipt without replacing a playing audio or video element.
            const readMessages = new Set(messages.filter(message => message.read).map(message => message.id));
            for (const receipt of $('messages').querySelectorAll('[data-receipt]')) {
                const read = readMessages.has(receipt.closest('[data-message-id]').dataset.messageId);
                const label = deliveryLabel(read);
                if (receipt.title === label) continue;
                receipt.title = label;
                receipt.setAttribute('aria-label', label);
                receipt.innerHTML = icon(read ? 'read' : 'check');
            }
        }
        if (focusedMessage) $('message-'+focusedMessage)?.focus({preventScroll:true});
        hydrateImages();
    }
    function revealAttachment(card, url) {
        const media = card.querySelector('[data-local-image],[data-media-file]');
        if (media && !media.hasAttribute('src')) {
            media.src = url;
            if (media.tagName === 'AUDIO') bindVoiceAudio(media, url);
            else if (media.tagName === 'VIDEO') bindVideoPlayer(media);
        }
        const button = card.querySelector('[data-load-status]').closest('button');
        const focused = document.activeElement === button;
        button.hidden = true;
        const loaded = card.querySelector('[data-loaded-attachment]');
        loaded.hidden = false;
        if (focused) loaded.querySelector('button')?.focus({ preventScroll:true });
    }
    function hydrateImages() {
        if (!store?.state) return;
        $('messages').querySelectorAll('[data-manual-attachment]').forEach(async card => {
            if (checkedManualAttachments.has(card)) return;
            checkedManualAttachments.add(card);
            try {
                const url = await fileURL(card.dataset.manualAttachment, true);
                if (url && card.isConnected) revealAttachment(card, url);
            } catch { /* The load button remains available. */ }
        });
        document.querySelectorAll('[data-local-image]:not([src]),[data-media-file]:not([src])').forEach(async image => {
            if (image.closest('[data-manual-attachment]')) return;
            try {
                const url = await fileURL(image.dataset.localImage || image.dataset.mediaFile);
                if (url && image.isConnected) {
                    image.src = url;
                    if (image.tagName === 'AUDIO') bindVoiceAudio(image, url);
                    else if (image.tagName === 'VIDEO') bindVideoPlayer(image);
                }
            }
            catch(error) { if(error.code!=='CANCELLED'&&image.isConnected)image.alt = 'Не удалось загрузить изображение'; }
        });
    }
    new MutationObserver(hydrateImages).observe($('messages'),{childList:true,subtree:true});
    function isMobileChatList() {
        return isMobileLayout() && !$('app').classList.contains('chat-open');
    }
    function renderNavigation() {
        const active = !isMobileChatList() && store.room(ui.room)?.kind === 'saved' ? 'saved' : 'chats';
        for (const button of document.querySelectorAll('.rail-links .rail-button')) {
            const selected = button.dataset.action === active;
            button.classList.toggle('active', selected);
            if (selected) button.setAttribute('aria-current', 'true');
            else button.removeAttribute('aria-current');
        }
    }
    let nativeTheme = document.documentElement.dataset.theme || 'dark';
    globalThis.NotChatAndroid?.setTheme?.(nativeTheme);
    function render() {
        const state = store.state, room = store.room(ui.room);
        if (!room) return;
        syncConnectionStatus();
        document.documentElement.dataset.theme = state.settings.theme;
        if (nativeTheme !== state.settings.theme) { globalThis.NotChatAndroid?.setTheme?.(state.settings.theme); nativeTheme=state.settings.theme; }
        document.querySelector('meta[name="theme-color"]').content=state.settings.theme==='dark'?'#000000':'#ffffff';
        const themeButton=document.querySelector('[data-action=theme]');themeButton.innerHTML=icon(state.settings.theme==='dark'?'sun':'moon');themeButton.title=state.settings.theme==='dark'?'Включить светлую тему':'Включить тёмную тему';themeButton.setAttribute('aria-label',themeButton.title);
        applyTextSize($('settings-dialog').open ? $('settings-text-size').valueAsNumber : state.settings.textSize);
        $('account-button').innerHTML = safeAvatar(state.account.avatar) ? `<img src="${escape(safeAvatar(state.account.avatar))}" alt="">` : escape(firstCharacter(state.account.name).toUpperCase());
        applyAvatarTone($('account-button'), state.account.avatarTone);
        applyAvatarTone($('profile-avatar'), state.account.avatarTone);
        $('account-button').title = state.account.name + (state.account.uid ? ' · ID ' + state.account.uid : ' · @' + state.account.username);
        $('account-button').setAttribute('aria-label', $('account-button').title);
        $('about-account').textContent = (hasCustomHandle(state) ? '@' + state.account.username : state.account.name) + (state.account.uid ? ' · ID ' + state.account.uid : '');
        if (room.kind !== 'saved') ui.lastChat = room.id;
        renderNavigation();
        $('room-title').textContent = room.title;
        $('room-subtitle').textContent = room.kind === 'saved' ? (online() ? 'Личные заметки' : 'Личные заметки · только на устройстве') : room.subtitle + (room.bot ? ' · отвечает локально' : '');
        $('header-avatar').innerHTML = roomAvatar(room); $('header-avatar').className = 'avatar header-avatar ' + room.id; applyAvatarTone($('header-avatar'), room.avatarTone);
        $('favorite-button').classList.toggle('is-favorite', room.favorite);
        $('favorite-button').title=room.favorite?'Убрать из избранных':'Добавить в избранные';$('favorite-button').setAttribute('aria-label',$('favorite-button').title);
        $('favorite-button').setAttribute('aria-pressed', String(room.favorite)); $('favorite-button').disabled = room.kind === 'saved';
        const pinned = room.messages.find(m => m.id === room.pinnedId && !m.deleted);
        $('pin-banner').hidden = !pinned; $('pin-text').textContent = pinned?.text || pinned?.file?.name || '';
        const readOnly = room.readOnly || room.blocked || room.archiveLocked || (!online() && room.kind === 'channel');
        $('composer-wrap').hidden = readOnly; $('readonly-notice').hidden = !readOnly;
        if (online()) $('readonly-notice').textContent = room.peer?.deleted ? 'Аккаунт собеседника удалён' : room.blocked ? 'Отправка в этот чат ограничена' : 'В канале публикуют администраторы';
        if (room.archiveLocked) $('readonly-notice').innerHTML = `<button class="text-button" data-feature="archive-unlock-open" data-value="${escape(room.id)}">Открыть историю паролем</button>`;
        $('message-input').placeholder = room.restored ? 'Заметка в личной копии' : 'Написать сообщение';
        features?.render(room);
        $('keyboard-hint').textContent = state.settings.enterToSend ? 'Enter — отправить · Shift + Enter — новая строка' : 'Ctrl + Enter — отправить';
        $('draft-conflict').hidden = !store.dirtyArchiveDrafts?.get(ui.room)?.conflict;
        if (ui.inputRoom !== ui.room || (room.restored && !ui.edit && $('message-input').value !== (state.drafts[ui.room] || ''))) { $('message-input').value = state.drafts[ui.room] || ''; ui.inputRoom = ui.room; resizeInput(); }
        $('send-button').disabled = ui.sending || ui.stale || !$('message-input').value.trim();
        document.querySelector('[data-action=attach]').title='Прикрепить файлы · до '+size(store.capabilities.maxFile);
        const liveTypists = Array.isArray(room.typing) ? room.typing.filter(Boolean) : [];
        $('typing-status').textContent = liveTypists.length ? (liveTypists.join(', ') + ' печатает…') : (typing.get(ui.room) ? 'Алиса печатает · демо-ответ' : '');
        renderRooms(); renderMessages(); renderContext(); saved();
    }
    function resizeInput() { const input = $('message-input'); input.style.height = 'auto'; input.style.height = Math.min(152, input.scrollHeight) + 'px'; $('send-button').disabled = ui.sending || ui.stale || !input.value.trim(); }
    function rememberDraft() {
        if (!ui.room || ui.edit) return;
        quickDrafts[ui.room] = $('message-input').value;
        store?.stageArchiveDraft?.(ui.room, $('message-input').value);
        // This small synchronous mirror keeps the last keystroke on immediate reload.
        try { localStorage.setItem(draftKey, JSON.stringify(quickDrafts)); } catch { /* IndexedDB remains the primary store. */ }
    }
    async function flushDraft() {
        clearTimeout(draftTimer);
        rememberDraft();
        if (ui.room && !ui.edit && (store.room(ui.room)?.restored || (store.state.drafts[ui.room] || '') !== $('message-input').value)) await store.draft(ui.room, $('message-input').value);
    }
    async function selectRoom(id) {
        stopLiveTyping();
        await flushDraft(); await store.select(id); hideMenu(); closeContext(); ui.room = id; ui.messageQuery = ''; $('message-search').value = ''; $('message-search-wrap').hidden = true;
        $('app').classList.add('chat-open'); render(); renderMessages(true);
        store.setVisibleRoom(id);
    }
    function showChatList() {
        $('app').classList.remove('chat-open');
        store.setVisibleRoom(isMobileChatList() ? null : ui.room);
        renderNavigation();
        if (isMobileChatList()) {
            const selected = $('room-list').querySelector('[aria-current="true"]');
            if (selected) selected.focus();
            return;
        }
        $('chat-search').focus();
    }
    function scheduleDemo(id, text) {
        if (store.mode!=='local' || !store.room(id)?.bot || !store.state.settings.autoReplies) return;
        const generation = store.generation;
        typing.set(id, (typing.get(id) || 0) + 1); render();
        setTimeout(() => run(async () => {
            try { if (generation === store.generation && !ui.stale) { await store.receiveDemo(id, text); $('live-message').textContent = 'Получен локальный демо-ответ от Алисы'; } }
            finally { typing.set(id, Math.max(0, (typing.get(id) || 1) - 1)); render(); }
        }), 900);
    }
    async function sendMessage(event) {
        event?.preventDefault();
        if (ui.sending) return;
        if (ui.stale) throw new Error('Обновите страницу перед отправкой');
        const roomId = ui.room, text = $('message-input').value, edit = ui.edit, replyTo = ui.reply;
        if (!text.trim()) return;
        clearTimeout(draftTimer); ui.sending = true; resizeInput();
        if (!edit) stopLiveTyping();
        try {
            const sentId = edit ? await store.edit(roomId, edit, text) : await store.send(roomId, text, { replyTo });
            if(!edit&&quickDrafts[roomId]===text){quickDrafts[roomId]='';try{localStorage.setItem(draftKey,JSON.stringify(quickDrafts));}catch{}}
            if (ui.room === roomId) {
                if ($('message-input').value === text) $('message-input').value = edit ? ui.beforeEdit : '';
                closeContext(false); resizeInput(); await flushDraft();
            }
            if (!edit) scheduleDemo(roomId, text);
            $('live-message').textContent = edit ? 'Сообщение изменено' : online() ?
                (store.outbox.some(entry => entry.id === sentId) ? 'Сообщение добавлено в исходящие' : 'Сообщение отправлено') : 'Сообщение сохранено на устройстве';
            if (ui.room === roomId) $('message-input').focus();
        } finally { ui.sending = false; resizeInput(); }
    }
    async function fileURL(id, cachedOnly = false) {
        if (urls.has(id)) return urls.get(id);
        const key = cachedOnly ? 'cached:' + id : id;
        if (urlLoads.has(key)) return urlLoads.get(key);
        const generation=urlGeneration;
        const pending=store.getAttachment(id, { cachedOnly }).then(file=>{
            if(generation!==urlGeneration){const error=new Error('Загрузка вложения отменена');error.code='CANCELLED';throw error;}
            if (urls.has(id)) return urls.get(id);
            if (!file) return null;
            const url=URL.createObjectURL(file);urls.set(id,url);return url;
        }).finally(()=>{if(urlLoads.get(key)===pending)urlLoads.delete(key);});
        urlLoads.set(key,pending);return pending;
    }
    function clearFileURLs() {
        urlGeneration++;
        for(const url of urls.values())URL.revokeObjectURL(url);
        urls.clear();urlLoads.clear();
        checkedManualAttachments = new WeakSet();
    }
    const EXTENSION_MIME = {
        jpg:'image/jpeg', jpeg:'image/jpeg', png:'image/png', webp:'image/webp', gif:'image/gif', bmp:'image/bmp', avif:'image/avif', heic:'image/heic', heif:'image/heif',
        mp4:'video/mp4', m4v:'video/mp4', mov:'video/mp4', webm:'video/webm', mkv:'video/x-matroska',
        mp3:'audio/mpeg', ogg:'audio/ogg', opus:'audio/opus', wav:'audio/wav', m4a:'audio/mp4', flac:'audio/flac',
        pdf:'application/pdf', txt:'text/plain', json:'application/json', zip:'application/zip'
    };
    function inferMimeType(file) {
        const type = String(file?.type || '').trim().toLowerCase();
        if (type && type !== 'application/octet-stream') return type;
        const ext = String(file?.name || '').split('.').pop()?.toLowerCase() || '';
        return EXTENSION_MIME[ext] || type || 'application/octet-stream';
    }
    async function downscaleImageFile(file, maxBytes) {
        const mime = inferMimeType(file);
        if (!mime.startsWith('image/') || mime === 'image/gif' || mime === 'image/svg+xml') {
            return mime !== file.type ? new File([file], file.name || 'file', { type: mime, lastModified: file.lastModified }) : file;
        }
        try {
            const url = URL.createObjectURL(file);
            try {
                const img = await new Promise((resolve, reject) => {
                    const el = new Image();
                    el.onload = () => resolve(el);
                    el.onerror = () => reject(new Error('decode'));
                    el.src = url;
                });
                const canvas = document.createElement('canvas');
                let scale = Math.min(1, 2048 / Math.max(1, img.naturalWidth, img.naturalHeight));
                for (let attempt = 0; attempt < 4; attempt++) {
                    canvas.width = Math.max(1, Math.round(img.naturalWidth * scale));
                    canvas.height = Math.max(1, Math.round(img.naturalHeight * scale));
                    const ctx = canvas.getContext('2d');
                    ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
                    if (attempt === 0 && mime === 'image/png' && file.size <= maxBytes) {
                        const pngBlob = await new Promise(r => canvas.toBlob(r, 'image/png'));
                        if (pngBlob && pngBlob.size <= maxBytes) {
                            const nextName = (file.name || 'photo').replace(/\.[^.]+$/, '') + '.png';
                            return new File([pngBlob], nextName, { type: 'image/png', lastModified: Date.now() });
                        }
                    }
                    const targetMime = (mime === 'image/webp' && file.size <= maxBytes && attempt === 0) ? 'image/webp' : 'image/jpeg';
                    const ext = targetMime === 'image/webp' ? '.webp' : '.jpg';
                    for (const quality of [0.9, 0.8, 0.68, 0.54]) {
                        const blob = await new Promise(r => canvas.toBlob(r, targetMime, quality));
                        if (blob && blob.size <= maxBytes) {
                            const nextName = (file.name || 'photo').replace(/\.[^.]+$/, '') + ext;
                            return new File([blob], nextName, { type: targetMime, lastModified: Date.now() });
                        }
                    }
                    scale *= 0.7;
                }
            } finally { URL.revokeObjectURL(url); }
        } catch {}
        return mime !== file.type ? new File([file], file.name || 'file', { type: mime, lastModified: file.lastModified }) : file;
    }
    async function prepareFiles(files) {
        const maxBytes = store?.capabilities?.maxFile || (8 * 1024 * 1024);
        const out = [];
        for (const file of files) out.push(await downscaleImageFile(file, maxBytes));
        return out;
    }
    const attachmentDialog = $('attachment-dialog');
    let attachmentBatch = null;
    function previewAttachments(files) {
        if (!files.length || attachmentDialog.open) return;
        const room = store.room(ui.room);
        if (!room || room.readOnly || room.blocked || (!online() && room.kind === 'channel')) throw new Error('В этот чат нельзя добавить вложение');
        if (files.length > 16) throw new Error('Можно отправить до 16 файлов за раз');
        if (files.some(file => file.size > store.capabilities.maxFile)) throw new Error('Предел для файла — ' + size(store.capabilities.maxFile));
        const items = files.map(file => {
            const row = document.createElement('section');
            row.className = 'attachment-preview';
            const label = document.createElement('p');
            label.className = 'attachment-name';
            label.textContent = file.name + ' · ' + size(file.size);
            row.append(label);
            let url;
            const type = file.type.toLowerCase();
            if (/^(image\/(png|jpeg|gif|webp|avif|bmp)|video\/(mp4|webm))$/.test(type)) {
                const image = type.startsWith('image/');
                const media = document.createElement(image ? 'img' : 'video');
                if (image) media.alt = 'Предпросмотр ' + file.name;
                else { media.controls = true; media.playsInline = true; media.preload = 'metadata'; }
                url = URL.createObjectURL(file);
                media.src = url;
                row.append(media);
            }
            const field = document.createElement('label');
            field.className = 'field';
            field.textContent = 'Подпись к файлу';
            const caption = document.createElement('input');
            caption.maxLength = 4000;
            field.append(caption);
            row.append(field);
            return { file, row, caption, url };
        });
        attachmentBatch = { roomId: room.id, replyTo: ui.reply, items };
        $('attachment-preview-list').replaceChildren(...items.map(item => item.row));
        $('attachment-status').hidden = true;
        openDialog(attachmentDialog.id);
    }
    attachmentDialog.addEventListener('close', () => {
        if (attachmentDialog.open) return;
        for (const item of attachmentBatch?.items || []) if (item.url) URL.revokeObjectURL(item.url);
        attachmentBatch = null;
        $('attachment-preview-list').replaceChildren();
        if (features) run(features.openNotification);
    });
    attachmentDialog.addEventListener('cancel', event => {
        if (attachmentDialog.getAttribute('aria-busy') === 'true') event.preventDefault();
    });
    $('attachment-form').addEventListener('submit', event => {
        event.preventDefault();
        if (!attachmentBatch || attachmentDialog.getAttribute('aria-busy') === 'true') return;
        const batch = attachmentBatch;
        const status = $('attachment-status');
        const controls = [...attachmentDialog.querySelectorAll('button, input')];
        attachmentDialog.setAttribute('aria-busy', 'true');
        controls.forEach(control => { control.disabled = true; });
        status.hidden = false;
        status.textContent = 'Отправляем вложения…';
        run(async () => {
            try {
                const queued = [];
                while (batch.items.length) {
                    const item = batch.items[0];
                    queued.push(await store.sendAttachment(batch.roomId, item.file, { replyTo:batch.replyTo, caption:item.caption.value }));
                    batch.items.shift();
                    if (item.url) URL.revokeObjectURL(item.url);
                    item.row.remove();
                }
                if (ui.room === batch.roomId && ui.reply === batch.replyTo && ui.reply) closeContext();
                scheduleDemo(batch.roomId, 'файл');
                attachmentDialog.close();
                toast(online() ? (store.outbox.some(entry => queued.includes(entry.id)) ? 'Вложения добавлены в исходящие' : 'Вложения отправлены') : 'Вложения сохранены на устройстве');
            } catch (error) {
                status.textContent = error.message + ' Остальные вложения готовы к повторной отправке.';
            } finally {
                attachmentDialog.removeAttribute('aria-busy');
                controls.forEach(control => { control.disabled = false; });
            }
        });
    });
    async function messageAction(action, id, reaction) {
        const roomId = ui.room, m = store.room(roomId)?.messages.find(m => m.id === id && !m.deleted);
        if (!m) return;
        if (action === 'menu') return showMenu(id,$('message-'+id).querySelector('.message-menu-button'));
        hideMenu(true);
        if (action === 'retry') return store.changePending(id, false);
        if (action === 'cancel-send') return store.changePending(id, true);
        if (action === 'reply') { closeContext(); ui.reply = id; renderContext(); $('message-input').focus(); }
        if (action === 'edit') { await flushDraft(); if(ui.room!==roomId)return;closeContext(); ui.beforeEdit = $('message-input').value; ui.edit = id; $('message-input').value = m.text; renderContext(); resizeInput(); $('message-input').focus(); }
        if (action === 'forward') return features?.forward(roomId, id);
        if (action === 'react') await store.react(roomId, id, reaction);
        if (action === 'pin') { await store.pin(roomId, store.room(roomId).pinnedId === id ? null : id); toast('Закрепление обновлено'); }
        if (action === 'delete') { await store.remove(roomId, id); toast('Сообщение удалено', online() ? null : () => store.restore(roomId, id)); }
        if (action === 'load-attachment') {
            const card = $('message-' + id)?.querySelector('[data-manual-attachment]');
            if (!card) return;
            const status = card.querySelector('[data-load-status]'), button = status.closest('button');
            button.disabled = true;
            button.setAttribute('aria-busy', 'true');
            status.textContent = 'Загружаем…';
            try {
                const url = await fileURL(m.file.id);
                const current = $('message-' + id)?.querySelector('[data-manual-attachment]');
                if (current) revealAttachment(current, url);
            } catch (error) {
                if (error.code === 'CANCELLED') return;
                status.textContent = 'Повторить загрузку';
                throw error;
            } finally {
                button.disabled = false;
                button.removeAttribute('aria-busy');
            }
        }
        if (action === 'file') { const url = await fileURL(m.file.id); if (!url) throw new Error('Файл не найден в этом браузере'); await download(url, m.file.name); }
        if (action === 'photo' || action === 'video') await openPhoto(id);
        if (action === 'copy') { await copyText(m.text || m.file?.name || ''); toast('Скопировано'); }
    }
    async function copyText(text) {
        try { await navigator.clipboard.writeText(text); }
        catch {
            const input=document.createElement('textarea');input.value=text;input.className='clipboard-buffer';document.body.append(input);input.select();
            const copied=document.execCommand('copy');input.remove();menuTrigger?.focus();
            if(!copied)throw new Error('Браузер не разрешил копирование. Выделите текст и нажмите Ctrl+C.');
        }
    }
    function jump(id) {
        if (ui.messageQuery) { ui.messageQuery = ''; $('message-search').value = ''; renderMessages(); }
        const target = timeline.scrollTo(id) || $('message-' + id);
        if (!target) return toast('Исходное сообщение удалено');
        target.focus({preventScroll:true});target.classList.remove('flash'); requestAnimationFrame(() => target.classList.add('flash'));
    }
    function applyTextSize(size) {
        document.documentElement.style.setProperty('--text-size', size + 'px');
    }
    function updateTextSizeOutput() {
        $('settings-text-size-value').value = $('settings-text-size').value + ' px';
    }
    function showSettings() {
        const s = store.state, form = $('settings-form');
        form.elements.name.value = s.account.name;
        form.elements.username.value = hasCustomHandle(s) ? s.account.username : '';
        form.elements.bio.value = s.account.bio || '';
        for (const key of ['theme', 'textSize']) form.elements[key].value = s.settings[key];
        if (form.elements.lang && globalThis.NotChatI18n?.lang) form.elements.lang.value = globalThis.NotChatI18n.lang();
        updateTextSizeOutput();
        for (const key of ['autoReplies', 'enterToSend']) form.elements[key].checked = s.settings[key];
        $('profile-avatar').innerHTML = safeAvatar(s.account.avatar) ? `<img src="${escape(safeAvatar(s.account.avatar))}" alt="">` : escape(firstCharacter(s.account.name)); $('profile-name').textContent = s.account.name;
        if ($('profile-subtitle')) $('profile-subtitle').textContent = online() ? (hasCustomHandle(s) ? '@' + s.account.username : (s.account.phone || 'Без @username')) : 'Локальный тестовый аккаунт';
        const uidBtn = $('profile-uid');
        if (uidBtn) {
            uidBtn.hidden = !s.account.uid;
            uidBtn.textContent = s.account.uid ? 'ID ' + s.account.uid : '';
        }
        updateProfileLinkPreview();
        features?.refreshSettingsSummary?.();
        openDialog('settings-dialog');
    }
    function showMyProfile() {
        const s = store.state, a = s.account, body = $('my-profile-body');
        if (!body) return showSettings();
        const custom = hasCustomHandle(s);
        const pubLink = online() ? profilePublicLink(a) : null;
        const avatarHtml = safeAvatar(a.avatar) ? `<img src="${escape(safeAvatar(a.avatar))}" alt="">` : escape(firstCharacter(a.name).toUpperCase());
        const toneAttr = a.avatarTone ? toneAttribute(a.avatarTone) : '';
        const editPhoto = online() ? `<button type="button" class="classic-avatar-edit" data-feature="avatar" aria-label="Изменить фото">${icon('edit')}</button>` : '';
        const quickActions = [
            online() ? `<button type="button" class="classic-quick-btn" data-feature="avatar">${icon('edit')}<span>Фото</span></button>` : '',
            `<button type="button" class="classic-quick-btn" data-action="settings-from-profile">${icon('edit')}<span>Изменить</span></button>`,
            online() ? `<button type="button" class="classic-quick-btn" data-action="my-profile-qr">${icon('qr')}<span>QR-код</span></button>` : '',
            `<button type="button" class="classic-quick-btn" data-action="settings-from-profile">${icon('settings')}<span>Настройки</span></button>`
        ].filter(Boolean).join('');
        let infoRows = '';
        if (a.uid) infoRows += `<button type="button" class="classic-info-item" data-feature="copy-handle" data-value="${escape(a.uid)}"><span class="classic-info-val is-accent">${escape(a.uid)}</span><span class="classic-info-lbl">Уникальный ID (нажмите, чтобы скопировать)</span></button>`;
        if (custom) infoRows += `<button type="button" class="classic-info-item" data-feature="copy-handle" data-value="@${escape(a.username)}"><span class="classic-info-val is-accent">@${escape(a.username)}</span><span class="classic-info-lbl">Имя пользователя</span></button>`;
        if (pubLink) infoRows += `<button type="button" class="classic-info-item" data-feature="copy-handle" data-value="${escape(pubLink.href)}"><span class="classic-info-val is-accent">${escape(pubLink.label)}</span><span class="classic-info-lbl">Ссылка на профиль</span></button>`;
        if (a.phone) infoRows += `<div class="classic-info-item"><span class="classic-info-val">${escape(a.phone)}</span><span class="classic-info-lbl">Телефон</span></div>`;
        if (a.bio) infoRows += `<div class="classic-info-item"><span class="classic-info-val">${escape(a.bio)}</span><span class="classic-info-lbl">О себе</span></div>`;
        body.innerHTML = `
            <div class="classic-profile-hero">
                <div class="classic-hero-avatar-wrap">
                    <span class="avatar large-avatar" ${toneAttr}>${avatarHtml}</span>
                    ${editPhoto}
                </div>
                <h3>${escape(a.name)}</h3>
                <p class="classic-hero-status" data-presence="online">${online() ? 'в сети' : 'Локальный профиль'}</p>
            </div>
            <div class="classic-quick-actions">${quickActions}</div>
            ${infoRows ? `<div class="classic-card">${infoRows}</div>` : ''}`;
        openDialog('my-profile-dialog');
    }
    function showInfo() {
        const room = store.room(ui.room), messages = room.messages.filter(m => !m.deleted);
        const dialogTitle = $('info-dialog-title');
        if (dialogTitle) dialogTitle.textContent = room.kind === 'personal' ? 'Профиль' : room.kind === 'channel' ? 'Канал' : room.kind === 'group' ? 'Группа' : room.kind === 'saved' ? 'Избранное' : 'О чате';
        const editBtn = $('info-edit-btn');
        if (editBtn) editBtn.hidden = !(online() ? room.canEdit : ['personal', 'group'].includes(room.kind));

        const infoNote = room.kind === 'saved' ? 'Личное пространство для заметок и файлов.' : online() ? '' : room.bot ? 'Демо-чат: ответы создаются локально' : 'Локальный чат на этом устройстве';
        const heroStatus = room.kind === 'personal' && room.peer && !room.peer.deleted && features ?
            '' : escape(room.subtitle || infoNote || (room.kind === 'saved' ? 'Личные заметки' : ''));
        const editAvatarOverlay = room.canEdit ? `<button type="button" class="classic-avatar-edit" data-feature="room-avatar" aria-label="Изменить фото">${icon('edit')}</button>` : '';
        const peer = room.peer;
        const heroStatusHtml = peer && !peer.deleted && online() ?
            `<p class="classic-hero-status" data-person-presence="${escape(peer.id)}">${escape(features?.presenceText?.(peer) || room.subtitle)}</p>` :
            `<p class="classic-hero-status">${heroStatus}</p>`;

        const canCall = online() && room.kind === 'personal' && !room.blocked && room.canCall !== false;
        const quickActions = [
            `<button type="button" class="classic-quick-btn" data-close="info-dialog">${icon('chat')}<span>Чат</span></button>`,
            canCall ? `<button type="button" class="classic-quick-btn" data-feature="call">${icon('phone')}<span>Звонок</span></button>` : '',
            canCall ? `<button type="button" class="classic-quick-btn" data-feature="call-video">${icon('video')}<span>Видео</span></button>` : '',
            online() && room.kind !== 'saved' ? `<button type="button" class="classic-quick-btn" data-feature="mute" data-value="${escape(room.id)}">${icon('bellOff')}<span>${room.muted ? 'Со звуком' : 'Без звука'}</span></button>` : '',
            room.kind !== 'saved' ? `<button type="button" class="classic-quick-btn" data-action="favorite" data-info-refresh="1">${icon('star')}<span>${room.favorite ? 'Убрать' : 'В избранное'}</span></button>` : '',
            `<button type="button" class="classic-quick-btn" data-action="search-messages">${icon('search')}<span>Поиск</span></button>`,
            online() && ['group', 'channel'].includes(room.kind) ? `<button type="button" class="classic-quick-btn" data-feature="moderate">${icon('users')}<span>Участники</span></button>` : ''
        ].filter(Boolean).join('');

        let infoRows = '';
        if (peer && !peer.deleted) {
            if (peer.uid) infoRows += `<button type="button" class="classic-info-item" data-feature="copy-handle" data-value="${escape(peer.uid)}"><span class="classic-info-val is-accent">${escape(peer.uid)}</span><span class="classic-info-lbl">ID пользователя</span></button>`;
            if (peer.phone) infoRows += `<div class="classic-info-item"><span class="classic-info-val is-accent">${escape(peer.phone)}</span><span class="classic-info-lbl">Телефон</span></div>`;
            if (peer.username && peer.username !== 'id' + peer.uid) {
                infoRows += `<button type="button" class="classic-info-item" data-feature="copy-handle" data-value="@${escape(peer.username)}"><span class="classic-info-val is-accent">@${escape(peer.username)}</span><span class="classic-info-lbl">Имя пользователя</span></button>`;
                const peerLink = online() ? profilePublicLink(peer) : null;
                if (peerLink) infoRows += `<button type="button" class="classic-info-item" data-feature="copy-handle" data-value="${escape(peerLink.href)}"><span class="classic-info-val is-accent">${escape(peerLink.label)}</span><span class="classic-info-lbl">Ссылка на профиль</span></button>`;
            }
            if (peer.bio) infoRows += `<div class="classic-info-item"><span class="classic-info-val">${escape(peer.bio)}</span><span class="classic-info-lbl">О себе</span></div>`;
        } else {
            if (room.handle) infoRows += `<button type="button" class="classic-info-item" data-feature="copy-handle" data-value="@${escape(room.handle)}"><span class="classic-info-val is-accent">@${escape(room.handle)}</span><span class="classic-info-lbl">Публичная ссылка</span></button>`;
            if (room.description || room.subtitle) infoRows += `<div class="classic-info-item"><span class="classic-info-val">${escape(room.description || room.subtitle)}</span><span class="classic-info-lbl">Описание</span></div>`;
            if (room.participants?.length > 1) infoRows += `<div class="classic-info-item"><span class="classic-info-val">${room.participants.length}</span><span class="classic-info-lbl">Участники</span></div>`;
        }
        infoRows += `<div class="classic-info-item"><span class="classic-info-val">${messages.length} сообщений · ${messages.filter(m => m.file).length} вложений</span><span class="classic-info-lbl">${online() ? 'Хранение на сервере' : 'На этом устройстве'}</span></div>`;

        const extraHtml = features ? features.info(room) : (!online() ? `<div class="classic-btn-wrap"><button class="classic-soft-btn" data-action="edit-room">Изменить чат</button></div>` : '');
        $('room-info').innerHTML = `
            <div class="classic-profile-hero">
                <div class="classic-hero-avatar-wrap">
                    <span class="avatar large-avatar ${escape(room.id)}" ${toneAttribute(room.avatarTone)}>${roomAvatar(room)}</span>
                    ${editAvatarOverlay}
                </div>
                <h3>${escape(room.title)}</h3>
                ${heroStatusHtml}
            </div>
            <div class="classic-quick-actions">${quickActions}</div>
            <div class="classic-card">${infoRows}</div>
            ${extraHtml}`;
        openDialog('info-dialog');
        if (online() && peer && !peer.deleted) features?.refreshPresence?.();
    }
    async function download(url, name) {
        if (await NotChatFeatures.save(url, name)) return;
        const link = document.createElement('a'); link.href = url; link.download = name; document.body.append(link); link.click(); link.remove();
    }
    function hideMenu(restore = false) {
        $('message-menu').hidden = true;
        if (restore && menuTrigger?.isConnected) menuTrigger.focus();
    }
    function showMenu(id, trigger, point) {
        const room=store.room(ui.room), m=room.messages.find(m=>m.id===id&&!m.deleted); if(!m||m.system)return;
        const mine=m.author===store.state.account.id;
        $('message-menu').innerHTML = m.pending ?
            ((m.pending === 'failed' ? tool('retry','send','Повторить',id) : '') +
                (m.pending !== 'sending' ? tool('cancel-send','trash','Убрать из исходящих',id) : tool('copy','copy','Копировать',id))) :
            `<div class="reaction-picker" role="group" aria-label="Выберите реакцию">${reactionButtons(m, true)}</div>`+tool('reply','reply','Ответить',id)+tool('pin','pin',room.pinnedId===id?'Открепить':'Закрепить',id)+tool('copy','copy','Копировать',id)+(features&&(!m.sealed||(room.restored&&!m.importedSecret&&!m.secretLocked))?tool('forward','chevron','Переслать',id):'')+(mine&&!m.file&&!m.secretLocked?tool('edit','edit','Изменить',id):'')+(mine?tool('delete','trash','Удалить',id):'');
        const rect=trigger.getBoundingClientRect(); menuTrigger=trigger; const menu=$('message-menu'); menu.hidden=false;
        menu.style.left=Math.max(8,Math.min(point?.x??rect.right-menu.offsetWidth,innerWidth-menu.offsetWidth-8))+'px';
        menu.style.top=Math.max(8,Math.min(point?.y??rect.bottom+4,innerHeight-menu.offsetHeight-8))+'px';
        menu.querySelector('button')?.focus();
    }
    const isPhoto = file => /^image\/(png|jpeg|gif|webp|avif|bmp)$/.test(file.type);
    const isVideo = file => /^video\/(mp4|webm)$/.test(file.type);
    function showPhotoControls(visible) {
        $('photo-toolbar').hidden = $('photo-navigation').hidden = !visible;
        $('photo-frame').setAttribute('aria-expanded', String(visible));
    }
    async function openPhoto(messageId) {
        photos.items=store.room(ui.room).messages.filter(m=>!m.deleted&&m.file&&(isPhoto(m.file)||isVideo(m.file)));
        photos.index=Math.max(0,photos.items.findIndex(m=>m.id===messageId));
        openDialog('photo-dialog'); await showPhoto();
    }
    async function showPhoto(load = false) {
        const token=++photoToken, message=photos.items[photos.index]; if(!message)return;
        const isMovie = isVideo(message.file);
        const media = $(isMovie ? 'photo-video' : 'photo-image');
        const status = $('photo-status');
        const loadButton = $('photo-load');
        showPhotoControls(true);
        loadButton.hidden = true;
        status.hidden = false; status.textContent = 'Загружаем вложение…';
        $('photo-stage').classList.remove('zoomed');
        resetPhotoMedia();
        $('photo-actions').open = false;
        $('photo-zoom').hidden = isMovie;
        document.querySelector('[data-action=photo-reply]').hidden = Boolean(message.pending);
        document.querySelector('[data-action=photo-forward]').hidden = !features || Boolean(message.sealed || message.pending);
        document.querySelector('[data-action=photo-delete]').hidden = message.author !== store.state.account.id || Boolean(message.pending);
        $('photo-title').textContent=message.file.name; $('photo-count').textContent=(photos.index+1)+' из '+photos.items.length+' · '+size(message.file.size);
        $('photo-author').textContent = authorName(message.author);
        $('photo-date').dateTime = new Date(message.timestamp).toISOString();
        $('photo-date').textContent = photoDate.format(message.timestamp);
        $('photo-prev').disabled=photos.index===0; $('photo-next').disabled=photos.index===photos.items.length-1;
        $('photo-zoom').setAttribute('aria-pressed','false');
        $('photo-zoom').title='Увеличить фотографию';$('photo-zoom').setAttribute('aria-label',$('photo-zoom').title);
        try {
            const url = await fileURL(message.file.id, Boolean(features?.manualMedia() && !load));
            if (token !== photoToken || !$('photo-dialog').open) return;
            if (!url) {
                status.textContent = 'Вложение ещё не загружено';
                loadButton.hidden = false;
                return;
            }
            const card = $('message-' + message.id)?.querySelector('[data-manual-attachment]');
            if (card) revealAttachment(card, url);
            pauseOtherMedia(isMovie ? $('photo-video') : null);
            if (isMovie) {
                const wrap = $('photo-video-wrap');
                wrap.dataset.fid = message.file.id;
                wrap.dataset.size = size(message.file.size);
                bindVideoPlayer(media);
            }
            const ready = () => {
                if (token !== photoToken) return;
                media.hidden = false;
                if (isMovie) { $('photo-video-wrap').hidden = false; bindVideoPlayer(media); }
                else $('photo-frame').hidden = false;
                status.hidden = true;
            };
            if (isMovie) media.onloadedmetadata = ready;
            else { media.onload = ready; media.alt = message.file.name; }
            media.onerror = () => {
                if (token !== photoToken) return;
                media.hidden = true;
                if (isMovie) $('photo-video-wrap').hidden = true;
                $('photo-frame').hidden = true;
                showPhotoControls(true);
                status.hidden = false;
                status.textContent = 'Не удалось показать вложение. Файл можно скачать кнопкой сверху.';
            };
            media.src = url;
        }
        catch(error){if(token!==photoToken||!$('photo-dialog').open||error.code==='CANCELLED')return;status.textContent=error.message;if(features?.manualMedia())loadButton.hidden=false;else throw error;}
    }
    function resetPhotoMedia() {
        const video = $('photo-video');
        const wrap = $('photo-video-wrap');
        video.pause();
        video.playbackRate = 1;
        video.muted = false;
        video.onloadedmetadata = video.onerror = null;
        video.removeAttribute('src');
        video.load();
        video.hidden = true;
        if (wrap) {
            clearTimeout(videoHideTimers.get(wrap));
            wrap.hidden = true;
            wrap.classList.remove('is-playing', 'is-muted', 'is-seeking', 'controls-hidden');
            const sp = wrap.querySelector('[data-video-speed]');
            if (sp) { sp.textContent = '1×'; sp.classList.remove('is-fast'); }
        }
        const image = $('photo-image');
        image.onload = image.onerror = null;
        image.removeAttribute('src');
        image.hidden = true;
        $('photo-frame').hidden = true;
    }
    function photoMessage(action) {
        const message = photos.items[photos.index];
        $('photo-dialog').close();
        if (!message) return;
        if (action === 'jump') return jump(message.id);
        return messageAction(action, message.id);
    }
    async function photoStep(delta) { photos.index=Math.max(0,Math.min(photos.items.length-1,photos.index+delta)); await showPhoto(); }
    function backupBusyState(value,text='') {
        backupBusy=value; $('backup-status').textContent=text; $('backup-dialog').setAttribute('aria-busy',String(value));
        for(const id of ['backup-export','backup-import','backup-restore','undo-restore','backup-check','backup-password','backup-password-confirm','restore-profile']) $(id).disabled=value;
    }
    let selectedBackupFile = null;
    function backupPassword() {
        const password = $('backup-password').value;
        if (password !== $('backup-password-confirm').value) throw new Error('Пароли копии не совпадают');
        if (Array.from(password).length < 12 || password.length > 256) throw new Error('Пароль копии — от 12 до 256 символов');
        return password;
    }
    async function showBackup() {
        if(backupBusy)return;
        await flushDraft();
        const rooms=store.state.rooms, files=NotChatLocal.attachmentsOf(store.state);
        $('backup-summary').textContent=countLabel(rooms.length,['чат','чата','чатов'])+' · '+countLabel(rooms.reduce((n,r)=>n+r.messages.filter(m=>!m.deleted).length,0),['сообщение','сообщения','сообщений'])+' · '+countLabel(files.size,['вложение','вложения','вложений']);
        $('backup-network-options').hidden = !online();
        $('restore-profile-option').hidden = !online();
        $('backup-password').value = ''; $('backup-password-confirm').value = ''; selectedBackupFile = null; $('backup-check').hidden = true;
        $('restore-description').textContent = online() ? 'История появится в личных копиях чатов и заменит предыдущие личные копии. Общая переписка с собеседниками сохранится. Восстановление можно отменить.' : 'Текущая история будет заменена. Предыдущие данные можно будет вернуть кнопкой ниже.';
        $('backup-limits').textContent=(online() ? 'Копия защищена паролем. ' : 'Копия — JSON-файл без шифрования. ')+'До '+size(store.capabilities.maxFile)+' на файл, до 40 МБ вложений; файл копии — до 64 МБ';
        $('undo-restore').hidden=!(await store.canUndoRestore());
        $('restore-preview').hidden=true; pendingBackup=null; backupBusyState(false); openDialog('backup-dialog');
    }
    async function exportHistory() {
        if(backupBusy)return;
        backupBusyState(true,'Подготавливаем историю и вложения…');
        try {
            const password = online() ? backupPassword() : undefined;
            await flushDraft(); const blob=await store.createBackup(password, text => { $('backup-status').textContent=text; }), url=URL.createObjectURL(blob);
            const now=new Date(),date=now.getFullYear()+'-'+String(now.getMonth()+1).padStart(2,'0')+'-'+String(now.getDate()).padStart(2,'0');
            try { await download(url,'NotChat-0.0.1-alpha-backup-'+date+(online()?'.ntbackup':'.json')); }
            finally { setTimeout(()=>URL.revokeObjectURL(url),30000); }
            $('backup-status').textContent='Полная копия подготовлена · '+size(blob.size); toast('Копия подготовлена к сохранению');
        } catch(error) { if(error.code==='CANCELLED'){$('backup-status').textContent='Сохранение отменено';return;}throw error; }
        finally { backupBusyState(false,$('backup-status').textContent); }
    }
    async function inspectBackup(file) {
        if(!file||backupBusy)return;
        selectedBackupFile=file; $('backup-check').hidden=!online();
        pendingBackup=null; $('restore-preview').hidden=true; backupBusyState(true,'Проверяем историю и контрольные суммы файлов…');
        try {
            pendingBackup=await store.inspectBackup(file, online() ? $('backup-password').value : undefined); const s=pendingBackup.summary;
            $('restore-summary').textContent='@'+s.account+' · '+countLabel(s.rooms,['чат','чата','чатов'])+' · '+countLabel(s.messages,['сообщение','сообщения','сообщений'])+' · '+countLabel(s.files,['вложение','вложения','вложений'])+' ('+size(s.bytes)+')';
            $('restore-preview').hidden=false; $('backup-status').textContent='Копия проверена. Текущие данные пока не изменены';
        } catch(error) { $('backup-status').textContent=error.message; throw error; }
        finally { backupBusyState(false,$('backup-status').textContent); }
    }
    async function afterRestore() {
        clearFileURLs();typing.clear();hideMenu();
        ui.reply=null;ui.edit=null;ui.room=store.state.activeRoom;ui.inputRoom=null;ui.messageSignature='';ui.messageQuery='';ui.query='';ui.filter='all';ui.saveError=null;ui.stale=false;
        $('chat-search').value='';$('message-search').value='';$('message-search-wrap').hidden=true;
        draftKey=(online()?'notchat-network':'notchat-local-4.6.0')+':quick-drafts:'+store.state.datasetId; quickDrafts=structuredClone(store.state.drafts);
        render(); rememberDraft(); renderMessages(true); $('app').classList.add('chat-open'); $('backup-dialog').close(); toast('История обновлена');
    }
    async function restoreBackup() {
        if(!pendingBackup||backupBusy)return;
        backupBusyState(true,'Сохраняем копию и вложения…');
        try { const password=online()?backupPassword():undefined; await flushDraft(); await store.restoreBackup(pendingBackup,password,{profile:$('restore-profile').checked,report:text=>{$('backup-status').textContent=text;}}); pendingBackup=null; await afterRestore(); }
        finally { backupBusyState(false); }
    }
    const actions = {
        latest:()=>{const id=timeline.items.at(-1)?.id;if(id)timeline.scrollTo(id);},
        chats: async () => {
            if (!isMobileLayout() && store.room(ui.room)?.kind === 'saved') {
                const rooms = store.state.rooms.filter(room => room.kind !== 'saved');
                const previous = rooms.find(room => room.id === ui.lastChat) || rooms[0];
                if (previous) await selectRoom(previous.id);
            }
            showChatList();
        },
        back: showChatList,
        saved: () => selectRoom('saved'),
        new: () => { $('new-form').reset(); openDialog('new-dialog'); },
        contacts: () => { if (features) { $('contacts-list').innerHTML = features.contacts(); openDialog('contacts-dialog'); return; } $('contacts-list').innerHTML = store.state.rooms.filter(r => r.kind === 'personal').map(r => `<button type="button" class="classic-list-row" data-contact="${escape(r.id)}" style="width:100%;text-align:left"><span class="avatar ${escape(r.id)}" ${toneAttribute(r.avatarTone)}>${roomAvatar(r)}</span><span class="classic-list-copy"><strong>${escape(r.title)}</strong><small>${escape(online() ? r.subtitle : r.bot ? 'Локальный демо-собеседник' : 'Локальный контакт')}</small></span></button>`).join('') || '<p class="classic-empty-note">Контактов пока нет</p>'; openDialog('contacts-dialog'); },
        settings: showSettings, profile: showMyProfile, about: () => openDialog('about-dialog'), info: showInfo,
        'settings-from-profile': () => { $('my-profile-more').open = false; if (dialogHistory.at(-1) !== 'my-profile-dialog') dialogHistory.push('my-profile-dialog'); $('my-profile-dialog').close(); showSettings(); },
        'my-profile-copy': async () => {
            $('my-profile-more').open = false;
            const a = store.state.account, link = profilePublicLink(a);
            const idBase = location.hostname.toLowerCase() === 'app.notchatx.com' ? '/chat#id=' : '/4.7.1.html#id=';
            await copyText(link ? link.href : (a.uid ? (location.origin + idBase + a.uid) : ('@' + a.username)));
            toast('Ссылка скопирована');
        },
        'my-profile-qr': () => {
            $('my-profile-more').open = false;
            const a = store.state.account, link = profilePublicLink(a);
            if (features?.showQr) {
                $('my-profile-dialog').close();
                const idBase = location.hostname.toLowerCase() === 'app.notchatx.com' ? '/chat#id=' : '/4.7.1.html#id=';
                features.showQr({
                    title: a.name,
                    subtitle: link ? link.label : (a.uid ? 'ID ' + a.uid : '@' + a.username),
                    url: link ? link.href : (location.origin + idBase + encodeURIComponent(a.uid || a.id))
                });
            }
        },
        unpin: () => store.pin(ui.room, null),
        favorite: async () => { await store.favorite(ui.room); if ($('info-dialog').open) showInfo(); },
        theme: () => store.settings({ theme: store.state.settings.theme === 'dark' ? 'light' : 'dark' }),
        attach: () => {
            const menu = $('attach-menu');
            if (!menu) return $('file-input').click();
            menu.hidden = !menu.hidden;
        },
        export: exportHistory, backup:showBackup,
        import: () => { if(!backupBusy)$('backup-input').click(); }, restore:restoreBackup,
        'backup-check':()=>inspectBackup(selectedBackupFile),
        'draft-keep':()=>store.resolveArchiveDraft(ui.room,true),
        'draft-remote':()=>store.resolveArchiveDraft(ui.room,false),
        'undo-restore': async () => { if(backupBusy)return; if(online()&&!(await (globalThis.NotChatConfirm ? globalThis.NotChatConfirm('Вернуть предыдущие данные?', 'Удалить текущие личные копии вместе с изменениями и вернуть историю и настройки до восстановления?', 'Вернуть', true) : Promise.resolve(confirm('Удалить текущие личные копии вместе с изменениями в них и вернуть историю и настройки до восстановления?')))))return; backupBusyState(true,'Возвращаем предыдущие данные…');try{await store.undoRestore();await afterRestore();}finally{backupBusyState(false);} },
        reload: () => {rememberDraft();location.reload();},
        reconnect: () => { store?.reconnectNow?.(); toast('Проверяем соединение…'); },
        'edit-room': () => {
            const room = store.room(ui.room), form = $('room-form');
            ui.roomDialogId = room.id;
            form.elements.title.value = room.title;
            form.elements.subtitle.value = room.description ?? room.subtitle;
            form.elements.bot.checked = room.bot;
            const address = $('edit-room-address');
            if (address) {
                address.hidden = room.myRole !== 'owner';
                for (const field of address.querySelectorAll('input')) field.disabled = address.hidden;
                form.elements.roomHandle.value = room.handle ? '@' + room.handle : '';
                form.elements.publicChannel.checked = Boolean(room.public);
            }
            openDialog('room-dialog');
        },
        'photo-prev':()=>photoStep(-1),'photo-next':()=>photoStep(1),
        'photo-load': () => showPhoto(true),
        'photo-controls': () => {
            if ($('photo-actions').open) $('photo-actions').open = false;
            else showPhotoControls($('photo-toolbar').hidden);
        },
        'photo-zoom':()=>{const zoomed=$('photo-stage').classList.toggle('zoomed');$('photo-zoom').setAttribute('aria-pressed',String(zoomed));$('photo-zoom').title=zoomed?'Уменьшить фотографию':'Увеличить фотографию';$('photo-zoom').setAttribute('aria-label',$('photo-zoom').title);},
        'photo-download':async()=>{const file=photos.items[photos.index]?.file;if(!file)return;await download(await fileURL(file.id),file.name);},
        'photo-jump': () => photoMessage('jump'),
        'photo-reply': () => photoMessage('reply'),
        'photo-forward': () => photoMessage('forward'),
        'photo-delete': () => photoMessage('delete'),
        'cancel-context': () => closeContext(),
        'search-messages': () => { if ($('info-dialog').open) $('info-dialog').close(); $('message-search-wrap').hidden = false; $('message-search').focus(); },
        'close-search': () => { $('message-search-wrap').hidden = true; ui.messageQuery = ''; $('message-search').value = ''; renderMessages(); }
    };
    document.addEventListener('click', event => {
        if (event.target instanceof HTMLDialogElement && event.target.open && (event.clientX || event.clientY)) {
            const dlg = event.target;
            if (!['pin-dialog', 'service-status-dialog', 'call-dialog', 'ios-dialog', 'captcha-dialog'].includes(dlg.id) &&
                dlg.getAttribute('aria-busy') !== 'true') {
                const r = dlg.getBoundingClientRect();
                if (event.clientX < r.left || event.clientX > r.right || event.clientY < r.top || event.clientY > r.bottom) {
                    if (dlg.id === 'photo-dialog') photoToken++;
                    dialogHistory.length = 0;
                    dlg.close();
                    return;
                }
            }
        }
        const voiceToggle = event.target.closest('[data-voice-toggle]');
        if (voiceToggle) {
            const player = voiceToggle.closest('[data-voice-player]'), audio = player?.querySelector('audio');
            if (!audio) return;
            if (!audio.getAttribute('src')) {
                run(async () => {
                    const url = await fileURL(player.dataset.fid);
                    if (!url || !audio.isConnected) return;
                    audio.src = url;
                    bindVoiceAudio(audio, url);
                    await audio.play();
                });
                return;
            }
            bindVoiceAudio(audio, audio.src);
            if (audio.paused) audio.play().catch(failed);
            else audio.pause();
            return;
        }
        const voiceSpeed = event.target.closest('[data-voice-speed]');
        if (voiceSpeed) {
            const audio = voiceSpeed.closest('[data-voice-player]')?.querySelector('audio');
            if (!audio) return;
            const rates = [1, 1.5, 2];
            const next = rates[(rates.indexOf(audio.playbackRate) + 1) % rates.length];
            audio.playbackRate = next;
            voiceSpeed.textContent = next + '×';
            voiceSpeed.classList.toggle('is-fast', next !== 1);
            return;
        }
        const videoToggle = event.target.closest('[data-video-toggle]');
        if (videoToggle) {
            const player = videoToggle.closest('[data-video-player]'), video = player?.querySelector('video');
            if (!video) return;
            if (!video.getAttribute('src') && player.dataset.fid) {
                run(async () => {
                    const url = await fileURL(player.dataset.fid);
                    if (!url || !video.isConnected) return;
                    video.src = url;
                    bindVideoPlayer(video);
                    await video.play();
                });
                return;
            }
            bindVideoPlayer(video);
            if (video.paused || video.ended) video.play().catch(failed);
            else video.pause();
            return;
        }
        const videoSurface = event.target.closest('[data-video-surface]');
        if (videoSurface) {
            const player = videoSurface.closest('[data-video-player]'), video = player?.querySelector('video');
            if (!video) return;
            bindVideoPlayer(video);
            if (video.paused || video.ended) {
                if (!video.getAttribute('src') && player.dataset.fid) {
                    run(async () => {
                        const url = await fileURL(player.dataset.fid);
                        if (!url || !video.isConnected) return;
                        video.src = url;
                        bindVideoPlayer(video);
                        await video.play();
                    });
                } else {
                    video.play().catch(failed);
                }
            } else if (player.classList.contains('controls-hidden')) {
                showVideoControls(player, true);
            } else {
                clearTimeout(videoHideTimers.get(player));
                player.classList.add('controls-hidden');
            }
            return;
        }
        const videoMute = event.target.closest('[data-video-mute]');
        if (videoMute) {
            const player = videoMute.closest('[data-video-player]'), video = player?.querySelector('video');
            if (!video) return;
            video.muted = !video.muted;
            paintVideo(player);
            showVideoControls(player, true);
            return;
        }
        const videoSpeed = event.target.closest('[data-video-speed]');
        if (videoSpeed) {
            const player = videoSpeed.closest('[data-video-player]'), video = player?.querySelector('video');
            if (!video) return;
            const rates = [1, 1.5, 2];
            const next = rates[(rates.indexOf(video.playbackRate) + 1) % rates.length];
            video.playbackRate = next;
            videoSpeed.textContent = next + '×';
            videoSpeed.classList.toggle('is-fast', next !== 1);
            showVideoControls(player, true);
            return;
        }
        const videoFs = event.target.closest('[data-video-fullscreen]');
        if (videoFs) {
            const player = videoFs.closest('[data-video-player]'), video = player?.querySelector('video');
            if (!video) return;
            if (document.fullscreenElement) document.exitFullscreen().catch(() => {});
            else if (player.requestFullscreen) player.requestFullscreen().catch(() => video.webkitEnterFullscreen?.());
            else if (video.requestFullscreen) video.requestFullscreen().catch(() => {});
            else video.webkitEnterFullscreen?.();
            return;
        }
        const target = event.target.closest('button,[data-message-action]'); if (!target || !store?.state) return;
        if (target.dataset.close) { if(target.dataset.close==='backup-dialog'&&backupBusy)return; if(target.dataset.close==='photo-dialog')photoToken++; dialogHistory.length = 0; return $(target.dataset.close).close(); }
        if (target.dataset.back) {
            const backId = target.dataset.back;
            if (dialogHistory.at(-1) === backId) dialogHistory.pop();
            target.closest('dialog')?.close();
            if (backId === 'settings-dialog') return showSettings();
            return openDialog(backId, false);
        }
        if (target.dataset.room) return run(() => selectRoom(target.dataset.room));
        if (target.dataset.searchPerson !== undefined) {
            const p = globalSearch.users[Number(target.dataset.searchPerson)];
            if (p && features?.showPerson) features.showPerson(p);
            return;
        }
        if (target.dataset.searchRoom) {
            const rid = target.dataset.searchRoom;
            if (store.room(rid)) return run(() => selectRoom(rid));
            if (features?.showRoomPreview) return run(() => features.showRoomPreview(rid));
            return;
        }
        if (target.dataset.searchMsgRoom) {
            const rid = target.dataset.searchMsgRoom, mid = target.dataset.searchMsgId;
            return run(async () => { await selectRoom(rid); jump(mid); });
        }
        if (target.dataset.contact) { $('contacts-dialog').close(); return run(() => selectRoom(target.dataset.contact)); }
        if (target.dataset.filter) { ui.filter = target.dataset.filter; return renderRooms(); }
        if (target.dataset.jump) return jump(target.dataset.jump);
        if (target.dataset.messageAction) return run(() => messageAction(target.dataset.messageAction, target.dataset.mid, target.dataset.reaction));
        if (actions[target.dataset.action]) { event.preventDefault(); run(actions[target.dataset.action]); }
    });
    let typingSentAt = 0, typingStopTimer = null, typingRoom = null;
    function pingLiveTyping() {
        if (!online?.() || !ui.room || ui.room === 'saved' || !store?.sendTyping) return;
        const now = Date.now();
        if (typingRoom !== ui.room || now - typingSentAt > 2500) {
            typingRoom = ui.room;
            typingSentAt = now;
            store.sendTyping(ui.room, true);
        }
        clearTimeout(typingStopTimer);
        const roomId = ui.room;
        typingStopTimer = setTimeout(() => {
            if (typingRoom === roomId) {
                typingSentAt = 0;
                store?.sendTyping?.(roomId, false);
            }
        }, 3500);
    }
    function stopLiveTyping() {
        clearTimeout(typingStopTimer);
        if (typingRoom && typingSentAt) store?.sendTyping?.(typingRoom, false);
        typingSentAt = 0;
        typingRoom = null;
    }
    document.addEventListener('click',event=>{
        if(!$('message-menu').hidden&&!event.target.closest('#message-menu,.message-menu-button'))hideMenu();
        const am=$('attach-menu');
        if(am&&!am.hidden&&!event.target.closest('#attach-menu,[data-action=attach]'))am.hidden=true;
        const kindBtn=event.target.closest('[data-attach-kind]');
        if(kindBtn){
            if(am)am.hidden=true;
            const kind=kindBtn.dataset.attachKind;
            const inp=$('file-input');
            if(kind==='image')inp.accept='image/*';
            else if(kind==='video')inp.accept='video/*';
            else inp.removeAttribute('accept');
            inp.click();
        }
    });
    document.addEventListener('pointerdown', event => {
        const videoSeek = event.target.closest('[data-video-seek]');
        if (videoSeek) {
            const player = videoSeek.closest('[data-video-player]'), video = player?.querySelector('video');
            if (!video) return;
            event.preventDefault();
            videoSeek.setPointerCapture?.(event.pointerId);
            player.classList.add('is-seeking');
            showVideoControls(player, false);
            const seekVideo = clientX => {
                const rect = videoSeek.getBoundingClientRect();
                const ratio = Math.max(0, Math.min(1, (clientX - rect.left) / Math.max(1, rect.width)));
                const dur = videoDuration(video);
                if (dur > 0) {
                    try { video.currentTime = ratio * dur; } catch {}
                    paintVideo(player, ratio);
                }
            };
            seekVideo(event.clientX);
            const onMove = e => seekVideo(e.clientX);
            const onEnd = () => {
                player.classList.remove('is-seeking');
                showVideoControls(player, true);
                videoSeek.removeEventListener('pointermove', onMove);
                videoSeek.removeEventListener('pointerup', onEnd);
                videoSeek.removeEventListener('pointercancel', onEnd);
            };
            videoSeek.addEventListener('pointermove', onMove);
            videoSeek.addEventListener('pointerup', onEnd);
            videoSeek.addEventListener('pointercancel', onEnd);
            return;
        }
        const wave = event.target.closest('[data-voice-seek]');
        if (!wave) return;
        const player = wave.closest('[data-voice-player]'), audio = player?.querySelector('audio');
        if (!audio) return;
        event.preventDefault();
        wave.setPointerCapture?.(event.pointerId);
        const seekAt = clientX => {
            const rect = wave.getBoundingClientRect();
            const ratio = Math.max(0, Math.min(1, (clientX - rect.left) / Math.max(1, rect.width)));
            const dur = voiceDuration(player, audio);
            if (dur > 0) {
                try { audio.currentTime = ratio * dur; } catch {}
                paintVoice(player, ratio);
            }
        };
        seekAt(event.clientX);
        const onMove = e => seekAt(e.clientX);
        const onEnd = () => {
            wave.removeEventListener('pointermove', onMove);
            wave.removeEventListener('pointerup', onEnd);
            wave.removeEventListener('pointercancel', onEnd);
        };
        wave.addEventListener('pointermove', onMove);
        wave.addEventListener('pointerup', onEnd);
        wave.addEventListener('pointercancel', onEnd);
    });
    $('messages').addEventListener('contextmenu', event => {
        const article = event.target.closest('[data-message-id]');
        if (!article || article.classList.contains('system-message')) return;
        event.preventDefault();
        if (event.pointerType === 'touch' || event.sourceCapabilities?.firesTouchEvents) {
            const selection = window.getSelection();
            if (selection && article.contains(selection.anchorNode)) selection.removeAllRanges();
        }
        showMenu(article.dataset.messageId, article, { x:event.clientX, y:event.clientY });
    });
    if (typeof document !== 'undefined' && typeof document.addEventListener === 'function') {
        const isEditableTarget = target => typeof Element !== 'undefined' && target instanceof Element && Boolean(
            target.closest('input:not([type="checkbox"]):not([type="radio"]):not([type="range"]):not([type="button"]):not([type="submit"]):not([type="file"]), textarea, [contenteditable="true"]')
        );
        document.addEventListener('selectstart', event => {
            if (!isEditableTarget(event.target)) event.preventDefault();
        });
        document.addEventListener('dragstart', event => {
            if (!isEditableTarget(event.target)) event.preventDefault();
        });
        document.addEventListener('contextmenu', event => {
            if (!event.defaultPrevented && !isEditableTarget(event.target)) event.preventDefault();
        });
    }
    $('message-menu').addEventListener('keydown',event=>{
        const buttons=Array.from($('message-menu').querySelectorAll('button')),index=buttons.indexOf(document.activeElement);
        if(['ArrowDown','ArrowUp','ArrowRight','ArrowLeft','Home','End'].includes(event.key)){event.preventDefault();const step=event.target.matches('.reaction-option')&&['ArrowDown','ArrowUp'].includes(event.key)?4:1;buttons[event.key==='Home'?0:event.key==='End'?buttons.length-1:(index+(['ArrowDown','ArrowRight'].includes(event.key)?step:-step)+buttons.length)%buttons.length]?.focus();}
        if(event.key==='Escape'){event.preventDefault();event.stopPropagation();hideMenu(true);}
        if(event.key==='Tab')hideMenu();
    });
    $('composer').addEventListener('submit', event => { event.preventDefault(); run(() => sendMessage()); });
    $('message-input').addEventListener('input', () => { resizeInput(); rememberDraft(); clearTimeout(draftTimer); draftTimer = setTimeout(() => run(flushDraft), 180); if ($('message-input').value.trim()) pingLiveTyping(); else stopLiveTyping(); });
    $('message-input').addEventListener('keydown', event => {
        if (event.key === 'Enter' && !event.isComposing && !event.shiftKey && (store.state.settings.enterToSend || event.ctrlKey || event.metaKey)) { event.preventDefault(); run(() => sendMessage()); }
        if(event.key==='ArrowUp'&&!event.isComposing&&!event.target.value&&!ui.edit){const last=store.room(ui.room).messages.findLast(m=>m.author===store.state.account.id&&!m.deleted&&!m.file);if(last){event.preventDefault();run(()=>messageAction('edit',last.id));}}
    });
    $('chat-search').addEventListener('input', event => { ui.query = event.target.value; triggerDirectorySearch(ui.query); renderRooms(); });
    $('message-search').addEventListener('input', event => { ui.messageQuery = event.target.value.trim(); renderMessages(); });
    $('pin-banner-body').addEventListener('click', () => { const pinnedId = store.room(ui.room)?.pinnedId; if (pinnedId) jump(pinnedId); });
    $('profile-uid')?.addEventListener('click', () => run(async () => { if (!store.state.account.uid) return; await copyText(String(store.state.account.uid)); toast('ID скопирован'); }));
    $('file-input').addEventListener('change', event => {
        const files = Array.from(event.target.files);
        event.target.value = '';
        run(async () => previewAttachments(await prepareFiles(files)));
    });
    $('backup-input').addEventListener('change',event=>{const file=event.target.files[0];event.target.value='';run(()=>inspectBackup(file));});
    $('backup-dialog').addEventListener('cancel',event=>{if(backupBusy)event.preventDefault();});
    // Capture form values before asynchronous writes.
    $('new-form').onsubmit = event => {
        event.preventDefault();
        const form = $('new-form'), title = form.elements.title.value, kind = form.elements.kind.value, bot = form.elements.bot?.checked;
        const members = form.elements.members?.value, publicChat = form.elements.publicChannel?.checked;
        const options = features && kind !== 'personal' ? {
            handle:form.elements.roomHandle.value.trim(), description:form.elements.description.value,
            photo:form.elements.roomAvatar.files[0]
        } : null;
        const submit = form.querySelector('[type=submit]');
        if (submit.disabled) return;
        submit.disabled = true;
        run(async () => {
            try {
                await flushDraft();
                const details = options ? await features.roomDetails(options) : undefined;
                const id = await store.create(title, kind, bot, members, publicChat, details);
                $('new-dialog').close();
                ui.inputRoom = null;
                await selectRoom(id);
                toast(online() ? 'Чат открыт' : 'Локальный чат создан');
            } finally { submit.disabled = false; }
        });
    };
    $('settings-text-size').addEventListener('input', event => {
        updateTextSizeOutput();
        if ($('settings-dialog').open) applyTextSize(event.target.valueAsNumber);
    });
    $('settings-dialog').addEventListener('close', () => { if (!$('settings-dialog').open && store?.state) applyTextSize(store.state.settings.textSize); });
    $('settings-lang')?.addEventListener('change', event => {
        const next = globalThis.NotChatI18n?.setLang?.(event.target.value);
        if (next) {
            render();
            if ($('settings-dialog').open) showSettings();
            toast(globalThis.NotChatI18n.t('langSaved'));
        }
    });
    $('settings-form').elements.username?.addEventListener('input', updateProfileLinkPreview);
    $('settings-form').addEventListener('submit', event => {
        event.preventDefault(); const form = $('settings-form');
        const profile = [form.elements.name.value, form.elements.username.value.trim().replace(/^@+/, ''), form.elements.bio.value];
        const settings = { theme: form.elements.theme.value, textSize: Number(form.elements.textSize.value), autoReplies: form.elements.autoReplies.checked, enterToSend: form.elements.enterToSend.checked };
        run(async () => { await store.preferences({name:profile[0],username:profile[1],bio:profile[2]},settings); $('settings-dialog').close(); toast('Настройки сохранены'); });
    });
    $('room-form').addEventListener('submit', event => {
        event.preventDefault();
        const form = $('room-form'), roomId = ui.roomDialogId;
        const values = { title:form.elements.title.value, subtitle:form.elements.subtitle.value, bot:form.elements.bot.checked };
        if (form.elements.roomHandle && !form.elements.roomHandle.disabled) {
            values.handle = form.elements.roomHandle.value.trim();
            values.public = form.elements.publicChannel.checked;
        }
        run(async () => { await store.updateRoom(roomId,values); $('room-dialog').close(); toast('Чат обновлён'); });
    });
    document.addEventListener('keydown',event=>{
        const dialog=document.querySelector('dialog[open]');if(!dialog||event.key!=='Tab')return;
        const nodes=Array.from(dialog.querySelectorAll('button,a[href],input,select,textarea,[tabindex]')).filter(node=>!node.disabled&&node.tabIndex>=0&&node.getClientRects().length);
        const first=nodes[0],last=nodes.at(-1);
        if(event.shiftKey&&document.activeElement===first){event.preventDefault();last?.focus();}
        else if(!event.shiftKey&&document.activeElement===last){event.preventDefault();first?.focus();}
    });
    document.addEventListener('keydown', event => {
        if($('photo-dialog').open){if(!document.fullscreenElement&&event.target!==$('photo-video')&&(event.key==='ArrowLeft'||event.key==='ArrowRight')){event.preventDefault();run(()=>photoStep(event.key==='ArrowLeft'?-1:1));}return;}
        if(document.querySelector('dialog[open]')){if((event.ctrlKey||event.metaKey)&&['k','f'].includes(event.key.toLowerCase()))event.preventDefault();return;}
        if((event.shiftKey&&event.key==='F10')||event.key==='ContextMenu'){const article=document.activeElement?.closest('[data-message-id]');if(article){event.preventDefault();showMenu(article.dataset.messageId,article);return;}}
        if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'k') { event.preventDefault(); if(isMobileLayout())showChatList();$('chat-search').focus(); }
        if((event.ctrlKey||event.metaKey)&&event.key.toLowerCase()==='f'&&!document.querySelector('dialog[open]')){event.preventDefault();actions['search-messages']();}
        if (event.key === 'Escape' && !document.querySelector('dialog[open]')) { if (!$('message-search-wrap').hidden) actions['close-search'](); else closeContext(); }
    });
    let dragDepth = 0;
    $('conversation').addEventListener('dragenter', event => { if (!event.dataTransfer.types.includes('Files')) return; event.preventDefault(); dragDepth++; $('drop-overlay').hidden = false; });
    $('conversation').addEventListener('dragover', event => { if (event.dataTransfer.types.includes('Files')) event.preventDefault(); });
    $('conversation').addEventListener('dragleave', () => { if (--dragDepth <= 0) { dragDepth = 0; $('drop-overlay').hidden = true; } });
    $('conversation').addEventListener('drop', event => {
        event.preventDefault();
        dragDepth = 0;
        $('drop-overlay').hidden = true;
        const files = Array.from(event.dataTransfer.files);
        run(async () => previewAttachments(await prepareFiles(files)));
    });
    document.querySelectorAll('dialog').forEach(dialog => {const heading=dialog.querySelector('h2');if(heading){heading.id=dialog.id+'-title';dialog.setAttribute('aria-labelledby',heading.id);}else if(dialog.id==='photo-dialog')dialog.setAttribute('aria-labelledby','photo-title');dialog.addEventListener('click', event => { if (event.target === dialog && dialog.getAttribute('aria-busy') !== 'true') { const rect = dialog.getBoundingClientRect(); if (event.clientX < rect.left || event.clientX > rect.right || event.clientY < rect.top || event.clientY > rect.bottom) dialog.close(); } });});
    $('photo-dialog').addEventListener('close', () => {
        // A queued close event can arrive after the viewer has already reopened.
        if ($('photo-dialog').open) return;
        photoToken++;
        showPhotoControls(true);
        resetPhotoMedia();
    });
    function syncConnectionStatus() {
        const connecting = Boolean(online() && store?.offline);
        const brand = $('sidebar-brand'), indicator = $('brand-connecting');
        if (brand) brand.classList.toggle('is-connecting', connecting);
        if (indicator) indicator.hidden = !connecting;
    }
    window.addEventListener('beforeunload', () => { rememberDraft();clearFileURLs();store?.close(); });
    async function boot() {
        store = globalThis.NotChatNetwork ? await NotChatNetwork.connect() : await NotChatLocal.createClient();
        $('boot-connecting')?.remove();
        draftKey = (online() ? 'notchat-network' : 'notchat-local-4.6.0') + ':quick-drafts:' + store.state.datasetId;
        try { quickDrafts = JSON.parse(localStorage.getItem(draftKey) || '{}'); } catch { quickDrafts = {}; }
        if (!quickDrafts || typeof quickDrafts !== 'object' || Array.isArray(quickDrafts)) quickDrafts = {};
        for (const [roomId, draft] of Object.entries(quickDrafts)) if (store.room(roomId) && !store.room(roomId).restored && typeof draft === 'string' && store.state.drafts[roomId] !== draft) await store.draft(roomId, draft);
        ui.room = store.room(store.state.activeRoom) ? store.state.activeRoom : store.state.rooms[0].id;
        if (online()) {
            store.canReadVisible = () => !ui.messageQuery && timeline.atBottom() && !document.querySelector('dialog[open]');
            features = NotChatFeatures.attach({ store, run, openDialog, selectRoom, toast, icon, copyText });
        }
        window.addEventListener('notchat-clear-cache', event => {
            clearFileURLs();
            document.querySelectorAll('[data-local-image],[data-media-file]').forEach(media => media.removeAttribute('src'));
            if (features?.manualMedia()) renderMessages();
            else if (!event.detail?.cleared) hydrateImages();
        });
        window.addEventListener('notchat-media-preference', () => renderMessages());
        window.addEventListener('notchat-archive-unlocked', () => { ui.inputRoom=null; render(); });
        window.addEventListener('notchat-info-refresh', () => { if ($('info-dialog').open) showInfo(); });
        window.addEventListener('notchat-open-my-profile', () => { if (store?.state) showMyProfile(); });
        window.addEventListener('notchat-upload-progress', event => {
            const d = event.detail || {}, box = $('bg-upload-box');
            if (!box) return;
            if (d.active === false || d.done) { box.hidden = true; return; }
            box.hidden = false;
            const pct = typeof d.percent === 'number'
                ? Math.max(0, Math.min(100, Math.round(d.percent)))
                : (d.total ? Math.max(0, Math.min(100, Math.round((d.loaded || 0) * 100 / d.total))) : 0);
            $('bg-upload-title').textContent = d.title || d.label || 'Отправка файла…';
            $('bg-upload-percent').textContent = pct + '%';
            $('bg-upload-bar').style.width = pct + '%';
        });
        syncConnectionStatus();
        store.subscribe((state, change) => {
            if (!store.room(ui.room)) {
                if ($('photo-dialog').open) $('photo-dialog').close();
                clearFileURLs();
                ui.room = state.activeRoom; ui.inputRoom = null; ui.reply = ui.edit = null; ui.messageQuery = '';
            }
            if (change?.type === 'connection') {
                syncConnectionStatus();
                if (change.reconnected) toast('Соединение восстановлено');
                if (!store.offline) hydrateImages();
                return;
            }
            if (!ui.stale && !store.offline) ui.saveError = null;
            if (toastKind === 'error' && !online()) { $('toast').hidden = true; clearTimeout(toastTimer); }
            if (change?.type === 'draft') { renderRooms(); saved(); } else render();
        });
        store.onExternal(()=>{ui.stale=true;ui.saveError='История изменена в другой вкладке. Обновите страницу перед продолжением.';saved();resizeInput();});
        await store.select(ui.room);
        $('app').setAttribute('aria-busy', 'false');
        if (!online() || !isMobileLayout()) $('app').classList.add('chat-open');
        store.setVisibleRoom(isMobileChatList() ? null : ui.room);
        globalThis.NotChatI18n?.applyDom?.(document);
        render(); renderMessages(true);
        if (features) run(features.openNotification);
    }
    window['__ncBack'] = function () {
        if ($('pin-dialog')?.open || $('service-status-dialog')?.open) return false;
        if (document.fullscreenElement) {
            document.exitFullscreen().catch(() => {});
            return true;
        }
        const attachMenu = $('attach-menu');
        if (($('message-menu') && !$('message-menu').hidden) || (attachMenu && !attachMenu.hidden)) {
            hideMenu();
            if (attachMenu) attachMenu.hidden = true;
            return true;
        }
        const openDlg = Array.from(document.querySelectorAll('dialog[open]')).at(-1);
        if (openDlg) {
            if (openDlg.id === 'backup-dialog' && backupBusy) return true;
            const backBtn = openDlg.querySelector('[data-back]');
            if (backBtn) {
                backBtn.click();
                return true;
            }
            if (openDlg.id === 'photo-dialog') photoToken++;
            openDlg.close();
            const prevId = dialogHistory.pop();
            if (prevId) {
                if (prevId === 'settings-dialog') showSettings();
                else openDialog(prevId, false);
            }
            return true;
        }
        if ($('message-search-wrap') && !$('message-search-wrap').hidden) {
            actions['close-search']();
            return true;
        }
        if ($('app')?.classList.contains('chat-open')) {
            actions.back();
            return true;
        }
        if ($('chat-search')?.value) {
            ui.query = '';
            $('chat-search').value = '';
            renderRooms();
            return true;
        }
        if (ui.filter !== 'all') {
            ui.filter = 'all';
            renderRooms();
            return true;
        }
        return false;
    };
    let bootRetryTimer = null;
    function startBoot() {
        clearTimeout(bootRetryTimer);
        boot().catch(error => {
            const isTransientNetwork = Boolean(globalThis.NotChatNetwork) && (!error?.status || error.status >= 500 || error.name === 'TypeError' || error.name === 'AbortError' || error.name === 'TimeoutError');
            if (isTransientNetwork) {
                let ov = $('boot-connecting');
                if (!ov) {
                    ov = document.createElement('div');
                    ov.id = 'boot-connecting';
                    ov.className = 'boot-connecting';
                    const label = (globalThis.NotChatI18n?.lang?.() === 'en') ? 'Connecting…' : 'Соединение…';
                    ov.innerHTML = `<span class="conn-spinner" aria-hidden="true"></span><span>${label}</span>`;
                    document.body.append(ov);
                }
                const retryNow = () => {
                    window.removeEventListener('online', retryNow);
                    clearTimeout(bootRetryTimer);
                    startBoot();
                };
                window.addEventListener('online', retryNow, { once: true });
                bootRetryTimer = setTimeout(retryNow, 2500);
                return;
            }
            $('boot-connecting')?.remove();
            composerResize.disconnect();timeline.dispose();store?.close?.();ui.room=null;
            const app = $('app');
            app.removeAttribute('aria-busy');
            app.innerHTML = `<div class="fatal"><div role="alert"><h1>Не удалось открыть NotChat</h1><p>${escape(error.message)}</p>${globalThis.NotChatNetwork ? '' : '<p>Разрешите локальное хранение данных для этой страницы.</p>'}</div><button class="primary-button" id="retry-start" type="button">Попробовать снова</button></div>`;
            const retry = $('retry-start');
            retry.addEventListener('click', () => location.reload());
            retry.focus();
        });
    }
    startBoot();
})();
