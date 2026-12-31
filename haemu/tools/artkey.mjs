// 기본 그림이 지금 모양과 맞는지 보는 지문
import fs from 'fs'; import path from 'path'; import crypto from 'crypto'; import { fileURLToPath } from 'url';
const R = path.join(path.dirname(fileURLToPath(import.meta.url)), '..'); export const key = () => { const h = crypto.createHash('sha1'); for (const f of ['js/art.js', 'js/dyn.js', 'js/face.js', 'js/guns.js', 'js/models.js', 'js/rig.js', 'js/shape.js', 'assets/chars.bin']) h.update(fs.readFileSync(path.join(R, f))); return h.digest('hex').slice(0, 16); };
