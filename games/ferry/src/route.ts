export const routes = [
  {
    name: "断灯渡口",
    zones: ["木桩坡", "晾网台", "翻船舱", "旧码头"],
    chiefs: ["缆钳工长", "沉钟蟹"],
    waves: [
      ["shell:6"],
      ["shell:8", "crab:4"],
      ["shell:6", "crab:8"],
      ["mini:1"],
      ["boss:1"],
    ],
    reinforcements: [],
  },
  {
    name: "吊索货场",
    zones: ["空箱道", "织索台", "铜轮仓", "吊舱泊位"],
    chiefs: ["滑轮钳卫", "吊舱守卫"],
    waves: [
      ["shell:7", "crab:5"],
      ["shell:8", "moth:6"],
      ["crab:8", "moth:8"],
      ["mini:1"],
      ["boss:1"],
    ],
    reinforcements: ["shell:8", "moth:4"],
  },
  {
    name: "苔根堤",
    zones: ["青苔阶", "湿石渠", "石背坡", "老闸口"],
    chiefs: ["石背守堤兽", "闸门驼兽"],
    waves: [
      ["beetle:10", "shell:4"],
      ["beetle:10", "moth:6"],
      ["beetle:12", "moth:6"],
      ["mini:1"],
      ["boss:1"],
    ],
    reinforcements: ["beetle:8", "shell:4"],
  },
];
export const enemyStats: Record<string, number[]>[] = [
  {
    weak: [26, 9, 2, 10],
    shell: [52, 16, 5, 13],
    crab: [86, 24, 10, 18],
    mini: [560, 36, 18, 90],
    boss: [1680, 54, 26, 220],
  },
  {
    shell: [96, 26, 12, 22],
    crab: [118, 34, 17, 27],
    moth: [100, 30, 12, 25],
    mini: [980, 46, 25, 160],
    boss: [3200, 65, 35, 380],
  },
  {
    shell: [145, 39, 17, 34],
    moth: [152, 45, 18, 38],
    beetle: [218, 51, 34, 46],
    mini: [1450, 61, 38, 240],
    boss: [4900, 78, 48, 600],
    lost: [900, 58, 30, 125],
  },
];
export function expandWave(defs: string[]) {
  return defs.flatMap((def) => {
    const [type, n] = def.split(":");
    return Array(Number(n)).fill(type) as string[];
  });
}
export function encounterWave(chapter: number, random = Math.random) {
  if (chapter !== 2 || random() >= 0.5) return -1;
  const area = Math.floor(random() * 4);
  return area === 1 ? (random() < 0.5 ? 1 : 2) : [0, 1, 3, 4][area];
}
export const styles = ["单手剑", "双手剑", "法杖", "拳套"];
export const jobs = ["剑士", "剑士", "法师", "武者"];
export const techniques = [
  ["弦月拔刀", "穿潮回锋", "绯痕连刺", "九霄归刃"],
  ["回澜轮斩", "铁壁冲阵", "掀堤断层", "千嶂坠"],
  ["流火破阵", "留霜移影", "织电连枝", "悬灯星雨"],
  ["叩弦三响", "冲霄坠击", "逐浪鞭腿", "钢筋铁骨"],
];
