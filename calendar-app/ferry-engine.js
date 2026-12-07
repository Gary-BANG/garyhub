var __defProp = Object.defineProperty;
var __getOwnPropDesc = Object.getOwnPropertyDescriptor;
var __getOwnPropNames = Object.getOwnPropertyNames;
var __hasOwnProp = Object.prototype.hasOwnProperty;
var __export = (target, all) => {
  for (var name in all)
    __defProp(target, name, { get: all[name], enumerable: true });
};
var __copyProps = (to, from, except, desc) => {
  if (from && typeof from === "object" || typeof from === "function") {
    for (let key of __getOwnPropNames(from))
      if (!__hasOwnProp.call(to, key) && key !== except)
        __defProp(to, key, { get: () => from[key], enumerable: !(desc = __getOwnPropDesc(from, key)) || desc.enumerable });
  }
  return to;
};
var __toCommonJS = (mod) => __copyProps(__defProp({}, "__esModule", { value: true }), mod);

// src/authority.ts
var authority_exports = {};
__export(authority_exports, {
  applyKeys: () => applyKeys,
  frame: () => frame,
  levelOf: () => levelOf,
  manaCost: () => manaCost,
  run: () => run,
  saleValue: () => saleValue,
  saved: () => saved,
  statBlock: () => statBlock,
  templates: () => templates
});
module.exports = __toCommonJS(authority_exports);

// src/skills.ts
var cooldowns = [1.2, 2, 2.8, 4.5];
var costs = [
  [[18, 24], [20, 26], [30, 35], [60, 75]],
  [[16, 24], [18, 24], [26, 30], [58, 72]],
  [[24, 30], [24, 32], [35, 45], [80, 100]],
  [[16, 20], [20, 32], [20, 28], [65, 80]]
];
function enhanced(level, slot) {
  return slot > 0 && level >= [0, 60, 70, 80, 100][slot];
}
function manaCost(style, slot, level) {
  return slot ? costs[style][slot - 1][Number(enhanced(level, slot))] : 0;
}
function rewardHit(p) {
  p.mp = Math.min(p.maxMp, p.mp + 1);
}

// src/martial.ts
function martialPlan(slot, up, rate) {
  const keys2 = [];
  const beats = [];
  const key = (t, p, x = 0, z = 0, dir = 1) => keys2.push({ t, p, x: x * 58, z: z * 58, dir });
  const hit = (t, move, power) => beats.push({ t, move, power });
  key(0, 1);
  let end = 0;
  if (slot === 1) {
    key(0.12, 2);
    hit(0.14, "jab", 1.55);
    key(0.22, 1);
    key(0.29, 3);
    hit(0.31, "jab", 1.75);
    key(0.42, 8);
    key(0.52, 11);
    hit(0.54, "sweep", 1.8);
    end = 0.84;
    if (up) for (let j = 0; j < 4; j++) {
      const t = 0.72 + j * 0.113;
      key(t - 0.045, 5);
      key(t, j % 2 ? 7 : 3);
      hit(t, "follow", 1.6);
      end = t + 0.22;
    }
  } else if (slot === 2) {
    key(0.1, 1);
    key(0.19, 12);
    hit(0.2, "upper", 1.45);
    key(0.31, 8);
    key(0.43, 9);
    hit(0.44, "side", 2.05);
    end = 0.76;
    if (up) {
      key(0.5, 8, 0.1, 0.1);
      key(0.66, 13, 1.05, 1.75);
      key(0.73, 13, 1.45, 1.7);
      key(0.83, 14, 1.6, 0);
      hit(0.84, "hammer", 3.5);
      key(1.04, 14, 1.6);
      end = 1.17;
    }
  } else if (slot === 3) {
    key(0.07, 8, 0.08);
    key(0.18, 9, 0.45);
    hit(0.19, "whip", 1.45);
    key(0.28, 8, 0.67);
    key(0.39, 10, 1);
    hit(0.4, "whip", 1.55);
    key(0.49, 8, 1.16);
    key(0.59, 11, 1.5);
    hit(0.6, "driveSweep", 1.65);
    end = 0.86;
    if (up) {
      key(0.72, 8, 1.5);
      key(0.85, 9, 1.5);
      hit(0.86, "pushKick", 2.4);
      end = 1.16;
    }
  } else {
    key(0.04, 15);
    for (let j = 0; j < 10; j++) {
      const t = 0.14 + j * 0.092;
      key(t, j % 3 === 0 ? 4 : j % 2 ? 7 : 3, 0, 0, j % 2 ? -1 : 1);
      hit(t, "flurry", 1.55);
    }
    const release = 1.03;
    key(release, up ? 15 : 0);
    if (up) {
      const punch = release + 0.8 * rate;
      key(punch, 7);
      hit(punch, "giant", 2.55);
      end = punch + 0.34;
    } else end = 1.18;
  }
  key(end, 0, slot === 3 ? 1.5 : slot === 2 && up ? 1.6 : 0);
  keys2.forEach((k) => k.t /= rate);
  beats.forEach((b) => b.t /= rate);
  return { keys: keys2, beats, origin: 0, fx: [], duration: end / rate };
}

// src/choreography.ts
var choreography = [[{ "name": "\u5F26\u6708\u62D4\u5200", "origin": 292, "keys": [{ "t": -1, "p": 0, "x": 0, "z": 0, "dir": 1, "ang": 0 }, { "t": 0, "p": 1, "x": 0, "z": 0, "dir": 1, "ang": 0 }, { "t": 0.12, "p": 1, "x": -8, "z": -6, "dir": 1, "ang": 0 }, { "t": 0.2, "p": 3, "x": 18, "z": 0, "dir": 1, "ang": 0 }, { "t": 0.31, "p": 4, "x": 27, "z": 4, "dir": 1, "ang": 0 }, { "t": 0.58, "p": 0, "x": 27, "z": 0, "dir": 1, "ang": 0 }], "fx": [{ "t": 0.15, "len": 0.44, "k": "moon", "x": 292, "y": 308, "w": 174, "h": 59.74 }] }, { "name": "\u5F26\u6708\u62D4\u5200", "origin": 292, "keys": [{ "t": -1, "p": 0, "x": 0, "z": 0, "dir": 1, "ang": 0 }, { "t": 0, "p": 1, "x": 0, "z": 0, "dir": 1, "ang": 0 }, { "t": 0.12, "p": 1, "x": -8, "z": -6, "dir": 1, "ang": 0 }, { "t": 0.2, "p": 3, "x": 18, "z": 0, "dir": 1, "ang": 0 }, { "t": 0.31, "p": 4, "x": 27, "z": 18, "dir": 1, "ang": 0 }, { "t": 0.46, "p": 5, "x": 72, "z": 72, "dir": 1, "ang": 0 }, { "t": 0.62, "p": 6, "x": 95, "z": 102, "dir": 1, "ang": 0 }, { "t": 0.77, "p": 7, "x": 120, "z": 4, "dir": 1, "ang": 0 }, { "t": 0.91, "p": 7, "x": 121, "z": 0, "dir": 1, "ang": 0 }, { "t": 1.12, "p": 0, "x": 120, "z": 0, "dir": 1, "ang": 0 }], "fx": [{ "t": 0.15, "len": 0.44, "k": "moon", "x": 292, "y": 308, "w": 174, "h": 113.1 }, { "t": 0.65, "len": 0.37, "k": "downmoon", "x": 376.1, "y": 308, "w": 168.2, "h": 113.1 }] }], [{ "name": "\u7A7F\u6F6E\u56DE\u950B", "origin": 180, "keys": [{ "t": -1, "p": 0, "x": 0, "z": 0, "dir": 1, "ang": 0 }, { "t": 0, "p": 1, "x": 0, "z": 0, "dir": 1, "ang": 0 }, { "t": 0.12, "p": 2, "x": -7, "z": 0, "dir": 1, "ang": 0 }, { "t": 0.18, "p": 3, "x": 0, "z": 0, "dir": 1, "ang": 0 }, { "t": 0.48, "p": 3, "x": 261, "z": 0, "dir": 1, "ang": 0 }, { "t": 0.56, "p": 6, "x": 261, "z": 0, "dir": -1, "ang": 0 }, { "t": 0.7, "p": 3, "x": 261, "z": 0, "dir": -1, "ang": 0 }, { "t": 0.91, "p": 7, "x": 261, "z": 0, "dir": -1, "ang": 0 }, { "t": 1.04, "p": 0, "x": 261, "z": 0, "dir": -1, "ang": 0 }], "fx": [{ "t": 0.17, "len": 0.32, "k": "thrustline", "x": 180, "end": 441, "y": 266 }, { "t": 0.62, "len": 0.3, "k": "backsweep", "x": 441, "w": 104.4 }] }, { "name": "\u7A7F\u6F6E\u56DE\u950B", "origin": 180, "keys": [{ "t": -1, "p": 0, "x": 0, "z": 0, "dir": 1, "ang": 0 }, { "t": 0, "p": 1, "x": 0, "z": 0, "dir": 1, "ang": 0 }, { "t": 0.12, "p": 2, "x": -7, "z": 0, "dir": 1, "ang": 0 }, { "t": 0.18, "p": 3, "x": 0, "z": 0, "dir": 1, "ang": 0 }, { "t": 0.48, "p": 3, "x": 348, "z": 0, "dir": 1, "ang": 0 }, { "t": 0.56, "p": 6, "x": 348, "z": 0, "dir": -1, "ang": 0 }, { "t": 0.7, "p": 3, "x": 348, "z": 0, "dir": -1, "ang": 0 }, { "t": 0.91, "p": 7, "x": 348, "z": 0, "dir": -1, "ang": 0 }, { "t": 1.04, "p": 0, "x": 348, "z": 0, "dir": -1, "ang": 0 }], "fx": [{ "t": 0.17, "len": 0.32, "k": "thrustline", "x": 180, "end": 528, "y": 266 }, { "t": 0.62, "len": 0.3, "k": "backsweep", "x": 528, "w": 139.20000000000002 }] }], [{ "name": "\u7EEF\u75D5\u8FDE\u523A", "origin": 310, "keys": [{ "t": -1, "p": 0, "x": 0, "z": 0, "dir": 1, "ang": 0 }, { "t": 0, "p": 1, "x": 0, "z": 0, "dir": 1, "ang": 0 }, { "t": 0.11499999999999999, "p": 1, "x": 0, "z": 0, "dir": 1, "ang": 0 }, { "t": 0.18, "p": 3, "x": 11, "z": 0, "dir": 1, "ang": 0 }, { "t": 0.285, "p": 2, "x": 6, "z": 0, "dir": 1, "ang": 0 }, { "t": 0.35, "p": 3, "x": 17, "z": 0, "dir": 1, "ang": 0 }, { "t": 0.455, "p": 1, "x": 12, "z": 0, "dir": 1, "ang": 0 }, { "t": 0.52, "p": 3, "x": 23, "z": 0, "dir": 1, "ang": 0 }, { "t": 0.635, "p": 2, "x": 18, "z": 0, "dir": 1, "ang": 0 }, { "t": 0.7, "p": 3, "x": 29, "z": 0, "dir": 1, "ang": 0 }, { "t": 0.7999999999999999, "p": 7, "x": 20, "z": 0, "dir": 1, "ang": 0 }, { "t": 1.02, "p": 0, "x": 20, "z": 0, "dir": 1, "ang": 0 }], "fx": [{ "t": 0.15, "len": 0.12, "k": "stab", "x": 325, "y": 261, "w": 98.6 }, { "t": 0.31999999999999995, "len": 0.12, "k": "stab", "x": 325, "y": 268, "w": 98.6 }, { "t": 0.49, "len": 0.12, "k": "stab", "x": 325, "y": 261, "w": 98.6 }, { "t": 0.6699999999999999, "len": 0.12, "k": "stab", "x": 325, "y": 268, "w": 98.6 }] }, { "name": "\u7EEF\u75D5\u8FDE\u523A", "origin": 310, "keys": [{ "t": -1, "p": 0, "x": 0, "z": 0, "dir": 1, "ang": 0 }, { "t": 0, "p": 1, "x": 0, "z": 0, "dir": 1, "ang": 0 }, { "t": 0.11499999999999999, "p": 1, "x": 0, "z": 0, "dir": 1, "ang": 0 }, { "t": 0.18, "p": 3, "x": 11, "z": 0, "dir": 1, "ang": 0 }, { "t": 0.285, "p": 2, "x": 6, "z": 0, "dir": 1, "ang": 0 }, { "t": 0.35, "p": 3, "x": 17, "z": 0, "dir": 1, "ang": 0 }, { "t": 0.455, "p": 1, "x": 12, "z": 0, "dir": 1, "ang": 0 }, { "t": 0.52, "p": 3, "x": 23, "z": 0, "dir": 1, "ang": 0 }, { "t": 0.635, "p": 2, "x": 18, "z": 0, "dir": 1, "ang": 0 }, { "t": 0.7, "p": 3, "x": 29, "z": 0, "dir": 1, "ang": 0 }, { "t": 0.845, "p": 1, "x": 24, "z": 0, "dir": 1, "ang": 0 }, { "t": 0.91, "p": 3, "x": 35, "z": 0, "dir": 1, "ang": 0 }, { "t": 1.01, "p": 7, "x": 20, "z": 0, "dir": 1, "ang": 0 }, { "t": 1.23, "p": 0, "x": 20, "z": 0, "dir": 1, "ang": 0 }], "fx": [{ "t": 0.15, "len": 0.12, "k": "stab", "x": 325, "y": 261, "w": 133.39999999999998 }, { "t": 0.31999999999999995, "len": 0.12, "k": "stab", "x": 325, "y": 268, "w": 133.39999999999998 }, { "t": 0.49, "len": 0.12, "k": "stab", "x": 325, "y": 261, "w": 133.39999999999998 }, { "t": 0.6699999999999999, "len": 0.12, "k": "stab", "x": 325, "y": 268, "w": 133.39999999999998 }, { "t": 0.88, "len": 0.12, "k": "stab", "x": 325, "y": 261, "w": 133.39999999999998 }] }], [{ "name": "\u4E5D\u9704\u5F52\u5203", "origin": 460, "keys": [{ "t": -1, "p": 0, "x": 0, "z": 0, "dir": 1, "ang": 0 }, { "t": 0, "p": 6, "x": 0, "z": 0, "dir": 1, "ang": 0 }, { "t": 0.18, "p": 3, "x": -3, "z": 0, "dir": 1, "ang": 0 }, { "t": 0.275, "p": 4, "x": 3, "z": 9, "dir": 1, "ang": 0 }, { "t": 0.37, "p": 7, "x": -3, "z": 0, "dir": -1, "ang": 0 }, { "t": 0.465, "p": 6, "x": 3, "z": 0, "dir": 1, "ang": 0 }, { "t": 0.56, "p": 3, "x": -3, "z": 9, "dir": 1, "ang": 0 }, { "t": 0.655, "p": 4, "x": 3, "z": 0, "dir": -1, "ang": 0 }, { "t": 0.75, "p": 7, "x": -3, "z": 0, "dir": 1, "ang": 0 }, { "t": 0.845, "p": 6, "x": 3, "z": 9, "dir": 1, "ang": 0 }, { "t": 0.94, "p": 3, "x": -3, "z": 0, "dir": -1, "ang": 0 }, { "t": 1.12, "p": 7, "x": 0, "z": 0, "dir": 1, "ang": 0 }, { "t": 1.39, "p": 0, "x": 0, "z": 0, "dir": 1, "ang": 0 }], "fx": [{ "t": 0.145, "len": 0.25, "k": "ninearc", "j": 0, "x": 460 }, { "t": 0.24000000000000002, "len": 0.25, "k": "ninearc", "j": 1, "x": 460 }, { "t": 0.33499999999999996, "len": 0.25, "k": "ninearc", "j": 2, "x": 460 }, { "t": 0.43000000000000005, "len": 0.25, "k": "ninearc", "j": 3, "x": 460 }, { "t": 0.525, "len": 0.25, "k": "ninearc", "j": 4, "x": 460 }, { "t": 0.62, "len": 0.25, "k": "ninearc", "j": 5, "x": 460 }, { "t": 0.715, "len": 0.25, "k": "ninearc", "j": 6, "x": 460 }, { "t": 0.8099999999999999, "len": 0.25, "k": "ninearc", "j": 7, "x": 460 }, { "t": 0.9049999999999999, "len": 0.25, "k": "ninearc", "j": 8, "x": 460 }, { "t": 1.08, "len": 0.37, "k": "scatter", "x": 460 }] }, { "name": "\u4E5D\u9704\u5F52\u5203", "origin": 460, "keys": [{ "t": -1, "p": 0, "x": 0, "z": 0, "dir": 1, "ang": 0 }, { "t": 0, "p": 6, "x": 0, "z": 0, "dir": 1, "ang": 0 }, { "t": 0.18, "p": 3, "x": -3, "z": 0, "dir": 1, "ang": 0 }, { "t": 0.275, "p": 4, "x": 3, "z": 9, "dir": 1, "ang": 0 }, { "t": 0.37, "p": 7, "x": -3, "z": 0, "dir": -1, "ang": 0 }, { "t": 0.465, "p": 6, "x": 3, "z": 0, "dir": 1, "ang": 0 }, { "t": 0.56, "p": 3, "x": -3, "z": 9, "dir": 1, "ang": 0 }, { "t": 0.655, "p": 4, "x": 3, "z": 0, "dir": -1, "ang": 0 }, { "t": 0.75, "p": 7, "x": -3, "z": 0, "dir": 1, "ang": 0 }, { "t": 0.845, "p": 6, "x": 3, "z": 9, "dir": 1, "ang": 0 }, { "t": 0.94, "p": 3, "x": -3, "z": 0, "dir": -1, "ang": 0 }, { "t": 1.12, "p": 7, "x": 0, "z": 0, "dir": 1, "ang": 0 }, { "t": 1.39, "p": 0, "x": 0, "z": 0, "dir": 1, "ang": 0 }, { "t": 1.67, "p": 6, "x": 0, "z": 0, "dir": 1, "ang": 0 }, { "t": 2.21, "p": 7, "x": 10, "z": 0, "dir": 1, "ang": 0 }, { "t": 2.54, "p": 0, "x": 10, "z": 0, "dir": 1, "ang": 0 }], "fx": [{ "t": 0.145, "len": 0.25, "k": "ninearc", "j": 0, "x": 460 }, { "t": 0.24000000000000002, "len": 0.25, "k": "ninearc", "j": 1, "x": 460 }, { "t": 0.33499999999999996, "len": 0.25, "k": "ninearc", "j": 2, "x": 460 }, { "t": 0.43000000000000005, "len": 0.25, "k": "ninearc", "j": 3, "x": 460 }, { "t": 0.525, "len": 0.25, "k": "ninearc", "j": 4, "x": 460 }, { "t": 0.62, "len": 0.25, "k": "ninearc", "j": 5, "x": 460 }, { "t": 0.715, "len": 0.25, "k": "ninearc", "j": 6, "x": 460 }, { "t": 0.8099999999999999, "len": 0.25, "k": "ninearc", "j": 7, "x": 460 }, { "t": 0.9049999999999999, "len": 0.25, "k": "ninearc", "j": 8, "x": 460 }, { "t": 1.08, "len": 0.37, "k": "scatter", "x": 460 }, { "t": 1.45, "len": 0.62, "k": "collect", "x": 460 }, { "t": 1.93, "len": 0.62, "k": "skyblade", "x": 460 }] }], [{ "name": "\u56DE\u6F9C\u8F6E\u65A9", "origin": 322, "keys": [{ "t": -1, "p": 0, "x": 0, "z": 0, "dir": 1, "ang": 0 }, { "t": 0, "p": 2, "x": 0, "z": 0, "dir": 1, "ang": 0 }, { "t": 0.15, "p": 8, "x": 0, "z": 0, "dir": 1, "ang": 0 }, { "t": 0.22, "p": 9, "x": 3.19, "z": 2, "dir": 1, "ang": 0 }, { "t": 0.29000000000000004, "p": 10, "x": 6.38, "z": 24492935982947064e-32, "dir": 1, "ang": 0 }, { "t": 0.36, "p": 11, "x": 9.57, "z": -2, "dir": 1, "ang": 0 }, { "t": 0.43000000000000005, "p": 8, "x": 12.76, "z": 0, "dir": 1, "ang": 0 }, { "t": 0.5, "p": 9, "x": 15.95, "z": 2, "dir": 1, "ang": 0 }, { "t": 0.5700000000000001, "p": 10, "x": 19.14, "z": 24492935982947064e-32, "dir": 1, "ang": 0 }, { "t": 0.6400000000000001, "p": 11, "x": 22.330000000000002, "z": -2, "dir": 1, "ang": 0 }, { "t": 0.7100000000000001, "p": 8, "x": 25.52, "z": 0, "dir": 1, "ang": 0 }, { "t": 0.78, "p": 9, "x": 28.71, "z": 2, "dir": 1, "ang": 0 }, { "t": 0.8500000000000001, "p": 10, "x": 31.9, "z": 24492935982947064e-32, "dir": 1, "ang": 0 }, { "t": 0.9200000000000002, "p": 11, "x": 35.09, "z": -2, "dir": 1, "ang": 0 }, { "t": 0.9900000000000001, "p": 3, "x": 38.28, "z": -6, "dir": 1, "ang": 0 }, { "t": 1.4300000000000002, "p": 0, "x": 38.28, "z": 0, "dir": 1, "ang": 0 }], "fx": [{ "t": 0.15, "len": 0.28, "k": "spin", "x": 322, "r": 95.69999999999999, "j": 0 }, { "t": 0.43000000000000005, "len": 0.28, "k": "spin", "x": 334.76, "r": 95.69999999999999, "j": 1 }, { "t": 0.7100000000000001, "len": 0.28, "k": "spin", "x": 347.52, "r": 95.69999999999999, "j": 2 }] }, { "name": "\u56DE\u6F9C\u8F6E\u65A9", "origin": 322, "keys": [{ "t": -1, "p": 0, "x": 0, "z": 0, "dir": 1, "ang": 0 }, { "t": 0, "p": 2, "x": 0, "z": 0, "dir": 1, "ang": 0 }, { "t": 0.15, "p": 8, "x": 0, "z": 0, "dir": 1, "ang": 0 }, { "t": 0.22, "p": 9, "x": 3.19, "z": 2, "dir": 1, "ang": 0 }, { "t": 0.29000000000000004, "p": 10, "x": 6.38, "z": 24492935982947064e-32, "dir": 1, "ang": 0 }, { "t": 0.36, "p": 11, "x": 9.57, "z": -2, "dir": 1, "ang": 0 }, { "t": 0.43000000000000005, "p": 8, "x": 12.76, "z": 0, "dir": 1, "ang": 0 }, { "t": 0.5, "p": 9, "x": 15.95, "z": 2, "dir": 1, "ang": 0 }, { "t": 0.5700000000000001, "p": 10, "x": 19.14, "z": 24492935982947064e-32, "dir": 1, "ang": 0 }, { "t": 0.6400000000000001, "p": 11, "x": 22.330000000000002, "z": -2, "dir": 1, "ang": 0 }, { "t": 0.7100000000000001, "p": 8, "x": 25.52, "z": 0, "dir": 1, "ang": 0 }, { "t": 0.78, "p": 9, "x": 28.71, "z": 2, "dir": 1, "ang": 0 }, { "t": 0.8500000000000001, "p": 10, "x": 31.9, "z": 24492935982947064e-32, "dir": 1, "ang": 0 }, { "t": 0.9200000000000002, "p": 11, "x": 35.09, "z": -2, "dir": 1, "ang": 0 }, { "t": 0.9900000000000001, "p": 8, "x": 38.28, "z": 0, "dir": 1, "ang": 0 }, { "t": 1.06, "p": 9, "x": 41.47, "z": 2, "dir": 1, "ang": 0 }, { "t": 1.1300000000000001, "p": 10, "x": 44.660000000000004, "z": 24492935982947064e-32, "dir": 1, "ang": 0 }, { "t": 1.2000000000000002, "p": 11, "x": 47.85, "z": -2, "dir": 1, "ang": 0 }, { "t": 1.27, "p": 8, "x": 51.04, "z": 0, "dir": 1, "ang": 0 }, { "t": 1.34, "p": 9, "x": 54.23, "z": 2, "dir": 1, "ang": 0 }, { "t": 1.4100000000000001, "p": 10, "x": 57.42, "z": 24492935982947064e-32, "dir": 1, "ang": 0 }, { "t": 1.48, "p": 11, "x": 60.61, "z": -2, "dir": 1, "ang": 0 }, { "t": 1.55, "p": 3, "x": 63.8, "z": -6, "dir": 1, "ang": 0 }, { "t": 2.0300000000000002, "p": 0, "x": 63.8, "z": 0, "dir": 1, "ang": 0 }], "fx": [{ "t": 0.15, "len": 0.28, "k": "spin", "x": 322, "r": 124.69999999999999, "j": 0 }, { "t": 0.43000000000000005, "len": 0.28, "k": "spin", "x": 334.76, "r": 124.69999999999999, "j": 1 }, { "t": 0.7100000000000001, "len": 0.28, "k": "spin", "x": 347.52, "r": 124.69999999999999, "j": 2 }, { "t": 0.9900000000000001, "len": 0.28, "k": "spin", "x": 360.28, "r": 124.69999999999999, "j": 3 }, { "t": 1.27, "len": 0.28, "k": "spin", "x": 373.04, "r": 124.69999999999999, "j": 4 }] }], [{ "name": "\u94C1\u58C1\u51B2\u9635", "origin": 220, "keys": [{ "t": -1, "p": 0, "x": 0, "z": 0, "dir": 1, "ang": 0 }, { "t": 0, "p": 12, "x": 0, "z": 0, "dir": 1, "ang": 0 }, { "t": 0.19, "p": 12, "x": 0, "z": -3, "dir": 1, "ang": 0 }, { "t": 0.26, "p": 13, "x": 0, "z": 0, "dir": 1, "ang": 0 }, { "t": 0.76, "p": 13, "x": 232, "z": 0, "dir": 1, "ang": 0 }, { "t": 0.77, "p": 12, "x": 232, "z": -4, "dir": 1, "ang": 0 }, { "t": 1.17, "p": 0, "x": 232, "z": 0, "dir": 1, "ang": 0 }], "fx": [{ "t": 0.25, "len": 0.52, "k": "charge", "x": 220, "w": 232 }] }, { "name": "\u94C1\u58C1\u51B2\u9635", "origin": 220, "keys": [{ "t": -1, "p": 0, "x": 0, "z": 0, "dir": 1, "ang": 0 }, { "t": 0, "p": 12, "x": 0, "z": 0, "dir": 1, "ang": 0 }, { "t": 0.19, "p": 12, "x": 0, "z": -3, "dir": 1, "ang": 0 }, { "t": 0.26, "p": 13, "x": 0, "z": 0, "dir": 1, "ang": 0 }, { "t": 0.76, "p": 13, "x": 232, "z": 0, "dir": 1, "ang": 0 }, { "t": 0.77, "p": 12, "x": 232, "z": -4, "dir": 1, "ang": 0 }, { "t": 1.17, "p": 0, "x": 232, "z": 0, "dir": 1, "ang": 0 }], "fx": [{ "t": 0.25, "len": 0.52, "k": "charge", "x": 220, "w": 232 }] }], [{ "name": "\u6380\u5824\u65AD\u5C42", "origin": 230, "keys": [{ "t": -1, "p": 0, "x": 0, "z": 0, "dir": 1, "ang": 0 }, { "t": 0, "p": 2, "x": 0, "z": 0, "dir": 1, "ang": 0 }, { "t": 0.16, "p": 3, "x": 12, "z": -6, "dir": 1, "ang": 0 }, { "t": 0.3, "p": 6, "x": 18, "z": 4, "dir": 1, "ang": 0 }, { "t": 0.62, "p": 6, "x": 18, "z": 0, "dir": 1, "ang": 0 }, { "t": 0.83, "p": 0, "x": 18, "z": 0, "dir": 1, "ang": 0 }], "fx": [{ "t": 0.29, "len": 0.65, "k": "ridge", "x": 317, "w": 63.800000000000004, "h": 40.599999999999994 }, { "t": 0.42, "len": 0.65, "k": "ridge", "x": 386.6, "w": 63.800000000000004, "h": 49.3 }, { "t": 0.55, "len": 0.65, "k": "ridge", "x": 456.2, "w": 63.800000000000004, "h": 58 }] }, { "name": "\u6380\u5824\u65AD\u5C42", "origin": 230, "keys": [{ "t": -1, "p": 0, "x": 0, "z": 0, "dir": 1, "ang": 0 }, { "t": 0, "p": 2, "x": 0, "z": 0, "dir": 1, "ang": 0 }, { "t": 0.16, "p": 3, "x": 12, "z": -6, "dir": 1, "ang": 0 }, { "t": 0.3, "p": 6, "x": 18, "z": 4, "dir": 1, "ang": 0 }, { "t": 0.62, "p": 6, "x": 18, "z": 0, "dir": 1, "ang": 0 }, { "t": 0.83, "p": 0, "x": 18, "z": 0, "dir": 1, "ang": 0 }], "fx": [{ "t": 0.29, "len": 0.65, "k": "ridge", "x": 317, "w": 63.800000000000004, "h": 40.599999999999994 }, { "t": 0.42, "len": 0.65, "k": "ridge", "x": 386.6, "w": 63.800000000000004, "h": 49.3 }, { "t": 0.55, "len": 0.65, "k": "ridge", "x": 456.2, "w": 63.800000000000004, "h": 58 }, { "t": 0.6799999999999999, "len": 0.65, "k": "ridge", "x": 525.8, "w": 63.800000000000004, "h": 66.69999999999999 }] }], [{ "name": "\u5343\u5D82\u5760", "origin": 440, "keys": [{ "t": -1, "p": 0, "x": 0, "z": 0, "dir": 1, "ang": 0 }, { "t": 0, "p": 14, "x": 0, "z": 0, "dir": 1, "ang": 0 }, { "t": 0.16, "p": 14, "x": 0, "z": 6, "dir": 1, "ang": 0 }, { "t": 0.3, "p": 15, "x": 0, "z": -8, "dir": 1, "ang": 0 }, { "t": 0.54, "p": 15, "x": 0, "z": 0, "dir": 1, "ang": 0 }, { "t": 0.9, "p": 0, "x": 0, "z": 0, "dir": 1, "ang": 0 }], "fx": [{ "t": 0.32, "len": 0.69, "k": "ridge", "x": 411, "w": 56.839999999999996, "h": 78.30000000000001, "big": true }, { "t": 0.32, "len": 0.69, "k": "ridge", "x": 353, "w": 56.839999999999996, "h": 70.76, "big": true }, { "t": 0.32, "len": 0.69, "k": "ridge", "x": 295, "w": 56.839999999999996, "h": 63.220000000000006, "big": true }, { "t": 0.32, "len": 0.69, "k": "ridge", "x": 237, "w": 56.839999999999996, "h": 55.68000000000001, "big": true }, { "t": 0.32, "len": 0.69, "k": "ridge", "x": 469, "w": 56.839999999999996, "h": 78.30000000000001, "big": true }, { "t": 0.32, "len": 0.69, "k": "ridge", "x": 527, "w": 56.839999999999996, "h": 70.76, "big": true }, { "t": 0.32, "len": 0.69, "k": "ridge", "x": 585, "w": 56.839999999999996, "h": 63.220000000000006, "big": true }, { "t": 0.32, "len": 0.69, "k": "ridge", "x": 643, "w": 56.839999999999996, "h": 55.68000000000001, "big": true }, { "t": 0.38, "len": 0.72, "k": "stones", "x": 440, "r": 232, "count": 10 }] }, { "name": "\u5343\u5D82\u5760", "origin": 440, "keys": [{ "t": -1, "p": 0, "x": 0, "z": 0, "dir": 1, "ang": 0 }, { "t": 0, "p": 14, "x": 0, "z": 0, "dir": 1, "ang": 0 }, { "t": 0.16, "p": 14, "x": 0, "z": 6, "dir": 1, "ang": 0 }, { "t": 0.3, "p": 15, "x": 0, "z": -8, "dir": 1, "ang": 0 }, { "t": 0.54, "p": 15, "x": 0, "z": 0, "dir": 1, "ang": 0 }, { "t": 0.9, "p": 0, "x": 0, "z": 0, "dir": 1, "ang": 0 }, { "t": 1.64, "p": 2, "x": 0, "z": 0, "dir": 1, "ang": 0 }, { "t": 2.41, "p": 3, "x": 8, "z": -4, "dir": 1, "ang": 0 }, { "t": 2.82, "p": 0, "x": 8, "z": 0, "dir": 1, "ang": 0 }], "fx": [{ "t": 0.32, "len": 0.69, "k": "ridge", "x": 411, "w": 56.839999999999996, "h": 117.45, "big": true }, { "t": 0.378, "len": 0.69, "k": "ridge", "x": 353, "w": 56.839999999999996, "h": 106.14000000000001, "big": true }, { "t": 0.436, "len": 0.69, "k": "ridge", "x": 295, "w": 56.839999999999996, "h": 94.83000000000001, "big": true }, { "t": 0.494, "len": 0.69, "k": "ridge", "x": 237, "w": 56.839999999999996, "h": 83.52000000000001, "big": true }, { "t": 0.32, "len": 0.69, "k": "ridge", "x": 469, "w": 56.839999999999996, "h": 117.45, "big": true }, { "t": 0.378, "len": 0.69, "k": "ridge", "x": 527, "w": 56.839999999999996, "h": 106.14000000000001, "big": true }, { "t": 0.436, "len": 0.69, "k": "ridge", "x": 585, "w": 56.839999999999996, "h": 94.83000000000001, "big": true }, { "t": 0.494, "len": 0.69, "k": "ridge", "x": 643, "w": 56.839999999999996, "h": 83.52000000000001, "big": true }, { "t": 0.38, "len": 0.72, "k": "stones", "x": 440, "r": 232, "count": 20 }, { "t": 0.97, "len": 0.69, "k": "ridge", "x": 411, "w": 56.839999999999996, "h": 117.45, "big": true }, { "t": 1.028, "len": 0.69, "k": "ridge", "x": 353, "w": 56.839999999999996, "h": 106.14000000000001, "big": true }, { "t": 1.086, "len": 0.69, "k": "ridge", "x": 295, "w": 56.839999999999996, "h": 94.83000000000001, "big": true }, { "t": 1.144, "len": 0.69, "k": "ridge", "x": 237, "w": 56.839999999999996, "h": 83.52000000000001, "big": true }, { "t": 0.97, "len": 0.69, "k": "ridge", "x": 469, "w": 56.839999999999996, "h": 117.45, "big": true }, { "t": 1.028, "len": 0.69, "k": "ridge", "x": 527, "w": 56.839999999999996, "h": 106.14000000000001, "big": true }, { "t": 1.086, "len": 0.69, "k": "ridge", "x": 585, "w": 56.839999999999996, "h": 94.83000000000001, "big": true }, { "t": 1.144, "len": 0.69, "k": "ridge", "x": 643, "w": 56.839999999999996, "h": 83.52000000000001, "big": true }, { "t": 1.03, "len": 0.72, "k": "stones", "x": 440, "r": 232, "count": 20 }, { "t": 1.67, "len": 0.96, "k": "mountain", "x": 573.4 }] }], [{ "name": "\u6756\u5C3E\u8F7B\u53E9", "origin": 365, "keys": [{ "t": -1, "p": 0, "x": 0, "z": 0, "dir": 1, "ang": 0 }, { "t": 0, "p": 1, "x": 0, "z": 0, "dir": 1, "ang": 0 }, { "t": 0.15, "p": 2, "x": 13, "z": 0, "dir": 1, "ang": 0 }, { "t": 0.26, "p": 2, "x": 17, "z": 0, "dir": 1, "ang": 0 }, { "t": 0.43, "p": 7, "x": 3, "z": 0, "dir": 1, "ang": 0 }, { "t": 0.65, "p": 0, "x": 0, "z": 0, "dir": 1, "ang": 0 }], "fx": [] }, { "name": "\u6756\u5C3E\u8F7B\u53E9", "origin": 365, "keys": [{ "t": -1, "p": 0, "x": 0, "z": 0, "dir": 1, "ang": 0 }, { "t": 0, "p": 1, "x": 0, "z": 0, "dir": 1, "ang": 0 }, { "t": 0.15, "p": 2, "x": 13, "z": 0, "dir": 1, "ang": 0 }, { "t": 0.26, "p": 2, "x": 17, "z": 0, "dir": 1, "ang": 0 }, { "t": 0.43, "p": 7, "x": 3, "z": 0, "dir": 1, "ang": 0 }, { "t": 0.65, "p": 0, "x": 0, "z": 0, "dir": 1, "ang": 0 }], "fx": [] }], [{ "name": "\u6D41\u706B\u7834\u9635", "origin": 187, "keys": [{ "t": -1, "p": 0, "x": 0, "z": 0, "dir": 1, "ang": 0 }, { "t": 0, "p": 1, "x": 0, "z": 0, "dir": 1, "ang": 0 }, { "t": 0.18, "p": 2, "x": 10, "z": 0, "dir": 1, "ang": 0 }, { "t": 0.44, "p": 7, "x": 0, "z": 0, "dir": 1, "ang": 0 }, { "t": 0.61, "p": 0, "x": 0, "z": 0, "dir": 1, "ang": 0 }], "fx": [{ "t": 0.19, "len": 0.62, "k": "fireball", "x": 187, "w": 290 }, { "t": 0.81, "len": 0.44, "k": "fireboom", "x": 477, "r": 116 }] }, { "name": "\u6D41\u706B\u7834\u9635", "origin": 187, "keys": [{ "t": -1, "p": 0, "x": 0, "z": 0, "dir": 1, "ang": 0 }, { "t": 0, "p": 1, "x": 0, "z": 0, "dir": 1, "ang": 0 }, { "t": 0.18, "p": 2, "x": 10, "z": 0, "dir": 1, "ang": 0 }, { "t": 0.44, "p": 7, "x": 0, "z": 0, "dir": 1, "ang": 0 }, { "t": 0.61, "p": 0, "x": 0, "z": 0, "dir": 1, "ang": 0 }], "fx": [{ "t": 0.19, "len": 0.62, "k": "fireball", "x": 187, "w": 290 }, { "t": 0.81, "len": 0.44, "k": "fireboom", "x": 477, "r": 116 }] }], [{ "name": "\u7559\u971C\u79FB\u5F71", "origin": 352, "keys": [{ "t": -1, "p": 0, "x": 0, "z": 0, "dir": 1, "ang": 0 }, { "t": 0, "p": 1, "x": 0, "z": 0, "dir": 1, "ang": 0 }, { "t": 0.23, "p": 4, "x": 0, "z": 0, "dir": 1, "ang": 0 }, { "t": 0.33, "p": 4, "x": 0, "z": 0, "dir": 1, "ang": 0 }, { "t": 0.335, "p": 7, "x": 232, "z": 0, "dir": 1, "ang": 0 }, { "t": 0.66, "p": 7, "x": 232, "z": 0, "dir": 1, "ang": 0 }, { "t": 0.77, "p": 0, "x": 232, "z": 0, "dir": 1, "ang": 0 }], "fx": [{ "t": 0.31, "len": 0.22, "k": "blink", "x": 352, "end": 584 }, { "t": 0.34, "len": 0.6, "k": "prism", "x": 352, "r": 87 }] }, { "name": "\u7559\u971C\u79FB\u5F71", "origin": 352, "keys": [{ "t": -1, "p": 0, "x": 0, "z": 0, "dir": 1, "ang": 0 }, { "t": 0, "p": 1, "x": 0, "z": 0, "dir": 1, "ang": 0 }, { "t": 0.23, "p": 4, "x": 0, "z": 0, "dir": 1, "ang": 0 }, { "t": 0.33, "p": 4, "x": 0, "z": 0, "dir": 1, "ang": 0 }, { "t": 0.335, "p": 7, "x": 232, "z": 0, "dir": 1, "ang": 0 }, { "t": 0.66, "p": 7, "x": 232, "z": 0, "dir": 1, "ang": 0 }, { "t": 0.77, "p": 0, "x": 232, "z": 0, "dir": 1, "ang": 0 }], "fx": [{ "t": 0.31, "len": 0.22, "k": "blink", "x": 352, "end": 584 }, { "t": 0.34, "len": 0.6, "k": "prism", "x": 352, "r": 116 }] }], [{ "name": "\u7EC7\u7535\u8FDE\u679D", "origin": 100, "keys": [{ "t": -1, "p": 0, "x": 0, "z": 0, "dir": 1, "ang": 0 }, { "t": 0, "p": 1, "x": 0, "z": 0, "dir": 1, "ang": 0 }, { "t": 0.16, "p": 6, "x": 8, "z": 0, "dir": 1, "ang": 0 }, { "t": 0.32, "p": 2, "x": 9, "z": 0, "dir": 1, "ang": 0 }, { "t": 0.92, "p": 7, "x": 0, "z": 0, "dir": 1, "ang": 0 }, { "t": 1.14, "p": 0, "x": 0, "z": 0, "dir": 1, "ang": 0 }], "fx": [] }, { "name": "\u7EC7\u7535\u8FDE\u679D", "origin": 100, "keys": [{ "t": -1, "p": 0, "x": 0, "z": 0, "dir": 1, "ang": 0 }, { "t": 0, "p": 1, "x": 0, "z": 0, "dir": 1, "ang": 0 }, { "t": 0.16, "p": 6, "x": 8, "z": 0, "dir": 1, "ang": 0 }, { "t": 0.32, "p": 2, "x": 9, "z": 0, "dir": 1, "ang": 0 }, { "t": 0.36, "p": 1, "x": 0, "z": 0, "dir": 1, "ang": 0 }, { "t": 0.45, "p": 6, "x": 10, "z": 0, "dir": 1, "ang": 0 }, { "t": 0.92, "p": 7, "x": 0, "z": 0, "dir": 1, "ang": 0 }, { "t": 1.14, "p": 0, "x": 0, "z": 0, "dir": 1, "ang": 0 }], "fx": [] }], [{ "name": "\u60AC\u706F\u661F\u96E8", "origin": 205, "keys": [{ "t": -1, "p": 0, "x": 0, "z": 0, "dir": 1, "ang": 0 }, { "t": 0, "p": 1, "x": 0, "z": 0, "dir": 1, "ang": 0 }, { "t": 0.15, "p": 5, "x": 2, "z": 4, "dir": 1, "ang": 0 }, { "t": 0.35, "p": 5, "x": 7, "z": 4, "dir": 1, "ang": 0 }, { "t": 0.5, "p": 7, "x": 0, "z": 0, "dir": 1, "ang": 0 }, { "t": 0.76, "p": 0, "x": 0, "z": 0, "dir": 1, "ang": 0 }], "fx": [{ "t": 0.12, "len": 0.26, "k": "throw", "x": 205, "to": 432.36 }, { "t": 0.38, "len": 1.4000000000000001, "k": "lamp", "x": 432.36 }] }, { "name": "\u60AC\u706F\u661F\u96E8", "origin": 205, "keys": [{ "t": -1, "p": 0, "x": 0, "z": 0, "dir": 1, "ang": 0 }, { "t": 0, "p": 1, "x": 0, "z": 0, "dir": 1, "ang": 0 }, { "t": 0.15, "p": 5, "x": 2, "z": 4, "dir": 1, "ang": 0 }, { "t": 0.35, "p": 5, "x": 7, "z": 4, "dir": 1, "ang": 0 }, { "t": 0.5, "p": 7, "x": 0, "z": 0, "dir": 1, "ang": 0 }, { "t": 0.76, "p": 0, "x": 0, "z": 0, "dir": 1, "ang": 0 }], "fx": [{ "t": 0.12, "len": 0.26, "k": "throw", "x": 205, "to": 432.36 }, { "t": 0.38, "len": 2, "k": "lamp", "x": 432.36 }] }]];

// src/techniques.ts
var B = 32;
var scale = B / 58;
var active = (e) => e.hp > 0 && e.state !== "arrive";
var clamp = (v, a, b) => Math.min(b, Math.max(a, v));
var smooth = (n) => (n = clamp(n, 0, 1), n * n * (3 - 2 * n));
var distance = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
var timing = [[0.6, 1.13], [1.05, 1.05], [1.02, 1.24], [1.4, 2.56], [1.43, 2.04], [1.17, 1.17], [0.89, 0.96], [1.08, 2.83], [0.59, 0.59], [0.6, 0.6], [0.78, 0.78], [0.76, 0.86], [0.76, 0.76]];
function startTechnique(g, p, slot) {
  const martial = p.style === 3;
  const i = martial ? 12 + slot : p.style === 2 ? 8 + slot : p.style * 4 + slot - 1;
  const up = enhanced(p.level, slot);
  if (martial && slot === 4) {
    p.ironUntil = g.time + 5;
    p.ironCounters = up ? /* @__PURE__ */ new Map() : null;
  }
  const plan = martial ? martialPlan(slot, up, p.ironUntil > g.time ? 1.3 : 1) : choreography[i][Number(up)];
  const duration = martial ? plan.duration : timing[i][Number(up)];
  const intended = i === 1 ? up ? 6 : 4.5 : i === 10 ? 4 : 0;
  const travel = intended ? Math.abs(limits(g, p, p.x + p.face * intended * B) - p.x) / B : 0;
  const track = intended ? { ...plan, fx: plan.fx.map((f) => f.k === "backsweep" ? { ...f, x: plan.origin + travel * 58, w: travel * 0.4 * 58 } : ["blink", "thrustline"].includes(f.k) ? { ...f, end: plan.origin + travel * 58 } : f) } : plan;
  const cast = {
    p,
    i,
    up,
    x: p.x,
    y: p.y,
    dir: p.face,
    atk: p.atk,
    age: 0,
    track,
    duration,
    span: Math.max(duration, ...track.fx.map((f) => f.t + f.len), i === 12 ? up ? 2.75 : 2.15 : 0, i === 11 ? 1.45 : 0, i === 10 ? 1.24 : 0),
    manaBeats: /* @__PURE__ */ new Set(),
    beat: "contact",
    travel,
    lastTip: 0,
    hit: /* @__PURE__ */ new Set(),
    liveFx: [],
    chains: [[], []],
    segments: [],
    stars: [],
    bursted: false,
    round: 0
  };
  g.casts.push(cast);
  p.activeCast = cast;
  p.castPose = { pose: track.keys.find((k) => k.t >= 0)?.p || 0, flip: 1 };
  p.swing = p.swingTime = duration;
  p.rest = duration + (slot === 3 && p.style === 0 ? 0 : 0.07);
  p.restSince = g.time + duration;
}
function limits(g, p, x) {
  const others = g.players.filter((q) => q !== p && !q.dead);
  let a = g.lock?.a ?? 0, b = g.lock?.b ?? (g.awaitExit ? 4350 : [140, 1140, 2160, 3220][g.stage] + 90);
  for (const q of g.lock ? others : []) {
    a = Math.max(a, q.x - 540);
    b = Math.min(b, q.x + 540);
  }
  return clamp(x, a, b);
}
function pose(g, c) {
  const p = c.p, keys2 = c.track.keys;
  let a = keys2[0], b = keys2[keys2.length - 1];
  for (const k of keys2) {
    if (k.t <= c.age)
      a = k;
    else {
      b = k;
      break;
    }
  }
  const u = smooth((c.age - a.t) / (b.t - a.t || 1)), x = a.x + (b.x - a.x) * u, z = a.z + (b.z - a.z) * u;
  p.castPose = { pose: a.p, flip: a.dir, time: c.age };
  const body = p.zone.body;
  if (c.i === 0 || c.i === 1 || c.i === 4 || c.i === 5 || c.i === 10 || c.i >= 13) {
    const lift = (c.i === 0 || c.i === 14) && c.up ? Math.max(0, z) * scale : 0;
    g.setPos(p, limits(g, p, c.x + c.dir * x * scale), c.y - lift);
    body.setVelocity(0, 0);
  }
}
function displace(g, c, e, dx = 0, up = 0, root = 0, landing = 0) {
  const light = !["boss", "mini", "lost"].includes(e.kind);
  if (dx && light) {
    e.shove = (e.shove || 0) + dx * B;
    e.shoveTime = 0.2;
  }
  if (up && light) {
    e.airborne = { from: e.y, height: up * B, start: g.time, end: g.time + 0.46, landing };
  }
  if (root)
    e.stagger = Math.max(e.stagger || 0, root);
}
function interruptEnemy(g, e) {
  if (e.hp <= 0)
    return;
  if (e.state === "warn" || e.state === "active") {
    g.hazards = g.hazards.filter((h) => h.source !== e || h.delay <= 0);
    e.state = "rest";
    e.timer = 0.38;
    e.hit.clear();
  }
  e.stagger = Math.max(e.stagger || 0, 0.23);
}
function wound(g, e) {
  if (!(e.woundUntil > g.time))
    e.woundCount = 0;
  e.woundUntil = g.time + 5;
}
function strike(g, c, e, m, beat = c.beat) {
  const before = e.hp;
  g.hitEnemy(c.p, e, c.atk * m);
  if (e.hp < before && !c.manaBeats.has(beat)) {
    c.manaBeats.add(beat);
    rewardHit(c.p);
  }
  if (c.lastSound === void 0 || g.time - c.lastSound >= 0.065) {
    g.sound(m >= 1.8 ? "heavyHit" : "hit");
    c.lastSound = g.time;
  }
  if ((c.i < 9 || c.i >= 13) && m > 0) {
    g.freezeFrames = Math.max(g.freezeFrames, m >= 2 ? 3 : 1);
    g.shake = Math.max(g.shake, m >= 2 ? 0.1 : 0.04);
  }
  return Math.max(0, before - Math.max(0, e.hp));
}
function near(g, x, y, r) {
  return g.enemies.filter((e) => active(e) && Math.hypot(e.x - x, e.y - y) <= r);
}
function box(g, c, from, to, y, high = 1.75) {
  const a = Math.min(from, to) * B - 4, b = Math.max(from, to) * B + 4;
  return g.enemies.filter((e) => {
    const d = (e.x - c.x) * c.dir;
    return active(e) && d >= a && d <= b && Math.abs(e.y - y) <= high * B;
  });
}
function local(c, e) {
  return { x: c.track.origin + (e.x - c.x) * c.dir / scale, y: 308 + (e.y - c.y) / scale };
}
function fx(c, k, len, args) {
  c.liveFx.push({ k, t: c.age, len, ...args });
}
function ignite(g, c, e) {
  if (e.hp <= 0)
    return;
  const old = e.burn;
  e.burn = { p: c.p, atk: c.atk, m: c.up ? 0.45 : 0.35, until: g.time + (c.up ? 4 : 3), next: old && old.until > g.time ? old.next : g.time + 1 };
}
function intersect(a, b, c, d) {
  const rx = b.x - a.x, ry = b.y - a.y, sx = d.x - c.x, sy = d.y - c.y, det = rx * sy - ry * sx;
  if (Math.abs(det) < 1e-3) {
    if (Math.abs((c.x - a.x) * ry - (c.y - a.y) * rx) > 1 || !Math.hypot(rx, ry))
      return;
    const den = rx * rx + ry * ry, t2 = ((c.x - a.x) * rx + (c.y - a.y) * ry) / den, u2 = ((d.x - a.x) * rx + (d.y - a.y) * ry) / den;
    const lo = Math.max(0, Math.min(t2, u2)), hi = Math.min(1, Math.max(t2, u2));
    if (hi - lo < 0.06)
      return;
    return { x: a.x + rx * (lo + hi) / 2, y: a.y + ry * (lo + hi) / 2 };
  }
  const u = ((c.x - a.x) * ry - (c.y - a.y) * rx) / det, t = ((c.x - a.x) * sy - (c.y - a.y) * sx) / det;
  if (t > 0.02 && t < 0.98 && u > 0.02 && u < 0.98)
    return { x: a.x + rx * t, y: a.y + ry * t };
}
function lightning(g, c, stream, step) {
  const chain = c.chains[stream];
  if (chain.length !== step)
    return;
  const a = step ? chain[step - 1] : { x: c.x, y: c.y };
  const candidates = g.enemies.filter((e2) => active(e2) && !chain.includes(e2) && (step || (e2.x - a.x) * c.dir >= 0) && distance(e2, a) <= B * (step ? 2 : 7)).sort((x, y) => distance(x, a) - distance(y, a));
  const e = candidates[stream && step === 1 && candidates.length > 1 ? 1 : 0];
  if (!e)
    return;
  chain.push(e);
  const b = { x: e.x, y: e.y }, start = { x: a.x, y: a.y };
  fx(c, "lightning", 0.19, { start: local(c, start), endPoint: local(c, b), stream });
  strike(g, c, e, 1.5);
  displace(g, c, e, 0, 0, 0.5);
  if (!c.bursted) {
    for (const s of c.segments) {
      if (s.stream === stream || c.age - s.t > 0.19)
        continue;
      const cross = intersect(start, b, s.a, s.b);
      if (cross) {
        c.bursted = true;
        fx(c, "cloud", 0.64, { x: local(c, cross).x, r: 3 * 58 });
        for (const v of near(g, cross.x, cross.y, 3 * B)) {
          strike(g, c, v, 3.25, "cloud");
          displace(g, c, v, 0, 0, 1);
        }
        break;
      }
    }
  }
  c.segments.push({ stream, t: c.age, a: start, b });
}
function updateCast(g, c, dt) {
  const p = c.p, prev = c.age;
  c.age += dt;
  const at = (key, t, run2) => {
    if (c.age + 1e-9 >= t && !c.hit.has(key)) {
      c.hit.add(key);
      c.beat = key;
      run2();
    }
  };
  const front = (a, b) => box(g, c, a, b, c.y);
  const multi = (list, m, dx = 0, dy = 0, stun = 0) => {
    for (const e of list) {
      strike(g, c, e, m);
      displace(g, c, e, dx * c.dir, dy, stun);
    }
  };
  if (p.activeCast === c) {
    pose(g, c);
    if (c.age >= c.duration) {
      p.activeCast = null;
      p.castPose = null;
      p.swing = 0;
      if (c.i === 1)
        p.face = -c.dir;
    }
  }
  const u = c.up;
  switch (c.i) {
    case 0:
      if (c.age >= 0.19 && prev <= 0.44) {
        const reach = 3 * (0.2 + 0.8 * smooth((c.age - 0.15) / (0.44 * 0.58)));
        for (const e of front(0, reach)) {
          const key = "moon" + e.id;
          if (c.hit.has(key))
            continue;
          c.hit.add(key);
          multi([e], 1.95, u ? 0.65 : 0.35, u ? 0.7 : 0.3);
        }
      }
      if (u)
        at("down", 0.79, () => multi(front(1, 4.35), 1.6, 1.5, 0.3, 0.65));
      break;
    case 1: {
      const actual = (p.x - c.x) * c.dir / B;
      if (c.age >= 0.18 && prev <= 0.49)
        for (const e of front(Math.max(0, c.lastTip - 0.35), Math.min(c.travel, Math.max(0, actual + 0.35)))) {
          const k = "pierce" + e.id;
          if (c.hit.has(k))
            continue;
          c.hit.add(k);
          strike(g, c, e, 1.75);
          displace(g, c, e, c.dir * (u ? 0.55 : 0.25));
          if (u)
            e.vulnerableUntil = g.time + 3;
        }
      c.lastTip = actual;
      at("return", 0.72, () => {
        for (const e of front(actual * 0.6, actual)) {
          strike(g, c, e, 2);
          interruptEnemy(g, e);
        }
      });
      break;
    }
    case 2:
      [0.18, 0.35, 0.52, 0.7, ...u ? [0.91] : []].forEach((t, j) => at("stab" + j, t, () => {
        for (const e of front(0, u ? 2.3 : 1.7)) {
          strike(g, c, e, [1.4, 1.65, 1.85, 2, 2.5][j]);
          if (j === 3)
            wound(g, e);
        }
      }));
      break;
    case 3:
      for (let j = 0; j < 9; j++)
        at("arc" + j, 0.18 + j * 0.095, () => multi(near(g, c.x, c.y, 2.2 * B), 2.4));
      at("scatter", 1.12, () => {
        for (const e of near(g, c.x, c.y, 3 * B))
          displace(g, c, e, (Math.sign(e.x - c.x) || c.dir) * 3.25, 0.45);
      });
      if (u)
        at("sword", 2.23, () => {
          multi(front(0, 5.85), 4.5, 0.25, 0, 1);
          p.toughUntil = g.time + 7.5;
        });
      break;
    case 4:
      for (let j = 0; j < (u ? 5 : 3); j++)
        at("turn" + j, 0.27 + j * 0.28, () => multi(near(g, p.x, p.y, B * (u ? 2.15 : 1.65)), 1.8));
      break;
    case 5:
      if (c.age >= 0.25 && prev <= 0.77)
        for (const e of near(g, p.x, p.y, 1 * B)) {
          const k = "rush" + e.id;
          if (c.hit.has(k))
            continue;
          c.hit.add(k);
          strike(g, c, e, 1.45);
          displace(g, c, e, c.dir * 2, 0.22);
        }
      if (u)
        at("tough", 0.77, () => p.toughUntil = g.time + 4);
      break;
    case 6:
      (u ? [1.55, 1.75, 1.95, 2.3] : [1.55, 1.55, 2]).forEach((m, j) => at("ridge" + j, 0.33 + j * 0.13, () => {
        for (const e of front(0.86 + j * 1.2, 2.14 + j * 1.2)) {
          strike(g, c, e, m);
          interruptEnemy(g, e);
          displace(g, c, e, c.dir * 0.2, 0.86 + j * 0.1, 0, u ? 0.75 : 0);
        }
      }));
      break;
    case 7:
      at("tough", 0.3, () => p.toughUntil = g.time + 5);
      (u ? [0.32, 0.97] : [0.32]).forEach((t, j) => {
        for (let k = 0; k < 4; k++)
          at("wave" + j + "-" + k, t + 0.03 + (u ? k * 0.058 : 0), () => {
            for (const e of front(-4, 4)) {
              const n = Math.min(3, Math.floor(Math.abs(e.x - c.x) / B));
              const key = "wave" + j + "e" + e.id;
              if (n !== k || c.hit.has(key))
                continue;
              c.hit.add(key);
              strike(g, c, e, 2.4, "earthWave" + j);
              displace(g, c, e, (Math.sign(e.x - c.x) || 1) * 0.07, u ? 1.3 : 0.9, 1);
            }
          });
      });
      for (const [j, t] of (u ? [0.32, 0.97] : [0.32]).entries()) {
        const f = (c.age - t - 0.06) / 0.72;
        if (f < 0.5 || f > 1)
          continue;
        const n = u ? 20 : 10;
        for (let i = 0; i < n; i++) {
          const x = c.x + c.dir * (((i + 0.5) / n * 2 - 1) * 4 * B + Math.sin(i * 3) * 23 * scale * f);
          const y = c.y - (10 + (50 + 50 * (Math.sin(i * 4) * 0.5 + 0.5)) * Math.sin(Math.PI * f)) * scale;
          for (const e of near(g, x, y + 18, 13)) {
            const key = "wave" + j + "e" + e.id;
            if (c.hit.has(key))
              continue;
            c.hit.add(key);
            strike(g, c, e, 2.4, "earthWave" + j);
            displace(g, c, e, 0, 0.16, 1);
          }
        }
      }
      if (u)
        at("mountain", 2.44, () => {
          for (const e of front(0.8, 3.85)) {
            strike(g, c, e, 5);
            displace(g, c, e, c.dir * 0.3, 0.5, 1.5);
            wound(g, e);
          }
        });
      break;
    case 13:
    case 14:
    case 15:
    case 16:
      for (const [j, beat] of c.track.beats.entries()) at("martial" + j, beat.t, () => {
        const move = beat.move;
        const offset = (p.x - c.x) * c.dir / B;
        const both = move === "sweep" || move === "driveSweep" || move === "flurry";
        const reach = move === "flurry" ? 1.85 : move === "follow" ? 1.9 : move === "hammer" ? 2 : move === "giant" ? 1.5 : 1.65;
        const elevated = move === "hammer" || move === "side" ? 3.3 : 1.8;
        const victims = box(g, c, offset + (both ? -reach : move === "hammer" ? -0.85 : 0), offset + reach, c.y, elevated);
        fx(
          c,
          move === "giant" ? "giantFist" : "martialHit",
          move === "giant" ? 0.29 : 0.18,
          { x: local(c, p).x, y: local(c, p).y, move, j, dir: p.castPose?.flip ?? 1 }
        );
        for (const e of victims) {
          strike(g, c, e, beat.power);
          const outward = Math.sign(e.x - p.x) || c.dir;
          if (move === "sweep") displace(g, c, e, outward * 0.22, 0.48);
          if (move === "upper") displace(g, c, e, c.dir * 0.18, 0.8);
          if (move === "side") displace(g, c, e, c.dir * 1.12, 1.62, 0, 0.5);
          if (move === "hammer") {
            if (e.airborne) {
              e.airborne = null;
              e.shove = 0;
              e.shoveTime = 0;
              e.y = g.ground;
            }
            displace(g, c, e, 0, 0, 1.5);
          }
          if (move === "whip" || move === "driveSweep") displace(g, c, e, c.dir * 0.5);
          if (move === "pushKick") displace(g, c, e, c.dir * 3.5, 0.84, 2);
          if (move === "giant") displace(g, c, e, 0, 0, 2.5);
        }
      });
      break;
    case 8:
      at("staff", 0.19, () => {
        multi(front(0, 1.45), 0.25, 0.25);
        g.bolts.push({ p, x: p.x + p.face * 13, y: p.y - 26, dx: p.face, remaining: 235, fire: false, atk: c.atk });
      });
      break;
    case 9: {
      if (c.fireDone || c.age < 0.19) break;
      const d = 5 * clamp((c.age - 0.19) / 0.62, 0, 1);
      const contacts = front(c.lastTip, d).sort((a, b) => (a.x - b.x) * c.dir || a.id - b.id);
      let stopX = c.x + c.dir * 5 * B;
      for (const e of contacts) {
        if (c.firstFire === e.id) continue;
        if (c.firstFire === void 0) {
          c.firstFire = e.id;
          strike(g, c, e, 1, "pass");
          if (u) ignite(g, c, e);
        } else {
          stopX = e.x;
          c.fireDone = true;
          break;
        }
      }
      c.lastTip = d;
      if (c.fireDone || d >= 5) {
        c.fireDone = true;
        fx(c, "fireboom", 0.4, { x: local(c, { x: stopX, y: c.y }).x, r: 116 });
        for (const e of near(g, stopX, c.y, 2 * B)) {
          strike(g, c, e, 1.35, "explosion");
          ignite(g, c, e);
        }
      }
      break;
    }
    case 10:
      at("prism", 0.87, () => {
        for (const e of near(g, c.x, c.y, (u ? 2 : 1.5) * B)) {
          const burning = e.burn?.until >= g.time;
          strike(g, c, e, u ? 1.9 : 1.7);
          if (burning) {
            delete e.burn;
            e.chillUntil = 0;
            strike(g, c, e, 6);
            fx(c, "reaction", 0.36, { x: local(c, e).x });
          } else
            e.chillUntil = g.time + 5;
        }
      });
      break;
    case 11:
      for (let s = 0; s < (u ? 2 : 1); s++)
        for (let n = 0; n < 5; n++)
          at("chain" + s + "-" + n, 0.24 + 0.12 * (s + n), () => lightning(g, c, s, n));
      break;
    case 12: {
      const lampX = c.x + c.dir * 3.92 * B;
      for (let j = 0; j < (u ? 20 : 14); j++)
        at("star" + j, 0.38 + 0.1 * (j + 1), () => {
          const foes = g.enemies.filter(active).filter((e2) => Math.abs(e2.x - lampX) <= 7 * B && Math.abs(e2.y - c.y) < 5 * B).sort((a, b) => a.id - b.id);
          const e = foes.length ? foes[c.round++ % foes.length] : null, pos = e ?? { x: lampX, y: c.y };
          const f = { k: "fallstar", t: c.age, len: 0.23, x: c.track.origin + 3.92 * 58, endPoint: local(c, pos), j };
          c.liveFx.push(f);
          c.stars.push({ e, pos: { x: pos.x, y: pos.y }, f, done: false });
        });
      for (const star of c.stars) {
        if (star.done)
          continue;
        if (star.e && active(star.e))
          star.pos = { x: star.e.x, y: star.e.y };
        star.f.endPoint = local(c, star.pos);
        if (c.age - star.f.t + 1e-5 < 0.23)
          continue;
        star.done = true;
        for (const e of near(g, star.pos.x, star.pos.y, 0.25 * B)) {
          const damage = strike(g, c, e, 1.4, "fallstar" + star.f.j);
          displace(g, c, e, 0, 0, 0.5);
          if (u) {
            p.hp = Math.min(p.maxHp, p.hp + damage * 0.4);
            p.mp = Math.min(p.maxMp, p.mp + damage * 0.1);
          }
        }
      }
      break;
    }
  }
}
function techniquesTick(g, dt) {
  for (const c of g.casts)
    if (!c.p.dead && !c.cancelled)
      updateCast(g, c, dt);
  g.casts = g.casts.filter((c) => !c.p.dead && !c.cancelled && c.age < c.span + 0.15);
  for (const e of g.enemies) {
    const b = e.burn;
    if (!b)
      continue;
    if (b.p.dead || e.hp <= 0) {
      delete e.burn;
      continue;
    }
    if (g.time + 1e-8 >= b.next && b.next <= b.until + 1e-8) {
      g.hitEnemy(b.p, e, b.atk * b.m);
      b.next += 1;
    }
    if (g.time >= b.until)
      delete e.burn;
  }
}
function controlEnemy(g, e, dt) {
  if (e.shoveTime > 0) {
    const f = Math.min(1, dt / e.shoveTime), step = e.shove * f;
    e.x = clamp(e.x + step, g.lock?.a ?? 0, g.lock?.b ?? 4350);
    e.shove -= step;
    e.shoveTime -= dt;
  }
  if (!e.airborne)
    return false;
  const a = e.airborne, t = clamp((g.time - a.start) / (a.end - a.start), 0, 1);
  e.y = a.from + (g.ground - a.from) * t - a.height * 4 * t * (1 - t);
  if (t >= 1) {
    e.airborne = null;
    e.stagger = Math.max(e.stagger || 0, a.landing);
    return false;
  }
  e.stagger = Math.max(0, (e.stagger || 0) - dt);
  e.flash = Math.max(0, e.flash - dt);
  return true;
}
function cancelCast(p) {
  if (p.activeCast) {
    p.activeCast.cancelled = true;
    p.activeCast = null;
    p.castPose = null;
    p.swing = 0;
  }
}

// src/growth.ts
function expCost(level, pet = false) {
  const n = level - 1;
  return pet ? 18 + 6 * n + Math.floor(n * n / 4) : 30 + 12 * n + Math.floor(n * n / 3);
}
function progress(total2, pet = false) {
  let level = 1, value = Math.max(0, total2);
  const cap = pet ? 60 : 100;
  while (level < cap && value >= expCost(level, pet)) {
    value -= expCost(level, pet);
    level++;
  }
  const cost = expCost(level, pet);
  return { level, value: level === cap ? cost : value, cost, full: level === cap };
}
function levelStart(level, pet = false) {
  let xp = 0;
  for (let k = 1; k < level; k++)
    xp += expCost(k, pet);
  return xp;
}

// src/route.ts
var routes = [
  {
    name: "\u65AD\u706F\u6E21\u53E3",
    zones: ["\u6728\u6869\u5761", "\u667E\u7F51\u53F0", "\u7FFB\u8239\u8231", "\u65E7\u7801\u5934"],
    chiefs: ["\u7F06\u94B3\u5DE5\u957F", "\u6C89\u949F\u87F9"],
    waves: [
      ["shell:6"],
      ["shell:8", "crab:4"],
      ["shell:6", "crab:8"],
      ["mini:1"],
      ["boss:1"]
    ],
    reinforcements: []
  },
  {
    name: "\u540A\u7D22\u8D27\u573A",
    zones: ["\u7A7A\u7BB1\u9053", "\u7EC7\u7D22\u53F0", "\u94DC\u8F6E\u4ED3", "\u540A\u8231\u6CCA\u4F4D"],
    chiefs: ["\u6ED1\u8F6E\u94B3\u536B", "\u540A\u8231\u5B88\u536B"],
    waves: [
      ["shell:7", "crab:5"],
      ["shell:8", "moth:6"],
      ["crab:8", "moth:8"],
      ["mini:1"],
      ["boss:1"]
    ],
    reinforcements: ["shell:8", "moth:4"]
  },
  {
    name: "\u82D4\u6839\u5824",
    zones: ["\u9752\u82D4\u9636", "\u6E7F\u77F3\u6E20", "\u77F3\u80CC\u5761", "\u8001\u95F8\u53E3"],
    chiefs: ["\u77F3\u80CC\u5B88\u5824\u517D", "\u95F8\u95E8\u9A7C\u517D"],
    waves: [
      ["beetle:10", "shell:4"],
      ["beetle:10", "moth:6"],
      ["beetle:12", "moth:6"],
      ["mini:1"],
      ["boss:1"]
    ],
    reinforcements: ["beetle:8", "shell:4"]
  }
];
var enemyStats = [
  {
    weak: [26, 9, 2, 10],
    shell: [52, 16, 5, 13],
    crab: [86, 24, 10, 18],
    mini: [560, 36, 18, 90],
    boss: [1680, 54, 26, 220]
  },
  {
    shell: [96, 26, 12, 22],
    crab: [118, 34, 17, 27],
    moth: [100, 30, 12, 25],
    mini: [980, 46, 25, 160],
    boss: [3200, 65, 35, 380]
  },
  {
    shell: [145, 39, 17, 34],
    moth: [152, 45, 18, 38],
    beetle: [218, 51, 34, 46],
    mini: [1450, 61, 38, 240],
    boss: [4900, 78, 48, 600],
    lost: [900, 58, 30, 125]
  }
];
function expandWave(defs) {
  return defs.flatMap((def) => {
    const [type, n] = def.split(":");
    return Array(Number(n)).fill(type);
  });
}
function encounterWave(chapter, random = Math.random) {
  if (chapter !== 2 || random() >= 0.5) return -1;
  const area = Math.floor(random() * 4);
  return area === 1 ? random() < 0.5 ? 1 : 2 : [0, 1, 3, 4][area];
}
var jobs = ["\u5251\u58EB", "\u5251\u58EB", "\u6CD5\u5E08", "\u6B66\u8005"];
var techniques = [
  ["\u5F26\u6708\u62D4\u5200", "\u7A7F\u6F6E\u56DE\u950B", "\u7EEF\u75D5\u8FDE\u523A", "\u4E5D\u9704\u5F52\u5203"],
  ["\u56DE\u6F9C\u8F6E\u65A9", "\u94C1\u58C1\u51B2\u9635", "\u6380\u5824\u65AD\u5C42", "\u5343\u5D82\u5760"],
  ["\u6D41\u706B\u7834\u9635", "\u7559\u971C\u79FB\u5F71", "\u7EC7\u7535\u8FDE\u679D", "\u60AC\u706F\u661F\u96E8"],
  ["\u53E9\u5F26\u4E09\u54CD", "\u51B2\u9704\u5760\u51FB", "\u9010\u6D6A\u97AD\u817F", "\u94A2\u7B4B\u94C1\u9AA8"]
];

// src/combat.ts
function patterns(p) {
  if (p.skill) return [];
  if (p.style === 0) return [[0.34, [1.22, 1, 1.05][p.combo], 54]];
  if (p.style === 1) return [[0.47, p.combo % 2 ? 1.13 : 1.32, 78]];
  if (p.style === 3) return [[0.31, [0.9, 1, 1.05, 1.35][p.combo], [42, 42, 46, 46][p.combo]]];
  return [];
}
function combatTick(g, p) {
  const phase = 1 - p.swing / p.swingTime, slot = p.skill, style = p.style;
  for (const [i, [when, mult, reach, direction = 1]] of patterns(p).entries()) {
    if (phase < when || p.hitIds.has(i)) continue;
    p.hitIds.add(i);
    g.sound("swing");
    const color = ["#ffdca2", "#ffc57e", "#a8e8ff", "#ff986c"][style];
    const center = p.x;
    if (style !== 0) g.burst(center, p.y - 20, reach, color, style === 3 ? "fist" : "sweep", 0, p.face * direction);
    let landed = false;
    for (const e of g.enemies) {
      const dx = (e.x - center) * p.face, vertical = p.y - e.y;
      if (e.hp <= 0 || e.state === "arrive" || Math.abs(dx) > reach + (e.kind === "boss" ? 15 : 0) || direction !== 0 && dx * direction < -7 || vertical < -(e.kind === "boss" ? 82 : 49) || vertical > (style === 3 && slot === 2 ? 89 : 52))
        continue;
      landed = true;
      const light = !["mini", "boss", "lost"].includes(e.kind);
      const scale2 = style === 3 && slot === 4 && p.level >= 100 && g.weak(e) ? 1.2 : 1;
      g.hitEnemy(p, e, p.atk * mult * scale2);
      if (slot && light)
        e.stagger = Math.max(e.stagger || 0, style === 1 ? 0.32 : 0.16);
      if (light && style === 3 && slot === 2)
        e.y = i ? g.ground : g.ground - 21;
      if (light && g.lock)
        e.x = Math.max(
          g.lock.a + 8,
          Math.min(g.lock.b - 8, e.x + p.face * (style === 3 ? 2 : 4))
        );
    }
    if (landed) {
      rewardHit(p);
      g.freezeFrames = Math.max(g.freezeFrames, slot || style === 1 ? 4 : 2);
      g.shake = slot || style === 1 ? 0.12 : 0.06;
      g.sound(slot ? "heavyHit" : "hit");
    }
  }
}
function boltTick(g, dt) {
  for (const b of g.bolts) {
    const step = Math.min(b.remaining, 320 * dt);
    b.x += step * b.dx;
    b.remaining -= step;
    if (b.p.dead) {
      b.remaining = 0;
      continue;
    }
    const hit = g.enemies.find(
      (e) => e.hp > 0 && e.state !== "arrive" && Math.abs(e.x - b.x) < (e.kind === "boss" ? 31 : 17) && Math.abs(e.y - 25 - b.y) < (e.kind === "boss" ? 55 : 30)
    );
    if (!hit) continue;
    g.hitEnemy(b.p, hit, b.atk ?? b.p.atk);
    rewardHit(b.p);
    g.burst(b.x, b.y, 13, "#8be1ff", "ring");
    b.remaining = 0;
  }
  g.bolts = g.bolts.filter((b) => b.remaining > 0);
}

// src/spirit.ts
function spiritLevel(xp) {
  return progress(xp, true).level;
}
function grow(s, xp) {
  const old = s.max ?? 84;
  s.earned += xp;
  s.level = spiritLevel(s.base + s.earned);
  s.form = 1 + Number(s.level >= 15) + Number(s.level >= 30) + Number(s.level >= 45);
  s.max = 84 + 4 * (s.level - 1);
  const oldMp = s.maxMp ?? 24;
  s.maxMp = 24 + s.level - 1;
  s.mp = Math.min(s.maxMp, (s.mp ?? 24) + s.maxMp - oldMp);
  s.atk = 12 + s.level - 1;
  s.hp = Math.min(s.max, (s.hp ?? 84) + s.max - old);
}
function createSpirit(owner) {
  const s = {
    base: owner.petXp,
    earned: 0,
    hp: 84,
    x: owner.x - 22,
    y: owner.y,
    dir: 1,
    target: null,
    engaged: /* @__PURE__ */ new Set(),
    dead: false,
    cd: [0, 0],
    rest: 0,
    calm: 3,
    healClock: 0,
    anim: 0,
    shield: 0,
    inv: 0
  };
  grow(s, 0);
  return s;
}
function provoke(owner, e) {
  const s = owner.pet;
  if (!s || s.dead || !(e?.hp > 0)) return;
  s.calm = 0;
  s.healClock = 0;
  s.engaged.add(e);
  if (!s.target || s.target.hp <= 0) s.target = e;
}
function killSpirit(s) {
  if (!s) return;
  s.earned = 0;
  grow(s, 0);
  s.hp = 0;
  s.dead = true;
  s.engaged.clear();
  s.target = null;
  s.echo = null;
}
function hurtSpirit(owner, e, raw) {
  const s = owner.pet;
  if (!s || s.dead || s.inv > 0) return;
  provoke(owner, e);
  const used = Math.min(s.shield, raw);
  s.shield -= used;
  s.hp -= Math.max(0, raw - used);
  s.inv = 0.85;
  if (s.hp <= 0) killSpirit(s);
}
function spiritTick(g, p, dt) {
  const s = p.pet;
  if (!s || s.dead || p.dead) return;
  s.cd = s.cd.map((v) => Math.max(0, v - dt));
  s.rest -= dt;
  s.anim = Math.max(0, s.anim - dt);
  s.inv = Math.max(0, s.inv - dt);
  if (Math.hypot(s.x - p.x, s.y - p.y) > 480) {
    s.engaged.clear();
    s.target = null;
    s.echo = null;
    s.calm = 0;
    s.healClock = 0;
    s.x = p.x;
    s.y = p.y;
    return;
  }
  if (s.target && (s.target.hp <= 0 || !g.enemies.includes(s.target)))
    s.target = null;
  for (const v of s.engaged)
    if (v.hp <= 0 || !g.enemies.includes(v)) s.engaged.delete(v);
  if (!s.target)
    s.target = [...s.engaged].sort(
      (a, b) => Math.abs(a.x - s.x) - Math.abs(b.x - s.x)
    )[0] ?? null;
  const wasCalm = s.calm;
  s.calm = s.target ? 0 : Math.min(3, wasCalm + dt);
  const quietTime = s.target ? 0 : Math.max(0, dt - Math.max(0, 3 - wasCalm));
  if (s.target || s.hp >= s.max) s.healClock = 0;
  else {
    s.healClock += quietTime;
    const amount = Math.floor((s.healClock + 1e-9) / 0.05);
    s.hp = Math.min(s.max, s.hp + amount);
    s.healClock = Math.max(0, s.healClock - 0.05 * amount);
  }
  s.mp = Math.min(s.maxMp, s.mp + dt + 3 * quietTime);
  const e = s.target, dest = e ? e.x : p.x - 42 * p.face, dy = e ? e.y : p.y;
  const dx = dest - s.x;
  if (Math.abs(dx) > 3) s.dir = Math.sign(dx);
  if (Math.abs(dx) > (e ? 26 : 12))
    s.x += Math.sign(dx) * Math.min(Math.abs(dx), dt * (e ? 157 : 196));
  s.y += Math.sign(dy - s.y) * Math.min(Math.abs(dy - s.y), dt * 180);
  if (g.lock) s.x = Math.max(g.lock.a + 4, Math.min(g.lock.b - 4, s.x));
  const hit = (range, power, area) => {
    const targets = area ? g.enemies : [s.target];
    for (const v of targets)
      if (v && v.hp > 0 && v.state !== "arrive" && Math.hypot(v.x - s.x, v.y - s.y) < range) {
        (v.assists ??= /* @__PURE__ */ new Set()).add(p.id);
        g.hitEnemy(p, v, s.atk * power, true);
      }
    g.burst(s.x, s.y - 9, range, "#aade89", "ring");
    s.anim = 0.24;
  };
  if (s.echo) {
    s.echo.wait -= dt;
    if (s.echo.wait <= 0) {
      hit(s.echo.range, s.echo.power, s.echo.area);
      s.echo = null;
    }
  }
  if (!e || e.hp <= 0 || e.state === "arrive" || s.rest > 0 || Math.hypot(dx, dy - s.y) > 43)
    return;
  if (s.cd[0] <= 0 && s.mp >= 6) {
    s.mp -= 6;
    hit(s.form >= 3 ? 72 : 45, 1.5, s.form >= 3);
    s.shield = Math.round(s.atk * 0.9);
    if (s.form >= 3) {
      p.shield = Math.max(p.shield || 0, s.atk * 0.6);
      p.shieldTime = 3;
    }
    s.cd[0] = 8;
    s.rest = 0.72;
  } else if (s.form >= 2 && s.cd[1] <= 0 && s.mp >= 9) {
    s.mp -= 9;
    hit(61, 1.65, true);
    if (s.form === 4)
      s.echo = { wait: 0.23, range: 74, power: 1.05, area: true };
    s.cd[1] = 13;
    s.rest = 0.8;
  } else {
    hit(46, 1, false);
    if (s.form >= 3)
      s.echo = { wait: 0.18, range: 48, power: 0.65, area: false };
    s.rest = 0.78;
  }
}

// src/gear.ts
var bounds = {
  \u4F4E\u7EA7: [0, 2],
  \u4E2D\u7EA7: [0, 4],
  \u9AD8\u7EA7: [1, 5],
  \u7EC8\u6781: [4, 7]
};
var slots = {
  weapon: "\u6B66\u5668",
  armor: "\u62A4\u7532",
  helm: "\u5934\u76D4",
  boots: "\u9774\u5B50"
};
var templates = {
  \u538B\u8231\u91CD\u5251: {
    slot: "weapon",
    icon: 9,
    base: { atk: 8 },
    job: "\u5251\u58EB",
    bonus: { hp: 3 }
  },
  \u706F\u6746\u6CD5\u6756: {
    slot: "weapon",
    icon: 10,
    base: { atk: 8 },
    job: "\u6CD5\u5E08",
    bonus: { mp: 4 }
  },
  \u7F20\u5E03\u62F3\u5957: {
    slot: "weapon",
    icon: 11,
    base: { atk: 6 },
    job: "\u6B66\u8005",
    bonus: { hp: 3 }
  },
  \u666E\u901A\u6CD5\u888D: {
    slot: "armor",
    icon: 12,
    base: { armor: 10 },
    job: "\u6CD5\u5E08",
    bonus: { atk: 2 }
  },
  \u6E21\u53E3\u94C1\u5251: {
    slot: "weapon",
    icon: 0,
    base: { atk: 6 },
    job: "\u5251\u58EB",
    bonus: { hp: 2 }
  },
  \u94DC\u7EB9\u4FE1\u5251: {
    slot: "weapon",
    icon: 1,
    base: { atk: 10 },
    job: "\u5251\u58EB",
    bonus: { mp: 3 }
  },
  \u7F06\u7532\u80F8\u8863: {
    slot: "armor",
    icon: 2,
    base: { armor: 14, hp: 12 },
    job: "\u5251\u58EB",
    bonus: { atk: 2 }
  },
  \u8D27\u6808\u76D4: {
    slot: "helm",
    icon: 3,
    base: { armor: 8 },
    job: "\u6B66\u8005",
    bonus: { hp: 5 }
  },
  \u4E95\u9053\u9774: {
    slot: "boots",
    icon: 4,
    base: { armor: 6, hp: 8 },
    job: "\u6CD5\u5E08",
    bonus: { mp: 5 }
  }
};
var strength = [1, 1.29, 1.66, 2.05, 2.6, 3.28, 4.12, 5.17];
var tierStrength = {
  \u4F4E\u7EA7: 1,
  \u4E2D\u7EA7: 1.65,
  \u9AD8\u7EA7: 2.65,
  \u7EC8\u6781: 4.2
};
var names = Object.keys(templates);
function makeId() {
  return crypto.randomUUID?.() ?? Array.from(
    crypto.getRandomValues(new Uint32Array(4)),
    (v) => v.toString(16)
  ).join("-");
}
function rollItem(tier, cap, source, guaranteed = false, name, origin = 0) {
  const [min, max] = bounds[tier], top = Math.min(cap, max);
  if (top < min) throw Error("\u8BE5\u5173\u54C1\u8D28\u4E0A\u9650\u4F4E\u4E8E\u88C5\u5907\u6700\u4F4E\u54C1\u8D28");
  const weights = { mob: [72, 23, 5], mini: [38, 45, 17], boss: [16, 48, 36] }[source];
  const ranks = Array.from({ length: top - min + 1 }, (_, i) => min + i);
  const weight = (i) => weights[i] ?? Math.max(1, weights[2] / 2 ** (i - 2));
  let point = Math.random() * ranks.reduce((v, _, i) => v + weight(i), 0);
  const q = guaranteed ? top : ranks.find((_, i) => (point -= weight(i)) < 0) ?? top;
  return {
    id: makeId(),
    origin,
    name: name ?? names[Math.floor(Math.random() * names.length)],
    tier,
    q,
    roll: Math.floor(Math.random() * 3) - 1
  };
}
function statBlock(it, bonus = false) {
  const template = templates[it.name];
  const base = bonus ? template.bonus : template.base;
  const regionStep = template.slot === "weapon" || template.slot === "armor" ? 7 : 3;
  return Object.fromEntries(
    Object.entries(base).map(([k, n]) => [
      k,
      Math.max(
        1,
        Math.round((n + (bonus ? 0 : (it.origin ?? 0) * regionStep)) * strength[it.q] * tierStrength[it.tier]) + (bonus ? 0 : it.roll)
      )
    ])
  );
}
function total(it, job, k) {
  return it ? (statBlock(it)[k] || 0) + (templates[it.name].job === job ? statBlock(it, true)[k] || 0 : 0) : 0;
}
function restoreInventory(raw) {
  const bag = [], gear = {};
  function legacy(name) {
    return {
      id: "legacy-" + bag.length,
      name,
      tier: "\u4F4E\u7EA7",
      q: 0,
      roll: 0
    };
  }
  for (const v of [
    ...Array.isArray(raw.bag) ? raw.bag : [],
    ...Array.isArray(raw.reserve) ? raw.reserve : []
  ]) {
    if (typeof v === "string" && Object.hasOwn(templates, v)) {
      bag.push(legacy(v));
      continue;
    }
    if (!v || !Object.hasOwn(templates, v.name) || !Object.hasOwn(bounds, v.tier) || typeof v.id !== "string" || !/^[\w-]{1,100}$/.test(v.id) || bag.some((it) => it.id === v.id))
      continue;
    const [lo, hi] = bounds[v.tier];
    if (Number.isInteger(v.q) && v.q >= lo && v.q <= hi && [-1, 0, 1].includes(v.roll))
      bag.push({ ...v.traded === true ? { traded: true } : {}, id: v.id, name: v.name, tier: v.tier, q: v.q, roll: v.roll, ...Number.isInteger(v.origin) && v.origin >= 0 && v.origin <= 2 ? { origin: v.origin } : {} });
  }
  for (const [s, n] of Object.entries(raw.gear || {})) {
    if (typeof n !== "string" || !Object.hasOwn(slots, s)) continue;
    let match = bag.find((it) => it.id === n) || bag.find((it) => it.name === n);
    if (!match && Object.hasOwn(templates, n) && templates[n].slot === s) {
      match = legacy(n);
      bag.push(match);
    }
    if (match && templates[match.name].slot === s) gear[s] = match.id;
  }
  const worn = new Set(Object.values(gear));
  const admitted = new Set(worn);
  for (const it of bag) if (admitted.size < capacity) admitted.add(it.id);
  return {
    bag: bag.filter((it) => admitted.has(it.id)),
    gear,
    reserve: bag.filter((it) => !admitted.has(it.id))
  };
}
var capacity = 64;
var gearChance = { mob: 0.02, mini: 0.2, boss: 0.5 };
function saleValue(item) {
  return Math.max(
    1,
    Math.round(
      (10 + item.roll) * tierStrength[item.tier] * strength[item.q] ** 2
    )
  );
}
function unequipped(p, filter = "all") {
  const worn = new Set(Object.values(p.gear));
  return p.bag.filter(
    (it) => !worn.has(it.id) && (filter === "all" || templates[it.name].slot === filter)
  );
}

// src/skill-effects.js
var TAU = Math.PI * 2;

// src/art.ts
var ground = 279;
var decks = [
  [290, 387, 228, ground],
  [725, 822, 219, ground],
  [1370, 1512, 229, ground],
  [1460, 1570, 177, 229],
  [1760, 1890, 218, ground],
  [2500, 2660, 225, ground],
  [2595, 2725, 167, 225],
  [2680, 2780, 115, 167],
  [3500, 3615, 224, ground],
  [3980, 4095, 224, ground]
];
var cargoDecks = [
  ...decks,
  [330, 440, 175, 228],
  [376, 470, 127, 175],
  [1475, 1560, 125, 177],
  [3540, 3675, 174, 224]
];
var mossDecks = [
  ...cargoDecks,
  [3590, 3698, 125, 174],
  [4030, 4140, 166, 224]
];
var platforms = [decks, cargoDecks, mossDecks];
function routeDecks(chapter) {
  return platforms[chapter];
}

// src/game.ts
var keys = [
  {
    left: "KeyA",
    right: "KeyD",
    up: "KeyW",
    down: "KeyS",
    jump: "KeyK",
    hit: "KeyJ",
    skills: ["KeyL", "KeyU", "KeyI", "KeyO"]
  },
  {
    left: "ArrowLeft",
    right: "ArrowRight",
    up: "ArrowUp",
    down: "ArrowDown",
    jump: "Numpad2",
    hit: "Numpad1",
    skills: ["Numpad3", "Numpad4", "Numpad5", "Numpad6"]
  }
];
var stages = [
  { name: "\u6728\u6869\u5761", a: 140, b: 960 },
  { name: "\u667E\u7F51\u53F0", a: 1140, b: 2010 },
  { name: "\u7FFB\u8239\u8231", a: 2160, b: 3020 },
  { name: "\u65E7\u7801\u5934", a: 3220, b: 4200 }
];
var clamp2 = (n, a, b) => Math.min(b, Math.max(a, n));
function levelOf(xp) {
  return progress(xp).level;
}
function profile(id) {
  try {
    const raw = JSON.parse(
      localStorage.getItem("wudeng.ferry.v1." + id) || "{}"
    );
    return {
      xp: Math.max(0, Number(raw.xp) || 0),
      ...restoreInventory(raw),
      wins: Number(raw.wins) || 0,
      gold: Math.max(0, Math.floor(Number(raw.gold) || 0)),
      cleared: Math.max(0, Math.min(3, raw.cleared ?? (raw.wins > 0 ? 1 : 0))),
      petXp: typeof raw.petXp === "number" ? Math.max(0, raw.petXp) : null,
      style: [0, 1, 2, 3].includes(raw.style) ? raw.style : 0
    };
  } catch {
    return {
      xp: 0,
      bag: [],
      reserve: [],
      gear: {},
      wins: 0,
      gold: 0,
      cleared: 0,
      petXp: null,
      style: 0
    };
  }
}
var Ferry = class {
  chapter = 0;
  selected = 0;
  styles = [0, 0];
  bring = [true, true];
  deployed = [false, false];
  wildWave = -1;
  wildDefeated = false;
  ground = ground;
  bolts = [];
  casts = [];
  bursts = [];
  get route() {
    return routes[this.chapter];
  }
  players = [];
  enemies = [];
  hazards = [];
  drops = [];
  effects = [];
  held = /* @__PURE__ */ new Set();
  pressed = /* @__PURE__ */ new Set();
  lastTap = /* @__PURE__ */ new Map();
  runKey = /* @__PURE__ */ new Set();
  state = "title";
  menu = true;
  practice = false;
  trialLevel = 50;
  trialPet = false;
  stage = 0;
  wave = 0;
  lock = null;
  queue = [];
  spawnWait = 0;
  spawnId = 0;
  claimedGear = /* @__PURE__ */ new Set();
  waveSpawn = 0;
  cam = 0;
  time = 0;
  freezeFrames = 0;
  impacts = [];
  remnants = [];
  shake = 0;
  notice = "";
  noticeTime = 0;
  checkpoint = false;
  bossDead = false;
  awaitExit = false;
  onUI = () => {
  };
  sound = () => {
  };
  scene;
  saveFailed = false;
  constructor(scene) {
    this.scene = scene;
  }
  say(text) {
    this.notice = text;
    this.noticeTime = 2.5;
  }
  save(p) {
    try {
      localStorage.setItem(
        "wudeng.ferry.v1." + p.id,
        JSON.stringify({
          xp: p.base,
          bag: p.bag,
          reserve: p.reserve,
          gear: p.gear,
          wins: p.wins,
          cleared: p.cleared,
          gold: p.gold,
          petXp: p.petXp,
          style: p.style
        })
      );
    } catch {
      this.saveFailed = true;
    }
  }
  readProfile = profile;
  start(count, practice, chapter = this.selected, retry = false) {
    for (const p of this.players) p.zone.destroy();
    this.players = [];
    this.chapter = practice ? 0 : Math.min(chapter, 2, this.readProfile(0).cleared);
    if (!retry) {
      this.wildWave = encounterWave(this.chapter);
      this.wildDefeated = false;
    }
    this.casts = [];
    this.bolts = [];
    this.bursts = [];
    this.freezeFrames = 0;
    this.shake = 0;
    this.impacts = [];
    this.remnants = [];
    this.enemies = [];
    this.hazards = [];
    this.drops = [];
    this.effects = [];
    this.queue = [];
    this.lock = null;
    this.menu = false;
    this.claimedGear.clear();
    this.stage = 0;
    this.wave = 0;
    this.spawnId = 0;
    this.checkpoint = false;
    this.awaitExit = false;
    this.bossDead = false;
    this.cam = 0;
    this.practice = practice;
    this.saveFailed = false;
    this.clearKeys();
    for (let id = 0; id < count; id++) {
      const data = this.readProfile(id), x = 55 + id * 31;
      const zone = this.scene.add.zone(x, ground - 19, 17, 38);
      this.scene.physics.add.existing(zone);
      const p = {
        id,
        zone,
        x,
        y: ground,
        face: 1,
        style: this.styles[id],
        job: jobs[this.styles[id]],
        gold: practice ? 0 : data.gold,
        cleared: data.cleared,
        petXp: practice && this.trialPet ? data.petXp ?? 0 : data.petXp,
        shield: 0,
        shieldTime: 0,
        stride: 0,
        climbDistance: 0,
        base: practice ? levelStart(this.trialLevel) : data.xp,
        earned: 0,
        kills: 0,
        level: 1,
        gear: { ...data.gear },
        bag: practice ? [...data.bag.slice().sort((a, b) => Number(Object.values(data.gear).includes(b.id)) - Number(Object.values(data.gear).includes(a.id))).slice(0, 55), ...Object.keys(templates).map((name, i) => ({ id: "sample-" + i, name, q: 2, tier: "\u4F4E\u7EA7", roll: 0, origin: 0 }))] : data.bag,
        wins: data.wins,
        reserve: practice ? [] : data.reserve,
        walk: false,
        dead: false,
        swing: 0,
        swingTime: 0.3,
        combo: 0,
        rest: 0,
        skill: 0,
        cd: [0, 0, 0, 0],
        inv: 0,
        guard: 0,
        rescue: 0,
        jumps: 0,
        climb: false,
        hitIds: /* @__PURE__ */ new Set()
      };
      const weapon = p.bag.find((it) => it.id === p.gear.weapon);
      if (weapon && (templates[weapon.name].job !== p.job || p.job === "\u5251\u58EB" && Number(weapon.name === "\u538B\u8231\u91CD\u5251") !== p.style))
        delete p.gear.weapon;
      if (!retry) this.deployed[id] = p.petXp !== null && (this.bring[id] || practice && this.trialPet);
      if (this.deployed[id]) p.pet = createSpirit(p);
      this.players.push(p);
      this.restat(p);
      p.hp = p.maxHp;
      p.mp = p.maxMp;
    }
    this.state = "play";
    this.say(practice ? this.trialLevel + "\u7EA7\u8BD5\u62DB \xB7 B \u6362\u88C5\uFF0C\u5411\u53F3\u9047\u654C" : this.route.name + " \xB7 \u5411\u53F3\u8FDB\u5165" + this.route.zones[0]);
    this.onUI();
  }
  restat(p) {
    p.level = levelOf(p.base + p.earned);
    const equipped = p.bag.filter(
      (it) => p.gear[templates[it.name].slot] === it.id
    );
    const sum = (stat) => equipped.reduce((v, it) => v + total(it, p.job, stat), 0);
    p.maxHp = [120, 120, 100, 132][p.style] + [5, 5, 4, 6][p.style] * (p.level - 1) + sum("hp");
    p.maxMp = [60, 60, 90, 54][p.style] + [2, 2, 3, 2][p.style] * (p.level - 1) + sum("mp");
    p.hpRegen = sum("hpRegen");
    p.mpRegen = sum("mpRegen");
    p.atk = [20, 26, 20, 16][p.style] + 2 * (p.level - 1) + sum("atk");
    p.armor = [8, 8, 5, 10][p.style] + Math.floor((p.level - 1) / 4) + sum("armor");
  }
  equip(p, n) {
    const item = p.bag.find((it) => it.id === n);
    if (p.dead || !item || templates[item.name].slot === "weapon" && templates[item.name].job !== p.job)
      return;
    let ratio = p.hp / p.maxHp;
    if (templates[item.name].slot === "weapon") {
      cancelCast(p);
      p.swing = 0;
      p.guard = 0;
      p.buffer = 0;
    }
    p.gear[templates[item.name].slot] = item.id;
    if (templates[item.name].slot === "weapon" && p.job === "\u5251\u58EB")
      p.style = Number(item.name === "\u538B\u8231\u91CD\u5251");
    this.styles[p.id] = p.style;
    this.restat(p);
    p.hp = p.maxHp * ratio;
    p.mp = Math.min(p.mp, p.maxMp);
    if (!this.practice) this.save(p);
    this.onUI();
  }
  stance(p) {
    if (p.dead || p.job !== "\u5251\u58EB") return;
    cancelCast(p);
    p.swing = 0;
    p.guard = 0;
    p.buffer = 0;
    delete p.gear.weapon;
    p.style = 1 - p.style;
    this.styles[p.id] = p.style;
    this.restat(p);
    p.hp = Math.min(p.hp, p.maxHp);
    p.mp = Math.min(p.mp, p.maxMp);
    if (!this.practice) this.save(p);
    this.onUI();
  }
  sell(p, ids) {
    if (this.state !== "bag" || !p) return;
    const wanted = new Set(ids), items = unequipped(p).filter((it) => wanted.has(it.id));
    const sold = new Set(items.map((it) => it.id));
    p.bag = p.bag.filter((it) => !sold.has(it.id));
    p.bag.push(...p.reserve.splice(0, Math.max(0, capacity - p.bag.length)));
    p.gold += items.reduce((n, it) => n + saleValue(it), 0);
    if (items.length && !this.practice) this.save(p);
    this.onUI();
  }
  clearKeys() {
    this.held.clear();
    this.pressed.clear();
    this.runKey.clear();
    this.lastTap.clear();
  }
  key(code, down) {
    if (!down) {
      this.held.delete(code);
      this.runKey.delete(code);
      return;
    }
    if (this.held.has(code)) return;
    this.held.add(code);
    this.pressed.add(code);
    if (this.time - (this.lastTap.get(code) ?? -1) < 0.24)
      this.runKey.add(code);
    this.lastTap.set(code, this.time);
  }
  show(s) {
    this.state = s;
    this.clearKeys();
    this.onUI();
  }
  zoneName() {
    return this.route.zones[Math.min(this.stage, 3)];
  }
  objective() {
    if (this.awaitExit)
      return this.practice ? "\u8D70\u5230\u8DEF\u724C\u7ED3\u675F\u7EC3\u4E60" : "\u62FE\u53D6\u6218\u5229\u54C1\uFF0C\u524D\u5F80\u53F3\u4FA7\u90AE\u94C3";
    if (!this.lock)
      return this.players.some(
        (p) => !p.dead && p.x >= stages[this.stage].a && p.x <= stages[this.stage].b
      ) ? "\u7B49\u5F85\u961F\u53CB\u5230\u8FBE\u5165\u53E3" : "\u5411\u53F3\u524D\u8FDB  \u203A";
    return "\u6218\u6597\u4E2D\u3000" + (this.enemies.length + this.queue.length) + " \u654C";
  }
  give(p, xp) {
    if (p.dead) return;
    const lv = p.level;
    p.earned += xp;
    this.restat(p);
    if (lv < p.level) {
      this.say(
        p.id + 1 + "P \u5347\u81F3 " + p.level + " \u7EA7" + ({
          2: " \xB7 \u53CC\u51FB\u65B9\u5411\u5954\u8DD1",
          4: " \xB7 \u4E8C\u6BB5\u8DF3",
          5: " \xB7 " + techniques[p.style][0],
          10: " \xB7 " + techniques[p.style][1],
          20: " \xB7 " + techniques[p.style][2],
          50: " \xB7 " + techniques[p.style][3]
        }[p.level] || "")
      );
      this.sound("level");
    }
  }
  setPos(p, x, y) {
    const b = p.zone.body;
    const vx = b.velocity.x, vy = b.velocity.y;
    b.reset(x, y - 19);
    b.setVelocity(vx, vy);
    p.x = x;
    p.y = y;
  }
  beginWave(index) {
    this.wave = index;
    this.waveSpawn = 0;
    this.queue = expandWave(this.route.waves[index]);
    if (index === this.wildWave && !this.wildDefeated)
      this.queue.splice(1, 0, "lost");
    this.spawnWait = 0;
    this.say(
      index >= 3 ? this.route.chiefs[index - 3] : this.zoneName() + " \xB7 " + (index === 2 ? "\u7B2C\u4E8C\u6CE2" : "\u7B2C\u4E00\u6CE2")
    );
  }
  spawn() {
    const kind = this.queue.shift(), id = ++this.spawnId, st = enemyStats[this.chapter][this.chapter === 0 && this.wave === 0 ? "weak" : kind];
    const x = id % 2 ? this.lock.b - 45 - id % 4 * 18 : this.lock.a + 35 + id % 4 * 18;
    this.enemies.push({
      id,
      chapter: this.chapter,
      spawnKey: kind === "lost" ? "wild" : this.wave + "-" + this.waveSpawn++,
      kind,
      x,
      y: ground,
      hp: Math.round(
        st[0] * (this.players.length === 2 ? kind === "boss" ? 1.6 : kind === "mini" ? 1.4 : kind === "lost" ? 1.35 : 1.25 : 1)
      ),
      armor: st[2],
      xp: st[3],
      dmg: st[1],
      dir: -1,
      state: "arrive",
      timer: 0.6,
      turn: 0,
      flash: 0,
      hit: /* @__PURE__ */ new Set()
    });
    const e = this.enemies.at(-1);
    if (this.practice) e.hp = Math.max(e.hp, 6e3);
    e.max = e.hp;
  }
  attack(p, skill) {
    if (p.swing > 0 || p.rest > 0 || p.climb) return;
    const unlock = [0, 5, 10, 20, 50];
    if (skill && p.level < unlock[skill]) {
      this.say("\u6280\u80FD " + skill + " \u5728 " + unlock[skill] + " \u7EA7\u89E3\u9501");
      return;
    }
    const cost = manaCost(p.style, skill, p.level);
    if (skill && p.cd[skill - 1] > 0) return;
    if (skill && p.mp < cost) {
      this.say(p.id + 1 + "P \xB7 " + techniques[p.style][skill - 1] + "\u9700\u8981 " + cost + " \u70B9\u6CD5\u529B\uFF0C\u5F53\u524D " + Math.floor(p.mp));
      return;
    }
    if (skill) {
      p.mp -= cost;
      p.cd[skill - 1] = cooldowns[skill - 1];
    }
    p.skill = skill;
    if (skill > 0 || p.style === 2) {
      p.buffer = 0;
      this.sound("swing");
      startTechnique(this, p, skill);
      return;
    }
    p.combo = p.restSince !== void 0 && this.time - p.restSince < 0.85 ? (p.combo + 1) % (p.style === 3 ? 4 : 3) : p.style === 3 ? 0 : 1;
    p.swingTime = p.style === 3 ? 0.29 : p.style === 1 ? 0.58 : [0.44, 0.3, 0.34][p.combo];
    const speed = p.style === 3 && p.ironUntil > this.time ? 1.3 : 1;
    p.swingTime /= speed;
    p.restSince = this.time + p.swingTime;
    p.swing = p.swingTime;
    p.hitIds.clear();
    p.rest = p.swingTime + 0.14 / speed;
  }
  weak(e) {
    return e.kind === "boss" && e.state === "rest" && ["dash", "press", "tail"].includes(e.move);
  }
  burst(x, y, r, color, kind, endY = 0, dir = 1) {
    this.bursts.push({ x, y, r, color, kind, endY, dir, life: 0.23 });
  }
  hitEnemy(p, e, power, pet = false) {
    if (e.hp <= 0 || p.dead || e.state === "arrive") return;
    if (!pet) provoke(p, e);
    if (!pet && p.style === 3 && p.ironUntil > this.time) {
      power *= 1.2;
      if (p.ironCounters && e.stagger > 0) {
        const n = (p.ironCounters.get(e.id) ?? 0) + 1;
        p.ironCounters.set(e.id, n);
        power *= n <= 5 ? 2.35 : n <= 8 ? 3.85 : 1;
      }
    }
    const armor = Math.max(0, e.armor);
    const facingShield = e.kind === "beetle" && e.state === "warn" && (p.x - e.x) * e.dir >= 0;
    const wounded = e.woundUntil > this.time;
    if (wounded) {
      e.woundCount = (e.woundCount || 0) + 1;
      power *= 1.4 ** e.woundCount;
    }
    if (e.vulnerableUntil > this.time && Math.random() < 0.5) wound(this, e);
    const damage = Math.max(
      1,
      Math.round(
        power * 100 / (100 + armor) * (e.kind === "boss" ? this.weak(e) ? 1.45 : 0.8 : facingShield ? 0.55 : 1)
      )
    );
    e.hp -= damage;
    e.recoil = p.face;
    e.flash = 0.12;
    this.float(e.x, e.y - 37, String(damage), pet ? "#b8e991" : "#ffe3a9");
    this.impacts.push({
      x: e.x,
      y: e.y - 23,
      dir: p.face,
      heavy: !!p.skill && !pet,
      age: 0
    });
    if (e.kind === "boss" && this.chapter && e.hp <= e.max * 0.65 && !e.called && e.hp <= 0) {
      e.called = true;
      this.queue.push(...expandWave(this.route.reinforcements));
      this.spawnWait = 0;
    }
    if (e.hp > 0) return;
    this.remnants.push({ actor: { ...e }, dir: p.face, age: 0 });
    if (pet) grow(p.pet, e.xp);
    else {
      p.kills++;
      this.give(p, e.xp);
    }
    for (const q of this.players)
      if (q.pet && !q.pet.dead && e.assists?.has(q.id) && !(pet && q === p))
        grow(q.pet, Math.floor(e.xp * 0.3));
    if (e.kind === "lost") {
      this.wildDefeated = true;
      const results = [];
      for (const q of this.players)
        if (q.petXp === null) {
          const success = Math.random() < 0.6;
          if (success) {
            q.petXp = 0;
            if (!this.practice) this.save(q);
          }
          results.push(q.id + 1 + "P " + (success ? "\u6355\u83B7\u6210\u529F" : "\u672A\u80FD\u6355\u83B7"));
        }
      this.say("\u8FF7\u5931\u82D4\u7532\u9F9F \xB7 " + (results.join(" \uFF0F ") || "\u5DF2\u6536\u5F55"));
      return;
    }
    this.loot(e);
    if (e.kind === "boss") {
      this.bossDead = true;
      this.sound("level");
    }
  }
  float(x, y, text, color) {
    this.effects.push({ x, y, text, color, life: 0.65 });
  }
  loot(e) {
    const big = e.kind === "boss", mini = e.kind === "mini";
    const items = [];
    const gem = (v) => ({ type: "gem", v: v + 10 * this.chapter });
    const bottle = (type, v) => ({ type, v });
    const gear = () => ({
      type: "gear",
      v: rollItem(
        this.chapter === 2 ? "\u4E2D\u7EA7" : "\u4F4E\u7EA7",
        this.chapter === 2 ? 4 : 2,
        big ? "boss" : mini ? "mini" : "mob",
        false,
        void 0,
        this.chapter
      )
    });
    if (big || mini) {
      for (let i = 0; i < (big ? 6 : 4); i++) items.push(gem(i < 3 ? 10 : 20));
      if (big) {
        items.push(
          bottle("hp", [0.3, 0.5, 0.8][Math.floor(Math.random() * 3)]),
          bottle("mp", [0.3, 0.5, 0.8][Math.floor(Math.random() * 3)])
        );
        if (Math.random() < gearChance.boss) {
          const first = gear();
          first.v.q = this.chapter === 2 ? 4 : 2;
          items.push(first, gear());
        }
      } else {
        items.push(
          bottle(
            Math.random() < 0.5 ? "hp" : "mp",
            Math.random() < 0.5 ? 0.15 : 0.3
          )
        );
        if (Math.random() < gearChance.mini) items.push(gear());
      }
    } else {
      if (Math.random() < 0.25) items.push(gem(Math.random() < 0.75 ? 10 : 20));
      for (const [k, pr] of [
        ["hp", 0.08],
        ["mp", 0.06]
      ])
        if (Math.random() < pr) {
          const roll = Math.random();
          items.push(
            bottle(
              k,
              roll < 0.7 ? 0.15 : roll < 0.93 ? 0.3 : roll < 0.99 ? 0.5 : 0.8
            )
          );
        }
      if (Math.random() < gearChance.mob) items.push(gear());
    }
    const alive = this.players.filter((p) => !p.dead);
    let gearIndex = 0;
    items.forEach((it, i) => {
      if (it.type === "gear") {
        it.key = e.spawnKey + "-" + gearIndex;
        if (this.claimedGear.has(it.key)) {
          gearIndex++;
          return;
        }
      }
      if (big && it.type === "gear")
        it.owner = alive[gearIndex++ % alive.length]?.id;
      if (!big && it.type === "gear") gearIndex++;
      this.drops.push({
        ...it,
        x: clamp2(
          e.x + (i - (items.length - 1) / 2) * 13,
          this.lock.a + 9,
          this.lock.b - 9
        ),
        y: ground - 1
      });
    });
  }
  pickup(p) {
    if (p.dead) return false;
    let full = false;
    let best, dist = 30;
    for (const d of this.drops) {
      let dd = Math.hypot(d.x - p.x, d.y - p.y);
      if (dd > dist || d.owner !== void 0 && d.owner !== p.id && this.players.some((q) => q.id === d.owner && !q.dead) || d.type === "hp" && p.hp >= p.maxHp || d.type === "mp" && p.mp >= p.maxMp)
        continue;
      if (d.type === "gear" && p.bag.length >= capacity) {
        full = true;
        continue;
      }
      best = d;
      dist = dd;
    }
    if (!best) {
      if (full) this.say("\u88C5\u5907\u5DF2\u6EE1 \xB7 B \u6253\u5F00\u80CC\u5305\u51FA\u552E");
      return false;
    }
    this.drops.splice(this.drops.indexOf(best), 1);
    let msg = "";
    if (best.type === "gem") {
      this.give(p, best.v);
      msg = "\u7ECF\u9A8C +" + best.v;
    } else if (best.type === "gear") {
      this.claimedGear.add(best.key);
      p.bag.push(best.v);
      if (!this.practice) this.save(p);
      msg = best.v.name + " \xB7 B \u88C5\u5907";
    } else {
      const hp = best.type === "hp", k = hp ? "hp" : "mp", max = hp ? p.maxHp : p.maxMp;
      p[k] = Math.min(max, p[k] + Math.ceil(max * best.v));
      msg = hp ? "\u6062\u590D\u751F\u547D" : "\u6062\u590D\u6CD5\u529B";
    }
    this.float(p.x, p.y - 45, msg, "#a2e0ba");
    this.sound("pick");
    return true;
  }
  hurt(p, raw, sourceX, source) {
    if (p.dead || p.inv > 0) return;
    provoke(p, source);
    let dmg = Math.round(raw * Math.max(0.3, 100 / (100 + p.armor)));
    const charge = p.activeCast?.i === 5 && p.activeCast.age >= 0.25 && p.activeCast.age < 0.77;
    const tough = p.toughUntil > this.time || p.ironUntil > this.time;
    if (charge || tough) dmg = Math.round(dmg * (charge && p.activeCast.up ? 0.3 : 0.5));
    if (source && source.kind && !charge && !(tough && Math.random() < 0.5) && p.activeCast && ["mini", "boss", "lost"].includes(source.kind)) {
      cancelCast(p);
      p.rest = 0.24;
    }
    if (p.shieldTime > 0) {
      const n = Math.min(dmg, p.shield);
      p.shield -= n;
      dmg -= n;
    }
    p.hp = Math.max(0, p.hp - dmg);
    p.inv = 1;
    p.rescue = 0;
    this.float(p.x, p.y - 55, "\u2212" + dmg, "#ffac95");
    this.sound("hurt");
    if (p.hp === 0) {
      cancelCast(p);
      p.toughUntil = 0;
      p.ironUntil = 0;
      p.ironCounters = null;
      p.dead = true;
      killSpirit(p.pet);
      p.earned = 0;
      p.swing = 0;
      p.climb = false;
      this.restat(p);
      p.zone.body.setVelocity(0, 0);
      p.zone.body.allowGravity = false;
      this.setPos(p, p.x, ground);
      this.say("\u4FE1\u5DEE\u5012\u5730 \xB7 \u672C\u5173\u7ECF\u9A8C\u6E05\u96F6");
    }
  }
  hazard(e, type, x, w, h, delay, life, damage, vx = 0) {
    this.hazards.push({
      type,
      source: e,
      x,
      w,
      h,
      delay,
      life,
      damage,
      vx,
      hit: /* @__PURE__ */ new Set()
    });
  }
  enemyTick(e, dt) {
    if (e.hp <= 0 || controlEnemy(this, e, dt)) return;
    if (e.stagger > 0) {
      e.stagger = Math.max(0, e.stagger - dt);
      e.flash = Math.max(0, e.flash - dt);
      return;
    }
    if (e.flash > 0.055 && (e.kind === "crab" || e.kind === "shell")) {
      e.flash = Math.max(0, e.flash - dt);
      return;
    }
    e.timer -= (e.chillUntil > this.time && ["warn", "active", "rest"].includes(e.state) ? 0.5 : 1) * dt;
    e.flash = Math.max(0, e.flash - dt);
    const alive = this.players.filter((p) => !p.dead);
    if (!alive.length || e.hp <= 0) return;
    let target = alive.reduce(
      (a, b) => Math.abs(a.x - e.x) < Math.abs(b.x - e.x) ? a : b
    );
    const dx = target.x - e.x;
    const boss = e.kind === "boss", mini = e.kind === "mini";
    if (boss && this.chapter && !e.called && e.hp <= e.max * 0.65) {
      e.called = true;
      this.queue.push(...expandWave(this.route.reinforcements));
      this.spawnWait = 0;
      e.state = "rest";
      e.timer = 1.4;
      e.move = "summon";
      this.say(this.route.chiefs[1] + " \xB7 \u63F4\u519B\u8FDB\u573A");
    }
    if (e.state === "arrive" || e.state === "rest") {
      if (e.timer <= 0) {
        e.state = "approach";
        e.timer = 0.3;
      }
      return;
    }
    if (e.state === "approach") {
      e.dir = dx >= 0 ? 1 : -1;
      const range = e.kind === "moth" ? 172 : boss ? this.chapter ? 113 : 235 : mini ? 90 : e.kind === "shell" ? 68 : 40;
      if (Math.abs(dx) > range) {
        e.gait = (e.gait ?? e.id * 0.71) + dt * (e.kind === "shell" ? 8.3 : 11);
        const lift = e.kind === "shell" ? Math.max(0, Math.sin(e.gait)) : 0;
        e.y = ground - 11 * lift;
        const pace = e.kind === "shell" ? 0.64 + 0.76 * lift : 0.84 + 0.3 * Math.abs(Math.sin(e.gait));
        e.x += e.dir * (boss ? 83 : mini ? 63 : 42 + e.id % 4 * 5) * dt * pace;
        return;
      }
      e.y = ground;
      if (e.timer > 0) return;
      e.state = "warn";
      e.timer = boss ? 0.92 : mini ? 0.7 : 0.55;
      e.hit.clear();
      let moves = boss ? e.hp < 0.35 * e.max ? ["fall", "dash", "claw", "wave"] : e.hp < 0.7 * e.max ? ["wave", "claw", "dash"] : ["dash", "claw"] : mini ? ["claw", "wave", "hook"] : [e.kind === "shell" ? "rush" : "claw"];
      if (this.chapter === 1 && boss) moves = ["claw", "fall", "rope", "press"];
      if (this.chapter === 2 && boss)
        moves = ["wave", "stomp", "stones", "tail"];
      if (this.chapter === 1 && mini) moves = ["claw", "fall", "dash"];
      if (this.chapter === 2 && mini) moves = ["rush", "stomp", "hook"];
      if (e.kind === "moth") moves = ["mist"];
      if (e.kind === "beetle") moves = ["rush"];
      if (e.kind === "lost") moves = ["rush", "stomp", "hook"];
      e.move = moves[e.turn++ % moves.length];
      e.aim = target.x;
      if (e.move === "fall") e.timer = 1.15;
      if (boss && e.move === "wave") e.timer = 0.85;
      if (e.move === "mist") e.timer = 0.65;
      if (["press", "stomp", "tail", "rope", "stones"].includes(e.move))
        e.timer = 1.05;
      e.windup = e.timer;
      if (e.move === "press" || e.move === "stomp") {
        const wide = e.move === "press" ? 95 : 56;
        this.hazard(
          e,
          "fall",
          e.x + e.dir * 34,
          wide,
          74,
          e.timer,
          0.2,
          boss ? this.chapter === 1 ? 94 : 96 : 68
        );
        if (e.move === "stomp")
          this.hazard(
            e,
            "fall",
            e.x - e.dir * 38,
            wide,
            66,
            e.timer + 0.27,
            0.2,
            boss ? 96 : 68
          );
      }
      if (e.move === "rope") {
        const half = (this.lock.b - this.lock.a) / 2;
        for (let i = 0; i < 2; i++)
          this.hazard(
            e,
            "rope",
            this.lock.a + half * (i + 0.5),
            half - 22,
            19,
            e.timer + i * 0.55,
            0.2,
            72
          );
      }
      if (e.move === "stones") {
        for (const shift of [-76, 0, 76])
          this.hazard(e, "fall", target.x + shift, 32, 93, e.timer, 0.2, 84);
      }
      if (e.move === "fall") {
        for (const [i, shift] of (this.chapter === 0 ? [-34, 34] : boss && e.hp < e.max * 0.35 ? [-35, 35] : [0]).entries())
          this.hazard(
            e,
            "fall",
            target.x + shift,
            42,
            100,
            e.timer + (this.chapter ? i * 0.3 : 0),
            0.2,
            this.chapter ? boss ? 82 : 53 : 70
          );
      }
      if (e.move === "dash" || e.move === "rush")
        this.hazard(e, "warning", e.x + e.dir * 56, 112, 1, e.timer, 0, 0);
      return;
    }
    if (e.state === "warn") {
      if (e.timer > 0) return;
      e.state = "active";
      e.timer = e.move === "dash" ? 2 : e.move === "rush" ? 0.4 : 0.24;
      if (boss || mini) this.sound(e.move === "dash" ? "swing" : "heavyHit");
      if (e.move === "mist")
        this.hazard(
          e,
          "mist",
          e.x + e.dir * 15,
          18,
          30,
          0,
          2.15,
          e.dmg,
          e.dir * 117
        );
      if (e.move === "tail")
        this.hazard(e, "claw", e.x - e.dir * 13, 132, 52, 0, 0.2, 116);
      if (this.chapter === 2 && boss && e.move === "wave" && e.hp < e.max * 0.35)
        this.hazard(e, "wave", e.x, 29, 21, 0.9, 2.8, 78, e.dir * 210);
      if (e.move === "wave")
        this.hazard(
          e,
          "wave",
          e.x,
          26,
          19,
          0,
          2.8,
          this.chapter ? e.dmg : boss ? 48 : 42,
          e.dir * 210
        );
      if (e.move === "claw" || e.move === "hook")
        this.hazard(
          e,
          "claw",
          e.x + e.dir * (e.move === "hook" ? -14 : 22),
          mini || boss ? 98 : 52,
          mini || boss ? 42 : 33,
          0,
          0.15,
          this.chapter ? e.dmg : boss ? 54 : mini ? e.move === "hook" ? 48 : 36 : e.dmg
        );
      return;
    }
    if (e.move === "dash" || e.move === "rush") {
      if (e.move === "rush")
        e.y = ground - 13 * Math.max(0, Math.sin(Math.PI * e.timer / 0.4));
      e.x += e.dir * (boss ? 490 : 189) * dt;
      for (const p of alive) {
        const pet = p.pet, key = "pet" + p.id;
        if (pet && !pet.dead && !e.hit.has(key) && Math.abs(pet.x - e.x) < 27 && pet.y > ground - 35) {
          hurtSpirit(p, e, e.dmg);
          e.hit.add(key);
        }
      }
      for (const p of alive)
        if (!e.hit.has(p.id) && Math.abs(p.x - e.x) < (boss ? 32 : 21) && p.y > ground - (boss ? 36 : 24)) {
          this.hurt(p, boss && this.chapter === 0 ? 62 : e.dmg, e.x, e);
          e.hit.add(p.id);
        }
      if (e.x <= this.lock.a + 24 || e.x >= this.lock.b - 24) {
        e.x = clamp2(e.x, this.lock.a + 24, this.lock.b - 24);
        e.timer = 0;
      }
    }
    if (e.timer <= 0) {
      e.y = ground;
      e.state = "rest";
      e.timer = e.move === "press" ? 3.6 : e.move === "tail" ? 4 : e.move === "mist" ? 1.2 : boss && e.move === "dash" ? 3.8 : mini && e.move === "hook" ? 1.8 : boss ? 0.9 : 0.68;
    }
  }
  tick(dt) {
    if (this.state !== "play") return;
    if (this.freezeFrames > 0) {
      this.freezeFrames--;
      return;
    }
    this.shake = Math.max(0, this.shake - dt);
    this.impacts.forEach((v) => v.age += dt);
    this.impacts = this.impacts.filter((v) => v.age < 0.16);
    this.remnants.forEach((v) => v.age += dt);
    this.remnants = this.remnants.filter((v) => v.age < 0.18);
    this.time += dt;
    this.noticeTime -= dt;
    let living = this.players.filter((p) => !p.dead);
    if (!living.length) {
      this.show("defeat");
      return;
    }
    if (!this.lock && !this.awaitExit && living.every((p) => p.x >= stages[this.stage].a && p.x <= stages[this.stage].b)) {
      this.lock = this.practice ? { ...stages[0], b: stages[0].a + 640 } : stages[this.stage];
      this.beginWave([0, 1, 3, 4][this.stage]);
      for (const p of this.players)
        if (p.dead) this.setPos(p, this.lock.a + 12, ground);
    }
    if (this.lock && this.queue.length) {
      this.spawnWait -= dt;
      if (this.spawnWait <= 0) {
        this.spawn();
        this.spawnWait = this.waveSpawn >= 10 ? 0.45 : 0.06;
      }
    }
    for (const p of living) {
      const k = keys[p.id], b = p.zone.body;
      const dir = Number(this.held.has(k.right)) - Number(this.held.has(k.left));
      p.shieldTime = Math.max(0, p.shieldTime - dt);
      if (!p.shieldTime) p.shield = 0;
      p.inv = Math.max(0, p.inv - dt);
      p.guard = Math.max(0, p.guard - dt);
      p.rest = Math.max(0, p.rest - dt);
      p.cd = p.cd.map((v) => Math.max(0, v - dt));
      if (p.hpRegen > 0) p.hp = Math.min(p.maxHp, p.hp + dt * p.hpRegen);
      if (p.mpRegen > 0) p.mp = Math.min(p.maxMp, p.mp + dt * p.mpRegen);
      const ladder = routeDecks(this.chapter).find(
        ([a, _b, y, bottom]) => Math.abs(p.x - a - 12) < 13 && p.y >= y - 2 && p.y <= bottom + 1
      );
      const down = this.pressed.has(k.down), took = down && this.pickup(p);
      if (took) p.blockDown = true;
      if (!this.held.has(k.down)) p.blockDown = false;
      if (ladder && !p.activeCast && (this.held.has(k.down) && !p.blockDown || this.held.has(k.up)))
        p.climb = true;
      if (!ladder || dir) p.climb = false;
      if (p.climb) p.ladder = ladder;
      if (p.climb && (p.y <= ladder[2] && this.held.has(k.up) || p.y >= ladder[3] && this.held.has(k.down)))
        p.climb = false;
      if (this.pressed.has(k.jump) && !p.activeCast && (p.climb || p.jumps < (p.level >= 4 ? 2 : 1))) {
        p.climb = false;
        b.setVelocityY(-302);
        p.jumps++;
        this.sound("jump");
      }
      b.allowGravity = !p.climb;
      if (p.climb) {
        const vertical = Number(this.held.has(k.down) && !p.blockDown) - Number(this.held.has(k.up));
        b.setVelocityY(vertical * 105);
      }
      const running = p.level >= 2 && this.runKey.has(dir === 1 ? k.right : k.left);
      b.setVelocityX(
        dir * (running ? 202 : 160) * (p.swing > 0 && p.y >= ground - 1 ? 0.55 : 1)
      );
      p.walk = !!dir;
      if (dir && p.swing <= 0) p.face = dir;
      for (let i = 0; i < 4; i++)
        if (this.pressed.has(k.skills[i])) {
          p.buffer = i + 1;
          p.bufferUntil = this.time + 0.36;
        }
      if (p.buffer && this.time <= p.bufferUntil && p.rest <= 0 && p.swing <= 0) {
        this.attack(p, p.buffer);
        p.buffer = 0;
      }
      if ((this.held.has(k.hit) || this.pressed.has(k.hit)) && !p.guard)
        this.attack(p, 0);
      if (p.swing > 0) {
        p.swing = Math.max(0, p.swing - dt);
        if (!p.activeCast) combatTick(this, p);
        else {
          b.setVelocityX(0);
          p.walk = false;
        }
      }
      p.oldY = p.y;
    }
    this.scene.physics.world.update(this.time * 1e3, dt * 1e3);
    this.scene.physics.world.postUpdate();
    for (const p of living) {
      const b = p.zone.body;
      let x = b.center.x, y = b.bottom;
      const low = this.lock ? this.lock.a : 0, high = this.lock ? this.lock.b : this.awaitExit ? this.practice ? 1100 : 4350 : stages[this.stage].b;
      x = clamp2(x, low, high);
      if (this.lock && living.length === 2) {
        const other = living.find((q) => q !== p);
        x = clamp2(x, other.x - 540, other.x + 540);
      }
      if (p.climb) {
        const d = p.ladder;
        if (d) {
          if (y <= d[2]) {
            y = d[2];
            b.setVelocityY(0);
            p.jumps = 0;
          }
          if (y >= d[3]) {
            y = d[3];
            b.setVelocityY(0);
            p.jumps = 0;
          }
        }
      } else if (b.velocity.y >= 0) {
        let floor = ground;
        for (const [a, z, h] of routeDecks(this.chapter))
          if (x >= a && x <= z && p.oldY <= h + 1 && y >= h)
            floor = Math.min(floor, h);
        if (y >= floor) {
          y = floor;
          b.setVelocityY(0);
          p.jumps = 0;
        }
      }
      if (p.climb) p.climbDistance += Math.abs(y - p.y);
      else if (p.walk) p.stride += Math.abs(x - p.x);
      if (x !== b.center.x || y !== b.bottom) this.setPos(p, x, y);
      else {
        p.x = x;
        p.y = y;
      }
    }
    techniquesTick(this, dt);
    boltTick(this, dt);
    for (const p of living) spiritTick(this, p, dt);
    this.bursts = this.bursts.filter((v) => (v.life -= dt) > 0);
    this.enemies = this.enemies.filter((e) => e.hp > 0);
    for (const e of this.enemies) this.enemyTick(e, dt);
    for (const h of this.hazards) {
      h.delay -= dt;
      if (h.delay > 0) continue;
      h.life -= dt;
      h.x += h.vx * dt;
      for (const p of living) {
        const pet = p.pet, key = "pet" + p.id;
        if (h.damage && pet && !pet.dead && !h.hit.has(key) && Math.abs(pet.x - h.x) < h.w / 2 + 6 && pet.y > ground - h.h) {
          hurtSpirit(p, h.source, h.damage);
          h.hit.add(key);
        }
      }
      if (h.damage > 0) {
        for (const p of living)
          if (!h.hit.has(p.id) && Math.abs(p.x - h.x) < h.w / 2 + 6 && p.y > ground - h.h) {
            this.hurt(p, h.damage, h.x, h.source);
            h.hit.add(p.id);
          }
      }
    }
    this.hazards = this.hazards.filter((h) => h.life > 0 || h.delay > 0);
    for (const p of this.players)
      if (p.dead && !this.bossDead) {
        const friend = this.players.find(
          (q) => !q.dead && q !== p && Math.hypot(q.x - p.x, q.y - p.y) < 25 && q.inv < 0.1 && !q.walk
        );
        p.rescue = friend ? p.rescue + dt : 0;
        if (p.rescue >= 2) {
          p.dead = false;
          p.hp = p.maxHp * 0.4;
          p.inv = 2;
          p.rescue = 0;
          this.say("\u961F\u53CB\u5DF2\u6276\u8D77");
        }
      }
    if (this.lock && !this.enemies.length && !this.queue.length) {
      if (this.wave === 1) this.beginWave(2);
      else {
        this.lock = null;
        if (this.practice || this.stage === 3) {
          this.awaitExit = true;
          this.say(
            this.practice ? "\u6728\u6869\u5761\u5DF2\u6E05\u573A \xB7 \u5411\u53F3\u5230\u8DEF\u724C" : this.route.name + "\u5DF2\u6E05\u573A \xB7 \u62FE\u53D6\u6218\u5229\u54C1\u540E\u5411\u53F3\u79BB\u573A"
          );
        } else {
          this.stage++;
          if (this.stage === 3) {
            this.checkpoint = true;
            this.say("\u4FE1\u6807\u5DF2\u70B9\u4EAE \xB7 \u5411\u53F3\u7EE7\u7EED");
          } else this.say("\u95F8\u95E8\u5347\u8D77 \xB7 \u5411\u53F3\u7EE7\u7EED");
        }
      }
    }
    living = this.players.filter((p) => !p.dead);
    if (this.awaitExit && living.length && living.every((p) => p.x > (this.practice ? 980 : 4240))) {
      if (!this.practice)
        for (const p of this.players) {
          p.cleared = Math.max(p.cleared, this.chapter + 1);
          if (p.dead) this.save(p);
        }
      if (!this.practice)
        for (const p of living) {
          p.base += p.earned;
          p.wins++;
          p.cleared = Math.max(p.cleared, this.chapter + 1);
          if (p.pet && !p.pet.dead) p.petXp = p.pet.base + p.pet.earned;
          this.save(p);
        }
      this.sound("level");
      this.show("win");
    }
    if (living.length) {
      let target = clamp2(
        living.reduce((s, p) => s + p.x, 0) / living.length - 300,
        0,
        3730
      );
      if (this.lock)
        target = clamp2(target, this.lock.a - 34, this.lock.b - 606);
      this.cam += (target - this.cam) * Math.min(1, dt * 7);
    }
    for (const f of this.effects) {
      f.y -= dt * 19;
      f.life -= dt;
    }
    this.effects = this.effects.filter((f) => f.life > 0);
    this.pressed.clear();
  }
  retry() {
    if (!this.checkpoint) {
      const claimed = new Set(this.claimedGear);
      this.start(this.players.length, this.practice, this.chapter, true);
      this.claimedGear = claimed;
      return;
    }
    this.freezeFrames = 0;
    this.shake = 0;
    this.impacts = [];
    this.remnants = [];
    this.enemies = [];
    this.drops = [];
    this.queue = [];
    this.hazards = [];
    this.effects = [];
    this.lock = null;
    this.stage = 3;
    this.casts = [];
    this.bolts = [];
    this.bursts = [];
    this.bossDead = false;
    this.awaitExit = false;
    this.players.forEach((p) => {
      cancelCast(p);
      p.toughUntil = 0;
      p.ironUntil = 0;
      p.ironCounters = null;
      p.dead = false;
      p.earned = 0;
      this.restat(p);
      p.hp = p.maxHp;
      p.mp = p.maxMp;
      p.inv = 1;
      p.swing = 0;
      p.rescue = 0;
      p.climb = false;
      p.jumps = 0;
      p.guard = 0;
      p.shield = 0;
      p.shieldTime = 0;
      p.buffer = 0;
      p.rest = 0;
      p.cd = [0, 0, 0, 0];
      p.zone.body.setVelocity(0, 0);
      this.setPos(p, 3155 + p.id * 25, ground);
      if (p.pet) p.pet = createSpirit(p);
    });
    this.show("play");
    this.say("\u4ECE\u4FE1\u6807\u7EE7\u7EED \xB7 \u5411\u53F3\u8FCE\u6218\u5173\u5E95\u9996\u9886");
  }
};

// src/authority.ts
function simulationScene() {
  const bodies = /* @__PURE__ */ new Set();
  const add = { zone(x, y, w, h) {
    const body = {
      center: { x, y },
      bottom: y + h / 2,
      velocity: { x: 0, y: 0 },
      allowGravity: true,
      reset(a, b) {
        this.center = { x: a, y: b };
        this.bottom = b + h / 2;
      },
      setVelocity(a, b) {
        this.velocity = { x: a, y: b };
      },
      setVelocityX(a) {
        this.velocity.x = a;
      },
      setVelocityY(b) {
        this.velocity.y = b;
      }
    };
    bodies.add(body);
    return { body, destroy() {
      bodies.delete(body);
    } };
  } };
  const world = { update(_time, ms) {
    const dt = ms / 1e3;
    for (const b of bodies) {
      if (b.allowGravity) b.velocity.y += 780 * dt;
      b.center.x += b.velocity.x * dt;
      b.center.y += b.velocity.y * dt;
      b.bottom += b.velocity.y * dt;
    }
  }, postUpdate() {
  } };
  return { add, physics: { add: { existing() {
  } }, world } };
}
function run(profiles, chapter) {
  const game = new Ferry(simulationScene());
  game.readProfile = (id) => profiles[id];
  game.styles = profiles.map((v) => v.style);
  const dirty = /* @__PURE__ */ new Set();
  game.save = (p) => {
    dirty.add(p.id);
  };
  game.start(profiles.length, false, chapter);
  return { game, dirty };
}
function applyKeys(game, seat, held, edges) {
  const map = keys[seat], codes = [map.left, map.right, map.up, map.down, map.jump, map.hit, ...map.skills];
  codes.forEach((code, i) => {
    const mask = 1 << i;
    if (edges & mask) {
      game.key(code, false);
      game.key(code, true);
    }
    game.key(code, Boolean(held & mask));
  });
}
var scalar = (o) => Object.fromEntries(Object.entries(o).filter(([, v]) => v === null || ["boolean", "string", "number"].includes(typeof v)));
function frame(g) {
  return {
    ...scalar(g),
    zone: g.zoneName(),
    goal: g.objective(),
    lock: g.lock,
    players: g.players.map((p) => {
      const { gold, ...publicStats } = scalar(p);
      return {
        ...publicStats,
        castPose: p.castPose,
        gear: p.gear,
        bag: p.bag.filter((v) => Object.values(p.gear).includes(v.id)),
        pet: p.pet ? scalar(p.pet) : null
      };
    }),
    enemies: g.enemies.map((e) => ({ ...scalar(e), burn: !!e.burn })),
    hazards: g.hazards.map((h) => ({ ...scalar(h) })),
    drops: g.drops,
    remnants: g.remnants.map((f) => ({ ...scalar(f), actor: scalar(f.actor) })),
    impacts: g.impacts,
    bursts: g.bursts,
    effects: g.effects,
    bolts: g.bolts.map(scalar),
    casts: g.casts.map((c) => ({ ...scalar(c), track: { origin: c.track.origin, fx: c.track.fx }, liveFx: c.liveFx }))
  };
}
function saved(p) {
  return { style: p.style, xp: p.base, cleared: p.cleared, wins: p.wins, bag: p.bag, reserve: p.reserve, gear: p.gear, petXp: p.petXp, gold: p.gold };
}
// Annotate the CommonJS export names for ESM import in node:
0 && (module.exports = {
  applyKeys,
  frame,
  levelOf,
  manaCost,
  run,
  saleValue,
  saved,
  statBlock,
  templates
});
