/* =====================================================================
 * 冒险王 · 像素远征  —  single-file HTML5 Canvas ARPG
 * Part 1: constants / utils / audio / assets / data tables / save / player
 * ===================================================================== */
(function () {
'use strict';

// ---------- constants ----------
const W = 960, H = 540, GROUND_Y = 470;
const GRAVITY = 0.62, MAX_FALL = 17, JUMP_V = -13.4, PLAYER_H = 86, HALF_W = 17;
// spawning / aggro tuning (see docs/plan-v2.md §6)
const SPAWN_MARGIN = 140, SPAWN_DELAY = 0.6;
const AGGRO_Y = 150, AGGRO_Y_PLAT = 300, DEAGGRO_X = 840, DEAGGRO_Y = 320, DEAGGRO_Y_PLAT = 440;
// shop safety (see docs/plan-v2.md §3.2)
const SAFE_R = 300, SAFE_DY = 260, SAFE_T = 1.0;
const SAVE_KEY = 'ak_adventure_save_v1';
const TAU = Math.PI * 2;

const $ = (id) => document.getElementById(id);
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
const rand = (a, b) => a + Math.random() * (b - a);
const randi = (a, b) => Math.floor(rand(a, b + 1));
const lerp = (a, b, t) => a + (b - a) * t;
const pick = (arr) => arr[Math.floor(Math.random() * arr.length)];
const dist2 = (ax, ay, bx, by) => Math.hypot(ax - bx, ay - by);
const fmtTime = (sec) => { sec = Math.floor(sec); const m = Math.floor(sec / 60), s = sec % 60; return m + ':' + (s < 10 ? '0' : '') + s; };
function mulberry32(seed) {
  let a = seed >>> 0;
  return function () {
    a |= 0; a = (a + 0x6D2B79F5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// ---------- canvas ----------
const cv = $('game');
const ctx = cv.getContext('2d');
const stage = $('stage');
function fitStage() {
  const r = stage.getBoundingClientRect();
  stage.style.fontSize = (r.width / 60) + 'px';
}
window.addEventListener('resize', fitStage);

// ---------- audio (WebAudio synth, no external files) ----------
let actx = null, muted = false;
function ac() {
  if (!actx) { try { actx = new (window.AudioContext || window.webkitAudioContext)(); } catch (e) { actx = null; } }
  if (actx && actx.state === 'suspended') { actx.resume(); }
  return actx;
}
function tone(freq, dur, o) {
  const a = ac(); if (!a || muted) return;
  o = o || {};
  const t = a.currentTime + (o.delay || 0);
  const osc = a.createOscillator(), g = a.createGain();
  osc.type = o.type || 'square';
  osc.frequency.setValueAtTime(freq, t);
  if (o.slide) osc.frequency.exponentialRampToValueAtTime(Math.max(30, freq * o.slide), t + dur);
  const vol = o.vol == null ? 0.08 : o.vol;
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(vol, t + (o.attack || 0.006));
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  osc.connect(g); g.connect(a.destination);
  osc.start(t); osc.stop(t + dur + 0.04);
}
function noise(dur, o) {
  const a = ac(); if (!a || muted) return;
  o = o || {};
  const t = a.currentTime + (o.delay || 0);
  const len = Math.max(1, Math.floor(a.sampleRate * dur));
  const buf = a.createBuffer(1, len, a.sampleRate);
  const d = buf.getChannelData(0);
  for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / len);
  const src = a.createBufferSource(); src.buffer = buf;
  const flt = a.createBiquadFilter(); flt.type = o.type || 'bandpass';
  flt.frequency.value = o.freq || 1000; flt.Q.value = o.q || 1;
  const g = a.createGain(); g.gain.value = o.vol == null ? 0.08 : o.vol;
  src.connect(flt); flt.connect(g); g.connect(a.destination);
  src.start(t);
}
const SFX = {
  click() { tone(660, 0.06, { type: 'triangle', vol: 0.07, slide: 1.3 }); },
  jump() { tone(360, 0.13, { type: 'sine', slide: 1.9, vol: 0.07 }); },
  swing() { noise(0.12, { freq: 1100, q: 0.8, vol: 0.08 }); tone(230, 0.08, { type: 'sawtooth', vol: 0.03, slide: 0.6 }); },
  hit() { noise(0.08, { freq: 320, q: 0.7, vol: 0.15, type: 'lowpass' }); tone(150, 0.09, { type: 'square', vol: 0.05, slide: 0.5 }); },
  crit() { noise(0.1, { freq: 420, q: 0.7, vol: 0.17, type: 'lowpass' }); tone(880, 0.14, { type: 'triangle', vol: 0.07, slide: 1.5 }); tone(140, 0.12, { type: 'square', vol: 0.05, slide: 0.5 }); },
  hurt() { tone(190, 0.22, { type: 'sawtooth', vol: 0.1, slide: 0.45 }); noise(0.12, { freq: 420, vol: 0.08, type: 'lowpass' }); },
  enemyDie() { noise(0.2, { freq: 520, vol: 0.1, type: 'lowpass' }); tone(320, 0.24, { type: 'triangle', vol: 0.06, slide: 0.4 }); },
  cast() { tone(520, 0.24, { type: 'sine', vol: 0.07, slide: 1.6 }); },
  fire() { noise(0.14, { freq: 1700, q: 1.4, vol: 0.055 }); tone(720, 0.12, { type: 'triangle', vol: 0.04, slide: 0.6 }); },
  nova() { noise(0.42, { freq: 260, vol: 0.2, type: 'lowpass' }); tone(95, 0.45, { type: 'sine', vol: 0.14, slide: 0.5 }); },
  whirl() { noise(0.28, { freq: 1300, q: 2.2, vol: 0.08 }); noise(0.2, { freq: 900, q: 2, vol: 0.06, delay: 0.09 }); },
  dash() { noise(0.16, { freq: 2200, q: 1.2, vol: 0.06, type: 'highpass' }); },
  coin() { tone(1150, 0.05, { type: 'square', vol: 0.03 }); tone(1550, 0.08, { type: 'square', vol: 0.028, delay: 0.05 }); },
  pickup() { tone(860, 0.07, { type: 'sine', vol: 0.045, slide: 1.5 }); },
  levelup() { [523, 659, 784, 1047].forEach((f, i) => tone(f, 0.16, { type: 'triangle', vol: 0.09, delay: i * 0.085 })); noise(0.3, { freq: 3000, q: 0.6, vol: 0.03, type: 'highpass', delay: 0.05 }); },
  portal() { tone(300, 0.5, { type: 'sine', vol: 0.08, slide: 2.4 }); tone(450, 0.4, { type: 'triangle', vol: 0.04, slide: 2.0, delay: 0.08 }); },
  bossRoar() { tone(72, 0.75, { type: 'sawtooth', vol: 0.15, slide: 0.62 }); noise(0.55, { freq: 180, vol: 0.12, type: 'lowpass' }); },
  bossSlam() { noise(0.36, { freq: 130, vol: 0.24, type: 'lowpass' }); tone(56, 0.42, { type: 'sine', vol: 0.2, slide: 0.5 }); },
  potion() { tone(600, 0.14, { type: 'sine', vol: 0.06, slide: 1.6 }); tone(900, 0.2, { type: 'sine', vol: 0.05, slide: 1.35, delay: 0.09 }); },
  equip() { tone(700, 0.08, { type: 'triangle', vol: 0.07 }); tone(1050, 0.13, { type: 'triangle', vol: 0.07, delay: 0.08 }); },
  no() { tone(170, 0.1, { type: 'square', vol: 0.045, slide: 0.7 }); },
  alert() { tone(700, 0.06, { type: 'triangle', vol: 0.05, slide: 1.5 }); tone(1040, 0.08, { type: 'triangle', vol: 0.04, slide: 1.2, delay: 0.055 }); },
  blocked() { noise(0.06, { freq: 500, q: 1.2, vol: 0.06, type: 'bandpass' }); },
};

// ---------- asset atlases ----------
const SPR = {};
const atlasData = window.__ATLAS__ || { sprites: {} };
function buildWhite(img) {
  const c = document.createElement('canvas'); c.width = img.width; c.height = img.height;
  const g = c.getContext('2d');
  g.drawImage(img, 0, 0);
  g.globalCompositeOperation = 'source-in';
  g.fillStyle = '#ffffff'; g.fillRect(0, 0, c.width, c.height);
  return c;
}
function tintCanvas(img, mul, add, src) {
  const c = document.createElement('canvas'); c.width = img.width; c.height = img.height;
  const g = c.getContext('2d');
  g.drawImage(img, 0, 0);
  const s0 = src ? src[0] : 0, s1 = src ? src[1] : 1, s2 = src ? src[2] : 2;
  try {
    const id = g.getImageData(0, 0, c.width, c.height), d = id.data;
    for (let i = 0; i < d.length; i += 4) {
      if (d[i + 3] === 0) continue;
      const r = d[i], gg = d[i + 1], b = d[i + 2];
      const q = [r, gg, b];
      d[i] = clamp(q[s0] * mul[0] + add[0], 0, 255);
      d[i + 1] = clamp(q[s1] * mul[1] + add[1], 0, 255);
      d[i + 2] = clamp(q[s2] * mul[2] + add[2], 0, 255);
    }
    g.putImageData(id, 0, 0);
  } catch (e) { /* getImageData unavailable: keep original colours */ }
  return c;
}
function makeVariant(baseName, newName, mul, add, src) {
  const b = SPR[baseName]; if (!b) return;
  const img = tintCanvas(b.img, mul, add, src);
  SPR[newName] = { img: img, white: buildWhite(img), fw: b.fw, fh: b.fh, ax: b.ax, ay: b.ay, h: b.h, anims: b.anims };
}
function loadAssets() {
  const names = Object.keys(atlasData.sprites);
  return Promise.all(names.map((n) => new Promise((resolve) => {
    const meta = atlasData.sprites[n];
    const img = new Image();
    img.onload = () => {
      SPR[n] = { img: img, white: buildWhite(img), fw: meta.fw, fh: meta.fh, ax: meta.ax, ay: meta.ay, h: meta.h, anims: meta.anims };
      resolve();
    };
    img.onerror = () => { resolve(); };
    img.src = meta.img;
  }))).then(() => {
    // colour variants derived from the base atlases (same silhouettes, new palettes)
    makeVariant('goblin', 'goblin_chief', [1.22, 0.68, 0.62], [26, 0, 0]);
    makeVariant('goblin', 'dark_goblin', [0.68, 0.74, 1.08], [4, 0, 26]);
    makeVariant('bandit', 'bandit_chief', [1.06, 0.66, 0.98], [22, 0, 26]);
    makeVariant('reaper2', 'fallen_priest', [1.35, 0.58, 0.72], [28, 0, 6]);
    makeVariant('orc', 'orc_guard', [1.18, 0.72, 0.62], [22, 0, 0]);
    // lava rift variants
    makeVariant('bat', 'fire_bat', [1.12, 0.82, 0.42], [12, 6, 0]);
    makeVariant('slime', 'lava_slime', [1.08, 0.62, 0.30], [0, 8, 14], [2, 1, 0]); // blue slime -> molten orange (swap R/B)
    makeVariant('knight', 'ink_knight', [0.45, 0.32, 0.34], [30, 6, 4]);
    makeVariant('angel2', 'flame_mage', [1.35, 0.55, 0.32], [40, 6, 0]);
    makeVariant('ogre', 'magma_ogre', [1.30, 0.50, 0.35], [40, 4, 0]);
    // frozen tundra variants
    makeVariant('wolf', 'snow_wolf', [0.65, 0.95, 1.30], [8, 30, 52]);
    makeVariant('goblin', 'frost_goblin', [0.56, 0.94, 0.82], [10, 18, 44], [0, 2, 1]); // green goblin -> icy blue (swap G/B)
    makeVariant('slime', 'frost_slime', [0.55, 0.95, 1.35], [6, 30, 56]);
    makeVariant('reaper2', 'frost_warlock', [0.45, 0.82, 1.30], [8, 30, 52]);
    makeVariant('angel3', 'frost_angel', [0.45, 0.80, 1.25], [8, 30, 52]);
    // toxic mire variants
    makeVariant('mushroom', 'toxic_shroom', [0.55, 1.00, 0.50], [8, 30, 0]);
    makeVariant('mushroom', 'shroom_king', [0.72, 0.40, 1.10], [24, 0, 44]);
    makeVariant('slime', 'toxic_slime', [0.70, 1.05, 0.50], [14, 36, 0]);
    makeVariant('goblin', 'swamp_goblin', [0.85, 0.95, 0.45], [18, 26, 0]);
    makeVariant('reaper2', 'blight_priest', [1.05, 0.65, 1.20], [24, 6, 38]);
  });
}

// ---------- data tables ----------
/*
 * Playable classes. Every atlas character is playable (10 total).
 *  melee  : true  -> basic attack is a frontal arc hit (hitRange px); false -> fires C.shot projectiles
 *  s1 / s2: skill definitions, dispatched by `kind`:
 *           whirl | nova  : radial burst around the player (mult, radius, optional lifesteal)
 *           charge        : invulnerable dash that damages everything it passes through (mult)
 *           heal          : instant heal (heal = fraction of maxHp) + optional invuln seconds + optional buff
 *           fan           : count projectiles spread over +-spread radians (mult each, speed, r, life, color)
 *           field         : lingering ground zone at front (radius, dur, tick, mult, color) dealing damage ticks
 *           drain         : radial burst that heals healFrac of the damage dealt
 *  weapons: names for the 4 item tiers (rolled on drops)
 *  select meta: brief / role / tags / desc / pick (shown on the class-select screen)
 */
const CLASSES = {
  warrior: {
    id: 'warrior', name: '见习骑士', clsName: '战士', brief: '近战 · 攻守均衡', sprite: 'knight', hudH: 66, spriteH: 104,
    hp: 150, atk: 15, def: 7, crit: 0.05, speed: 4.35, atkInterval: 0.50, atkAnim: 0.50, atkHit: 0.11,
    hpGrow: 19, atkGrow: 2.5, defGrow: 1.0, critGrow: 0.002,
    hitRange: 100, melee: true, atkIcon: '⚔', accent: '#ffd166', slashColor: 'rgba(255,250,225,0.95)',
    s1: { kind: 'whirl', name: '旋风斩', cd: 4.5, mult: 1.55, radius: 124, color: '#ffd166', icon: '✹', desc: '四周范围斩击，冷却 4.5 秒' },
    s2: { kind: 'charge', name: '英勇冲锋', cd: 6.0, mult: 1.9, color: '#ffd166', icon: '➤', desc: '突进撞击并短暂无敌，冷却 6 秒' },
    pick: '推荐新手', role: '近战 · 高生命 · 高防御', tags: ['近战爆发', '旋风斩', '冲锋突进'],
    desc: '手持长剑与盾牌的王国新兵。身板硬朗、容错高，贴近敌人打出一套连斩，冲到脸上也不怕。',
    weapons: ['铁剑', '精钢长剑', '秘银战刃', '龙牙巨剑'],
  },
  mage: {
    id: 'mage', name: '秘术师', clsName: '法师', brief: '远程 · 范围爆发', sprite: 'angel2', hudH: 64, spriteH: 100,
    hp: 100, atk: 19, def: 3, crit: 0.08, speed: 4.5, atkInterval: 0.60, atkAnim: 0.60, atkHit: 0.16,
    hpGrow: 11, atkGrow: 3.2, defGrow: 0.5, critGrow: 0.003,
    hitRange: 0, melee: false, atkIcon: '✦', accent: '#8fe3ff', slashColor: 'rgba(190,235,255,0.95)',
    shot: { color: '#8fe3ff', speed: 11.8, mult: 1.0, r: 14, life: 0.95 },
    s1: { kind: 'nova', name: '烈焰新星', cd: 5.0, mult: 2.0, radius: 154, color: '#ffb86c', icon: '✹', desc: '以自身为中心引爆烈焰，冷却 5 秒' },
    s2: { kind: 'heal', name: '治愈之泉', cd: 11.0, heal: 0.35, color: '#7ee787', icon: '♥', desc: '立即回复 35% 生命，冷却 11 秒' },
    pick: '进阶操作', role: '远程 · 高攻击 · 范围爆发', tags: ['远程消耗', '烈焰新星', '治愈之泉'],
    desc: '身披兜帽的神秘施法者。生命偏低但攻击成长最高，隔着安全距离倾泻法球，被围住时用新星清场并自我治疗。',
    weapons: ['橡木法杖', '水晶法杖', '秘银魔杖', '星辰法杖'],
  },
  ranger: {
    id: 'ranger', name: '暗影游侠', clsName: '猎人', brief: '远程 · 高暴击 · 高机动', sprite: 'bandit', hudH: 64, spriteH: 102,
    hp: 100, atk: 20, def: 3, crit: 0.16, speed: 5.1, atkInterval: 0.38, atkAnim: 0.38, atkHit: 0.10,
    hpGrow: 12, atkGrow: 3.0, defGrow: 0.5, critGrow: 0.004,
    hitRange: 0, melee: false, atkIcon: '➶', accent: '#ffd166', slashColor: 'rgba(255,225,150,0.95)',
    shot: { color: '#ffd166', speed: 13.2, mult: 0.9, r: 11, life: 0.8 },
    s1: { kind: 'fan', name: '千刃风暴', cd: 4.5, count: 5, spread: 0.52, mult: 0.85, speed: 12.5, r: 11, life: 0.72, color: '#ffd166', icon: '✹', desc: '扇形掷出 5 把飞刃，每把 85% 伤害' },
    s2: { kind: 'charge', name: '影袭', cd: 5.0, mult: 1.7, color: '#ffd166', icon: '➤', desc: '瞬步突进斩击并短暂无敌，冷却 5 秒' },
    pick: '高暴击', role: '远程 · 高暴击 · 高机动', tags: ['飞刃连射', '千刃风暴', '影袭'],
    desc: '来去如风的赏金猎人。出手快、移速高、天生高暴击，用飞刀风筝敌人，被贴身时用影袭穿过敌阵。',
    weapons: ['猎人短刃', '精钢飞刀', '秘银箭刃', '逐风神弩'],
  },
  necro: {
    id: 'necro', name: '死灵术士', clsName: '术士', brief: '远程 · 持续伤害 · 吸血', sprite: 'reaper2', hudH: 64, spriteH: 100,
    hp: 105, atk: 19, def: 4, crit: 0.07, speed: 4.3, atkInterval: 0.62, atkAnim: 0.62, atkHit: 0.17,
    hpGrow: 12, atkGrow: 3.3, defGrow: 0.6, critGrow: 0.003,
    hitRange: 0, melee: false, atkIcon: '✴', accent: '#8dff9e', slashColor: 'rgba(170,255,180,0.95)',
    shot: { color: '#8dff9e', speed: 10.6, mult: 1.0, r: 14, life: 1.0 },
    s1: { kind: 'field', name: '腐蚀领域', cd: 7.5, radius: 132, dur: 4.2, tick: 0.42, mult: 0.42, color: '#8dff9e', icon: '❂', desc: '在前方布下腐蚀领域，持续 4 秒伤害敌人' },
    s2: { kind: 'drain', name: '灵魂汲取', cd: 8.0, radius: 156, mult: 1.55, healFrac: 0.35, color: '#8dff9e', icon: '♥', desc: '吸取周围敌人的生命，回复伤害的 35%' },
    pick: '持续伤害', role: '远程 · 持续伤害 · 吸血', tags: ['腐蚀领域', '灵魂汲取', '高攻成长'],
    desc: '游走于矿洞深处的亡灵学者。腐蚀领域封路、幽冥弹点杀，被围住时以灵魂汲取边打边回血。',
    weapons: ['枯骨法杖', '幽冥骨杖', '噬魂权杖', '冥河之杖'],
  },
  berserker: {
    id: 'berserker', name: '狂战士', clsName: '蛮族', brief: '近战 · 高生命 · 吸血', sprite: 'orc', hudH: 66, spriteH: 104,
    hp: 170, atk: 18, def: 6, crit: 0.07, speed: 4.3, atkInterval: 0.52, atkAnim: 0.52, atkHit: 0.12,
    hpGrow: 21, atkGrow: 2.8, defGrow: 0.8, critGrow: 0.002,
    hitRange: 104, melee: true, atkIcon: '⚔', accent: '#ff8a5c', slashColor: 'rgba(255,170,130,0.95)',
    s1: { kind: 'whirl', name: '嗜血旋风', cd: 6.0, mult: 1.65, radius: 132, lifesteal: 0.22, color: '#ff8a5c', icon: '✹', desc: '旋转劈砍，回复造成伤害的 22%' },
    s2: { kind: 'heal', name: '战争咆哮', cd: 12.0, heal: 0.2, buffAtk: 0.35, buffSpd: 0.2, buffDur: 6.0, color: '#ff8a5c', icon: '❖', desc: '回复 20% 生命，6 秒内攻击 +35%、移速 +20%' },
    pick: '越战越勇', role: '近战 · 高生命 · 吸血狂暴', tags: ['嗜血旋风', '战争咆哮', '高生命成长'],
    desc: '来自矿洞的兽人战士。血越打越多，咆哮之后攻击与移速暴涨，适合喜欢正面硬刚、以战养战的玩家。',
    weapons: ['粗铁战斧', '双刃战斧', '狂怒巨斧', '血吼战斧'],
  },
  guardian: {
    id: 'guardian', name: '重装守卫', clsName: '盾卫', brief: '近战 · 最高防御 · 稳', sprite: 'ogre', hudH: 72, spriteH: 122,
    hp: 195, atk: 15, def: 12, crit: 0.03, speed: 3.9, atkInterval: 0.68, atkAnim: 0.68, atkHit: 0.16,
    hpGrow: 24, atkGrow: 2.2, defGrow: 1.5, critGrow: 0.0015,
    hitRange: 112, melee: true, atkIcon: '⚔', accent: '#d8a36a', slashColor: 'rgba(240,215,180,0.95)',
    s1: { kind: 'nova', name: '大地震击', cd: 6.5, mult: 1.35, radius: 158, color: '#d8a36a', icon: '✹', desc: '重砸地面，震伤周围所有敌人' },
    s2: { kind: 'heal', name: '钢铁壁垒', cd: 12.0, heal: 0.22, invuln: 1.6, color: '#9fd8ff', icon: '♥', desc: '回复 22% 生命并无敌 1.6 秒' },
    pick: '最稳前排', role: '近战 · 最高防御 · 控场', tags: ['大地震击', '钢铁壁垒', '超高生命'],
    desc: '身披厚重石甲的食人魔守卫。攻击与移速偏低，但生命和防御冠绝全场，是最不容易倒下的选择。',
    weapons: ['橡木巨锤', '铁铸战锤', '山岳重锤', '泰坦震锤'],
  },
  slime: {
    id: 'slime', name: '果冻勇士', clsName: '异种', brief: '近战/中程 · 弹性', sprite: 'slime', hudH: 44, spriteH: 64,
    hp: 135, atk: 16, def: 5, crit: 0.05, speed: 4.7, atkInterval: 0.46, atkAnim: 0.46, atkHit: 0.11,
    hpGrow: 16, atkGrow: 2.5, defGrow: 0.8, critGrow: 0.002,
    hitRange: 88, melee: true, atkIcon: '●', accent: '#8be36b', slashColor: 'rgba(190,255,160,0.95)',
    s1: { kind: 'fan', name: '黏液飞溅', cd: 4.0, count: 4, spread: 0.46, mult: 0.8, speed: 10.5, r: 13, life: 0.62, color: '#8be36b', icon: '✹', desc: '向前方喷出 4 团黏液，每团 80% 伤害' },
    s2: { kind: 'heal', name: '咕噜再生', cd: 10.0, heal: 0.35, invuln: 1.0, color: '#8be36b', icon: '♥', desc: '回复 35% 生命并无敌 1 秒' },
    pick: '趣味向', role: '近战 / 中程 · 均衡 · 弹性', tags: ['黏液飞溅', '咕噜再生', '远近皆可'],
    desc: '一只立志成为勇者的史莱姆。普攻近身弹撞，黏液飞溅可中距离清怪，残血时咕噜一声原地回满。',
    weapons: ['软泥拳套', '凝胶战锤', '黏黏重锤', '万象果冻'],
  },
  goblin: {
    id: 'goblin', name: '哥布林盗贼', clsName: '斥候', brief: '近战 · 极速 · 超高暴击', sprite: 'goblin', hudH: 56, spriteH: 96,
    hp: 95, atk: 15, def: 3, crit: 0.20, speed: 5.4, atkInterval: 0.34, atkAnim: 0.34, atkHit: 0.09,
    hpGrow: 11, atkGrow: 2.4, defGrow: 0.5, critGrow: 0.005,
    hitRange: 86, melee: true, atkIcon: '⚔', accent: '#b48cff', slashColor: 'rgba(215,190,255,0.95)',
    s1: { kind: 'field', name: '毒雾弹', cd: 6.0, radius: 120, dur: 3.2, tick: 0.38, mult: 0.38, color: '#b48cff', icon: '❂', desc: '在前方留下毒雾，持续伤害并封路' },
    s2: { kind: 'charge', name: '暗影步', cd: 5.0, mult: 2.0, color: '#b48cff', icon: '➤', desc: '急速突进背刺并短暂无敌，冷却 5 秒' },
    pick: '高风险高回报', role: '近战 · 极速 · 超高暴击', tags: ['毒雾弹', '暗影步', '极速连击'],
    desc: '弃暗投明的哥布林斥候。身板最脆，但攻速和移速极快、暴击率天生 20%，靠毒雾与暗影步七进七出。',
    weapons: ['生锈短匕', '淬毒匕首', '暗影双匕', '夜王之牙'],
  },
  seraph: {
    id: 'seraph', name: '炽天使', clsName: '圣职', brief: '远程 · 高攻击 · 庇护', sprite: 'angel3', hudH: 70, spriteH: 126,
    hp: 112, atk: 20, def: 4.5, crit: 0.08, speed: 4.4, atkInterval: 0.58, atkAnim: 0.58, atkHit: 0.15,
    hpGrow: 13, atkGrow: 3.3, defGrow: 0.6, critGrow: 0.003,
    hitRange: 0, melee: false, atkIcon: '✦', accent: '#ffe08a', slashColor: 'rgba(255,240,190,0.95)',
    shot: { color: '#ffe08a', speed: 11.4, mult: 1.05, r: 15, life: 1.0 },
    s1: { kind: 'nova', name: '审判光轮', cd: 5.5, mult: 1.9, radius: 158, color: '#ffe08a', icon: '✹', desc: '召唤光轮审判周围敌人，冷却 5.5 秒' },
    s2: { kind: 'heal', name: '圣光庇护', cd: 11.0, heal: 0.3, invuln: 1.3, color: '#ffe08a', icon: '♥', desc: '回复 30% 生命并无敌 1.3 秒' },
    pick: '全能远程', role: '远程 · 高攻击 · 圣光庇护', tags: ['审判光轮', '圣光庇护', '攻守兼备'],
    desc: '堕入凡间的炽天使。拥有法师级的输出与更硬的身板，圣光庇护让她在关键时刻既回血又无敌。',
    weapons: ['圣光短剑', '炽天使之剑', '圣裁长刃', '天穹圣剑'],
  },
  reaper: {
    id: 'reaper', name: '死神', clsName: '收割者', brief: '近战 · 高攻击 · 收割', sprite: 'reaper_ai', hudH: 68, spriteH: 110,
    hp: 125, atk: 23, def: 5, crit: 0.10, speed: 4.4, atkInterval: 0.64, atkAnim: 0.64, atkHit: 0.15,
    hpGrow: 15, atkGrow: 3.6, defGrow: 0.8, critGrow: 0.003,
    hitRange: 118, melee: true, atkIcon: '⚔', accent: '#ff6b6b', slashColor: 'rgba(255,150,150,0.95)',
    s1: { kind: 'drain', name: '灵魂收割', cd: 7.0, radius: 160, mult: 1.75, healFrac: 0.3, color: '#ff6b6b', icon: '✹', desc: '收割四周灵魂，回复造成伤害的 30%' },
    s2: { kind: 'fan', name: '冥河之矢', cd: 5.5, count: 3, spread: 0.34, mult: 0.95, speed: 12.0, r: 13, life: 0.85, color: '#ff6b6b', icon: '➤', desc: '向前方射出 3 支冥河箭矢，每支 95% 伤害' },
    pick: '高攻近战', role: '近战 · 最高攻击 · 边打边回', tags: ['灵魂收割', '冥河之矢', '全能终结者'],
    desc: '执镰行走于世间的死神。拥有全职业最高的攻击成长，近身重斩与灵魂收割让她越战越勇，远有冥河之矢补刀。',
    weapons: ['铁镰', '精钢镰刀', '幽冥巨镰', '终焉之镰'],
  },
};
const CLASS_ORDER = ['warrior', 'mage', 'ranger', 'necro', 'berserker', 'guardian', 'slime', 'goblin', 'seraph', 'reaper'];
// class passives (see docs/plan-v3.md §2) — always active, one per class, not upgradeable
const PASSIVES = {
  warrior:   { name: '骑士反击', desc: '每次受到伤害后 4 秒内，普攻与技能伤害 +20%（重复受击刷新时间）' },
  mage:      { name: '奥术共鸣', desc: '技能 K / L 伤害 +15%、冷却 -10%' },
  ranger:    { name: '致命瞄准', desc: '暴击率 +8%，暴击伤害 +25%（1.65 → 1.90）' },
  necro:     { name: '噬魂', desc: '击杀敌人回复 2.5% 最大生命，并让 K / L 冷却各减少 0.6 秒' },
  berserker: { name: '血怒', desc: '攻击力随已损生命提高：最多 +30%（满血 +0%，空血 +30%）' },
  guardian:  { name: '磐石', desc: '防御 +25%，受到的伤害额外 -8%' },
  slime:     { name: '弹性体质', desc: '最大生命 +12%，受到的伤害 -8%' },
  goblin:    { name: '拾荒本能', desc: '所有金币收入 +25%，暴击率 +6%' },
  seraph:    { name: '圣光不灭', desc: '受到致命伤害时免于死亡：生命变为 25% 上限并获得 1.5 秒无敌（冷却 60 秒）' },
  reaper:    { name: '终末宣告', desc: '对生命低于 35% 的敌人伤害 +30%' },
};
function passiveOf(cls) { return PASSIVES[cls] || PASSIVES.warrior; }
function addGold(n) {
  const p = player;
  if (!p || !(n > 0)) return 0;
  const g = Math.round(n * (p.cls === 'goblin' ? 1.25 : 1));
  p.gold += g;
  return g;
}

// ---------- universal movement arts (plan-v3 §3): bought in the shop's 3rd tab, usable by every class ----------
const DASH_CD = 2.0;            // Shift dodge cooldown (was 1.5)
const DASH_INVULN = 0.20;       // Shift dodge i-frames (was 0.32)
const DTAP_WINDOW = 0.28;       // double-tap window for 踏风步
const MOVE_KEYS = ['jump', 'dtap', 'glide', 'plunge'];
const MOVE_INFO = {
  jump: {
    name: '二段跳', icon: '⇧', max: 2, prices: [260, 680], air: [0, 1, 2], hgt: [0, Math.sqrt(0.92), 1],
    cur: (lv) => lv <= 0 ? '未学会' : (lv === 1 ? '空中可再跳 1 次（高度为一段跳的 92%）' : '空中可再跳 2 次（共 3 段跳，空中跳高度 100%）'),
    next: (lv) => lv <= 0 ? '空中可再跳 1 次（高度为一段跳的 92%）' : (lv === 1 ? '空中可再跳 2 次（共 3 段跳，高度提升到 100%）' : '已满级'),
  },
  dtap: {
    name: '踏风步', icon: '»', max: 2, prices: [300, 760], dur: [0, 0.09, 0.10], speed: [0, 13, 14], invuln: [0, 0.10, 0.14], cd: [0, 0.9, 0.7],
    cur: (lv) => lv <= 0 ? '未学会' : ('0.28s 内同向双击小冲刺：约 ' + Math.round(MOVE_INFO.dtap.speed[lv] * MOVE_INFO.dtap.dur[lv] * 60) + 'px · 无敌 ' + MOVE_INFO.dtap.invuln[lv].toFixed(2) + 's · 冷却 ' + MOVE_INFO.dtap.cd[lv].toFixed(1) + 's'),
    next: (lv) => lv <= 0 ? '双击同向小冲刺：约 70px · 无敌 0.10s · 冷却 0.9s' : (lv === 1 ? '约 84px · 无敌 0.14s · 冷却 0.7s' : '已满级'),
  },
  glide: {
    name: '御风滑翔', icon: '🪶', max: 1, prices: [420], maxT: 1.5, fall: 2.4, spdMul: 1.15,
    cur: (lv) => lv <= 0 ? '未学会' : '下落时按住跳跃键缓降（最大下落 2.4）· 水平移速 +15% · 每次离地最多 1.5s',
    next: (lv) => lv <= 0 ? '下落时按住跳跃键缓降（最大下落 2.4）· 水平移速 +15% · 每次离地最多 1.5s' : '已满级',
  },
  plunge: {
    name: '下落攻击', icon: '⬇', max: 1, prices: [340], mult: 1.30, radius: 78, stun: 0.12,
    cur: (lv) => lv <= 0 ? '未学会' : '空中按住 S/↓ 再按 J 下坠 · 落地范围伤害 普攻×1.30（半径 78）',
    next: (lv) => lv <= 0 ? '空中按住 S/↓ 再按 J 下坠 · 落地范围伤害 普攻×1.30（半径 78）' : '已满级',
  },
};
function moveLv(p, key) { return clamp(Math.floor((p && p.moves && p.moves[key]) || 0), 0, MOVE_INFO[key].max); }
function classAtkMul(p, m) {
  let mul = 1;
  if (p.cls === 'warrior' && p.pbT > 0) mul *= 1.20;
  if (p.cls === 'berserker') mul *= 1 + 0.30 * clamp(1 - p.hp / Math.max(1, p.maxHp), 0, 1);
  if (p.cls === 'reaper' && m && !m.dead && m.hp / Math.max(1, m.maxHp) < 0.35) mul *= 1.30;
  return mul;
}

/*
 * Enemy definitions. Stats are authored at def.lvl and scaled for higher spawn levels.
 *  h      : display height in px (already includes elite/boss scale)
 *  kind   : 'melee' (default) | 'hop' | 'ranged'
 */
const ENEMIES = {
  slime: { sprite: 'slime', name: '史莱姆', lvl: 1, hp: 38, atk: 7, def: 1, speed: 1.55, exp: 16, gold: [2, 5], range: 46, aggro: 230, windup: 0.42, recover: 0.9, h: 50, kind: 'hop' },
  goblin: { sprite: 'goblin', name: '哥布林', lvl: 2, hp: 52, atk: 10, def: 2, speed: 2.35, exp: 24, gold: [3, 7], range: 62, aggro: 275, windup: 0.42, recover: 0.95, h: 92 },
  goblin_chief: { sprite: 'goblin_chief', name: '哥布林首领', lvl: 4, hp: 300, atk: 22, def: 6, speed: 2.6, exp: 95, gold: [18, 28], range: 88, aggro: 9999, windup: 0.5, recover: 0.8, h: 140, boss: true, equipBoost: 1, moves: ['slam', 'summon'], summon: { type: 'slime', n: 2 }, title: '平原一霸' },
  bandit: { sprite: 'bandit', name: '森林山贼', lvl: 4, hp: 88, atk: 17, def: 4, speed: 3.0, exp: 46, gold: [6, 12], range: 66, aggro: 320, windup: 0.36, recover: 0.85, h: 100 },
  dark_goblin: { sprite: 'dark_goblin', name: '暗林哥布林', lvl: 4, hp: 76, atk: 16, def: 3, speed: 2.9, exp: 42, gold: [6, 11], range: 62, aggro: 300, windup: 0.38, recover: 0.8, h: 92 },
  bandit_chief: { sprite: 'bandit_chief', name: '山贼头目', lvl: 7, hp: 820, atk: 36, def: 10, speed: 3.3, exp: 240, gold: [45, 65], range: 92, aggro: 9999, windup: 0.4, recover: 0.65, h: 150, boss: true, equipBoost: 2, canCharge: true, moves: ['dash2', 'slam'], title: '森林掠夺者' },
  reaper2: { sprite: 'reaper2', name: '幽冥术士', lvl: 7, hp: 132, atk: 22, def: 4, speed: 1.8, exp: 84, gold: [10, 17], range: 300, keepMin: 180, keepMax: 300, aggro: 370, windup: 0.62, recover: 1.45, h: 96, ranged: true, kind: 'ranged', fan: 1, orbColor: '#8dff9e', orbSpeed: 4.3, orbDmg: 0.85 },
  orc: { sprite: 'orc', name: '兽人战士', lvl: 8, hp: 235, atk: 28, def: 7, speed: 1.85, exp: 112, gold: [13, 21], range: 76, aggro: 285, windup: 0.55, recover: 1.0, h: 104 },
  reaper_lord: { sprite: 'reaper3', name: '亡灵领主', lvl: 10, hp: 1050, atk: 42, def: 10, speed: 2.15, exp: 500, gold: [70, 100], range: 340, keepMin: 190, keepMax: 310, aggro: 9999, windup: 0.66, recover: 1.0, h: 160, ranged: true, kind: 'ranged', boss: true, equipBoost: 2, canCast: true, moves: ['ring', 'rain'], fan: 3, orbColor: '#ff7a7a', orbSpeed: 4.2, orbDmg: 0.8, title: '矿洞深处的亡者' },
  fallen_priest: { sprite: 'fallen_priest', name: '堕落祭司', lvl: 11, hp: 270, atk: 34, def: 8, speed: 2.0, exp: 190, gold: [20, 32], range: 310, keepMin: 190, keepMax: 310, aggro: 380, windup: 0.6, recover: 1.3, h: 98, ranged: true, kind: 'ranged', fan: 1, orbColor: '#ff8fb0', orbSpeed: 4.7, orbDmg: 0.85 },
  orc_guard: { sprite: 'orc_guard', name: '魔王亲卫', lvl: 12, hp: 380, atk: 39, def: 10, speed: 2.3, exp: 215, gold: [24, 36], range: 80, aggro: 310, windup: 0.5, recover: 0.9, h: 104 },
  ogre: { sprite: 'ogre', name: '食人魔', lvl: 13, hp: 920, atk: 45, def: 11, speed: 1.9, exp: 430, gold: [50, 80], range: 94, aggro: 320, windup: 0.62, recover: 1.0, h: 124, elite: true, equipBoost: 1 },
  angel_king: { sprite: 'angel3', name: '堕落天使王', lvl: 15, hp: 3400, atk: 56, def: 15, speed: 2.65, exp: 1400, gold: [220, 320], range: 122, aggro: 9999, windup: 0.58, recover: 0.7, h: 200, boss: true, equipBoost: 3, canCharge: true, canCast: true, moves: ['dash2', 'ring', 'rain'], fan: 5, orbColor: '#ffb86c', orbSpeed: 5.0, orbDmg: 0.8, title: '深渊的统治者' },
  // ---- lava rift ----
  fire_bat: { sprite: 'fire_bat', name: '烈焰蝠', lvl: 16, hp: 300, atk: 34, def: 9, speed: 3.3, exp: 230, gold: [26, 40], range: 58, aggro: 340, windup: 0.34, recover: 0.8, h: 78, kind: 'hop' , fx: { burn: 0.20, burnDur: 3 } },
  lava_slime: { sprite: 'lava_slime', name: '熔岩史莱姆', lvl: 16, hp: 340, atk: 32, def: 10, speed: 1.75, exp: 240, gold: [26, 40], range: 52, aggro: 280, windup: 0.45, recover: 0.9, h: 64, kind: 'hop' , fx: { burn: 0.20, burnDur: 3 } },
  magma_knight: { sprite: 'ink_knight', name: '黑曜石骑士', lvl: 17, hp: 560, atk: 40, def: 15, speed: 2.75, exp: 310, gold: [34, 52], range: 84, aggro: 330, windup: 0.46, recover: 0.82, h: 112 , fx: { burn: 0.20, burnDur: 3 } },
  flame_acolyte: { sprite: 'flame_mage', name: '炎术士', lvl: 18, hp: 360, atk: 40, def: 10, speed: 2.1, exp: 330, gold: [34, 52], range: 320, keepMin: 190, keepMax: 310, aggro: 390, windup: 0.58, recover: 1.25, h: 104, ranged: true, kind: 'ranged', fan: 2, orbColor: '#ff9a4d', orbSpeed: 4.9, orbDmg: 0.8 , fx: { burn: 0.15, burnDur: 3 } },
  lava_beast: { sprite: 'magma_ogre', name: '熔岩巨兽', lvl: 20, hp: 4500, atk: 70, def: 20, speed: 2.6, exp: 1200, gold: [180, 260], range: 128, aggro: 9999, windup: 0.62, recover: 0.72, h: 176, boss: true, equipBoost: 3, canCharge: true, moves: ['slam', 'dash2'], title: '火山深处的暴君' , fx: { burn: 0.20, burnDur: 3 } },
  // ---- frozen tundra ----
  snow_wolf: { sprite: 'snow_wolf', name: '冰原雪狼', lvl: 20, hp: 520, atk: 48, def: 12, speed: 4.1, exp: 420, gold: [40, 60], range: 70, aggro: 360, windup: 0.32, recover: 0.72, h: 96 , fx: { slow: 0.35, slowDur: 2.5 } },
  frost_goblin: { sprite: 'frost_goblin', name: '霜冻哥布林', lvl: 20, hp: 480, atk: 46, def: 11, speed: 3.0, exp: 400, gold: [40, 58], range: 66, aggro: 320, windup: 0.36, recover: 0.78, h: 96 , fx: { slow: 0.35, slowDur: 2.5 } },
  frost_slime: { sprite: 'frost_slime', name: '寒冰史莱姆', lvl: 21, hp: 560, atk: 46, def: 13, speed: 1.8, exp: 430, gold: [42, 62], range: 54, aggro: 290, windup: 0.44, recover: 0.9, h: 66, kind: 'hop' , fx: { slow: 0.35, slowDur: 2.5 } },
  frost_warlock: { sprite: 'frost_warlock', name: '冰霜术士', lvl: 22, hp: 500, atk: 52, def: 12, speed: 2.0, exp: 520, gold: [48, 70], range: 330, keepMin: 200, keepMax: 320, aggro: 400, windup: 0.6, recover: 1.25, h: 104, ranged: true, kind: 'ranged', fan: 2, orbColor: '#8fd8ff', orbSpeed: 5.0, orbDmg: 0.8 , fx: { slow: 0.35, slowDur: 2.5 } },
  frost_queen: { sprite: 'frost_angel', name: '霜之女王', lvl: 25, hp: 5800, atk: 78, def: 23, speed: 2.7, exp: 1600, gold: [240, 340], range: 130, aggro: 9999, windup: 0.56, recover: 0.68, h: 208, boss: true, equipBoost: 3, canCharge: true, canCast: true, moves: ['ring', 'rain'], rainKind: 'ice', fan: 5, orbColor: '#9fe2ff', orbSpeed: 5.2, orbDmg: 0.8, title: '永冻荒原的主宰' , fx: { slow: 0.35, slowDur: 2.5 }, orbFx: { freeze: 1.0 } },
  // ---- toxic mire ----
  toxic_shroom: { sprite: 'toxic_shroom', name: '毒菇妖', lvl: 25, hp: 640, atk: 56, def: 14, speed: 1.9, exp: 620, gold: [54, 78], range: 310, keepMin: 170, keepMax: 290, aggro: 390, windup: 0.62, recover: 1.3, h: 96, ranged: true, kind: 'ranged', fan: 1, orbColor: '#9dff6b', orbSpeed: 4.6, orbDmg: 0.85 , fx: { poison: 0.08, maxStacks: 5, poisonDur: 5, stacks: 1 } },
  toxic_slime: { sprite: 'toxic_slime', name: '剧毒史莱姆', lvl: 25, hp: 720, atk: 54, def: 15, speed: 1.85, exp: 600, gold: [54, 78], range: 56, aggro: 300, windup: 0.44, recover: 0.9, h: 68, kind: 'hop' , fx: { poison: 0.08, maxStacks: 5, poisonDur: 5, stacks: 1 } },
  swamp_goblin: { sprite: 'swamp_goblin', name: '沼泽潜行者', lvl: 26, hp: 680, atk: 60, def: 14, speed: 3.3, exp: 680, gold: [58, 84], range: 72, aggro: 350, windup: 0.34, recover: 0.74, h: 100 , fx: { poison: 0.08, maxStacks: 5, poisonDur: 5, stacks: 1 } },
  blight_priest: { sprite: 'blight_priest', name: '腐毒祭司', lvl: 27, hp: 700, atk: 64, def: 15, speed: 2.1, exp: 760, gold: [64, 92], range: 340, keepMin: 200, keepMax: 320, aggro: 410, windup: 0.6, recover: 1.25, h: 106, ranged: true, kind: 'ranged', fan: 3, orbColor: '#c07bff', orbSpeed: 4.8, orbDmg: 0.75 , fx: { poison: 0.08, maxStacks: 5, poisonDur: 5, stacks: 1 } },
  shroom_king: { sprite: 'shroom_king', name: '毒菇王', lvl: 30, hp: 7600, atk: 90, def: 26, speed: 2.3, exp: 2400, gold: [320, 460], range: 360, keepMin: 200, keepMax: 330, aggro: 9999, windup: 0.66, recover: 0.95, h: 220, ranged: true, kind: 'ranged', boss: true, equipBoost: 3, canCast: true, moves: ['ring', 'summon', 'rain'], summon: { type: 'toxic_shroom', n: 2 }, rainKind: 'toxic', fan: 5, orbColor: '#b6ff5c', orbSpeed: 5.2, orbDmg: 0.85, title: '瘴气沼泽的腐化之源' , fx: { poison: 0.08, maxStacks: 5, poisonDur: 5, stacks: 2 } },
};

const MAPS = [
  { id: 0, name: '青草平原', tag: '1-3 级', sub: '哥布林与史莱姆的乐园', theme: 'plains', seed: 1107, worldW: 4200,
    pools: [{ t: 'slime', w: 55, lv: [1, 2] }, { t: 'goblin', w: 45, lv: [1, 2] }],
    platPools: [{ t: 'goblin', w: 100, lv: [1, 2] }], platMob: 0.5, platReward: 0.5,
    spawnStart: 520, spawnEnd: 3040, spawnStep: 300,
    boss: 'goblin_chief', bossLv: 4, bossX: 3880, recPower: 230 },
  { id: 1, name: '幽暗森林', tag: '4-6 级', sub: '山贼与暗林哥布林盘踞的密林', theme: 'forest', seed: 2309, worldW: 4700,
    pools: [{ t: 'bandit', w: 50, lv: [4, 5] }, { t: 'dark_goblin', w: 50, lv: [4, 5] }],
    platPools: [{ t: 'dark_goblin', w: 100, lv: [4, 5] }], platMob: 0.5, platReward: 0.5,
    spawnStart: 560, spawnEnd: 3540, spawnStep: 310,
    boss: 'bandit_chief', bossLv: 7, bossX: 4380, recPower: 330 },
  { id: 2, name: '腐朽矿洞', tag: '7-10 级', sub: '亡灵与兽人在此徘徊', theme: 'mine', seed: 3713, worldW: 5200,
    pools: [{ t: 'reaper2', w: 48, lv: [7, 8] }, { t: 'orc', w: 52, lv: [7, 9] }],
    platPools: [{ t: 'reaper2', w: 100, lv: [7, 9] }], platMob: 0.55, platReward: 0.55,
    spawnStart: 620, spawnEnd: 4040, spawnStep: 320,
    boss: 'reaper_lord', bossLv: 10, bossX: 4880, recPower: 430 },
  { id: 3, name: '魔王城堡', tag: '11-15 级', sub: '堕落天使王的王座之间', theme: 'castle', seed: 5321, worldW: 5100,
    pools: [{ t: 'fallen_priest', w: 48, lv: [11, 12] }, { t: 'orc_guard', w: 50, lv: [11, 12] }, { t: 'ogre', w: 14, lv: [12, 13] }],
    platPools: [{ t: 'fallen_priest', w: 100, lv: [11, 12] }], platMob: 0.55, platReward: 0.55,
    spawnStart: 640, spawnEnd: 3960, spawnStep: 350,
    boss: 'angel_king', bossLv: 15, bossX: 4780, recPower: 560 },
  { id: 4, name: '熔岩裂谷', tag: '16-19 级', sub: '烈焰蝠与黑曜石骑士盘踞的火山裂谷', theme: 'lava', seed: 6131, worldW: 5600,
    pools: [{ t: 'fire_bat', w: 30, lv: [16, 17] }, { t: 'lava_slime', w: 25, lv: [16, 17] }, { t: 'magma_knight', w: 25, lv: [16, 18] }, { t: 'flame_acolyte', w: 20, lv: [17, 18] }],
    platPools: [{ t: 'flame_acolyte', w: 55, lv: [17, 18] }, { t: 'fire_bat', w: 45, lv: [16, 17] }], platMob: 0.6, platReward: 0.6,
    spawnStart: 660, spawnEnd: 4420, spawnStep: 340,
    boss: 'lava_beast', bossLv: 20, bossX: 5280, recPower: 720, hazard: '⚠ 敌方攻击附带灼烧' },
  { id: 5, name: '冰封雪原', tag: '20-24 级', sub: '雪狼与冰霜术士游荡的永冻荒原', theme: 'ice', seed: 7213, worldW: 5800,
    pools: [{ t: 'snow_wolf', w: 30, lv: [20, 22] }, { t: 'frost_goblin', w: 30, lv: [20, 21] }, { t: 'frost_slime', w: 20, lv: [20, 22] }, { t: 'frost_warlock', w: 20, lv: [21, 23] }],
    platPools: [{ t: 'frost_warlock', w: 60, lv: [21, 23] }, { t: 'frost_goblin', w: 40, lv: [20, 21] }], platMob: 0.6, platReward: 0.6,
    spawnStart: 680, spawnEnd: 4620, spawnStep: 350,
    boss: 'frost_queen', bossLv: 25, bossX: 5480, recPower: 850, hazard: '⚠ 敌方攻击附带迟缓，首领冰弹可冻结' },
  { id: 6, name: '剧毒沼泽', tag: '25-29 级', sub: '毒菇与腐沼祭司滋生的瘴气泥潭', theme: 'toxic', seed: 8317, worldW: 6000,
    pools: [{ t: 'toxic_shroom', w: 30, lv: [25, 27] }, { t: 'toxic_slime', w: 25, lv: [25, 27] }, { t: 'swamp_goblin', w: 25, lv: [25, 27] }, { t: 'blight_priest', w: 20, lv: [26, 28] }],
    platPools: [{ t: 'toxic_shroom', w: 70, lv: [25, 27] }, { t: 'blight_priest', w: 30, lv: [26, 28] }], platMob: 0.6, platReward: 0.6,
    spawnStart: 700, spawnEnd: 4820, spawnStep: 360,
    boss: 'shroom_king', bossLv: 30, bossX: 5680, recPower: 1020, hazard: '⚠ 敌方攻击附带可叠加的中毒' },
];
const LAST_MAP = MAPS.length - 1;

const RARITIES = [
  { name: '普通', color: '#dfe5f2', cls: '' },
  { name: '精良', color: '#7ee787', cls: 'green' },
  { name: '稀有', color: '#6cb6ff', cls: 'blue' },
  { name: '史诗', color: '#d2a8ff', cls: 'purple' },
  { name: '传说', color: '#ffb86c', cls: 'gold' },
];
const ARMOR_NAMES = ['粗布衣', '硬皮甲', '锁子甲', '秘银胸甲', '龙鳞战甲'];

// difficulty tiers (see docs/plan-v3.md §1) — normal equals the original balance
const DIFFS = [
  { id: 'easy',    name: '简单', color: '#7ee787', cls: 'green',  hp: 0.70, atk: 0.70, def: 0.85, speed: 0.88, atkRate: 0.85, count: 0.75, exp: 0.80, gold: 0.85, gearRate: 0.90, ilvlBonus: 0, recPower: 0.80 },
  { id: 'normal',  name: '中等', color: '#6cb6ff', cls: 'blue',   hp: 1.00, atk: 1.00, def: 1.00, speed: 1.00, atkRate: 1.00, count: 1.00, exp: 1.00, gold: 1.00, gearRate: 1.00, ilvlBonus: 0, recPower: 1.00 },
  { id: 'hard',    name: '困难', color: '#ffb86c', cls: 'gold',   hp: 1.35, atk: 1.25, def: 1.10, speed: 1.08, atkRate: 1.12, count: 1.15, exp: 1.25, gold: 1.15, gearRate: 1.10, ilvlBonus: 1, recPower: 1.20 },
  { id: 'hell',    name: '地狱', color: '#ff6b6b', cls: 'red',    hp: 1.80, atk: 1.55, def: 1.20, speed: 1.16, atkRate: 1.25, count: 1.30, exp: 1.55, gold: 1.35, gearRate: 1.20, ilvlBonus: 1, recPower: 1.45 },
  { id: 'inferno', name: '炼狱', color: '#c084fc', cls: 'purple', hp: 2.40, atk: 1.95, def: 1.35, speed: 1.24, atkRate: 1.40, count: 1.45, exp: 1.90, gold: 1.60, gearRate: 1.35, ilvlBonus: 2, recPower: 1.80 },
];
let selDiff = 'normal';
function diffById(id) { for (const d of DIFFS) if (d.id === id) return d; return DIFFS[1]; }
function curDiff() { return diffById(profile ? profile.diff : selDiff); }
function diffMul(key) { return curDiff()[key]; }
// ---------- boss power & phase helpers (plan-v3 §4.1) ----------
// power = round(atk*4 + maxHp*0.08 + def*3 + lvl*10 + moveCount*60 + (canCharge?80:0) + (canCast?80:0))
function bossPowerOf(def, st) {
  const n = (def.moves || []).length;
  return Math.round(st.atk * 4 + st.maxHp * 0.08 + st.def * 3 + st.lvl * 10 + n * 60 + (def.canCharge ? 80 : 0) + (def.canCast ? 80 : 0));
}
function bossPower(m) {
  return bossPowerOf(m.def, { atk: m.atk, maxHp: m.maxHp, def: m.defStat, lvl: m.lvl });
}
function bossStatsAt(mapIdx, diffId) {
  const mp = MAPS[mapIdx], def = ENEMIES[mp.boss];
  const D = diffId ? diffById(diffId) : curDiff();
  const lvl = Math.max(def.lvl, mp.bossLv || def.lvl), dl = lvl - def.lvl;
  const maxHp = Math.round(def.hp * (1 + 0.16 * dl) * D.hp);
  const atk = Math.round(def.atk * (1 + 0.13 * dl) * D.atk);
  const defStat = Math.round(def.def * (1 + 0.12 * dl) * D.def);
  return { name: def.name, lvl: lvl, maxHp: maxHp, atk: atk, def: defStat, speed: +(def.speed * D.speed).toFixed(3), power: bossPowerOf(def, { atk: atk, maxHp: maxHp, def: defStat, lvl: lvl }) };
}
function recPowerOf(mapIdx, diffId) {
  const D = diffId ? diffById(diffId) : curDiff();
  return Math.round((MAPS[mapIdx].recPower || 0) * D.recPower);
}
const BOSS_PHASE2 = 0.5, BOSS_PHASE3 = 0.25;
// ---------- boss mechanic pool (plan-v3 §4.2) ----------
const MECH_CD = { slam: [9.0, 6.5, 5.0], ring: [10.0, 7.0, 5.2], rain: [11.0, 7.8, 5.8] };
const MECH_INIT = 1.8;
function ringCountOf(m) {
  const id = curDiff().id;
  return 8 + (m.enraged ? 2 : 0) + (id === 'hard' || id === 'hell' || id === 'inferno' ? 2 : 0) + (m.desperate ? 2 : 0);
}
function rainCountOf() {
  const id = curDiff().id;
  return id === 'hell' || id === 'inferno' ? 5 : id === 'hard' ? 4 : 3;
}
function phaseIdx(m) { return clamp((m.phase || 1) - 1, 0, 2); }
function beginMechanic(m, key, dir) {
  m.action = key; m.actionT = 0; m.actHit = false; m.state = 'attack';
  if (dir) m.face = dir;
  if (MECH_CD[key]) m.moveCd[key] = MECH_CD[key][phaseIdx(m)] * (m.cdMul || 1);
}
function bossDash2(m, wasSecond) {
  if (wasSecond || !(m.def.moves || []).includes('dash2')) { m.chargePhase = 0; return false; }
  m.chargePhase = 2; m.face = -m.face; m.actHit = false; m.action = 'charge'; m.actionT = m.windup * 0.45;
  ring(m.x, m.y - 40, 70, '#ffb86c', 0.25, { width: 4 });
  SFX.bossRoar();
  return true;
}
function bossMinionsAlive() {
  return world ? world.mobs.filter((m) => m.minion && !m.dead && m.state !== 'die').length : 0;
}
function clearBossExtras() {
  if (!world) return;
  world.waves.length = 0; world.marks.length = 0;
  for (const m of world.mobs) if (m.minion && !m.dead) { m.dead = true; m.state = 'die'; }
  world.mobs = world.mobs.filter((m) => !m.minion);
}
function doSummon(m) {
  const cfg = m.def.summon;
  if (!cfg || m.summoned) return 0;
  m.summoned = true;
  const cnt = cfg.n || 2, baseLv = Math.max(1, m.lvl - 2);
  let spawned = 0;
  for (let i = 0; i < cnt; i++) {
    const side = i % 2 === 0 ? -1 : 1;
    const off = 60 + Math.floor(i / 2) * 70;
    const sx = clamp(m.x + side * off, world.arenaL + 70, world.arenaR - 70);
    const mm = makeMob(cfg.type, baseLv, sx);
    mm.minion = true; mm.aggroed = true; mm.x = sx; mm.y = GROUND_Y; mm.gy = GROUND_Y; mm.homeX = sx;
    mm.boundL = world.arenaL + 30; mm.boundR = world.arenaR - 30;
    mm.state = 'chase'; mm.atkCd = 0.7 + i * 0.35; mm.alertT = 0;
    world.mobs.push(mm);
    ring(sx, GROUND_Y - 16, 54, '#c084fc', 0.45, { width: 4 });
    sparkle(sx, GROUND_Y - 34, '#c084fc', 12);
    spawned++;
  }
  if (spawned) { toast('⚠ ' + m.name + ' 召唤了随从！', 'red'); SFX.bossRoar(); shakeAdd(6); }
  return spawned;
}
function updateHazards(dt, f) {
  const w = world, p = player;
  if (!w) return;
  // ground shockwaves (jump to dodge)
  for (let i = w.waves.length - 1; i >= 0; i--) {
    const wv = w.waves[i];
    wv.t += dt;
    wv.x += wv.vx * f; wv.travel += Math.abs(wv.vx) * f;
    if (Math.random() < 0.6) w.particles.push({ x: wv.x + rand(-8, 8), y: GROUND_Y - rand(2, 16), vx: -wv.dir * rand(0.4, 1.2), vy: rand(-2.2, -0.6), g: 0.08, drag: 0.97, life: rand(0.25, 0.5), max: 0.5, size: rand(3, 6), color: pick([wv.color, '#fff1c9']), glow: true });
    if (!wv.hit && !p.dead && Math.abs(p.x - wv.x) <= wv.r + 10 && p.y > GROUND_Y - 46) {
      wv.hit = true;
      hurtPlayer(wv.dmg, wv.dir, wv.fx);
    }
    if (wv.travel >= wv.maxTravel || wv.x < w.arenaL - 10 || wv.x > w.arenaR + 10) w.waves.splice(i, 1);
  }
  // telegraphed rain circles (shrink, then burst)
  for (let i = w.marks.length - 1; i >= 0; i--) {
    const mk = w.marks[i];
    mk.t += dt;
    if (!mk.done && mk.t >= mk.delay + mk.dur) {
      mk.done = true;
      w.rings.push({ x: mk.x, y: GROUND_Y - 10, r: 12, maxR: mk.r + 6, color: mk.color, life: 0.32, max: 0.32, width: 6, flat: true });
      w.rings.push({ x: mk.x, y: GROUND_Y - 10, r: 8, maxR: mk.r * 0.6, color: '#ffffff', life: 0.24, max: 0.24, width: 4, flat: true });
      burst(mk.x, GROUND_Y - 14, 14, [mk.color, '#fff1c9', '#ffffff'], 5, { up: -2.6, g: 0.18, size: 6 });
      shakeAdd(6); SFX.bossSlam();
      if (!p.dead && Math.abs(p.x - mk.x) <= mk.r) hurtPlayer(mk.dmg, p.x < mk.x ? -1 : 1, mk.fx);
    }
    if (mk.t >= mk.delay + mk.dur + 0.3) w.marks.splice(i, 1);
  }
}
function diffSummary(d) {
  if (d.id === 'normal') return '标准体验：怪物与掉落均为 ×1.00（原版数值）';
  const parts = ['怪物生命 ×' + d.hp.toFixed(2), '攻击 ×' + d.atk.toFixed(2), '防御 ×' + d.def.toFixed(2), '移速 ×' + d.speed.toFixed(2), '攻速 ×' + d.atkRate.toFixed(2), '数量 ×' + d.count.toFixed(2), '升级经验 ×' + d.exp.toFixed(2), '金币 ×' + d.gold.toFixed(2)];
  if (d.ilvlBonus > 0) parts.push('掉落装等 +' + d.ilvlBonus);
  return parts.join(' · ');
}
function diffShort(d) {
  if (d.id === 'normal') return '标准数值（怪物与掉落 ×1.00）';
  const parts = ['怪物生命 ×' + d.hp.toFixed(2), '攻击 ×' + d.atk.toFixed(2), '移速 ×' + d.speed.toFixed(2), '数量 ×' + d.count.toFixed(2), '升级经验 ×' + d.exp.toFixed(2), '金币 ×' + d.gold.toFixed(2)];
  if (d.ilvlBonus > 0) parts.push('掉落装等 +' + d.ilvlBonus);
  return parts.join(' · ');
}
function diffToastTxt(d) {
  if (d.id === 'normal') return '⚔ 难度：中等 · 标准数值（怪物与掉落 ×1.00）';
  const parts = ['怪物生命 ×' + d.hp.toFixed(2), '攻击 ×' + d.atk.toFixed(2), '数量 ×' + d.count.toFixed(2), '升级经验 ×' + d.exp.toFixed(2)];
  if (d.ilvlBonus > 0) parts.push('掉落装等 +' + d.ilvlBonus);
  return '⚔ 难度：' + d.name + ' · ' + parts.join(' · ');
}

// ---------- state ----------
let state = 'loading';            // loading | title | select | play | pause | shop | dead | victory
let savedProfile = null;          // profile loaded from localStorage at boot
let profile = null;               // active run profile (persisted)
let curMap = 0;
let player = null;
let world = null;                 // runtime world of current map
let camX = 0, worldTime = 0, gt = 0;
let shake = 0, hurtFlash = 0, whiteFlash = 0, hitstop = 0;
let saveTimer = 0, hudPortraitT = 0;
const hudCache = {};
let modalReturn = null;           // 'title' | 'select' when help/credits opened over them
let attractT = 0;
const keys = {};
let uidSeq = 0;

// ---------- profile & save ----------
// ---------- skill training (see docs/plan-v2.md §4) ----------
const SKILL_MAX = 5;
const SKILL_COSTS = [1, 1, 2, 2, 3];      // skill points needed to reach Lv.1 .. Lv.5
const TALENT_KEYS = ['atk', 's1', 's2'];
const TALENT_NAMES = { atk: '战技精通', s1: '奥义精研', s2: '终极专精' };
function skillLv(p, key) { return clamp(Math.floor((p && p.skills && p.skills[key]) || 0), 0, SKILL_MAX); }
function nextSkillCost(lv) { return lv >= SKILL_MAX ? 0 : SKILL_COSTS[lv]; }
function investedPoints(lv) { let s = 0; for (let i = 0; i < lv && i < SKILL_COSTS.length; i++) s += SKILL_COSTS[i]; return s; }
function totalInvested(p) { return investedPoints(skillLv(p, 'atk')) + investedPoints(skillLv(p, 's1')) + investedPoints(skillLv(p, 's2')); }
function resetCost(p) { return 200 + 50 * totalInvested(p); }
function basicAtkMul(p) { return 1 + 0.08 * skillLv(p, 'atk'); }
function basicAtkInterval(p) { return p.C.atkInterval * (1 - 0.02 * skillLv(p, 'atk')); }
// scale a copy of a class skill (s1/s2) for talent level lv — base CLASSES data is never mutated
function scaleSkill(base, lv) {
  if (!lv) return base;
  const sk = Object.assign({}, base);
  if (sk.mult != null) sk.mult = +(base.mult * (1 + 0.10 * lv)).toFixed(4);
  if (sk.cd != null) sk.cd = Math.max(base.cd * 0.70, +(base.cd * (1 - 0.04 * lv)).toFixed(4));
  if (sk.radius != null) sk.radius = Math.round(base.radius * (1 + 0.04 * lv));
  if (sk.count != null) sk.count = base.count + (lv >= 3 ? 1 : 0) + (lv >= 5 ? 1 : 0);
  if (sk.heal != null) sk.heal = +(base.heal + 0.03 * lv).toFixed(4);
  if (sk.invuln != null) sk.invuln = +(base.invuln + 0.05 * lv).toFixed(3);
  if (sk.lifesteal != null) sk.lifesteal = +(base.lifesteal + 0.03 * lv).toFixed(4);
  if (sk.healFrac != null) sk.healFrac = +(base.healFrac + 0.03 * lv).toFixed(4);
  if (sk.buffAtk != null) sk.buffAtk = +(base.buffAtk + 0.03 * lv).toFixed(4);
  if (sk.buffDur != null) sk.buffDur = +(base.buffDur + 0.4 * lv).toFixed(3);
  if (sk.dur != null) sk.dur = +(base.dur + 0.2 * lv).toFixed(3);
  return sk;
}
function effSkill(p, idx) {
  const sk = Object.assign({}, scaleSkill(idx === 0 ? p.C.s1 : p.C.s2, skillLv(p, idx === 0 ? 's1' : 's2')));
  // 秘术师被动「奥术共鸣」：技能伤害 +15%、冷却 -10%
  if (p.cls === 'mage') {
    if (sk.mult != null) sk.mult = +(sk.mult * 1.15).toFixed(4);
    if (sk.cd != null) sk.cd = +(sk.cd * 0.90).toFixed(4);
  }
  return sk;
}

function newProfile(cls, diff) {
  return { cls: cls, diff: diffById(diff || 'normal').id, lvl: 1, exp: 0, gold: 0, sp: 0, skills: { atk: 0, s1: 0, s2: 0 }, spTip: false, moves: { jump: 0, dtap: 0, glide: 0, plunge: 0 }, equip: { weapon: null, armor: null }, upg: { atk: 0, def: 0, pot: 0 }, cleared: MAPS.map(() => false), map: 0, time: 0, kills: 0, finished: false };
}
function loadSave() {
  try {
    const raw = localStorage.getItem(SAVE_KEY);
    if (!raw) return null;
    const p = JSON.parse(raw);
    if (!p || !CLASSES[p.cls]) return null;
    // older saves (4 maps) are upgraded by padding the cleared array with false
    if (!Array.isArray(p.cleared)) p.cleared = [];
    while (p.cleared.length < MAPS.length) p.cleared.push(false);
    if (p.cleared.length > MAPS.length) p.cleared.length = MAPS.length;
    if (!p.equip) p.equip = { weapon: null, armor: null };
    if (typeof p.sp !== 'number') p.sp = 0;
    if (!p.upg || typeof p.upg !== 'object') p.upg = { atk: 0, def: 0, pot: 0 };
    for (const k of ['atk', 'def', 'pot']) p.upg[k] = clamp(Math.floor(+p.upg[k] || 0), 0, 10);
    if (!p.skills || typeof p.skills !== 'object') p.skills = { atk: 0, s1: 0, s2: 0 };
    for (const k of TALENT_KEYS) p.skills[k] = clamp(Math.floor(+p.skills[k] || 0), 0, SKILL_MAX);
    if (typeof p.spTip !== 'boolean') p.spTip = false;
    if (!p.moves || typeof p.moves !== 'object') p.moves = { jump: 0, dtap: 0, glide: 0, plunge: 0 };
    for (const k of MOVE_KEYS) p.moves[k] = clamp(Math.floor(+p.moves[k] || 0), 0, MOVE_INFO[k].max);
    p.diff = diffById(p.diff).id;
    return p;
  } catch (e) { return null; }
}
function saveProfile() {
  if (!profile) return;
  profile.diff = diffById(profile.diff).id;
  profile.map = curMap;
  if (player) {
    profile.lvl = player.lvl; profile.exp = player.exp || 0; profile.gold = player.gold || 0; profile.sp = player.sp || 0;
    profile.equip = { weapon: player.equip.weapon || null, armor: player.equip.armor || null };
    profile.upg = { atk: (player.upg && player.upg.atk) || 0, def: (player.upg && player.upg.def) || 0, pot: (player.upg && player.upg.pot) || 0 };
    profile.skills = { atk: (player.skills && player.skills.atk) || 0, s1: (player.skills && player.skills.s1) || 0, s2: (player.skills && player.skills.s2) || 0 };
    profile.moves = { jump: moveLv(player, 'jump'), dtap: moveLv(player, 'dtap'), glide: moveLv(player, 'glide'), plunge: moveLv(player, 'plunge') };
    profile.hp = Math.round(player.hp);
  }
  try { localStorage.setItem(SAVE_KEY, JSON.stringify(profile)); } catch (e) { /* storage may be unavailable */ }
}
function unlockedMax() {
  // highest map index reachable: a map is unlocked if it's 0 or the previous one is cleared
  if (!profile) return 0;
  let m = 0;
  for (let i = 0; i < MAPS.length; i++) { if (i === 0 || profile.cleared[i - 1]) m = i; }
  return m;
}

// ---------- derived stats & player ----------
function recalcStats(p, keepHpRatio) {
  const C = CLASSES[p.cls];
  const lv = p.lvl - 1;
  const w = p.equip.weapon, a = p.equip.armor;
  const oldMax = p.maxHp || 1;
  const up = p.upg || { atk: 0, def: 0, pot: 0 };
  const upAtk = up.atk || 0, upDef = up.def || 0;
  // class passives: 果冻勇士 最大生命 +12%、重装守卫 防御 +25%、暗影游侠 / 哥布林盗贼 暴击加成
  p.maxHp = Math.round((C.hp + lv * C.hpGrow + (a ? a.hp || 0 : 0) + 10 * upDef) * (p.cls === 'slime' ? 1.12 : 1));
  p.atk = Math.round((C.atk + lv * C.atkGrow + (w ? w.atk || 0 : 0)) * (1 + 0.02 * upAtk) * 10) / 10;
  p.def = Math.round((C.def + lv * C.defGrow + (a ? a.def || 0 : 0) + upDef) * (p.cls === 'guardian' ? 1.25 : 1) * 10) / 10;
  p.crit = clamp(C.crit + lv * C.critGrow + (p.cls === 'ranger' ? 0.08 : 0) + (p.cls === 'goblin' ? 0.06 : 0), 0, 0.6);
  p.critMul = p.cls === 'ranger' ? 1.90 : 1.65;
  p.power = Math.round(p.atk * 3.0 + p.maxHp * 0.35 + p.def * 2.0 + p.crit * 100 * 1.2 + p.lvl * 6);
  if (keepHpRatio && typeof p.hp === 'number') {
    p.hp = Math.min(p.maxHp, Math.round(p.hp / oldMax * p.maxHp));
  }
}
function expNeed(lv) { return Math.floor((38 * Math.pow(lv, 1.55) + 32) * diffMul('exp')); }

function makePlayer(cls, prof) {
  const C = CLASSES[cls];
  const p = {
    cls: cls, C: C,
    x: 110, y: GROUND_Y, vx: 0, vy: 0, face: 1, onGround: true,
    lvl: prof.lvl || 1, exp: prof.exp || 0, gold: prof.gold || 0, sp: prof.sp || 0,
    equip: { weapon: prof.equip && prof.equip.weapon ? prof.equip.weapon : null, armor: prof.equip && prof.equip.armor ? prof.equip.armor : null },
    upg: { atk: (prof.upg && prof.upg.atk) || 0, def: (prof.upg && prof.upg.def) || 0, pot: (prof.upg && prof.upg.pot) || 0 },
    skills: { atk: clamp((prof.skills && prof.skills.atk) || 0, 0, SKILL_MAX), s1: clamp((prof.skills && prof.skills.s1) || 0, 0, SKILL_MAX), s2: clamp((prof.skills && prof.skills.s2) || 0, 0, SKILL_MAX) },
    moves: { jump: moveLv(prof, 'jump'), dtap: moveLv(prof, 'dtap'), glide: moveLv(prof, 'glide'), plunge: moveLv(prof, 'plunge') },
    hp: 1, maxHp: 1, atk: 1, def: 1, crit: 0, power: 0,
    state: 'idle', stateT: 0, animT: 0, castKind: '', castHit: false, castDur: 0,
    atkCd: 0, skillCd: [0, 0], dashCd: 0, dashT: 0, mvDashCd: 0, mvDashT: 0, mvDashSpd: 0, mvDashLeft: 0, mvDashDir: 1, potionCd: 0, invuln: 0, hurtT: 0, pbT: 0, cheatDeathCd: 0, critMul: 1.65,
    airJumpsLeft: 0, glideT: 0, gliding: false, plunging: false, plungeUsed: false, plungeT: 0, dtapDir: 0, dtapT: -9,
    jumpBuf: 0, coyote: 0, jumping: false, dropT: 0, attackHitDone: false, attackSerial: 0,
    charge: false, chargeSerial: 0, dead: false, hitCombo: 0,
    castSk: null, castIdx: 0, buffT: 0, buffAtk: 0, buffSpd: 0, buffColor: '#ff8a5c', chargeColor: null,
    burnT: 0, burnDps: 0, burnLeft: 0, burnTick: 0, slowT: 0, slowAmt: 0.35, freezeT: 0, freezeImmT: 0,
    poisonT: 0, poisonStacks: 0, poisonMax: 5, poisonUnit: 0, poisonLeft: 0, poisonTick: 0,
  };
  recalcStats(p, false);
  p.airJumpsLeft = p.moves.jump;
  p.hp = prof.hp ? clamp(prof.hp, 1, p.maxHp) : p.maxHp;
  return p;
}

// ---------- equipment ----------
function rollRarity(boost) {
  const r = Math.random() + (boost || 0) * 0.1;
  let ri = 0;
  if (r > 0.985) ri = 4; else if (r > 0.9) ri = 3; else if (r > 0.72) ri = 2; else if (r > 0.4) ri = 1;
  if (boost >= 3) ri = Math.max(ri, 3);
  else if (boost === 2) ri = Math.max(ri, 2);
  else if (boost >= 1) ri = Math.max(ri, 1);
  return ri;
}
function rollEquip(ilvl, boost, cls) {
  ilvl = Math.max(1, Math.round(ilvl));
  const ri = rollRarity(boost);
  const slot = Math.random() < 0.5 ? 'weapon' : 'armor';
  const tier = clamp(Math.floor((ilvl - 1) / 4), 0, 3);
  const item = { slot: slot, rarity: ri, ilvl: ilvl };
  if (slot === 'weapon') {
    const wnames = (CLASSES[cls] && CLASSES[cls].weapons) || CLASSES.warrior.weapons;
    item.name = wnames[tier];
    item.atk = Math.max(2, Math.round((4 + ilvl * 1.45) * (0.85 + ri * 0.16) * rand(0.92, 1.08)));
    item.def = 0; item.hp = 0;
  } else {
    item.name = ARMOR_NAMES[Math.min(tier + (ri >= 3 ? 1 : 0), 4)];
    item.def = Math.max(1, Math.round((3 + ilvl * 0.9) * (0.85 + ri * 0.16) * rand(0.92, 1.08)));
    item.hp = Math.max(6, Math.round((12 + ilvl * 7.5) * (0.85 + ri * 0.16) * rand(0.92, 1.08)));
    item.atk = 0;
  }
  item.power = Math.round(item.atk * 3.0 + item.def * 2.0 + item.hp * 0.35);
  return item;
}
function salvageGold(item) { return Math.round(4 + item.ilvl * 1.2 + item.power * 0.18); }
function equipItem(item) {
  const p = player;
  const cur = p.equip[item.slot];
  if (!cur || item.power > cur.power) {
    const oldMax = p.maxHp;
    p.equip[item.slot] = item;
    recalcStats(p, false);
    if (p.maxHp > oldMax) p.hp = Math.min(p.maxHp, p.hp + (p.maxHp - oldMax));
    p.hp = Math.min(p.hp, p.maxHp);
    const R = RARITIES[item.rarity];
    const statTxt = item.slot === 'weapon' ? ('攻击 +' + item.atk) : ('防御 +' + item.def + ' 生命 +' + item.hp);
    let extra = '';
    if (cur) { const g = addGold(salvageGold(cur)); extra = ' · 旧装备分解 +' + g + '金'; }
    toast('装备 [' + R.name + '] ' + item.name + '（' + statTxt + '） 战力 ' + p.power + extra, R.cls || 'gold');
    SFX.equip();
    floatText(p.x, p.y - 120, '战力 ' + p.power, '#ffd166', 16);
    sparkle(p.x, p.y - 50, R.color, 14);
    saveProfile();
  } else {
    const g = addGold(salvageGold(item));
    toast('分解 [' + RARITIES[item.rarity].name + '] ' + item.name + ' → +' + g + ' 金币', '');
  }
}

// =====================================================================
// Part 2: world / mobs / combat / pickups / fx / player update / flow
// =====================================================================

// ---------- fx helpers (world must exist when called) ----------
function floatText(x, y, txt, color, size) {
  if (!world) return;
  world.floats.push({ x: x, y: y, vy: -1.15, life: 0.9, max: 0.9, txt: String(txt), color: color || '#fff', size: size || 16 });
}
function sparkle(x, y, color, n) {
  if (!world) return;
  n = n || 8;
  for (let i = 0; i < n; i++) {
    const a = rand(0, TAU), s = rand(0.8, 4.2);
    world.particles.push({ x: x, y: y, vx: Math.cos(a) * s, vy: Math.sin(a) * s - 0.8, g: 0.1, drag: 0.97, life: rand(0.28, 0.55), max: 0.55, size: rand(2, 4.5), color: color, glow: true });
  }
}
function dust(x, y, n) {
  if (!world) return;
  n = n || 5;
  for (let i = 0; i < n; i++) {
    world.particles.push({ x: x + rand(-10, 10), y: y - rand(0, 6), vx: rand(-1.4, 1.4), vy: rand(-1.6, -0.3), g: 0.02, drag: 0.94, life: rand(0.25, 0.5), max: 0.5, size: rand(3, 6), color: 'rgba(235,225,205,0.55)', glow: false });
  }
}
function burst(x, y, n, colors, speed, opts) {
  if (!world) return;
  opts = opts || {};
  for (let i = 0; i < n; i++) {
    const a = rand(0, TAU), s = rand((speed || 3) * 0.3, speed || 3);
    world.particles.push({ x: x, y: y, vx: Math.cos(a) * s, vy: Math.sin(a) * s * 0.8 + (opts.up || 0), g: opts.g == null ? 0.08 : opts.g, drag: opts.drag || 0.96, life: rand(0.3, 0.7) * (opts.lifeMul || 1), max: 0.7 * (opts.lifeMul || 1), size: rand(2.5, opts.size || 5.5), color: pick(colors), glow: true });
  }
}
function ring(x, y, maxR, color, life, opts) {
  if (!world) return;
  opts = opts || {};
  world.rings.push({ x: x, y: y, r: opts.r0 || 12, maxR: maxR, color: color, life: life, max: life, width: opts.width || 5, flat: !!opts.flat });
}
function shakeAdd(n) { shake = Math.min(22, shake + n); }
function healFx() {
  const p = player;
  for (let i = 0; i < 16; i++) {
    world.particles.push({ x: p.x + rand(-26, 26), y: p.y - rand(0, 30), vx: rand(-0.5, 0.5), vy: rand(-3.2, -1.4), g: -0.02, drag: 0.98, life: rand(0.5, 0.9), max: 0.9, size: rand(3, 6), color: pick(['#7ee787', '#b6f5bd', '#e9ffef']), glow: true, plus: true });
  }
  ring(p.x, p.y - 40, 70, '#7ee787', 0.45, { width: 4 });
}
function toast(text, cls) {
  const box = $('toasts');
  if (!box) return;
  const el = document.createElement('div');
  el.className = 'toast' + (cls ? ' ' + cls : '');
  el.textContent = text;
  box.appendChild(el);
  while (box.children.length > 4) box.removeChild(box.firstChild);
  setTimeout(() => { el.classList.add('out'); }, 3200);
  setTimeout(() => { if (el.parentNode) el.parentNode.removeChild(el); }, 3700);
}
function showBossBar(show) {
  const el = $('bossBar'); if (!el) return;
  if (show) el.classList.remove('hidden'); else el.classList.add('hidden');
}

// ---------- world ----------
function buildWorld(mapIdx) {
  const def = MAPS[mapIdx];
  const D = curDiff();
  const rng = mulberry32(def.seed);
  const worldW = def.worldW;
  const arenaL = worldW - 880, arenaR = worldW - 26;
  const w = {
    def: def, idx: mapIdx, worldW: worldW, arenaL: arenaL, arenaR: arenaR, time: 0,
    platforms: [], decor: [], slots: [], mobs: [], shots: [], pickups: [], particles: [], floats: [], rings: [], ghosts: [], slashes: [], zones: [], waves: [], marks: [],
    boss: null, bossTriggered: false, arenaLock: false, cleared: !!(profile && profile.cleared[mapIdx]),
    portalOpen: !!(profile && profile.cleared[mapIdx]), portalX: worldW - 84, prompt: '',
    victoryT: -1, killed: 0, healOrbT: 0, platRewards: [], rewardExp: 0, rewardGold: 0, safeT: SAFE_T,
  };
  // floating one-way platforms (none inside the boss arena)
  const platYs = [GROUND_Y - 104, GROUND_Y - 188];
  let x = 430, k = 0;
  while (x < arenaL - 280) {
    const y = platYs[k % 2] + Math.round((rng() - 0.5) * 14);
    const pw = 132 + Math.floor(rng() * 82);
    w.platforms.push({ x: Math.round(x), y: Math.round(y), w: pw, h: 16, kind: k % 3 === 2 ? 'stone' : 'wood' });
    x += 290 + rng() * 130;
    k++;
  }
  // in-world decor
  const theme = def.theme;
  const kinds = theme === 'plains' ? ['tree', 'tree', 'bush', 'flower', 'rock'] :
    theme === 'forest' ? ['tree', 'tree', 'bush', 'mushroom', 'rock'] :
    theme === 'mine' ? ['crystal', 'rock', 'crystal', 'lantern', 'rock'] :
    theme === 'lava' ? ['magmaRock', 'lavaVent', 'obsidian', 'torch'] :
    theme === 'ice' ? ['snowTree', 'snowTree', 'iceRock', 'iceSpike'] :
    theme === 'toxic' ? ['mushroomGiant', 'deadTree', 'toxicPool', 'reed'] : ['pillar', 'torch', 'rock', 'banner', 'banner'];
  const dn = Math.floor(worldW / 105);
  for (let i = 0; i < dn; i++) {
    const dx = 40 + rng() * (worldW - 80);
    const kind = kinds[Math.floor(rng() * kinds.length)];
    if (dx > arenaL - 30 && dx < arenaR) continue;
    w.decor.push({ kind: kind, x: Math.round(dx), s: 0.78 + rng() * 0.55, layer: rng() < 0.42 ? 0 : 1, v: rng() });
  }
  w.decor.sort((a, b) => a.layer - b.layer || a.x - b.x);
  // spawn slots: ground patrols first ...
  let sx = def.spawnStart;
  const totalW = def.pools.reduce((s, pp) => s + pp.w, 0);
  while (sx < def.spawnEnd) {
    let r = rng() * totalW, chosen = def.pools[0];
    for (const pp of def.pools) { if (r < pp.w) { chosen = pp; break; } r -= pp.w; }
    const lvl = chosen.lv[0] + Math.floor(rng() * (chosen.lv[1] - chosen.lv[0] + 1));
    w.slots.push({ type: chosen.t, x: Math.round(sx), lvl: lvl, mob: null, respawnT: 0, outT: 0, plat: null });
    sx += (def.spawnStep / D.count) * (0.82 + rng() * 0.4);
  }
  // ... then platform guards: a share of the floating platforms gets its own spawn slot
  if (def.platPools && def.platPools.length) {
    const pTotal = def.platPools.reduce((s, pp) => s + pp.w, 0);
    const chance = Math.min(0.85, (def.platMob == null ? 0.5 : def.platMob) * D.count);
    for (const pl of w.platforms) {
      if (pl.w < 142) continue;
      if (rng() > chance) continue;
      let r = rng() * pTotal, pp = def.platPools[0];
      for (const q of def.platPools) { if (r < q.w) { pp = q; break; } r -= q.w; }
      const lvl = pp.lv[0] + Math.floor(rng() * (pp.lv[1] - pp.lv[0] + 1));
      const px = Math.round(pl.x + pl.w * (0.34 + rng() * 0.32));
      w.slots.push({ type: pp.t, x: px, lvl: lvl, mob: null, respawnT: 0, outT: 0, plat: pl });
    }
  }
  // platform treasures (generated after slots so the random stream for platforms/mobs stays unchanged)
  let avgExp = 0, avgGold = 0;
  for (const pp of def.pools) {
    const e = ENEMIES[pp.t];
    avgExp += e.exp * pp.w / totalW;
    avgGold += ((e.gold[0] + e.gold[1]) / 2) * pp.w / totalW;
  }
  w.rewardExp = Math.max(5, Math.round(avgExp * 1.15 * 1.2));
  w.rewardGold = Math.max(3, Math.round(avgGold * 1.5));
  const rwChance = def.platReward == null ? 0.5 : def.platReward;
  // candidates: any platform wide enough; upper-layer ones need a lower platform within a comfortable jump
  const rwCands = [];
  for (const pl of w.platforms) {
    if (pl.w < 110) continue;
    if (pl.y < GROUND_Y - 150) {
      let reachable = false;
      for (const o of w.platforms) {
        if (o === pl || o.y < GROUND_Y - 150) continue;
        const gap = o.x < pl.x ? pl.x - (o.x + o.w) : o.x - (pl.x + pl.w);
        if (gap <= 150) { reachable = true; break; }
      }
      if (!reachable) continue;
    }
    rwCands.push(pl);
  }
  const rwPicked = rwCands.filter(() => rng() <= rwChance);
  // guarantee at least 3 treasure platforms per map
  if (rwPicked.length < 3) {
    for (const pl of rwCands) { if (rwPicked.length >= 3) break; if (rwPicked.indexOf(pl) < 0) rwPicked.push(pl); }
    rwPicked.sort((a, b) => a.x - b.x);
  }
  let rareUsed = false;
  for (const pl of rwPicked) {
    const cx = pl.x + pl.w / 2;
    const rare = !rareUsed && rng() < 0.06;
    const hasGold = rng() < 0.6;
    if (rare) rareUsed = true;
    const items = [];
    if (hasGold || rare) {
      items.push({ kind: 'exp', val: w.rewardExp, x: Math.round(cx - 15) });
      items.push({ kind: rare ? 'sp' : 'gold', val: rare ? 1 : w.rewardGold, x: Math.round(cx + 17) });
    } else {
      items.push({ kind: 'exp', val: w.rewardExp, x: Math.round(cx) });
    }
    for (const it of items) {
      const reward = { pl: pl, x: it.x, kind: it.kind, val: it.val, taken: false, pk: null };
      const pk = { kind: it.kind, x: it.x, y: pl.y - 12, vx: 0, vy: 0, val: it.val, life: 1e9, t: 0, plat: pl, reward: reward };
      reward.pk = pk;
      w.platRewards.push(reward);
      w.pickups.push(pk);
    }
  }
  w.slots.forEach((s) => { const m = makeMob(s.type, s.lvl, s.x, s.plat); m.slot = s; s.mob = m; w.mobs.push(m); });
  // boss (dormant until the player enters the arena)
  const boss = makeMob(def.boss, def.bossLv, def.bossX);
  boss.bossActive = false; boss.face = -1;
  w.boss = boss; w.mobs.push(boss);
  return w;
}

function makeMob(type, lvl, x, plat) {
  const def = ENEMIES[type];
  const D = curDiff();
  lvl = Math.max(def.lvl, lvl || def.lvl);
  const dl = lvl - def.lvl;
  const hpScale = def.boss ? 1 + 0.16 * dl : 1 + 0.2 * dl + 0.015 * dl * dl;
  const hp = Math.round(def.hp * hpScale * D.hp);
  const goldMul = (1 + 0.08 * dl) * D.gold;
  const h = def.h;
  // platform guards live on top of their platform: gy is the floor they stand on,
  // boundL/boundR keep them from walking (or being knocked) off the edge
  const gy = plat ? plat.y : GROUND_Y;
  return {
    uid: ++uidSeq, type: type, def: def, name: def.name, lvl: lvl, x: x, y: gy, gy: gy, vx: 0, vy: 0, face: -1,
    w: Math.round(h * 0.5), h: Math.round(h * 0.95), dispH: h,
    hp: hp, maxHp: hp, atk: Math.round(def.atk * (1 + 0.13 * dl) * D.atk), defStat: Math.round(def.def * (1 + 0.12 * dl) * D.def), speed: def.speed * D.speed,
    exp: Math.round(def.exp * (1 + 0.16 * dl)), gold: [Math.round(def.gold[0] * goldMul), Math.round(def.gold[1] * goldMul)],
    state: 'idle', stateT: 0, animT: Math.random() * 2, atkCd: rand(0.3, 0.9), aggroed: false, homeX: x, alertT: 0,
    aggroR: def.aggro, aggroY: plat ? AGGRO_Y_PLAT : AGGRO_Y, range: def.range, windup: def.windup / D.atkRate, recover: def.recover / D.atkRate, cdMul: 1 / D.atkRate,
    boss: !!def.boss, elite: !!def.elite, ranged: !!def.ranged, kind: def.kind || 'melee',
    plat: plat || null, boundL: plat ? Math.round(plat.x + 16) : 24, boundR: plat ? Math.round(plat.x + plat.w - 16) : 1e9,
    hitFlash: 0, dieT: 0, dead: false, hitDone: false, hitBy: [], slot: null,
    bossActive: false, action: null, actionT: 0, actHit: false, enraged: false, meleeCd: 0.5, castCd: 2.4, chargeCd: 5.5,
    phase: 1, desperate: false, ultPending: false, summoned: false, moveCd: {}, chargePhase: 0, battleT: 0, minion: false,
  };
}
// horizontal clamp: platform guards stay on their platform, ground mobs stay in the map
function clampMobX(m, x) {
  return clamp(x, m.boundL, Math.min(m.boundR, world.worldW - 24));
}

// ---------- progression ----------
function gainExp(n) {
  const p = player;
  p.exp += n;
  let leveled = false;
  while (p.exp >= expNeed(p.lvl)) { p.exp -= expNeed(p.lvl); p.lvl++; leveled = true; }
  if (leveled) {
    recalcStats(p, false);
    p.hp = p.maxHp;
    SFX.levelup();
    ring(p.x, p.y - 44, 128, '#ffd166', 0.55, { width: 6 });
    ring(p.x, p.y - 44, 84, '#fff6d8', 0.4, { width: 4, r0: 70 });
    sparkle(p.x, p.y - 50, '#ffe066', 30);
    burst(p.x, p.y - 50, 18, ['#ffd166', '#fff3c4', '#ffb86c'], 5, { up: -2, g: -0.02 });
    toast('升级！Lv.' + p.lvl + ' · 生命 ' + p.maxHp + ' · 攻击 ' + Math.round(p.atk) + ' · 战斗力 ' + p.power, 'gold');
    floatText(p.x, p.y - 136, 'LEVEL UP!', '#ffd166', 24);
    saveProfile();
  }
}

function spawnDrops(m) {
  const cx = m.x, cy = m.y - m.h * 0.5;
  // exp orbs
  const orbN = m.boss ? 8 : m.elite ? 5 : clamp(Math.round(m.exp / 30), 1, 4);
  let left = m.exp;
  for (let i = 0; i < orbN; i++) {
    const val = i === orbN - 1 ? left : Math.round(m.exp / orbN);
    left -= val;
    world.pickups.push({ kind: 'exp', x: cx + rand(-16, 16), y: cy, vx: rand(-3.4, 3.4), vy: rand(-7, -3), val: val, life: 24, t: 0 });
  }
  // gold
  const goldTotal = randi(m.gold[0], m.gold[1]);
  const coinN = m.boss ? 8 : m.elite ? 5 : (Math.random() < 0.6 ? 1 : 0);
  let gl = goldTotal;
  for (let i = 0; i < coinN; i++) {
    const val = i === coinN - 1 ? gl : Math.round(goldTotal / coinN);
    gl -= val;
    world.pickups.push({ kind: 'gold', x: cx + rand(-18, 18), y: cy, vx: rand(-3.6, 3.6), vy: rand(-7.5, -3), val: val, life: 24, t: 0 });
  }
  // heal orb
  const healChance = m.boss ? 1 : m.elite ? 0.7 : 0.15;
  if (Math.random() < healChance) world.pickups.push({ kind: 'heal', x: cx + rand(-10, 10), y: cy, vx: rand(-2, 2), vy: -6, val: m.boss ? 0.35 : 0.2, life: 24, t: 0 });
  if (m.boss) world.pickups.push({ kind: 'heal', x: cx + rand(-24, 24), y: cy, vx: rand(-2.5, 2.5), vy: -7, val: 0.2, life: 24, t: 0 });
  // equipment (difficulty scales the drop rate for normal mobs and the item level for every drop)
  const DG = curDiff();
  const chance = m.boss ? 1 : m.elite ? 1 : 0.11 * DG.gearRate;
  if (Math.random() < chance) {
    const rolls = m.boss ? 2 : 1;
    for (let i = 0; i < rolls; i++) {
      const item = rollEquip(m.lvl + (m.boss ? 1 : 0) + DG.ilvlBonus, m.def.equipBoost || 0, profile.cls);
      world.pickups.push({ kind: 'equip', item: item, x: cx + rand(-20, 20), y: cy, vx: rand(-3, 3), vy: rand(-8, -4.5), life: 30, t: 0 });
    }
  }
  // skill-point crystals: normal 8%, elite 35%, boss always 3
  const spChance = m.boss ? 1 : m.elite ? 0.35 : 0.08;
  if (Math.random() < spChance) {
    const spN = m.boss ? 3 : 1;
    for (let i = 0; i < spN; i++) world.pickups.push({ kind: 'sp', x: cx + rand(-22, 22), y: cy, vx: rand(-3.2, 3.2), vy: rand(-8, -4), val: 1, life: 30, t: 0 });
  }
}

function collectPickup(pk) {
  const p = player;
  if (pk.reward) pk.reward.taken = true;
  if (pk.kind === 'exp') {
    gainExp(pk.val);
    SFX.pickup();
    if (pk.val >= 30 || pk.plat) floatText(pk.x, pk.y - 16, '+' + pk.val + ' 经验', '#8fd3ff', 15);
    if (pk.plat) SFX.coin();
  } else if (pk.kind === 'sp') {
    const n = pk.val || 1;
    p.sp = (p.sp || 0) + n;
    if (profile) profile.sp = (profile.sp || 0) + n;
    SFX.coin(); SFX.pickup();
    floatText(pk.x, pk.y - 20, '+' + n + ' 技能点', '#d6a6ff', 18);
    ring(p.x, p.y - 44, 70, '#b07bff', 0.45, { width: 4 });
    if (profile && !profile.spTip) { profile.spTip = true; toast('💠 获得技能点！脱战后按 B 打开商店 → 技能特训', 'gold'); }
  } else if (pk.kind === 'gold') {
    const g = addGold(pk.val);
    SFX.coin();
    floatText(pk.x, pk.y - 16, '+' + g + ' 金币', '#ffe066', 14);
  } else if (pk.kind === 'heal') {
    const before = p.hp;
    p.hp = Math.min(p.maxHp, p.hp + Math.round(p.maxHp * pk.val));
    floatText(p.x, p.y - 104, '+' + (p.hp - before), '#7ee787', 18);
    SFX.potion();
    ring(p.x, p.y - 44, 64, '#7ee787', 0.4, { width: 4 });
  } else if (pk.kind === 'equip') {
    equipItem(pk.item);
  }
}

// ---------- combat: player -> enemy ----------
function hurtEnemy(m, dmg, crit, opts) {
  if (!m || m.dead || m.state === 'die') return 0;
  if (m.boss && !m.bossActive) triggerBoss();
  m.hp -= dmg;
  m.hitFlash = 0.14;
  if (!m.aggroed) { m.aggroed = true; if (!m.boss) { m.alertT = 0.6; SFX.alert(); } }
  const dir = m.x >= player.x ? 1 : -1;
  floatText(m.x + rand(-12, 12), m.y - m.dispH - 8, (crit ? '暴击 ' : '') + dmg, crit ? '#ffe066' : '#ffffff', crit ? 22 : 16);
  sparkle(m.x, m.y - m.h * 0.55, crit ? '#ffe066' : '#fff1c9', crit ? 10 : 5);
  if (crit) { SFX.crit(); hitstop = Math.max(hitstop, 0.045); shakeAdd(4); } else { SFX.hit(); }
  if (m.hp <= 0) { killEnemy(m); return dmg; }
  if (!m.boss && !m.elite) {
    m.x = clampMobX(m, m.x + dir * 6);
    m.state = 'hurt'; m.stateT = 0; m.hitDone = false; m.vx = 0;
  } else {
    m.x = clampMobX(m, m.x + dir * 1.5);
    if (m.boss && world.arenaLock) m.x = clamp(m.x, world.arenaL + 40, world.arenaR - 30);
  }
  return dmg;
}
function playerHitEnemy(m, mult, opts) {
  opts = opts || {};
  const p = player;
  const crit = opts.noCrit ? false : Math.random() < p.crit;
  const buffMul = p.buffT > 0 ? 1 + (p.buffAtk || 0) : 1;
  const raw = p.atk * mult * buffMul * classAtkMul(p, m) * rand(0.92, 1.08) * (crit ? (p.critMul || 1.65) : 1);
  const dmg = Math.max(1, Math.round(raw * 80 / (80 + m.defStat)));
  return hurtEnemy(m, dmg, crit, opts);
}
function killEnemy(m) {
  if (m.state === 'die') return;
  m.hp = 0; m.state = 'die'; m.stateT = 0; m.vx = 0; m.vy = 0; m.action = null; m.actionT = 0;
  // 首领召唤的随从：不掉落、不计击杀
  if (m.minion) { SFX.enemyDie(); sparkle(m.x, m.y - m.h * 0.5, '#c9a6ff', 10); return; }
  SFX.enemyDie();
  sparkle(m.x, m.y - m.h * 0.5, '#ffe9b8', 14);
  spawnDrops(m);
  world.killed++; profile.kills++;
  // 死灵术士被动「噬魂」：击杀回血 2.5% 并各减 0.6 秒技能冷却
  if (player && player.cls === 'necro' && !player.dead) {
    const before = player.hp;
    player.hp = Math.min(player.maxHp, player.hp + Math.max(1, Math.round(player.maxHp * 0.025)));
    if (player.hp > before) floatText(player.x, player.y - 110, '+' + Math.round(player.hp - before), '#8dff9e', 15);
    player.skillCd[0] = Math.max(0, player.skillCd[0] - 0.6);
    player.skillCd[1] = Math.max(0, player.skillCd[1] - 0.6);
  }
  if (m.slot) m.slot.respawnT = 9.5 + Math.random() * 4;
  if (m.boss) onBossDefeated(m);
}
function onBossDefeated(m) {
  clearBossExtras();
  world.cleared = true;
  world.portalOpen = true;
  world.arenaLock = false;
  profile.cleared[world.idx] = true;
  showBossBar(false);
  ring(m.x, m.y - 60, 260, '#ffd166', 0.8, { width: 8 });
  ring(m.x, m.y - 60, 170, '#ffffff', 0.6, { width: 5 });
  burst(m.x, m.y - 70, 36, ['#ffd166', '#ffb86c', '#fff3c4', '#ff8a5c'], 7, { up: -1.5, g: 0.05, lifeMul: 1.4 });
  whiteFlash = 0.4; shakeAdd(12); SFX.levelup();
  toast('🏆 击败 ' + m.name + '！右侧传送阵已开启' + (world.idx < LAST_MAP ? '，前往 ' + MAPS[world.idx + 1].name : ''), 'gold');
  if (world.idx === LAST_MAP) { profile.finished = true; world.victoryT = 0; }
  saveProfile();
}

// ---------- combat: enemy -> player ----------
const DOT_TICK = 0.5, FREEZE_IMMUNE = 4.0;
function clearStatus(p) {
  if (!p) return;
  p.burnT = 0; p.burnDps = 0; p.burnLeft = 0; p.burnTick = 0;
  p.slowT = 0; p.slowAmt = 0.35;
  p.freezeT = 0; p.freezeImmT = 0;
  p.poisonT = 0; p.poisonStacks = 0; p.poisonMax = 5; p.poisonUnit = 0; p.poisonLeft = 0; p.poisonTick = 0;
}
// apply a map-theme affliction carried by a hit whose pre-mitigation value was `raw`
function applyStatus(fx, raw) {
  const p = player;
  if (!fx || !p || p.dead) return;
  if (fx.burn) {
    const dur = fx.burnDur || 3;
    p.burnT = Math.max(p.burnT || 0, dur);
    p.burnDps = Math.max(p.burnDps || 0, raw * fx.burn);
    p.burnLeft = p.burnDps * p.burnT;
    if (!(p.burnTick > 0)) p.burnTick = DOT_TICK;
  }
  if (fx.slow) {
    p.slowAmt = Math.max(p.slowAmt || 0, fx.slow);
    p.slowT = Math.max(p.slowT || 0, fx.slowDur || 2.5);
  }
  if (fx.poison) {
    const dur = fx.poisonDur || 5, maxS = fx.maxStacks || 5;
    p.poisonMax = maxS;
    p.poisonStacks = Math.min(maxS, (p.poisonStacks || 0) + (fx.stacks || 1));
    p.poisonT = Math.max(p.poisonT || 0, dur);
    p.poisonUnit = Math.max(p.poisonUnit || 0, raw * fx.poison);
    p.poisonLeft = p.poisonUnit * p.poisonStacks * p.poisonT;
    if (!(p.poisonTick > 0)) p.poisonTick = DOT_TICK;
  }
  if (fx.freeze) {
    if ((p.freezeImmT || 0) > 0 || (p.freezeT || 0) > 0) return;
    p.freezeT = fx.freeze || 1.0;
    p.state = 'idle'; p.stateT = 0; p.castKind = ''; p.castSk = null; p.castHit = false;
    p.charge = false; p.vx = 0; p.jumpBuf = 0; p.dashT = 0; p.attackHitDone = true;
    p.mvDashT = 0; p.mvDashSpd = 0; p.mvDashLeft = 0; p.gliding = false; p.glideT = MOVE_INFO.glide.maxT; p.plunging = false; p.plungeT = 0;
    floatText(p.x, p.y - 118, '🧊 冻结！', '#aee6ff', 18);
    ring(p.x, p.y - 44, 60, '#aee6ff', 0.35, { width: 4 });
  }
}
// true-damage DoT tick: ignores defense, no hit-stun / i-frames / dash cooldown, can kill; god mode skips it
function dotHit(amount, kind) {
  const p = player;
  if (!p || p.dead || p.hp <= 0) return;
  if (window.__AK_GOD__) return;
  const d = Math.max(1, Math.round(amount));
  p.hp -= d;
  floatText(p.x + rand(-12, 12), p.y - 104, '-' + d, kind === 'poison' ? '#9dff6b' : '#ff9a4d', 15);
  hurtFlash = Math.max(hurtFlash, 0.1);
  if (p.hp <= 0) { p.hp = 0; onPlayerDead(); }
}
function updateStatus(dt) {
  const p = player;
  if (!p || p.dead) return;
  if (p.slowT > 0) p.slowT = Math.max(0, p.slowT - dt);
  if (p.freezeImmT > 0) p.freezeImmT = Math.max(0, p.freezeImmT - dt);
  if (p.burnT > 0) {
    const step = Math.min(dt, p.burnT);
    p.burnT -= step; p.burnTick -= step;
    if (p.burnTick <= 1e-6) {
      p.burnTick += DOT_TICK;
      const amt = Math.min(p.burnLeft, p.burnDps * DOT_TICK);
      p.burnLeft = Math.max(0, p.burnLeft - amt);
      dotHit(amt, 'burn');
    }
    if (p.burnT <= 1e-6) {
      const rest = p.burnLeft;
      p.burnT = 0; p.burnDps = 0; p.burnLeft = 0; p.burnTick = 0;
      if (rest >= 0.5) dotHit(rest, 'burn');
    }
  }
  if (p.poisonT > 0) {
    const step = Math.min(dt, p.poisonT);
    p.poisonT -= step; p.poisonTick -= step;
    if (p.poisonTick <= 1e-6) {
      p.poisonTick += DOT_TICK;
      const amt = Math.min(p.poisonLeft, p.poisonUnit * p.poisonStacks * DOT_TICK);
      p.poisonLeft = Math.max(0, p.poisonLeft - amt);
      dotHit(amt, 'poison');
    }
    if (p.poisonT <= 1e-6) {
      const rest = p.poisonLeft;
      p.poisonT = 0; p.poisonStacks = 0; p.poisonUnit = 0; p.poisonLeft = 0; p.poisonTick = 0;
      if (rest >= 0.5) dotHit(rest, 'poison');
    }
  }
  if (!world || p.dead) return;
  if (p.burnT > 0 && Math.random() < 0.45) world.particles.push({ x: p.x + rand(-14, 14), y: p.y - rand(10, 74), vx: rand(-0.5, 0.5), vy: rand(-2.6, -1.2), g: -0.02, drag: 0.97, life: rand(0.3, 0.6), max: 0.6, size: rand(2, 4.5), color: pick(['#ffb04d', '#ff7a3c', '#ffe08a']), glow: true });
  if (p.slowT > 0 && Math.random() < 0.3) world.particles.push({ x: p.x + rand(-18, 18), y: p.y - rand(0, 12), vx: rand(-0.8, 0.8), vy: rand(-1.6, -0.5), g: 0.03, drag: 0.96, life: rand(0.3, 0.55), max: 0.55, size: rand(2, 3.6), color: pick(['#bfe9ff', '#e8f8ff', '#8fd0ff']), glow: true });
  if (p.poisonT > 0 && Math.random() < 0.4) world.particles.push({ x: p.x + rand(-16, 16), y: p.y - rand(20, 72), vx: rand(-0.4, 0.4), vy: rand(-1.6, -0.7), g: -0.01, drag: 0.97, life: rand(0.35, 0.65), max: 0.65, size: rand(2.5, 5), color: pick(['#9dff6b', '#c8ff8f', '#5fd44a']), glow: true });
  if (p.freezeT > 0 && Math.random() < 0.35) world.particles.push({ x: p.x + rand(-20, 20), y: p.y - rand(6, 78), vx: rand(-0.5, 0.5), vy: rand(-0.9, -0.2), g: 0.01, drag: 0.98, life: rand(0.3, 0.6), max: 0.6, size: rand(2, 4), color: pick(['#d8f3ff', '#9fdcff', '#ffffff']), glow: true });
}
function hurtPlayer(raw, dir, fx) {
  const p = player;
  if (!p || p.dead || state !== 'play') return;
  if (window.__AK_GOD__) return;
  if (p.invuln > 0 || p.dashT > 0) return;
  const taken = (p.cls === 'guardian' || p.cls === 'slime') ? 0.92 : 1;
  const dmg = Math.max(1, Math.round(raw * rand(0.92, 1.08) * 100 / (100 + p.def * 2.0) * taken));
  // 炽天使被动「圣光不灭」：致命伤害免死一次，回复至 25% 生命 + 1.5 秒无敌（冷却 60 秒）
  if (p.cls === 'seraph' && p.hp - dmg <= 0 && !(p.cheatDeathCd > 0)) {
    p.hp = Math.max(1, Math.round(p.maxHp * 0.25));
    p.cheatDeathCd = 60;
    p.invuln = 1.5;
    p.state = 'idle'; p.stateT = 0; p.hurtT = 0; p.vx = 0; p.castKind = ''; p.attackHitDone = true; p.charge = false;
    p.mvDashT = 0; p.mvDashSpd = 0; p.mvDashLeft = 0; p.gliding = false; p.glideT = MOVE_INFO.glide.maxT; p.plunging = false; p.plungeT = 0;
    whiteFlash = 0.35; shakeAdd(8); SFX.levelup();
    floatText(p.x, p.y - 118, '✨ 圣光不灭！', '#ffe08a', 22);
    ring(p.x, p.y - 44, 120, '#ffe08a', 0.5, { width: 6 });
    sparkle(p.x, p.y - 50, '#fff3c4', 24);
    toast('✨ 圣光不灭触发：免于死亡并回复至 25% 生命（冷却 60 秒）', 'gold');
    applyStatus(fx, raw);
    return;
  }
  p.hp -= dmg;
  if (p.cls === 'warrior') p.pbT = 4;
  p.invuln = 0.72;
  p.state = 'hurt'; p.stateT = 0; p.hurtT = 0.26; p.castKind = ''; p.attackHitDone = true; p.charge = false;
  // taking a hit immediately ends a glide / 踏风步 / 下落攻击（受击硬直覆盖它们）
  p.mvDashT = 0; p.mvDashSpd = 0; p.mvDashLeft = 0; p.gliding = false; p.glideT = MOVE_INFO.glide.maxT; p.plunging = false; p.plungeT = 0; p.jumpBuf = 0;
  p.vx = (dir || -p.face) * 4.8; if (p.onGround) { p.vy = -3.4; p.onGround = false; }
  p.jumping = false;
  hurtFlash = 0.36; shakeAdd(6 + Math.min(6, dmg / 8));
  floatText(p.x, p.y - 108, '-' + dmg, '#ff6b6b', 20);
  sparkle(p.x, p.y - 50, '#ff8a8a', 8);
  SFX.hurt();
  applyStatus(fx, raw);
  if (p.hp <= 0) { p.hp = 0; onPlayerDead(); }
}
function onPlayerDead() {
  const p = player;
  p.dead = true; p.state = 'dead'; p.vx = 0; p.vy = 0;
  clearStatus(p);
  state = 'dead';
  saveProfile();
  world.arenaLock = false;
  clearBossExtras();
  const sub = $('deadSub');
  if (sub) sub.textContent = '在【' + MAPS[curMap].name + '】被击败了 · 等级 Lv.' + p.lvl + ' · 金币 ' + p.gold + ' 都会保留';
  showScreen('ovDead');
}
function overlapPlayer(m, padX, padY) {
  const p = player;
  const px = padX == null ? 6 : padX, py = padY == null ? 4 : padY;
  return Math.abs(m.x - p.x) < m.w * 0.42 + HALF_W + px && Math.abs((m.y - m.h * 0.5) - (p.y - PLAYER_H * 0.5)) < m.h * 0.45 + PLAYER_H * 0.45 + py;
}
function startMobAttack(m, dir) {
  m.state = 'attack'; m.stateT = 0; m.hitDone = false; m.vx = 0; m.vy = 0;
  if (m.kind === 'hop') {
    m.face = dir || m.face;
    m.vx = m.face * 3.3; m.vy = -7.4;
    SFX.swing();
  }
}
function enemyAttackHit(m) {
  const p = player;
  if (p.dead) return;
  if (m.ranged) {
    fireOrbFan(m, m.x + m.face * 14, m.y - m.h * 0.55, m.def.fan || 1, 0.2, m.atk * (m.def.orbDmg || 0.85), m.def.orbSpeed || 4.4, m.def.orbColor || '#ff9d7a', m.def.orbFx || m.def.fx);
    SFX.cast();
  } else {
    world.slashes.push({ x: m.x + m.face * m.range * 0.55, y: m.y - m.h * 0.55, face: m.face, r: m.range * 0.72, t: 0, dur: 0.2, color: '#ff9d8a' });
    SFX.swing();
    const dx = Math.abs(p.x - m.x);
    if (dx < m.range * 1.15 + 16 && Math.abs(p.y - m.y) < 96) hurtPlayer(m.atk, m.face, m.def.fx);
  }
}
function fireOrbFan(m, ox, oy, count, spread, dmg, speed, color, fx) {
  const p = player;
  const base = Math.atan2((p.y - 44) - oy, p.x - ox);
  for (let i = 0; i < count; i++) {
    const ang = base + (i - (count - 1) / 2) * spread;
    world.shots.push({ owner: 'enemy', kind: 'orb', x: ox, y: oy, vx: Math.cos(ang) * speed, vy: Math.sin(ang) * speed, r: 11, life: 3.4, dmg: dmg, color: color, t: 0, fx: fx || null });
  }
  ring(ox, oy, 34, color, 0.25, { width: 3 });
}

// ---------- boss trigger / AI ----------
function triggerBoss() {
  const b = world.boss;
  if (!b || b.dead || world.bossTriggered) return;
  world.bossTriggered = true; world.arenaLock = true;
  const cm = b.cdMul || 1;
  b.bossActive = true; b.aggroed = true; b.state = 'idle'; b.action = null; b.actionT = 0; b.meleeCd = 0.6 * cm; b.castCd = 2.6 * cm; b.chargeCd = 5.2 * cm;
  b.phase = 1; b.desperate = false; b.enraged = false; b.ultPending = false; b.summoned = false; b.moveCd = {}; b.chargePhase = 0; b.battleT = 0;
  { const ml = b.def.moves || []; for (let i = 0; i < ml.length; i++) if (MECH_CD[ml[i]]) b.moveCd[ml[i]] = (MECH_INIT + i * 0.35) * cm; }
  if (player.x < world.arenaL + 30) player.x = world.arenaL + 30;
  showBossBar(true);
  SFX.bossRoar(); shakeAdd(12); whiteFlash = 0.22;
  toast('⚠ ' + b.name + (b.def.title ? '「' + b.def.title + '」' : '') + '现身！战力 ' + bossPower(b) + '（你的战力 ' + player.power + '）', 'red');
  ring(b.x, b.y - 60, 180, '#ff6b5c', 0.6, { width: 6 });
}
function updateBoss(m, dt, f) {
  if (m.state === 'die') { m.stateT += dt; m.dieT += dt; if (m.stateT > 1.15) m.dead = true; return; }
  m.hitFlash = Math.max(0, m.hitFlash - dt);
  if (!m.bossActive) { m.animT += dt; m.y = GROUND_Y + Math.sin(world.time * 1.6 + 1) * 2.5; m.state = 'idle'; return; }
  m.y = GROUND_Y;
  const hpFrac = m.hp / m.maxHp;
  const wantPhase = hpFrac <= BOSS_PHASE3 ? 3 : hpFrac <= BOSS_PHASE2 ? 2 : 1;
  if (m.phase !== wantPhase) m.phase = Math.max(m.phase || 1, wantPhase);
  if (wantPhase >= 2 && !m.enraged) {
    m.enraged = true; m.phase = 2;
    toast('⚠ ' + m.name + ' 狂暴了！攻击更加凶猛', 'red');
    ring(m.x, m.y - 70, 220, '#ff5d5c', 0.6, { width: 7 });
    sparkle(m.x, m.y - 80, '#ff6b5c', 26);
    SFX.bossRoar(); shakeAdd(10);
  }
  if (wantPhase >= 3 && !m.desperate) {
    m.desperate = true; m.phase = 3;
    toast('⚠ ' + m.name + ' 进入绝境！', 'red');
    ring(m.x, m.y - 70, 260, '#ff3b5c', 0.7, { width: 8 });
    sparkle(m.x, m.y - 80, '#ff3b5c', 30);
    SFX.bossRoar(); shakeAdd(12);
    m.ultPending = true;
  }
  const p = player;
  const dx = p.x - m.x, adx = Math.abs(dx), dir = dx >= 0 ? 1 : -1;
  const enr = m.enraged;
  const p3 = m.desperate ? 1.12 : 1;
  m.animT += dt;
  m.battleT = (m.battleT || 0) + dt;
  // cooldowns keep ticking even while the boss is mid-action so mechanics stay on schedule
  m.meleeCd -= dt; m.castCd -= dt; m.chargeCd -= dt;
  for (const k in m.moveCd) m.moveCd[k] = Math.max(0, m.moveCd[k] - dt);
  // 召唤随从：开场 5 秒后或血量首次 ≤60%，每场仅一次
  if ((m.def.moves || []).includes('summon') && !m.summoned && (m.battleT >= 5 || hpFrac <= 0.60)) doSummon(m);
  if (m.action) {
    m.actionT += dt;
    if (m.action === 'melee') {
      if (!m.actHit && m.actionT >= m.windup) {
        m.actHit = true;
        const cx = m.x + m.face * m.range * 0.55;
        if (Math.abs(p.x - cx) < m.range * 0.9 + 18 && Math.abs(p.y - m.y) < 110) hurtPlayer(m.atk, m.face, m.def.fx);
        world.slashes.push({ x: cx, y: m.y - m.h * 0.5, face: m.face, r: m.range * 0.95, t: 0, dur: 0.26, color: '#ffb26b' });
        world.rings.push({ x: cx, y: GROUND_Y - 8, r: 30, maxR: m.range * 1.0, color: '#ffd166', life: 0.32, max: 0.32, width: 6, flat: true });
        shakeAdd(10); SFX.bossSlam();
        burst(cx, GROUND_Y - 12, 16, ['#e8d8b8', '#c9b592', '#fff1c9'], 4.5, { up: -2.6, g: 0.2, size: 6 });
      }
      if (m.actionT >= m.windup + 0.55) { m.action = null; m.meleeCd = (enr ? 0.65 : 1.05) * (m.cdMul || 1); m.state = 'idle'; }
      return;
    }
    if (m.action === 'cast') {
      if (!m.actHit && m.actionT >= m.windup) {
        m.actHit = true;
        const n = (m.def.fan || 3) + (enr ? 2 : 0);
        fireOrbFan(m, m.x + m.face * 20, m.y - m.h * 0.55, n, 0.19, m.atk * (m.def.orbDmg || 0.8), m.def.orbSpeed || 4.6, m.def.orbColor || '#ffb86c', m.def.orbFx || m.def.fx);
        SFX.cast(); shakeAdd(4);
      }
      if (m.actionT >= m.windup + 0.6) { m.action = null; m.castCd = (enr ? 2.7 : 4.2) * (m.cdMul || 1); m.state = 'idle'; }
      return;
    }
    if (m.action === 'charge') {
      if (m.actionT < m.windup) { return; }
      const ph2 = m.chargePhase === 2;
      if (m.actionT < m.windup + 0.44) {
        m.x += m.face * (enr ? 12.6 : 10.6) * p3 * f;
        let hitWall = false;
        if (m.x < world.arenaL + 46) { m.x = world.arenaL + 46; hitWall = true; }
        if (m.x > world.arenaR - 46) { m.x = world.arenaR - 46; hitWall = true; }
        if (!m.actHit && Math.abs(m.x - p.x) < m.w * 0.40 + 30 && Math.abs(p.y - m.y) < 110) { m.actHit = true; hurtPlayer(m.atk * (ph2 ? 0.9 : 1.15), m.face, m.def.fx); }
        if (Math.random() < 0.6) world.ghosts.push({ sprite: m.def.sprite, anim: 'run', frame: 2, x: m.x, y: m.y, face: m.face, h: m.dispH, life: 0.22, max: 0.22, color: '#ff9d8a' });
        if (Math.random() < 0.5) dust(m.x, m.y, 2);
        if (hitWall) {
          world.rings.push({ x: m.x + m.face * 30, y: GROUND_Y - 8, r: 26, maxR: 150, color: '#ffb86c', life: 0.3, max: 0.3, width: 6, flat: true });
          shakeAdd(9); SFX.bossSlam();
          burst(m.x + m.face * 40, GROUND_Y - 16, 14, ['#e8d8b8', '#c9b592', '#fff1c9'], 4.5, { up: -2.6, g: 0.2, size: 6 });
          if (!m.actHit && Math.abs((m.x + m.face * 60) - p.x) < 80 && Math.abs(p.y - m.y) < 110) { m.actHit = true; hurtPlayer(m.atk * 0.9, m.face, m.def.fx); }
          if (bossDash2(m, ph2)) return;
          m.action = null; m.chargeCd = (enr ? 5.0 : 8.0) * (m.cdMul || 1); m.state = 'idle';
        }
        return;
      }
      if (bossDash2(m, ph2)) return;
      m.action = null; m.chargeCd = (enr ? 5.2 : 8.5) * (m.cdMul || 1); m.state = 'idle';
      return;
    }
    if (m.action === 'slam') {
      if (!m.actHit && m.actionT >= 0.7) {
        m.actHit = true;
        const wy = GROUND_Y - 16, wcol = m.def.orbColor || '#ffb86c';
        for (const wd of [-1, 1]) {
          world.waves.push({ x: m.x + wd * 36, y: wy, dir: wd, vx: wd * 7.5, travel: 0, maxTravel: 420, r: 34, dmg: m.atk * 0.9, fx: m.def.fx || null, hit: false, t: 0, color: wcol });
        }
        world.rings.push({ x: m.x, y: GROUND_Y - 8, r: 30, maxR: 150, color: '#ffd166', life: 0.32, max: 0.32, width: 6, flat: true });
        burst(m.x, GROUND_Y - 12, 18, ['#e8d8b8', '#c9b592', '#fff1c9'], 5, { up: -2.4, g: 0.2, size: 6 });
        dust(m.x, GROUND_Y, 6);
        shakeAdd(11); SFX.bossSlam();
      }
      if (m.actionT >= 0.7 + 0.45) { m.action = null; m.state = 'idle'; }
      return;
    }
    if (m.action === 'ring') {
      if (!m.actHit && m.actionT >= 0.8) {
        m.actHit = true;
        const n = ringCountOf(m), spd = 3.6, ox = m.x, oy = m.y - m.h * 0.55;
        const rcol = m.def.orbColor || '#ff9d7a', rfx = m.def.orbFx || m.def.fx || null;
        for (let i = 0; i < n; i++) {
          const ang = -Math.PI / 2 + i * TAU / n;
          world.shots.push({ owner: 'enemy', kind: 'orb', x: ox + Math.cos(ang) * 18, y: oy + Math.sin(ang) * 18, vx: Math.cos(ang) * spd, vy: Math.sin(ang) * spd, r: 10, life: 3.2, dmg: m.atk * 0.55, color: rcol, t: 0, fx: rfx });
        }
        world.rings.push({ x: ox, y: oy, r: 16, maxR: 120, color: rcol, life: 0.35, max: 0.35, width: 5 });
        sparkle(ox, oy, rcol, 14);
        SFX.cast(); shakeAdd(4);
      }
      if (m.actionT >= 0.8 + 0.5) { m.action = null; m.state = 'idle'; }
      return;
    }
    if (m.action === 'rain') {
      if (!m.actHit && m.actionT >= 0.8) {
        m.actHit = true;
        const n = rainCountOf(), r = 72;
        const px0 = clamp(p.x, world.arenaL + r, world.arenaR - r);
        const kind = m.def.rainKind || 'fire';
        const mcol = kind === 'ice' ? '#9fe2ff' : kind === 'toxic' ? '#b6ff5c' : '#ff8a4c';
        for (let i = 0; i < n; i++) {
          let mx = px0;
          if (i > 0) mx = clamp(px0 + (i % 2 ? 1 : -1) * (110 + Math.floor(i / 2) * 95) + rand(-24, 24), world.arenaL + r, world.arenaR - r);
          world.marks.push({ x: mx, y: GROUND_Y, r: r, t: 0, delay: i * 0.16, dur: 0.95, done: false, kind: kind, dmg: m.atk * 0.8, fx: m.def.fx || null, color: mcol });
        }
        SFX.cast(); shakeAdd(4);
      }
      if (m.actionT >= 0.8 + 0.45) { m.action = null; m.state = 'idle'; }
      return;
    }
  }
  // no current action: decide
  m.face = dir;
  // 绝境：进入时立刻释放一次 ring / rain / slam
  if (m.ultPending) {
    m.ultPending = false;
    const md0 = m.def.moves || [];
    const ult = ['ring', 'rain', 'slam'].find((k) => md0.includes(k));
    if (ult) { beginMechanic(m, ult, dir); return; }
  }
  const md = m.def.moves || [];
  if (m.def.canCharge && m.chargeCd <= 0 && adx > 200) {
    m.action = 'charge'; m.actionT = 0; m.actHit = false; m.face = dir; m.chargePhase = 1; SFX.bossRoar();
    return;
  }
  if (md.includes('slam') && (m.moveCd.slam || 0) <= 0 && adx < 360) { beginMechanic(m, 'slam', dir); return; }
  if (md.includes('ring') && (m.moveCd.ring || 0) <= 0 && adx < 600) { beginMechanic(m, 'ring', dir); return; }
  if (md.includes('rain') && (m.moveCd.rain || 0) <= 0 && adx < 780) { beginMechanic(m, 'rain', dir); return; }
  if (m.def.canCast && m.castCd <= 0 && adx < 720) {
    m.action = 'cast'; m.actionT = 0; m.actHit = false; m.face = dir;
    return;
  }
  const dmgRange = m.range;
  if (adx <= dmgRange && m.meleeCd <= 0 && Math.abs(p.y - m.y) < 110) {
    m.action = 'melee'; m.actionT = 0; m.actHit = false; m.face = dir; m.state = 'attack';
    return;
  }
  if (m.ranged && !m.def.canCharge) {
    const kmin = m.def.keepMin || 190, kmax = m.def.keepMax || 300;
    if (adx < kmin && m.x - dir * 3 > world.arenaL + 60) { m.x -= dir * m.speed * (enr ? 1.2 : 1) * p3 * f; m.state = 'run'; }
    else if (adx > kmax) { m.x += dir * m.speed * (enr ? 1.2 : 1) * p3 * f; m.state = 'run'; }
    else m.state = 'idle';
  } else if (adx > dmgRange * 0.82) {
    m.x += dir * m.speed * (enr ? 1.28 : 1) * p3 * f; m.state = 'run';
  } else { m.state = 'idle'; }
  m.x = clamp(m.x, world.arenaL + 46, world.arenaR - 30);
}

// ---------- normal mob AI ----------
function updateMob(m, dt, f) {
  if (m.state === 'die') { m.stateT += dt; if (m.stateT > 0.85) m.dead = true; return; }
  m.animT += dt; m.hitFlash = Math.max(0, m.hitFlash - dt);
  if (m.alertT > 0) m.alertT = Math.max(0, m.alertT - dt);
  const p = player;
  const dx = p.x - m.x, adx = Math.abs(dx), dir = dx >= 0 ? 1 : -1, dy = Math.abs(p.y - m.y);
  if (m.state === 'hurt') {
    m.stateT += dt; m.x += m.vx * f; m.vx *= Math.pow(0.8, f);
    if (m.stateT > 0.24) { m.state = 'chase'; m.atkCd = Math.max(m.atkCd, 0.42); }
    return;
  }
  if (m.atkCd > 0) m.atkCd -= dt;
  if (m.state === 'attack') {
    m.stateT += dt;
    if (m.kind === 'hop') {
      m.vy += GRAVITY * f; m.y += m.vy * f; m.x += m.vx * f; m.x = clampMobX(m, m.x);
      if (!m.hitDone && m.stateT > 0.08 && overlapPlayer(m, 4, 4)) { m.hitDone = true; hurtPlayer(m.atk, m.face, m.def.fx); }
      if (m.y >= m.gy) {
        m.y = m.gy; m.vy = 0; m.vx = 0;
        if (m.stateT > m.windup + 0.4) { m.state = 'chase'; m.atkCd = m.recover; }
      }
      return;
    }
    if (!m.hitDone && m.stateT >= m.windup) { m.hitDone = true; enemyAttackHit(m); }
    if (m.stateT >= m.windup + 0.42) { m.state = 'chase'; m.atkCd = m.recover; }
    return;
  }
  // aggro bookkeeping: only attack once the player enters this mob's aggro range (horizontal aggroR x vertical aggroY)
  if (!m.aggroed) {
    if (adx < m.aggroR && dy < m.aggroY && !p.dead) { m.aggroed = true; m.face = dir; m.alertT = 0.6; SFX.alert(); }
  } else if (adx > DEAGGRO_X || dy > (m.plat ? DEAGGRO_Y_PLAT : DEAGGRO_Y) || p.dead) {
    m.aggroed = false;
  }
  if (m.aggroed && Math.abs(m.x - m.homeX) > 540 && adx > 400) m.aggroed = false;
  if (!m.aggroed) {
    m.face = m.homeX >= m.x ? 1 : -1;
    if (Math.abs(m.x - m.homeX) > 10) { m.x += Math.sign(m.homeX - m.x) * m.speed * 0.55 * f; m.state = 'run'; }
    else { m.state = 'idle'; if (m.hp < m.maxHp) m.hp = Math.min(m.maxHp, m.hp + m.maxHp * 0.45 * dt); }
    m.x = clampMobX(m, m.x);
    return;
  }
  if (m.ranged) {
    m.face = dir;
    const kmin = m.def.keepMin || 180, kmax = m.def.keepMax || 300;
    const canStepBack = m.x - dir * 30 > m.boundL + 2 && (!world.arenaLock || (m.x > world.arenaL + 70 && m.x < world.arenaR - 20));
    if (adx < kmin && canStepBack) { m.x -= dir * m.speed * f; m.state = 'run'; }
    else if (adx > kmax) { m.x += dir * m.speed * f; m.state = 'run'; }
    else { m.state = 'idle'; }
    if (m.atkCd <= 0 && adx < m.range + 40 && dy < (m.plat ? 320 : 170)) startMobAttack(m);
  } else {
    m.face = dir;
    const stopDist = m.range * 0.8;
    if (adx > stopDist) { m.x += dir * m.speed * f; m.state = 'run'; }
    else m.state = 'idle';
    if (m.atkCd <= 0 && adx <= m.range && dy < (m.plat ? 88 : 96)) startMobAttack(m, dir);
  }
  m.x = clampMobX(m, m.x);
}

function updateMobs(dt, f) {
  const mobs = world.mobs;
  for (let i = mobs.length - 1; i >= 0; i--) {
    const m = mobs[i];
    if (m.dead) { mobs.splice(i, 1); continue; }
    if (m.boss) updateBoss(m, dt, f); else updateMob(m, dt, f);
  }
}

// ---------- spawning / respawn ----------
// a spawn slot is "in view" when its x lies inside the camera view plus a small margin on both sides
function slotInView(s) {
  return s.x > camX - SPAWN_MARGIN && s.x < camX + W + SPAWN_MARGIN;
}
// respawn only outside the player's view: timer runs as usual, then the slot must stay out of view for SPAWN_DELAY
// before the monster actually appears (ground mobs and platform guards follow the same rule)
function updateSpawner(dt) {
  if (world.arenaLock) return;
  for (const s of world.slots) {
    if (s.mob && !s.mob.dead) { s.outT = 0; continue; }
    if (s.respawnT > 0) { s.respawnT -= dt; s.outT = 0; continue; }
    if (slotInView(s)) { s.outT = 0; continue; }
    s.outT += dt;
    if (s.outT >= SPAWN_DELAY) {
      const m = makeMob(s.type, s.lvl, s.x, s.plat); m.slot = s; s.mob = m; world.mobs.push(m);
      s.outT = 0;
    }
  }
}

// ---------- shots ----------
function fireBasicShot() {
  const p = player, C = p.C;
  const sh = C.shot || { color: '#8fe3ff', speed: 11.8, mult: 1.0, r: 14, life: 0.95 };
  const sx = p.x + p.face * 30, sy = p.y - 48;
  let tx = null, ty = 0, best = 1e9;
  for (const m of world.mobs) {
    if (m.dead || m.state === 'die') continue;
    if (m.boss && !m.bossActive) continue;
    const dx = (m.x - sx) * p.face;
    if (dx < -30 || dx > 460) continue;
    const my = m.y - m.h * 0.55;
    if (Math.abs(my - sy) > 235) continue;
    if (dx < best) { best = dx; tx = m.x; ty = my; }
  }
  let ang = 0;
  if (tx != null) ang = clamp(Math.atan2(ty - sy, Math.max(40, Math.abs(tx - sx))), -0.62, 0.62);
  const speed = sh.speed;
  world.shots.push({ owner: 'player', kind: 'fire', x: sx, y: sy, vx: Math.cos(ang) * speed * p.face, vy: Math.sin(ang) * speed, r: sh.r, life: sh.life, mult: sh.mult * basicAtkMul(p), color: sh.color, t: 0, trailT: 0 });
  sparkle(sx, sy, sh.color, 4);
  SFX.fire();
}
function updateShots(dt, f) {
  const shots = world.shots;
  for (let i = shots.length - 1; i >= 0; i--) {
    const s = shots[i];
    s.t += dt; s.life -= dt; s.trailT += dt;
    s.x += s.vx * f; s.y += s.vy * f;
    if (s.trailT > 0.03) {
      s.trailT = 0;
      world.particles.push({ x: s.x + rand(-3, 3), y: s.y + rand(-3, 3), vx: -s.vx * 0.06 + rand(-0.3, 0.3), vy: -s.vy * 0.06 + rand(-0.4, 0.2), g: -0.02, drag: 0.94, life: 0.26, max: 0.26, size: rand(3, 5.5), color: s.color, glow: true });
    }
    let dead = false;
    if (s.owner === 'player') {
      for (const m of world.mobs) {
        if (m.dead || m.state === 'die') continue;
        if (s.x + s.r * 0.7 > m.x - m.w * 0.5 && s.x - s.r * 0.7 < m.x + m.w * 0.5 && s.y + s.r * 0.7 > m.y - m.h && s.y - s.r * 0.7 < m.y + 4) {
          playerHitEnemy(m, s.mult, {});
          sparkle(s.x, s.y, s.color, 8);
          world.rings.push({ x: s.x, y: s.y, r: 6, maxR: 44, color: s.color, life: 0.22, max: 0.22, width: 3 });
          dead = true; break;
        }
      }
    } else {
      const p = player;
      if (!p.dead && Math.abs(s.x - p.x) < 20 + s.r * 0.7 && s.y > p.y - PLAYER_H - s.r * 0.6 && s.y < p.y + s.r * 0.6) {
        hurtPlayer(s.dmg, s.vx >= 0 ? 1 : -1, s.fx);
        sparkle(s.x, s.y, s.color, 8);
        dead = true;
      }
    }
    if (!dead && (s.life <= 0 || s.y > GROUND_Y + 6 || s.y < -40 || s.x < -40 || s.x > world.worldW + 40)) {
      sparkle(s.x, s.y, s.color, 5); dead = true;
    }
    if (dead) shots.splice(i, 1);
  }
}

// ---------- pickups ----------
function updatePickups(dt, f) {
  const p = player;
  const list = world.pickups;
  for (let i = list.length - 1; i >= 0; i--) {
    const pk = list[i];
    pk.t += dt;
    if (!pk.plat) pk.life -= dt;
    // bounce physics: platform treasures bounce & rest on their platform and never fall to the ground
    pk.vy += 0.5 * f; pk.y += pk.vy * f; pk.x += pk.vx * f;
    if (pk.plat) {
      const restY = pk.plat.y - 12;
      if (pk.y >= restY) { pk.y = restY; if (pk.vy > 1.6) pk.vy = -pk.vy * 0.38; else pk.vy = 0; pk.vx *= 0.6; }
      pk.x = clamp(pk.x, pk.plat.x + 6, pk.plat.x + pk.plat.w - 6);
    } else if (pk.y >= GROUND_Y - 12) {
      pk.y = GROUND_Y - 12;
      if (pk.vy > 1.6) { pk.vy = -pk.vy * 0.38; } else { pk.vy = 0; pk.vx *= 0.6; }
    }
    const tx = p.x, ty = p.y - 40;
    const dx = tx - pk.x, dy = ty - pk.y, d = Math.hypot(dx, dy) || 1;
    const magnetR = pk.kind === 'equip' ? 120 : pk.plat ? 140 : 175;
    // platform treasure only reacts when the player is at platform height (standing on / landing on it)
    const reachable = !pk.plat || Math.abs(p.y - pk.plat.y) <= 12;
    if (pk.t > 0.35 && !p.dead && d < magnetR && reachable) {
      const pull = (1 - d / magnetR) * 1.15 + 0.22;
      pk.x += dx / d * pull * 10 * f;
      if (!pk.plat) pk.y += dy / d * pull * 10 * f;
    }
    const collectR = pk.plat ? 42 : 30;
    if (pk.t > 0.25 && !p.dead && d < collectR && reachable) {
      collectPickup(pk); list.splice(i, 1); continue;
    }
    if (pk.life <= 0) list.splice(i, 1);
  }
}

// ---------- fx update ----------
function updateFx(dt, f) {
  const w = world; if (!w) return;
  for (let i = w.particles.length - 1; i >= 0; i--) {
    const q = w.particles[i];
    q.vx *= q.drag == null ? 0.96 : Math.pow(q.drag, f);
    q.vy = q.vy * (q.drag == null ? 1 : Math.pow(q.drag, f)) + (q.g || 0) * f;
    q.x += q.vx * f; q.y += q.vy * f; q.life -= dt;
    if (q.life <= 0) w.particles.splice(i, 1);
  }
  for (let i = w.floats.length - 1; i >= 0; i--) {
    const t = w.floats[i]; t.y += t.vy * f; t.vy *= Math.pow(0.94, f); t.life -= dt;
    if (t.life <= 0) w.floats.splice(i, 1);
  }
  for (let i = w.rings.length - 1; i >= 0; i--) {
    const r = w.rings[i]; r.life -= dt; const k = 1 - Math.max(0, r.life) / r.max;
    r.r = lerp(r.r, r.maxR, Math.min(1, 0.25 * f + k * 0.25));
    if (r.life <= 0) w.rings.splice(i, 1);
  }
  for (let i = w.ghosts.length - 1; i >= 0; i--) {
    const g = w.ghosts[i]; g.life -= dt; if (g.life <= 0) w.ghosts.splice(i, 1);
  }
  for (let i = w.slashes.length - 1; i >= 0; i--) {
    const s = w.slashes[i]; s.t += dt; if (s.t >= s.dur) w.slashes.splice(i, 1);
  }
}

// ---------- player actions ----------
function tryAttack() {
  const p = player; if (!p || p.dead) return;
  const C = p.C;
  if (p.freezeT > 0) return;
  if (p.atkCd > 0 || p.state === 'hurt' || p.state === 'dead' || p.dashT > 0 || p.mvDashT > 0 || p.plunging || p.plungeT > 0 || p.castKind) return;
  p.state = 'attack'; p.stateT = 0; p.atkCd = basicAtkInterval(p) * (p.slowT > 0 ? 1.25 : 1); p.attackHitDone = false; p.attackSerial++; p.animT = 0;
  SFX.swing();
  if (C.melee) {
    // slight forward lunge helps melee connect
    const move = (keys.KeyD || keys.ArrowRight ? 1 : 0) - (keys.KeyA || keys.ArrowLeft ? 1 : 0);
    if (move !== 0 && p.onGround) p.vx = p.face * 2.6;
  }
}
function basicAttackHit() {
  const p = player, C = p.C;
  if (C.melee) {
    let hits = 0;
    const reach = C.hitRange;
    for (const m of world.mobs) {
      if (m.dead || m.state === 'die') continue;
      if (m.boss && !m.bossActive) continue;
      const dx = (m.x - p.x) * p.face;
      const my = m.y - m.h * 0.55;
      if (dx > -26 - m.w * 0.4 && dx < reach + m.w * 0.5 && Math.abs(my - (p.y - 48)) < 80 + m.h * 0.2) {
        playerHitEnemy(m, basicAtkMul(p), {});
        hits++;
      }
    }
    if (hits > 0) shakeAdd(2.5);
  } else {
    fireBasicShot();
  }
}
function useSkill(idx) {
  const p = player; if (!p || p.dead || state !== 'play') return;
  const C = p.C;
  if (p.freezeT > 0) { SFX.no(); return; }
  if (p.state === 'hurt' || p.state === 'dead' || p.castKind || p.dashT > 0 || p.mvDashT > 0 || p.plunging || p.plungeT > 0) { SFX.no(); return; }
  if (p.skillCd[idx] > 0) { SFX.no(); return; }
  const sk = effSkill(p, idx), kind = sk.kind, col = sk.color || '#ffd166';
  if (kind === 'heal' && p.hp >= p.maxHp && !sk.buffAtk) { floatText(p.x, p.y - 118, '生命已满', '#b6f5bd', 15); SFX.no(); return; }
  p.skillCd[idx] = sk.cd;
  p.castSk = sk; p.castIdx = idx;
  if (kind === 'charge') {
    const move = (keys.KeyD || keys.ArrowRight ? 1 : 0) - (keys.KeyA || keys.ArrowLeft ? 1 : 0);
    if (move !== 0) p.face = move;
    p.charge = true; p.chargeSerial++; p.chargeColor = col;
    p.dashT = 0.27; p.dashCd = Math.max(p.dashCd, 0.3);
    p.invuln = Math.max(p.invuln, 0.5);
    p.state = 'dash'; p.stateT = 0; p.vx = p.face * 15.2; p.vy = 0; p.onGround = true;
    SFX.whirl(); SFX.dash();
    dust(p.x, p.y, 7);
    floatText(p.x, p.y - 128, sk.name + '！', col, 18);
    ring(p.x, p.y - 44, 60, col, 0.25, { width: 4 });
    return;
  }
  if (kind === 'heal') {
    p.state = 'cast'; p.stateT = 0; p.castKind = 'heal'; p.castHit = false; p.castDur = 0.34;
    const before = p.hp;
    p.hp = Math.min(p.maxHp, p.hp + Math.round(p.maxHp * sk.heal));
    if (p.hp > before) floatText(p.x, p.y - 112, '+' + Math.round(p.hp - before), '#7ee787', 22);
    if (sk.invuln) p.invuln = Math.max(p.invuln, sk.invuln);
    if (sk.buffAtk) {
      p.buffT = sk.buffDur || 6; p.buffAtk = sk.buffAtk; p.buffSpd = sk.buffSpd || 0; p.buffColor = col;
      ring(p.x, p.y - 44, 132, col, 0.5, { width: 7 });
      burst(p.x, p.y - 50, 22, [col, '#ffe08a', '#ffffff'], 6.5, { up: -1.6, g: -0.02 });
      shakeAdd(6);
      floatText(p.x, p.y - 146, sk.name + '！攻击 +' + Math.round(sk.buffAtk * 100) + '%', col, 18);
    } else floatText(p.x, p.y - 128, sk.name + '！', col, 18);
    healFx(); SFX.potion();
    return;
  }
  // cast-timed skills
  const dur = kind === 'fan' ? 0.30 : kind === 'field' ? 0.38 : kind === 'drain' ? 0.44 : kind === 'whirl' ? 0.42 : 0.46;
  p.state = 'cast'; p.stateT = 0; p.castKind = kind; p.castHit = false; p.castDur = dur;
  if (kind === 'whirl') { SFX.whirl(); shakeAdd(4); ring(p.x, p.y - 44, sk.radius || 124, col, 0.36, { width: 5 }); }
  else if (kind === 'nova') { SFX.cast(); }
  else if (kind === 'drain') { SFX.cast(); ring(p.x, p.y - 44, sk.radius || 156, col, 0.4, { width: 5 }); }
  else if (kind === 'fan') { SFX.cast(); ring(p.x + p.face * 24, p.y - 46, 42, col, 0.22, { width: 4 }); }
  else if (kind === 'field') { SFX.cast(); }
  floatText(p.x, p.y - 128, sk.name + '！', col, 18);
}
function castHitDelay(kind) {
  return kind === 'whirl' ? 0.12 : kind === 'nova' ? 0.15 : kind === 'drain' ? 0.16 : kind === 'fan' ? 0.10 : kind === 'field' ? 0.16 : 0.12;
}
function radialHit(p, R, mult) {
  let hits = 0, dealt = 0;
  for (const m of world.mobs) {
    if (m.dead || m.state === 'die') continue;
    if (m.boss && !m.bossActive) continue;
    if (Math.abs(m.x - p.x) < R + m.w * 0.4 && Math.abs((m.y - m.h * 0.5) - (p.y - 44)) < R + m.h * 0.3) {
      const d = playerHitEnemy(m, mult, {}); hits++; dealt += d || 0;
    }
  }
  return { hits: hits, dealt: dealt };
}
function doCastHit(kind, sk, p) {
  const col = sk.color || '#ffd166';
  if (kind === 'whirl') {
    const R = sk.radius || 124;
    const res = radialHit(p, R, sk.mult);
    if (sk.lifesteal && res.dealt > 0 && p.hp < p.maxHp) {
      const h = Math.min(p.maxHp - p.hp, Math.round(res.dealt * sk.lifesteal));
      if (h > 0) { p.hp += h; floatText(p.x, p.y - 112, '+' + h, '#7ee787', 20); }
    }
    ring(p.x, p.y - 44, R + 6, col, 0.34, { width: 6 });
    ring(p.x, p.y - 44, R * 0.72, '#ffffff', 0.24, { width: 3, r0: R * 0.5 });
    sparkle(p.x, p.y - 44, col, 16);
    shakeAdd(res.hits ? 8 : 5);
    if (res.hits) hitstop = Math.max(hitstop, 0.03);
  } else if (kind === 'nova') {
    const R = sk.radius || 154;
    const res = radialHit(p, R, sk.mult);
    for (let i = 0; i < 34; i++) {
      const a = rand(0, TAU), sp = rand(2, 7.5);
      world.particles.push({ x: p.x + Math.cos(a) * rand(10, 40), y: p.y - 44 + Math.sin(a) * rand(8, 30), vx: Math.cos(a) * sp, vy: Math.sin(a) * sp * 0.7 - 1.2, g: -0.03, drag: 0.95, life: rand(0.35, 0.75), max: 0.75, size: rand(3, 7), color: pick([col, '#ffffff', '#fff0b8', col]), glow: true });
    }
    ring(p.x, p.y - 44, R + 10, col, 0.42, { width: 9 });
    ring(p.x, p.y - 44, R * 0.7, '#fff0b8', 0.3, { width: 5, r0: R * 0.45 });
    whiteFlash = 0.18; shakeAdd(10); SFX.nova();
    if (res.hits) hitstop = Math.max(hitstop, 0.035);
  } else if (kind === 'drain') {
    const R = sk.radius || 156;
    const res = radialHit(p, R, sk.mult);
    for (let i = 0; i < 28; i++) {
      const a = rand(0, TAU), r0 = rand(R * 0.55, R);
      const sx = p.x + Math.cos(a) * r0, sy = p.y - 44 + Math.sin(a) * r0 * 0.6;
      world.particles.push({ x: sx, y: sy, vx: (p.x - sx) * 0.085, vy: (p.y - 44 - sy) * 0.085, g: 0, drag: 0.97, life: rand(0.26, 0.42), max: 0.42, size: rand(3, 6), color: pick([col, '#ffffff', '#ffd0d0']), glow: true });
    }
    ring(p.x, p.y - 44, R + 6, col, 0.4, { width: 7 });
    ring(p.x, p.y - 44, R * 0.55, '#ffffff', 0.3, { width: 4, r0: R * 0.7 });
    shakeAdd(res.hits ? 8 : 4); SFX.nova();
    if (res.dealt > 0 && p.hp < p.maxHp) {
      const h = Math.min(p.maxHp - p.hp, Math.round(res.dealt * (sk.healFrac || 0.3)));
      if (h > 0) { p.hp += h; floatText(p.x, p.y - 112, '+' + h, '#7ee787', 22); healFx(); }
    }
    if (res.hits) hitstop = Math.max(hitstop, 0.03);
  } else if (kind === 'fan') {
    const n = sk.count || 3, spread = sk.spread || 0.4, sp = sk.speed || 11.5;
    for (let i = 0; i < n; i++) {
      const a = n === 1 ? 0 : (-spread + (2 * spread) * i / (n - 1));
      world.shots.push({ owner: 'player', kind: 'fire', x: p.x + p.face * 26, y: p.y - 46, vx: Math.cos(a) * sp * p.face, vy: Math.sin(a) * sp, r: sk.r || 12, life: sk.life || 0.75, mult: sk.mult || 0.8, color: col, t: 0, trailT: 0 });
    }
    sparkle(p.x + p.face * 26, p.y - 46, col, 8);
    SFX.fire(); shakeAdd(3);
  } else if (kind === 'field') {
    const fx = clamp(p.x + p.face * 120, 60, world.worldW - 60);
    world.zones.push({ x: fx, y: GROUND_Y - 34, r: sk.radius || 130, life: sk.dur || 4, max: sk.dur || 4, tickT: 0.1, tick: sk.tick || 0.42, mult: sk.mult || 0.4, color: col, t: 0 });
  }
}
function tryDash() {
  const p = player; if (!p || p.dead || state !== 'play') return;
  if (p.freezeT > 0) { SFX.no(); return; }
  if (p.dashCd > 0 || p.dashT > 0 || p.mvDashT > 0 || p.plunging || p.plungeT > 0 || p.state === 'hurt' || p.castKind) { SFX.no(); return; }
  const move = (keys.KeyD || keys.ArrowRight ? 1 : 0) - (keys.KeyA || keys.ArrowLeft ? 1 : 0);
  if (move !== 0) p.face = move;
  p.dashT = 0.2; p.dashCd = DASH_CD; p.invuln = Math.max(p.invuln, DASH_INVULN); p.charge = false; p.jumpBuf = 0;
  p.state = 'dash'; p.stateT = 0; p.vx = p.face * 14.6; p.vy = 0; p.jumping = false; p.gliding = false;
  SFX.dash(); dust(p.x, p.y, 6);
}
// 踏风步：0.28s 内同向双击方向键触发的小冲刺；独立冷却（mvDashCd），不占用 Shift 闪避
function tryMoveDash(dir) {
  const p = player; if (!p || p.dead || state !== 'play') return false;
  const lv = moveLv(p, 'dtap');
  if (lv <= 0) return false;
  if (p.freezeT > 0 || p.state === 'hurt' || p.state === 'dead' || p.castKind) return false;
  if (p.mvDashCd > 0 || p.mvDashT > 0 || p.dashT > 0 || p.plunging || p.plungeT > 0) return false;
  const M = MOVE_INFO.dtap;
  p.mvDashT = M.dur[lv]; p.mvDashSpd = M.speed[lv]; p.mvDashLeft = M.speed[lv] * M.dur[lv] * 60; p.mvDashDir = dir; p.face = dir; p.mvDashCd = M.cd[lv];
  p.invuln = Math.max(p.invuln, M.invuln[lv]);
  p.vx = dir * M.speed[lv]; p.vy = 0; p.charge = false; p.jumping = false; p.gliding = false; p.jumpBuf = 0;
  p.state = 'dash'; p.stateT = 0;
  SFX.dash(); dust(p.x, p.y, 4);
  ring(p.x - dir * 10, p.y - 40, 22, '#cfe8ff', 0.18, { width: 3 });
  return true;
}
// keydown for a direction key while playing: first press arms, a second same-direction press within 0.28s fires 踏风步
function onMoveKeyDown(code) {
  const p = player; if (!p || p.dead || state !== 'play') return;
  const dir = (code === 'KeyD' || code === 'ArrowRight') ? 1 : (code === 'KeyA' || code === 'ArrowLeft') ? -1 : 0;
  if (!dir) return;
  if (moveLv(p, 'dtap') > 0 && p.dtapDir === dir && (gt - p.dtapT) <= DTAP_WINDOW) {
    p.dtapDir = 0; p.dtapT = -9;
    tryMoveDash(dir);
  } else {
    p.dtapDir = dir; p.dtapT = gt;
  }
}
// 下落攻击：空中按住 S/↓ 再按 J → 立即下坠，落地半径 78px 范围伤害（普攻 ×1.30）
function tryPlunge() {
  const p = player; if (!p || p.dead || state !== 'play') return false;
  if (moveLv(p, 'plunge') <= 0) return false;
  if (p.onGround) return false;
  if (p.plunging || p.plungeUsed || p.plungeT > 0) return false;
  if (p.freezeT > 0 || p.state === 'hurt' || p.state === 'dead' || p.castKind || p.dashT > 0 || p.mvDashT > 0) return false;
  if (!(keys.KeyS || keys.ArrowDown)) return false;
  p.plunging = true; p.plungeUsed = true; p.state = 'plunge'; p.stateT = 0;
  p.vx = 0; p.vy = 20; p.attackHitDone = true; p.jumping = false; p.charge = false; p.gliding = false; p.jumpBuf = 0;
  SFX.dash(); ring(p.x, p.y - 40, 26, '#ffe08a', 0.18, { width: 3 });
  return true;
}
function plungeLand() {
  const p = player, M = MOVE_INFO.plunge;
  p.state = 'idle'; p.stateT = 0; p.plungeT = M.stun; p.vx = 0; p.vy = 0;
  const R = M.radius;
  let hits = 0;
  for (const m of world.mobs) {
    if (m.dead || m.state === 'die') continue;
    if (m.boss && !m.bossActive) continue;
    if (Math.abs(m.x - p.x) < R + m.w * 0.4 && Math.abs((m.y - m.h * 0.5) - (p.y - 44)) < R + m.h * 0.3) {
      playerHitEnemy(m, basicAtkMul(p) * M.mult, {});
      hits++;
    }
  }
  dust(p.x, p.y, 14);
  ring(p.x, p.y - 10, R, '#ffe08a', 0.34, { width: 6 });
  ring(p.x, p.y - 10, R * 0.6, '#ffffff', 0.22, { width: 3 });
  shakeAdd(hits > 0 ? 7 : 3);
  SFX.whirl();
}
function usePotion() {
  const p = player; if (!p || p.dead || state !== 'play') return;
  if (p.potionCd > 0) { SFX.no(); return; }
  if (p.hp >= p.maxHp) { floatText(p.x, p.y - 118, '生命已满', '#b6f5bd', 15); SFX.no(); return; }
  if (p.state === 'hurt') return;
  const potLv = (p.upg && p.upg.pot) || 0;
  p.potionCd = 12 - 0.4 * potLv;
  const before = p.hp;
  p.hp = Math.min(p.maxHp, p.hp + Math.round(p.maxHp * (0.4 + 0.03 * potLv)));
  floatText(p.x, p.y - 112, '+' + Math.round(p.hp - before), '#7ee787', 22);
  healFx(); SFX.potion();
  saveProfile();
}
// ---------- lingering damage zones (field skills) ----------
function updateZones(dt, f) {
  const zs = world.zones;
  for (let i = zs.length - 1; i >= 0; i--) {
    const z = zs[i];
    z.life -= dt; z.t += dt; z.tickT -= dt;
    if (z.life <= 0) { zs.splice(i, 1); continue; }
    if (Math.random() < 0.55) {
      world.particles.push({ x: z.x + rand(-z.r * 0.82, z.r * 0.82), y: z.y + rand(-12, 22), vx: rand(-0.3, 0.3), vy: rand(-1.5, -0.4), g: -0.01, drag: 0.97, life: rand(0.4, 0.8), max: 0.8, size: rand(2.5, 5), color: pick([z.color, '#ffffff']), glow: true });
    }
    if (z.tickT <= 0) {
      z.tickT = z.tick;
      for (const m of world.mobs) {
        if (m.dead || m.state === 'die') continue;
        if (m.boss && !m.bossActive) continue;
        if (Math.abs(m.x - z.x) < z.r + m.w * 0.35 && Math.abs((m.y - m.h * 0.5) - (z.y + 8)) < z.r * 0.75 + m.h * 0.3) {
          playerHitEnemy(m, z.mult, {});
        }
      }
    }
  }
}

// drop through a one-way platform: press S / Down while standing on it
function tryDropThrough() {
  const p = player;
  if (!p || p.dead || state !== 'play') return false;
  if (!p.onGround || p.y >= GROUND_Y - 2) return false;
  if (p.state === 'hurt' || p.dashT > 0) return false;
  p.y += 2; p.onGround = false; p.coyote = 0; p.jumpBuf = 0; p.vy = 0.6; p.dropT = 0.22;
  SFX.dash(); dust(p.x, p.y, 2);
  return true;
}

// ---------- player update ----------
function updatePlayer(dt, f) {
  const p = player, C = p.C;
  if (p.dead) { p.animT += dt; return; }
  updateStatus(dt);
  if (p.dead) { p.animT += dt; return; }
  // timers
  if (p.atkCd > 0) p.atkCd -= dt;
  if (p.skillCd[0] > 0) p.skillCd[0] -= dt;
  if (p.skillCd[1] > 0) p.skillCd[1] -= dt;
  if (p.dashCd > 0) p.dashCd -= dt;
  if (p.potionCd > 0) p.potionCd -= dt;
  if (p.invuln > 0) p.invuln -= dt;
  if (p.hurtT > 0) p.hurtT -= dt;
  if (p.buffT > 0) p.buffT -= dt;
  if (p.dropT > 0) p.dropT -= dt;
  if (p.pbT > 0) p.pbT = Math.max(0, p.pbT - dt);
  if (p.cheatDeathCd > 0) p.cheatDeathCd = Math.max(0, p.cheatDeathCd - dt);
  if (p.mvDashCd > 0) p.mvDashCd = Math.max(0, p.mvDashCd - dt);
  if (p.plungeT > 0) p.plungeT = Math.max(0, p.plungeT - dt);
  p.animT += dt;
  // frozen solid (frost queen ice orb): cannot move / jump / attack / cast / dash; potions still work
  if (p.freezeT > 0) {
    p.freezeT -= dt;
    p.vx = 0; p.jumpBuf = 0; p.jumping = false;
    p.vy = Math.min((p.vy || 0) + GRAVITY * f, MAX_FALL);
    const fPrevY = p.y;
    p.y += p.vy * f;
    if (p.y >= GROUND_Y) { p.y = GROUND_Y; p.vy = 0; p.onGround = true; }
    else {
      let fLand = false;
      if (p.vy >= 0) {
        for (const pl of world.platforms) {
          if (fPrevY <= pl.y + 1.5 && p.y >= pl.y && p.x + HALF_W > pl.x + 4 && p.x - HALF_W < pl.x + pl.w - 4) { p.y = pl.y; fLand = true; break; }
        }
      }
      if (fLand) { p.vy = 0; p.onGround = true; } else p.onGround = false;
    }
    p.x = clamp(p.x, 24, world.worldW - 24);
    if (world.arenaLock) p.x = clamp(p.x, world.arenaL + 30, world.arenaR);
    if (p.state === 'hurt') { p.stateT += dt; if (p.stateT >= 0.26) p.state = 'idle'; }
    p.coyote = 0.08;
    if (p.freezeT <= 0) {
      p.freezeT = 0; p.freezeImmT = FREEZE_IMMUNE;
      floatText(p.x, p.y - 118, '解除冻结 · 4 秒冻结免疫', '#bfe9ff', 15);
      ring(p.x, p.y - 44, 54, '#bfe9ff', 0.3, { width: 3 });
    }
    return;
  }
  const canControl = p.state !== 'hurt' && !p.castKind && !p.plunging && p.plungeT <= 0;

  // 踏风步（双击方向键小冲刺）：独立于 Shift 闪避的短位移，按固定距离结算（Lv1 约 70px / Lv2 约 84px），无敌帧由 invuln 承担
  if (p.mvDashT > 0) {
    p.mvDashT -= dt;
    const step = Math.min(p.mvDashLeft, p.mvDashSpd * f);
    p.x += p.mvDashDir * step;
    p.mvDashLeft -= step;
    p.x = clamp(p.x, 24, world.worldW - 24);
    if (world.arenaLock) p.x = clamp(p.x, world.arenaL + 30, world.arenaR);
    if (Math.random() < 0.6) {
      world.ghosts.push({ sprite: C.sprite, anim: 'run', frame: 2, x: p.x, y: p.y, face: p.face, h: C.spriteH, life: 0.15, max: 0.15, color: C.accent || '#9fd8ff' });
    }
    if (p.mvDashLeft <= 1e-6 || p.mvDashT <= 0) { p.mvDashT = 0; p.mvDashLeft = 0; p.mvDashSpd = 0; p.vx = 0; p.state = 'idle'; }
    p.coyote = 0.08;
    return;
  }

  // dash / charge motion
  if (p.dashT > 0) {
    p.dashT -= dt;
    p.x += p.vx * f;
    p.x = clamp(p.x, 24, world.worldW - 24);
    if (world.arenaLock) p.x = clamp(p.x, world.arenaL + 30, world.arenaR);
    if (Math.random() < 0.5) {
      world.ghosts.push({ sprite: C.sprite, anim: 'run', frame: 2, x: p.x, y: p.y, face: p.face, h: C.spriteH, life: 0.22, max: 0.22, color: p.charge ? (p.chargeColor || '#ffd166') : (C.accent || '#9fd8ff') });
    }
    if (p.charge) {
      for (const m of world.mobs) {
        if (m.dead || m.state === 'die' || (m.boss && !m.bossActive)) continue;
        if (m.hitBy.indexOf(p.chargeSerial) >= 0) continue;
        if (Math.abs(m.x - p.x) < m.w * 0.5 + 28 && Math.abs((m.y - m.h * 0.5) - (p.y - 44)) < m.h * 0.5 + 42) {
          m.hitBy.push(p.chargeSerial);
          playerHitEnemy(m, (p.castSk && p.castSk.mult) || C.s2.mult, {});
          sparkle(p.x, p.y - 44, '#ffe08a', 10);
          shakeAdd(3);
        }
      }
    }
    if (p.dashT <= 0) {
      if (p.charge) { p.charge = false; p.vx *= 0.25; }
      p.state = 'idle';
    }
    p.coyote = 0.08;
    return;
  }

  // horizontal control (+ 御风滑翔: hold jump while falling → capped fall speed & +15% air speed, max 1.5s per airtime)
  const move = (keys.KeyD || keys.ArrowRight ? 1 : 0) - (keys.KeyA || keys.ArrowLeft ? 1 : 0);
  const jumpHeld = keys.Space || keys.KeyW || keys.ArrowUp;
  const gliding = canControl && moveLv(p, 'glide') > 0 && !p.onGround && p.vy > 0 && jumpHeld && p.glideT < MOVE_INFO.glide.maxT;
  p.gliding = gliding;
  if (canControl) {
    if (move !== 0 && p.state !== 'attack') p.face = move;
    const speedMul = p.state === 'attack' ? (p.onGround ? 0.5 : 0.85) : 1;
    const buffSpd = p.buffT > 0 ? 1 + (p.buffSpd || 0) : 1;
    const slowSpd = p.slowT > 0 ? 1 - (p.slowAmt || 0.35) : 1;
    const glideSpd = gliding ? MOVE_INFO.glide.spdMul : 1;
    const target = move * C.speed * speedMul * buffSpd * slowSpd * glideSpd;
    const accel = p.onGround ? 0.55 : 0.3;
    p.vx = lerp(p.vx, target, Math.min(1, accel * f));
  } else if (p.state === 'hurt') {
    p.vx = lerp(p.vx, 0, Math.min(1, 0.1 * f));
  } else {
    p.vx = lerp(p.vx, 0, Math.min(1, 0.25 * f));
  }
  if (gliding) p.glideT += dt;

  // jump (with buffer + coyote + learned air jumps)
  if (p.jumpBuf > 0) p.jumpBuf -= dt;
  if (p.jumpBuf > 0 && p.state !== 'hurt' && !p.castKind && !p.plunging && p.plungeT <= 0) {
    if (p.onGround || p.coyote > 0) {
      p.vy = JUMP_V; p.onGround = false; p.coyote = 0; p.jumpBuf = 0; p.jumping = true;
      SFX.jump(); dust(p.x, p.y, 5);
    } else if (p.airJumpsLeft > 0 && p.dashT <= 0 && p.mvDashT <= 0) {
      const jl = moveLv(p, 'jump');
      p.airJumpsLeft--; p.jumpBuf = 0;
      p.vy = JUMP_V * MOVE_INFO.jump.hgt[jl]; p.onGround = false; p.coyote = 0; p.jumping = true;
      SFX.jump();
      ring(p.x, p.y - 24, 26, '#cfe8ff', 0.22, { width: 3 });
      dust(p.x, p.y, 4);
    }
  }
  if (p.jumping && p.vy < -5 && !jumpHeld) { p.vy *= 0.55; p.jumping = false; }
  if (p.vy >= 0) p.jumping = false;

  // vertical motion + one-way platform landing
  if (p.plunging) { p.vx = 0; p.vy = 20; }
  else p.vy = Math.min(p.vy + GRAVITY * f, gliding ? MOVE_INFO.glide.fall : MAX_FALL);
  const prevY = p.y;
  p.y += p.vy * f;
  p.x += p.vx * f;
  p.x = clamp(p.x, 24, world.worldW - 24);
  if (world.arenaLock) p.x = clamp(p.x, world.arenaL + 30, world.arenaR);
  let landed = false;
  if (p.y >= GROUND_Y) { p.y = GROUND_Y; landed = true; }
  else if (p.vy >= 0 && p.dropT <= 0) {
    for (const pl of world.platforms) {
      if (prevY <= pl.y + 1.5 && p.y >= pl.y && p.x + HALF_W > pl.x + 4 && p.x - HALF_W < pl.x + pl.w - 4) { p.y = pl.y; landed = true; break; }
    }
  }
  if (landed) {
    const wasPlunge = p.plunging;
    if (wasPlunge) { p.plunging = false; plungeLand(); }
    else if (!p.onGround && p.vy > 7) dust(p.x, p.y, 4);
    p.vy = 0; p.onGround = true; p.coyote = 0.1;
    p.airJumpsLeft = moveLv(p, 'jump'); p.glideT = 0; p.gliding = false;
    if (!wasPlunge) p.plungeUsed = false;
  } else {
    p.onGround = false; p.coyote = Math.max(0, p.coyote - dt);
  }

  // attack progress
  if (p.state === 'attack') {
    p.stateT += dt;
    if (!p.attackHitDone && p.stateT >= C.atkHit) { p.attackHitDone = true; basicAttackHit(); }
    if (p.stateT >= C.atkAnim) { p.state = 'idle'; }
  }
  // cast progress
  if (p.state === 'cast') {
    p.stateT += dt;
    const sk = p.castSk;
    if (p.castKind === 'heal') {
      if (!p.castHit && p.stateT >= 0.1) { p.castHit = true; sparkle(p.x, p.y - 50, '#b6f5bd', 12); }
    } else if (sk && !p.castHit && p.stateT >= castHitDelay(p.castKind)) {
      p.castHit = true;
      doCastHit(p.castKind, sk, p);
    }
    if (p.stateT >= p.castDur) { p.state = 'idle'; p.castKind = ''; p.castSk = null; }
  }
  // hurt recovery
  if (p.state === 'hurt' && p.stateT >= 0) {
    p.stateT += dt;
    if (p.stateT >= 0.26) p.state = 'idle';
  }
  // hold-to-attack
  if (keys.KeyJ && p.state !== 'attack' && p.state !== 'hurt' && !p.castKind && p.atkCd <= 0) tryAttack();
}

// ---------- flow ----------
function enterMap(idx, opts) {
  opts = opts || {};
  curMap = idx;
  world = buildWorld(idx);
  const p = player;
  p.x = 110; p.y = GROUND_Y; p.vx = 0; p.vy = 0; p.face = 1; p.state = 'idle'; p.stateT = 0; p.castKind = '';
  p.dashT = 0; p.charge = false; p.atkCd = 0; p.onGround = true; p.jumping = false; p.invuln = 1.4; p.dead = false;
  p.buffT = 0; p.castSk = null; p.chargeColor = null;
  p.jumpBuf = 0; p.dropT = 0; p.castHit = false; p.pbT = 0;
  p.mvDashT = 0; p.mvDashSpd = 0; p.mvDashLeft = 0; p.mvDashCd = 0; p.airJumpsLeft = moveLv(p, 'jump'); p.glideT = 0; p.gliding = false; p.plunging = false; p.plungeUsed = false; p.plungeT = 0; p.dtapDir = 0; p.dtapT = -9;
  clearStatus(p);
  camX = 0; shake = 0; hurtFlash = 0; whiteFlash = 0; hitstop = 0; worldTime = 0; saveTimer = 0;
  showBossBar(false);
  shopStock = null; shopTab = 'gear';
  $('toasts').innerHTML = '';
  const def = MAPS[idx];
  toast('【' + def.name + '】' + def.sub + ' · 推荐 ' + def.tag + ' · 推荐战力 ' + recPowerOf(idx), 'gold');
  if (def.hazard) toast(def.hazard, 'red');
  const DD = curDiff();
  toast(diffToastTxt(DD), DD.cls);
  const pr = $('hudPrompt'); if (pr) { pr.innerHTML = ''; }
  profile.map = idx;
  saveProfile();
  SFX.portal();
}
function nextMap() {
  if (curMap >= LAST_MAP) { showVictory(); return; }
  const p = player;
  p.x = 110; p.y = GROUND_Y; p.vx = 0; p.vy = 0; p.state = 'idle'; p.castKind = ''; p.dashT = 0;
  enterMap(curMap + 1, { keepPlayer: true });
  p.hp = Math.min(p.maxHp, p.hp + Math.round(p.maxHp * 0.25));
  floatText(p.x, p.y - 100, '休整回复', '#7ee787', 16);
  saveProfile();
}

function startNewGame(cls) {
  profile = newProfile(cls, selDiff);
  player = makePlayer(cls, profile);
  state = 'play';
  applyClassHud();
  $('hud').classList.remove('hidden');
  showScreen(null);
  enterMap(0, { keepPlayer: true });
  toast('选择职业：' + CLASSES[cls].name + ' · 击败每张地图的首领开启传送阵', 'gold');
  SFX.click();
}
function continueGame() {
  if (!savedProfile) { showSelect(); return; }
  profile = savedProfile;
  player = makePlayer(profile.cls, profile);
  state = 'play';
  applyClassHud();
  $('hud').classList.remove('hidden');
  showScreen(null);
  selDiff = diffById(profile.diff).id;
  const m = clamp(profile.map || 0, 0, LAST_MAP);
  const keepHp = profile.hp;
  enterMap(m, { keepPlayer: true, restoreHp: keepHp });
  if (keepHp) player.hp = clamp(keepHp, 1, player.maxHp);
  toast('欢迎回来，' + CLASSES[profile.cls].name + ' Lv.' + profile.lvl + ' · 继续你的远征', 'gold');
  SFX.click();
}
function applyClassHud() {
  const C = CLASSES[profile.cls];
  $('hudName').textContent = C.name;
  $('hudCls').textContent = C.clsName;
  const atkIcon = document.querySelector('#sk_atk .icon');
  if (atkIcon) atkIcon.textContent = C.atkIcon;
  $('sk_s1_name').textContent = C.s1.name;
  $('sk_s2_name').textContent = C.s2.name;
  const s1i = document.querySelector('#sk_s1 .icon'), s2i = document.querySelector('#sk_s2 .icon');
  if (s1i) s1i.textContent = C.s1.icon;
  if (s2i) s2i.textContent = C.s2.icon;
}

function pauseGame() {
  if (state !== 'play' || !profile) return;
  state = 'pause';
  saveProfile();
  fillPausePanel();
  showScreen('ovPause');
  SFX.click();
}
function resumeGame() {
  if (state !== 'pause') return;
  state = 'play';
  showScreen(null);
  SFX.click();
}
function fillPausePanel() {
  const p = player;
  $('pauseLv').textContent = 'Lv.' + p.lvl;
  $('pauseAtk').textContent = Math.round(p.atk);
  $('pausePower').textContent = p.power;
  $('pauseKills').textContent = profile.kills || 0;
  const box = $('pauseMaps');
  box.innerHTML = '';
  const maxI = unlockedMax();
  MAPS.forEach((m, i) => {
    const b = document.createElement('button');
    b.className = 'map-btn' + (i === curMap ? ' cur' : '') + (i > maxI ? ' locked' : '');
    const bst = bossStatsAt(i);
    const stateTxt = (i > maxI ? '未解锁（先击败上一张地图的首领）' : (profile.cleared[i] ? '已通关 · 可刷怪' : '挑战中') + (i === curMap ? ' · 当前' : '')) + ' · 首领战力 ' + bst.power + ' · 推荐战力 ' + recPowerOf(i);
    b.innerHTML = '<b>' + (i + 1) + '. ' + m.name + ' <span style="opacity:.7;font-weight:500">' + m.tag + '</span></b><small>' + stateTxt + '</small>';
    b.onclick = () => {
      if (i > maxI) { SFX.no(); return; }
      SFX.click();
      state = 'play'; showScreen(null);
      if (i !== curMap) enterMap(i, { keepPlayer: true });
    };
    box.appendChild(b);
  });
  const sBtn = $('btnPauseShop'), sHint = $('pauseShopHint');
  const block = shopBlockReason();
  if (sBtn) { sBtn.classList.toggle('disabled', !!block); sBtn.textContent = block ? '🏪 商店（战斗中不可用）' : '🏪 商店'; }
  if (sHint) { sHint.textContent = block ? '⚔ ' + block + '（脱战后可打开）' : '脱战状态：可打开商店购买装备与永久强化'; sHint.className = 'shop-hint' + (block ? ' busy' : ''); }
  const pe = $('pausePassive');
  if (pe) { const P = passiveOf(p.cls); pe.innerHTML = '<span class="pb-tag">职业被动</span><b>' + P.name + '</b>' + P.desc; }
  renderPauseDiff();
}
function showVictory() {
  if (state !== 'play') return;
  state = 'victory';
  saveProfile();
  const p = player;
  $('vicCls').textContent = CLASSES[p.cls].name;
  $('vicLv').textContent = 'Lv.' + p.lvl;
  $('vicPower').textContent = p.power;
  $('vicTime').textContent = fmtTime(profile.time || 0);
  $('vicKills').textContent = profile.kills || 0;
  const DV = curDiff();
  if ($('vicDiff')) { $('vicDiff').textContent = DV.name; $('vicDiff').style.color = DV.color; }
  showScreen('ovVictory');
  SFX.levelup();
  whiteFlash = 0.5;
}

// ---------- update orchestration ----------
function updatePrompt() {
  const p = player;
  let txt = '';
  if (world.portalOpen && Math.abs(p.x - world.portalX) < 82) {
    txt = world.idx < LAST_MAP ? '按 <b>E</b> 踏入传送阵 · 前往「' + MAPS[world.idx + 1].name + '」' : '按 <b>E</b> 查看远征结算';
  } else if (world.portalOpen && !world.arenaLock && p.x > world.arenaL - 40 && world.idx < LAST_MAP) {
    txt = '传送阵已开启 → 向右前进前往「' + MAPS[world.idx + 1].name + '」';
  }
  if (world.prompt !== txt) {
    world.prompt = txt;
    const el = $('hudPrompt'); if (el) el.innerHTML = txt;
  }
}
function updateCamera(dt, f) {
  const p = player;
  const target = world.arenaLock ? world.worldW - W : clamp(p.x - W * 0.42, 0, world.worldW - W);
  camX += (target - camX) * Math.min(1, (world.arenaLock ? 0.16 : 0.12) * f);
  camX = clamp(camX, 0, Math.max(0, world.worldW - W));
}
function updatePlay(dt, f) {
  world.time += dt;
  profile.time = (profile.time || 0) + dt;
  updateFx(dt, f);
  if (hitstop > 0) { hitstop -= dt; return; }
  updatePlayer(dt, f);
  updateMobs(dt, f);
  updateZones(dt, f);
  updateShots(dt, f);
  updateHazards(dt, f);
  updatePickups(dt, f);
  updateSpawner(dt);
  if (!world.bossTriggered && world.boss && !world.boss.dead && player.x > world.arenaL + 170) triggerBoss();
  updateCamera(dt, f);
  updateSafe(dt);
  updatePrompt();
  saveTimer += dt;
  if (saveTimer > 5) { saveTimer = 0; saveProfile(); }
  if (world.victoryT >= 0) { world.victoryT += dt; if (world.victoryT > 2.3) { world.victoryT = -1; showVictory(); } }
}

// =====================================================================
// Part 3: rendering / backgrounds / HUD / previews / input / boot
// =====================================================================

const THEME = {
  plains: { top: '#62b85a', top2: '#4a9a49', body: '#7a5134', body2: '#68422b', dark: '#4d2f1e', platBody: '#8a5d3b', platTop: '#6cc05a', platEdge: '#553722', vignette: 'rgba(10,22,44,0.30)' },
  forest: { top: '#438e5a', top2: '#2f6f47', body: '#3a2f2a', body2: '#2c2320', dark: '#1d1716', platBody: '#4d3b2c', platTop: '#4f9a5e', platEdge: '#2b1f16', vignette: 'rgba(4,16,18,0.52)' },
  mine: { top: '#5c5266', top2: '#463d52', body: '#3a3344', body2: '#2e2837', dark: '#1e1a28', platBody: '#4a3c34', platTop: '#6e5e66', platEdge: '#241b26', vignette: 'rgba(2,3,10,0.74)' },
  castle: { top: '#6a3a4c', top2: '#4f2a3a', body: '#3c2233', body2: '#2e1a29', dark: '#1e101c', platBody: '#3a2233', platTop: '#7a4052', platEdge: '#241220', vignette: 'rgba(16,3,12,0.62)' },
  lava: { top: '#5a2a22', top2: '#3f1a16', body: '#2e1b1c', body2: '#241416', dark: '#170c0e', platBody: '#3d2622', platTop: '#7a3324', platEdge: '#1c0d0c', vignette: 'rgba(20,4,2,0.55)' },
  ice: { top: '#cfe6f5', top2: '#a9cfe6', body: '#5b7b9c', body2: '#4a6788', dark: '#324a68', platBody: '#6f93b8', platTop: '#e8f6ff', platEdge: '#2d4562', vignette: 'rgba(12,26,54,0.42)' },
  toxic: { top: '#6a9440', top2: '#4c6f2c', body: '#3a3a24', body2: '#2d2d1c', dark: '#1b1c12', platBody: '#4a3f2c', platTop: '#84aa4c', platEdge: '#222416', vignette: 'rgba(10,22,6,0.5)' },
};
const frac = (x) => x - Math.floor(x);
const hash = (n) => frac(Math.sin(n * 127.1 + 311.7) * 43758.5453);
function wrap(v, m) { v = v % m; return v < 0 ? v + m : v; }
function rr(c, x, y, w, h, r) {
  r = Math.min(r, w / 2, h / 2);
  c.beginPath(); c.moveTo(x + r, y);
  c.arcTo(x + w, y, x + w, y + h, r); c.arcTo(x + w, y + h, x, y + h, r);
  c.arcTo(x, y + h, x, y, r); c.arcTo(x, y, x + w, y, r); c.closePath();
}
function drawShadow(c, x, y, rx, alpha) {
  c.save(); c.globalAlpha = alpha == null ? 0.28 : alpha; c.fillStyle = '#000';
  c.beginPath(); c.ellipse(x, y, rx, rx * 0.28, 0, 0, TAU); c.fill(); c.restore();
}
/* Core sprite blitter. (x, y) is the feet anchor in the target context's coordinate space. */
function blitSprite(c, name, anim, frameF, x, y, face, h, opts) {
  const s = SPR[name]; if (!s) return;
  const a = s.anims[anim] || s.anims.idle;
  let idx = opts && opts.idx != null ? opts.idx : Math.floor(frameF * a.fps);
  idx = clamp(idx, 0, a.n - 1);
  const k = h / s.h;
  const dw = s.fw * k, dh = s.fh * k;
  const sx = idx * s.fw, sy = a.row * s.fh;
  c.save();
  c.translate(x, y);
  if (face < 0) c.scale(-1, 1);
  if (opts && opts.alpha != null) c.globalAlpha *= opts.alpha;
  c.drawImage(s.img, sx, sy, s.fw, s.fh, -s.ax * k, -s.ay * k, dw, dh);
  if (opts && opts.flash > 0 && s.white) {
    c.globalAlpha = Math.min(1, opts.flash) * 0.85;
    c.drawImage(s.white, sx, sy, s.fw, s.fh, -s.ax * k, -s.ay * k, dw, dh);
  }
  c.restore();
}

// ---------- backgrounds ----------
function bgCloud(x, y, w) {
  ctx.beginPath();
  ctx.arc(x, y, w * 0.22, 0, TAU); ctx.arc(x + w * 0.24, y - w * 0.08, w * 0.26, 0, TAU);
  ctx.arc(x + w * 0.52, y, w * 0.2, 0, TAU); ctx.arc(x + w * 0.26, y + w * 0.08, w * 0.24, 0, TAU);
  ctx.fill();
}
function bgTree(x, baseY, s, col1, col2, trunk) {
  ctx.fillStyle = trunk; ctx.fillRect(x - 5 * s, baseY - 46 * s, 10 * s, 46 * s);
  ctx.fillStyle = col1;
  ctx.beginPath(); ctx.arc(x, baseY - 64 * s, 27 * s, 0, TAU); ctx.arc(x - 20 * s, baseY - 50 * s, 20 * s, 0, TAU); ctx.arc(x + 20 * s, baseY - 50 * s, 20 * s, 0, TAU); ctx.fill();
  ctx.fillStyle = col2;
  ctx.beginPath(); ctx.arc(x - 5 * s, baseY - 72 * s, 15 * s, 0, TAU); ctx.arc(x + 12 * s, baseY - 56 * s, 11 * s, 0, TAU); ctx.fill();
}
function bgPine(x, baseY, s, col, trunk) {
  ctx.fillStyle = trunk; ctx.fillRect(x - 4 * s, baseY - 30 * s, 8 * s, 30 * s);
  ctx.fillStyle = col;
  for (let i = 0; i < 3; i++) {
    const yy = baseY - 26 * s - i * 24 * s, ww = (30 - i * 7) * s;
    ctx.beginPath(); ctx.moveTo(x - ww, yy); ctx.lineTo(x, yy - 38 * s); ctx.lineTo(x + ww, yy); ctx.closePath(); ctx.fill();
  }
}
function drawBgPlains(cx) {
  const g = ctx.createLinearGradient(0, 0, 0, H);
  g.addColorStop(0, '#4f9ce9'); g.addColorStop(0.45, '#93d0f8'); g.addColorStop(0.78, '#d9eeff'); g.addColorStop(1, '#fdf3cf');
  ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
  const sg = ctx.createRadialGradient(775, 92, 8, 775, 92, 150);
  sg.addColorStop(0, 'rgba(255,250,210,0.95)'); sg.addColorStop(0.3, 'rgba(255,236,150,0.5)'); sg.addColorStop(1, 'rgba(255,236,150,0)');
  ctx.fillStyle = sg; ctx.fillRect(610, -70, 340, 340);
  ctx.fillStyle = '#fff7cf'; ctx.beginPath(); ctx.arc(775, 92, 32, 0, TAU); ctx.fill();
  ctx.fillStyle = 'rgba(255,255,255,0.9)';
  for (let i = 0; i < 6; i++) {
    const cw = 120 + (i % 3) * 44;
    const x = wrap(i * 238 - cx * 0.1 + gt * (5 + i * 1.6), W + 360) - 180;
    bgCloud(x, 54 + (i % 4) * 34, cw);
  }
  ctx.fillStyle = '#a3cde4';
  ctx.beginPath(); ctx.moveTo(-20, GROUND_Y + 20);
  for (let i = -1; i <= 11; i++) { const bx = i * 110 - wrap(cx * 0.15, 110); const hh = 100 + hash(i * 3.7) * 130; ctx.lineTo(bx + 55, GROUND_Y + 10 - hh); ctx.lineTo(bx + 110, GROUND_Y + 20); }
  ctx.lineTo(W + 20, GROUND_Y + 20); ctx.closePath(); ctx.fill();
  ctx.fillStyle = '#b6d9ea';
  for (let i = -1; i <= 11; i++) { const bx = i * 110 - wrap(cx * 0.15, 110); const hh = 100 + hash(i * 3.7) * 130; if (hh > 170) { ctx.beginPath(); ctx.moveTo(bx + 55, GROUND_Y + 10 - hh); ctx.lineTo(bx + 40, GROUND_Y + 10 - hh + 34); ctx.lineTo(bx + 70, GROUND_Y + 10 - hh + 34); ctx.closePath(); ctx.fill(); } }
  ctx.fillStyle = '#84c79a';
  ctx.beginPath(); ctx.moveTo(0, H);
  for (let x = 0; x <= W + 40; x += 40) { const wx = x + cx * 0.3; ctx.lineTo(x, GROUND_Y - 16 - Math.sin(wx * 0.004) * 40 - Math.sin(wx * 0.011 + 1.3) * 18); }
  ctx.lineTo(W, H); ctx.closePath(); ctx.fill();
  ctx.fillStyle = '#6bb283';
  ctx.beginPath(); ctx.moveTo(0, H);
  for (let x = 0; x <= W + 40; x += 40) { const wx = x + cx * 0.45 + 500; ctx.lineTo(x, GROUND_Y + 6 - Math.sin(wx * 0.006 + 2) * 26 - Math.sin(wx * 0.015) * 10); }
  ctx.lineTo(W, H); ctx.closePath(); ctx.fill();
  for (let i = 0; i < 12; i++) { const tx = wrap(i * 195 - cx * 0.55, W + 380) - 190; bgTree(tx, GROUND_Y + 2, 0.78 + hash(i * 1.7) * 0.36, '#48925f', '#3c7d52', '#6a4c34'); }
  for (let i = 0; i < 8; i++) { const tx = wrap(i * 310 - cx * 0.68 + 90, W + 460) - 230; bgPine(tx, GROUND_Y + 6, 1.05 + hash(i * 4.1) * 0.4, '#3f8656', '#5c4330'); }
}
function drawBgForest(cx) {
  const g = ctx.createLinearGradient(0, 0, 0, H);
  g.addColorStop(0, '#0a1a30'); g.addColorStop(0.5, '#17394a'); g.addColorStop(0.85, '#2c5a58'); g.addColorStop(1, '#3a6b5e');
  ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
  ctx.fillStyle = 'rgba(230,245,255,0.8)';
  for (let i = 0; i < 46; i++) { const sx = hash(i * 2.1) * W, sy = hash(i * 5.3) * 240, tw = 0.35 + 0.65 * Math.abs(Math.sin(gt * 1.4 + i)); ctx.globalAlpha = tw * 0.8; ctx.fillRect(sx, sy, 2, 2); }
  ctx.globalAlpha = 1;
  const mg = ctx.createRadialGradient(770, 92, 10, 770, 92, 130);
  mg.addColorStop(0, 'rgba(220,240,235,0.5)'); mg.addColorStop(0.3, 'rgba(180,220,220,0.18)'); mg.addColorStop(1, 'rgba(180,220,220,0)');
  ctx.fillStyle = mg; ctx.fillRect(620, -40, 300, 270);
  ctx.fillStyle = '#e6f3ea'; ctx.beginPath(); ctx.arc(770, 92, 34, 0, TAU); ctx.fill();
  ctx.fillStyle = 'rgba(170,200,200,0.25)'; ctx.beginPath(); ctx.arc(782, 84, 8, 0, TAU); ctx.arc(760, 104, 5, 0, TAU); ctx.fill();
  // far / mid / near tree walls
  const layers = [[0.14, '#122b35', 0.9, 150], [0.28, '#17393c', 1.1, 120], [0.46, '#1f4a45', 1.35, 100]];
  for (let li = 0; li < 3; li++) {
    const la = layers[li];
    for (let i = 0; i < 12; i++) {
      const tx = wrap(i * la[3] - cx * la[0], W + 300) - 150;
      bgPine(tx, GROUND_Y + 12, la[2] * (0.8 + hash(i * 3.1 + li) * 0.5), la[1], '#0e1f22');
    }
  }
  const fog = ctx.createLinearGradient(0, 260, 0, GROUND_Y + 40);
  fog.addColorStop(0, 'rgba(150,205,195,0)'); fog.addColorStop(1, 'rgba(150,205,195,0.2)');
  ctx.fillStyle = fog; ctx.fillRect(0, 260, W, GROUND_Y + 40 - 260);
  ctx.save(); ctx.globalCompositeOperation = 'lighter';
  for (let i = 0; i < 16; i++) {
    const fx = wrap(hash(i * 9.3) * 1400 - cx * 0.7 + Math.sin(gt * 0.5 + i) * 24, W + 80) - 40;
    const fy = 230 + hash(i * 4.7) * 220 + Math.sin(gt * 1.3 + i * 2) * 14;
    const a = 0.35 + 0.45 * Math.abs(Math.sin(gt * 2 + i * 1.7));
    ctx.fillStyle = 'rgba(200,255,150,' + a.toFixed(3) + ')';
    ctx.beginPath(); ctx.arc(fx, fy, 2.4, 0, TAU); ctx.fill();
    ctx.fillStyle = 'rgba(160,255,120,' + (a * 0.25).toFixed(3) + ')';
    ctx.beginPath(); ctx.arc(fx, fy, 8, 0, TAU); ctx.fill();
  }
  ctx.restore();
}
function drawBgMine(cx) {
  const g = ctx.createLinearGradient(0, 0, 0, H);
  g.addColorStop(0, '#06070e'); g.addColorStop(0.5, '#121523'); g.addColorStop(1, '#1c1f30');
  ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
  // far wall rock shapes
  ctx.fillStyle = '#141827';
  for (let i = 0; i < 9; i++) { const bx = wrap(i * 170 - cx * 0.2, W + 300) - 150; const bw = 90 + hash(i * 2.2) * 80; ctx.beginPath(); ctx.ellipse(bx, 300 + hash(i * 5.5) * 90, bw, 150, 0, 0, TAU); ctx.fill(); }
  // back-wall crystals with glow
  ctx.save(); ctx.globalCompositeOperation = 'lighter';
  for (let i = 0; i < 7; i++) {
    const bx = wrap(i * 210 - cx * 0.34 + 60, W + 240) - 120, by = 250 + hash(i * 6.1) * 120;
    const pu = 0.5 + 0.5 * Math.sin(gt * 1.6 + i * 2.1);
    const col = i % 2 ? '#37d6ff' : '#b07cff';
    ctx.globalAlpha = 0.12 + 0.14 * pu;
    ctx.fillStyle = col; ctx.beginPath(); ctx.arc(bx, by, 46 + pu * 10, 0, TAU); ctx.fill();
    ctx.globalAlpha = 0.85; ctx.fillStyle = col;
    ctx.beginPath(); ctx.moveTo(bx, by - 34); ctx.lineTo(bx + 11, by - 6); ctx.lineTo(bx + 6, by + 22); ctx.lineTo(bx - 7, by + 22); ctx.lineTo(bx - 12, by - 8); ctx.closePath(); ctx.fill();
    ctx.globalAlpha = 0.5; ctx.fillStyle = '#e8fbff';
    ctx.beginPath(); ctx.moveTo(bx, by - 34); ctx.lineTo(bx + 11, by - 6); ctx.lineTo(bx + 1, by + 2); ctx.closePath(); ctx.fill();
  }
  ctx.restore();
  // pillars
  ctx.fillStyle = '#0e111c';
  for (let i = 0; i < 7; i++) { const bx = wrap(i * 260 - cx * 0.42 + 120, W + 360) - 180; ctx.fillRect(bx, 90, 46, GROUND_Y - 70); ctx.fillRect(bx - 12, 84, 70, 22); }
  ctx.fillStyle = '#1a1f31';
  for (let i = 0; i < 7; i++) { const bx = wrap(i * 260 - cx * 0.42 + 120, W + 360) - 180; ctx.fillRect(bx + 4, 110, 8, GROUND_Y - 110); }
  // ceiling stalactites
  ctx.fillStyle = '#090b14';
  ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(W, 0);
  for (let x = W; x >= -40; x -= 46) { const wx = x + wrap(cx * 0.5, 46); const hh = 26 + hash(wx * 0.03) * 70; ctx.lineTo(x + 20, hh); ctx.lineTo(x, 14 + hash(wx * 0.07) * 10); }
  ctx.closePath(); ctx.fill();
  ctx.fillStyle = '#10131f';
  for (let i = 0; i < 12; i++) { const bx = wrap(i * 118 - cx * 0.3, W + 160) - 80; const hh = 20 + hash(i * 3.3) * 46; ctx.beginPath(); ctx.moveTo(bx - 16, 0); ctx.lineTo(bx, hh); ctx.lineTo(bx + 16, 0); ctx.closePath(); ctx.fill(); }
  // ground fog
  const fog = ctx.createLinearGradient(0, 360, 0, GROUND_Y + 20);
  fog.addColorStop(0, 'rgba(70,90,130,0)'); fog.addColorStop(1, 'rgba(70,90,130,0.20)');
  ctx.fillStyle = fog; ctx.fillRect(0, 360, W, GROUND_Y + 20 - 360);
}
function drawBgCastle(cx) {
  const g = ctx.createLinearGradient(0, 0, 0, H);
  g.addColorStop(0, '#150818'); g.addColorStop(0.42, '#3b0f27'); g.addColorStop(0.78, '#8a2330'); g.addColorStop(1, '#d4552f');
  ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
  // storm clouds
  ctx.fillStyle = 'rgba(24,8,24,0.55)';
  for (let i = 0; i < 6; i++) { const cw = 170 + (i % 3) * 60; const x = wrap(i * 250 - cx * 0.08 + gt * 6, W + 400) - 200; bgCloud(x, 56 + (i % 3) * 30, cw); }
  // distant castle towers
  ctx.fillStyle = '#1d0c20';
  for (let i = 0; i < 8; i++) {
    const tx = wrap(i * 200 - cx * 0.18 + 40, W + 320) - 160;
    const th = 130 + hash(i * 2.9) * 120, tw = 46 + hash(i * 1.3) * 26;
    ctx.fillRect(tx, GROUND_Y - th, tw, th + 30);
    ctx.beginPath(); ctx.moveTo(tx - 8, GROUND_Y - th); ctx.lineTo(tx + tw / 2, GROUND_Y - th - 44); ctx.lineTo(tx + tw + 8, GROUND_Y - th); ctx.closePath(); ctx.fill();
    ctx.fillStyle = 'rgba(255,170,70,' + (0.55 + 0.35 * Math.sin(gt * 2.2 + i * 1.9)).toFixed(3) + ')';
    for (let w = 0; w < 3; w++) ctx.fillRect(tx + tw * 0.32, GROUND_Y - th + 24 + w * 34, 9, 14);
    ctx.fillStyle = '#1d0c20';
  }
  // lava glow on horizon
  const lg = ctx.createLinearGradient(0, GROUND_Y - 90, 0, GROUND_Y + 10);
  lg.addColorStop(0, 'rgba(255,120,50,0)'); lg.addColorStop(1, 'rgba(255,130,50,0.5)');
  ctx.fillStyle = lg; ctx.fillRect(0, GROUND_Y - 90, W, 100);
  // lightning flash
  const ph = gt % 6.7;
  if (ph < 0.26) {
    const a = 1 - Math.abs(ph - 0.08) / 0.18;
    if (a > 0) {
      ctx.fillStyle = 'rgba(255,235,240,' + (a * 0.16).toFixed(3) + ')'; ctx.fillRect(0, 0, W, GROUND_Y);
      ctx.strokeStyle = 'rgba(255,240,245,' + (a * 0.85).toFixed(3) + ')'; ctx.lineWidth = 3; ctx.beginPath();
      let lx = 620, ly = 0; ctx.moveTo(lx, ly);
      for (let k = 0; k < 6; k++) { lx += (hash(k * 3.1 + Math.floor(gt / 6.7)) - 0.5) * 70; ly += 40; ctx.lineTo(lx, ly); }
      ctx.stroke();
    }
  }
  // rising embers
  ctx.save(); ctx.globalCompositeOperation = 'lighter';
  for (let i = 0; i < 22; i++) {
    const ex = wrap(hash(i * 7.7) * 1300 - cx * 0.6 + Math.sin(gt + i) * 20, W + 60) - 30;
    const ey = GROUND_Y - wrap(gt * (26 + hash(i * 3.3) * 34) + hash(i * 11) * 420, 420);
    const a = 0.25 + 0.55 * Math.abs(Math.sin(gt * 3 + i * 1.3));
    ctx.fillStyle = 'rgba(255,150,70,' + a.toFixed(3) + ')'; ctx.beginPath(); ctx.arc(ex, ey, 2 + hash(i) * 1.6, 0, TAU); ctx.fill();
  }
  ctx.restore();
}
// ---- lava rift backdrop: volcanoes, glowing lava falls, drifting embers ----
function drawBgLava(cx) {
  const g = ctx.createLinearGradient(0, 0, 0, H);
  g.addColorStop(0, '#12060a'); g.addColorStop(0.38, '#3a0f12'); g.addColorStop(0.72, '#7a2414'); g.addColorStop(1, '#d6501f');
  ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
  ctx.fillStyle = 'rgba(18,6,8,0.6)';
  for (let i = 0; i < 6; i++) { const cw = 180 + (i % 3) * 60; const x = wrap(i * 250 - cx * 0.08 + gt * 8, W + 420) - 210; bgCloud(x, 46 + (i % 3) * 30, cw); }
  // distant volcanoes with glowing craters
  for (let i = 0; i < 5; i++) {
    const bx = wrap(i * 320 - cx * 0.16 + 60, W + 340) - 170;
    const vh = 150 + hash(i * 2.3) * 110;
    ctx.fillStyle = '#200a0d';
    ctx.beginPath(); ctx.moveTo(bx - 150, GROUND_Y + 12); ctx.lineTo(bx - 34, GROUND_Y - vh); ctx.lineTo(bx + 34, GROUND_Y - vh); ctx.lineTo(bx + 150, GROUND_Y + 12); ctx.closePath(); ctx.fill();
    ctx.fillStyle = 'rgba(255,140,50,' + (0.55 + 0.3 * Math.sin(gt * 1.7 + i)).toFixed(3) + ')';
    ctx.beginPath(); ctx.ellipse(bx, GROUND_Y - vh, 26, 7, 0, 0, TAU); ctx.fill();
    ctx.strokeStyle = 'rgba(255,120,40,0.5)'; ctx.lineWidth = 4;
    ctx.beginPath(); ctx.moveTo(bx + 6, GROUND_Y - vh + 4); ctx.quadraticCurveTo(bx + 26, GROUND_Y - vh * 0.5, bx + 18, GROUND_Y + 6); ctx.stroke();
  }
  // glowing lava falls on the cave wall
  ctx.save(); ctx.globalCompositeOperation = 'lighter';
  for (let i = 0; i < 4; i++) {
    const fx = wrap(i * 280 - cx * 0.22 + 140, W + 320) - 160;
    const fg = ctx.createLinearGradient(0, 150, 0, GROUND_Y);
    fg.addColorStop(0, 'rgba(255,180,70,0)'); fg.addColorStop(0.25, 'rgba(255,140,50,0.5)'); fg.addColorStop(1, 'rgba(255,220,120,0.8)');
    ctx.fillStyle = fg; ctx.fillRect(fx - 9, 150, 18, GROUND_Y - 150);
    const fl = 0.5 + 0.5 * Math.sin(gt * 5 + i * 2);
    ctx.fillStyle = 'rgba(255,150,60,0.16)'; ctx.beginPath(); ctx.ellipse(fx, GROUND_Y - 6, 70 + fl * 14, 22, 0, 0, TAU); ctx.fill();
  }
  ctx.restore();
  // jagged mid-ground ridge (stable while scrolling)
  ctx.fillStyle = '#1a0909';
  ctx.beginPath(); ctx.moveTo(0, H);
  const ridgeBase = Math.floor(cx * 0.34 / 60) * 60;
  for (let i = -1; i <= Math.ceil(W / 60) + 2; i++) {
    const wx = ridgeBase + i * 60, sx = wx - cx * 0.34;
    ctx.lineTo(sx, GROUND_Y + 12 - (60 + hash((wx / 60) * 1.9) * 90));
  }
  ctx.lineTo(W, H); ctx.closePath(); ctx.fill();
  // lava lake glow at horizon
  const lg = ctx.createLinearGradient(0, GROUND_Y - 80, 0, GROUND_Y + 10);
  lg.addColorStop(0, 'rgba(255,110,40,0)'); lg.addColorStop(1, 'rgba(255,130,45,0.55)');
  ctx.fillStyle = lg; ctx.fillRect(0, GROUND_Y - 80, W, 100);
  // rising embers
  ctx.save(); ctx.globalCompositeOperation = 'lighter';
  for (let i = 0; i < 30; i++) {
    const ex = wrap(hash(i * 7.3) * 1400 - cx * 0.62 + Math.sin(gt + i) * 26, W + 60) - 30;
    const ey = GROUND_Y - wrap(gt * (30 + hash(i * 3.7) * 44) + hash(i * 11) * 460, 460);
    const a = 0.3 + 0.6 * Math.abs(Math.sin(gt * 3 + i * 1.3));
    ctx.fillStyle = 'rgba(255,160,70,' + a.toFixed(3) + ')'; ctx.beginPath(); ctx.arc(ex, ey, 2 + hash(i) * 2, 0, TAU); ctx.fill();
  }
  ctx.restore();
}
// ---- frozen tundra backdrop: aurora, snow peaks, falling snow ----
function drawBgIce(cx) {
  const g = ctx.createLinearGradient(0, 0, 0, H);
  g.addColorStop(0, '#081426'); g.addColorStop(0.4, '#17365c'); g.addColorStop(0.78, '#4f86b8'); g.addColorStop(1, '#cfe8fa');
  ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
  ctx.fillStyle = 'rgba(230,244,255,0.85)';
  for (let i = 0; i < 40; i++) { const sx = hash(i * 2.3) * W, sy = hash(i * 5.1) * 220, tw = 0.4 + 0.6 * Math.abs(Math.sin(gt * 1.3 + i * 1.7)); ctx.globalAlpha = tw * 0.8; ctx.fillRect(sx, sy, 2, 2); }
  ctx.globalAlpha = 1;
  // aurora curtains
  ctx.save(); ctx.globalCompositeOperation = 'lighter';
  for (let b = 0; b < 3; b++) {
    const col = b === 0 ? '110,255,190' : b === 1 ? '120,200,255' : '185,135,255';
    for (let i = 0; i < 9; i++) {
      const ax = wrap(i * 130 + b * 55 - cx * 0.05 + Math.sin(gt * 0.3 + b + i * 0.7) * 26, W + 220) - 110;
      const topY = 26 + b * 20 + Math.sin(gt * 0.45 + i * 1.1 + b) * 10;
      const len = 170 + 60 * Math.sin(gt * 0.5 + i * 0.8 + b * 1.7);
      const sway = Math.sin(gt * 0.35 + i + b) * 18;
      const ag = ctx.createLinearGradient(0, topY, 0, topY + len);
      ag.addColorStop(0, 'rgba(' + col + ',' + (0.20 - b * 0.03).toFixed(3) + ')');
      ag.addColorStop(0.45, 'rgba(' + col + ',' + (0.10 - b * 0.02).toFixed(3) + ')');
      ag.addColorStop(1, 'rgba(' + col + ',0)');
      ctx.fillStyle = ag;
      ctx.beginPath();
      ctx.moveTo(ax - 7, topY); ctx.lineTo(ax + 7, topY);
      ctx.lineTo(ax + 30 + sway + len * 0.12, topY + len);
      ctx.lineTo(ax - 14 + sway - len * 0.12, topY + len);
      ctx.closePath(); ctx.fill();
    }
  }
  ctx.restore();
  // cold moon
  const mg = ctx.createRadialGradient(790, 96, 8, 790, 96, 140);
  mg.addColorStop(0, 'rgba(235,248,255,0.7)'); mg.addColorStop(0.3, 'rgba(190,225,255,0.25)'); mg.addColorStop(1, 'rgba(190,225,255,0)');
  ctx.fillStyle = mg; ctx.fillRect(640, -50, 300, 300);
  ctx.fillStyle = '#eef8ff'; ctx.beginPath(); ctx.arc(790, 96, 36, 0, TAU); ctx.fill();
  // three layers of snow peaks with caps
  const layers = [[0.12, '#2c4f78', 200, 150], [0.26, '#3d6692', 150, 120], [0.44, '#6f99bf', 100, 90]];
  for (let li = 0; li < 3; li++) {
    const la = layers[li];
    const base = Math.floor(cx * la[0] / 210) * 210;
    for (let i = -1; i < 8; i++) {
      const wx = base + i * 210, sx = wx - cx * la[0];
      const hh = la[2] + hash(wx * 0.011 + li * 3.1) * la[3];
      ctx.fillStyle = la[1];
      ctx.beginPath(); ctx.moveTo(sx - 150, GROUND_Y + 14); ctx.lineTo(sx - 26, GROUND_Y + 14 - hh); ctx.lineTo(sx, GROUND_Y + 8 - hh); ctx.lineTo(sx + 30, GROUND_Y + 14 - hh); ctx.lineTo(sx + 160, GROUND_Y + 14); ctx.closePath(); ctx.fill();
      ctx.fillStyle = 'rgba(230,245,255,' + (0.5 + li * 0.12).toFixed(2) + ')';
      ctx.beginPath(); ctx.moveTo(sx - 26, GROUND_Y + 14 - hh); ctx.lineTo(sx, GROUND_Y + 8 - hh); ctx.lineTo(sx + 30, GROUND_Y + 14 - hh); ctx.lineTo(sx + 12, GROUND_Y + 44 - hh); ctx.lineTo(sx - 4, GROUND_Y + 28 - hh); ctx.lineTo(sx - 16, GROUND_Y + 48 - hh); ctx.closePath(); ctx.fill();
    }
  }
  // snow haze near the ground
  const fog = ctx.createLinearGradient(0, GROUND_Y - 60, 0, GROUND_Y + 10);
  fog.addColorStop(0, 'rgba(220,240,255,0)'); fog.addColorStop(1, 'rgba(220,240,255,0.35)');
  ctx.fillStyle = fog; ctx.fillRect(0, GROUND_Y - 60, W, 80);
  // frozen lake shimmer
  ctx.save(); ctx.globalCompositeOperation = 'lighter';
  for (let i = 0; i < 5; i++) {
    const fx = wrap(i * 280 - cx * 0.3 + 80, W + 300) - 150;
    ctx.fillStyle = 'rgba(160,220,255,0.10)'; ctx.beginPath(); ctx.ellipse(fx, GROUND_Y - 14, 110, 10, 0, 0, TAU); ctx.fill();
  }
  ctx.restore();
  // falling snow
  ctx.fillStyle = 'rgba(255,255,255,0.9)';
  for (let i = 0; i < 70; i++) {
    const sx = wrap(hash(i * 3.3) * 1400 - cx * 0.7 + Math.sin(gt * 0.8 + i) * 30, W + 40) - 20;
    const sy = wrap(gt * (30 + hash(i * 1.9) * 40) + hash(i * 7.7) * 560, 560) - 20;
    const r = 1.2 + hash(i * 5.3) * 2.2;
    ctx.globalAlpha = 0.45 + 0.45 * hash(i * 2.7);
    ctx.beginPath(); ctx.arc(sx, sy, r, 0, TAU); ctx.fill();
  }
  ctx.globalAlpha = 1;
}
// ---- toxic mire backdrop: dead trees, drifting miasma, glowing spores ----
function drawBgToxic(cx) {
  const g = ctx.createLinearGradient(0, 0, 0, H);
  g.addColorStop(0, '#0a130e'); g.addColorStop(0.42, '#182b1c'); g.addColorStop(0.78, '#314a24'); g.addColorStop(1, '#5b7630');
  ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
  // sickly moon
  const mg = ctx.createRadialGradient(760, 100, 10, 760, 100, 150);
  mg.addColorStop(0, 'rgba(200,240,120,0.55)'); mg.addColorStop(0.3, 'rgba(150,210,90,0.22)'); mg.addColorStop(1, 'rgba(150,210,90,0)');
  ctx.fillStyle = mg; ctx.fillRect(610, -50, 300, 300);
  ctx.fillStyle = '#d8ee9a'; ctx.beginPath(); ctx.arc(760, 100, 34, 0, TAU); ctx.fill();
  // layers of dead swamp trees
  const layers = [[0.14, '#16281c', 1.0], [0.3, '#1f3a26', 1.25], [0.48, '#2c4f2c', 1.5]];
  for (let li = 0; li < 3; li++) {
    const la = layers[li];
    const base = Math.floor(cx * la[0] / 120) * 120;
    for (let i = -1; i < 10; i++) {
      const wx = base + i * 120, sx = wx - cx * la[0];
      const hv = hash(wx * 0.017 + li * 2.3);
      ctx.fillStyle = la[1];
      const th = 64 * la[2] + hv * 56;
      ctx.fillRect(sx - 5, GROUND_Y + 12 - th, 9, th);
      ctx.beginPath(); ctx.moveTo(sx, GROUND_Y + 8 - th * 0.8); ctx.lineTo(sx - 36 * la[2], GROUND_Y + 6 - th * 1.08); ctx.lineTo(sx - 8 * la[2], GROUND_Y + 4 - th * 0.94); ctx.closePath(); ctx.fill();
      ctx.beginPath(); ctx.moveTo(sx, GROUND_Y + 6 - th * 0.72); ctx.lineTo(sx + 40 * la[2], GROUND_Y + 6 - th * 1.02); ctx.lineTo(sx + 10 * la[2], GROUND_Y + 2 - th * 0.84); ctx.closePath(); ctx.fill();
    }
  }
  // drifting miasma bands
  ctx.save(); ctx.globalCompositeOperation = 'lighter';
  for (let b = 0; b < 3; b++) {
    const my = 230 + b * 70;
    for (let i = 0; i < 4; i++) {
      const mx = wrap(i * 300 + b * 120 - cx * (0.22 + b * 0.1) + Math.sin(gt * 0.4 + b + i) * 36, W + 360) - 180;
      const mg2 = ctx.createRadialGradient(mx, my, 10, mx, my, 190);
      mg2.addColorStop(0, 'rgba(150,220,90,' + (0.10 + b * 0.03).toFixed(3) + ')'); mg2.addColorStop(1, 'rgba(150,220,90,0)');
      ctx.fillStyle = mg2; ctx.beginPath(); ctx.ellipse(mx, my, 190, 46, 0, 0, TAU); ctx.fill();
    }
  }
  ctx.restore();
  // bog glow at the horizon
  const lg = ctx.createLinearGradient(0, GROUND_Y - 90, 0, GROUND_Y + 10);
  lg.addColorStop(0, 'rgba(140,220,70,0)'); lg.addColorStop(1, 'rgba(150,230,80,0.30)');
  ctx.fillStyle = lg; ctx.fillRect(0, GROUND_Y - 90, W, 100);
  // rising spores
  ctx.save(); ctx.globalCompositeOperation = 'lighter';
  for (let i = 0; i < 26; i++) {
    const bx = wrap(hash(i * 6.1) * 1400 - cx * 0.6 + Math.sin(gt * 0.9 + i) * 22, W + 60) - 30;
    const by = GROUND_Y - wrap(gt * (18 + hash(i * 2.9) * 26) + hash(i * 9.1) * 420, 420);
    const a = 0.25 + 0.45 * Math.abs(Math.sin(gt * 1.6 + i * 1.1));
    const r = 2 + hash(i * 4.4) * 3.4;
    ctx.strokeStyle = 'rgba(170,255,110,' + a.toFixed(3) + ')'; ctx.lineWidth = 1.5;
    ctx.beginPath(); ctx.arc(bx, by, r, 0, TAU); ctx.stroke();
    ctx.fillStyle = 'rgba(170,255,110,' + (a * 0.35).toFixed(3) + ')'; ctx.beginPath(); ctx.arc(bx, by, r, 0, TAU); ctx.fill();
  }
  ctx.restore();
}
function drawBackground(theme, cx) {
  if (theme === 'plains') drawBgPlains(cx);
  else if (theme === 'forest') drawBgForest(cx);
  else if (theme === 'mine') drawBgMine(cx);
  else if (theme === 'lava') drawBgLava(cx);
  else if (theme === 'ice') drawBgIce(cx);
  else if (theme === 'toxic') drawBgToxic(cx);
  else drawBgCastle(cx);
}

// ---------- terrain ----------
function drawGround(theme, viewL, viewR) {
  const T = THEME[theme];
  const x0 = Math.floor(viewL / 64) * 64 - 64, x1 = viewR + 64;
  const depth = H - GROUND_Y + 30;
  ctx.fillStyle = T.body; ctx.fillRect(x0, GROUND_Y, x1 - x0, depth);
  ctx.fillStyle = T.top; ctx.fillRect(x0, GROUND_Y, x1 - x0, 9);
  ctx.fillStyle = T.top2; ctx.fillRect(x0, GROUND_Y + 9, x1 - x0, 4);
  for (let x = x0; x < x1; x += 64) {
    const h = hash(x * 0.013 + 7);
    ctx.globalAlpha = 0.5;
    ctx.fillStyle = h > 0.5 ? T.body2 : T.dark;
    ctx.fillRect(x + 6 + Math.floor(h * 22), GROUND_Y + 24 + Math.floor(hash(x * 0.07) * 58), 18 + Math.floor(h * 16), 9);
    ctx.fillStyle = T.body2;
    ctx.fillRect(x + 34 + Math.floor(h * 10), GROUND_Y + 40 + Math.floor(hash(x * 0.031) * 44), 10, 6);
    ctx.globalAlpha = 1;
  }
  for (let x = x0; x < x1; x += 26) {
    const h = hash(x * 0.05 + 3);
    if (h > 0.52) { ctx.fillStyle = T.top2; ctx.fillRect(x + Math.floor(hash(x * 0.11) * 8), GROUND_Y - 3, 2, 4); ctx.fillRect(x + 4, GROUND_Y - 5, 2, 6); ctx.fillRect(x + 7, GROUND_Y - 2, 2, 3); }
    if (theme === 'plains' && h < 0.2) { ctx.fillStyle = '#ffe066'; ctx.fillRect(x + 10, GROUND_Y - 5, 4, 4); }
    if (theme === 'ice' && h > 0.45) { ctx.fillStyle = 'rgba(255,255,255,0.65)'; ctx.fillRect(x, GROUND_Y - 2, 10 + Math.floor(h * 8), 2); }
    if (theme === 'lava' && h > 0.6) { ctx.fillStyle = 'rgba(255,150,60,' + (0.35 + 0.25 * Math.sin(gt * 3 + x)).toFixed(3) + ')'; ctx.fillRect(x + 4, GROUND_Y + 1, 12, 2); }
    if (theme === 'toxic' && h > 0.72) { ctx.strokeStyle = 'rgba(160,230,90,0.5)'; ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(x + 12, GROUND_Y + 12, 3 + h * 3, 0, TAU); ctx.stroke(); }
  }
}
function drawPlatforms(theme, viewL, viewR) {
  const T = THEME[theme];
  for (const pl of world.platforms) {
    if (pl.x + pl.w < viewL - 30 || pl.x > viewR + 30) continue;
    ctx.fillStyle = 'rgba(0,0,0,0.25)';
    rr(ctx, pl.x + 8, GROUND_Y - 6, pl.w - 16, 8, 4); ctx.fill();
    ctx.fillStyle = T.platEdge; rr(ctx, pl.x, pl.y - 2, pl.w, pl.h + 5, 6); ctx.fill();
    ctx.fillStyle = T.platBody; rr(ctx, pl.x + 1, pl.y, pl.w - 2, pl.h, 5); ctx.fill();
    ctx.fillStyle = T.platTop; rr(ctx, pl.x + 3, pl.y + 1, pl.w - 6, 6, 3); ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,0.16)'; ctx.fillRect(pl.x + 8, pl.y + 2, pl.w - 16, 2);
    ctx.fillStyle = T.platEdge;
    for (let i = 10; i < pl.w - 8; i += 44) ctx.fillRect(pl.x + i, pl.y + pl.h, 3, 5 + Math.floor(hash(pl.x + i) * 5));
    for (let i = 26; i < pl.w - 20; i += 58) { ctx.fillStyle = 'rgba(0,0,0,0.16)'; ctx.fillRect(pl.x + i, pl.y + 8, 16, 2); }
  }
}

// ---------- in-world decor ----------
function drawDecorItem(theme, d) {
  const x = d.x, y = GROUND_Y + 3, s = d.s, v = d.v;
  const dim = d.layer === 0 ? 0.82 : 1;
  ctx.save(); ctx.globalAlpha = dim;
  if (theme === 'plains') {
    if (d.kind === 'tree') { drawShadow(ctx, x, y, 30 * s, 0.16); bgTree(x, y, s * 1.25, '#4a9a60', '#63b574', '#7a5638'); }
    else if (d.kind === 'bush') { drawShadow(ctx, x, y, 22 * s, 0.14); ctx.fillStyle = '#4fa163'; ctx.beginPath(); ctx.arc(x - 14 * s, y - 8 * s, 13 * s, 0, TAU); ctx.arc(x, y - 13 * s, 16 * s, 0, TAU); ctx.arc(x + 15 * s, y - 8 * s, 13 * s, 0, TAU); ctx.fill(); ctx.fillStyle = '#6fbf7a'; ctx.beginPath(); ctx.arc(x - 4 * s, y - 17 * s, 7 * s, 0, TAU); ctx.fill(); }
    else if (d.kind === 'rock') { drawShadow(ctx, x, y, 16 * s, 0.18); ctx.fillStyle = '#9aa3ad'; ctx.beginPath(); ctx.moveTo(x - 16 * s, y); ctx.lineTo(x - 10 * s, y - 16 * s); ctx.lineTo(x + 4 * s, y - 22 * s); ctx.lineTo(x + 16 * s, y - 8 * s); ctx.lineTo(x + 18 * s, y); ctx.closePath(); ctx.fill(); ctx.fillStyle = '#bcc6cf'; ctx.beginPath(); ctx.moveTo(x - 10 * s, y - 16 * s); ctx.lineTo(x + 4 * s, y - 22 * s); ctx.lineTo(x + 4 * s, y - 12 * s); ctx.lineTo(x - 6 * s, y - 8 * s); ctx.closePath(); ctx.fill(); }
    else { // flowers
      const cols = ['#ff8fa3', '#ffe066', '#ffffff', '#c4a1ff'];
      for (let i = 0; i < 3; i++) { const fx = x + (i - 1) * 11 * s, fy = y - (8 + hash(v * 9 + i) * 8) * s; ctx.strokeStyle = '#3f8f52'; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(fx, y); ctx.lineTo(fx, fy); ctx.stroke(); ctx.fillStyle = cols[(i + Math.floor(v * 4)) % 4]; ctx.beginPath(); ctx.arc(fx, fy, 4.2 * s, 0, TAU); ctx.fill(); ctx.fillStyle = '#ffe066'; ctx.beginPath(); ctx.arc(fx, fy, 1.8 * s, 0, TAU); ctx.fill(); }
    }
  } else if (theme === 'forest') {
    if (d.kind === 'tree') { drawShadow(ctx, x, y, 30 * s, 0.22); bgTree(x, y, s * 1.35, '#1f5545', '#2f7358', '#3d2c20'); }
    else if (d.kind === 'bush') { ctx.fillStyle = '#1c4a3d'; ctx.beginPath(); ctx.arc(x - 14 * s, y - 8 * s, 13 * s, 0, TAU); ctx.arc(x, y - 13 * s, 16 * s, 0, TAU); ctx.arc(x + 15 * s, y - 8 * s, 13 * s, 0, TAU); ctx.fill(); ctx.fillStyle = '#2c6551'; ctx.beginPath(); ctx.arc(x - 4 * s, y - 17 * s, 7 * s, 0, TAU); ctx.fill(); }
    else if (d.kind === 'rock') { ctx.fillStyle = '#3b4a4a'; ctx.beginPath(); ctx.moveTo(x - 15 * s, y); ctx.lineTo(x - 8 * s, y - 15 * s); ctx.lineTo(x + 6 * s, y - 19 * s); ctx.lineTo(x + 17 * s, y - 6 * s); ctx.lineTo(x + 16 * s, y); ctx.closePath(); ctx.fill(); }
    else { // glowing mushrooms
      ctx.save(); ctx.globalCompositeOperation = 'lighter'; ctx.fillStyle = 'rgba(80,220,200,0.10)'; ctx.beginPath(); ctx.arc(x, y - 12 * s, 30 * s, 0, TAU); ctx.fill(); ctx.restore();
      for (let i = 0; i < 2; i++) { const mx = x + (i ? 12 : -8) * s, mh = (i ? 13 : 19) * s; ctx.fillStyle = '#cfe3da'; ctx.fillRect(mx - 3, y - mh, 6, mh); ctx.fillStyle = i ? '#59d8c8' : '#7ff0ff'; ctx.beginPath(); ctx.ellipse(mx, y - mh, 12 * s, 7.5 * s, 0, Math.PI, 0); ctx.closePath(); ctx.fill(); ctx.fillStyle = 'rgba(255,255,255,0.7)'; ctx.beginPath(); ctx.arc(mx - 4, y - mh - 3, 1.8, 0, TAU); ctx.fill(); }
    }
  } else if (theme === 'mine') {
    if (d.kind === 'crystal') {
      ctx.save(); ctx.globalCompositeOperation = 'lighter'; ctx.fillStyle = 'rgba(70,210,255,0.10)'; ctx.beginPath(); ctx.ellipse(x, y - 20 * s, 34 * s, 40 * s, 0, 0, TAU); ctx.fill(); ctx.restore();
      const col = v > 0.5 ? '#48d8ff' : '#b07cff';
      ctx.fillStyle = '#272d44'; ctx.beginPath(); ctx.ellipse(x, y, 26 * s, 7 * s, 0, 0, TAU); ctx.fill();
      ctx.fillStyle = col;
      ctx.beginPath(); ctx.moveTo(x - 4 * s, y); ctx.lineTo(x - 14 * s, y - 22 * s); ctx.lineTo(x - 8 * s, y - 48 * s); ctx.lineTo(x + 4 * s, y - 26 * s); ctx.lineTo(x + 12 * s, y); ctx.closePath(); ctx.fill();
      ctx.beginPath(); ctx.moveTo(x + 4 * s, y); ctx.lineTo(x + 18 * s, y - 18 * s); ctx.lineTo(x + 22 * s, y - 34 * s); ctx.lineTo(x + 10 * s, y - 16 * s); ctx.lineTo(x + 14 * s, y); ctx.closePath(); ctx.fill();
      ctx.fillStyle = 'rgba(255,255,255,0.55)'; ctx.beginPath(); ctx.moveTo(x - 8 * s, y - 48 * s); ctx.lineTo(x - 12 * s, y - 26 * s); ctx.lineTo(x - 8 * s, y - 8 * s); ctx.lineTo(x - 5 * s, y - 26 * s); ctx.closePath(); ctx.fill();
    } else if (d.kind === 'rock') { ctx.fillStyle = '#2a2f42'; ctx.beginPath(); ctx.moveTo(x - 18 * s, y); ctx.lineTo(x - 10 * s, y - 16 * s); ctx.lineTo(x + 6 * s, y - 22 * s); ctx.lineTo(x + 19 * s, y - 6 * s); ctx.lineTo(x + 17 * s, y); ctx.closePath(); ctx.fill(); ctx.fillStyle = '#3c4258'; ctx.beginPath(); ctx.moveTo(x - 10 * s, y - 16 * s); ctx.lineTo(x + 6 * s, y - 22 * s); ctx.lineTo(x + 4 * s, y - 11 * s); ctx.closePath(); ctx.fill(); }
    else if (d.kind === 'lantern') {
      ctx.fillStyle = '#4a3423'; ctx.fillRect(x - 3, y - 62 * s, 6, 62 * s); ctx.fillRect(x - 3, y - 62 * s, 22, 5);
      ctx.strokeStyle = '#2e2014'; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(x + 17, y - 57 * s); ctx.lineTo(x + 17, y - 46 * s); ctx.stroke();
      ctx.save(); ctx.globalCompositeOperation = 'lighter';
      const pu = 0.75 + 0.25 * Math.sin(gt * 5 + v * 9);
      const lg = ctx.createRadialGradient(x + 17, y - 40 * s, 2, x + 17, y - 40 * s, 60 * s);
      lg.addColorStop(0, 'rgba(255,190,90,' + (0.5 * pu).toFixed(3) + ')'); lg.addColorStop(1, 'rgba(255,190,90,0)');
      ctx.fillStyle = lg; ctx.fillRect(x - 50 * s, y - 105 * s, 140 * s, 140 * s);
      ctx.restore();
      ctx.fillStyle = '#ffcf7a'; rr(ctx, x + 9, y - 46 * s, 16, 20, 4); ctx.fill();
      ctx.fillStyle = '#3a2818'; ctx.fillRect(x + 7, y - 49 * s, 20, 4); ctx.fillRect(x + 7, y - 27 * s, 20, 4);
    }
  } else if (theme === 'castle') {
    if (d.kind === 'pillar') {
      ctx.fillStyle = '#2a1626'; ctx.fillRect(x - 15, y - 12, 30, 12); ctx.fillRect(x - 12, y - 118 * s, 24, 108 * s);
      ctx.fillStyle = '#3c2036'; ctx.fillRect(x - 12, y - 118 * s, 9, 108 * s);
      ctx.fillStyle = '#2a1626'; ctx.fillRect(x - 18, y - 128 * s, 36, 12);
      ctx.fillStyle = 'rgba(255,170,80,0.25)'; ctx.fillRect(x + 4, y - 104 * s, 3, 70 * s);
    } else if (d.kind === 'torch') {
      ctx.fillStyle = '#3a2418'; ctx.fillRect(x - 3, y - 70 * s, 6, 70 * s); ctx.fillStyle = '#5a3a22'; ctx.fillRect(x - 8, y - 76 * s, 16, 10);
      ctx.save(); ctx.globalCompositeOperation = 'lighter';
      const fl = 0.8 + 0.2 * Math.sin(gt * 9 + v * 7), fs = s * (0.9 + 0.12 * Math.sin(gt * 13 + v * 3));
      const tg = ctx.createRadialGradient(x, y - 84 * s, 3, x, y - 84 * s, 78 * fs);
      tg.addColorStop(0, 'rgba(255,160,60,' + (0.45 * fl).toFixed(3) + ')'); tg.addColorStop(1, 'rgba(255,120,40,0)');
      ctx.fillStyle = tg; ctx.fillRect(x - 90 * fs, y - 84 * s - 90 * fs, 180 * fs, 180 * fs);
      ctx.fillStyle = 'rgba(255,140,50,0.95)'; ctx.beginPath(); ctx.ellipse(x, y - 82 * s, 7 * fs, 12 * fs, 0, 0, TAU); ctx.fill();
      ctx.fillStyle = 'rgba(255,225,130,0.95)'; ctx.beginPath(); ctx.ellipse(x, y - 80 * s, 3.4 * fs, 7 * fs, 0, 0, TAU); ctx.fill();
      ctx.restore();
    } else if (d.kind === 'banner') {
      ctx.fillStyle = '#2a1626'; ctx.fillRect(x - 3, y - 110 * s, 6, 110 * s); ctx.fillRect(x - 3, y - 110 * s, 40, 5);
      ctx.fillStyle = v > 0.5 ? '#7a1f3a' : '#3a2a6e'; ctx.beginPath(); ctx.moveTo(x + 4, y - 104 * s); ctx.lineTo(x + 36, y - 104 * s); ctx.lineTo(x + 36, y - 54 * s); ctx.lineTo(x + 20, y - 66 * s); ctx.lineTo(x + 4, y - 54 * s); ctx.closePath(); ctx.fill();
      ctx.fillStyle = 'rgba(255,209,102,0.85)'; ctx.beginPath(); ctx.arc(x + 20, y - 82 * s, 6 * s, 0, TAU); ctx.fill();
    } else {
      ctx.fillStyle = '#241320'; ctx.beginPath(); ctx.moveTo(x - 18 * s, y); ctx.lineTo(x - 9 * s, y - 16 * s); ctx.lineTo(x + 7 * s, y - 22 * s); ctx.lineTo(x + 19 * s, y - 7 * s); ctx.lineTo(x + 17 * s, y); ctx.closePath(); ctx.fill();
    }
  } else if (theme === 'lava') {
    if (d.kind === 'magmaRock') {
      drawShadow(ctx, x, y, 26 * s, 0.3);
      ctx.fillStyle = '#241417'; ctx.beginPath(); ctx.moveTo(x - 24 * s, y); ctx.lineTo(x - 14 * s, y - 22 * s); ctx.lineTo(x + 2 * s, y - 30 * s); ctx.lineTo(x + 18 * s, y - 16 * s); ctx.lineTo(x + 24 * s, y); ctx.closePath(); ctx.fill();
      ctx.fillStyle = '#3a2226'; ctx.beginPath(); ctx.moveTo(x - 14 * s, y - 22 * s); ctx.lineTo(x + 2 * s, y - 30 * s); ctx.lineTo(x + 2 * s, y - 14 * s); ctx.closePath(); ctx.fill();
      ctx.save(); ctx.globalCompositeOperation = 'lighter';
      const cg = 0.5 + 0.5 * Math.sin(gt * 2.6 + v * 9);
      ctx.strokeStyle = 'rgba(255,130,50,' + (0.45 + 0.4 * cg).toFixed(3) + ')'; ctx.lineWidth = 2.5;
      ctx.beginPath(); ctx.moveTo(x - 10 * s, y - 4); ctx.lineTo(x - 2 * s, y - 16 * s); ctx.lineTo(x + 8 * s, y - 8 * s); ctx.lineTo(x + 14 * s, y - 18 * s); ctx.stroke();
      ctx.restore();
    } else if (d.kind === 'lavaVent') {
      drawShadow(ctx, x, y, 30 * s, 0.25);
      ctx.fillStyle = '#1c0e10'; ctx.beginPath(); ctx.ellipse(x, y - 2, 30 * s, 8 * s, 0, 0, TAU); ctx.fill();
      ctx.save(); ctx.globalCompositeOperation = 'lighter';
      const pu = 0.55 + 0.45 * Math.sin(gt * 3.2 + v * 7);
      const vg = ctx.createRadialGradient(x, y - 6, 2, x, y - 6, 58 * s);
      vg.addColorStop(0, 'rgba(255,220,120,' + (0.75 * pu).toFixed(3) + ')'); vg.addColorStop(0.4, 'rgba(255,120,40,' + (0.4 * pu).toFixed(3) + ')'); vg.addColorStop(1, 'rgba(255,80,20,0)');
      ctx.fillStyle = vg; ctx.beginPath(); ctx.ellipse(x, y - 6, 58 * s, 26 * s, 0, 0, TAU); ctx.fill();
      ctx.fillStyle = 'rgba(255,225,140,' + (0.8 * pu).toFixed(3) + ')'; ctx.beginPath(); ctx.ellipse(x, y - 4, 20 * s, 5 * s, 0, 0, TAU); ctx.fill();
      for (let i = 0; i < 4; i++) { const sp = wrap(gt * (0.7 + i * 0.13) + v + i * 0.27, 1); const px = x + Math.sin(sp * 9 + i + v * 5) * 12 * s, py = y - 10 - sp * 70 * s; ctx.fillStyle = 'rgba(255,170,80,' + (0.9 * (1 - sp)).toFixed(3) + ')'; ctx.beginPath(); ctx.arc(px, py, 2.6 * (1 - sp * 0.5), 0, TAU); ctx.fill(); }
      ctx.restore();
    } else if (d.kind === 'obsidian') {
      drawShadow(ctx, x, y, 22 * s, 0.28);
      ctx.fillStyle = '#14161f';
      ctx.beginPath(); ctx.moveTo(x - 18 * s, y); ctx.lineTo(x - 10 * s, y - 34 * s); ctx.lineTo(x - 2 * s, y - 58 * s); ctx.lineTo(x + 5 * s, y - 30 * s); ctx.lineTo(x + 16 * s, y); ctx.closePath(); ctx.fill();
      ctx.beginPath(); ctx.moveTo(x + 6 * s, y); ctx.lineTo(x + 16 * s, y - 22 * s); ctx.lineTo(x + 24 * s, y - 36 * s); ctx.lineTo(x + 26 * s, y); ctx.closePath(); ctx.fill();
      ctx.fillStyle = 'rgba(120,140,190,0.55)'; ctx.beginPath(); ctx.moveTo(x - 2 * s, y - 58 * s); ctx.lineTo(x - 10 * s, y - 34 * s); ctx.lineTo(x - 4 * s, y - 10 * s); ctx.lineTo(x + 1 * s, y - 32 * s); ctx.closePath(); ctx.fill();
      ctx.save(); ctx.globalCompositeOperation = 'lighter';
      ctx.strokeStyle = 'rgba(255,130,60,' + (0.3 + 0.25 * Math.sin(gt * 2 + v * 8)).toFixed(3) + ')'; ctx.lineWidth = 2;
      ctx.beginPath(); ctx.moveTo(x + 6 * s, y - 2); ctx.lineTo(x + 16 * s, y - 22 * s); ctx.lineTo(x + 24 * s, y - 36 * s); ctx.stroke();
      ctx.restore();
    } else { // torch
      ctx.fillStyle = '#2c1814'; ctx.fillRect(x - 3, y - 70 * s, 6, 70 * s); ctx.fillStyle = '#492a1c'; ctx.fillRect(x - 8, y - 76 * s, 16, 10);
      ctx.save(); ctx.globalCompositeOperation = 'lighter';
      const fl = 0.8 + 0.2 * Math.sin(gt * 9 + v * 7), fs = s * (0.9 + 0.12 * Math.sin(gt * 13 + v * 3));
      const tg = ctx.createRadialGradient(x, y - 84 * s, 3, x, y - 84 * s, 78 * fs);
      tg.addColorStop(0, 'rgba(255,140,50,' + (0.5 * fl).toFixed(3) + ')'); tg.addColorStop(1, 'rgba(255,90,30,0)');
      ctx.fillStyle = tg; ctx.fillRect(x - 90 * fs, y - 84 * s - 90 * fs, 180 * fs, 180 * fs);
      ctx.fillStyle = 'rgba(255,120,40,0.95)'; ctx.beginPath(); ctx.ellipse(x, y - 82 * s, 7 * fs, 12 * fs, 0, 0, TAU); ctx.fill();
      ctx.fillStyle = 'rgba(255,220,120,0.95)'; ctx.beginPath(); ctx.ellipse(x, y - 80 * s, 3.4 * fs, 7 * fs, 0, 0, TAU); ctx.fill();
      ctx.restore();
    }
  } else if (theme === 'ice') {
    if (d.kind === 'snowTree') {
      drawShadow(ctx, x, y, 26 * s, 0.2);
      bgPine(x, y - 2, 1.08 * s, '#24506b', '#233c52');
      ctx.fillStyle = 'rgba(240,250,255,0.92)';
      for (let i = 0; i < 3; i++) {
        const yy = y - 28 * s - i * 26 * s + 1, ww = (26 - i * 6) * s;
        ctx.beginPath(); ctx.moveTo(x - ww, yy + 2); ctx.lineTo(x, yy - 24 * s); ctx.lineTo(x + ww, yy + 2); ctx.lineTo(x + ww * 0.5, yy - 2); ctx.lineTo(x, yy + 4); ctx.lineTo(x - ww * 0.55, yy - 1); ctx.closePath(); ctx.fill();
      }
    } else if (d.kind === 'iceRock') {
      drawShadow(ctx, x, y, 22 * s, 0.2);
      ctx.fillStyle = '#8fb4d4'; ctx.beginPath(); ctx.moveTo(x - 20 * s, y); ctx.lineTo(x - 11 * s, y - 20 * s); ctx.lineTo(x + 4 * s, y - 26 * s); ctx.lineTo(x + 19 * s, y - 9 * s); ctx.lineTo(x + 21 * s, y); ctx.closePath(); ctx.fill();
      ctx.fillStyle = '#d9edfb'; ctx.beginPath(); ctx.moveTo(x - 11 * s, y - 20 * s); ctx.lineTo(x + 4 * s, y - 26 * s); ctx.lineTo(x + 5 * s, y - 14 * s); ctx.lineTo(x - 7 * s, y - 9 * s); ctx.closePath(); ctx.fill();
    } else { // ice crystal spike
      ctx.save(); ctx.globalCompositeOperation = 'lighter';
      ctx.fillStyle = 'rgba(140,210,255,0.12)'; ctx.beginPath(); ctx.ellipse(x, y - 24 * s, 30 * s, 38 * s, 0, 0, TAU); ctx.fill();
      ctx.restore();
      ctx.fillStyle = 'rgba(170,220,250,0.9)';
      ctx.beginPath(); ctx.moveTo(x - 11 * s, y); ctx.lineTo(x - 8 * s, y - 30 * s); ctx.lineTo(x, y - 58 * s); ctx.lineTo(x + 8 * s, y - 32 * s); ctx.lineTo(x + 11 * s, y); ctx.closePath(); ctx.fill();
      ctx.beginPath(); ctx.moveTo(x + 8 * s, y); ctx.lineTo(x + 15 * s, y - 20 * s); ctx.lineTo(x + 20 * s, y - 34 * s); ctx.lineTo(x + 22 * s, y); ctx.closePath(); ctx.fill();
      ctx.fillStyle = 'rgba(255,255,255,0.8)'; ctx.beginPath(); ctx.moveTo(x, y - 58 * s); ctx.lineTo(x - 8 * s, y - 30 * s); ctx.lineTo(x - 3 * s, y - 10 * s); ctx.lineTo(x - 1 * s, y - 34 * s); ctx.closePath(); ctx.fill();
    }
  } else { // toxic
    if (d.kind === 'mushroomGiant') {
      ctx.save(); ctx.globalCompositeOperation = 'lighter';
      ctx.fillStyle = 'rgba(150,240,90,0.08)'; ctx.beginPath(); ctx.arc(x, y - 34 * s, 48 * s, 0, TAU); ctx.fill();
      ctx.restore();
      ctx.fillStyle = '#c9d6b0'; ctx.fillRect(x - 6 * s, y - 34 * s, 12 * s, 34 * s);
      ctx.fillStyle = '#7cc23f'; ctx.beginPath(); ctx.ellipse(x, y - 34 * s, 28 * s, 15 * s, 0, Math.PI, 0); ctx.closePath(); ctx.fill();
      ctx.fillStyle = '#a6e85a'; ctx.beginPath(); ctx.ellipse(x - 7 * s, y - 40 * s, 10 * s, 5 * s, -0.4, Math.PI, 0); ctx.closePath(); ctx.fill();
      ctx.fillStyle = 'rgba(230,255,180,0.85)';
      for (let i = 0; i < 4; i++) { ctx.beginPath(); ctx.arc(x + (i - 1.5) * 11 * s, y - 38 * s - ((i % 2) ? 5 : 0) * s, 2.4 * s, 0, TAU); ctx.fill(); }
      ctx.fillStyle = '#1a2412'; ctx.beginPath(); ctx.arc(x - 3 * s, y - 16 * s, 2 * s, 0, TAU); ctx.arc(x + 4 * s, y - 16 * s, 2 * s, 0, TAU); ctx.fill();
      ctx.fillStyle = '#3a2c2c'; ctx.beginPath(); ctx.ellipse(x, y - 26 * s, 22 * s, 5 * s, 0, 0, TAU); ctx.fill();
    } else if (d.kind === 'deadTree') {
      drawShadow(ctx, x, y, 22 * s, 0.22);
      ctx.strokeStyle = '#2b3324'; ctx.lineCap = 'round';
      ctx.lineWidth = 9 * s; ctx.beginPath(); ctx.moveTo(x, y); ctx.quadraticCurveTo(x + 5 * s, y - 36 * s, x - 4 * s, y - 72 * s); ctx.stroke();
      ctx.lineWidth = 5 * s;
      ctx.beginPath(); ctx.moveTo(x + 1 * s, y - 40 * s); ctx.lineTo(x - 22 * s, y - 58 * s); ctx.lineTo(x - 30 * s, y - 76 * s); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(x - 1 * s, y - 54 * s); ctx.lineTo(x + 20 * s, y - 70 * s); ctx.lineTo(x + 28 * s, y - 88 * s); ctx.stroke();
      ctx.lineWidth = 2.5 * s; ctx.beginPath(); ctx.moveTo(x - 22 * s, y - 58 * s); ctx.lineTo(x - 32 * s, y - 56 * s); ctx.moveTo(x + 20 * s, y - 70 * s); ctx.lineTo(x + 30 * s, y - 66 * s); ctx.stroke();
      ctx.fillStyle = 'rgba(150,220,90,0.65)'; ctx.beginPath(); ctx.arc(x - 30 * s, y - 76 * s, 3 * s, 0, TAU); ctx.arc(x + 28 * s, y - 88 * s, 3 * s, 0, TAU); ctx.fill();
    } else if (d.kind === 'toxicPool') {
      ctx.fillStyle = '#1c2a16'; ctx.beginPath(); ctx.ellipse(x, y, 42 * s, 9 * s, 0, 0, TAU); ctx.fill();
      ctx.save(); ctx.globalCompositeOperation = 'lighter';
      const pp = 0.55 + 0.35 * Math.sin(gt * 2.4 + v * 8);
      ctx.fillStyle = 'rgba(140,230,70,' + (0.5 * pp).toFixed(3) + ')'; ctx.beginPath(); ctx.ellipse(x, y - 2, 34 * s, 6 * s, 0, 0, TAU); ctx.fill();
      ctx.fillStyle = 'rgba(220,255,150,' + (0.5 * pp).toFixed(3) + ')'; ctx.beginPath(); ctx.ellipse(x - 8 * s, y - 3, 14 * s, 2.4 * s, 0, 0, TAU); ctx.fill();
      for (let i = 0; i < 3; i++) { const bp = wrap(gt * 0.45 + v + i * 0.33, 1); ctx.strokeStyle = 'rgba(190,255,110,' + (0.7 * (1 - bp)).toFixed(3) + ')'; ctx.lineWidth = 1.5; ctx.beginPath(); ctx.arc(x + (i - 1) * 16 * s, y - 4 - bp * 30 * s, 3 + bp * 3, 0, TAU); ctx.stroke(); }
      ctx.restore();
    } else { // reeds
      ctx.strokeStyle = '#3d5a2a'; ctx.lineWidth = 3 * s; ctx.lineCap = 'round';
      for (let i = 0; i < 4; i++) {
        const rx = x + (i - 1.5) * 8 * s, hh = (34 + (i % 2) * 16) * s, bend = Math.sin(gt * 1.6 + i + v * 5) * 4 * s;
        ctx.beginPath(); ctx.moveTo(rx, y); ctx.quadraticCurveTo(rx + bend * 0.4, y - hh * 0.6, rx + bend, y - hh); ctx.stroke();
        ctx.fillStyle = '#6a8f3a'; ctx.beginPath(); ctx.ellipse(rx + bend, y - hh - 4 * s, 3.4 * s, 8 * s, 0, 0, TAU); ctx.fill();
      }
    }
  }
  ctx.restore();
}
function drawPortal() {
  const x = world.portalX, open = world.portalOpen;
  drawShadow(ctx, x, GROUND_Y + 2, 46, 0.3);
  // altar base
  ctx.fillStyle = '#3b3550'; ctx.beginPath(); ctx.ellipse(x, GROUND_Y + 1, 46, 13, 0, 0, TAU); ctx.fill();
  ctx.fillStyle = '#514a6e'; ctx.beginPath(); ctx.ellipse(x, GROUND_Y - 2, 42, 11, 0, 0, TAU); ctx.fill();
  ctx.save(); ctx.globalCompositeOperation = 'lighter';
  if (open) {
    for (let i = 0; i < 3; i++) {
      const a = gt * (1.2 + i * 0.4) + i * 2.1, rr2 = 30 + i * 5;
      ctx.strokeStyle = 'rgba(' + (i === 1 ? '140,230,255' : '190,140,255') + ',0.85)';
      ctx.lineWidth = 3 - i * 0.5;
      ctx.beginPath(); ctx.ellipse(x, GROUND_Y - 46, rr2, 48, 0, a, a + 4.2); ctx.stroke();
    }
    const pg = ctx.createRadialGradient(x, GROUND_Y - 46, 4, x, GROUND_Y - 46, 56);
    pg.addColorStop(0, 'rgba(230,250,255,0.75)'); pg.addColorStop(0.35, 'rgba(130,200,255,0.38)'); pg.addColorStop(1, 'rgba(120,90,255,0)');
    ctx.fillStyle = pg; ctx.beginPath(); ctx.ellipse(x, GROUND_Y - 46, 52, 58, 0, 0, TAU); ctx.fill();
    for (let i = 0; i < 5; i++) { const a = gt * 2 + i * 1.26, rr2 = 26 + 8 * Math.sin(gt * 3 + i); ctx.fillStyle = 'rgba(220,245,255,0.9)'; ctx.beginPath(); ctx.arc(x + Math.cos(a) * rr2, GROUND_Y - 46 + Math.sin(a * 1.3) * 30, 2.2, 0, TAU); ctx.fill(); }
  } else {
    const pg = ctx.createRadialGradient(x, GROUND_Y - 40, 4, x, GROUND_Y - 40, 48);
    pg.addColorStop(0, 'rgba(120,130,160,0.35)'); pg.addColorStop(1, 'rgba(80,90,120,0)');
    ctx.fillStyle = pg; ctx.beginPath(); ctx.ellipse(x, GROUND_Y - 40, 40, 46, 0, 0, TAU); ctx.fill();
  }
  ctx.restore();
  // label
  ctx.save();
  ctx.font = 'bold 13px "Microsoft YaHei", sans-serif'; ctx.textAlign = 'center';
  ctx.fillStyle = open ? '#d9f2ff' : 'rgba(200,205,225,0.65)';
  ctx.strokeStyle = 'rgba(0,0,0,0.7)'; ctx.lineWidth = 3;
  const label = open ? '✦ 传送阵 · 已开启 ✦' : '传送阵 · 封印中（击败首领）';
  ctx.strokeText(label, x, GROUND_Y - 118); ctx.fillText(label, x, GROUND_Y - 118);
  ctx.restore();
}
function drawBgDecor() { /* placeholder for potential foreground layer */ }

// ---------- entity rendering ----------
function drawPickups() {
  // golden beacons over uncollected platform treasures (drawn behind pickups)
  for (const r of world.platRewards) {
    if (r.taken) continue;
    const by = r.pl.y, bx = r.x;
    const pulse = 0.55 + 0.25 * Math.sin(gt * 3 + r.x * 0.03);
    ctx.save(); ctx.globalCompositeOperation = 'lighter';
    const bg = ctx.createLinearGradient(0, by - 70, 0, by);
    bg.addColorStop(0, 'rgba(255,214,110,0)');
    bg.addColorStop(1, 'rgba(255,214,110,' + (0.30 * pulse).toFixed(3) + ')');
    ctx.fillStyle = bg;
    ctx.beginPath(); ctx.moveTo(bx - 5, by - 70); ctx.lineTo(bx + 5, by - 70); ctx.lineTo(bx + 15, by); ctx.lineTo(bx - 15, by); ctx.closePath(); ctx.fill();
    for (let k = 0; k < 3; k++) {
      const ph = frac(gt * 0.55 + k / 3 + r.x * 0.01);
      const sy = by - ph * 64, sa = Math.sin(ph * Math.PI) * 0.9;
      ctx.fillStyle = 'rgba(255,235,160,' + sa.toFixed(3) + ')';
      ctx.beginPath(); ctx.arc(bx + Math.sin(gt * 2 + k * 2.1) * 9, sy, 2.1, 0, TAU); ctx.fill();
    }
    ctx.restore();
  }
  for (const pk of world.pickups) {
    const fade = pk.life < 3 ? clamp(pk.life / 3, 0, 1) * (0.5 + 0.5 * Math.abs(Math.sin(gt * 8))) : 1;
    ctx.save(); ctx.globalAlpha = fade;
    const bob = Math.sin(gt * 4 + pk.x * 0.05) * 3;
    const y = pk.y - 10 + bob;
    if (pk.kind === 'exp') {
      ctx.save(); ctx.globalCompositeOperation = 'lighter';
      const g = ctx.createRadialGradient(pk.x, y, 1, pk.x, y, 18);
      g.addColorStop(0, 'rgba(120,210,255,0.65)'); g.addColorStop(1, 'rgba(80,160,255,0)');
      ctx.fillStyle = g; ctx.beginPath(); ctx.arc(pk.x, y, 18, 0, TAU); ctx.fill(); ctx.restore();
      ctx.fillStyle = '#8fdcff'; ctx.beginPath(); ctx.moveTo(pk.x, y - 8); ctx.lineTo(pk.x + 6, y); ctx.lineTo(pk.x, y + 8); ctx.lineTo(pk.x - 6, y); ctx.closePath(); ctx.fill();
      ctx.fillStyle = '#e8f9ff'; ctx.beginPath(); ctx.moveTo(pk.x, y - 8); ctx.lineTo(pk.x + 6, y); ctx.lineTo(pk.x, y); ctx.closePath(); ctx.fill();
    } else if (pk.kind === 'gold') {
      drawShadow(ctx, pk.x, pk.plat ? pk.plat.y : GROUND_Y, 9, 0.2);
      ctx.save(); ctx.globalCompositeOperation = 'lighter';
      const g = ctx.createRadialGradient(pk.x, y, 1, pk.x, y, 16);
      g.addColorStop(0, 'rgba(255,220,110,0.5)'); g.addColorStop(1, 'rgba(255,200,80,0)');
      ctx.fillStyle = g; ctx.beginPath(); ctx.arc(pk.x, y, 16, 0, TAU); ctx.fill(); ctx.restore();
      const sw = Math.abs(Math.cos(gt * 3 + pk.x));
      ctx.fillStyle = '#b8860b'; ctx.beginPath(); ctx.ellipse(pk.x, y, 8 * (0.35 + 0.65 * sw), 8, 0, 0, TAU); ctx.fill();
      ctx.fillStyle = '#ffd84d'; ctx.beginPath(); ctx.ellipse(pk.x, y, 6.4 * (0.35 + 0.65 * sw), 6.4, 0, 0, TAU); ctx.fill();
      ctx.fillStyle = '#fff3b8'; ctx.beginPath(); ctx.ellipse(pk.x - 1.5 * sw, y - 2, 1.8 * sw + 0.6, 2, 0, 0, TAU); ctx.fill();
    } else if (pk.kind === 'heal') {
      ctx.save(); ctx.globalCompositeOperation = 'lighter';
      const g = ctx.createRadialGradient(pk.x, y, 1, pk.x, y, 20);
      g.addColorStop(0, 'rgba(110,240,140,0.55)'); g.addColorStop(1, 'rgba(80,220,120,0)');
      ctx.fillStyle = g; ctx.beginPath(); ctx.arc(pk.x, y, 20, 0, TAU); ctx.fill(); ctx.restore();
      ctx.fillStyle = '#5ee08a'; ctx.beginPath();
      ctx.moveTo(pk.x, y + 8); ctx.bezierCurveTo(pk.x - 13, y - 1, pk.x - 8, y - 10, pk.x, y - 4); ctx.bezierCurveTo(pk.x + 8, y - 10, pk.x + 13, y - 1, pk.x, y + 8); ctx.fill();
      ctx.fillStyle = '#d9ffe3'; ctx.beginPath(); ctx.arc(pk.x - 3, y - 3, 2, 0, TAU); ctx.fill();
    } else if (pk.kind === 'equip') {
      const R = RARITIES[pk.item.rarity];
      drawShadow(ctx, pk.x, pk.plat ? pk.plat.y : GROUND_Y, 12, 0.22);
      // light beam
      ctx.save(); ctx.globalCompositeOperation = 'lighter';
      const bg = ctx.createLinearGradient(0, y - 90, 0, y + 10);
      bg.addColorStop(0, 'rgba(255,255,255,0)'); bg.addColorStop(1, R.color);
      ctx.globalAlpha = 0.28 + 0.12 * Math.sin(gt * 4 + pk.x); ctx.fillStyle = bg; ctx.fillRect(pk.x - 9, y - 90, 18, 100);
      ctx.restore();
      rr(ctx, pk.x - 11, y - 11, 22, 22, 5); ctx.fillStyle = '#2a2238'; ctx.fill();
      ctx.strokeStyle = R.color; ctx.lineWidth = 3; rr(ctx, pk.x - 11, y - 11, 22, 22, 5); ctx.stroke();
      ctx.fillStyle = R.color; ctx.fillRect(pk.x - 11, y - 3, 22, 5);
      ctx.fillStyle = '#fff'; ctx.fillRect(pk.x - 3, y - 8, 6, 6);
    } else if (pk.kind === 'sp') {
      // skill point crystal
      drawShadow(ctx, pk.x, pk.plat ? pk.plat.y : GROUND_Y, 10, 0.22);
      ctx.save(); ctx.globalCompositeOperation = 'lighter';
      const gsp = ctx.createRadialGradient(pk.x, y, 1, pk.x, y, 22);
      gsp.addColorStop(0, 'rgba(190,140,255,0.7)'); gsp.addColorStop(1, 'rgba(140,90,255,0)');
      ctx.fillStyle = gsp; ctx.beginPath(); ctx.arc(pk.x, y, 22, 0, TAU); ctx.fill(); ctx.restore();
      ctx.fillStyle = '#b985ff'; ctx.beginPath(); ctx.moveTo(pk.x, y - 11); ctx.lineTo(pk.x + 7, y - 2); ctx.lineTo(pk.x, y + 11); ctx.lineTo(pk.x - 7, y - 2); ctx.closePath(); ctx.fill();
      ctx.fillStyle = '#ecd9ff'; ctx.beginPath(); ctx.moveTo(pk.x, y - 11); ctx.lineTo(pk.x + 7, y - 2); ctx.lineTo(pk.x, y + 1); ctx.closePath(); ctx.fill();
      ctx.fillStyle = 'rgba(255,255,255,0.85)'; ctx.beginPath(); ctx.arc(pk.x - 2, y - 4, 1.6, 0, TAU); ctx.fill();
    }
    ctx.restore();
  }
}
function mobAnim(m) {
  if (m.state === 'die') return { anim: 'die', ft: m.stateT, alpha: clamp(1.25 - m.stateT * 1.1, 0, 1) };
  if (m.state === 'hurt') return { anim: 'hurt', ft: m.stateT, alpha: 1 };
  if (m.state === 'attack') {
    if (m.kind === 'hop') return { anim: 'attack', ft: m.stateT, alpha: 1 };
    return { anim: 'attack', ft: m.stateT, alpha: 1 };
  }
  if (m.action === 'cast') return { anim: 'attack', ft: m.actionT, alpha: 1 };
  if (m.action === 'charge') return { anim: 'run', ft: m.animT, alpha: 1 };
  if (m.action === 'melee') return { anim: 'attack', ft: Math.min(m.actionT, 0.55), alpha: 1 };
  if (m.state === 'run') return { anim: 'run', ft: m.animT, alpha: 1 };
  return { anim: 'idle', ft: m.animT, alpha: 1 };
}
function drawMob(m) {
  const a = mobAnim(m);
  const sp = m.def.sprite;
  // telegraphs
  if (m.action === 'melee' && !m.actHit) {
    const cx2 = m.x + m.face * m.range * 0.55;
    ctx.save(); ctx.globalAlpha = 0.16 + 0.14 * Math.sin(gt * 22);
    ctx.fillStyle = '#ff4a3d'; ctx.beginPath(); ctx.ellipse(cx2, m.y - 4, m.range * 0.92, 20, 0, 0, TAU); ctx.fill();
    ctx.strokeStyle = 'rgba(255,90,70,0.75)'; ctx.lineWidth = 3; ctx.beginPath(); ctx.ellipse(cx2, m.y - 4, m.range * 0.92, 20, 0, 0, TAU); ctx.stroke();
    ctx.restore();
  }
  if (m.action === 'charge' && m.actionT < m.windup) {
    ctx.save(); ctx.globalAlpha = 0.35 + 0.3 * Math.sin(gt * 24);
    ctx.strokeStyle = '#ff5d4a'; ctx.lineWidth = 5; ctx.setLineDash([14, 10]);
    ctx.beginPath(); ctx.moveTo(m.x + m.face * 40, m.y - 16); ctx.lineTo(m.x + m.face * 320, m.y - 16); ctx.stroke();
    ctx.setLineDash([]);
    ctx.beginPath(); ctx.moveTo(m.x + m.face * 336, m.y - 16); ctx.lineTo(m.x + m.face * 308, m.y - 30); ctx.lineTo(m.x + m.face * 308, m.y - 2); ctx.closePath(); ctx.fillStyle = '#ff5d4a'; ctx.fill();
    ctx.restore();
  }
  // boss aura
  if (m.boss && m.bossActive && !m.dead && m.state !== 'die') {
    ctx.save(); ctx.globalCompositeOperation = 'lighter';
    const col = m.enraged ? '255,80,50' : '255,170,90';
    const ag = ctx.createRadialGradient(m.x, m.y - m.h * 0.5, 10, m.x, m.y - m.h * 0.5, m.h * 0.95);
    ag.addColorStop(0, 'rgba(' + col + ',' + (m.enraged ? 0.3 : 0.18) + ')'); ag.addColorStop(1, 'rgba(' + col + ',0)');
    ctx.fillStyle = ag; ctx.beginPath(); ctx.arc(m.x, m.y - m.h * 0.5, m.h * 0.95, 0, TAU); ctx.fill();
    ctx.restore();
  }
  // shadow
  if (m.kind !== 'hop' || m.y >= m.gy - 2) drawShadow(ctx, m.x, m.y + 2, m.w * 0.52, m.boss ? 0.34 : 0.26);
  const flash = m.hitFlash > 0 ? Math.min(1, m.hitFlash / 0.14) : 0;
  blitSprite(ctx, sp, a.anim, a.ft, m.x, m.y, m.face, m.dispH, { alpha: a.alpha, flash: flash });
  // elite / boss crown marker
  if ((m.boss || m.elite) && m.state !== 'die') {
    const topY = m.y - m.dispH - 14;
    ctx.save();
    ctx.fillStyle = m.boss ? '#ffd166' : '#c9d4ff';
    ctx.font = 'bold ' + (m.boss ? 15 : 12) + 'px "Microsoft YaHei", sans-serif'; ctx.textAlign = 'center';
    ctx.strokeStyle = 'rgba(0,0,0,0.75)'; ctx.lineWidth = 3;
    const nm = (m.boss ? '♛ ' : '✦ ') + m.name + ' Lv.' + m.lvl;
    ctx.strokeText(nm, m.x, topY); ctx.fillText(nm, m.x, topY);
    ctx.restore();
  }
  // "!" alert pop when this mob first notices the player
  if (!m.boss && m.alertT > 0 && m.state !== 'die') {
    const k = 1 - m.alertT / 0.6;
    const ay = m.y - m.dispH - 26 - Math.sin(Math.min(1, k * 3) * Math.PI * 0.5) * 6;
    const sc = 0.85 + 0.35 * Math.sin(Math.min(1, k * 5) * Math.PI);
    ctx.save(); ctx.globalAlpha = m.alertT > 0.12 ? 1 : m.alertT / 0.12;
    ctx.translate(m.x, ay); ctx.scale(sc, sc);
    ctx.font = 'bold 23px "Microsoft YaHei", sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.lineWidth = 4; ctx.strokeStyle = 'rgba(30,8,8,0.85)'; ctx.strokeText('!', 0, 0);
    ctx.fillStyle = '#ffd84a'; ctx.fillText('!', 0, 0);
    ctx.restore();
  }
  // hp bar for non-boss mobs: always visible while aggroed, or when damaged
  if (!m.boss && (m.aggroed || m.hp < m.maxHp) && m.state !== 'die') {
    const bw = Math.max(42, m.w * 0.95), bx = m.x - bw / 2, by = m.y - m.dispH - 10;
    ctx.fillStyle = 'rgba(8,10,18,0.78)'; rr(ctx, bx - 1, by - 1, bw + 2, 7, 3); ctx.fill();
    ctx.fillStyle = m.elite ? '#ffb86c' : '#ff5d6c'; rr(ctx, bx, by, bw * clamp(m.hp / m.maxHp, 0, 1), 5, 2.5); ctx.fill();
  }
}
function playerAnimInfo() {
  const p = player, C = p.C;
  if (p.dead) return { anim: 'die', ft: Math.min(1.2, p.deadT || 0), idx: null };
  if (p.dashT > 0) return { anim: 'run', ft: gt * 2.4, idx: null };
  if (p.state === 'hurt') return { anim: 'hurt', ft: p.stateT, idx: null };
  if (p.state === 'attack') {
    const n = SPR[C.sprite].anims.attack.n;
    return { anim: 'attack', ft: 0, idx: Math.floor(clamp(p.stateT / C.atkAnim, 0, 0.999) * n) };
  }
  if (p.state === 'cast') {
    const n = SPR[C.sprite].anims.attack.n;
    return { anim: 'attack', ft: 0, idx: Math.floor(clamp(p.stateT / p.castDur, 0, 0.999) * n) };
  }
  if (!p.onGround) return { anim: 'jump', ft: 0, idx: 0 };
  const moving = Math.abs(p.vx) > 0.6 || Math.abs(p.vx) > 26 * 0.01 && (keys.KeyA || keys.KeyD || keys.ArrowLeft || keys.ArrowRight);
  if (moving) return { anim: 'run', ft: p.animT * 1.25, idx: null };
  return { anim: 'idle', ft: p.animT, idx: null };
}
function drawSlashArc(x, y, face, radius, prog, color) {
  if (prog < 0 || prog > 1) return;
  ctx.save();
  ctx.translate(x, y); ctx.scale(face, 1);
  const start = -1.15, sweep = 2.25;
  const a0 = start, a1 = start + sweep * Math.min(1, prog * 1.5);
  ctx.globalCompositeOperation = 'lighter';
  const grd = ctx.createRadialGradient(0, 0, radius * 0.35, 0, 0, radius * 1.05);
  grd.addColorStop(0, 'rgba(255,255,255,0)'); grd.addColorStop(0.7, 'rgba(255,246,210,' + (0.55 * (1 - prog * 0.6)).toFixed(3) + ')'); grd.addColorStop(1, 'rgba(255,200,90,0)');
  ctx.fillStyle = grd;
  ctx.beginPath(); ctx.moveTo(0, 0); ctx.arc(0, 0, radius * 1.05, a0, a1); ctx.closePath(); ctx.fill();
  ctx.strokeStyle = color || 'rgba(255,250,225,0.95)'; ctx.lineWidth = 5 * (1 - prog * 0.55); ctx.lineCap = 'round';
  ctx.beginPath(); ctx.arc(0, 0, radius * 0.94, a0 + sweep * 0.35 * Math.min(1, prog * 1.2), a1); ctx.stroke();
  ctx.strokeStyle = 'rgba(255,215,120,0.7)'; ctx.lineWidth = 2;
  ctx.beginPath(); ctx.arc(0, 0, radius * 0.72, a0 + sweep * 0.4, a1); ctx.stroke();
  ctx.restore();
}
function hexA(hex, a) {
  const h = hex.charAt(0) === '#' ? hex.slice(1) : hex;
  const full = h.length === 3 ? h.charAt(0) + h.charAt(0) + h.charAt(1) + h.charAt(1) + h.charAt(2) + h.charAt(2) : h;
  const n = parseInt(full, 16);
  return 'rgba(' + ((n >> 16) & 255) + ',' + ((n >> 8) & 255) + ',' + (n & 255) + ',' + clamp(a, 0, 1).toFixed(3) + ')';
}
function drawZones() {
  for (const z of world.zones) {
    const al = Math.min(clamp(z.t / 0.2, 0, 1), clamp(z.life / z.max, 0, 1) * 1.6);
    const pulse = 0.5 + 0.5 * Math.sin(z.t * 6);
    const gy = z.y + 14;
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    const g = ctx.createRadialGradient(z.x, gy, 4, z.x, gy, z.r);
    g.addColorStop(0, 'rgba(255,255,255,' + (0.20 * al).toFixed(3) + ')');
    g.addColorStop(0.45, hexA(z.color, 0.26 * al));
    g.addColorStop(1, hexA(z.color, 0));
    ctx.fillStyle = g; ctx.beginPath(); ctx.ellipse(z.x, gy, z.r, z.r * 0.34, 0, 0, TAU); ctx.fill();
    ctx.strokeStyle = hexA(z.color, (0.5 + 0.4 * pulse) * al); ctx.lineWidth = 2.5;
    ctx.beginPath(); ctx.ellipse(z.x, gy, z.r * 0.92, z.r * 0.3, 0, 0, TAU); ctx.stroke();
    for (let i = 0; i < 6; i++) {
      const a2 = z.t * 1.8 + i * TAU / 6;
      const px = z.x + Math.cos(a2) * z.r * 0.72, py = gy + Math.sin(a2) * z.r * 0.24;
      ctx.fillStyle = hexA(z.color, 0.8 * al); ctx.beginPath(); ctx.arc(px, py, 6, 0, TAU); ctx.fill();
      ctx.fillStyle = hexA('#ffffff', 0.75 * al); ctx.beginPath(); ctx.arc(px, py, 2.6, 0, TAU); ctx.fill();
    }
    ctx.restore();
  }
}
function drawHazards() {
  if (!world) return;
  // rain telegraphs: colored ground circle with a shrinking ring
  for (const mk of world.marks) {
    if (mk.t < mk.delay) continue;
    const prog = clamp((mk.t - mk.delay) / mk.dur, 0, 1);
    const rr0 = mk.r * (1 - prog * 0.45), y = GROUND_Y - 4;
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    const g = ctx.createRadialGradient(mk.x, y, 4, mk.x, y, mk.r);
    g.addColorStop(0, hexA(mk.color, 0.34 + 0.24 * prog));
    g.addColorStop(0.7, hexA(mk.color, 0.14));
    g.addColorStop(1, hexA(mk.color, 0));
    ctx.fillStyle = g; ctx.beginPath(); ctx.ellipse(mk.x, y, mk.r, mk.r * 0.34, 0, 0, TAU); ctx.fill();
    // shrinking red warning ring (matches the shrinking telegraph)
    ctx.strokeStyle = hexA('#ff5c5c', 0.6 + 0.35 * prog); ctx.lineWidth = 3.5;
    ctx.beginPath(); ctx.ellipse(mk.x, y, rr0, rr0 * 0.34, 0, 0, TAU); ctx.stroke();
    ctx.strokeStyle = hexA('#ffffff', 0.5 + 0.4 * prog); ctx.lineWidth = 2;
    ctx.beginPath(); ctx.ellipse(mk.x, y, rr0 * 0.55, rr0 * 0.2, 0, 0, TAU); ctx.stroke();
    ctx.restore();
  }
  // ground shockwaves: glowing crescents racing along the floor
  for (const wv of world.waves) {
    const x = wv.x, y = GROUND_Y - 6;
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    const g = ctx.createLinearGradient(x - wv.dir * 46, 0, x + wv.dir * 18, 0);
    g.addColorStop(0, hexA(wv.color, 0));
    g.addColorStop(0.7, hexA(wv.color, 0.55));
    g.addColorStop(1, hexA('#ffffff', 0.85));
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.moveTo(x - wv.dir * 46, y + 4);
    ctx.quadraticCurveTo(x - wv.dir * 12, y - 42, x + wv.dir * 16, y + 4);
    ctx.closePath(); ctx.fill();
    ctx.strokeStyle = hexA('#fff1c9', 0.85); ctx.lineWidth = 3;
    ctx.beginPath(); ctx.moveTo(x + wv.dir * 16, y + 4); ctx.quadraticCurveTo(x + wv.dir * 6, y - 30, x - wv.dir * 18, y - 34); ctx.stroke();
    for (let i = 0; i < 3; i++) {
      const sx = x + wv.dir * (i * 12 - 18);
      ctx.fillStyle = hexA(wv.color, 0.5);
      ctx.beginPath(); ctx.moveTo(sx - 6, y + 4); ctx.lineTo(sx, y - 14 - i * 4); ctx.lineTo(sx + 6, y + 4); ctx.closePath(); ctx.fill();
    }
    ctx.restore();
  }
}
function drawPlayer() {
  const p = player, C = p.C;
  if (!p) return;
  // skip transparent frames while invulnerable after a hit
  if (!p.dead && p.dashT <= 0 && p.invuln > 0 && p.invuln < 1.0 && Math.floor(gt * 20) % 2 === 0) return;
  const sk = p.castSk || C.s1;
  const accent = C.accent || '#ffd166';
  const groundK = clamp(1 - (GROUND_Y - p.y) / 420, 0.35, 1);
  drawShadow(ctx, p.x, GROUND_Y + 2, 26 * groundK, 0.3 * groundK);
  // buff aura (berserker warcry etc.)
  if (p.buffT > 0 && !p.dead) {
    const bcol = p.buffColor || '#ff8a5c';
    const k = clamp(p.buffT / 0.6, 0, 1);
    ctx.save(); ctx.globalCompositeOperation = 'lighter';
    const bg = ctx.createRadialGradient(p.x, p.y - 44, 6, p.x, p.y - 44, 76);
    bg.addColorStop(0, hexA(bcol, 0.0)); bg.addColorStop(0.78, hexA(bcol, 0.20 * k)); bg.addColorStop(1, hexA(bcol, 0));
    ctx.fillStyle = bg; ctx.beginPath(); ctx.ellipse(p.x, p.y - 44, 76, 62, 0, 0, TAU); ctx.fill();
    ctx.strokeStyle = hexA(bcol, 0.55 * k); ctx.lineWidth = 3;
    ctx.beginPath(); ctx.ellipse(p.x, p.y - 6, 34 + Math.sin(gt * 9) * 3, 10, 0, 0, TAU); ctx.stroke();
    ctx.restore();
    if (Math.random() < 0.3) world.particles.push({ x: p.x + rand(-22, 22), y: p.y - rand(6, 70), vx: rand(-0.3, 0.3), vy: rand(-2.4, -1.2), g: -0.02, drag: 0.98, life: 0.4, max: 0.4, size: rand(2.5, 4.5), color: bcol, glow: true });
  }
  // heal aura
  if (p.state === 'cast' && p.castKind === 'heal') {
    ctx.save(); ctx.globalCompositeOperation = 'lighter';
    const hcol = sk.color || '#7ee787';
    const hg = ctx.createRadialGradient(p.x, p.y - 44, 4, p.x, p.y - 44, 70);
    hg.addColorStop(0, hexA('#7ee787', 0.32)); hg.addColorStop(1, hexA(hcol, 0));
    ctx.fillStyle = hg; ctx.beginPath(); ctx.arc(p.x, p.y - 44, 70, 0, TAU); ctx.fill(); ctx.restore();
  }
  const info = playerAnimInfo();
  const opts = { idx: info.idx, flash: p.hurtT > 0.12 ? 0.8 : 0 };
  blitSprite(ctx, C.sprite, info.anim, info.ft, p.x, p.y, p.face, C.spriteH, opts);
  // affliction overlays (drawn over the sprite)
  if (!p.dead) {
    if (p.freezeT > 0) {
      ctx.save(); ctx.globalCompositeOperation = 'lighter';
      const fg = ctx.createRadialGradient(p.x, p.y - 44, 4, p.x, p.y - 44, 56);
      fg.addColorStop(0, 'rgba(150,220,255,0.38)'); fg.addColorStop(1, 'rgba(90,170,255,0.04)');
      ctx.fillStyle = fg; ctx.beginPath(); ctx.ellipse(p.x, p.y - 44, 30, 54, 0, 0, TAU); ctx.fill();
      ctx.strokeStyle = 'rgba(205,242,255,0.9)'; ctx.lineWidth = 2.5; ctx.lineJoin = 'round';
      ctx.beginPath();
      for (let i = 0; i < 6; i++) { const a = -Math.PI / 2 + i * Math.PI / 3; const cx = p.x + Math.cos(a) * 36, cy = p.y - 44 + Math.sin(a) * 58; if (i === 0) ctx.moveTo(cx, cy); else ctx.lineTo(cx, cy); }
      ctx.closePath(); ctx.stroke();
      ctx.strokeStyle = 'rgba(160,225,255,0.5)'; ctx.lineWidth = 1.5;
      ctx.beginPath(); ctx.moveTo(p.x - 24, p.y - 78); ctx.lineTo(p.x + 10, p.y - 20); ctx.moveTo(p.x + 26, p.y - 84); ctx.lineTo(p.x - 6, p.y - 16); ctx.stroke();
      ctx.restore();
    } else {
      if (p.slowT > 0) {
        ctx.save(); ctx.globalCompositeOperation = 'lighter';
        ctx.fillStyle = 'rgba(120,200,255,0.16)'; ctx.beginPath(); ctx.ellipse(p.x, p.y - 44, 28, 52, 0, 0, TAU); ctx.fill();
        ctx.restore();
      }
      if (p.burnT > 0) {
        ctx.save(); ctx.globalCompositeOperation = 'lighter';
        const bg2 = ctx.createRadialGradient(p.x, p.y - 44, 4, p.x, p.y - 44, 50);
        bg2.addColorStop(0, 'rgba(255,120,60,0.32)'); bg2.addColorStop(1, 'rgba(255,80,40,0)');
        ctx.fillStyle = bg2; ctx.beginPath(); ctx.arc(p.x, p.y - 44, 50, 0, TAU); ctx.fill(); ctx.restore();
      }
      if (p.poisonStacks > 0 && p.poisonT > 0) {
        ctx.save(); ctx.globalCompositeOperation = 'lighter';
        ctx.fillStyle = 'rgba(140,255,90,0.15)'; ctx.beginPath(); ctx.ellipse(p.x, p.y - 44, 28, 52, 0, 0, TAU); ctx.fill(); ctx.restore();
      }
    }
  }
  // melee basic attack arc
  if (p.state === 'attack' && C.melee && p.stateT >= 0.03 && p.stateT <= 0.3) {
    const prog = (p.stateT - 0.03) / 0.27;
    drawSlashArc(p.x + p.face * 14, p.y - 48, p.face, Math.max(70, C.hitRange * 0.86), prog, C.slashColor || 'rgba(255,250,225,0.95)');
  }
  // whirl / spin skill visual
  if (p.state === 'cast' && p.castKind === 'whirl') {
    const wcol = sk.color || '#ffd166', WR = sk.radius || 124;
    const prog = clamp(p.stateT / 0.42, 0, 1), spin = gt * 26;
    ctx.save(); ctx.translate(p.x, p.y - 44); ctx.globalCompositeOperation = 'lighter';
    for (let i = 0; i < 2; i++) {
      const a0 = spin + i * Math.PI;
      ctx.strokeStyle = hexA(wcol, 0.85 * (1 - Math.abs(prog - 0.5))); ctx.lineWidth = 10 * (1 - prog * 0.4); ctx.lineCap = 'round';
      ctx.beginPath(); ctx.arc(0, 0, WR * (0.55 + 0.4 * prog), a0, a0 + 1.9); ctx.stroke();
      ctx.strokeStyle = 'rgba(255,255,255,0.8)'; ctx.lineWidth = 3;
      ctx.beginPath(); ctx.arc(0, 0, WR * (0.5 + 0.38 * prog), a0 + 0.5, a0 + 1.6); ctx.stroke();
    }
    ctx.restore();
  }
  // nova charge glow
  if (p.state === 'cast' && p.castKind === 'nova' && p.stateT < 0.16) {
    const k = p.stateT / 0.16, ncol = sk.color || '#ffb86c', NR = sk.radius || 154;
    ctx.save(); ctx.globalCompositeOperation = 'lighter';
    const ng = ctx.createRadialGradient(p.x, p.y - 44, 4, p.x, p.y - 44, 60 + k * NR * 0.42);
    ng.addColorStop(0, hexA(ncol, 0.55 * k)); ng.addColorStop(1, hexA(ncol, 0));
    ctx.fillStyle = ng; ctx.beginPath(); ctx.arc(p.x, p.y - 44, 60 + k * NR * 0.42, 0, TAU); ctx.fill(); ctx.restore();
  }
  // drain: converging rings before the burst lands
  if (p.state === 'cast' && p.castKind === 'drain') {
    const k = clamp(p.stateT / (p.castDur || 0.44), 0, 1), dcol = sk.color || '#8dff9e', DR = sk.radius || 156;
    ctx.save(); ctx.translate(p.x, p.y - 44); ctx.globalCompositeOperation = 'lighter';
    for (let i = 0; i < 2; i++) {
      const rr = DR * (1 - 0.72 * k) * (i === 0 ? 1 : 0.7);
      ctx.strokeStyle = hexA(dcol, 0.7 * k); ctx.lineWidth = 5 * (1 - k * 0.5);
      ctx.beginPath(); ctx.arc(0, 0, Math.max(6, rr), 0, TAU); ctx.stroke();
    }
    ctx.restore();
  }
  // fan / field wind-up glow at the front hand
  if (p.state === 'cast' && (p.castKind === 'fan' || p.castKind === 'field') && p.stateT < 0.16) {
    const k = p.stateT / 0.16, fcol = sk.color || accent;
    const fx = p.castKind === 'field' ? p.x + p.face * 70 : p.x + p.face * 28, fy = p.y - 46;
    ctx.save(); ctx.globalCompositeOperation = 'lighter';
    const fg = ctx.createRadialGradient(fx, fy, 2, fx, fy, 36);
    fg.addColorStop(0, hexA(fcol, 0.7 * k)); fg.addColorStop(1, hexA(fcol, 0));
    ctx.fillStyle = fg; ctx.beginPath(); ctx.arc(fx, fy, 36, 0, TAU); ctx.fill(); ctx.restore();
  }
}
function drawGhosts() {
  for (const g of world.ghosts) {
    const a = clamp(g.life / g.max, 0, 1) * 0.45;
    ctx.save(); ctx.globalAlpha = 1;
    blitSprite(ctx, g.sprite, g.anim, 0, g.x, g.y, g.face, g.h, { alpha: a, idx: g.frame });
    ctx.restore();
  }
}
function drawShots() {
  for (const s of world.shots) {
    ctx.save(); ctx.globalCompositeOperation = 'lighter';
    const g = ctx.createRadialGradient(s.x, s.y, 2, s.x, s.y, s.r * 2.6);
    g.addColorStop(0, 'rgba(255,255,255,0.95)'); g.addColorStop(0.35, s.color); g.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = g; ctx.beginPath(); ctx.arc(s.x, s.y, s.r * 2.6, 0, TAU); ctx.fill();
    ctx.restore();
    ctx.fillStyle = 'rgba(255,255,255,0.95)'; ctx.beginPath(); ctx.arc(s.x, s.y, s.r * 0.42, 0, TAU); ctx.fill();
    ctx.strokeStyle = s.color; ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(s.x, s.y, s.r * 0.8, 0, TAU); ctx.stroke();
  }
}
function drawFx() {
  const w = world;
  // rings
  for (const r of w.rings) {
    const a = clamp(r.life / r.max, 0, 1);
    ctx.save(); ctx.globalCompositeOperation = 'lighter'; ctx.globalAlpha = a; ctx.strokeStyle = r.color; ctx.lineWidth = Math.max(1, r.width * a);
    if (r.flat) { ctx.beginPath(); ctx.ellipse(r.x, r.y, r.r, r.r * 0.28, 0, 0, TAU); ctx.stroke(); }
    else { ctx.beginPath(); ctx.arc(r.x, r.y, r.r, 0, TAU); ctx.stroke(); }
    ctx.restore();
  }
  // slashes
  for (const s of w.slashes) {
    const prog = clamp(s.t / s.dur, 0, 1);
    ctx.save(); ctx.globalAlpha = 1 - prog;
    drawSlashArc(s.x, s.y, s.face, s.r, prog, s.color || 'rgba(255,170,140,0.9)');
    ctx.restore();
  }
  // particles (non-glow then glow)
  for (let pass = 0; pass < 2; pass++) {
    ctx.save();
    if (pass === 1) ctx.globalCompositeOperation = 'lighter';
    for (const q of w.particles) {
      if ((q.glow ? 1 : 0) !== pass) continue;
      const a = clamp(q.life / q.max, 0, 1);
      ctx.globalAlpha = a;
      ctx.fillStyle = q.color;
      if (q.plus) { const sz = q.size; ctx.fillRect(q.x - sz, q.y - sz * 0.32, sz * 2, sz * 0.64); ctx.fillRect(q.x - sz * 0.32, q.y - sz, sz * 0.64, sz * 2); }
      else if (pass === 1) { ctx.beginPath(); ctx.arc(q.x, q.y, q.size * (0.5 + a * 0.5), 0, TAU); ctx.fill(); }
      else { ctx.fillRect(q.x - q.size / 2, q.y - q.size / 2, q.size, q.size); }
    }
    ctx.restore();
  }
  // floating combat text
  ctx.save(); ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  for (const t of w.floats) {
    const a = clamp(t.life / 0.35, 0, 1);
    ctx.globalAlpha = a;
    ctx.font = '900 ' + t.size + 'px "Trebuchet MS", "Microsoft YaHei", sans-serif';
    ctx.lineWidth = Math.max(3, t.size * 0.22); ctx.strokeStyle = 'rgba(12,10,20,0.85)'; ctx.lineJoin = 'round';
    ctx.strokeText(t.txt, t.x, t.y); ctx.fillStyle = t.color; ctx.fillText(t.txt, t.x, t.y);
  }
  ctx.restore();
}

// ---------- scene render ----------
function drawVignette(theme) {
  const p = player;
  if (!p) return;
  const px = p.x - camX, py = p.y - 50;
  const R = theme === 'mine' ? 560 : 780;
  const vg = ctx.createRadialGradient(px, py, R * 0.34, px, py, R);
  vg.addColorStop(0, 'rgba(0,0,0,0)'); vg.addColorStop(1, THEME[theme].vignette);
  ctx.fillStyle = vg; ctx.fillRect(0, 0, W, H);
  if (theme === 'mine') {
    ctx.save(); ctx.globalCompositeOperation = 'lighter';
    const lg = ctx.createRadialGradient(px, py, 10, px, py, 230);
    lg.addColorStop(0, 'rgba(255,235,200,0.10)'); lg.addColorStop(1, 'rgba(255,235,200,0)');
    ctx.fillStyle = lg; ctx.beginPath(); ctx.arc(px, py, 230, 0, TAU); ctx.fill(); ctx.restore();
  }
}
function drawScene() {
  const theme = MAPS[curMap].theme;
  ctx.save();
  if (shake > 0.3) ctx.translate(rand(-shake, shake) * 0.8, rand(-shake, shake) * 0.6);
  drawBackground(theme, camX);
  ctx.save();
  ctx.translate(-Math.round(camX), 0);
  const viewL = camX - 20, viewR = camX + W + 20;
  for (const d of world.decor) { if (d.layer === 0 && d.x > viewL - 80 && d.x < viewR + 80) drawDecorItem(theme, d); }
  drawGround(theme, viewL, viewR);
  drawPlatforms(theme, viewL, viewR);
  for (const d of world.decor) { if (d.layer === 1 && d.x > viewL - 80 && d.x < viewR + 80) drawDecorItem(theme, d); }
  if (world.portalX > viewL - 120 && world.portalX < viewR + 120) drawPortal();
  drawPickups();
  drawGhosts();
  drawHazards();
  for (const m of world.mobs) {
    if (m.x < viewL - 160 || m.x > viewR + 160) continue;
    drawMob(m);
  }
  if (player) drawPlayer();
  drawShots();
  drawZones();
  drawFx();
  ctx.restore();
  drawVignette(theme);
  if (hurtFlash > 0) {
    ctx.save(); ctx.globalAlpha = clamp(hurtFlash, 0, 1) * 0.55;
    const rg = ctx.createRadialGradient(W / 2, H / 2, H * 0.25, W / 2, H / 2, H * 0.78);
    rg.addColorStop(0, 'rgba(255,40,40,0)'); rg.addColorStop(1, 'rgba(255,30,30,0.9)');
    ctx.fillStyle = rg; ctx.fillRect(0, 0, W, H); ctx.restore();
  }
  if (whiteFlash > 0) { ctx.fillStyle = 'rgba(255,250,235,' + clamp(whiteFlash, 0, 1).toFixed(3) + ')'; ctx.fillRect(0, 0, W, H); }
  ctx.restore();
}

// ---------- attract scene (title / select backdrop) ----------
const attractPlatforms = [];
const attractDecor = [
  { kind: 'tree', x: 210, s: 1.2, layer: 0, v: 0.2 }, { kind: 'tree', x: 900, s: 1.35, layer: 0, v: 0.6 },
  { kind: 'bush', x: 90, s: 1.1, layer: 1, v: 0.3 }, { kind: 'flower', x: 700, s: 1.2, layer: 1, v: 0.5 },
  { kind: 'flower', x: 850, s: 1.0, layer: 1, v: 0.8 }, { kind: 'rock', x: 1010, s: 1.0, layer: 1, v: 0.4 },
  { kind: 'flower', x: 300, s: 1.1, layer: 1, v: 0.62 }, { kind: 'bush', x: 620, s: 0.9, layer: 0, v: 0.72 },
];
function drawAttract() {
  const theme = 'plains';
  const cx = 80 + Math.sin(gt * 0.07) * 50;
  drawBackground(theme, cx);
  ctx.save();
  ctx.translate(-Math.round(cx), 0);
  for (const d of attractDecor) if (d.layer === 0) drawDecorItem(theme, d);
  drawGround(theme, cx - 20, cx + W + 20);
  for (const d of attractDecor) if (d.layer === 1) drawDecorItem(theme, d);
  // knight running in place
  const kx = 470, cyc = gt % 5.2;
  drawShadow(ctx, kx, GROUND_Y + 2, 28, 0.28);
  if (cyc < 2.6) blitSprite(ctx, 'knight', 'run', gt * 1.2, kx, GROUND_Y, 1, 104);
  else if (cyc < 3.9) blitSprite(ctx, 'knight', 'idle', gt, kx, GROUND_Y, 1, 104);
  else { const n = SPR.knight.anims.attack.n; blitSprite(ctx, 'knight', 'attack', 0, kx, GROUND_Y, 1, 104, { idx: Math.floor((cyc - 3.9) / 1.3 * n) }); }
  // slimes hopping
  for (let i = 0; i < 2; i++) {
    const ph = (gt * 0.7 + i * 0.5) % 1;
    const hop = Math.abs(Math.sin(ph * Math.PI)) * 26;
    const sx = 600 + i * 72 + Math.sin(gt * 0.4 + i * 2) * 14;
    drawShadow(ctx, sx, GROUND_Y + 2, 20 * (1 - hop / 70), 0.24);
    blitSprite(ctx, 'slime', 'jump', 0, sx, GROUND_Y - hop, 1, 50, { idx: 0 });
  }
  ctx.restore();
  // gentle vignette
  const vg = ctx.createLinearGradient(0, 0, 0, H);
  vg.addColorStop(0, 'rgba(8,12,28,0.25)'); vg.addColorStop(0.5, 'rgba(8,12,28,0.05)'); vg.addColorStop(1, 'rgba(8,12,28,0.4)');
  ctx.fillStyle = vg; ctx.fillRect(0, 0, W, H);
}
function render() {
  if (state === 'loading') { ctx.fillStyle = '#0b0e1c'; ctx.fillRect(0, 0, W, H); return; }
  if (state === 'title' || state === 'select') { drawAttract(); return; }
  if (!world || !player) { ctx.fillStyle = '#0b0e1c'; ctx.fillRect(0, 0, W, H); return; }
  drawScene();
}

// ---------- preview canvases ----------
function previewCtx(canvas) { return canvas.getContext('2d'); }
function drawHeroCycle(c, sprite, cx, baseY, h, t, scaleX) {
  c.clearRect(0, 0, c.canvas.width, c.canvas.height);
  c.save();
  if (scaleX) { c.translate(cx, 0); c.scale(scaleX, 1); c.translate(-cx, 0); }
  c.save(); c.globalAlpha = 0.22; c.fillStyle = '#000'; c.beginPath(); c.ellipse(cx, baseY + 2, h * 0.3, h * 0.07, 0, 0, TAU); c.fill(); c.restore();
  const cyc = t % 3.2;
  if (cyc < 1.3) blitSprite(c, sprite, 'idle', t, cx, baseY, 1, h);
  else if (cyc < 2.2) blitSprite(c, sprite, 'run', t * 1.15, cx, baseY, 1, h);
  else {
    const n = SPR[sprite].anims.attack.n;
    const p = (cyc - 2.2) / 1.0;
    blitSprite(c, sprite, 'attack', 0, cx, baseY, 1, h, { idx: Math.floor(clamp(p, 0, 0.999) * n) });
  }
  c.restore();
}
let previewT = 0;
function updatePreviews(dt) {
  previewT += dt;
  if (state === 'title') {
    const a = $('tvA'), b = $('tvB');
    if (a && SPR.knight) drawHeroCycle(a.getContext('2d'), 'knight', 150, 262, 205, previewT, 1);
    if (b && SPR.angel2) drawHeroCycle(b.getContext('2d'), 'angel2', 150, 262, 196, previewT + 1.1, 1);
  } else if (state === 'select') {
    for (const pv of selPreviews) {
      if (pv.canvas && SPR[pv.sprite]) drawHeroCycle(pv.canvas.getContext('2d'), pv.sprite, 60, 106, pv.h, previewT + pv.phase, 1);
    }
    const dv = $('prev_detail');
    if (dv && CLASSES[selCls] && SPR[CLASSES[selCls].sprite]) drawHeroCycle(dv.getContext('2d'), CLASSES[selCls].sprite, 100, 184, 150, previewT, 1);
  }
}

// ---------- HUD sync ----------
function setText(id, v) { if (hudCache[id] !== v) { hudCache[id] = v; const el = $(id); if (el) el.textContent = v; } }
function setWidth(id, pct) { const v = Math.round(clamp(pct, 0, 100) * 10) / 10; if (hudCache[id] !== v) { hudCache[id] = v; const el = $(id); if (el) el.style.width = v + '%'; } }
let cds = null, cdCache = {};
function syncHUD(dt) {
  if (!player || !world) return;
  if (state !== 'play' && state !== 'pause') return;
  const p = player, C = p.C;
  setText('hudLv', String(p.lvl));
  setText('hudHpTxt', Math.ceil(p.hp) + ' / ' + p.maxHp);
  setWidth('hudHpFill', p.maxHp > 0 ? p.hp / p.maxHp * 100 : 0);
  const need = expNeed(p.lvl);
  setText('hudExpTxt', 'EXP ' + p.exp + ' / ' + need);
  setWidth('hudExpFill', need > 0 ? p.exp / need * 100 : 0);
  setText('hudAtk', String(Math.round(p.atk)));
  setText('hudPower', String(p.power));
  setText('hudGold', String(p.gold));
  setText('hudSp', String(p.sp || 0));
  { const Dm = curDiff(); const mapHtml = MAPS[curMap].name + ' · ' + MAPS[curMap].tag + ' <span class="dtag" style="color:' + Dm.color + ';border-color:' + Dm.color + '">' + Dm.name + '</span>';
    if (hudCache._mapHtml !== mapHtml) { hudCache._mapHtml = mapHtml; const me = $('hudMap'); if (me) me.innerHTML = mapHtml; } }
  // affliction chips under the HP/EXP bars
  let stHtml = '';
  if (p.burnT > 0) stHtml += '<span class="st-chip burn">🔥 灼烧 ' + p.burnT.toFixed(1) + 's</span>';
  if (p.slowT > 0) stHtml += '<span class="st-chip slow">❄ 迟缓 ' + p.slowT.toFixed(1) + 's</span>';
  if (p.freezeT > 0) stHtml += '<span class="st-chip freeze">🧊 冻结 ' + p.freezeT.toFixed(1) + 's</span>';
  else if (p.freezeImmT > 0) stHtml += '<span class="st-chip freeze imm">🧊 冻结免疫 ' + p.freezeImmT.toFixed(1) + 's</span>';
  if (p.poisonStacks > 0 && p.poisonT > 0) stHtml += '<span class="st-chip poison">☠ 中毒 ×' + p.poisonStacks + ' ' + p.poisonT.toFixed(1) + 's</span>';
  if (hudCache._st !== stHtml) { hudCache._st = stHtml; const se = $('hudStatus'); if (se) se.innerHTML = stHtml; }
  // shop button state: gold & clickable when safe, greyed "战斗中" otherwise
  const shopReason = shopBlockReason();
  const sbtn = $('btnHudShop');
  if (sbtn) {
    const skey = shopReason ? 'b' : 's';
    if (hudCache._shopBtn !== skey) {
      hudCache._shopBtn = skey;
      sbtn.classList.toggle('busy', !!shopReason);
      sbtn.classList.toggle('safe', !shopReason);
      const tx = $('hudShopTxt'); if (tx) tx.textContent = shopReason ? '🔒 战斗中' : '商店 B';
      sbtn.title = shopReason ? ('⚔ ' + shopReason) : '打开商店（B）';
    }
  }
  // skill cooldown overlays
  const potCdMax = 12 - 0.4 * ((p.upg && p.upg.pot) || 0);
  const effS1 = effSkill(p, 0), effS2 = effSkill(p, 1);
  const rem = [p.atkCd / basicAtkInterval(p), p.skillCd[0] / effS1.cd, p.skillCd[1] / effS2.cd, p.dashCd / DASH_CD, p.potionCd / potCdMax, p.mvDashCd / 0.9];
  const left = [p.atkCd, p.skillCd[0], p.skillCd[1], p.dashCd, p.potionCd, p.mvDashCd];
  const ids = ['sk_atk', 'sk_s1', 'sk_s2', 'sk_dash', 'sk_potion', 'sk_move'];
  for (let i = 0; i < 6; i++) {
    const el = $(ids[i]); if (!el) continue;
    const fracLeft = clamp(rem[i], 0, 1);
    const txt = left[i] > 0.06 ? (left[i] >= 1 ? String(Math.ceil(left[i])) : left[i].toFixed(1)) : '';
    const key = ids[i];
    if (cdCache[key] !== Math.round(fracLeft * 100) + '|' + txt) {
      cdCache[key] = Math.round(fracLeft * 100) + '|' + txt;
      const cdEl = el.querySelector('.cd'), txEl = el.querySelector('.cdtxt');
      if (cdEl) cdEl.style.height = (fracLeft * 100) + '%';
      if (txEl) txEl.textContent = txt;
      el.classList.toggle('ready', fracLeft <= 0);
    }
  }
  // 「步」格只在学会踏风步后显示
  { const mvEl = $('sk_move'); const hide = moveLv(p, 'dtap') <= 0; if (mvEl && hudCache._skMoveHide !== hide) { hudCache._skMoveHide = hide; mvEl.classList.toggle('hidden', hide); } }
  // boss bar
  const b = world.boss;
  const bb = $('bossBar');
  if (b && b.bossActive && !b.dead && b.state !== 'die' && state === 'play') {
    if (bb.classList.contains('hidden')) bb.classList.remove('hidden');
    setText('bossName', '♛ ' + b.name + (b.def.title ? ' · ' + b.def.title : '') + ' Lv.' + b.lvl + ' · 战力 ' + bossPower(b) + ' · 阶段 ' + (b.phase || 1) + '/3' + (b.enraged ? ' · 狂暴' : '') + (b.desperate ? ' · 绝境' : ''));
    setText('bossHpTxt', Math.ceil(b.hp) + ' / ' + b.maxHp);
    setWidth('bossHpFill', b.hp / b.maxHp * 100);
  } else if (!bb.classList.contains('hidden')) {
    bb.classList.add('hidden');
  }
  // portrait (throttled)
  hudPortraitT += dt;
  if (hudPortraitT > 0.09) {
    hudPortraitT = 0;
    const pc = $('hudPortrait'); if (pc) {
      const c = pc.getContext('2d');
      c.clearRect(0, 0, 80, 80);
      c.save(); c.beginPath(); c.arc(40, 40, 40, 0, TAU); c.clip();
      const grd = c.createLinearGradient(0, 0, 0, 80); grd.addColorStop(0, '#3d4a7a'); grd.addColorStop(1, '#171c33'); c.fillStyle = grd; c.fillRect(0, 0, 80, 80);
      blitSprite(c, C.sprite, 'idle', gt, 40, 77, 1, C.hudH);
      c.restore();
    }
  }
}

// ---------- screens & flow ----------
const SCREEN_IDS = ['ovTitle', 'ovSelect', 'ovHelp', 'ovCredits', 'ovPause', 'ovShop', 'ovDead', 'ovVictory', 'ovLoading'];
function showScreen(id) {
  for (const s of SCREEN_IDS) { const el = $(s); if (el) el.classList.toggle('hidden', s !== id); }
  if (id) { const el = $(id); el.classList.remove('fade-in'); void el.offsetWidth; el.classList.add('fade-in'); }
}
function showTitle() {
  state = 'title'; profile = null; world = null; player = null; modalReturn = null;
  savedProfile = loadSave();
  if (savedProfile) selDiff = diffById(savedProfile.diff).id;
  const bc = $('btnContinue');
  if (savedProfile) {
    bc.classList.remove('hidden');
    bc.textContent = '继续冒险 · ' + CLASSES[savedProfile.cls].name + ' Lv.' + savedProfile.lvl + ' · ' + diffById(savedProfile.diff).name;
  } else bc.classList.add('hidden');
  const bs = $('btnStart');
  bs.textContent = savedProfile ? '开始新游戏' : '开始游戏';
  $('hud').classList.add('hidden');
  showBossBar(false);
  showScreen('ovTitle');
}
let selCls = 'warrior';
let selPreviews = [];
function statPct(v, max) { return Math.round(clamp(v / max * 100, 8, 100)); }
// difficulty pickers (select screen + pause panel)
function renderDiffOpts(wrap, curId) {
  if (!wrap) return;
  wrap.innerHTML = '';
  DIFFS.forEach((d) => {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'diff-btn' + (d.id === curId ? ' sel' : '');
    b.dataset.diff = d.id;
    b.style.setProperty('--dc', d.color);
    b.textContent = d.name;
    wrap.appendChild(b);
  });
}
function updateSelectDiff() {
  const d = diffById(selDiff);
  renderDiffOpts($('diffOpts'), d.id);
  const el = $('diffDesc');
  if (el) { el.textContent = d.name + '：' + diffSummary(d); el.style.color = d.color; }
}
function setSelDiff(id) {
  selDiff = diffById(id).id;
  SFX.click();
  updateSelectDiff();
}
function stepSelDiff(dir) {
  let i = DIFFS.findIndex((d) => d.id === selDiff); if (i < 0) i = 1;
  i = (i + dir + DIFFS.length) % DIFFS.length;
  setSelDiff(DIFFS[i].id);
}
function diffSwitchBlock() {
  const b = world && world.boss;
  if (!world || !player) return '当前无法切换难度';
  if (world.arenaLock || (b && b.bossActive && !b.dead && b.state !== 'die')) return '首领战斗中无法切换难度';
  return '';
}
function renderPauseDiff() {
  const wrap = $('pauseDiffOpts'); if (!wrap) return;
  const cur = curDiff();
  renderDiffOpts(wrap, cur.id);
  const blk = diffSwitchBlock();
  const hint = $('pauseDiffHint');
  if (hint) {
    hint.textContent = blk ? ('⚠ ' + blk) : ('当前：' + cur.name + ' · ' + diffSummary(cur) + ' · 点击切换后当前地图按新难度重建（保留等级/装备/金币/已通关进度）');
    hint.className = 'pd-hint' + (blk ? ' busy' : '');
  }
}
function changeDiff(id) {
  const d = diffById(id);
  if (profile) profile.diff = d.id;
  saveProfile();
  if (!player || !world) { selDiff = d.id; return d; }
  const ratio = clamp(player.hp / Math.max(1, player.maxHp), 0.01, 1);
  if (state === 'pause' || state === 'play') {
    state = 'play';
    showScreen(null);
    enterMap(curMap, { keepPlayer: true });
    player.hp = clamp(Math.round(player.maxHp * ratio), 1, player.maxHp);
    player.invuln = 1.6;
    toast('⚔ 难度已切换为「' + d.name + '」· ' + diffShort(d), d.cls);
    saveProfile();
  }
  return d;
}
function tryPauseDiff(id) {
  if (state !== 'pause') return;
  const d = diffById(id);
  if (!profile || d.id === profile.diff) return;
  const blk = diffSwitchBlock();
  if (blk) {
    SFX.no();
    const hint = $('pauseDiffHint');
    if (hint) { hint.textContent = '⚠ ' + blk; hint.className = 'pd-hint busy flash'; hint.classList.remove('flash'); void hint.offsetWidth; hint.classList.add('flash'); }
    return;
  }
  SFX.click();
  changeDiff(d.id);
}
function buildClassCards() {
  const grid = $('clsGrid'); if (!grid) return;
  grid.innerHTML = ''; selPreviews = [];
  CLASS_ORDER.forEach((id, i) => {
    const C = CLASSES[id]; if (!C) return;
    const card = document.createElement('div');
    card.className = 'cls-card mini'; card.dataset.cls = id; card.id = 'card_' + id;
    card.innerHTML = '<span class="m-key">' + (i < 9 ? i + 1 : 0) + '</span>' +
      '<div class="cls-avatar"><canvas width="120" height="120"></canvas></div>' +
      '<div class="m-info"><div class="m-name">' + C.name + '</div><div class="m-role">' + C.clsName + ' · ' + C.brief + '</div></div>';
    card.onclick = () => {
      if (state !== 'select') return;
      if (selCls === id) pickClass(id); else { SFX.click(); selectClassCard(id); }
    };
    grid.appendChild(card);
    selPreviews.push({ canvas: card.querySelector('canvas'), sprite: C.sprite, h: 94, phase: i * 0.37 });
  });
}
function selectClassCard(cls) {
  const C = CLASSES[cls]; if (!C) return;
  selCls = cls;
  const grid = $('clsGrid');
  if (grid) for (const el of grid.children) el.classList.toggle('sel', el.dataset.cls === cls);
  $('detPick').textContent = C.pick || '';
  $('detName').textContent = C.name;
  $('detCls').textContent = C.clsName;
  $('detRole').textContent = C.role;
  const tags = $('detTags'); tags.innerHTML = '';
  (C.tags || []).forEach((t) => { const s = document.createElement('span'); s.className = 'tag'; s.textContent = t; tags.appendChild(s); });
  $('detDesc').textContent = C.desc;
  const rangeTxt = C.melee ? '近' : '远';
  const rangePct = C.melee ? statPct(C.hitRange, 125) : 94;
  $('detStats').innerHTML =
    '<div class="st"><span>生命</span><div class="meter"><i style="width:' + statPct(C.hp, 200) + '%"></i></div><b>' + C.hp + '</b></div>' +
    '<div class="st"><span>攻击</span><div class="meter"><i style="width:' + statPct(C.atk, 24) + '%"></i></div><b>' + C.atk + '</b></div>' +
    '<div class="st"><span>防御</span><div class="meter"><i style="width:' + statPct(C.def, 12) + '%"></i></div><b>' + C.def + '</b></div>' +
    '<div class="st"><span>射程</span><div class="meter"><i style="width:' + rangePct + '%"></i></div><b>' + rangeTxt + '</b></div>';
  const atkLine = C.melee
    ? '普攻：前方扇形近战斩击（射程 ' + C.hitRange + '）'
    : '普攻：向面前发射追踪弹，远程消耗';
  $('detSkills').innerHTML =
    '<div><kbd>J</kbd> ' + atkLine + '</div>' +
    '<div><kbd>K</kbd> ' + C.s1.name + '：' + C.s1.desc + '</div>' +
    '<div><kbd>L</kbd> ' + C.s2.name + '：' + C.s2.desc + '</div>';
  const pe = $('detPassive'), P = passiveOf(cls);
  if (pe) pe.innerHTML = '<span class="pb-tag">被动</span><b>' + P.name + '</b>' + P.desc;
}
function showSelect() {
  state = 'select';
  if (!selPreviews.length) buildClassCards();
  if (!CLASSES[selCls]) selCls = CLASS_ORDER[0];
  selectClassCard(selCls);
  updateSelectDiff();
  showScreen('ovSelect');
  SFX.click();
}
function pickClass(cls) {
  if (state !== 'select') return;
  selCls = cls;
  startNewGame(cls);
}
function openModal(id) { modalReturn = state; showScreen(id); SFX.click(); }
function closeModal() { showScreen(modalReturn === 'select' ? 'ovSelect' : 'ovTitle'); SFX.click(); }
function revive() {
  if (state !== 'dead') return;
  const p = player;
  p.dead = false; p.hp = p.maxHp; p.deadT = 0;
  state = 'play';
  showScreen(null);
  enterMap(curMap, { keepPlayer: true });
  p.invuln = 1.6;
  SFX.portal();
  toast('已在传送点复活，生命全满！', 'green');
}
function interactPortal() {
  const p = player;
  if (!world.portalOpen) return;
  if (Math.abs(p.x - world.portalX) < 82) {
    if (world.idx < LAST_MAP) nextMap(); else showVictory();
  }
}

// ---------- shop & safe-state (see docs/plan-v2.md §3) ----------
const UPGRADES = [
  { key: 'atk', name: '武器淬炼', icon: '⚔', max: 10, unit: '攻击 +2% / 级', cost: (n) => 60 + 45 * (n - 1) },
  { key: 'def', name: '护甲镀层', icon: '🛡', max: 10, unit: '防御 +1、最大生命 +10 / 级', cost: (n) => 60 + 40 * (n - 1) },
  { key: 'pot', name: '药剂改良', icon: '🧪', max: 10, unit: '药水回复 +3%、冷却 -0.4s / 级', cost: (n) => 70 + 50 * (n - 1) },
];
let shopTab = 'gear';
let shopStock = null;
let shopMsgTimer = 0;

// all safety conditions except the 1s out-of-combat dwell timer:
// no aggroed mob, no living mob within SAFE_R x SAFE_DY, no enemy projectile, no boss fight, player not hurt/dead
function safeNow() {
  const w = world, p = player;
  if (!w || !p || p.dead || p.state === 'hurt') return false;
  const b = w.boss;
  if (w.arenaLock || (b && b.bossActive && !b.dead)) return false;
  for (const m of w.mobs) {
    if (m.dead || m.state === 'die') continue;
    if (m.boss && !m.bossActive) continue;
    if (m.aggroed) return false;
    if (Math.abs(m.x - p.x) <= SAFE_R && Math.abs(m.y - p.y) <= SAFE_DY) return false;
  }
  for (const sh of w.shots) { if (sh.owner === 'enemy') return false; }
  return true;
}
function shopBlockReason() {
  const w = world, p = player;
  if (!w || !p) return '无法打开商店';
  const b = w.boss;
  if (w.arenaLock || (b && b.bossActive && !b.dead)) return '首领战斗中无法打开商店';
  if (p.dead || p.state === 'hurt') return '受击硬直中无法打开商店';
  let near = false;
  for (const m of w.mobs) {
    if (m.dead || m.state === 'die') continue;
    if (m.boss && !m.bossActive) continue;
    if (m.aggroed) return '附近有怪物仇恨中，无法打开商店';
    if (Math.abs(m.x - p.x) <= SAFE_R && Math.abs(m.y - p.y) <= SAFE_DY) near = true;
  }
  if (near) return '附近有怪物仇恨中，无法打开商店';
  for (const sh of w.shots) { if (sh.owner === 'enemy') return '弹幕袭来，无法打开商店'; }
  if (w.safeT < SAFE_T) return '战斗刚结束，稍等片刻';
  return '';
}
function updateSafe(dt) {
  if (!world || !player) return;
  world.safeT = safeNow() ? Math.min(99, world.safeT + dt) : 0;
}
function shopMsg(txt, cls) {
  const el = $('shopMsg'); if (!el) return;
  el.textContent = txt || '';
  el.className = 'shop-msg' + (cls ? ' ' + cls : '');
  clearTimeout(shopMsgTimer);
  if (txt) shopMsgTimer = setTimeout(() => { if (el.textContent === txt) { el.textContent = ''; el.className = 'shop-msg'; } }, 2800);
}
function clearShopMsg() {
  clearTimeout(shopMsgTimer);
  const el = $('shopMsg'); if (el) { el.textContent = ''; el.className = 'shop-msg'; }
}
function shopPrice(item) { return Math.round((salvageGold(item) * 5 + 30) * (1 + 0.15 * item.rarity)); }
function rollShopEquip() {
  const ilvl = Math.max(1, (player ? player.lvl : 1) + 2);
  const cleared = profile && profile.cleared ? profile.cleared.filter(Boolean).length : 0;
  let item = rollEquip(ilvl, 0, profile.cls);
  if (cleared >= 3 && item.rarity < 2) item = rollEquip(ilvl, 2, profile.cls);       // 3+ cleared maps: at least rare
  if (cleared >= 5 && item.rarity < 3 && Math.random() < 0.3) item = rollEquip(ilvl, 3, profile.cls); // 5+ cleared: 30% epic
  return item;
}
function ensureShopStock() {
  if (!shopStock) shopStock = [rollShopEquip(), rollShopEquip(), rollShopEquip()].map((it) => ({ item: it, price: shopPrice(it), sold: false }));
}
function itemStatTxt(item) { return item.slot === 'weapon' ? ('攻击 +' + item.atk) : ('防御 +' + item.def + ' · 生命 +' + item.hp); }
function eqNum(n) { return String(Math.round((+n || 0) * 10) / 10); }
function equipCardTxt(slot) {
  const it = player.equip[slot], lab = slot === 'weapon' ? '武器' : '护甲';
  if (!it) return lab + ' · 空置（去货架挑一件）';
  return lab + ' [' + RARITIES[it.rarity].name + '] ' + it.name + ' · 装等 ' + it.ilvl + ' · 战力 ' + it.power + ' · ' + itemStatTxt(it);
}
function equipSummaryTxt() {
  const p = player;
  return '生命 ' + p.maxHp + ' · 攻击 ' + eqNum(p.atk) + ' · 防御 ' + eqNum(p.def) + ' · 暴击 ' + (p.crit * 100).toFixed(1) + '% · 战力 ' + p.power;
}
function equipCardHtml(slot) {
  const it = player.equip[slot], lab = slot === 'weapon' ? '武器' : '护甲';
  const id = slot === 'weapon' ? 'eqCardWeapon' : 'eqCardArmor';
  if (!it) return '<div class="eq-card empty" id="' + id + '" data-slot="' + slot + '"><span class="eq-slot">' + lab + '</span> · <span class="eq-empty">空置（去货架挑一件）</span></div>';
  const R = RARITIES[it.rarity];
  return '<div class="eq-card" id="' + id + '" data-slot="' + slot + '" style="border-color:' + hexA(R.color, 0.62) + ';background:linear-gradient(180deg, ' + hexA(R.color, 0.13) + ', rgba(12,16,32,.92))">' +
    '<span class="eq-slot">' + lab + '</span> <b class="eq-name" style="color:' + R.color + '">[' + R.name + '] ' + it.name + '</b> ' +
    '<span class="eq-meta">· 装等 ' + it.ilvl + ' · 战力 ' + it.power + ' · <span class="eq-stat">' + itemStatTxt(it) + '</span></span></div>';
}
function equipBarHTML() {
  const p = player;
  const sum = '<div class="eq-sum" id="eqSum"><span>生命 <b>' + p.maxHp + '</b></span> · <span>攻击 <b>' + eqNum(p.atk) + '</b></span> · <span>防御 <b>' + eqNum(p.def) + '</b></span> · <span>暴击 <b>' + (p.crit * 100).toFixed(1) + '%</b></span> · <span class="eq-pow">战力 <b>' + p.power + '</b></span></div>';
  return '<div class="eq-cards">' + equipCardHtml('weapon') + equipCardHtml('armor') + '</div>' + sum;
}
function itemCmpHtml(item) {
  const cur = player.equip[item.slot];
  if (!cur) return '<span class="sc-cmp up">该部位空置 · 可直接装备 ↑</span>';
  if (item.power > cur.power) return '<span class="sc-cmp up">比当前强 +' + (item.power - cur.power) + ' ↑</span>';
  return '<span class="sc-cmp down">比当前弱 ' + (item.power - cur.power) + ' · 购买后分解返金</span>';
}
function shopGearHTML() {
  ensureShopStock();
  const gold = player.gold;
  let html = '<div class="shop-grid">';
  shopStock.forEach((s, i) => {
    const it = s.item, R = RARITIES[it.rarity];
    const short = gold < s.price;
    html += '<div class="shop-card' + (s.sold ? ' sold' : '') + '">' +
      '<div class="sc-top"><b style="color:' + R.color + '">[' + R.name + '] ' + it.name + '</b><span class="sc-slot">' + (it.slot === 'weapon' ? '武器' : '护甲') + ' · 装等 ' + it.ilvl + '</span></div>' +
      '<div class="sc-mid"><span class="sc-stats">' + itemStatTxt(it) + '</span><span class="sc-lv">战力 ' + it.power + '</span></div>' +
      (s.sold ? '<span class="sc-cmp down">本轮已售罄</span>' : itemCmpHtml(it)) +
      '<div class="sc-buy"><span class="price' + (short && !s.sold ? ' short' : '') + '">● ' + s.price + ' 金</span>' +
      '<button class="btn' + ((s.sold || short) ? ' disabled' : '') + '" data-act="item" data-idx="' + i + '">' + (s.sold ? '已售罄' : '购买 [' + (i + 1) + ']') + '</button></div>' +
      '</div>';
  });
  html += '</div>';
  html += '<div class="shop-refresh"><button class="btn ghost small' + (gold < 50 ? ' disabled' : '') + '" data-act="reroll">🔄 刷新货架（50 金）[R]</button><span>进入新地图后首次打开自动免费刷新；刷新会重置 3 格货架</span></div>';
  html += '<div class="shop-sec-title">永久强化（立即生效 · 自动存档）</div>';
  UPGRADES.forEach((u, i) => {
    const lv = (player.upg && player.upg[u.key]) || 0;
    const maxed = lv >= u.max;
    const cost = maxed ? 0 : u.cost(lv + 1);
    const poor = !maxed && gold < cost;
    let pips = '';
    for (let k = 0; k < u.max; k++) pips += '<i class="' + (k < lv ? 'on' : '') + '"></i>';
    const eff = u.key === 'atk' ? ('当前攻击 +' + lv * 2 + '%') : u.key === 'def' ? ('当前防御 +' + lv + ' · 生命 +' + lv * 10) : ('当前回复 ' + (40 + lv * 3) + '% · 冷却 ' + (12 - 0.4 * lv).toFixed(1) + 's');
    html += '<div class="upg-row"><div class="upg-ic">' + u.icon + '</div>' +
      '<div class="upg-info"><b>' + u.name + '<span class="lvtag">Lv.' + lv + ' / ' + u.max + '</span></b><small>' + u.unit + ' · ' + eff + '</small><div class="pips">' + pips + '</div></div>' +
      '<button class="btn' + (maxed || poor ? ' disabled' : '') + '" data-act="upg" data-key="' + u.key + '">' + (maxed ? '已满级' : '升级 ● ' + cost + ' [' + (i + 4) + ']') + '</button></div>';
  });
  return html;
}
function skillStatShort(sk) {
  const parts = [];
  if (sk.count != null) parts.push('弹幕 ' + sk.count + ' 发');
  if (sk.mult != null) parts.push((sk.count != null ? '每发 ' : (sk.kind === 'field' ? '每跳 ' : '伤害 ')) + '×' + (+sk.mult).toFixed(2));
  if (sk.heal != null) parts.push('治疗 ' + Math.round(sk.heal * 100) + '%');
  if (sk.buffAtk != null) parts.push('增攻 +' + Math.round(sk.buffAtk * 100) + '%');
  if (sk.invuln != null) parts.push('无敌 ' + (+sk.invuln).toFixed(2) + 's');
  if (sk.lifesteal != null) parts.push('吸血 ' + Math.round(sk.lifesteal * 100) + '%');
  if (sk.healFrac != null) parts.push('吸取 ' + Math.round(sk.healFrac * 100) + '%');
  if (sk.radius != null) parts.push('范围 ' + sk.radius);
  if (sk.dur != null) parts.push('持续 ' + (+sk.dur).toFixed(1) + 's');
  if (sk.buffDur != null) parts.push('增益 ' + (+sk.buffDur).toFixed(1) + 's');
  if (sk.cd != null) parts.push('冷却 ' + (+sk.cd).toFixed(2) + 's');
  return parts.join(' · ');
}
function talentPreview(p, key, lv) {
  if (key === 'atk') return '普攻伤害 +' + (8 * lv) + '% · 攻击间隔 -' + (2 * lv) + '%';
  return skillStatShort(scaleSkill(key === 's1' ? p.C.s1 : p.C.s2, lv));
}
function shopSkillHTML() {
  const p = player, C = p.C;
  const sp = p.sp || 0;
  const rows = [
    { key: 'atk', icon: C.atkIcon || '⚔', title: '战技精通', sub: '普攻 J · 每级 伤害 +8%、攻击间隔 -2%' },
    { key: 's1', icon: C.s1.icon || '✹', title: '奥义精研', sub: '技能 K「' + C.s1.name + '」· 伤害/冷却/范围' },
    { key: 's2', icon: C.s2.icon || '✦', title: '终极专精', sub: '技能 L「' + C.s2.name + '」· 伤害/冷却/范围' },
  ];
  let html = '<div class="tal-head">💠 可用技能点 <b>' + sp + '</b><span>每条天赋 5 级（升级消耗 1 / 1 / 2 / 2 / 3 点）· 三条点满共需 27 点</span></div>';
  html += '<div class="shop-sec-title">' + C.name + ' · 天赋特训（立即生效 · 自动存档）</div>';
  rows.forEach((r, i) => {
    const lv = skillLv(p, r.key);
    const maxed = lv >= SKILL_MAX;
    const cost = nextSkillCost(lv);
    const poor = !maxed && sp < cost;
    let pips = '';
    for (let k = 0; k < SKILL_MAX; k++) pips += '<i class="' + (k < lv ? 'on' : '') + '"></i>';
    html += '<div class="upg-row tal-row" data-talent="' + r.key + '"><div class="upg-ic">' + r.icon + '</div>' +
      '<div class="upg-info"><b>' + r.title + '<span class="lvtag">Lv.' + lv + ' / ' + SKILL_MAX + '</span><span class="tal-sub">' + r.sub + '</span></b>' +
      '<small class="tal-cur">当前：' + talentPreview(p, r.key, lv) + '</small>' +
      (maxed ? '' : '<small class="tal-next">下一级：' + talentPreview(p, r.key, lv + 1) + '</small>') +
      '<div class="pips">' + pips + '</div></div>' +
      '<button class="btn' + (maxed || poor ? ' disabled' : '') + '" data-act="train" data-key="' + r.key + '">' + (maxed ? '已满级' : '升级 ' + cost + ' 点 [' + (i + 1) + ']') + '</button></div>';
  });
  const spent = totalInvested(p), rcost = resetCost(p);
  const rDis = spent === 0 || p.gold < rcost;
  html += '<div class="shop-refresh tal-reset"><button class="btn ghost small' + (rDis ? ' disabled' : '') + '" data-act="reset">♻ 重置本职业天赋' + (spent > 0 ? '（' + rcost + ' 金 · 返还 ' + spent + ' 点）' : '') + '</button><span>' +
    (spent > 0 ? '金币洗点：三条天赋清零，并全额返还已投入的 ' + spent + ' 点技能点' : '还没有投入技能点：击杀怪物有概率掉落技能点结晶（精英 35%、首领必掉 3 枚）') + '</span></div>';
  return html;
}
function trainTalent(key) {
  if (state !== 'shop' || !player) return;
  if (key !== 'atk' && key !== 's1' && key !== 's2') return;
  const p = player;
  if (!p.skills) p.skills = { atk: 0, s1: 0, s2: 0 };
  const lv = skillLv(p, key), nm = TALENT_NAMES[key];
  if (lv >= SKILL_MAX) { SFX.no(); shopMsg(nm + ' 已达上限 Lv.' + SKILL_MAX, 'err'); return; }
  const cost = nextSkillCost(lv);
  if ((p.sp || 0) < cost) { SFX.no(); shopMsg('技能点不足：升级 ' + nm + ' 需要 ' + cost + ' 点，当前 ' + (p.sp || 0) + ' 点', 'err'); renderShop(); return; }
  p.sp -= cost; p.skills[key] = lv + 1;
  saveProfile(); renderShop();
  shopMsg(nm + ' 升至 Lv.' + (lv + 1) + ' / ' + SKILL_MAX + '！' + talentPreview(p, key, lv + 1), 'gold');
  SFX.equip();
}
function resetTalents() {
  if (state !== 'shop' || !player) return;
  const p = player;
  const spent = totalInvested(p);
  if (spent <= 0) { SFX.no(); shopMsg('还没有投入任何技能点，无需洗点', 'err'); return; }
  const cost = resetCost(p);
  if (p.gold < cost) { SFX.no(); shopMsg('金币不足：洗点需要 ' + cost + ' 金，当前 ' + p.gold + ' 金', 'err'); renderShop(); return; }
  p.gold -= cost;
  p.skills = { atk: 0, s1: 0, s2: 0 };
  p.sp = (p.sp || 0) + spent;
  saveProfile(); renderShop();
  shopMsg('天赋已重置：返还 ' + spent + ' 点技能点（花费 ' + cost + ' 金）', 'gold');
  SFX.coin();
}
function shopMoveHTML() {
  const gold = player.gold;
  let html = '<div class="shop-sec-title">通用身法（10 个职业都能用 · 金币学习，学会即永久生效并自动存档）</div>';
  MOVE_KEYS.forEach((key, i) => {
    const M = MOVE_INFO[key], lv = moveLv(player, key), maxed = lv >= M.max;
    const price = maxed ? 0 : M.prices[lv];
    const short = !maxed && gold < price;
    let pips = '';
    for (let k = 0; k < M.max; k++) pips += '<i class="' + (k < lv ? 'on' : '') + '"></i>';
    html += '<div class="upg-row mv-row" data-move="' + key + '" data-lv="' + lv + '">' +
      '<div class="upg-ic">' + M.icon + '</div>' +
      '<div class="upg-info"><b>' + M.name + '<span class="lvtag">Lv.' + lv + ' / ' + M.max + '</span></b><div class="pips">' + pips + '</div>' +
      '<small>当前：<span class="tal-cur">' + M.cur(lv) + '</span>' + (maxed ? '' : '<br>下级：<span class="tal-next">' + M.next(lv) + '</span>') + '</small></div>' +
      '<button class="btn mv-buy' + ((maxed || short) ? ' disabled' : '') + '" data-act="learnMove" data-key="' + key + '">' + (maxed ? '已满级' : ('学习 ' + price + ' 金 [' + (i + 1) + ']')) + '</button>' +
      '</div>';
  });
  html += '<div class="shop-refresh mv-tip"><span>踏风步：0.28 秒内同向双击 A/A、D/D 或 ←/←、→/→ 触发短冲刺（独立冷却，不占用 Shift 闪避）；下落攻击：空中按住 S/↓ 再按 J；御风滑翔：下落时按住跳跃键（空格 / W / ↑）。</span></div>';
  return html;
}
function learnMove(key) {
  if (state !== 'shop' || !player) return;
  const M = MOVE_INFO[key]; if (!M) return;
  const lv = moveLv(player, key);
  if (lv >= M.max) { SFX.no(); shopMsg(M.name + ' 已满级（Lv.' + M.max + '）', 'err'); renderShop(); return; }
  const price = M.prices[lv];
  if (player.gold < price) { SFX.no(); shopMsg('金币不足：学习 ' + M.name + ' 需要 ' + price + ' 金，当前 ' + player.gold + ' 金', 'err'); renderShop(); return; }
  player.gold -= price;
  player.moves[key] = lv + 1;
  if (key === 'jump') player.airJumpsLeft = moveLv(player, 'jump');
  saveProfile();
  renderShop();
  const nlv = lv + 1;
  shopMsg('学会【' + M.name + '】Lv.' + nlv + (nlv >= M.max ? '（已满级）' : '') + '！' + M.cur(nlv), 'gold');
  SFX.levelup();
}
function renderShop() {
  if (!player || !profile) return;
  ensureShopStock();
  $('shopGold').textContent = String(player.gold);
  $('shopSp').textContent = String(player.sp || 0);
  $('shopTabGear').classList.toggle('sel', shopTab === 'gear');
  $('shopTabSkill').classList.toggle('sel', shopTab === 'skill');
  $('shopTabMove').classList.toggle('sel', shopTab === 'move');
  const eb = $('shopEquipBar'); if (eb) eb.innerHTML = equipBarHTML();
  $('shopBody').innerHTML = shopTab === 'gear' ? shopGearHTML() : shopTab === 'skill' ? shopSkillHTML() : shopMoveHTML();
  const keysEl = document.querySelector('.shop-keys');
  if (keysEl) keysEl.textContent = shopTab === 'gear' ? 'Tab/Q/E 切换页签 · 1-6 购买 · R 刷新货架 · B/Esc 返回' : shopTab === 'skill' ? 'Tab/Q/E 切换页签 · 1-3 升级天赋 · 点击「重置」洗点 · B/Esc 返回' : 'Tab/Q/E 切换页签 · 1-4 学习 · B/Esc 返回';
}
function buyShopItem(i) {
  const s = shopStock && shopStock[i];
  if (!s || state !== 'shop') return;
  if (s.sold) { SFX.no(); shopMsg('该装备本轮已售罄', 'err'); renderShop(); return; }
  if (player.gold < s.price) { SFX.no(); shopMsg('金币不足：需要 ' + s.price + ' 金，当前 ' + player.gold + ' 金', 'err'); renderShop(); return; }
  const it = s.item;
  const cur = player.equip[it.slot];
  const better = !cur || it.power > cur.power;
  const oldGold = player.gold;
  player.gold -= s.price;
  s.sold = true;
  // equipItem() equips a stronger item (salvaging the old one) or salvages this one automatically
  equipItem(it);
  const refund = player.gold - (oldGold - s.price);
  saveProfile();
  renderShop();
  const R = RARITIES[it.rarity];
  shopMsg((better ? '已装备 ' : '已分解 ') + '[' + R.name + '] ' + it.name + (refund > 0 ? (better && cur ? ' · 旧装备分解 +' + refund + ' 金' : ' · 分解 +' + refund + ' 金') : ''), better ? 'gold' : '');
  SFX.coin();
}
function buyUpgrade(key) {
  if (state !== 'shop') return;
  const u = UPGRADES.find((x) => x.key === key); if (!u) return;
  const cur = (player.upg && player.upg[key]) || 0;
  if (cur >= u.max) { SFX.no(); shopMsg(u.name + ' 已满级', 'err'); return; }
  const cost = u.cost(cur + 1);
  if (player.gold < cost) { SFX.no(); shopMsg('金币不足：升级 ' + u.name + ' 需要 ' + cost + ' 金', 'err'); renderShop(); return; }
  player.gold -= cost;
  player.upg[key] = cur + 1;
  const oldMax = player.maxHp;
  recalcStats(player, false);
  if (player.maxHp > oldMax) player.hp = Math.min(player.maxHp, player.hp + (player.maxHp - oldMax));
  player.hp = Math.min(player.hp, player.maxHp);
  saveProfile();
  renderShop();
  shopMsg(u.name + ' 升至 Lv.' + (cur + 1) + ' / ' + u.max + '！' + u.unit, 'gold');
  SFX.equip();
}
function rerollShopStock(paid) {
  if (state !== 'shop') return;
  if (paid) {
    if (player.gold < 50) { SFX.no(); shopMsg('金币不足：刷新货架需要 50 金', 'err'); renderShop(); return; }
    player.gold -= 50;
  }
  shopStock = [rollShopEquip(), rollShopEquip(), rollShopEquip()].map((it) => ({ item: it, price: shopPrice(it), sold: false }));
  saveProfile();
  renderShop();
  shopMsg(paid ? '货架已刷新（-50 金）' : '新货架已就绪', '');
  SFX.coin();
}
function shopHotkey(n) {
  if (shopTab === 'gear') {
    if (shopStock && n < shopStock.length) buyShopItem(n);
    else if (n >= 3 && n < 6) buyUpgrade(UPGRADES[n - 3].key);
  } else if (shopTab === 'skill') {
    if (n >= 0 && n < TALENT_KEYS.length) trainTalent(TALENT_KEYS[n]);
  } else if (shopTab === 'move') {
    if (n >= 0 && n < MOVE_KEYS.length) learnMove(MOVE_KEYS[n]);
  }
}
function switchShopTab() {
  if (state !== 'shop') return;
  const order = ['gear', 'skill', 'move'];
  shopTab = order[(Math.max(0, order.indexOf(shopTab)) + 1) % order.length];
  SFX.click();
  clearShopMsg();
  renderShop();
}
function tryOpenShop(fromPause) {
  if (state !== 'play' && state !== 'pause') return false;
  const reason = shopBlockReason();
  if (reason) {
    SFX.no();
    if (state === 'pause') {
      const hint = $('pauseShopHint');
      if (hint) { hint.textContent = '⚔ ' + reason + '（脱战后可打开）'; hint.className = 'shop-hint busy'; hint.classList.remove('flash'); void hint.offsetWidth; hint.classList.add('flash'); }
    } else {
      toast('⚔ ' + reason, 'red');
    }
    return false;
  }
  state = 'shop';
  for (const k in keys) keys[k] = false;
  ensureShopStock();
  renderShop();
  clearShopMsg();
  showScreen('ovShop');
  SFX.click();
  return true;
}
function closeShop() {
  if (state !== 'shop') return;
  state = 'play';
  for (const k in keys) keys[k] = false;
  showScreen(null);
  SFX.click();
  saveProfile();
}

// ---------- input ----------
function onKeyDown(code) {
  const modalOpen = !$('ovHelp').classList.contains('hidden') || !$('ovCredits').classList.contains('hidden');
  if (modalOpen) { if (code === 'Escape' || code === 'Enter' || code === 'Space') closeModal(); return; }
  if (state === 'title') {
    if (code === 'Enter' || code === 'Space') { if (savedProfile) continueGame(); else showSelect(); }
    else if (code === 'KeyH') openModal('ovHelp');
    else if (code === 'KeyC') openModal('ovCredits');
    else if (code === 'ArrowDown' || code === 'ArrowUp') { /* reserved */ }
    return;
  }
  if (state === 'select') {
    if (code === 'Escape') showTitle();
    else if (code === 'Enter' || code === 'Space') pickClass(selCls);
    else if (code === 'KeyQ') stepSelDiff(-1);
    else if (code === 'KeyE') stepSelDiff(1);
    else if (code.indexOf('Digit') === 0 || code.indexOf('Numpad') === 0) {
      const d = code.charAt(code.length - 1);
      const idx = d === '0' ? 9 : (parseInt(d, 10) - 1);
      if (idx >= 0 && idx < CLASS_ORDER.length) { SFX.click(); selectClassCard(CLASS_ORDER[idx]); }
    }
    return;
  }
  if (state === 'play') {
    if (code === 'Escape' || code === 'KeyP') { pauseGame(); return; }
    if (code === 'KeyB') { tryOpenShop(false); return; }
    if (!player) return;
    if (code === 'KeyJ') { if (!tryPlunge()) tryAttack(); }
    else if (code === 'KeyK') useSkill(0);
    else if (code === 'KeyL') useSkill(1);
    else if (code === 'ShiftLeft' || code === 'ShiftRight') tryDash();
    else if (code === 'KeyH') usePotion();
    else if (code === 'KeyW' || code === 'Space' || code === 'ArrowUp') player.jumpBuf = 0.12;
    else if (code === 'KeyS' || code === 'ArrowDown') tryDropThrough();
    else if (code === 'KeyA' || code === 'KeyD' || code === 'ArrowLeft' || code === 'ArrowRight') onMoveKeyDown(code);
    else if (code === 'KeyE') interactPortal();
    return;
  }
  if (state === 'pause') { if (code === 'Escape' || code === 'KeyP') resumeGame(); else if (code === 'KeyB') tryOpenShop(true); return; }
  if (state === 'shop') {
    if (code === 'Escape' || code === 'KeyB') closeShop();
    else if (code === 'Tab' || code === 'KeyQ' || code === 'KeyE') switchShopTab();
    else if (code === 'KeyR') rerollShopStock(true);
    else if (code.indexOf('Digit') === 0 || code.indexOf('Numpad') === 0) {
      const d = code.charAt(code.length - 1);
      if (d >= '1' && d <= '9') shopHotkey(parseInt(d, 10) - 1);
    }
    return;
  }
  if (state === 'dead') { if (code === 'Enter' || code === 'Space') revive(); return; }
  if (state === 'victory') { if (code === 'Enter' || code === 'Space') { state = 'play'; showScreen(null); } return; }
}
function bindUI() {
  $('btnContinue').onclick = () => { SFX.click(); continueGame(); };
  $('btnStart').onclick = () => { showSelect(); };
  $('btnHelp').onclick = () => openModal('ovHelp');
  $('btnCredits').onclick = () => openModal('ovCredits');
  $('btnHelpClose').onclick = () => closeModal();
  $('btnCreditsClose').onclick = () => closeModal();
  $('btnSelectBack').onclick = () => { SFX.click(); showTitle(); };
  buildClassCards();
  selectClassCard(selCls);
  const db = $('diffOpts');
  if (db) db.addEventListener('click', (e) => {
    const el = e.target && e.target.closest ? e.target.closest('[data-diff]') : null;
    if (el && state === 'select') setSelDiff(el.getAttribute('data-diff'));
  });
  const pdb = $('pauseDiffOpts');
  if (pdb) pdb.addEventListener('click', (e) => {
    const el = e.target && e.target.closest ? e.target.closest('[data-diff]') : null;
    if (el) tryPauseDiff(el.getAttribute('data-diff'));
  });
  $('btnPickClass').onclick = () => { if (state === 'select') pickClass(selCls); };
  $('btnResume').onclick = () => resumeGame();
  $('btnPauseShop').onclick = () => { if (state === 'pause') tryOpenShop(true); };
  $('btnHudShop').onclick = () => { if (state === 'play') tryOpenShop(false); };
  $('btnShopClose').onclick = () => closeShop();
  $('shopTabGear').onclick = () => { if (state !== 'shop') return; shopTab = 'gear'; SFX.click(); clearShopMsg(); renderShop(); };
  $('shopTabSkill').onclick = () => { if (state !== 'shop') return; shopTab = 'skill'; SFX.click(); clearShopMsg(); renderShop(); };
  $('shopTabMove').onclick = () => { if (state !== 'shop') return; shopTab = 'move'; SFX.click(); clearShopMsg(); renderShop(); };
  $('shopBody').addEventListener('click', (e) => {
    const el = e.target && e.target.closest ? e.target.closest('[data-act]') : null;
    if (!el || state !== 'shop') return;
    const act = el.getAttribute('data-act');
    if (act === 'item') buyShopItem(+el.getAttribute('data-idx'));
    else if (act === 'upg') buyUpgrade(el.getAttribute('data-key'));
    else if (act === 'reroll') rerollShopStock(true);
    else if (act === 'train') trainTalent(el.getAttribute('data-key'));
    else if (act === 'reset') resetTalents();
    else if (act === 'learnMove') learnMove(el.getAttribute('data-key'));
  });
  $('btnPauseTitle').onclick = () => { SFX.click(); saveProfile(); showTitle(); };
  $('btnRevive').onclick = () => revive();
  $('btnDeadTitle').onclick = () => { SFX.click(); saveProfile(); showTitle(); };
  $('btnEndless').onclick = () => { SFX.click(); state = 'play'; showScreen(null); toast('自由冒险模式：继续刷怪、挑战首领吧！', 'gold'); };
  $('btnVictoryTitle').onclick = () => { SFX.click(); saveProfile(); showTitle(); };
  document.addEventListener('pointerdown', () => { ac(); }, { passive: true });
}
window.addEventListener('keydown', (e) => {
  const code = e.code;
  if (code === 'Space' || code === 'ArrowUp' || code === 'ArrowDown' || code === 'ArrowLeft' || code === 'ArrowRight' || (state === 'shop' && code === 'Tab')) e.preventDefault();
  if (e.repeat) { if (!keys[code]) keys[code] = true; return; }
  keys[code] = true;
  onKeyDown(code);
});
window.addEventListener('keyup', (e) => { keys[e.code] = false; });
window.addEventListener('blur', () => { for (const k in keys) keys[k] = false; });

// ---------- main loop & boot ----------
let last = 0;
function loop(now) {
  requestAnimationFrame(loop);
  if (!last) last = now;
  let dt = (now - last) / 1000;
  last = now;
  if (dt > 0.05) dt = 0.05;
  if (dt < 0.001) dt = 0.001;
  const f = dt * 60;
  gt += dt;
  if (shake > 0) shake = Math.max(0, shake - dt * 30);
  if (hurtFlash > 0) hurtFlash = Math.max(0, hurtFlash - dt * 2.2);
  if (whiteFlash > 0) whiteFlash = Math.max(0, whiteFlash - dt * 2.6);
  if (state === 'play') {
    updatePlay(dt, f);
  } else if (world && (state === 'dead' || state === 'victory' || state === 'pause')) {
    if (state === 'dead' && player) player.deadT = (player.deadT || 0) + dt;
    updateFx(dt, f);
  }
  render();
  updatePreviews(dt);
  syncHUD(dt);
}
function boot() {
  fitStage();
  bindUI();
  $('hud').classList.add('hidden');
  showScreen('ovLoading');
  loadAssets().then(() => {
    fitStage();
    savedProfile = loadSave();
    showTitle();
    last = 0;
    requestAnimationFrame(loop);
  });
}

// debug / automation hook (used by headless screenshots & tests)
window.__AK__ = {
  start(cls, diff) { savedProfile = null; showSelect(); if (diff) { selDiff = diffById(diff).id; updateSelectDiff(); } startNewGame(cls); },
  select(cls) { if (state === 'select') { selectClassCard(cls); } return selCls; },
  clsList() { return CLASS_ORDER.slice(); },
  warp(mapIdx) { if (state === 'play') { enterMap(clamp(mapIdx, 0, LAST_MAP), { keepPlayer: true }); } },
  warpX(x) { if (state === 'play' && player) { player.x = x; camX = clamp(x - W * 0.42, 0, world.worldW - W); } },
  god(on) { window.__AK_GOD__ = !!on; },
  state() { return { state: state, diff: curDiff().id, cls: profile && profile.cls, lvl: player && player.lvl, exp: player && player.exp, sp: player && player.sp, hp: player && Math.round(player.hp), maxHp: player && player.maxHp, burn: player ? +(player.burnT || 0).toFixed(2) : 0, slow: player ? +(player.slowT || 0).toFixed(2) : 0, freeze: player ? +(player.freezeT || 0).toFixed(2) : 0, freezeImm: player ? +(player.freezeImmT || 0).toFixed(2) : 0, poison: player ? (player.poisonStacks || 0) : 0, poisonT: player ? +(player.poisonT || 0).toFixed(2) : 0, atk: player && player.atk, power: player && player.power, gold: player && player.gold, map: curMap, px: player && Math.round(player.x), enemies: world ? world.mobs.filter((m) => !m.dead).length : 0, bossActive: !!(world && world.boss && world.boss.bossActive), bossHp: world && world.boss ? world.boss.hp : -1, cleared: profile && profile.cleared, kills: profile && profile.kills, buff: player && player.buffT > 0, cast: player && player.castKind, zones: world ? world.zones.length : 0, invuln: player && player.invuln > 0 }; },
  level(n) { if (player) { player.lvl = Math.max(1, n | 0); recalcStats(player, false); player.hp = player.maxHp; } },
  equip(ilvl, boost) { if (player) equipItem(rollEquip(ilvl || 5, boost || 0, profile.cls)); },
  dmg(n) { if (player && state === 'play') hurtPlayer(n || 30, 1); },
  skill(i) { useSkill(i); },
  killMobs() { if (world) world.mobs.slice().forEach((m) => { if (!m.dead && m.state !== 'die' && !m.boss) killEnemy(m); }); },
  hurtBoss(n) { if (world && world.boss) hurtEnemy(world.boss, n || 100, false, {}); },
  exp(n) { if (player) gainExp(n || 50); },
  mapInfo() {
    if (!world) return null;
    const pm = world.mobs.filter((m) => m.plat && !m.dead);
    return { worldW: world.worldW, arenaL: world.arenaL, arenaR: world.arenaR, portalX: world.portalX, bossX: world.boss ? world.boss.x : -1, cleared: world.cleared, portalOpen: world.portalOpen, slots: world.slots.length, pickups: world.pickups.length,
      recPower: recPowerOf(world.idx), bossPower: world.boss ? bossPower(world.boss) : 0, bossPhase: world.boss ? (world.boss.phase || 1) : 0,
      platforms: world.platforms.length, platCount: pm.length,
      plats: world.platforms.map((pl) => ({ x: pl.x, y: pl.y, w: pl.w })),
      inViewSlots: world.slots.filter((s) => slotInView(s)).length, viewL: Math.round(camX - SPAWN_MARGIN), viewR: Math.round(camX + W + SPAWN_MARGIN),
      platRewards: world.platRewards.map((r) => ({ x: r.x, kind: r.kind, val: r.val, taken: r.taken, py: r.pl.y })),
      rewardExp: world.rewardExp, rewardGold: world.rewardGold,
      platPickups: world.pickups.filter((pk) => pk.plat).length,
      platPickupList: world.pickups.filter((pk) => pk.plat).map((pk) => ({ kind: pk.kind, x: Math.round(pk.x), y: Math.round(pk.y), py: pk.plat.y })),
      platMobs: pm.map((m) => ({ t: m.type, x: Math.round(m.x), y: Math.round(m.y), gy: Math.round(m.gy), l: m.boundL, r: m.boundR, st: m.state, ag: m.aggroed })) };
  },
  shopInfo() {
    return {
      state: state, safe: safeNow(), safeT: world ? +world.safeT.toFixed(2) : -1, reason: shopBlockReason(), tab: shopTab,
      stock: shopStock ? shopStock.map((s) => ({ name: s.item.name, slot: s.item.slot, rarity: s.item.rarity, ilvl: s.item.ilvl, power: s.item.power, price: s.price, sold: s.sold })) : [],
      upg: player && player.upg ? { atk: player.upg.atk, def: player.upg.def, pot: player.upg.pot } : null,
      gold: player ? player.gold : 0, sp: player ? (player.sp || 0) : 0,
      atk: player ? player.atk : 0, def: player ? player.def : 0, maxHp: player ? player.maxHp : 0, hp: player ? Math.round(player.hp) : 0,
      stats: player ? { hp: Math.round(player.hp), maxHp: player.maxHp, atk: player.atk, def: player.def, crit: +player.crit.toFixed(4), power: player.power } : null,
      equipTxt: player ? { weapon: equipCardTxt('weapon'), armor: equipCardTxt('armor'), summary: equipSummaryTxt() } : null,
      potionCd: player ? +player.potionCd.toFixed(2) : 0, lvl: player ? player.lvl : 0,
      equipPow: player ? { weapon: player.equip.weapon ? player.equip.weapon.power : 0, armor: player.equip.armor ? player.equip.armor.power : 0 } : null,
      equip: player ? {
        weapon: player.equip.weapon ? { name: player.equip.weapon.name, ilvl: player.equip.weapon.ilvl, rarity: player.equip.weapon.rarity, power: player.equip.weapon.power, atk: player.equip.weapon.atk || 0, def: player.equip.weapon.def || 0, hp: player.equip.weapon.hp || 0, salvage: salvageGold(player.equip.weapon) } : null,
        armor: player.equip.armor ? { name: player.equip.armor.name, ilvl: player.equip.armor.ilvl, rarity: player.equip.armor.rarity, power: player.equip.armor.power, atk: player.equip.armor.atk || 0, def: player.equip.armor.def || 0, hp: player.equip.armor.hp || 0, salvage: salvageGold(player.equip.armor) } : null,
      } : null,
    };
  },
  diffInfo() {
    const d = curDiff();
    const brief = (x) => ({ id: x.id, name: x.name, color: x.color, hp: x.hp, atk: x.atk, def: x.def, speed: x.speed, atkRate: x.atkRate, count: x.count, exp: x.exp, gold: x.gold, gearRate: x.gearRate, ilvlBonus: x.ilvlBonus, recPower: x.recPower });
    return Object.assign(brief(d), { sel: selDiff, profile: profile ? profile.diff : null, saved: savedProfile ? savedProfile.diff : null,
      expNeed: player ? expNeed(player.lvl) : null, lvl: player ? player.lvl : 0, table: DIFFS.map(brief) });
  },
  setDiff(id) {
    const d = diffById(id);
    selDiff = d.id;
    if (profile && player && world && (state === 'play' || state === 'pause')) changeDiff(d.id);
    else if (profile) { profile.diff = d.id; saveProfile(); }
    return this.diffInfo();
  },
  setGold(n) { if (player) { player.gold = Math.max(0, n | 0); if (profile) profile.gold = player.gold; } },
  setHp(n) { if (player) player.hp = clamp(n, 1, player.maxHp); },
  fx(name, raw, which) { const d = ENEMIES[name]; if (!d) return null; applyStatus(which === 'orb' ? (d.orbFx || d.fx) : (d.fx || d.orbFx), raw || 50); return this.statusInfo(); },
  statusInfo() {
    if (!player) return null;
    const p = player;
    return { hp: +p.hp.toFixed(2), maxHp: p.maxHp, dead: !!p.dead, state: p.state, x: +p.x.toFixed(1), y: +p.y.toFixed(1), vx: +p.vx.toFixed(2), onGround: !!p.onGround,
      burnT: +(p.burnT || 0).toFixed(3), burnDps: +(p.burnDps || 0).toFixed(3), burnLeft: +(p.burnLeft || 0).toFixed(2),
      slowT: +(p.slowT || 0).toFixed(3), slowAmt: +(p.slowAmt || 0).toFixed(3),
      freezeT: +(p.freezeT || 0).toFixed(3), freezeImmT: +(p.freezeImmT || 0).toFixed(3),
      poisonT: +(p.poisonT || 0).toFixed(3), poisonStacks: p.poisonStacks || 0, poisonUnit: +(p.poisonUnit || 0).toFixed(3), poisonLeft: +(p.poisonLeft || 0).toFixed(2),
      atkCd: +p.atkCd.toFixed(3), skillCd: [+(+p.skillCd[0]).toFixed(2), +(+p.skillCd[1]).toFixed(2)], dashCd: +p.dashCd.toFixed(3), potionCd: +p.potionCd.toFixed(2), invuln: +p.invuln.toFixed(3), buffT: +(p.buffT || 0).toFixed(2), pbT: +(p.pbT || 0).toFixed(2), cheatDeathCd: +(p.cheatDeathCd || 0).toFixed(2), crit: +p.crit.toFixed(4), critMul: +(p.critMul || 1.65).toFixed(2),
      vy: +p.vy.toFixed(2), dashT: +(p.dashT || 0).toFixed(3), mvDashCd: +(p.mvDashCd || 0).toFixed(3), mvDashT: +(p.mvDashT || 0).toFixed(3), airJumpsLeft: p.airJumpsLeft | 0, glideT: +(p.glideT || 0).toFixed(3), gliding: !!p.gliding, plunging: !!p.plunging, plungeT: +(p.plungeT || 0).toFixed(3), plungeUsed: !!p.plungeUsed, dtapDir: p.dtapDir || 0 };
  },
  moveInfo() {
    if (!player) return null;
    const m = player.moves, jl = moveLv(player, 'jump'), dl = moveLv(player, 'dtap');
    return { moves: { jump: m.jump || 0, dtap: m.dtap || 0, glide: m.glide || 0, plunge: m.plunge || 0 },
      jumpMaxAir: MOVE_INFO.jump.air[jl], jumpHeight: +MOVE_INFO.jump.hgt[jl].toFixed(4), airJumpsLeft: player.airJumpsLeft | 0,
      mvDashCd: MOVE_INFO.dtap.cd[dl], mvDashInvuln: MOVE_INFO.dtap.invuln[dl], mvDashDist: dl ? Math.round(MOVE_INFO.dtap.speed[dl] * MOVE_INFO.dtap.dur[dl] * 60) : 0, mvDashDur: MOVE_INFO.dtap.dur[dl],
      glideMax: MOVE_INFO.glide.maxT, glideFall: MOVE_INFO.glide.fall, glideSpdMul: MOVE_INFO.glide.spdMul,
      plungeMult: MOVE_INFO.plunge.mult, plungeR: MOVE_INFO.plunge.radius, plungeStun: MOVE_INFO.plunge.stun,
      dashCd: DASH_CD, dashInvuln: DASH_INVULN, dtapWindow: DTAP_WINDOW,
      max: { jump: MOVE_INFO.jump.max, dtap: MOVE_INFO.dtap.max, glide: MOVE_INFO.glide.max, plunge: MOVE_INFO.plunge.max },
      prices: { jump: MOVE_INFO.jump.prices.slice(), dtap: MOVE_INFO.dtap.prices.slice(), glide: MOVE_INFO.glide.prices.slice(), plunge: MOVE_INFO.plunge.prices.slice() } };
  },
  setMoves(obj) {
    if (player && obj) {
      for (const k of MOVE_KEYS) if (obj[k] != null) player.moves[k] = clamp(Math.floor(+obj[k] || 0), 0, MOVE_INFO[k].max);
      player.airJumpsLeft = moveLv(player, 'jump');
      if (profile) profile.moves = { jump: moveLv(player, 'jump'), dtap: moveLv(player, 'dtap'), glide: moveLv(player, 'glide'), plunge: moveLv(player, 'plunge') };
    }
    return this.moveInfo();
  },
  passiveInfo() {
    if (!player) return null;
    const p = player, P = passiveOf(p.cls), a = {};
    if (p.cls === 'warrior') a.pbT = +(p.pbT || 0).toFixed(2);
    if (p.cls === 'mage') { a.skillMul = 1.15; a.cdMul = 0.9; }
    if (p.cls === 'ranger') { a.crit = +p.crit.toFixed(4); a.critMul = p.critMul; }
    if (p.cls === 'necro') { a.healFrac = 0.025; a.cdCut = 0.6; }
    if (p.cls === 'berserker') a.atkMul = +(1 + 0.30 * clamp(1 - p.hp / Math.max(1, p.maxHp), 0, 1)).toFixed(3);
    if (p.cls === 'guardian') { a.def = +p.def.toFixed(1); a.defMul = 1.25; a.dmgTakenMul = 0.92; }
    if (p.cls === 'slime') { a.maxHp = p.maxHp; a.hpMul = 1.12; a.dmgTakenMul = 0.92; }
    if (p.cls === 'goblin') { a.goldMul = 1.25; a.crit = +p.crit.toFixed(4); }
    if (p.cls === 'seraph') { a.cheatDeathCd = +(p.cheatDeathCd || 0).toFixed(2); a.cd = 60; a.healFrac = 0.25; a.invuln = 1.5; }
    if (p.cls === 'reaper') { a.threshold = 0.35; a.bonus = 1.30; }
    return { cls: p.cls, name: P.name, desc: P.desc, active: a };
  },
  hitBoss(mult, opts) { if (!world || !world.boss || !player || world.boss.dead) return 0; return playerHitEnemy(world.boss, mult == null ? 1 : mult, opts || {}); },
  bossInfo() {
    const b = world && world.boss;
    if (!b) return null;
    const mp = MAPS[world.idx];
    return { name: b.name, lvl: b.lvl, x: Math.round(b.x), face: b.face || 1, hp: Math.round(b.hp), maxHp: b.maxHp, atk: b.atk, def: b.defStat, speed: +b.speed.toFixed(3), power: bossPower(b),
      phase: b.phase || 1, enraged: !!b.enraged, desperate: !!b.desperate, moves: (b.def.moves || []).slice(), alive: !b.dead && b.state !== 'die', active: !!b.bossActive, ultPending: !!b.ultPending,
      action: b.action || null, actionT: +(b.actionT || 0).toFixed(2),
      summoned: !!b.summoned, battleT: +(b.battleT || 0).toFixed(2), chargePhase: b.chargePhase || 0, minions: bossMinionsAlive(),
      mechCd: { slam: +(b.moveCd && b.moveCd.slam || 0).toFixed(2), ring: +(b.moveCd && b.moveCd.ring || 0).toFixed(2), rain: +(b.moveCd && b.moveCd.rain || 0).toFixed(2) },
      recPower: recPowerOf(world.idx), baseRecPower: mp.recPower || 0, diff: curDiff().id, map: world.idx };
  },
  fxNow() {
    if (!world) return null;
    return { waves: world.waves.length, marks: world.marks.length, shots: world.shots.length, minions: bossMinionsAlive(),
      waveList: world.waves.map((wv) => ({ x: Math.round(wv.x), dir: wv.dir, travel: Math.round(wv.travel), dmg: +wv.dmg.toFixed(1), hit: !!wv.hit })),
      markList: world.marks.map((mk) => ({ x: Math.round(mk.x), r: mk.r, t: +mk.t.toFixed(2), delay: mk.delay, dur: mk.dur, done: !!mk.done, color: mk.color, fx: mk.fx || null })),
      enemyShots: world.shots.filter((s) => s.owner === 'enemy').length,
      shotList: world.shots.filter((s) => s.owner === 'enemy').map((s) => ({ x: Math.round(s.x), y: Math.round(s.y), vx: +s.vx.toFixed(2), vy: +s.vy.toFixed(2), dmg: +s.dmg.toFixed(2), fx: s.fx || null, color: s.color })) };
  },
  addGold(n) { return addGold(n | 0); },
    addSp(n) { if (player) { player.sp = Math.max(0, (player.sp || 0) + (n | 0)); if (profile) profile.sp = player.sp; } },
  dropSp(n) { if (world && player) { for (let i = 0; i < (n || 1); i++) world.pickups.push({ kind: 'sp', x: player.x + 44 + i * 16, y: GROUND_Y - 46, vx: 0, vy: 0, val: 1, life: 30, t: 0 }); } },
  lootCounts() { const c = { exp: 0, gold: 0, heal: 0, equip: 0, sp: 0 }; if (world) for (const pk of world.pickups) { if (c[pk.kind] != null) c[pk.kind]++; } return c; },
  skillInfo() {
    if (!player) return null;
    const p = player;
    const brief = (sk) => ({ name: sk.name, kind: sk.kind, cd: sk.cd == null ? null : +(+sk.cd).toFixed(3), mult: sk.mult == null ? null : +(+sk.mult).toFixed(3), radius: sk.radius == null ? null : sk.radius, count: sk.count == null ? null : sk.count,
      heal: sk.heal == null ? null : +(+sk.heal).toFixed(3), invuln: sk.invuln == null ? null : +(+sk.invuln).toFixed(3), lifesteal: sk.lifesteal == null ? null : +(+sk.lifesteal).toFixed(3), healFrac: sk.healFrac == null ? null : +(+sk.healFrac).toFixed(3),
      buffAtk: sk.buffAtk == null ? null : +(+sk.buffAtk).toFixed(3), buffDur: sk.buffDur == null ? null : +(+sk.buffDur).toFixed(2), dur: sk.dur == null ? null : +(+sk.dur).toFixed(2), tick: sk.tick == null ? null : +(+sk.tick).toFixed(3) });
    const inv = totalInvested(p);
    return { cls: p.cls, sp: p.sp || 0, skills: { atk: skillLv(p, 'atk'), s1: skillLv(p, 's1'), s2: skillLv(p, 's2') }, atkMul: +basicAtkMul(p).toFixed(3), atkInterval: +basicAtkInterval(p).toFixed(3),
      atkCd: +p.atkCd.toFixed(3), skillCd: [+(+p.skillCd[0]).toFixed(3), +(+p.skillCd[1]).toFixed(3)], buffT: +(p.buffT || 0).toFixed(2), buffAtk: +(p.buffAtk || 0).toFixed(3),
      s1: brief(effSkill(p, 0)), s2: brief(effSkill(p, 1)), spent: inv, resetCost: resetCost(p), resetRefund: inv, charges: [0, 1].map((i) => nextSkillCost(skillLv(p, i === 0 ? 's1' : 's2'))), atkCost: nextSkillCost(skillLv(p, 'atk')) };
  },
  mobList() { return world ? world.mobs.map((m) => ({ fx: m.def.fx || null, orbFx: m.def.orbFx || null, t: m.type, x: Math.round(m.x), y: Math.round(m.y), l: m.lvl, p: m.plat ? 1 : 0, hp: Math.round(m.hp), maxHp: m.maxHp, atk: m.atk, def: m.defStat, spd: +m.speed.toFixed(3), wu: +m.windup.toFixed(3), rc: +m.recover.toFixed(3), gold: m.gold.slice(), exp: m.exp, st: m.state, dead: m.dead, ag: m.aggroed, agR: m.aggroR, agY: m.aggroY, home: Math.round(m.homeX), al: +m.alertT.toFixed(2), boss: !!m.boss, act: !!m.bossActive, minion: !!m.minion })) : []; },
  pickupList() { return world ? world.pickups.map((pk) => ({ kind: pk.kind, val: pk.val || 0, plat: !!pk.plat, slot: pk.item ? pk.item.slot : null, ilvl: pk.item ? pk.item.ilvl : 0, rarity: pk.item ? pk.item.rarity : -1 })) : []; },
  slotList() { return world ? world.slots.map((s) => ({ x: Math.round(s.x), t: s.type, plat: !!s.plat, mob: !!(s.mob && !s.mob.dead), rt: +s.respawnT.toFixed(2), outT: +s.outT.toFixed(2), inView: slotInView(s) })) : []; },
  dbg() {
    const b = world && world.boss, p = player;
    return { gt: gt, camX: camX, shake: shake, tf: world ? world.time : -1, time: world ? world.time : -1,
      p: p ? { x: p.x, y: p.y, vx: p.vx, vy: p.vy, hp: p.hp, state: p.state, dashT: p.dashT, atkCd: p.atkCd, stateT: p.stateT, onGround: p.onGround, dropT: p.dropT, face: p.face, potCd: p.potionCd, slowT: p.slowT, freezeT: p.freezeT, freezeImmT: p.freezeImmT, burnT: p.burnT, poisonStacks: p.poisonStacks } : null,
      b: b ? { x: b.x, y: b.y, vx: b.vx, vy: b.vy, hp: b.hp, state: b.state, action: b.action, actionT: b.actionT, face: b.face, meleeCd: b.meleeCd, castCd: b.castCd, chargeCd: b.chargeCd, cdMul: b.cdMul, animT: b.animT, dispH: b.dispH, h: b.h, w: b.w } : null,
      shots: world ? world.shots.length : 0, particles: world ? world.particles.length : 0 };
  },
};

boot();
})();
