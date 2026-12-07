import {martialFrames} from "./martial-frames";
import { images } from "./images";
import { frames } from "./pose-data";
import { quality, type Item } from "./gear";
const close = (n: number, a: number, b: number) => Math.min(b, Math.max(a, n));
type Anchors = [
    number,
    number,
    number,
    number,
    number,
    number
];
// Crown centre, near hand and weapon tip, as fractions of a cropped pose.
const anchors: Anchors[][] = [
    [[.51, .17, .31, .69, .96, .76], [.72, .18, .34, .44, .01, .66], [.52, .17, .54, .41, .98, .33], [.57, .18, .68, .49, .99, .46], [.43, .24, .64, .30, .98, .01], [.48, .18, .66, .46, .99, .42], [.52, .24, .17, .14, .85, .02], [.48, .22, .63, .78, .99, .97]],
    [[.40, .17, .54, .68, .99, .98], [.76, .16, .47, .68, .01, .95], [.75, .18, .53, .14, .03, .33], [.54, .17, .55, .80, .98, .97], [.40, .18, .45, .42, .98, .42], [.83, .18, .51, .37, .02, .42], [.48, .28, .68, .42, .96, .02], [.43, .19, .62, .45, .99, .45],
        [.37, .18, .50, .58, .97, .58], [.53, .17, .64, .57, 1, .57], [.59, .18, .39, .55, .01, .55], [.55, .18, .42, .55, .01, .55], [.49, .15, .54, .48, .54, .98], [.65, .17, .77, .46, .77, .98], [.55, .21, .65, .21, .89, .72], [.62, .18, .76, .48, .76, .98]],
    [[.43, .2, .79, .53, .94, .15], [.54, .20, .24, .44, .14, .07], [.42, .19, .67, .45, .95, .45], [.50, .21, .86, .49, .95, .22], [.48, .23, .23, .47, .27, .10], [.53, .32, .28, .28, .83, .09], [.52, .23, .18, .43, .31, .16], [.50, .23, .68, .58, .94, .83]]
];
const cache = new Map<string, HTMLCanvasElement>();
function item(p: any, slot: string): Item | undefined { return p.bag?.find((v: Item) => v.id === p.gear?.[slot]); }
const shape = (c: CanvasRenderingContext2D, points: number[][], fill: string, edge?: string) => {
    c.beginPath();
    points.forEach(([x, y], i) => i ? c.lineTo(x, y) : c.moveTo(x, y));
    c.closePath();
    c.fillStyle = fill;
    c.fill();
    if (edge) {
        c.strokeStyle = edge;
        c.lineWidth = 1.3;
        c.stroke();
    }
};
function weapon(c: CanvasRenderingContext2D, style: number, it: Item, x: number, y: number, tx: number, ty: number) {
    const d = Math.max(9, Math.hypot(tx - x, ty - y)), copper = it.name === "铜纹信剑", rim = quality[it.q][1];
    c.save();
    c.translate(x, y);
    c.rotate(Math.atan2(ty - y, tx - x));
    if (style < 2) {
        c.save();
        c.globalCompositeOperation = "destination-out";
        c.lineCap = "butt";
        c.strokeStyle = "#000";
        c.lineWidth = style === 1 ? 13 : 7;
        c.beginPath();
        c.moveTo(3, 0);
        c.lineTo(d + 3, 0);
        c.stroke();
        c.restore();
    }
    if (style === 2) {
        c.strokeStyle = "#44313b";
        c.lineWidth = 5;
        c.beginPath();
        c.moveTo(-d * .52, 0);
        c.lineTo(d, 0);
        c.stroke();
        c.strokeStyle = "#b99865";
        c.lineWidth = 2;
        c.stroke();
        shape(c, [[d - 8, -5], [d + 1, -8], [d + 8, 0], [d, 8], [d - 8, 4]], "#b67a3b", "#523c34");
        shape(c, [[d - 5, -3], [d, -6], [d + 4, 0], [d, 5], [d - 4, 2]], "#fff2a5", rim);
    }
    else if (style === 3) {
        shape(c, [[-6, -5], [3, -7], [10, -3], [11, 3], [4, 7], [-5, 5]], "#a66f50", "#312a31");
        shape(c, [[0, -5], [7, -3], [8, 1], [2, 1]], "#ddc7a0", rim);
    }
    else {
        const b = style === 1 ? 6 : copper ? 3.5 : 2.7;
        shape(c, [[3, -b], [d * .72, -b], [d + 2, -b * .58], [d + 5, 0], [d * .78, b * .8], [3, b]], copper ? "#dfb16b" : style === 1 ? "#8d9eaf" : "#b6c9ce", "#33454e");
        shape(c, [[5, 0], [d + 3, -.3], [d * .74, b * .7], [5, b * .7]], "#e3e3d3");
        c.fillStyle = copper ? "#c78942" : "#77664d";
        c.fillRect(0, -b - 4, 3, 2 * b + 8);
        c.fillStyle = rim;
        c.fillRect(2, -b - 3, 2, 3);
        if (copper) {
            c.strokeStyle = "#9b5b32";
            c.lineWidth = 1.3;
            c.beginPath();
            c.moveTo(7, -1);
            c.lineTo(d * .66, -1);
            c.stroke();
            c.strokeStyle = "#edbf67";
            c.beginPath();
            c.ellipse(-2, 3, 6, 4, -.55, 0, Math.PI * 2);
            c.stroke();
        }
        if (style === 1) {
            c.fillStyle = "#756349";
            for (let n = 1; n < 4; n++)
                c.fillRect(d * n / 5, -1.6, 2, 2);
        }
    }
    c.restore();
}
function outfit(c: CanvasRenderingContext2D, p: any, w: number, h: number, a: Anchors, back: boolean) {
    const helm = item(p, "helm"), armor = item(p, "armor"), boots = item(p, "boots"), wp = item(p, "weapon");
    const hx = w * a[0], hy = h * a[1], sz = close(h * .117, 5, 12), tx = hx, ty = Math.min(h * .65, hy + sz * 2.48);
    if (p.id || armor || boots) {
        const pix = c.getImageData(12, 12, w, h), v = pix.data;
        for (let y = 0; y < h; y++)
            for (let x = 0; x < w; x++) {
                const j = (y * w + x) * 4;
                if (v[j + 3] < 40)
                    continue;
                const l = v[j] * .30 + v[j + 1] * .52 + v[j + 2] * .18;
                const leg = boots && y > h * .82;
                const torso = armor && y > hy + sz * 1.15 && y < h * .74 && Math.abs(x - tx) < sz * 1.85;
                const cape = p.id && v[j] > v[j + 2] * 1.32 && v[j + 1] > v[j + 2] * 1.16 && y > hy + sz;
                if (!leg && !torso && !cape)
                    continue;
                const tones = leg ? [.72, .62, .49] : torso ? (armor!.name === "普通法袍" ? [.83, .71, 1.19] : [.65, .96, 1.04]) : [.55, 1.06, 1.23];
                for (let k = 0; k < 3; k++)
                    v[j + k] = close(l * tones[k] + (torso ? 7 : 3), 0, 255);
            }
        c.putImageData(pix, 12, 12);
    }
    if (armor) {
        const robe = armor.name === "普通法袍", i = robe ? 12 : 2, s = sz;
        // Use the chest panel of the actual item icon; sleeves stay on the actor.
        c.drawImage(images.loot, i % 3 * 96 + 28, Math.floor(i / 3) * 96 + 13, 41, 68, tx - s * .92, ty - s * 1.06, s * 1.84, s * 2.35);
        c.strokeStyle = quality[armor.q][1];
        c.lineWidth = 1;
        c.beginPath();
        c.moveTo(tx - s * .72, ty - s * .60);
        c.lineTo(tx - s * .23, ty - s * .32);
        c.stroke();
    }
    if (helm) {
        const z = sz * 1.19;
        c.save();
        c.translate(hx, hy);
        c.scale(back ? 1 : -1, 1);
        c.drawImage(images.loot, 6, 100, 84, 67, -z * 1.13, -z * 1.48, z * 2.4, z * 1.85);
        c.fillStyle = quality[helm.q][1];
        c.fillRect(-z * .68, -z * .02, z * .3, 1.5);
        c.restore();
    }
    if (boots) {
        c.save();
        c.globalCompositeOperation = "source-atop";
        c.fillStyle = "#ba9c71";
        c.fillRect(0, Math.floor(h * .87), w, Math.max(1, h * .023));
        c.restore();
    }
    if (wp)
        weapon(c, p.style, wp, w * a[2], h * a[3], w * a[4], h * a[5]);
}
type Tile = {
    im: HTMLImageElement;
    r: number[];
    a: Anchors;
    back: boolean;
    scale: number;
    key: string;
};
function tile(p: any, t: number, still: boolean): Tile {
    const st = p.style;
    if(st===3 && (still || !p.climb)){
        const frame=still?0:p.castPose?.pose??(p.swing>0?(p.swing/p.swingTime>.7?1:[2,3,5,7][p.combo]):p.jumps?8:0);
        const heads=[[.50,.22],[.67,.24],[.48,.20],[.46,.21],[.48,.22],[.43,.21],[.48,.21],[.51,.24],[.44,.24],[.27,.24],[.28,.19],[.32,.25],[.45,.20],[.50,.28],[.51,.34],[.49,.23]];
        const hands=[[.73,.41],[.26,.47],[.92,.36],[.94,.37],[.75,.06],[.78,.37],[.28,.44],[.91,.42],[.68,.34],[.45,.41],[.53,.34],[.15,.46],[.80,.16],[.57,.06],[.51,.84],[.35,.53]];
        const [hx,hy]=heads[frame], [gx,gy]=hands[frame];
        return {im:images.martial,r:martialFrames[frame],a:[hx,hy,gx,gy,gx+.04,gy],back:frame===10,scale:.57,key:"martial"+frame};
    }
    if (!still && p.climb) {
        let im, box, back = !still && !!p.climb;
        if (st === 0) {
            im = images.journey;
            const i = back ? 4 + Math.floor(p.climbDistance / 10) % 2 : Math.floor((p.stride || 0) / 17) % 4;
            box = [i * 112, p.id * 144, 112, 144, 56];
        }
        else if (back) {
            im = images.ascent;
            box = [(st - 1) * 160, (Math.floor(p.climbDistance / 10) % 2) * 160, 160, 160, 80];
        }
        else {
            im = images.cast;
            const row = still ? 0 : p.swing > 0 ? (p.swing / p.swingTime > .6 ? 2 : 3) : Math.floor((p.stride || 0) / 16) % 2;
            box = [(st - 1) * 160, row * 160, 160, 160, 80];
        }
        const a: Anchors = back ? [.51, .28, .60, .44, .35, .85] : st === 0 ? [.52, .23, .54, .58, .82, .68] : st === 2 ? [.47, .24, .73, .50, .84, .12] : st === 3 ? [.49, .28, .66, .53, .77, .49] : [.48, .26, .55, .63, .90, .82];
        return { im, r: box, a, back, scale: st === 0 ? .42 : .38, key: 'travel' + st + '-' + p.id + '-' + box[0] + '-' + box[1] };
    }
    const i = still ? 0 : p.castPose?.pose ?? (p.swing > 0 ? (p.swing / p.swingTime > .65 ? 1 : p.swing / p.swingTime > .30 ? 3 : 7) : p.jumps ? 5 : 0);
    return { im: images.poses, r: frames[st][i], a: anchors[st][i], back: st === 1 && i === 10, scale: .54, key: 'pose' + st + '-' + i };
}
export function drawDressed(c: CanvasRenderingContext2D, p: any, t: number, still = false) {
    const v = tile(p, t, still), [x, y, w, h, pivot] = v.r;
    let key = [v.key, p.id, ...["weapon", "armor", "helm", "boots"].map(s => { const it = item(p, s); return it ? it.name + it.q : ""; })].join("|");
    let pic = cache.get(key);
    if (!pic) {
        pic = document.createElement('canvas');
        pic.width = w + 24;
        pic.height = h + 24;
        const g = pic.getContext('2d', { willReadFrequently: true })!;
        g.translate(12, 12);
        g.drawImage(v.im, x, y, w, h, 0, 0, w, h);
        outfit(g, p, w, h, v.a, v.back);
        if (cache.size > 420)
            cache.clear();
        cache.set(key, pic);
    }
    c.save();
    if (!still && p.dead)
        c.rotate(-1.30);
    else if (!still && p.inv > .85)
        c.rotate(-.08);
    const bob = !still && !p.swing && !p.walk && !p.climb ? .6 * Math.sin(t * 4) : 0;
    const left=(-pivot-12)*v.scale, top=(-h-12)*v.scale, width=pic.width*v.scale;
    if (!still && p.walk && !p.swing && !p.jumps && !p.climb) {
        const phase=p.stride/6, step=Math.sin(phase), split=Math.round(12+h*.72);
        const lift=-Math.abs(Math.cos(phase))*1.4;
        c.drawImage(pic,0,0,pic.width,split,left,top+lift,width,split*v.scale);
        const half=Math.floor(pic.width/2), legs=pic.height-split;
        for(let side=0;side<2;side++){
            const start=side*half, w=side?pic.width-half:half, swing=side?step:-step;
            c.drawImage(pic,start,split,w,legs,left+start*v.scale+swing*2,top+split*v.scale+lift,w*v.scale,legs*v.scale+lift*Math.min(0,swing));
        }
    } else c.drawImage(pic,left,top+bob,width,pic.height*v.scale);
    c.restore();
}
export function drawPortrait(c: CanvasRenderingContext2D, p: any, x: number, y: number, w: number, h: number) {
    c.save();
    c.beginPath();
    c.rect(x, y, w, h);
    c.clip();
    c.translate(x + w * .5, y + h * .98);
    const scale = h / 55;
    c.scale(scale, scale);
    drawDressed(c, p, 0, true);
    c.restore();
}
export function bagPortrait(p: any) { const c = document.createElement('canvas'); c.width = 168; c.height = 150; drawPortrait(c.getContext('2d')!, p, 1, 1, 166, 148); return c.toDataURL(); }
