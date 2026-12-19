// Draws every profile card twice (light and dark) into profile/cards/ and writes README.md.
// Edit profile/config.json to change anything. Everything else is generated.
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';
import * as si from 'simple-icons';
import subsetFont from 'subset-font';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const cfg = JSON.parse(fs.readFileSync(path.join(ROOT, 'profile/config.json'), 'utf8'));
const OUT = path.join(ROOT, 'profile/cards');
fs.mkdirSync(OUT, { recursive: true });

/* ------------------------------------------------------------------ */
/* Theme: five square shades from empty to full, rust accent #b7410e   */
/* ------------------------------------------------------------------ */
const THEMES = {
  light: {
    card: '#FBF3EC', border: '#EBD5C5', text: '#2A140B', muted: '#85685A',
    sq: ['#F1E2DA', '#F2C7A6', '#E08E5B', '#B7410E', '#6E2507'],
    ink: '#B7410E', nameLevel: 3, glint: '#FFFFFF', blank: '#F1E2DA',
  },
  dark: {
    card: '#020101', border: '#2E1B12', text: '#F7ECE4', muted: '#A89187',
    sq: ['#1C0F0A', '#4B1E0C', '#80310A', '#B7410E', '#F0763A'],
    ink: '#F0763A', nameLevel: 4, glint: '#FFE3D0', blank: '#0A0605',
  },
};

const hex2rgb = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));
const rgb2hex = (a) => '#' + a.map((v) => Math.round(v).toString(16).padStart(2, '0')).join('');
const mix = (a, b, t) => { const A = hex2rgb(a); const B = hex2rgb(b); return rgb2hex(A.map((v, i) => v + (B[i] - v) * t)); };
// n shades running from the first visible shade to the strongest one
const shades = (sq, n) => Array.from({ length: n }, (_, i) => {
  const p = (i / (n - 1)) * 3; const k = Math.min(2, Math.floor(p));
  return mix(sq[1 + k], sq[2 + k], p - k);
});

/* ------------------------------------------------------------------ */
/* Small helpers                                                       */
/* ------------------------------------------------------------------ */
const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const sha = (s) => crypto.createHash('sha1').update(String(s)).digest('hex');
const n1 = (n) => Math.round(n * 10) / 10;
function rng(seed) {
  let a = parseInt(sha(seed).slice(0, 8), 16) >>> 0;
  return () => {
    a |= 0; a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
function wrap(str, maxChars) {
  const lines = []; let cur = '';
  for (const w of String(str).split(/\s+/)) {
    if ((cur + ' ' + w).trim().length > maxChars) { lines.push(cur); cur = w; } else cur = (cur + ' ' + w).trim();
  }
  if (cur) lines.push(cur);
  return lines;
}
const fmtDate = (d, withYear = true) => new Date(d + 'T00:00:00Z').toLocaleDateString('en-US', { month: 'short', day: 'numeric', ...(withYear ? { year: 'numeric' } : {}), timeZone: 'UTC' });
const fmtRange = (a, b) => (a === b ? fmtDate(a) : `${fmtDate(a, false)} - ${fmtDate(b)}`);
const fmtNum = (n) => Number(n).toLocaleString('en-US');

/* ------------------------------------------------------------------ */
/* Fonts: embedded per card, cut down to only the letters it uses      */
/* ------------------------------------------------------------------ */
const FONTS = {
  head: { file: 'node_modules/@fontsource/syne/files/syne-latin-800-normal.woff2', family: 'PSHead', fallback: "'Syne', sans-serif", weight: 800 },
  mono: { file: 'node_modules/@fontsource/dm-mono/files/dm-mono-latin-400-normal.woff2', family: 'PSMono', fallback: "'DM Mono', monospace", weight: 400 },
  monoB: { file: 'node_modules/@fontsource/dm-mono/files/dm-mono-latin-500-normal.woff2', family: 'PSMonoB', fallback: "'DM Mono', monospace", weight: 500 },
};
const fontBuf = Object.fromEntries(Object.entries(FONTS).map(([k, f]) => [k, fs.readFileSync(path.join(ROOT, f.file))]));
const subsetCache = new Map();
async function fontCss(chars) {
  let css = '';
  for (const [key, set] of Object.entries(chars)) {
    if (!set.size) continue;
    const text = [...set].sort().join('');
    const ck = key + text;
    if (!subsetCache.has(ck)) subsetCache.set(ck, (await subsetFont(fontBuf[key], text, { targetFormat: 'woff2' })).toString('base64'));
    css += `@font-face{font-family:${FONTS[key].family};font-weight:${FONTS[key].weight};src:url(data:font/woff2;base64,${subsetCache.get(ck)}) format('woff2')}`;
  }
  return css;
}

/* ------------------------------------------------------------------ */
/* Animation: every card loops build, hold, clear, build again         */
/* ------------------------------------------------------------------ */
const CLEAR_AT = 88; // percent of the loop where the card starts to clear
function keyframes(kind, name, delay, dur, T) {
  const pa = Math.min(70, (delay / T) * 100);
  const p = (x) => Math.round(x * 1000) / 1000;
  const c0 = CLEAR_AT; const c1 = CLEAR_AT + 5;
  switch (kind) {
    case 'pop':
      return `@keyframes ${name}{0%,${p(pa)}%{opacity:0;transform:scale(.2)}${p(pa + 3)}%{opacity:1;transform:scale(1.16)}${p(pa + 5)}%,${c0}%{opacity:1;transform:scale(1)}${c1}%,100%{opacity:0;transform:scale(.2)}}`;
    case 'drop':
      return `@keyframes ${name}{0%,${p(pa)}%{opacity:0;transform:translateY(-70px)}${p(pa + 4)}%,${c0}%{opacity:1;transform:translateY(0)}${c1}%,100%{opacity:0;transform:translateY(0)}}`;
    case 'flip':
      return `@keyframes ${name}{0%,${p(pa)}%{opacity:0;transform:scaleX(0)}${p(pa + 4)}%,${c0}%{opacity:1;transform:scaleX(1)}${c1}%,100%{opacity:0;transform:scaleX(0)}}`;
    case 'grow':
      return `@keyframes ${name}{0%,${p(pa)}%{transform:scaleY(0)}${p(pa + (dur / T) * 100)}%,${c0}%{transform:scaleY(1)}${c1}%,100%{transform:scaleY(0)}}`;
    case 'lit':
      return `@keyframes ${name}{0%,${p(pa)}%{opacity:0}${p(pa + 2)}%,${c0}%{opacity:1}${c1}%,100%{opacity:0}}`;
    case 'glint':
      return `@keyframes ${name}{0%,${p(pa)}%{opacity:0}${p(pa + 1.6)}%{opacity:.55}${p(pa + 4)}%,100%{opacity:0}}`;
    case 'reveal': {
      const steps = Math.max(1, Math.round(dur * 14));
      return `@keyframes ${name}{0%,${p(pa)}%{transform:scaleX(1);animation-timing-function:steps(${steps})}${p(pa + (dur / T) * 100)}%,${c0}%{transform:scaleX(0)}${c1}%,100%{transform:scaleX(1)}}`;
    }
    default: throw new Error('unknown animation ' + kind);
  }
}

class Card {
  constructor(id, w, h, theme, T, label) {
    Object.assign(this, { id, w, h, theme, T, label, t: THEMES[theme], body: [], kf: new Map() });
    this.chars = { head: new Set(), mono: new Set(), monoB: new Set() };
  }
  add(s) { this.body.push(s); }
  anim(kind, delay, dur = 0) {
    const d = Math.max(0, Math.min(delay, this.T * 0.7));
    const name = `${kind[0]}${kind[1]}${Math.round(d * 20)}${dur ? 'd' + Math.round(dur * 20) : ''}`;
    if (!this.kf.has(name)) this.kf.set(name, keyframes(kind, name, d, dur, this.T));
    return `a ${name}${kind === 'grow' ? ' go' : ''}${kind === 'reveal' ? ' rv' : ''}${kind === 'glint' ? ' gl' : ''}`;
  }
  text(x, y, str, o = {}) {
    const { font = 'mono', size = 14, fill = this.t.text, anchor = 'start', cls = '' } = o;
    for (const ch of String(str)) this.chars[font].add(ch);
    const f = FONTS[font];
    return `<text x="${n1(x)}" y="${n1(y)}" font-family="${f.family}, ${f.fallback}" font-weight="${f.weight}" font-size="${size}" fill="${fill}"${anchor !== 'start' ? ` text-anchor="${anchor}"` : ''}${cls ? ` class="${cls}"` : ''}>${esc(str)}</text>`;
  }
  // terminal-style heading line, e.g.  $ ls ./stack
  prompt(x, y, cmd, delay = 0.05) {
    return `<g class="${this.anim('lit', delay)}">${this.text(x, y, '$', { font: 'monoB', size: 14, fill: this.t.ink })}${this.text(x + 16, y, cmd, { font: 'monoB', size: 14, fill: this.t.muted })}</g>`;
  }
  sampleTag(delay = 0.05) {
    return `<g class="${this.anim('lit', delay)}">${this.text(this.w - 28, 38, 'Sample data', { font: 'mono', size: 12, fill: this.t.muted, anchor: 'end' })}</g>`;
  }
  square(x, y, s, fill, r = 2.2, extra = '') {
    return `<rect x="${n1(x)}" y="${n1(y)}" width="${n1(s)}" height="${n1(s)}" rx="${r}" fill="${fill}"${extra}/>`;
  }
  async svg() {
    const { w, h, t } = this;
    const css =
      (await fontCss(this.chars)) +
      `.a{animation-duration:${this.T}s;animation-iteration-count:infinite;animation-timing-function:ease-out;transform-box:fill-box;transform-origin:center}` +
      '.go{transform-origin:50% 0}.rv{transform-origin:100% 50%;transform:scaleX(0)}.gl{opacity:0}' +
      [...this.kf.entries()].map(([name, k]) => `${k}.${name}{animation-name:${name}}`).join('') +
      '@media (prefers-reduced-motion:reduce){.a{animation:none!important}}';
    return `<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}" role="img" aria-label="${esc(this.label)}"><title>${esc(this.label)}</title><style>${css}</style><rect x="1" y="1" width="${w - 2}" height="${h - 2}" rx="16" fill="${t.card}" stroke="${t.border}" stroke-width="2"/>${this.body.join('')}</svg>`;
  }
}

/* ------------------------------------------------------------------ */
/* Icons: simple-icons logos, with simple line icons as a fallback     */
/* ------------------------------------------------------------------ */
const LINE = {
  chat: '<path d="M4 5h16v11H10l-5 4v-4H4z"/><path d="M8 9.5h8M8 12.5h5"/>',
  canva: '<path d="M18.2 7A8.2 8.2 0 1 0 18.2 17"/><circle cx="12" cy="12" r="1.2"/>',
  linkedin: '<rect x="3.5" y="3.5" width="17" height="17" rx="3"/><path d="M8 10.5V16M8 7.8v.01M12 16v-5.5M12 13a2.8 2.8 0 0 1 5.6 0V16"/>',
  globe: '<circle cx="12" cy="12" r="8.5"/><path d="M3.5 12h17M12 3.5c2.5 2.6 3.6 5.4 3.6 8.5s-1.1 5.9-3.6 8.5c-2.5-2.6-3.6-5.4-3.6-8.5S9.5 6.1 12 3.5z"/>',
  mail: '<rect x="3" y="5.5" width="18" height="13" rx="2.5"/><path d="M3.5 7.5l8.5 6 8.5-6"/>',
  dot: '<rect x="6" y="6" width="12" height="12" rx="2"/>',
};
function icon(name, x, y, size, color) {
  const s = size / 24;
  if (name.startsWith('si') && si[name]) return `<path transform="translate(${n1(x)} ${n1(y)}) scale(${n1(s * 100) / 100})" fill="${color}" d="${si[name].path}"/>`;
  return `<g transform="translate(${n1(x)} ${n1(y)}) scale(${n1(s * 100) / 100})" fill="none" stroke="${color}" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round">${LINE[name] || LINE.dot}</g>`;
}

/* ------------------------------------------------------------------ */
/* Data: real numbers when fetched, labelled sample data otherwise     */
/* ------------------------------------------------------------------ */
const levelOf = (n) => (n <= 0 ? 0 : n <= 2 ? 1 : n <= 5 ? 2 : n <= 9 ? 3 : 4);
function sampleData() {
  const r = rng('sample-data');
  const end = new Date(); end.setUTCHours(0, 0, 0, 0);
  const days = [];
  for (let i = 364; i >= 0; i--) {
    const d = new Date(end.getTime() - i * 864e5);
    const count = r() < 0.5 ? 0 : Math.floor(r() * r() * 12);
    days.push({ date: d.toISOString().slice(0, 10), count, level: levelOf(count) });
  }
  return {
    calendar: { total: days.reduce((a, d) => a + d.count, 0), days },
    stats: { commits: 212, prs: 9, issues: 4, stars: 3, repos: 11 },
    languages: [{ name: 'JavaScript', size: 52 }, { name: 'HTML', size: 22 }, { name: 'Python', size: 14 }, { name: 'CSS', size: 8 }, { name: 'Java', size: 4 }],
  };
}
function loadData() {
  const sample = sampleData();
  let live = null;
  const p = path.join(ROOT, 'profile/data/github.json');
  if (fs.existsSync(p)) { try { live = JSON.parse(fs.readFileSync(p, 'utf8')); } catch { live = null; } }
  const hasStats = live && ['commits', 'prs', 'issues', 'stars', 'repos'].every((k) => Number.isFinite(live[k]));
  return {
    calendar: { ...(live?.calendar?.days?.length ? live.calendar : sample.calendar), sample: !live?.calendar?.days?.length },
    stats: { v: hasStats ? { commits: live.commits, prs: live.prs, issues: live.issues, stars: live.stars, repos: live.repos } : sample.stats, sample: !hasStats },
    languages: { list: live?.languages?.length ? live.languages : sample.languages, sample: !live?.languages?.length },
  };
}
function computeStreaks(days) {
  let best = { len: 0, start: 0, end: -1 }; let cur = 0; let curStart = 0;
  days.forEach((d, i) => {
    if (d.count > 0) { if (cur === 0) curStart = i; cur++; if (cur > best.len) best = { len: cur, start: curStart, end: i }; } else cur = 0;
  });
  let k = days.length - 1; if (k >= 0 && days[k].count === 0) k--;
  let curLen = 0; const curEnd = k;
  while (k >= 0 && days[k].count > 0) { curLen++; k--; }
  return { best, current: { len: curLen, start: curEnd - curLen + 1, end: curEnd } };
}

/* ------------------------------------------------------------------ */
/* Photo and screenshots redrawn as grids of squares                   */
/* ------------------------------------------------------------------ */
async function loadGrid(file, cols, rows, crop) {
  let img = sharp(file).ensureAlpha();
  if (crop) img = img.extract({ left: crop.left, top: crop.top, width: crop.size, height: crop.size });
  const { data } = await img.resize(cols, rows, { fit: 'cover', position: 'centre', kernel: 'lanczos3' }).raw().toBuffer({ resolveWithObject: true });
  const px = [];
  for (let i = 0; i < cols * rows; i++) {
    const [r, g, b, a] = [data[i * 4], data[i * 4 + 1], data[i * 4 + 2], data[i * 4 + 3]];
    px.push({ L: (0.2126 * r + 0.7152 * g + 0.0722 * b) / 255, solid: a > 110 });
  }
  const vals = px.filter((p) => p.solid).map((p) => p.L).sort((a, b) => a - b);
  const lo = vals[Math.floor(vals.length * 0.04)] ?? 0; const hi = vals[Math.floor(vals.length * 0.96)] ?? 1;
  return px.map((p) => (p.solid ? Math.min(1, Math.max(0, (p.L - lo) / Math.max(0.01, hi - lo))) : null));
}
function noiseGrid(seed, cols, rows) {
  const r = rng(seed); const gx = 9; const gy = 4;
  const g = Array.from({ length: gy + 1 }, () => Array.from({ length: gx + 1 }, () => r()));
  const sm = (t) => t * t * (3 - 2 * t);
  const out = [];
  for (let y = 0; y < rows; y++) for (let x = 0; x < cols; x++) {
    const fx = (x / (cols - 1)) * gx; const fy = (y / (rows - 1)) * gy;
    const x0 = Math.floor(fx); const y0 = Math.floor(fy); const tx = sm(fx - x0); const ty = sm(fy - y0);
    const x1 = Math.min(gx, x0 + 1); const y1 = Math.min(gy, y0 + 1);
    const v = (g[y0][x0] * (1 - tx) + g[y0][x1] * tx) * (1 - ty) + (g[y1][x0] * (1 - tx) + g[y1][x1] * tx) * ty;
    out.push(Math.min(1, Math.max(0, v * 0.8 + (1 - (x / cols) * 0.6 - (y / rows) * 0.4) * 0.28)));
  }
  return out;
}

/* ---------- 5x7 pixel font for the header name ---------- */
const GLYPHS = {
  A: ['.###.', '#...#', '#...#', '#####', '#...#', '#...#', '#...#'], B: ['####.', '#...#', '#...#', '####.', '#...#', '#...#', '####.'],
  C: ['.####', '#....', '#....', '#....', '#....', '#....', '.####'], D: ['####.', '#...#', '#...#', '#...#', '#...#', '#...#', '####.'],
  E: ['#####', '#....', '#....', '####.', '#....', '#....', '#####'], F: ['#####', '#....', '#....', '####.', '#....', '#....', '#....'],
  G: ['.####', '#....', '#....', '#..##', '#...#', '#...#', '.###.'], H: ['#...#', '#...#', '#...#', '#####', '#...#', '#...#', '#...#'],
  I: ['#####', '..#..', '..#..', '..#..', '..#..', '..#..', '#####'], J: ['..###', '...#.', '...#.', '...#.', '...#.', '#..#.', '.##..'],
  K: ['#...#', '#..#.', '#.#..', '##...', '#.#..', '#..#.', '#...#'], L: ['#....', '#....', '#....', '#....', '#....', '#....', '#####'],
  M: ['#...#', '##.##', '#.#.#', '#.#.#', '#...#', '#...#', '#...#'], N: ['#...#', '##..#', '#.#.#', '#..##', '#...#', '#...#', '#...#'],
  O: ['.###.', '#...#', '#...#', '#...#', '#...#', '#...#', '.###.'], P: ['####.', '#...#', '#...#', '####.', '#....', '#....', '#....'],
  Q: ['.###.', '#...#', '#...#', '#...#', '#.#.#', '#..#.', '.##.#'], R: ['####.', '#...#', '#...#', '####.', '#.#..', '#..#.', '#...#'],
  S: ['.####', '#....', '#....', '.###.', '....#', '....#', '####.'], T: ['#####', '..#..', '..#..', '..#..', '..#..', '..#..', '..#..'],
  U: ['#...#', '#...#', '#...#', '#...#', '#...#', '#...#', '.###.'], V: ['#...#', '#...#', '#...#', '#...#', '#...#', '.#.#.', '..#..'],
  W: ['#...#', '#...#', '#...#', '#.#.#', '#.#.#', '##.##', '#...#'], X: ['#...#', '#...#', '.#.#.', '..#..', '.#.#.', '#...#', '#...#'],
  Y: ['#...#', '#...#', '.#.#.', '..#..', '..#..', '..#..', '..#..'], Z: ['#####', '....#', '...#.', '..#..', '.#...', '#....', '#####'],
  0: ['.###.', '#...#', '#..##', '#.#.#', '##..#', '#...#', '.###.'], 1: ['..#..', '.##..', '..#..', '..#..', '..#..', '..#..', '.###.'],
  2: ['.###.', '#...#', '....#', '...#.', '..#..', '.#...', '#####'], 3: ['####.', '....#', '....#', '.###.', '....#', '....#', '####.'],
  4: ['...#.', '..##.', '.#.#.', '#..#.', '#####', '...#.', '...#.'], 5: ['#####', '#....', '####.', '....#', '....#', '#...#', '.###.'],
  6: ['.###.', '#....', '#....', '####.', '#...#', '#...#', '.###.'], 7: ['#####', '....#', '...#.', '..#..', '.#...', '.#...', '.#...'],
  8: ['.###.', '#...#', '#...#', '.###.', '#...#', '#...#', '.###.'], 9: ['.###.', '#...#', '#...#', '.####', '....#', '....#', '.###.'],
  ' ': ['.....', '.....', '.....', '.....', '.....', '.....', '.....'], '.': ['.....', '.....', '.....', '.....', '.....', '..##.', '..##.'],
  '-': ['.....', '.....', '.....', '#####', '.....', '.....', '.....'],
};
function nameCells(name) {
  const letters = [...String(name).toUpperCase().slice(0, 8)];
  const cells = [];
  letters.forEach((ch, li) => {
    const g = GLYPHS[ch] || GLYPHS[' '];
    g.forEach((row, y) => [...row].forEach((c, x) => { if (c === '#') cells.push({ x: li * 6 + x, y }); }));
  });
  return { cells, cols: Math.max(1, letters.length * 6 - 1) };
}

/* ================================================================== */
/* The cards                                                           */
/* ================================================================== */
const pad = 40;

function drawHeader(c, ctx) {
  const t = c.t; const sh = shades(t.sq, 7);
  // --- photo redrawn as a 40x40 grid of rounded squares
  const P = 9; const x0 = 36; const y0 = 30; const groups = new Map(); const empties = [];
  for (let gy = 0; gy < 40; gy++) for (let gx = 0; gx < 40; gx++) {
    const v = ctx.photo ? ctx.photo[gy * 40 + gx] : null; const x = x0 + gx * P; const y = y0 + gy * P;
    if (v === null) { empties.push(c.square(x, y, 8, t.sq[0], 1.8)); continue; }
    const tt = c.theme === 'dark' ? v : 1 - v; // shades flip between light and dark so it always reads as a face
    const idx = Math.max(0, Math.min(6, Math.round(Math.pow(tt, 0.95) * 6)));
    const d = gx + gy; if (!groups.has(d)) groups.set(d, []);
    groups.get(d).push(c.square(x, y, 8, sh[idx], 1.8));
  }
  c.add(`<g>${empties.join('')}</g>`);
  for (const [d, arr] of [...groups.entries()].sort((a, b) => a[0] - b[0])) c.add(`<g class="${c.anim('lit', 0.1 + d * 0.02)}">${arr.join('')}</g>`);

  // --- name on a grid that starts as a random contribution graph
  const nm = nameCells(cfg.shortName); const regionW = 806; const regionH = 234;
  const pitch = Math.min(26, Math.floor(regionW / (nm.cols + 6)));
  const cols = Math.floor(regionW / pitch); let rows = Math.floor(regionH / pitch); if (rows % 2 === 0) rows -= 1; rows = Math.max(9, rows);
  const offC = Math.floor((cols - nm.cols) / 2); const offR = Math.floor((rows - 7) / 2);
  const gx0 = 430; const gy0 = 34; const sz = pitch - 3;
  const nameSet = new Set(nm.cells.map((k) => `${k.x + offC},${k.y + offR}`));
  const staticSq = [];
  for (let gy = 0; gy < rows; gy++) for (let gx = 0; gx < cols; gx++) {
    if (nameSet.has(`${gx},${gy}`)) continue;
    staticSq.push(c.square(gx0 + gx * pitch, gy0 + gy * pitch, sz, t.blank, 3));
  }
  c.add(`<g>${staticSq.join('')}</g>`);
  const sweep = [];
  for (const k of nm.cells) {
    const gx = k.x + offC; const gy = k.y + offR; const x = gx0 + gx * pitch; const y = gy0 + gy * pitch;
    c.add(`<g class="${c.anim('pop', 1.7 + k.x * 0.13)}">${c.square(x, y, sz, t.sq[t.nameLevel], 3)}</g>`);
    sweep.push(`<g class="${c.anim('glint', 3.9 + k.x * 0.1)}">${c.square(x, y, sz, t.glint, 3)}</g>`);
  }
  c.add(sweep.join(''));

  // --- role, location, tagline
  c.add(`<g class="${c.anim('lit', 0.9)}">${c.text(gx0, 318, cfg.role, { font: 'head', size: 26 })}</g>`);
  c.add(`<g class="${c.anim('lit', 1.05)}">${c.text(gx0, 345, cfg.roleSub, { font: 'monoB', size: 16 })}</g>`);
  c.add(`<g class="${c.anim('lit', 1.2)}">${c.text(gx0, 371, `${cfg.location}  |  ${cfg.education}`, { size: 14, fill: t.muted })}</g>`);
  c.add(`<g class="${c.anim('lit', 1.35)}">${c.text(gx0, 396, `// ${cfg.tagline}`, { font: 'monoB', size: 14, fill: t.ink })}</g>`);
}

function drawAbout(c) {
  const t = c.t; const n = cfg.about.length; const rowH = 62; const gx = 64;
  c.add(c.prompt(pad, 44, 'git log --graph --oneline'));
  const ys = cfg.about.map((_, i) => 112 + i * rowH);
  c.add(`<rect x="${gx - 2}" y="${ys[0]}" width="4" height="${ys[n - 1] - ys[0]}" rx="2" fill="${t.ink}" class="${c.anim('grow', 0.4, n * 0.4)}"/>`);
  cfg.about.forEach((e, i) => {
    const y = ys[i]; const d = 0.4 + i * 0.4;
    const hash = sha(e.message).slice(0, 7);
    const m = e.message.match(/^([a-z]+:)\s*(.*)$/);
    c.add(`<g class="${c.anim('pop', d)}"><circle cx="${gx}" cy="${y}" r="9" fill="${t.card}" stroke="${t.ink}" stroke-width="3.5"/></g>`);
    let line = c.text(100, y + 5, hash, { font: 'monoB', size: 15, fill: t.ink });
    if (i === 0) line += c.text(176, y + 5, '(HEAD -> main)', { font: 'monoB', size: 15, fill: t.ink });
    if (m) {
      line += c.text(312, y + 5, m[1], { font: 'monoB', size: 15, fill: t.ink });
      line += c.text(312 + (m[1].length + 1) * 9, y + 5, m[2], { size: 15 });
    } else line += c.text(312, y + 5, e.message, { size: 15 });
    line += c.text(1240, y + 5, e.date, { size: 14, fill: t.muted, anchor: 'end' });
    c.add(`<g class="${c.anim('lit', d + 0.15)}">${line}</g>`);
  });
}

function drawStack(c) {
  const t = c.t; const items = cfg.stack.slice(0, 16); const rows = Math.ceil(items.length / 8);
  c.add(c.prompt(pad, 44, 'ls ./stack | wc -l'));
  c.add(`<g class="${c.anim('lit', 0.1)}">${c.text(1240, 44, `${items.length} tools`, { size: 13, fill: t.muted, anchor: 'end' })}</g>`);
  items.forEach((it, i) => {
    const col = i % 8; const row = Math.floor(i / 8); const x = pad + col * 152; const y = 76 + row * 152;
    const g = `<rect x="${x}" y="${y}" width="136" height="136" rx="14" fill="${t.sq[0]}" stroke="${t.border}" stroke-width="1.5"/>` +
      icon(it.icon, x + 45, y + 28, 46, t.ink) + c.text(x + 68, y + 112, it.name, { font: 'monoB', size: 13, anchor: 'middle' });
    c.add(`<g class="${c.anim('flip', 0.15 + i * 0.11)}">${g}</g>`);
  });
}

function drawStats(c, ctx) {
  const t = c.t; const v = ctx.data.stats.v;
  c.add(c.prompt(32, 44, 'git shortlog --summary'));
  if (ctx.data.stats.sample) c.add(c.sampleTag());
  const items = [['commits', v.commits], ['PRs', v.prs], ['issues', v.issues], ['stars', v.stars], ['repos', v.repos]];
  const maxV = Math.max(...items.map((i) => i[1]), 1); const MAXB = 12; const base = 276;
  const blocksFor = (n) => (n <= 0 ? 0 : Math.max(1, Math.round((Math.log10(n + 1) / Math.log10(maxV + 1)) * MAXB)));
  c.add(`<rect x="32" y="${base + 2}" width="566" height="3" rx="1.5" fill="${t.border}"/>`);
  items.forEach(([label, val], i) => {
    const cx = 32 + (566 / 5) * (i + 0.5); const nb = blocksFor(val);
    for (let j = 0; j < nb; j++) {
      const ratio = nb > 1 ? j / (nb - 1) : 1; const fill = j === nb - 1 ? t.sq[4] : mix(t.sq[1], t.sq[3], ratio);
      c.add(`<g class="${c.anim('drop', 0.2 + i * 0.2 + j * 0.06)}">${c.square(cx - 22, base - (j + 1) * 14, 44, fill, 2.5).replace('height="44"', 'height="11"')}</g>`);
    }
    c.add(`<g class="${c.anim('lit', 0.4 + i * 0.2 + nb * 0.06)}">${c.text(cx, base - nb * 14 - 9, fmtNum(val), { font: 'head', size: 22, anchor: 'middle' })}</g>`);
    c.add(c.text(cx, base + 26, label, { size: 13, fill: t.muted, anchor: 'middle' }));
  });
  c.add(c.text(32, 326, 'commits, PRs, issues: last 12 months. Height is log scale.', { size: 11, fill: t.muted }));
}

function allocate(list, parts) {
  const top = list.slice(0, parts); const rest = list.slice(parts);
  const entries = top.map((l) => ({ name: l.name, size: l.size }));
  const restSize = rest.reduce((a, l) => a + l.size, 0); if (restSize > 0) entries.push({ name: 'Other', size: restSize, other: true });
  const total = entries.reduce((a, e) => a + e.size, 0) || 1;
  entries.forEach((e) => { e.raw = (e.size / total) * 100; e.n = Math.floor(e.raw); });
  let left = 100 - entries.reduce((a, e) => a + e.n, 0);
  [...entries].sort((a, b) => (b.raw - b.n) - (a.raw - a.n)).forEach((e) => { if (left > 0) { e.n++; left--; } });
  return entries;
}

function drawLanguages(c, ctx) {
  const t = c.t; const entries = allocate(ctx.data.languages.list, 4);
  c.add(c.prompt(32, 44, 'git ls-files | linguist'));
  if (ctx.data.languages.sample) c.add(c.sampleTag());
  const colors = entries.map((e, i) => (e.other ? mix(t.sq[0], t.muted, 0.35) : [t.sq[4], t.sq[3], t.sq[2], t.sq[1]][i]));
  let idx = 0;
  entries.forEach((e, ei) => {
    for (let k = 0; k < e.n; k++, idx++) {
      const gx = idx % 10; const gy = Math.floor(idx / 10);
      c.add(`<g class="${c.anim('pop', 0.15 + idx * 0.016)}">${c.square(34 + gx * 23, 70 + gy * 23, 20, colors[ei], 3)}</g>`);
    }
  });
  const used = idx; for (let i = used; i < 100; i++) c.add(c.square(34 + (i % 10) * 23, 70 + Math.floor(i / 10) * 23, 20, t.sq[0], 3));
  entries.forEach((e, i) => {
    const y = 108 + i * 40;
    c.add(`<g class="${c.anim('lit', 0.6 + i * 0.15)}">${c.square(300, y - 14, 16, colors[i], 3)}${c.text(326, y, e.name, { size: 15 })}${c.text(598, y, `${e.n}%`, { font: 'monoB', size: 15, fill: t.ink, anchor: 'end' })}</g>`);
  });
  c.add(c.text(300, 326, 'each square is 1% of my code', { size: 11, fill: t.muted }));
}

function drawStreak(c, ctx) {
  const t = c.t; const cal = ctx.data.calendar; const days = cal.days;
  c.add(c.prompt(pad, 44, "git log --since='1 year ago'"));
  if (cal.sample) c.add(c.sampleTag());
  const w0 = new Date(days[0].date + 'T00:00:00Z').getUTCDay(); const colCount = Math.ceil((days.length + w0) / 7);
  const pitch = Math.min(18, Math.floor(930 / colCount)); const sz = pitch - 3; const gx0 = pad; const gy0 = 84;
  const pos = (i) => ({ col: Math.floor((i + w0) / 7), row: (i + w0) % 7 });
  let lastMonth = -1; let lastCol = -9;
  days.forEach((d, i) => {
    const { col, row } = pos(i); const x = gx0 + col * pitch; const y = gy0 + row * pitch;
    const month = new Date(d.date + 'T00:00:00Z').getUTCMonth();
    if (row === 0 || i === 0) {
      if (month !== lastMonth && col - lastCol >= 3) {
        c.add(c.text(x, 72, new Date(d.date + 'T00:00:00Z').toLocaleDateString('en-US', { month: 'short', timeZone: 'UTC' }), { size: 11, fill: t.muted }));
        lastCol = col;
      }
      lastMonth = month;
    }
    const sq = c.square(x, y, sz, t.sq[d.level], 2.5);
    c.add(d.level === 0 ? sq : `<g class="${c.anim('pop', 0.1 + col * 0.03)}">${sq}</g>`);
  });
  const st = computeStreaks(days);
  if (st.best.len > 0) {
    const step = Math.min(0.14, 2.4 / st.best.len);
    for (let i = st.best.start; i <= st.best.end; i++) {
      const { col, row } = pos(i);
      c.add(`<g class="${c.anim('lit', 2.3 + (i - st.best.start) * step)}">${c.square(gx0 + col * pitch, gy0 + row * pitch, sz, t.sq[4], 2.5, ` stroke="${t.text}" stroke-width="1.5"`)}</g>`);
    }
  }
  // legend and caption
  const ly = gy0 + 7 * pitch + 30;
  c.add(c.text(gx0, ly + 11, 'Less', { size: 12, fill: t.muted }));
  t.sq.forEach((col, i) => c.add(c.square(gx0 + 44 + i * 18, ly, 14, col, 2.5)));
  c.add(c.text(gx0 + 44 + 5 * 18 + 6, ly + 11, 'More', { size: 12, fill: t.muted }));
  if (st.best.len > 0) c.add(`<g class="${c.anim('lit', 2.3)}">${c.text(gx0, ly + 44, `outlined squares: my longest streak, ${st.best.len} days (${fmtRange(days[st.best.start].date, days[st.best.end].date)})`, { font: 'monoB', size: 13, fill: t.ink })}</g>`);
  // numbers beside the graph
  const sx = 1040;
  c.add(`<g class="${c.anim('lit', 0.5)}">${c.text(sx, 100, fmtNum(cal.total), { font: 'head', size: 40 })}${c.text(sx, 122, 'contributions, last year', { size: 12, fill: t.muted })}</g>`);
  const cur = st.current;
  c.add(`<g class="${c.anim('lit', 0.8)}">${c.text(sx, 176, `${cur.len} ${cur.len === 1 ? 'day' : 'days'}`, { font: 'head', size: 32 })}${c.text(sx, 196, 'current streak', { size: 12, fill: t.muted })}${c.text(sx, 214, cur.len ? fmtRange(days[cur.start].date, days[cur.end].date) : 'none right now', { size: 12, fill: t.ink })}</g>`);
  const b = st.best;
  c.add(`<g class="${c.anim('lit', 1.1)}">${c.text(sx, 262, `${b.len} ${b.len === 1 ? 'day' : 'days'}`, { font: 'head', size: 32 })}${c.text(sx, 282, 'longest streak', { size: 12, fill: t.muted })}${c.text(sx, 300, b.len ? fmtRange(days[b.start].date, days[b.end].date) : 'none yet', { size: 12, fill: t.ink })}</g>`);
}

function drawProjectsTitle(c) {
  const t = c.t;
  c.add(c.prompt(pad, 44, 'ls ./projects'));
  c.add(`<g class="${c.anim('lit', 0.3)}">${c.text(pad, 92, cfg.projectsTitle, { font: 'head', size: 36 })}${c.text(pad, 120, cfg.projectsSubtitle, { size: 14, fill: t.muted })}</g>`);
  const r = rng('projects-title'); const cols = 20; const rows = 4; const x0 = 1240 - cols * 17;
  for (let gy = 0; gy < rows; gy++) for (let gx = 0; gx < cols; gx++) {
    const bias = gx / cols; const q = r() * 0.7 + bias * 0.5; const lvl = q < 0.35 ? 0 : q < 0.6 ? 1 : q < 0.8 ? 2 : q < 0.95 ? 3 : 4;
    const sq = c.square(x0 + gx * 17, 56 + gy * 17, 14, t.sq[lvl], 2.5);
    c.add(lvl === 0 ? sq : `<g class="${c.anim('pop', 0.15 + gx * 0.05)}">${sq}</g>`);
  }
}

function chip(c, x, y, str, o = {}) {
  const w = str.length * 7.2 + 20; const { fill = 'none', stroke = c.t.border, color = c.t.muted, font = 'mono' } = o;
  return { w, svg: `<rect x="${n1(x)}" y="${n1(y)}" width="${n1(w)}" height="24" rx="12" fill="${fill}" stroke="${stroke}" stroke-width="1.3"/>${c.text(x + w / 2, y + 16, str, { font, size: 12, fill: color, anchor: 'middle' })}` };
}

function drawProject(c, ctx, p, g) {
  const t = c.t; const cols = 56; const rows = 15; const pitch = 10.5;
  const th = g.thumbH; const dy = th - 157.5;
  if (g.image) {
    // the screenshot is shown exactly as it is, not redrawn as squares
    c.add(`<clipPath id="shot"><rect x="21" y="22" width="588" height="${n1(th)}" rx="8"/></clipPath>`);
    c.add(`<g class="${c.anim('lit', 0.1)}"><image xlink:href="data:image/jpeg;base64,${g.image}" x="21" y="22" width="588" height="${n1(th)}" preserveAspectRatio="none" clip-path="url(#shot)"/><rect x="21" y="22" width="588" height="${n1(th)}" rx="8" fill="none" stroke="${t.border}" stroke-width="1.5"/></g>`);
  } else {
    const groups = new Map(); const empties = [];
    g.grid.forEach((v, i) => {
      const gx = i % cols; const gy = Math.floor(i / cols); const lvl = v === null ? 0 : Math.max(0, Math.min(4, Math.round(Math.pow(v, 1.15) * 4)));
      const sq = c.square(21 + gx * pitch, 22 + gy * pitch, 9, t.sq[lvl], 2);
      if (lvl === 0) { empties.push(sq); return; }
      const d = gx + gy; if (!groups.has(d)) groups.set(d, []); groups.get(d).push(sq);
    });
    c.add(`<g>${empties.join('')}</g>`);
    for (const [d, arr] of [...groups.entries()].sort((a, b) => a[0] - b[0])) c.add(`<g class="${c.anim('lit', 0.1 + d * 0.02)}">${arr.join('')}</g>`);
  }

  const live = p.status === 'live';
  const st = chip(c, 0, 0, p.status, { fill: live ? t.ink : 'none', stroke: live ? t.ink : t.border, color: live ? t.card : t.muted, font: 'monoB' });
  let body = c.text(24, 224 + dy, p.name, { font: 'head', size: 24 });
  body += `<g transform="translate(${n1(630 - 24 - st.w)} ${n1(204 + dy)})">${st.svg}</g>`;
  wrap(p.description, 66).slice(0, 4).forEach((ln, i) => { body += c.text(24, 256 + dy + i * 21, ln, { size: 14, fill: t.muted }); });
  c.add(`<g class="${c.anim('lit', 1.0)}">${body}</g>`);

  let foot = c.square(24, 348 + dy, 10, t.ink, 2) + c.text(42, 358 + dy, p.meta, { font: 'monoB', size: 13 });
  let x = 42 + p.meta.length * 7.8 + 22;
  for (const tag of p.tags || []) { const ch = chip(c, x, 342 + dy, tag); foot += ch.svg; x += ch.w + 8; }
  c.add(`<g class="${c.anim('lit', 1.4)}">${foot}</g>`);
}

const BRAND = {
  linkedin: { color: '#0A66C2' },
  siInstagram: { color: 'url(#ig)', accent: '#E4405F' },
  globe: { color: '#4285F4' },
  siMedium: { light: '#000000', dark: '#FFFFFF' },
  siGmail: { color: '#EA4335' },
};
function linkedinMark(x, y, size) {
  const k = n1((size / 24) * 100) / 100;
  return `<g transform="translate(${n1(x)} ${n1(y)}) scale(${k})"><rect width="24" height="24" rx="4.5" fill="#0A66C2"/><circle cx="7.2" cy="7.4" r="1.8" fill="#fff"/><rect x="5.5" y="9.8" width="3.4" height="8.7" fill="#fff"/><path fill="#fff" d="M10.6 9.8h3.2v1.3c.5-.9 1.6-1.6 3.1-1.6 3 0 3.6 2 3.6 4.5v4.5h-3.3v-4c0-1.1 0-2.5-1.5-2.5s-1.8 1.2-1.8 2.4v4.1h-3.3z"/></g>`;
}
function drawLink(c, l, i) {
  const t = c.t; const brand = BRAND[l.icon] || { color: t.ink };
  const color = brand.color || brand[c.theme]; const accent = brand.accent || (brand.color && !brand.color.startsWith('url') ? brand.color : color);
  c.add('<defs><linearGradient id="ig" x1="0" y1="1" x2="1" y2="0"><stop offset="0" stop-color="#FEDA75"/><stop offset=".25" stop-color="#FA7E1E"/><stop offset=".5" stop-color="#D62976"/><stop offset=".75" stop-color="#962FBF"/><stop offset="1" stop-color="#4F5BD5"/></linearGradient></defs>');
  const mark = l.icon === 'linkedin' ? linkedinMark(18, 20, 24) : icon(l.icon, 18, 20, 24, color);
  c.add(`<g class="${c.anim('pop', 0.1 + i * 0.12)}">${mark}</g>`);
  c.add(`<g class="${c.anim('lit', 0.3 + i * 0.12)}">${c.text(54, 37, l.label, { font: 'monoB', size: 15 })}</g>`);
  [0.4, 0.7, 1].forEach((o, k) => c.add(`<g class="${c.anim('pop', 0.5 + i * 0.12 + k * 0.1)}">${c.square(54 + k * 11, 46, 7, accent, 1.8, ` fill-opacity="${o}"`)}</g>`));
}

function drawFooter(c) {
  const t = c.t; const N = 40; const bx = pad; const by = 84;
  c.add(`<g>${c.text(pad, 54, '$', { font: 'monoB', size: 20, fill: t.ink })}${c.text(pad + 24, 54, 'git push origin main', { font: 'monoB', size: 20 })}</g>`);
  c.add(`<rect x="${pad + 20}" y="32" width="420" height="30" fill="${t.card}" class="${c.anim('reveal', 0.3, 1.3)}"/>`);
  for (let i = 0; i < N; i++) c.add(c.square(bx + i * 24, by, 20, t.sq[0], 3));
  for (let i = 0; i < N; i++) c.add(`<g class="${c.anim('pop', 1.8 + i * 0.055)}">${c.square(bx + i * 24, by, 20, i === N - 1 ? t.sq[4] : t.sq[3], 3)}</g>`);
  c.add(`<g class="${c.anim('lit', 4.1)}">${c.text(bx + N * 24 + 14, by + 16, '100%', { font: 'monoB', size: 16, fill: t.ink })}</g>`);
  c.add(`<g class="${c.anim('lit', 4.5)}">${c.square(pad, 128, 20, t.ink, 4)}${c.text(pad + 34, 145, 'Everything up-to-date', { font: 'monoB', size: 20 })}</g>`);
  c.add(`<g class="${c.anim('lit', 4.8)}">${c.text(1240, 145, `// ${cfg.tagline}`, { size: 14, fill: t.muted, anchor: 'end' })}</g>`);
}

/* ================================================================== */
/* Build everything                                                    */
/* ================================================================== */
async function main() {
  const data = loadData();
  const ctx = { data, photo: null };
  const photoFile = path.join(ROOT, cfg.photo || '');
  if (cfg.photo && fs.existsSync(photoFile)) ctx.photo = await loadGrid(photoFile, 40, 40, cfg.photoCrop);
  else console.log(`No photo found at ${cfg.photo}. The header will show an empty grid.`);

  const projects = cfg.projects.slice(0, 4);
  const grids = [];
  for (const p of projects) {
    const f = p.screenshot ? path.join(ROOT, p.screenshot) : null;
    if (f && fs.existsSync(f)) {
      const meta = await sharp(f).metadata();
      const thumbH = Math.min(330, Math.max(157.5, (588 * meta.height) / meta.width));
      const buf = await sharp(f).resize(1176, Math.round(thumbH * 2), { fit: 'cover', position: p.screenshotPosition || 'top' }).jpeg({ quality: 84, mozjpeg: true }).toBuffer();
      grids.push({ image: buf.toString('base64'), thumbH });
    } else grids.push({ grid: noiseGrid('project-' + p.name, 56, 15), thumbH: 157.5 });
  }

  const s = data.stats.v;
  const rowsStack = Math.ceil(Math.min(cfg.stack.length, 16) / 8);
  const defs = [
    { id: 'header', w: 1280, h: 420, T: 13, label: `${cfg.name}. ${cfg.role}. ${cfg.roleSub}. ${cfg.location}.`, draw: (c) => drawHeader(c, ctx) },
    { id: 'about', w: 1280, h: 92 + cfg.about.length * 62 + 6, T: 12, label: `About, as a git log: ${cfg.about.map((a) => a.message).join('; ')}.`, draw: drawAbout },
    { id: 'stack', w: 1280, h: 76 + rowsStack * 152 + 20, T: 12, label: `Stack: ${cfg.stack.map((x) => x.name).join(', ')}.`, draw: drawStack },
    { id: 'stats', w: 630, h: 340, T: 11, label: `Stats${data.stats.sample ? ' (sample data)' : ''}: ${fmtNum(s.commits)} commits, ${s.prs} pull requests, ${s.issues} issues, ${s.stars} stars, ${s.repos} repositories.`, draw: (c) => drawStats(c, ctx) },
    { id: 'languages', w: 630, h: 340, T: 11, label: `Languages${data.languages.sample ? ' (sample data)' : ''}: ${data.languages.list.slice(0, 4).map((l) => l.name).join(', ')}.`, draw: (c) => drawLanguages(c, ctx) },
    { id: 'streak', w: 1280, h: 320, T: 14, label: `Contribution streak${data.calendar.sample ? ' (sample data)' : ''}: ${fmtNum(data.calendar.total)} contributions in the last year.`, draw: (c) => drawStreak(c, ctx) },
    { id: 'projects-title', w: 1280, h: 150, T: 12, label: `${cfg.projectsTitle}. ${cfg.projectsSubtitle}`, draw: drawProjectsTitle },
    ...projects.map((p, i) => ({ id: `project-${i + 1}`, w: 630, h: Math.round(392 + grids[i].thumbH - 157.5), T: 12 + (i % 2) * 0.5, label: `${p.name}: ${p.description} Tags: ${(p.tags || []).join(', ')}. Status: ${p.status}.`, draw: (c) => drawProject(c, ctx, p, grids[i]) })),
    ...cfg.links.map((l, i) => ({ id: `link-${i + 1}`, w: 200, h: 64, T: 11 + (i % 3) * 0.5, label: `${l.label} link`, draw: (c) => drawLink(c, l, i) })),
    { id: 'footer', w: 1280, h: 180, T: 12, label: 'git push origin main. Everything up-to-date.', draw: drawFooter },
  ];

  for (const def of defs) {
    for (const theme of ['light', 'dark']) {
      const c = new Card(def.id, def.w, def.h, theme, def.T, def.label);
      await def.draw(c);
      const svg = await c.svg();
      if (!svg.startsWith('<svg') || !svg.endsWith('</svg>')) throw new Error(`Bad SVG for ${def.id}`);
      fs.writeFileSync(path.join(OUT, `${def.id}-${theme}.svg`), svg);
    }
  }

  /* ---------------- README.md ---------------- */
  const pic = (id, alt, width) => `<picture><source media="(prefers-color-scheme: dark)" srcset="profile/cards/${id}-dark.svg"><img src="profile/cards/${id}-light.svg" alt="${esc(alt)}" width="${width}"></picture>`;
  const linked = (href, inner) => (href ? `<a href="${esc(href)}">${inner}</a>` : inner);
  const label = Object.fromEntries(defs.map((d) => [d.id, d.label]));
  const lines = [];
  lines.push('<!-- This file is generated by profile/render.mjs. Edit profile/config.json instead. -->');
  lines.push(`<p align="center">${pic('header', label.header, '100%')}</p>`);
  lines.push(`<p align="center">${pic('about', label.about, '100%')}</p>`);
  lines.push(`<p align="center">${pic('stack', label.stack, '100%')}</p>`);
  lines.push(`<p align="center">${pic('stats', label.stats, '49%')} ${pic('languages', label.languages, '49%')}</p>`);
  lines.push(`<p align="center">${pic('streak', label.streak, '100%')}</p>`);
  lines.push(`<p align="center">${pic('projects-title', label['projects-title'], '100%')}</p>`);
  const pcards = projects.map((p, i) => linked(p.link, pic(`project-${i + 1}`, label[`project-${i + 1}`], '49%')));
  for (let i = 0; i < pcards.length; i += 2) lines.push(`<p align="center">${pcards.slice(i, i + 2).join(' ')}</p>`);
  lines.push(`<p align="center">${cfg.links.map((l, i) => linked(l.url, pic(`link-${i + 1}`, label[`link-${i + 1}`], '19%'))).join(' ')}</p>`);
  if (cfg.note) {
    lines.push('');
    lines.push('> [!NOTE]');
    lines.push(`> ${cfg.note.text.replace(cfg.note.linkText, `**[${cfg.note.linkText}](${cfg.note.url})**`)}`);
    lines.push('');
  }
  lines.push(`<p align="center">${pic('footer', label.footer, '100%')}</p>`);
  fs.writeFileSync(path.join(ROOT, 'README.md'), lines.join('\n') + '\n');
  const flags = [data.calendar.sample && 'streak', data.stats.sample && 'stats', data.languages.sample && 'languages'].filter(Boolean);
  console.log(`Rendered ${defs.length * 2} cards and README.md.` + (flags.length ? ` Sample data used for: ${flags.join(', ')}.` : ' All numbers are real.'));
}

main().catch((e) => { console.error(e); process.exit(1); });
