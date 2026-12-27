// 스킨 소리를 화면과 따로 만드는 일꾼. 화면이 멈추지 않는다
import { score, render } from './skin/sound.js';
import { DEF, LONG, make } from './tones.js';
postMessage('hi');
onmessage = async ({ data: [k, sr, L] }) => { let r = null; try { if (DEF[k] || LONG[k]) r = await make(k, sr); else { const S = score(k, L); if (S) r = await render(S, sr); } } catch { } postMessage(r, r ? r.map(o => o.buffer) : []); };
