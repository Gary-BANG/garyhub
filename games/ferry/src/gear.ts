export const quality = [
  ["普通", "#a6adae"],
  ["优秀", "#7acb85"],
  ["精良", "#70b3ff"],
  ["极品", "#bf90ec"],
  ["史诗", "#f598c7"],
  ["传说", "#ffab58"],
  ["魔神", "#f66864"],
  ["神话", "#ffdb62"],
] as const;
export const bounds = {
  低级: [0, 2],
  中级: [0, 4],
  高级: [1, 5],
  终极: [4, 7],
} as const;
export type Tier = keyof typeof bounds;
export const slots = {
  weapon: "武器",
  armor: "护甲",
  helm: "头盔",
  boots: "靴子",
} as const;
export const labels = {
  hpRegen:"每秒回复生命",
  mpRegen:"每秒回复法力",
  atk: "攻击",
  armor: "护甲",
  hp: "生命上限",
  mp: "法力上限",
} as const;
export type Stat = keyof typeof labels;
type Values = Partial<Record<Stat, number>>;
type Template = {
  slot: keyof typeof slots;
  icon: number;
  base: Values;
  job: string;
  bonus: Values;
};
export const templates: Record<string, Template> = {
  压舱重剑: {
    slot: "weapon",
    icon: 9,
    base: { atk: 8 },
    job: "剑士",
    bonus: { hp: 3 },
  },
  灯杆法杖: {
    slot: "weapon",
    icon: 10,
    base: { atk: 8 },
    job: "法师",
    bonus: { mp: 4 },
  },
  缠布拳套: {
    slot: "weapon",
    icon: 11,
    base: { atk: 6 },
    job: "武者",
    bonus: { hp: 3 },
  },
  普通法袍: {
    slot: "armor",
    icon: 12,
    base: { armor: 10 },
    job: "法师",
    bonus: { atk: 2 },
  },
  渡口铁剑: {
    slot: "weapon",
    icon: 0,
    base: { atk: 6 },
    job: "剑士",
    bonus: { hp: 2 },
  },
  铜纹信剑: {
    slot: "weapon",
    icon: 1,
    base: { atk: 10 },
    job: "剑士",
    bonus: { mp: 3 },
  },
  缆甲胸衣: {
    slot: "armor",
    icon: 2,
    base: { armor: 14, hp: 12 },
    job: "剑士",
    bonus: { atk: 2 },
  },
  货栈盔: {
    slot: "helm",
    icon: 3,
    base: { armor: 8 },
    job: "武者",
    bonus: { hp: 5 },
  },
  井道靴: {
    slot: "boots",
    icon: 4,
    base: { armor: 6, hp: 8 },
    job: "法师",
    bonus: { mp: 5 },
  },
};
export type Item = {
  id: string;
  name: string;
  tier: Tier;
  q: number;
  roll: number;
  origin?:number;
};
const strength = [1, 1.29, 1.66, 2.05, 2.6, 3.28, 4.12, 5.17];
const tierStrength: Record<Tier, number> = {
  低级: 1,
  中级: 1.65,
  高级: 2.65,
  终极: 4.2,
};
const names = Object.keys(templates);
function makeId() {
  return (
    crypto.randomUUID?.() ??
    Array.from(crypto.getRandomValues(new Uint32Array(4)), (v) =>
      v.toString(16),
    ).join("-")
  );
}
export function rollItem(
  tier: Tier,
  cap: number,
  source: "mob" | "mini" | "boss",
  guaranteed = false,
  name?: string,
  origin=0,
): Item {
  const [min, max] = bounds[tier],
    top = Math.min(cap, max);
  if (top < min) throw Error("该关品质上限低于装备最低品质");
  const weights = { mob: [72, 23, 5], mini: [38, 45, 17], boss: [16, 48, 36] }[
    source
  ];
  const ranks = Array.from({ length: top - min + 1 }, (_, i) => min + i);
  const weight = (i: number) =>
    weights[i] ?? Math.max(1, weights[2] / 2 ** (i - 2));
  let point = Math.random() * ranks.reduce((v, _, i) => v + weight(i), 0);
  const q = guaranteed
    ? top
    : (ranks.find((_, i) => (point -= weight(i)) < 0) ?? top);
  return {
    id: makeId(),
    origin,
    name: name ?? names[Math.floor(Math.random() * names.length)],
    tier,
    q,
    roll: Math.floor(Math.random() * 3) - 1,
  };
}
export function statBlock(it: Item, bonus = false): Values {
  const template=templates[it.name];
  const base = bonus ? template.bonus : template.base;
  const regionStep=template.slot==="weapon"||template.slot==="armor"?7:3;
  return Object.fromEntries(
    Object.entries(base).map(([k, n]) => [
      k,
      Math.max(
        1,
        Math.round((n + (bonus ? 0 : (it.origin??0)*regionStep)) * strength[it.q] * tierStrength[it.tier]) +
          (bonus ? 0 : it.roll),
      ),
    ]),
  );
}
export function total(it: Item | undefined, job: string, k: Stat) {
  return it
    ? (statBlock(it)[k] || 0) +
        (templates[it.name].job === job ? statBlock(it, true)[k] || 0 : 0)
    : 0;
}
export function restoreInventory(raw: any) {
  const bag: Item[] = [],
    gear: Record<string, string> = {};
  function legacy(name: string) {
    return {
      id: "legacy-" + bag.length,
      name,
      tier: "低级" as Tier,
      q: 0,
      roll: 0,
    };
  }
  for (const v of [
    ...(Array.isArray(raw.bag) ? raw.bag : []),
    ...(Array.isArray(raw.reserve) ? raw.reserve : []),
  ]) {
    if (typeof v === "string" && Object.hasOwn(templates, v)) {
      bag.push(legacy(v));
      continue;
    }
    if (
      !v ||
      !Object.hasOwn(templates, v.name) ||
      !Object.hasOwn(bounds, v.tier) ||
      typeof v.id !== "string" ||
      !/^[\w-]{1,100}$/.test(v.id) ||
      bag.some((it) => it.id === v.id)
    )
      continue;
    const [lo, hi] = bounds[v.tier as Tier];
    if (
      Number.isInteger(v.q) &&
      v.q >= lo &&
      v.q <= hi &&
      [-1, 0, 1].includes(v.roll)
    )
      bag.push({ ...(v.traded===true?{traded:true}:{}), id: v.id, name: v.name, tier: v.tier, q: v.q, roll: v.roll, ...(Number.isInteger(v.origin)&&v.origin>=0&&v.origin<=2?{origin:v.origin}:{}) });
  }
  for (const [s, n] of Object.entries(raw.gear || {})) {
    if (typeof n !== "string" || !Object.hasOwn(slots, s)) continue;
    let match =
      bag.find((it) => it.id === n) || bag.find((it) => it.name === n);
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
    reserve: bag.filter((it) => !admitted.has(it.id)),
  };
}

export const capacity = 64;
export const gearChance = { mob: 0.02, mini: 0.2, boss: 0.5 };
export function saleValue(item: Item) {
  return Math.max(
    1,
    Math.round(
      (10 + item.roll) * tierStrength[item.tier] * strength[item.q] ** 2,
    ),
  );
}
export function unequipped(
  p: { bag: Item[]; gear: Record<string, string> },
  filter = "all",
) {
  const worn = new Set(Object.values(p.gear));
  return p.bag.filter(
    (it) =>
      !worn.has(it.id) &&
      (filter === "all" || templates[it.name].slot === filter),
  );
}
