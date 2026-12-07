import {drawCastEffects} from "./skill-effects";
import {drawDressed,drawPortrait} from "./outfit";
import {progress} from "./growth";
import { quality, templates } from "./gear";
import { images } from "./images";
// Original pixel artwork. World coordinates are integer-aligned before drawing.
export const ground = 279;
// Left edge, right edge, standing surface, bottom of its ladder.
export const decks = [
  [290, 387, 228, ground],
  [725, 822, 219, ground],
  [1370, 1512, 229, ground],
  [1460, 1570, 177, 229],
  [1760, 1890, 218, ground],
  [2500, 2660, 225, ground],
  [2595, 2725, 167, 225],
  [2680, 2780, 115, 167],
  [3500, 3615, 224, ground],
  [3980, 4095, 224, ground],
];
const ink = "#162e37",
  gold = "#f3ba68";
let c: CanvasRenderingContext2D;
function rect(x: number, y: number, w: number, h: number, color: string) {
  c.fillStyle = color;
  c.fillRect(Math.round(x), Math.round(y), w, h);
}
function poly(points: number[][], color: string) {
  c.fillStyle = color;
  c.beginPath();
  points.forEach(([x, y], i) =>
    i
      ? c.lineTo(Math.round(x), Math.round(y))
      : c.moveTo(Math.round(x), Math.round(y)),
  );
  c.closePath();
  c.fill();
}
function line(
  x: number,
  y: number,
  a: number,
  b: number,
  color: string,
  width = 1,
) {
  c.strokeStyle = color;
  c.lineWidth = width;
  c.beginPath();
  c.moveTo(Math.round(x), Math.round(y));
  c.lineTo(Math.round(a), Math.round(b));
  c.stroke();
}
function noise(i: number) {
  const a = Math.sin(i * 123.147 + 1.7) * 43758;
  return a - Math.floor(a);
}
function lamp(x: number, y: number, t: number) {
  const g = c.createRadialGradient(x, y, 1, x, y, 31);
  g.addColorStop(0, "#ffcb728a");
  g.addColorStop(1, "#ffc57200");
  c.fillStyle = g;
  c.fillRect(x - 31, y - 31, 62, 62);
  rect(x - 5, y - 6, 10, 12, ink);
  rect(x - 3, y - 4, 6, 8, gold);
  rect(x - 1, y - 2, 2, 3 + (Math.floor(t * 5) % 2), "#ffedb1");
  rect(x - 6, y - 7, 12, 2, "#485753");
}
const cargoDecks = [
  ...decks,
  [330, 440, 175, 228],
  [376, 470, 127, 175],
  [1475, 1560, 125, 177],
  [3540, 3675, 174, 224],
];
const mossDecks = [
  ...cargoDecks,
  [3590, 3698, 125, 174],
  [4030, 4140, 166, 224],
];
const platforms = [decks, cargoDecks, mossDecks];
export function routeDecks(chapter: number) {
  return platforms[chapter];
}
function scene(cam: number, t: number, chapter: number) {
  const parallax = Math.round(cam * 0.172);
  c.drawImage(
    [images.port, images.cargo, images.moss][chapter],
    -parallax,
    -10,
    1296,
    374,
  );
  const haze = c.createLinearGradient(0, 0, 0, 312);
  haze.addColorStop(0, "#e9f0de14");
  haze.addColorStop(0.6, "#d8e5d333");
  haze.addColorStop(1, "#b5d5d320");
  c.fillStyle = haze;
  c.fillRect(0, 0, 640, 360);
  // The illuminated water sits behind the closer moving net floats and deck.
  for (let i = 0; i < 37; i++) {
    const x = ((noise(i + 24) * 1200 - cam * 0.28 + 2500) % 720) - 40;
    const y = 257 + noise(i + 15) * 101,
      shimmer = Math.sin(t * 2.4 + i);
    if (shimmer > 0.25) {
      c.globalAlpha = (shimmer - 0.25) * 0.55;
      rect(x, y, 2 + noise(i + 17) * 13, 1, "#ffe4a9");
    }
  }
  c.globalAlpha = 1;
  for (let i = 0; i < 4; i++) {
    const x = ((((750 + i * 97 + t * 7 - cam * 0.05) % 780) + 780) % 780) - 30,
      y = 43 + i * 8 + Math.sin(t * 0.8 + i) * 3,
      wing = Math.sin(t * 4 + i) * 2;
    line(x - 4, y - 1 - wing, x, y, "#617f89", 0.8);
    line(x, y, x + 5, y - 2 - wing, "#617f89", 0.8);
  }
  for (let i = Math.floor(cam / 154); i <= (cam + 680) / 154; i++) {
    const x = i * 154 - cam - 8;
    rect(x, ground - 22, 4, 22, "#594737");
    rect(x, ground - 22, 2, 22, "#9c8057");
    c.strokeStyle = "#775e44";
    c.lineWidth = 1.3;
    c.beginPath();
    c.moveTo(x + 2, ground - 19);
    c.quadraticCurveTo(x + 76, ground + 1, x + 156, ground - 19);
    c.stroke();
    if (i % 4 === 1) {
      rect(x, ground - 57, 4, 55, "#4e483b");
      line(x, ground - 56, x + 16, ground - 56, "#526158", 2);
      lamp(x + 12, ground - 47, t);
    }
  }
  const width = 325;
  for (let i = Math.floor(cam / width); i <= (cam + 640) / width; i++) {
    c.drawImage(
      images.pier,
      Math.round(i * width - cam),
      ground - 3,
      width + 0.5,
      102,
    );
  }
  for (const [a, b, y, bottom] of routeDecks(chapter)) {
    if (b < cam || a > cam + 640) continue;
    c.drawImage(images.pier, 0, 8, 600, 69, a - cam, y - 1, b - a, 9);
    const x = a + 12 - cam;
    for (const dx of [-6, 6]) {
      rect(x + dx, y + 5, 2.5, bottom - y - 4, "#513d32");
      rect(x + dx, y + 5, 1, bottom - y - 4, "#caab76");
    }
    for (let h = y + 9; h < bottom; h += 8) {
      line(x - 5, h, x + 6, h, "#5a4333", 3);
      line(x - 5, h - 1, x + 6, h - 1, "#ceb385", 1);
    }
  }
}
function oval(x: number, y: number, w: number, h: number, color: string) {
  c.fillStyle = color;
  c.beginPath();
  c.ellipse(x, y, w, h, 0, 0, Math.PI * 2);
  c.fill();
}
function shadow(x: number, y: number, w: number) {
  oval(x, y + 1, w, 2.3, "#312b3170");
}
function crescent(
  cx: number,
  cy: number,
  r: number,
  start: number,
  end: number,
  width: number,
  color: string,
) {
  const points: number[][] = [];
  const n = 13;
  for (let i = 0; i <= n; i++) {
    const a = start + ((end - start) * i) / n;
    points.push([cx + Math.cos(a) * r, cy + Math.sin(a) * r * 0.8]);
  }
  for (let i = n; i >= 0; i--) {
    const a = start + ((end - start) * i) / n,
      rr = r - width * Math.sin((i / n) * Math.PI);
    points.push([cx + Math.cos(a) * rr, cy + Math.sin(a) * rr * 0.8]);
  }
  poly(points, color);
}
function blade(p: any, phase: number) {
  const strong = p.skill || p.combo === 0,
    contact = strong && !p.skill ? 0.43 : 0.34;
  const u = (phase - contact) / 0.26;
  if (u < 0 || u >= 1) return;
  const r = p.skill ? 63 : 47;
  c.save();
  c.globalAlpha = Math.min(1, (1 - u) * 1.8);
  c.translate(5, -29);
  if (p.combo === 2) {
    c.scale(1, -1);
  }
  const a = -1.7 + u * 1.5,
    b = 0.38 + u * 0.52;
  // Contact smear tapers towards both the hilt and the moving tip.
  c.save();
  c.rotate(p.combo === 2 ? 0.34 : p.combo === 0 ? -0.36 : -0.18);
  const tip = r + 7,
    thick = strong ? 6.4 : 4.3;
  poly(
    [
      [3, 2],
      [tip * 0.6, -thick],
      [tip, 0],
      [tip * 0.67, thick * 0.65],
      [12, 3],
    ],
    p.id ? "#4e929e" : "#bd663d",
  );
  poly(
    [
      [5, 1],
      [tip * 0.65, -thick * 0.55],
      [tip, 0],
      [tip * 0.65, thick * 0.33],
    ],
    "#fff7d6",
  );
  c.restore();
  crescent(0, 0, r, a, b, strong ? 8 : 5, p.id ? "#68c8ca" : "#f1a154");
  crescent(0, 0, r - 1, a + 0.17, b - 0.04, strong ? 4 : 2.7, "#fff6cc");
  if (strong)
    crescent(
      -5,
      -2,
      r - 4,
      a + 0.16,
      b - 0.21,
      2,
      p.id ? "#a5ecf3" : "#ffd593",
    );
  c.restore();
}
function hero(p: any, t: number) {
  shadow(p.x, p.jumps ? ground : p.y, 14);
  c.save();
  c.translate(Math.round(p.x), Math.round(p.y));
  c.scale(p.face, 1);
  if (p.castPose?.flip===-1) c.scale(-1,1);
  drawDressed(c,p,t);
  if(!p.castPose && p.swing>0 && p.style<2 && !p.skill)blade(p,1-p.swing/p.swingTime);
  c.restore();
}

const monsterColumns: Record<string, number> = {
  shell: 0,
  crab: 1,
  mini: 2,
  boss: 3,
};
function foe(e: any, t: number, fade = 1) {
  if (
    ["moth", "beetle", "lost"].includes(e.kind) ||
    (e.chapter > 0 && ["mini", "boss"].includes(e.kind))
  ) {
    const wild = e.kind === "lost",
      idx =
        e.kind === "moth"
          ? 0
          : e.kind === "beetle"
            ? 1
            : e.kind === "mini"
              ? e.chapter === 1
                ? 2
                : 3
              : e.chapter === 1
                ? 4
                : 5;
    const size = wild
      ? 59
      : e.kind === "mini"
        ? 77
        : e.kind === "boss"
          ? 115
          : 41;
    const wind = e.state === "warn" ? Math.max(0, 1 - e.timer / e.windup) : 0;
    const stride = e.gait ?? t * 5;
    const fly =
      e.kind === "moth" && e.state !== "rest" ? 8 + 3 * Math.sin(t * 8) : 0;
    c.save();
    c.globalAlpha = fade;
    shadow(e.x, ground, size * 0.28);
    c.translate(e.x, e.y - fly);
    c.scale(e.dir || 1, 1);
    const high = ["fall", "press", "stones", "stomp"].includes(e.move);
    c.translate(
      e.state === "active" ? 4 : -wind * 4,
      -(high ? wind * 7 : 0) - Math.abs(Math.sin(stride)) * 1.3,
    );
    c.rotate(
      (high ? -0.18 : e.move === "tail" ? 0.32 : -0.1) * wind +
        Math.sin(stride) * 0.023 +
        (e.flash > 0 ? -0.09 : 0),
    );
    c.scale(1 + 0.1 * wind, 1 + (high ? 0.08 : -0.15) * wind);
    c.drawImage(
      wild ? images.cast : images.roster,
      wild ? 480 : (idx % 4) * 160,
      wild ? 320 : Math.floor(idx / 4) * 160,
      160,
      160,
      -size / 2,
      -size,
      size,
      size,
    );
    if (wild) {
      c.save();
      c.scale(e.dir || 1, 1);
      label("迷失 · 三阶", 0, -size - 4, "#dcf6ac", 8, "center");
      c.restore();
    }
    c.restore();
    return;
  }
  const col = monsterColumns[e.kind],
    big = col >= 2,
    gait = e.gait ?? t * 7 + (e.id || 0);
  const scale = [0.37, 0.42, 0.43, 0.48][col],
    base = 0;
  const w =
    e.state === "warn"
      ? Math.min(1, Math.max(0, 1 - e.timer / (e.windup || 0.8)))
      : 0;
  let frame = base,
    dx = 0,
    dy = 0,
    angle = 0,
    sx = 1,
    sy = 1;
  const approach = e.state === "approach" || !e.state;
  if (approach) {
    const beat = Math.sin(gait);
    if (col === 0) {
      frame = beat > 0.2 ? 2 : beat < -0.28 ? 1 : 0;
      angle = 0.055 * beat;
    } else {
      frame = col === 1 && beat > 0.3 ? 1 : 0;
      angle = (big ? 0.021 : 0.045) * beat;
      dy = -Math.abs(beat) * (big ? 1.3 : 2);
      sx = 1 + 0.018 * beat;
    }
  } else if (e.state === "warn") {
    const tension = w * w;
    if (e.move === "dash" || e.move === "rush") {
      frame = col === 0 ? 1 : 2;
      sy = 1 - 0.21 * tension;
      dx = -5 * tension;
      angle = -0.06 * tension;
    } else if (e.move === "claw") {
      frame = w > 0.22 ? 1 : 0;
      angle = -0.15 * tension;
      dy = -3 * tension;
    } else if (e.move === "hook") {
      frame = w > 0.18 ? 1 : 0;
      angle = -0.35 * tension;
      sx = 1 - 0.18 * tension;
      dx = -6 * tension;
    } else if (e.move === "wave") {
      frame = w > 0.48 ? 1 : 0;
      angle = Math.sin(w * Math.PI * 3) * 0.16;
      sy = 0.91 + 0.19 * w;
    } else {
      frame = w > 0.12 ? 1 : 0;
      sy = 1 + 0.13 * tension;
      dy = -5 * tension;
      angle = -0.06 * tension;
    }
  } else if (e.state === "active") {
    frame = 2;
    dx = e.move === "dash" ? 2 : 4;
    angle = e.move === "claw" ? 0.16 : 0.03;
  } else if (e.state === "rest" && col === 3 && e.move === "dash") {
    frame = 1;
    angle = 2.85 + Math.sin(t * 12) * 0.06;
    dy = -95;
  } else if (e.state === "rest") {
    frame = e.timer > 0.5 ? 2 : 0;
    sy = 0.95;
  } else if (e.state === "arrive") {
    frame = 1;
    dy = -Math.max(0, e.timer) * 17;
  }
  if (e.flash > 0) {
    dx -= (e.recoil || 1) * e.dir * Math.min(4, e.flash * 35);
    angle -= 0.11;
  }
  c.save();
  c.globalAlpha = fade;
  shadow(e.x, ground, col === 3 ? 38 : col === 2 ? 26 : 12);
  c.translate(Math.round(e.x), Math.round(e.y));
  c.scale(e.dir, 1);
  if (e.state === "warn" && e.move === "hook") {
    c.strokeStyle = "#755238";
    c.lineWidth = 2.5;
    c.beginPath();
    c.moveTo(-10, -24);
    c.bezierCurveTo(-52 * w, -58 * w, -67 * w, 4, -20 * w, -4);
    c.stroke();
  }
  if (e.state === "warn" && e.move === "fall" && w > 0.32) {
    for (let i = 0; i < 5; i++) {
      const f = (w * 2 + i / 5) % 1;
      rect((i - 2) * 9 + Math.sin(i * 4) * 2, -65 - f * 18, 2, 3, "#b4935b");
    }
  }
  if (e.state === "warn" && e.move === "wave") {
    for (let i = 0; i < 2; i++) {
      const f = (w * 2 + i * 0.5) % 1;
      c.strokeStyle = "#ead29c";
      c.lineWidth = 1;
      c.beginPath();
      c.ellipse(0, -2, 13 + f * 19, 2 + f * 2, 0, 0, Math.PI * 2);
      c.stroke();
    }
  }
  if (
    e.state === "warn" &&
    (e.move === "dash" || e.move === "rush") &&
    w > 0.5
  ) {
    for (let i = 0; i < 3; i++)
      line(-13 - i * 5, -3 - (i % 2), -17 - i * 5, -1 - (i % 2), "#d7ab75");
  }
  c.translate(dx, dy);
  c.rotate(angle);
  c.scale(sx, sy);
  c.drawImage(
    images.foes,
    col * 304,
    frame * 240,
    304,
    240,
    -152 * scale,
    -235 * scale,
    304 * scale,
    240 * scale,
  );
  c.restore();
}
function impact(f: any) {
  const k = f.age / 0.16,
    strength = f.heavy ? 1.25 : 1;
  c.save();
  c.translate(f.x, f.y);
  c.scale(f.dir * strength, strength);
  c.globalAlpha = Math.max(0, 1 - k);
  if (k < 0.42) {
    poly(
      [
        [-8, -2],
        [-2, -3],
        [2, -13],
        [3, -4],
        [12, -7],
        [5, 0],
        [10, 6],
        [2, 3],
        [-3, 11],
        [-2, 3],
      ],
      "#fff2b4",
    );
    oval(0, 0, 2.3, 2, "#fffefa");
  }
  for (let i = 0; i < 7; i++) {
    const a = -1.32 + i * 0.42,
      travel = 4 + k * (9 + (i % 3) * 5);
    let x = Math.cos(a) * travel,
      y = Math.sin(a) * travel + 3 * k * k;
    line(
      x,
      y,
      x + Math.cos(a) * (2 + 4 * (1 - k)),
      y + Math.sin(a) * (2 + 4 * (1 - k)),
      i % 2 ? "#ffe8a1" : "#e18b46",
      i % 3 ? 1 : 2,
    );
  }
  c.restore();
}
export function paint(ctx: CanvasRenderingContext2D, g: any, t: number) {
  c = ctx;
  c.imageSmoothingEnabled = false;
  c.setTransform(2, 0, 0, 2, 0, 0);
  c.save();
  const j = g.shake || 0;
  if (j > 0)
    c.translate(
      Math.round(Math.sin(j * 250) * j * 19),
      Math.round(Math.sin(j * 335) * j * 11),
    );
  scene(g.cam, t, g.menu ? g.selected : g.chapter);
  c.save();
  c.translate(-Math.round(g.cam), 0);
  if (g.menu) {
    hero(
      { x: 433, y: ground, face: 1, id: 0, style: g.styles[0], walk: false },
      t,
    );
    foe({ x: 513, y: ground, dir: -1, kind: "shell" }, t);
    c.restore();
    c.restore();
    return;
  }
  for (const x of [1230, 1540, 1920])
    if (x > g.cam - 130 && x < g.cam + 655) {
      rect(x, ground - 93, 4, 93, "#4c514c");
      rect(x + 86, ground - 80, 4, 80, "#4c514c");
      for (let i = 0; i < 8; i++) {
        const a = x + i * 11,
          y = ground - 83 + Math.sin(i * 0.42) * 9;
        line(a, y, a + 10, y + 32, "#677b6f");
        line(a, y + 29, a + 11, y + 6, "#77867a");
        line(a, y, a + 11, y + 3, "#a19779");
      }
    }
  for (const x of [2280, 2720])
    if (x > g.cam - 150 && x < g.cam + 650) {
      c.save();
      c.translate(x + 36, ground - 8);
      c.rotate(-0.22);
      c.drawImage(images.pier, 0, 5, 820, 80, -31, -37, 134, 33);
      for (let i = 0; i < 6; i++) {
        line(i * 18 - 8, -7, i * 18 - 5, -29, "#67583e", 2);
      }
      line(23, -10, 30, -64, "#735e45", 3);
      line(30, -64, 94, -16, "#a79873");
      c.restore();
    }
  for (const h of g.hazards) {
    if (h.type === "warning") continue;
    if (h.type === "mist") {
      if (h.delay <= 0) {
        oval(h.x, ground - 19, 8, 6, "#b0a5d1");
        oval(h.x + 2, ground - 21, 3, 2, "#e8dfef");
      }
      continue;
    }
    if (h.type === "rope") {
      const y = ground - (h.delay > 0 ? 3 : 13);
      line(
        h.x - h.w / 2,
        y,
        h.x + h.w / 2,
        y,
        h.delay > 0 ? "#b38555" : "#ffd187",
        h.delay > 0 ? 1 : 4,
      );
      continue;
    }
    if (h.type === "fall") {
      if (h.delay > 0) {
        const u = Math.max(0, Math.min(1, 1 - h.delay / 1.15));
        oval(h.x, ground - 1, 8 + 12 * u, 2 + 2 * u, "#443b3690");
        const y = ground - 112 + Math.pow(u, 4) * 92;
        poly(
          [
            [h.x - 6, y - 6],
            [h.x + 2, y - 9],
            [h.x + 8, y - 1],
            [h.x + 3, y + 7],
            [h.x - 8, y + 5],
          ],
          "#9f794e",
        );
        line(h.x - 5, y - 6, h.x + 2, y - 9, "#f8dda2", 2);
      } else {
        for (let i = 0; i < 6; i++) {
          const u = 1 - h.life / 0.2;
          rect(
            h.x + (i - 2.5) * u * 8,
            ground - 14 * Math.sin(u * Math.PI) - (i % 3),
            3,
            2,
            "#cea474",
          );
        }
      }
    } else if (h.type === "wave") {
      c.save();
      c.translate(h.x, ground);
      c.scale(Math.sign(h.vx) || 1, 1);
      poly(
        [
          [-14, 0],
          [-5, -5],
          [2, -13],
          [1, -21],
          [9, -15],
          [12, -6],
          [14, 0],
        ],
        "#628f91",
      );
      line(2, -19, 9, -14, "#f7dfab", 2);
      line(-10, -1, 0, -7, "#c2d2ab", 2);
      c.restore();
    } else if (h.type === "claw" && h.life > 0) {
      c.save();
      c.globalAlpha = Math.max(0, h.life / 0.15) * 0.7;
      crescent(h.x, ground - 19, h.w * 0.45, -1.1, 1.2, 3, "#edbd86");
      c.restore();
    }
  }
  const sign = (x: number, word: string, lit: boolean) => {
    if (x < g.cam - 45 || x > g.cam + 690) return;
    rect(x - 2, ground - 58, 5, 58, "#725c47");
    rect(x - 23, ground - 47, 48, 15, "#344e4f");
    rect(x - 23, ground - 47, 48, 2, "#c9aa78");
    label(word, x, ground - 36, "#ffe3a3", 9, "center");
    if (lit) lamp(x, ground - 58, t);
  };
  if (g.practice) sign(980, "坡顶 →", g.awaitExit);
  else {
    sign(3138, "信标", g.checkpoint);
    sign(4240, "邮铃 →", g.awaitExit);
  }
  if (g.lock) {
    for (let x of [g.lock.a, g.lock.b]) {
      rect(x - 4, ground - 74, 8, 75, "#624f48");
      for (let y = ground - 72; y < ground; y += 13)
        rect(x - 5, y, 10, 4, "#d09c63");
    }
  }
  for (const d of g.drops) {
    const y = d.y + Math.sin(t * 3 + d.x) * 2;
    const gear = d.type === "gear",
      gem = d.type === "gem";
    const icon = gear
      ? templates[d.v.name].icon
      : gem
        ? d.v > 10
          ? 8
          : 5
        : d.type === "hp"
          ? 6
          : 7;
    const size = gear
      ? 22
      : gem
        ? 12
        : d.v >= 0.8
          ? 19
          : d.v >= 0.5
            ? 17
            : d.v >= 0.3
              ? 15
              : 12;
    oval(d.x, d.y + 1, size * 0.42, 1.5, "#243a3c80");
    if (gear) {
      const glow = quality[d.v.q][1];
      oval(d.x, y - 1, size * 0.41, 1.6, glow);
      line(d.x - 8, y + 1, d.x + 8, y + 1, glow, 1);
    }
    c.drawImage(
      images.loot,
      (icon % 3) * 96,
      Math.floor(icon / 3) * 96,
      96,
      96,
      d.x - size / 2,
      y - size,
      size,
      size,
    );
    if (gem) label(String(d.v / 10), d.x + 5, y + 1, "#f1fbdf", 7, "center");
  }
  for (const f of g.remnants) {
    foe(
      {
        ...f.actor,
        x: f.actor.x + f.dir * f.age * 58,
        y: f.actor.y - 5 * Math.sin((f.age / 0.18) * Math.PI),
      },
      t,
      Math.max(0, 1 - f.age / 0.18),
    );
  }
  for (const e of g.enemies) {
    foe(e, t);
    if (e.hp < e.max && e.kind !== "boss") {
      rect(e.x - 13, e.y - (e.kind === "mini" ? 71 : 39), 26, 2, ink);
      rect(
        e.x - 13,
        e.y - (e.kind === "mini" ? 71 : 39),
        (26 * e.hp) / e.max,
        2,
        "#e9a67d",
      );
    }
  }
  for (const p of g.players) {
    const near = g.drops.find(
      (d: any) =>
        Math.abs(d.x - p.x) < 27 &&
        Math.abs(d.y - p.y) < 26 &&
        (d.owner === undefined ||
          d.owner === p.id ||
          g.players[d.owner]?.dead) &&
        (d.type !== "hp" || p.hp < p.maxHp) &&
        (d.type !== "mp" || p.mp < p.maxMp),
    );
    if (near && !p.dead)
      label(
        near.type === "gear" && p.bag.length >= 64
          ? "背包已满"
          : (p.id ? "↓" : "S") + " 拾取",
        p.x,
        p.y - 61,
        "#e0f5cc",
        9,
        "center",
      );
    if (p.dead && p.rescue > 0) {
      rect(p.x - 13, p.y - 22, 26, 3, ink);
      rect(p.x - 13, p.y - 22, 13 * p.rescue, 3, "#98d4bb");
    }
  }
  for (const p of g.players) {
    if (p.inv < 0.1 || Math.floor(t * 15) % 2 || p.dead) hero(p, t);
    if (g.players.length === 2 && !p.dead)
      label(
        p.id ? "2P" : "1P",
        p.x,
        p.y - 65,
        p.id ? "#a3f0df" : "#ffdb99",
        8,
        "center",
      );
  }
  for (const p of g.players) {
    if (p.shield > 0 && p.shieldTime > 0 && !p.dead)
      crescent(p.x, p.y - 25, 26, -Math.PI, Math.PI, 1.7, "#abe8f6");
    const s = p.pet;
    if (!s || s.dead) continue;
    const size = [0, 24, 32, 44, 54][s.form];
    c.save();
    c.translate(s.x, s.y);
    c.scale(s.dir || 1, 1);
    const u = s.anim / 0.24;
    c.translate(Math.sin(u * Math.PI) * 7, -Math.sin(t * 5) * 1.1);
    c.rotate(-Math.sin(u * Math.PI) * 0.18);
    c.drawImage(
      images.cast,
      480,
      (s.form - 1) * 160,
      160,
      160,
      -size / 2,
      -size,
      size,
      size,
    );
    c.restore();
    rect(s.x - 10, s.y - size - 2, 20, 2, ink);
    rect(s.x - 10, s.y - size - 2, (20 * s.hp) / s.max, 2, "#b4d892");
  }
  for (const b of g.bolts) {
    const col = b.fire ? "#ffab68" : "#a6e7ff";
    line(b.x - b.dx * 14, b.y, b.x, b.y, col, 2);
    oval(b.x, b.y, b.fire ? 7 : 4, 4, col);
    oval(b.x + 1, b.y - 1, 2, 2, "#fff7d9");
  }
  for (const f of g.bursts) {
    const u = 1 - f.life / 0.23;
    c.save();
    c.globalAlpha = 1 - u;
    if (f.kind === "lightning") {
      c.beginPath();
      c.moveTo(f.x, f.y);
      for (let i = 1; i <= 5; i++)
        c.lineTo(
          f.x + (f.r * i) / 5,
          f.y + ((f.endY - f.y) * i) / 5 + (i < 5 ? (i % 2 ? 6 : -6) : 0),
        );
      c.strokeStyle = f.color;
      c.lineWidth = 2.2;
      c.stroke();
    } else if (f.kind === "ring") {
      c.strokeStyle = f.color;
      c.lineWidth = 2;
      c.beginPath();
      c.ellipse(
        f.x,
        f.y,
        f.r * (0.35 + 0.65 * u),
        3 + u * 12,
        0,
        0,
        Math.PI * 2,
      );
      c.stroke();
    } else {
      c.translate(f.x, f.y);
      c.scale(f.dir || 1, 1);
      if (f.kind === "sweep")
        crescent(0, 0, f.r * (0.49 + 0.35 * u), -0.75, 0.65, 3, f.color);
      else
        for (let i = 0; i < 4; i++)
          line(
            8 + i * 3,
            -i * 2,
            f.r * (0.5 + 0.5 * u) - i * 3,
            -i * 2 + (f.kind === "quake" ? -i * 4 : 1),
            f.color,
            2,
          );
    }
    c.restore();
  }
  for(const cast of g.casts)drawCastEffects(c,cast);
  for(const e of g.enemies){const y=e.y-(e.kind==="boss"?91:e.kind==="mini"?75:47);
    if(e.woundUntil>g.time){poly([[e.x,y-8],[e.x-4,y-1],[e.x-3,y+3],[e.x,y+5],[e.x+4,y+1]],"#ef7079");if(e.woundCount)label(String(e.woundCount),e.x+6,y+3,"#ffe0cd",7);}
    if(e.burn||e.chillUntil>g.time||e.vulnerableUntil>g.time)label(e.burn?"灼":e.chillUntil>g.time?"寒":"易伤",e.x-12,y,"#ffdeb2",7,"right");
  }
  for(const p of g.players)if((p.toughUntil>g.time||p.ironUntil>g.time)&&!p.dead)crescent(p.x,p.y-20,27,-2.7,.7,1.6,"#b8dbc2");
  for (const f of g.impacts) impact(f);
  for (const f of g.effects) {
    c.globalAlpha = Math.min(1, f.life * 3);
    label(f.text, f.x, f.y, f.color, 10, "center");
  }
  c.globalAlpha = 1;
  c.restore();
  c.restore();
  for (const p of g.players) {
    const x=p.id?469:9;
    function bars(y:number,name:string,unit:any,pet=false){
      const pending=!pet&&g.state==="win"&&!g.practice?0:unit.earned||0;
      const exp=progress((unit.base||0)+pending,pet), owned=unit.base||0;
      rect(x,y,162,44,"#142e36ee");line(x,y,x+162,y,pet?"#80b89d":p.id?"#82cfce":"#e5bb77");
      if(pet)c.drawImage(images.cast,480,(unit.form-1)*160,160,160,x+1,y+1,19,17);
      else drawPortrait(c,p,x+1,y+1,19,17);
      label(name+" "+unit.level+"级"+(unit.dead?" · 倒地":""),x+29,y+10,"#f1e5ca",8);
      const vals=[[unit.hp,pet?unit.max:unit.maxHp,"血","#e69a81"],[unit.mp,unit.maxMp,"蓝","#79c6dd"],[exp.value,exp.cost,"经","#c7ac68"]] as const;
      vals.forEach(([v,max,word,color],i)=>{const yy=y+16+i*10;
        label(word,x+5,yy+4,"#dce5d4",7);rect(x+29,yy,67,4,"#394b4e");rect(x+29,yy,67*Math.max(0,Math.min(1,v/max)),4,color);
        if(i===2&&pending>0&&!exp.full){const base=progress(owned,pet),from=base.level===exp.level?base.value:0;rect(x+29+67*from/max,yy,67*(v-from)/max,4,"#f8da90")}
        label(i===2&&exp.full?"满级":Math.floor(Math.max(0,v))+"/"+max,x+158,yy+4,"#dfe8d9",7,"right");
      });
    }
    bars(6,p.id+1+"P · "+p.job,p);
    if(p.pet)bars(52,"苔甲龟 · "+p.pet.form+"阶",p.pet,true);
  }
  poly(
    [
      [266, 6],
      [374, 6],
      [383, 18],
      [374, 39],
      [266, 39],
      [257, 18],
    ],
    "#17333cda",
  );
  line(280, 6, 360, 6, "#bea476");
  label(g.zoneName(), 320, 19, "#fff0d6", 12, "center");
  label(g.objective(), 320, 34, "#e8e8d1", 9, "center");
  const boss = g.enemies.find((e: any) => e.kind === "boss");
  if (boss) {
    rect(192, 43, 256, 4, ink);
    rect(192, 43, (256 * boss.hp) / boss.max, 4, "#df9470");
  }
  if (g.noticeTime > 0) {
    c.font = 'bold 11px "Microsoft YaHei",sans-serif';
    const span = Math.max(74, c.measureText(g.notice).width / 2 + 14);
    rect(320 - span, 316, span * 2, 22, "#173438df");
    label(g.notice, 320, 331, "#f3d39e", 11, "center");
  }
}
function label(
  text: string,
  x: number,
  y: number,
  color: string,
  size: number,
  align: CanvasTextAlign = "left",
) {
  c.font = "bold " + size + 'px "Microsoft YaHei",sans-serif';
  c.textAlign = align;
  c.fillStyle = "#20343b";
  c.fillText(text, x + 1, y + 1);
  c.fillStyle = color;
  c.fillText(text, x, y);
  c.textAlign = "left";
}
