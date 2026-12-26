// 클로드 링크에 올릴 묶음을 만든다: node tools/link.mjs <나갈 폴더>
// 그 안에서는 .bin이 손님에게 전해지지 않아 글자(.json)로 바꾸고, 쓰지 않는 친구 연결 부품은 뺀다
import fs from 'fs'; import path from 'path'; import { fileURLToPath } from 'url';
const R = path.join(path.dirname(fileURLToPath(import.meta.url)), '..'), O = path.resolve(process.argv[2]), skip = new Set(['lib/peerjs.min.js', 'manifest.webmanifest', 'assets/icon-512.png', 'assets/share.jpg', 'sitemap.xml']); let n = 0, size = 0;
const walk = d => { for (const e of fs.readdirSync(path.join(R, d), { withFileTypes: true })) { const f = d ? d + '/' + e.name : e.name; if (e.isDirectory()) { if (f !== 'tools') walk(f); continue; } if (skip.has(f) || /^[0-9a-f]{32}\.txt$/.test(f)) continue; let b = fs.readFileSync(path.join(R, f)), to = f; if (f.endsWith('.bin')) { to = f.replace('.bin', '.json'); b = Buffer.from(JSON.stringify(b.toString('base64'))); } if (f === 'index.html') b = Buffer.from(b.toString().replace(/<link rel="(manifest|canonical)"[^>]*>\n/g, '')); fs.mkdirSync(path.dirname(path.join(O, to)), { recursive: true }); fs.writeFileSync(path.join(O, to), b); n++; size += b.length; } };
walk(''); console.log(n + '개', (size / 1048576).toFixed(1) + ' MB');
