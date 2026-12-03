(function () {
    'use strict';
    // Pure-JS ISO/IEC 18004 QR Code encoder (Versions 1..6, Byte mode, ECC Level M)
    const VERSIONS = [
        null,
        { size: 21, total: 26, data: 16, ecc: 10, blocks: [1, 16, 0, 0], align: [] },
        { size: 25, total: 44, data: 28, ecc: 16, blocks: [1, 28, 0, 0], align: [6, 18] },
        { size: 29, total: 70, data: 44, ecc: 26, blocks: [1, 44, 0, 0], align: [6, 22] },
        { size: 33, total: 100, data: 64, ecc: 18, blocks: [2, 32, 0, 0], align: [6, 26] },
        { size: 37, total: 134, data: 86, ecc: 24, blocks: [2, 43, 0, 0], align: [6, 30] },
        { size: 41, total: 172, data: 108, ecc: 16, blocks: [4, 27, 0, 0], align: [6, 34] }
    ];

    const GF_EXP = new Uint8Array(512);
    const GF_LOG = new Uint8Array(256);
    {
        let x = 1;
        for (let i = 0; i < 255; i++) {
            GF_EXP[i] = x;
            GF_LOG[x] = i;
            x <<= 1;
            if (x & 0x100) x ^= 0x11d;
        }
        for (let i = 255; i < 512; i++) GF_EXP[i] = GF_EXP[i - 255];
    }
    const gfMul = (a, b) => (a && b) ? GF_EXP[GF_LOG[a] + GF_LOG[b]] : 0;

    function rsDivisor(degree) {
        let poly = [1];
        for (let i = 0; i < degree; i++) {
            const next = new Array(poly.length + 1).fill(0);
            const root = GF_EXP[i];
            for (let j = 0; j < poly.length; j++) {
                next[j] ^= poly[j];
                next[j + 1] ^= gfMul(poly[j], root);
            }
            poly = next;
        }
        return poly;
    }

    function rsRemainder(data, eccLen) {
        const div = rsDivisor(eccLen);
        const rem = new Uint8Array(eccLen);
        for (const byte of data) {
            const factor = byte ^ rem[0];
            rem.copyWithin(0, 1);
            rem[eccLen - 1] = 0;
            for (let j = 0; j < eccLen; j++) rem[j] ^= gfMul(div[j + 1], factor);
        }
        return rem;
    }

    function encodeBits(bytes, ver) {
        const v = VERSIONS[ver];
        const bits = [];
        const pushBits = (val, len) => { for (let i = len - 1; i >= 0; i--) bits.push((val >>> i) & 1); };
        pushBits(0b0100, 4); // Byte mode
        pushBits(bytes.length, 8);
        for (const b of bytes) pushBits(b, 8);
        const cap = v.data * 8;
        pushBits(0, Math.min(4, cap - bits.length));
        while (bits.length % 8 !== 0) bits.push(0);
        let pad = 0;
        while (bits.length < cap) {
            pushBits(pad % 2 === 0 ? 0xEC : 0x11, 8);
            pad++;
        }
        const codewords = new Uint8Array(v.data);
        for (let i = 0; i < v.data; i++) {
            let val = 0;
            for (let b = 0; b < 8; b++) val = (val << 1) | bits[i * 8 + b];
            codewords[i] = val;
        }
        const [numBlocks, dataPerBlock] = v.blocks;
        const dataBlocks = [], eccBlocks = [];
        let offset = 0;
        for (let b = 0; b < numBlocks; b++) {
            const chunk = codewords.slice(offset, offset + dataPerBlock);
            offset += dataPerBlock;
            dataBlocks.push(chunk);
            eccBlocks.push(rsRemainder(chunk, v.ecc));
        }
        const interleaved = [];
        for (let i = 0; i < dataPerBlock; i++) for (let b = 0; b < numBlocks; b++) interleaved.push(dataBlocks[b][i]);
        for (let i = 0; i < v.ecc; i++) for (let b = 0; b < numBlocks; b++) interleaved.push(eccBlocks[b][i]);
        return interleaved;
    }

    function buildMatrix(text) {
        const bytes = new TextEncoder().encode(String(text));
        let ver = 0;
        for (let v = 1; v < VERSIONS.length; v++) {
            if (bytes.length + 2 <= VERSIONS[v].data) { ver = v; break; }
        }
        if (!ver) throw new Error('Ссылка слишком длинная для QR-кода');
        const spec = VERSIONS[ver], n = spec.size;
        const grid = Array.from({ length: n }, () => new Int8Array(n));
        const fixed = Array.from({ length: n }, () => new Uint8Array(n));

        const setFixed = (r, c, dark) => {
            if (r < 0 || c < 0 || r >= n || c >= n) return;
            grid[r][c] = dark ? 1 : 0;
            fixed[r][c] = 1;
        };

        const placeFinder = (tr, tc) => {
            for (let dr = -1; dr <= 7; dr++) {
                for (let dc = -1; dc <= 7; dc++) {
                    const r = tr + dr, c = tc + dc;
                    if (r < 0 || c < 0 || r >= n || c >= n) continue;
                    const inOuter = dr >= 0 && dr <= 6 && dc >= 0 && dc <= 6;
                    const dark = inOuter && (dr === 0 || dr === 6 || dc === 0 || dc === 6 || (dr >= 2 && dr <= 4 && dc >= 2 && dc <= 4));
                    setFixed(r, c, dark);
                }
            }
        };
        placeFinder(0, 0);
        placeFinder(0, n - 7);
        placeFinder(n - 7, 0);

        for (let i = 8; i < n - 8; i++) {
            setFixed(6, i, i % 2 === 0);
            setFixed(i, 6, i % 2 === 0);
        }
        for (const r of spec.align) {
            for (const c of spec.align) {
                if (fixed[r][c]) continue;
                for (let dr = -2; dr <= 2; dr++) {
                    for (let dc = -2; dc <= 2; dc++) {
                        setFixed(r + dr, c + dc, Math.max(Math.abs(dr), Math.abs(dc)) !== 1);
                    }
                }
            }
        }
        setFixed(n - 8, 8, true);

        // Reserve format areas
        for (let i = 0; i < 9; i++) {
            if (i !== 6) { fixed[8][i] = 1; fixed[i][8] = 1; }
        }
        for (let i = 0; i < 8; i++) fixed[8][n - 1 - i] = 1;
        for (let i = 0; i < 7; i++) fixed[n - 1 - i][8] = 1;

        const codewords = encodeBits(bytes, ver);
        const bitStream = [];
        for (const byte of codewords) for (let b = 7; b >= 0; b--) bitStream.push((byte >>> b) & 1);

        let bitIdx = 0, dir = -1;
        for (let col = n - 1; col > 0; col -= 2) {
            if (col === 6) col--;
            for (let step = 0; step < n; step++) {
                const row = dir < 0 ? n - 1 - step : step;
                for (let k = 0; k < 2; k++) {
                    const c = col - k;
                    if (!fixed[row][c]) {
                        grid[row][c] = bitIdx < bitStream.length ? bitStream[bitIdx++] : 0;
                    }
                }
            }
            dir = -dir;
        }

        const maskFn = (mask, r, c) => {
            switch (mask) {
                case 0: return (r + c) % 2 === 0;
                case 1: return r % 2 === 0;
                case 2: return c % 3 === 0;
                case 3: return (r + c) % 3 === 0;
                case 4: return (Math.floor(r / 2) + Math.floor(c / 3)) % 2 === 0;
                case 5: return ((r * c) % 2) + ((r * c) % 3) === 0;
                case 6: return (((r * c) % 2) + ((r * c) % 3)) % 2 === 0;
                default: return (((r + c) % 2) + ((r * c) % 3)) % 2 === 0;
            }
        };

        const applyFormat = (g, mask) => {
            const data = (0b00 << 3) | mask; // ECC M = 00
            let rem = data << 10;
            for (let i = 4; i >= 0; i--) if ((rem >>> (i + 10)) & 1) rem ^= 0x537 << i;
            const fmt = ((data << 10) | rem) ^ 0x5412;
            const bit = i => (fmt >>> i) & 1;
            for (let i = 0; i <= 5; i++) g[8][i] = bit(14 - i);
            g[8][7] = bit(8);
            g[8][8] = bit(7);
            g[7][8] = bit(6);
            for (let i = 9; i <= 14; i++) g[14 - i][8] = bit(14 - i);
            for (let i = 0; i < 8; i++) g[8][n - 1 - i] = bit(i);
            for (let i = 0; i < 7; i++) g[n - 1 - i][8] = bit(14 - i);
        };

        const penalty = g => {
            let score = 0;
            for (let r = 0; r < n; r++) {
                let runR = 1, runC = 1;
                for (let c = 1; c < n; c++) {
                    if (g[r][c] === g[r][c - 1]) runR++; else { if (runR >= 5) score += 3 + (runR - 5); runR = 1; }
                    if (g[c][r] === g[c - 1][r]) runC++; else { if (runC >= 5) score += 3 + (runC - 5); runC = 1; }
                }
                if (runR >= 5) score += 3 + (runR - 5);
                if (runC >= 5) score += 3 + (runC - 5);
            }
            for (let r = 0; r < n - 1; r++) {
                for (let c = 0; c < n - 1; c++) {
                    const v = g[r][c];
                    if (v === g[r + 1][c] && v === g[r][c + 1] && v === g[r + 1][c + 1]) score += 3;
                }
            }
            return score;
        };

        let best = null, bestScore = Infinity;
        for (let m = 0; m < 8; m++) {
            const candidate = grid.map((row, r) => row.map((v, c) => fixed[r][c] ? v : (maskFn(m, r, c) ? v ^ 1 : v)));
            applyFormat(candidate, m);
            const sc = penalty(candidate);
            if (sc < bestScore) { bestScore = sc; best = candidate; }
        }
        return best.map(row => Array.from(row));
    }

    function svg(text, { size = 220, fg = '#111111', bg = '#ffffff', pad = 3 } = {}) {
        const m = buildMatrix(text);
        const n = m.length;
        const dim = n + pad * 2;
        const dots = [];
        for (let r = 0; r < n; r++) {
            for (let c = 0; c < n; c++) {
                if (!m[r][c]) continue;
                dots.push(`<rect x="${c + pad}" y="${r + pad}" width="1" height="1" rx="0.28"/>`);
            }
        }
        return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${dim} ${dim}" width="${size}" height="${size}" role="img" aria-label="QR-код">` +
            `<rect width="${dim}" height="${dim}" rx="1.6" fill="${bg}"/>` +
            `<g fill="${fg}">${dots.join('')}</g></svg>`;
    }

    function toPngBlob(text, px = 512) {
        const m = buildMatrix(text);
        const n = m.length, pad = 3, dim = n + pad * 2;
        const canvas = document.createElement('canvas');
        canvas.width = px;
        canvas.height = px;
        const ctx = canvas.getContext('2d');
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(0, 0, px, px);
        const cell = px / dim;
        ctx.fillStyle = '#111111';
        for (let r = 0; r < n; r++) {
            for (let c = 0; c < n; c++) {
                if (m[r][c]) ctx.fillRect(Math.floor((c + pad) * cell), Math.floor((r + pad) * cell), Math.ceil(cell), Math.ceil(cell));
            }
        }
        return new Promise((resolve, reject) => canvas.toBlob(b => b ? resolve(b) : reject(new Error('Не удалось создать PNG')), 'image/png'));
    }

    globalThis.NotChatQR = { matrix: buildMatrix, svg, toPngBlob };
})();
