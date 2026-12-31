// 올리기 전에 꼭 한 번: node tools/preload.mjs
// 1) index.html에 게임 파일을 한꺼번에 받으라는 줄을 새로 쓰고 2) 기기에 담을 파일 목록(sw.js)을 새로 만든다.
// 이것을 빼먹으면 이미 해본 사람과 앱으로 설치한 사람에게 새 판이 가지 않는다.
import fs from 'fs'; import path from 'path'; import crypto from 'crypto'; import { fileURLToPath } from 'url'; import { key } from './artkey.mjs';
const R = path.join(path.dirname(fileURLToPath(import.meta.url)), '..'), seen = []; const walk = f => { if (seen.includes(f)) return; seen.push(f); for (const m of fs.readFileSync(path.join(R, f), 'utf8').matchAll(/(?:^|\n|;)\s*(?:import|export)\b[^'"`;()]*?from\s*'(\.[^']+)'/g)) walk(path.posix.join(path.posix.dirname(f), m[1])); };
if (fs.readFileSync(path.join(R, 'tools/art.key'), 'utf8').trim() !== key()) { console.error('총이나 요원의 모양이 바뀌었습니다. 먼저 node tools/art.mjs 를 돌려 그림을 새로 찍으세요'); process.exit(1); }
walk('js/main.js'); const p = path.join(R, 'index.html'), t = fs.readFileSync(p, 'utf8').replace(/<!-- 미리 받기 -->.*\n/, ''), at = '</head>'; if (!t.includes(at)) throw Error('</head>가 없습니다');
fs.writeFileSync(p, t.replace(at, `<!-- 미리 받기 -->${seen.slice(1).map(f => `<link rel="modulepreload" href="${f}">`).join('')}\n${at}`)); console.log(seen.length + '개');
const F = {}, skip = /^(tools\/|live\/|sw\.js|sitemap\.xml|privacy\.html|manifest\.webmanifest|[0-9a-f]{32}\.txt|assets\/(share|shot\d?)\.jpg|assets\/icon-(512|mask)\.png)/; let n = 0;
const all = d => { for (const e of fs.readdirSync(path.join(R, d), { withFileTypes: true }).sort((a, b) => a.name < b.name ? -1 : 1)) { const f = d ? d + '/' + e.name : e.name; if (skip.test(e.isDirectory() ? f + '/' : f)) continue; if (e.isDirectory()) { all(f); continue; } const b = fs.readFileSync(path.join(R, f)); n += b.length; F[f] = crypto.createHash('sha256').update(b).digest('base64'); } }; all('');
fs.writeFileSync(path.join(R, 'sw.js'), fs.readFileSync(path.join(R, 'tools/sw.js'), 'utf8').replace('/*목록*/{}', JSON.stringify(F).replace(/,/g, ',\n'))); console.log('담는 파일', Object.keys(F).length + '개', (n / 1048576).toFixed(1) + ' MB');
