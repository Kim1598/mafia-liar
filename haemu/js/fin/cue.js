// 스킨마다 다른 마지막: 소리(skin/finale.js)와 모션(fin/*.js)이 함께 따르는 때. 모두 초
// hit 박자, top 가장 큰 순간, end 떠나기 시작, life 다 끝남, say 라운드 결과를 띄워도 되는 때
// body 쓰러진 사람. how: 'float' 떠오른다, 'fall' 쓰러진다, 'still' 굳은 채로 선다(wait부터 쓰러진다)
//   up [높이, 부터, 까지], turn [각도, 부터, 까지], lean 눕는 정도, out [사라지기 시작, 다 사라짐], burn 1이면 타들어 가고 없으면 옅어진다, glow [r, g, b, 세기, 부터, 까지]
export const CUE = {
  dawn_champ: { life: 3.6, hit: [0, .32, .70, 1.14], top: 1.84, end: 2.55, say: 2.4, body: { how: 'float', up: [1.35, .2, 1.8], turn: [2.6, .4, 2.0], lean: .42, out: [1.35, 1.95], glow: [.5, .9, 1.6, .9, .7, 1.8] } },
  pebble_moon: { life: 3.7, hit: [0, .62, 1.24], top: 1.95, end: 2.9, say: 2.6, body: { how: 'float', up: [.25, .2, .9], turn: [1.2, .1, 1.0], lean: .15, out: [.70, .95] } },
  pebble_mask: { life: 3.6, hit: [0, .42, .72, 1.08], top: 1.5, end: 2.5, say: 2.3, body: { how: 'still', out: [.04, .34] } },
  bolt_tiger: { life: 3.3, hit: [0, .5, .8], top: 1.5, end: 2.5, say: 2.2, body: { how: 'fall', out: [1.35, 1.62] } },
  bolt_fire: { life: 3.7, hit: [0, .55, .95, 1.22, 1.42], top: 1.6, end: 2.6, say: 2.4, body: { how: 'float', up: [.35, .3, 1.4], turn: [.6, .3, 1.6], lean: .1, out: [1.25, 1.85], burn: 1, glow: [2.2, .8, .15, .8, .6, 1.6] } },
  ripple_turtle: { life: 3.9, hit: [1.90, 2.02, 2.14, 2.26], top: 1.90, end: 2.9, say: 2.8, body: { how: 'fall', up: [.42, .15, 1.0], turn: [.9, .3, 2.4], out: [1.95, 2.45] } },
  ripple_dancheong: { life: 3.5, hit: [0, .4, .8, 1.2, 1.6], top: 2.0, end: 2.6, say: 2.4, body: { how: 'float', up: [.55, .3, 1.7], turn: [1.6, .3, 2.0], lean: 0, out: [1.75, 2.0], glow: [1.3, .9, .5, .6, 1.0, 1.8] } },
  gravel_goblin: { life: 3.6, hit: [0, .13, .62, .75, 1.50, 1.63], top: 1.63, end: 2.95, say: 2.5, body: { how: 'still', out: [1.60, 1.68], glow: [2.0, 1.25, .25, 1.3, .1, 1.5] } },
  gravel_jangseung: { life: 3.4, hit: [.14, .86], top: 1.6, end: 2.6, say: 2.4, body: { how: 'still', up: [-2.6, 2.6, 3.02], out: [3.1, 3.2] } },
  rapids_fan: { life: 3.2, hit: [0, .34, .68, 1.02], top: 1.7, end: 2.45, say: 2.2, body: { how: 'float', up: [.8, .1, 1.1], turn: [3.2, .1, 1.3], lean: .3, out: [.85, 1.25] } },
  rapids_jogak: { life: 3.5, hit: [0, .14, .28, .42, .56, .70, .84, .98, 1.12, 1.26], top: 1.75, end: 2.6, say: 2.4, body: { how: 'fall', up: [.25, .3, 1.2], out: [1.45, 1.75] } },
  swell_celadon: { life: 3.8, hit: [0, .5, 1.0], top: 1.9, end: 2.7, say: 2.5, body: { how: 'still', turn: [5, 0, 1.0], out: [.62, .92] } },
  swell_najeon: { life: 3.3, hit: [0, .4, .8, 1.2], top: 1.6, end: 2.6, say: 2.3, body: { how: 'float', up: [.9, .1, 1.3], turn: [2, .2, 1.4], lean: .5, out: [.55, 1.3], burn: 1, glow: [.9, 1.0, 1.6, .9, .2, .9] } },
  dawn_ilwol: { life: 3.6, hit: [0, .5, .75, 1.0], top: 1.8, end: 2.6, say: 2.4, body: { how: 'float', up: [.35, .4, 1.6], turn: [0, 0, 1], lean: 0, out: [1.75, 2.3], glow: [1.8, 1.2, .5, 1.0, 1.0, 1.9] } },
  beacon_hunt: { life: 3.7, hit: [0, .30, .56, .78, .96, 1.65], top: 1.95, end: 2.3, say: 2.5, body: { how: 'fall', out: [1.95, 2.5] } },
  beacon_star: { life: 3.7, hit: [0, .22, .44, .66, .88, 1.10, 1.32], top: 1.75, end: 2.75, say: 2.4, body: { how: 'float', up: [2.5, 0, 1.7], turn: [3, 0, 1.7], lean: .7, out: [1.25, 1.72], glow: [.9, 1.3, 2.4, 1.6, .2, 1.4] } },
  hook_jade: { life: 2.5, hit: [0, .13, .26], top: 1.0, end: 1.8, say: 1.8, body: { how: 'still', wait: 1.0, out: [1.45, 1.95] } },
  hook_blaze: { life: 3.5, hit: [0, .47, .71, 1.28, 1.41], top: 1.9, end: 2.5, say: 2.4, body: { how: 'fall', out: [.75, 1.45], glow: [.2, .7, 2.2, 1.0, .3, 1.0] } },
  hook_frost: { life: 3.5, hit: [0, .5, 1.0, 1.1, 1.2, 1.3, 1.4, 1.5], top: 1.9, end: 2.4, say: 2.3, body: { how: 'still', out: [1.90, 2.02], burn: 1, glow: [.55, 1.0, 1.5, .85, .15, .75] } }
};
