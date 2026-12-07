import chart from "./assets/coast-map.webp?inline";
import { routes } from "./route";
export const stations = [
    [13, 66, "断灯渡口", "木栈道尽头的沉钟蟹守着第一座邮铃。"],
    [38, 51, "吊索货场", "穿过吊舱与铜轮仓，留意雾蛾的远程攻击。"],
    [68, 29, "苔根堤", "闸门驼兽盘踞老闸口。每次挑战有 50% 概率遇见迷失苔甲龟。"],
    [84, 44, "帆骨风廊", "货场以东的山脊邮线。"],
    [78, 76, "盐灯旧井", "通往沿海盐井的地下邮线。"],
] as const;
export function available(i: number, cleared: number) { return i >= 0 && i < routes.length && i <= cleared; }
export function mapPage(current: number, cleared: number) {
    function state(i: number) { return i >= 3 ? (cleared >= 2 ? "待开放" : "未勘探") : i < cleared ? "已通关" : i === cleared ? "可挑战" : "未解锁"; }
    const pins = stations.map(([x, y, name], i) => `<button data-action="pin" data-i="${i}" class="mappin ${available(i, cleared) ? "open" : ""}"  aria-pressed="${i === current}" aria-label="${name}，${state(i)}"><b>${i >= 3 && cleared < 2 ? "未知邮站" : name}</b><small>${state(i)}</small></button>`).join("");
    const [, , name, desc] = stations[current];
    const locked = current < 2 ? "先通关断灯渡口" : "先通关吊索货场";
    return `<article class="atlas"><header><h2>海岸邮路</h2><button data-action="home">返回整备</button></header><div class="terrain" ><svg viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true"><path d="M13 66 Q24 62 38 51 Q51 38 68 29 M38 51 Q58 55 84 44 M38 51 Q54 74 78 76"/></svg>${pins}</div><div class="destination"><div aria-live="polite"><h3>${current >= 3 && cleared < 2 ? "未知邮站" : name} · ${state(current)}</h3><p>${available(current, cleared) ? desc : current >= 3 && cleared >= 2 ? desc + " 这条路线尚待开放。" : locked + "后点亮邮线。"}</p></div><button class="primary" data-action="sail" ${available(current, cleared) ? "" : "disabled"}>出发</button></div></article>`;
}

export function positionMap(el:HTMLElement){const terrain=el.querySelector<HTMLElement>(".terrain");if(!terrain)return;terrain.style.backgroundImage="url("+chart+")";el.querySelectorAll<HTMLElement>(".mappin").forEach((pin,i)=>{pin.style.left=stations[i][0]+"%";pin.style.top=stations[i][1]+"%"});}
