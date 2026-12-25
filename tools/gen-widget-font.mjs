// 위젯용 둥근 글씨체 만들기 — 주아체(SIL OFL 1.1, widget-font-OFL.txt)의 글자 외곽선만 뽑아 widget-font.json 으로.
// 쓰는 법: node tools/gen-widget-font.mjs <Jua-Regular.ttf> <나올 파일>
import fs from 'node:fs';
const b = fs.readFileSync(process.argv[2]), u16 = (o) => b.readUInt16BE(o), i16 = (o) => b.readInt16BE(o), u32 = (o) => b.readUInt32BE(o);
const T = {}; for (let i = 0; i < u16(4); i++) { const o = 12 + i * 16; T[b.toString('latin1', o, o + 4)] = u32(o + 8); }
const em = u16(T.head + 18), longLoca = i16(T.head + 50), nH = u16(T.hhea + 34), EM = 200;
const loca = (g) => T.glyf + (longLoca ? u32(T.loca + g * 4) : u16(T.loca + g * 2) * 2);
const adv = (g) => u16(T.hmtx + Math.min(g, nH - 1) * 4);
let sub = 0; for (let i = 0; i < u16(T.cmap + 2); i++) { const o = T.cmap + u32(T.cmap + 4 + i * 8 + 4); if (u16(o) === 4) sub = o; }
if (!sub) throw Error('cmap 4 없음');
const segs = u16(sub + 6) / 2;
function gid(ch) {
  for (let i = 0; i < segs; i++) {
    const end = u16(sub + 14 + i * 2); if (ch > end) continue;
    const s = sub + 16 + segs * 2, start = u16(s + i * 2); if (ch < start) return 0;
    const d = i16(s + segs * 2 + i * 2), ro = s + segs * 4 + i * 2, r = u16(ro);
    if (!r) return (ch + d) & 65535;
    const g = u16(ro + r + (ch - start) * 2); return g ? (g + d) & 65535 : 0;
  }
  return 0;
}
function outline(g, depth = 0) {   // → 윤곽 목록, 점 = [x, y, 선 위인가]
  let o = loca(g); if (o === loca(g + 1) || depth > 5) return [];
  const n = i16(o); o += 10;
  if (n < 0) {
    const out = []; let fl;
    do {
      fl = u16(o); const sg = u16(o + 2); o += 4; let dx, dy, m = [1, 0, 0, 1];
      if (fl & 1) { dx = i16(o); dy = i16(o + 2); o += 4; } else { dx = b.readInt8(o); dy = b.readInt8(o + 1); o += 2; }
      const f = () => { o += 2; return i16(o - 2) / 16384; };
      if (fl & 8) { m[0] = m[3] = f(); } else if (fl & 64) { m[0] = f(); m[3] = f(); } else if (fl & 128) m = [f(), f(), f(), f()];
      if (!(fl & 2)) dx = dy = 0;
      for (const c of outline(sg, depth + 1)) out.push(c.map(([x, y, on]) => [x * m[0] + y * m[2] + dx, x * m[1] + y * m[3] + dy, on]));
    } while (fl & 32);
    return out;
  }
  const ends = []; for (let i = 0; i < n; i++, o += 2) ends.push(u16(o));
  o += 2 + u16(o); const np = ends[n - 1] + 1, fl = [];
  while (fl.length < np) { const f = b[o++]; fl.push(f); if (f & 8) for (let r = b[o++]; r > 0; r--) fl.push(f); }
  const axis = (s, same) => { let v = 0; return fl.map((f) => { if (f & s) v += f & same ? b[o++] : -b[o++]; else if (!(f & same)) { v += i16(o); o += 2; } return v; }); };
  const X = axis(2, 16), Y = axis(4, 32), out = []; let a = 0;
  for (const e of ends) { out.push(fl.slice(a, e + 1).map((f, i) => [X[a + i], Y[a + i], !!(f & 1)])); a = e + 1; }
  return out;
}
// 글자 하나 = 너비 글자 1개 + 윤곽들(' ' 로 구분). 좌표는 값 + 160 의 글자 하나 (x, y 번갈아). 곡선은 잘게 펴서 티 안 나는 점을 뺀다
const TOL = 0.8, ch = (v) => { const n = Math.round(v) + 160; if (n < 93 || n > 900) throw Error('범위 밖 ' + v); return String.fromCodePoint(n); };
function thin(p) {   // Douglas–Peucker
  if (p.length < 3) return p;
  const [a, z] = [p[0], p[p.length - 1]], L = Math.hypot(z[0] - a[0], z[1] - a[1]); let k = 0, m = 0;
  for (let i = 1; i < p.length - 1; i++) { const q = p[i], d = L ? Math.abs((z[0] - a[0]) * (a[1] - q[1]) - (a[0] - q[0]) * (z[1] - a[1])) / L : Math.hypot(q[0] - a[0], q[1] - a[1]); if (d > m) { m = d; k = i; } }
  return m <= TOL ? [a, z] : [...thin(p.slice(0, k + 1)).slice(0, -1), ...thin(p.slice(k))];
}
function encode(g) {
  const S = (p) => [p[0] / em * EM, p[1] / em * EM, p[2]], mid = (p, q) => [(p[0] + q[0]) / 2, (p[1] + q[1]) / 2, true];
  const cs = outline(g).filter((c) => c.length > 2).map((c0) => {
    const c = c0.map(S), s = c.findIndex((p) => p[2]);
    const pts = s < 0 ? [mid(c[c.length - 1], c[0]), ...c] : [...c.slice(s), ...c.slice(0, s)];
    pts.push(pts[0]);
    const out = [pts[0]]; let ctl = null;
    const to = (k, e) => { const a = out[out.length - 1]; for (let i = 1; i <= 6; i++) { const t = i / 6; out.push([(1 - t) ** 2 * a[0] + 2 * t * (1 - t) * k[0] + t * t * e[0], (1 - t) ** 2 * a[1] + 2 * t * (1 - t) * k[1] + t * t * e[1]]); } };
    for (const p of pts.slice(1)) {
      if (p[2]) { if (ctl) to(ctl, p); else out.push(p); ctl = null; } else { if (ctl) to(ctl, mid(ctl, p)); ctl = p; }
    }
    return thin(out).slice(0, -1).map((p) => ch(p[0]) + ch(p[1])).join('');
  });
  return ch(adv(g) / em * EM) + cs.join(' ');
}
const chars = new Set(); for (let c = 32; c < 127; c++) chars.add(c);
for (const c of '…·–—−×÷“”‘’~°℃%₩↗↘←→○●★☆♥♡㎏㎞ㆍ') chars.add(c.codePointAt(0));
for (let c = 0x3131; c <= 0x3163; c++) chars.add(c); for (let c = 0xac00; c <= 0xd7a3; c++) chars.add(c);
const g = {}; let miss = 0;
for (const c of chars) { const id = gid(c); if (id) g[String.fromCodePoint(c)] = encode(id); else miss++; }
fs.writeFileSync(process.argv[3], JSON.stringify({ v: 1, em: EM, src: 'Jua (SIL OFL 1.1)', g }));
console.log('글자', Object.keys(g).length, '없는 것', miss, '크기', fs.statSync(process.argv[3]).size);
