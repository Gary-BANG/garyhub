import {bagPortrait} from "./outfit";
import { images } from "./images";
import {
  slots,
  capacity,
  saleValue,
  unequipped,
  quality,
  labels,
  templates,
  statBlock,
  total,
  type Stat,
  type Item,
} from "./gear";

import { styles, techniques } from "./route";
const icons = new Map<string, string>();
function thumbnail(
  key: string,
  source: HTMLImageElement,
  x: number,
  y: number,
  w: number,
  h: number,
) {
  if (!icons.has(key)) {
    const c = document.createElement("canvas");
    c.width = w;
    c.height = h;
    c.getContext("2d")!.drawImage(source, x, y, w, h, 0, 0, w, h);
    icons.set(key, c.toDataURL("image/png"));
  }
  return icons.get(key)!;
}
const icon = (index: number) =>
  thumbnail(
    "icon" + index,
    images.loot,
    (index % 3) * 96,
    Math.floor(index / 3) * 96,
    96,
    96,
  );
type Slot = keyof typeof slots;
type Selection = { kind: "worn" | "bag"; key: string };
let filter = "all",
  page = 0,
  saleIds: string[] = [];
export function changeListing(value: string) {
  if (value === "prev" || value === "next") page += value === "prev" ? -1 : 1;
  else {
    filter = value;
    page = 0;
  }
  selection = null;
  saleIds = [];
}
export function quoteSale(p: any, all: boolean) {
  saleIds = unequipped(p, filter)
    .filter((it) => all || it.id === selection?.key)
    .map((it) => it.id);
}
export function takeQuote() {
  const ids = saleIds;
  saleIds = [];
  selection = null;
  return ids;
}
let player = 0,
  selection: Selection | null = null;
export function resetBag(id = 0) {
  player = id;
  page = 0;
  filter = "all";
  saleIds = [];
  selection = null;
}
export function inspect(kind: "worn" | "bag", key: string) {
  saleIds = [];
  selection = { kind, key };
}
export function bagPlayer() {
  return player;
}
function cell(it: Item | undefined, slot: Slot | undefined, style = 0) {
  const t = it ? templates[it.name] : null;
  const fallback = slot
    ? { weapon: [0, 9, 10, 11][style], armor: 2, helm: 3, boots: 4 }[slot]
    : 0;
  const name = it?.name ?? (slot === "weapon" ? "随身武器" : "未装备");
  const key = slot ?? it!.id,
    kind = slot ? "worn" : "bag",
    sel = selection?.kind === kind && selection?.key === key;
  return (
    '<button class="item-cell ' +
    (!it && slot !== "weapon" ? "vacant " : "") +
    (sel ? "chosen" : "") +
    '" aria-label="' +
    (slot ? slots[slot] + "，" : "") +
    name +
    '" aria-pressed="' +
    sel +
    '" data-color="' +
    (it ? quality[it.q][1] : "#869598") +
    '" data-action="inspect-' +
    kind +
    '" data-item="' +
    key +
    '"><img alt="" src="' +
    icon(t?.icon ?? fallback) +
    '"></button>'
  );
}
function card(it: Item | undefined, caption: string, p: any, slot: Slot) {
  if (!it)
    return (
      '<div class="item-card"><small>' +
      caption +
      "</small><strong>" +
      (slot === "weapon" ? "随身武器" : "空槽位") +
      "</strong><p>" +
      (slot === "weapon" ? "初始武器 · 已计入角色基础攻击" : "尚无装备加成") +
      "</p></div>"
    );
  const t = templates[it.name];
  const stats = (bonus: boolean) =>
    Object.entries(statBlock(it, bonus))
      .map(([k, n]) => labels[k as Stat] + " +" + n)
      .join("　");
  return (
    '<div class="item-card" data-color="' +
    quality[it.q][1] +
    '"><small>' +
    caption +
    "</small><strong>" +
    it.name +
    "</strong><small>" +
    (it.origin===undefined?"旧藏": ["断灯渡口","吊索货场","苔根堤"][it.origin])+" · "+it.tier +
    " · " +
    quality[it.q][0] +
    " · " +
    slots[t.slot] +
    "</small><p>" +
    stats(false) +
    '</p><p class="affinity">' +
    t.job +
    "加成　" +
    stats(true) +
    "　" +
    (t.job === p.job ? "生效" : "未生效") +
    "</p><small>" +
    (t.slot === "weapon" ? t.job + "专用" : "全职业可穿戴") +
    "</small></div>"
  );
}
export function bagView(players: any[]) {
  const p = players[player] || players[0],
    bag: Item[] = p.bag;
  const worn = (slot: Slot) => bag.find((it) => it.id === p.gear[slot]);
  const packed = unequipped(p, filter);
  const pages = Math.max(1, Math.ceil(packed.length / 16));
  page = Math.max(0, Math.min(pages - 1, page));
  const visible = packed.slice(page * 16, page * 16 + 16);
  const controls = [
    ["all", "所有"],
    ["helm", "头盔"],
    ["armor", "护甲"],
    ["weapon", "武器"],
    ["boots", "靴子"],
  ]
    .map(
      ([f, name]) =>
        `<button data-action="listing" data-value="${f}" aria-pressed="${filter === f}">${name}</button>`,
    )
    .join("");
  const paging = `<div class="storebar"><button data-action="listing" data-value="prev" ${page === 0 ? "disabled" : ""}>上一页</button><small>${page + 1} / ${pages}</small><button data-action="listing" data-value="next" ${page === pages - 1 ? "disabled" : ""}>下一页</button><button data-action="bulk" ${!packed.length ? "disabled" : ""}>一键出售</button></div>`;
  const switches = players
    .map(
      (q) =>
        '<button data-action="bag-player" data-player="' +
        q.id +
        '" aria-pressed="' +
        (p === q) +
        '">' +
        (q.id + 1) +
        "P</button>",
    )
    .join("");
  const wornCells = (Object.keys(slots) as Slot[])
    .map(
      (s) =>
        "<div>" +
        cell(worn(s), s, p.style) +
        "<small>" +
        slots[s] +
        "</small></div>",
    )
    .join("");
  const cells =
    visible.map((it) => cell(it, undefined)).join("") +
    '<span class="spare"></span>'.repeat(16 - visible.length);
  let detail = "";
  if (selection?.kind === "worn") {
    const slot = selection.key as Slot;
    if (Object.hasOwn(slots, slot))
      detail = card(worn(slot), "已穿戴", p, slot);
  }
  if (selection?.kind === "bag") {
    const item = packed.find((it) => it.id === selection?.key);
    if (item) {
      const slot = templates[item.name].slot,
        current = worn(slot);
      const delta = (Object.keys(labels) as Stat[])
        .flatMap((k) => {
          const n = total(item, p.job, k) - total(current, p.job, k);
          return n
            ? [
                '<span class="' +
                  (n > 0 ? "gain" : "loss") +
                  '">' +
                  labels[k] +
                  " " +
                  (n > 0 ? "+" : "") +
                  n +
                  "</span>",
              ]
            : [];
        })
        .join("");
      detail =
        '<div class="compare">' +
        card(current, "当前穿戴", p, slot) +
        card(item, "所选装备", p, slot) +
        '</div><div class="decision"><div>换装后　' +
        (delta || "属性相同") +
        '</div><button class="primary" data-action="equip" data-player="' +
        p.id +
        '" data-item="' +
        item.id +
        '" ' +
        (p.dead || (slot === "weapon" && templates[item.name].job !== p.job)
          ? "disabled"
          : "") +
        '>穿戴</button><button data-action="sell">出售 · ' +
        saleValue(item) +
        " 铜币</button></div>";
    }
  }
  const quoted = packed.filter((it) => saleIds.includes(it.id));
  if (quoted.length)
    detail = `<div class="storebar quote" role="alert">出售所选 ${quoted.length} 件装备，获得 ${quoted.reduce((n, it) => n + saleValue(it), 0)} 铜币？<button data-action="cancel-sale">取消</button><button class="primary" data-action="confirm-sale">确认出售</button></div>`;
  return (
    '<article class="panel kit"><header class="kitbar"><h2>行装</h2><nav>' +
    switches +
    '</nav><button data-action="resume">返回游戏　B</button></header><div class="kitcols"><section><h3>' +
    (p.id + 1) +
    "P · " +
    p.job +
    " · " +
    styles[p.style] +
    '</h3><div class="profile"><img alt="角色全身像" src="' +
    bagPortrait(p) +
    '"><dl>' +
    [
      ["等级", p.level],
      ["攻击", p.atk],
      ["护甲", p.armor],
      ["生命", Math.ceil(p.hp) + " / " + p.maxHp],
      ["法力", Math.floor(p.mp) + " / " + p.maxMp],
      ["本关经验", p.earned],
      ["铜币", p.gold],
    ]
      .map(([k, v]) => "<div><dt>" + k + "</dt><dd>" + v + "</dd></div>")
      .join("") +
    '</dl></div><div class="worn">' +
    wornCells +
    '</div><p class="loadout">' +
    techniques[p.style].join(" · ") +
    "</p>" +
    (p.pet
      ? `<p class="loadout">苔甲龟 · Lv.${p.pet.level} · ${p.pet.form} 阶 · ${p.pet.dead ? "倒地" : Math.ceil(p.pet.hp) + " / " + p.pet.max + " 生命"}</p>`
      : "") +
    "</section><section><h3>装备背包 <small>" +
    bag.length +
    " / " +
    capacity +
    ' 件（含穿戴）</small></h3><div class="storebar">' +
    controls +
    '</div><div class="pockets">' +
    cells +
    "</div>" +
    paging +
    (p.reserve.length
      ? "<small>旧档寄存 " +
        p.reserve.length +
        " 件，腾出空位后自动取回。</small>"
      : "") +
    '</section></div><div class="inspection">' +
    (detail ||
      "<small>点选装备查看详情，点选背包中的装备可与身上同部位比较。</small>") +
    "</div></article>"
  );
}
