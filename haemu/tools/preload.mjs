// index.html에 게임 파일을 한꺼번에 받으라는 줄을 새로 쓴다: node tools/preload.mjs
import fs from 'fs'; import path from 'path'; import { fileURLToPath } from 'url';
const R = path.join(path.dirname(fileURLToPath(import.meta.url)), '..'), seen = []; const walk = f => { if (seen.includes(f)) return; seen.push(f); for (const m of fs.readFileSync(path.join(R, f), 'utf8').matchAll(/(?:^|\n|;)\s*(?:import|export)\b[^'"`;()]*?from\s*'(\.[^']+)'/g)) walk(path.posix.join(path.posix.dirname(f), m[1])); };
walk('js/main.js'); const p = path.join(R, 'index.html'), t = fs.readFileSync(p, 'utf8').replace(/<!-- 미리 받기 -->.*\n/, ''), at = '</head>'; if (!t.includes(at)) throw Error('</head>가 없습니다');
fs.writeFileSync(p, t.replace(at, `<!-- 미리 받기 -->${seen.slice(1).map(f => `<link rel="modulepreload" href="${f}">`).join('')}\n${at}`)); console.log(seen.length + '개');
