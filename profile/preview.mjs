// Builds profile/preview.html: your README at GitHub's width, with a light/dark switch.
// Run:  node profile/preview.mjs        (uses the card files next to it)
//       node profile/preview.mjs --inline <out.html>   (one self-contained file)
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const readme = fs.readFileSync(path.join(ROOT, 'README.md'), 'utf8');
const inline = process.argv.includes('--inline');
const outFile = inline ? process.argv[process.argv.indexOf('--inline') + 1] : path.join(ROOT, 'profile/preview.html');

// Turn each <picture> block from the README into a plain <img data-card="...">
let html = readme
  .replace(/<!--[\s\S]*?-->\n?/g, '')
  .replace(/<picture>[\s\S]*?<img src="profile\/cards\/([\w-]+)-light\.svg" alt="([^"]*)" width="([^"]+)"><\/picture>/g, '<img data-card="$1" alt="$2" width="$3">');

// the NOTE block, drawn like GitHub draws it
html = html.replace(/> \[!NOTE\]\n> (.*)\n/, (_, text) => `<div class="note"><b>Note</b><br>${text.replace(/\*\*\[(.*?)\]\((.*?)\)\*\*/g, '<a href="$2"><b>$1</b></a>')}</div>\n`);

const cards = {};
const dir = path.join(ROOT, 'profile/cards');
if (inline) {
  for (const f of fs.readdirSync(dir)) if (f.endsWith('.svg')) cards[f.replace('.svg', '')] = 'data:image/svg+xml;base64,' + fs.readFileSync(path.join(dir, f)).toString('base64');
}

const page = `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>Profile README preview</title>
<style>
  :root{--bg:#ffffff;--fg:#1f2328;--box:#f6f8fa;--line:#d1d9e0}
  body.dark{--bg:#0d1117;--fg:#e6edf3;--box:#151b23;--line:#3d444d}
  body{margin:0;background:var(--bg);color:var(--fg);font:16px/1.5 -apple-system,BlinkMacSystemFont,"Segoe UI",Helvetica,Arial,sans-serif;transition:background .2s}
  .bar{position:sticky;top:0;z-index:5;display:flex;gap:8px;align-items:center;justify-content:center;padding:10px;background:var(--box);border-bottom:1px solid var(--line);flex-wrap:wrap}
  .bar button{font:inherit;font-size:14px;padding:6px 14px;border-radius:6px;border:1px solid var(--line);background:var(--bg);color:var(--fg);cursor:pointer}
  .bar button.on{background:#b7410e;border-color:#b7410e;color:#fff}
  .bar span{font-size:13px;opacity:.7}
  .readme{box-sizing:border-box;width:888px;max-width:100%;margin:24px auto;padding:24px;border:1px solid var(--line);border-radius:6px}
  .readme p{margin:0 0 16px}
  .readme img{max-width:100%;height:auto;vertical-align:top}
  .note{border-left:4px solid #1f6feb;padding:4px 16px;margin:0 0 16px;border-radius:0}
  .note a{color:#1f6feb}
</style></head>
<body class="dark">
<div class="bar"><button id="b-dark" class="on">Dark</button><button id="b-light">Light</button><button id="b-replay">Replay animation</button><span>README width 888px. Each card loops every 10 to 14 seconds.</span></div>
<div class="readme">
${html}
</div>
<script>
const INLINE = ${JSON.stringify(inline ? cards : null)};
let theme = 'dark';
const src = (id) => INLINE ? INLINE[id + '-' + theme] : 'cards/' + id + '-' + theme + '.svg';
function paint(){ document.body.className = theme; document.getElementById('b-dark').className = theme==='dark'?'on':''; document.getElementById('b-light').className = theme==='light'?'on':'';
  document.querySelectorAll('img[data-card]').forEach(i => { i.src = src(i.dataset.card); }); }
document.getElementById('b-dark').onclick = () => { theme='dark'; paint(); };
document.getElementById('b-light').onclick = () => { theme='light'; paint(); };
document.getElementById('b-replay').onclick = () => { document.querySelectorAll('img[data-card]').forEach(i => { i.src=''; setTimeout(()=>{ i.src = src(i.dataset.card); }, 30); }); };
paint();
</script></body></html>`;
fs.writeFileSync(outFile, page);
console.log('Preview written to ' + outFile);
