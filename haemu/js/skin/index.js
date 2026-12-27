// 스킨 묶음: 총 모양과 옆면 그림, 빛깔을 스킨마다 한 파일에 담는다. 소리는 sound.js, 마지막 처치 연출은 js/fin에 있다
import champ from './champ.js';
import celadon from './celadon.js';
import hunt from './hunt.js';
import goblin from './goblin.js';
import moon from './moon.js';
import tiger from './tiger.js';
import turtle from './turtle.js';
import fan from './fan.js';
import more from './more.js';
export const PACK = { dawn_champ: champ, swell_celadon: celadon, beacon_hunt: hunt, gravel_goblin: goblin, pebble_moon: moon, bolt_tiger: tiger, ripple_turtle: turtle, rapids_fan: fan, ...more };
