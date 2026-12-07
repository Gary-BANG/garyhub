const clamp = x => Math.max(0, Math.min(1, x)), lerp = (a, b, x) => a + (b - a) * x, smooth = x => (x = clamp(x), x * x * (3 - 2 * x)), TAU = Math.PI * 2;
let c;
const G = 308, B = 58;
function line(points, col, w = 2) { c.beginPath(); points.forEach(([x, y], i) => i ? c.lineTo(x, y) : c.moveTo(x, y)); c.strokeStyle = col; c.lineWidth = w; c.lineCap = 'round'; c.lineJoin = 'round'; c.stroke(); }
function poly(points, col) { c.beginPath(); points.forEach(([x, y], i) => i ? c.lineTo(x, y) : c.moveTo(x, y)); c.closePath(); c.fillStyle = col; c.fill(); }
function oval(x, y, rx, ry, color, w = 0) { c.beginPath(); c.ellipse(x, y, Math.max(.01, rx), Math.max(.01, ry), 0, 0, TAU); if (w) {
    c.strokeStyle = color;
    c.lineWidth = w;
    c.stroke();
}
else {
    c.fillStyle = color;
    c.fill();
} }
function txt(s, x, y, col = '#fff5d6', size = 15, align = 'left', b = false) { c.font = (b ? 'bold ' : '') + size + 'px "Microsoft YaHei","Noto Sans CJK SC",sans-serif'; c.textAlign = align; c.textBaseline = 'middle'; c.fillStyle = col; c.fillText(s, x, y); }
function badge(s, x, y, color = '#ffe3a4') { c.font = 'bold 12px sans-serif'; const w = c.measureText(s).width + 15; c.fillStyle = '#142e32ec'; c.fillRect(x - w / 2, y - 9, w, 18); txt(s, x, y, color, 12, 'center', true); }
function star(x, y, r, col, turn = 0) { poly(Array.from({ length: 8 }, (_, i) => [x + Math.cos(i * Math.PI / 4 + turn) * r * (i % 2 ? .22 : 1), y + Math.sin(i * Math.PI / 4 + turn) * r * (i % 2 ? .22 : 1)]), col); }
function arc(x, y, rx, ry, a, b, thick, col, rot = 0) { c.save(); c.translate(x, y); c.rotate(rot); let pts = [], ins = []; for (let n = 0; n <= 28; n++) {
    let u = n / 28, t = lerp(a, b, u), d = thick * Math.sin(Math.PI * u) ** .7;
    pts.push([rx * Math.cos(t), ry * Math.sin(t)]);
    ins.unshift([(rx - d) * Math.cos(t), (ry - d * .65) * Math.sin(t)]);
} poly([...pts, ...ins], col); line(pts, '#fff8dd', 1.5); c.restore(); }
function sparks(x, y, p, col, n = 8, amp = 1) { for (let j = 0; j < n; j++) {
    let a = (j * 2.399 + 1.2), k = (22 + (j % 4) * 11) * amp;
    let xx = x + Math.cos(a) * k * p, yy = y + Math.sin(a) * k * p + 8 * p * p;
    line([[xx, yy], [xx + Math.cos(a) * 6 * (1 - p), yy + Math.sin(a) * 6 * (1 - p)]], col, 2 * (1 - p) + .5);
} }
function sword(x, y, len, width, angle) { c.save(); c.translate(x, y); c.rotate(angle); poly([[-width * .5, 0], [width * .5, 0], [width * .36, -len * .8], [0, -len], [-width * .36, -len * .8]], '#8ed8f2'); poly([[0, 0], [width * .5, 0], [width * .36, -len * .8], [0, -len]], '#efffff'); line([[-width, 1], [width, 1]], '#ffc779', 5); line([[0, 3], [0, 18]], '#b88762', 5); c.restore(); }
function rock(x, y, w, h, seed = 0) { poly([[x - w * .58, y], [x - w * .38, y - h * .52], [x + w * .06, y - h], [x + w * .32, y - h * .83], [x + w * .55, y - h * .32], [x + w * .6, y]], '#79614c'); poly([[x - w * .58, y], [x + w * .06, y - h], [x + w * .16, y - h * .62], [x - w * .12, y]], '#b79b6c'); poly([[x + w * .06, y - h], [x + w * .32, y - h * .83], [x + w * .47, y - h * .44], [x + w * .16, y - h * .62]], '#e8c68d'); line([[x - w * .5, y - 1], [x - w * .08, y - h * .69], [x + w * .06, y - h]], '#ffd699', 2); line([[x + w * .03, y], [x + w * .19, y - h * .32], [x + w * .10, y - h * .47]], '#65594e', 2); }
function fxdraw(f, o, t) {
    let v = (t - f.t) / f.len;
    if (v < 0 || v > 1)
        return;
    let p = clamp(v), fade = Math.min(1, (1 - p) * 5);
    c.save();
    c.globalAlpha = fade;
    switch (f.k) {
        case 'moon':
        case 'downmoon': {
            let up = f.k === 'moon', grow = .2 + .8 * smooth(p / .58), w = f.w * grow, hh = f.h * (.45 + .55 * grow);
            c.translate(f.x, up ? G - 4 : G - f.h - 4);
            if (!up)
                c.scale(1, -1);
            c.beginPath();
            c.moveTo(-12, -15);
            c.bezierCurveTo(w * .20, 9, w * .84, -hh * .08, w, -hh);
            c.bezierCurveTo(w * 1.03, -hh * .53, w * .86, 17, w * .51, 9);
            c.bezierCurveTo(w * .23, 9, 8, -8, -12, -15);
            c.fillStyle = '#53d6ff';
            c.shadowColor = '#60dbff';
            c.shadowBlur = 13;
            c.fill();
            c.shadowBlur = 0;
            c.beginPath();
            c.moveTo(-8, -13);
            c.bezierCurveTo(w * .25, 6, w * .85, -hh * .10, w * .992, -hh * .90);
            c.bezierCurveTo(w * .91, -hh * .28, w * .77, 11, w * .49, 4);
            c.quadraticCurveTo(w * .17, 1, -8, -13);
            c.fillStyle = '#efffff';
            c.fill();
            for (let j = 0; j < 6; j++) {
                let x = w * (.2 + .13 * j);
                star(x, -hh * .14 - 8 - (j % 3) * 9 * p, 2 + 3 * Math.sin(p * Math.PI), '#d8fbff');
            }
            break;
        }
        case 'thrustline': {
            let xx = lerp(f.x, f.end, p);
            poly([[f.x, G - 45], [xx - 10, G - 49], [xx + 30, G - 45], [xx - 11, G - 41]], '#92e1ef');
            line([[Math.max(f.x, xx - 64), G - 44], [xx + 32, G - 44]], '#fff6bf', 3);
            break;
        }
        case 'backsweep':
            arc(f.x, G - 45, f.w, 43, Math.PI * .60 + p * .55, Math.PI * 1.48 + p * .25, 15, '#f6c38e');
            break;
        case 'stab': {
            let reach = f.w * (.55 + .45 * Math.sin(Math.PI * p));
            poly([[f.x, f.y], [f.x + reach * .65, f.y - 5], [f.x + reach, f.y], [f.x + reach * .60, f.y + 4]], '#abedff');
            line([[f.x + 5, f.y], [f.x + reach, f.y]], '#fff9cc', 2);
            break;
        }
        case 'testhit': {
            star(f.x - 34 + 32 * p, G - 41, 5, '#fdd4aa');
            break;
        }
        case 'ninearc': {
            const ang = (f.j * 2.40) % TAU;
            arc(f.x, G - 49, 125, 86, -1.1 + p * .6, 1.1 + p * .6, 13, '#9fe9ff', ang);
            break;
        }
        case 'scatter':
        case 'collect': {
            let back = f.k === 'collect';
            for (let j = 0; j < 9; j++) {
                let a = j * TAU / 9;
                let radius = back ? lerp(232, 4, smooth(p)) : lerp(55, 251, p);
                let xx = f.x + Math.cos(a) * radius, yy = (back ? lerp(G - 54, 102, p) : G - 60) + Math.sin(a) * radius * .35;
                arc(xx, yy, 27, 11, -1.4, .97, 7, back ? '#67d9fa' : '#b0e9ff', a);
            }
            break;
        }
        case 'skyblade': {
            let k = smooth((p - .16) / .39);
            sword(f.x + 8, 147 + 28 * k, 190 + 155 * smooth(p / .55), 25, lerp(-.10, 2.27, k));
            if (p > .51)
                arc(f.x + 12, 174, 290, 150, -1.0, .86, 20, '#99dfff');
            break;
        }
        case 'spin': {
            let a = p * TAU;
            arc(f.x + 6, G - 47, f.r, 29, a - .92, a + 1.5, 12, '#ffd499');
            arc(f.x + 6, G - 42, f.r * .85, 25, a + 2.3, a + 3.5, 6, '#d68c55');
            break;
        }
        case 'charge': {
            let x = lerp(f.x, f.x + f.w, p);
            for (let j = 0; j < 4; j++)
                line([[x - 42 - 8 * j, G - 10 - j * 8], [x - 5 - j * 4, G - 12 - j * 8]], '#ecc894', 2);
            break;
        }
        case 'shieldhit': {
            star(f.x + 9, G - 55, (1 - p) * 24, '#fce7aa');
            badge('来击 100 → ' + f.n, f.x + 16, G - 132, '#ffe08e');
            break;
        }
        case 'ridge': {
            let k = p < .22 ? smooth(p / .22) : 1 - smooth((p - .40) / .60);
            rock(f.x, G + 1, f.w, f.h * k);
            if (p < .40)
                sparks(f.x, G - 6, p / .40, '#e8c38a', 8, 1.4);
            break;
        }
        case 'fallrock': {
            let k = clamp(p / .76);
            let xx = f.x + 32 * (1 - k), yy = G - 31 - 114 * (1 - k * k);
            rock(xx, yy, 25, 23);
            if (p > .76)
                sparks(f.x, G - 35, (p - .76) / .24, '#efc68a', 7);
            break;
        }
        case 'stones': {
            for (let j = 0; j < f.count; j++) {
                let a = (j + .5) / f.count, xx = f.x + (a * 2 - 1) * f.r + Math.sin(j * 3) * 23 * p, yy = G - 10 - (50 + 50 * (Math.sin(j * 4) * .5 + .5)) * Math.sin(Math.PI * p);
                rock(xx, yy, 6 + (j % 4) * 2, 8 + (j % 5) * 2);
            }
            break;
        }
        case 'mountain': {
            let k = smooth(p / .55), yy = lerp(98, G + 4, smooth((p - .55) / .25));
            if (p < .57) {
                for (let j = 0; j < 17; j++) {
                    let a = j * 2.40;
                    rock(f.x + Math.cos(a) * 220 * (1 - k), yy + Math.sin(a) * 76 * (1 - k), 8, 11);
                }
            }
            rock(f.x, yy, 172 * k, 111 * k);
            if (p > .78) {
                oval(f.x, G, 110 * (p - .78) / .22, 9, '#f8d5a2', 3);
                sparks(f.x, G - 15, (p - .78) / .22, '#bb9979', 16, 2.4);
            }
            break;
        }
        case 'giantFist': {
            c.translate(f.x,f.y-43);
            const x=10+69*smooth(p/.52);
            for(let i=0;i<4;i++)line([[x-55-i*3,-9+i*6],[x-14,-7+i*5]],'#ffc18a',3-i*.4);
            c.translate(x,0);
            poly([[-21,-10],[-14,-15],[-4,-15],[0,-18],[8,-16],[14,-13],[16,-7],[15,4],[9,10],[-3,13],[-14,7],[-23,6]],'#dd8a52');
            for(let j=0;j<4;j++)line([[-11+j*6,-11],[ -8+j*6,-14+j*.8],[-4+j*6,-9+j*.6]],'#fff0b3',2.5);
            line([[-11,5],[-2,1],[6,3]],'#9c533a',2.5);break;
        }
        case 'martialHit': {
            c.translate(f.x,f.y);
            if(f.move==="sweep"||f.move==="driveSweep"){
                arc(0,-15,91,18,.10+3*p,3.8+3*p,7,'#ffc483');
                arc(0,-14,82,16,2.50+3*p,5+3*p,4,'#ffefb9');
            }else if(f.move==="hammer"){
                oval(0,-2,58*p,6*p,'#ffd7a3',2);sparks(0,-6,p,'#eab786',9,1.3);
            }else if(f.move==="flurry"){
                c.scale(f.dir,1);arc(0,-42,76,47,-1.4+f.j%3*.65, .2+f.j%3*.65,7,'#ffcb82');
            }else{
                const lift=f.move==="upper"?-35:0;
                for(let k=0;k<3;k++)line([[24+9*p,-28-k*4],[72+6*p-k*5,-30-k*4+lift]],k===1?'#fff1bf':'#e7a574',2.4-k*.4);
            }
            break;
        }
        case 'fireball': {
            let x = f.x + f.w * p, y = G - 42;
            for (let j = 7; j >= 0; j--) {
                let k = j / 8;
                oval(x - j * 5, y + Math.sin(p * 25 + j) * 3 * k, 17 * (1 - k * .8), 12 * (1 - k * .7), j > 3 ? '#c35b35' : '#ff9e46');
            }
            oval(x + 4, y, 9, 8, '#ffed9a');
            break;
        }
        case 'fireboom':
        case 'reaction': {
            let r = (f.r || 76) * (.12 + .88 * smooth(p / .77));
            oval(f.x, G - 21, r, r * .29, '#ff9f52', 3);
            for (let k = 0; k < 9; k++) {
                let a = k * 2.4;
                let xx = f.x + Math.cos(a) * r * .8, yy = G - 24 + Math.sin(a) * r * .34;
                star(xx, yy, 17 * (1 - p), f.k === 'reaction' && k % 2 ? '#a7eeff' : '#ffd691', p * 2);
            }
            break;
        }
        case 'blink': {
            for (let j = 0; j < 2; j++) {
                let xx = j ? f.end : f.x;
                oval(xx, G - 45, 8 + 10 * Math.sin(p * Math.PI), 49 * Math.sin(p * Math.PI), '#a8fffc', 3);
                sparks(xx, G - 41, p, '#a6eeee', 8);
            }
            break;
        }
        case 'prism': {
            if (p < .88) {
                const h = 34 + 7 * Math.sin(p * 24);
                poly([[f.x, G - 4], [f.x - 14, G - 19], [f.x - 6, G - h], [f.x + 7, G - h - 7], [f.x + 14, G - 18]], '#66cce9');
                poly([[f.x, G - 4], [f.x - 6, G - h], [f.x + 7, G - h - 7]], '#d6fcff');
                oval(f.x, G - 3, f.r, 7, '#9adee9', 1);
            }
            if (p > .80) {
                let k = (p - .8) / .2;
                oval(f.x, G - 11, f.r * k, 24 * k, '#c1f7ff', 4);
                sparks(f.x, G - 14, k, '#d2ffff', 12, 2);
            }
            break;
        }
        case 'lightning': {
            let a = f.start, b = f.endPoint;
            let ay = a.y - 30, by = b.y - 33, xx = lerp(a.x, b.x, clamp(p * 4)), yy = lerp(ay, by, clamp(p * 4));
            let pts = Array.from({ length: 9 }, (_, j) => [lerp(a.x, xx, j / 8), lerp(ay, yy, j / 8) + (j === 0 || j === 8 ? 0 : Math.sin(j * 10 + f.t * 100 + Math.floor(p * 5)) * 10)]);
            line(pts, f.stream ? '#e0a7fa' : '#80adfd', 7);
            line(pts, '#eeffff', 2);
            break;
        }
        case 'cloud': {
            let k = clamp(p / .30), xx = f.x, yy = 190;
            for (let j = 0; j < 7; j++)
                oval(xx + (j - 3) * 11 * k, yy + (j % 2) * 6, (21 + j % 3) * k, 15 * k, '#665d8b');
            if (p > .25) {
                let v = clamp((p - .25) / .52);
                oval(xx, G - 10, f.r * v, 31 * v, '#bdc6ff', 3);
                for (let j = 0; j < 3; j++)
                    line([[xx, yy + 10], [xx + (j - 1) * 48, yy + 34], [xx + (j - 1) * 39, yy + 40], [xx + (j - 1) * 78, G - 12]], '#dfd8ff', 2);
            }
            break;
        }
        case 'throw':
        case 'lamp': {
            let x = f.k === 'throw' ? lerp(f.x, f.to, p) : f.x, y = f.k === 'throw' ? lerp(G - 64, 112, p) - 45 * Math.sin(p * Math.PI) : 112 + 2 * Math.sin(p * 14);
            oval(x, y, 18, 17, '#ffcc644b');
            poly([[x - 10, y - 8], [x + 10, y - 8], [x + 7, y + 9], [x - 7, y + 9]], '#ffca65');
            line([[x - 11, y - 9], [x + 11, y - 9]], '#9c6a38', 4);
            star(x, y, 5, '#fffaad');
            break;
        }
        case 'fallstar': {
            let b = f.endPoint, x = lerp(f.x, b.x, p) + Math.sin(p * Math.PI) * ((f.j % 3) - 1) * 17, y = lerp(116, b.y - 21, p ** 1.35);
            line([[lerp(f.x, x, .90), y - 17], [x, y]], '#ffde92', 3);
            star(x, y, 8, '#fff2b5', p * 1.8);
            if (p > .90)
                oval(b.x, b.y - 4, .25 * B, 5, '#ffe59a', 2);
            break;
        }
    }
    c.restore();
}
export function drawCastEffects(ctx, cast) {
    const o = cast.track;
    c = ctx;
    c.save();
    c.translate(cast.x, cast.y);
    c.scale(cast.dir * 32 / 58, 32 / 58);
    c.translate(-o.origin, -G);
    for (const f of o.fx){
        if(cast.i===9 && (f.k==="fireboom" || (cast.fireDone&&f.k==="fireball")))continue;
        fxdraw(f,o,cast.age);
    }
    for (const f of cast.liveFx)
        fxdraw(f, o, cast.age);
    c.restore();
}
