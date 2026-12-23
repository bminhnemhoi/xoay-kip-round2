/** Nước, ánh sáng, sương và bờ xa của cảnh cầu. Trời là nền CSS phía sau canvas, tệp này chỉ cho biết màu và cao độ chân trời. */
import * as THREE from "three";
import { NUOC } from "../hop-dong";

export interface MoiTruong {
  /** Gọi mỗi khung hình trước khi vẽ cảnh. gio 0..1, t giây. */
  capNhat(gio: number, t: number, camera: THREE.PerspectiveCamera): void;
  /** Vẽ ảnh phản chiếu xuống nước, gọi sau capNhat, trước renderer.render. */
  veGuong(renderer: THREE.WebGLRenderer, scene: THREE.Scene, camera: THREE.PerspectiveCamera): void;
  datCo(rong: number, cao: number, dpr: number): void;
  huy(): void;
}

// ---------- Bảng màu theo giờ ----------

const TEN_MAU = ["dinh", "giua", "chan", "nuoc", "doi", "nang", "quang"] as const;
type TenMau = (typeof TEN_MAU)[number];
/** nuoc: màu lòng nước, doi: màu đồi trước khi phủ sương, nang: màu nắng, quang: quầng sáng quanh mặt trời. */
type Moc = Record<TenMau, string> & {
  gio: number;
  /** Cao độ và phương vị mặt trời, tính bằng độ. Phương vị 0 là phía -z (sau cầu), 90 là phía +x. */
  cao: number; huong: number;
  /** Cường độ: nắng, trời tỏa xuống, ánh xạ môi trường, lóng lánh trên nước. */
  sNang: number; sTroi: number; sMoi: number; sLong: number;
  /** Độ gợn của mặt nước: rạng sáng lặng, ban ngày có gió. */
  song: number;
};
const MOC: Moc[] = [
  { gio: 0, dinh: "#ffffff", giua: "#f7fbf8", chan: "#d2f0df", nuoc: "#0b6a43", doi: "#5fa583", nang: "#fff4e0", quang: "#0c140f", cao: 34, huong: 112, sNang: 3, sTroi: 0.9, sMoi: 0.8, sLong: 0.35, song: 0.5 },
  { gio: 0.5, dinh: "#ffffff", giua: "#f5fbf7", chan: "#cdeedb", nuoc: "#0d7148", doi: "#5fa583", nang: "#fff1d6", quang: "#141a12", cao: 24, huong: 52, sNang: 3.4, sTroi: 0.8, sMoi: 0.75, sLong: 0.8, song: 0.6 },
  { gio: 1, dinh: "#ffffff", giua: "#f4faf6", chan: "#c8ecd8", nuoc: "#107a4f", doi: "#5fa583", nang: "#fff6e6", quang: "#101812", cao: 46, huong: 118, sNang: 3.2, sTroi: 0.8, sMoi: 0.8, sLong: 0.6, song: 0.8 },
];

const tachMau = (hex: string) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255) as [number, number, number];
const BANG = MOC.map((m) => ({ ...m, ...(Object.fromEntries(TEN_MAU.map((k) => [k, tachMau(m[k])])) as Record<TenMau, [number, number, number]>) }));
type MocSo = (typeof BANG)[number];

/** Hai mốc kẹp giữa gio và tỉ lệ giữa chúng. */
function kep(gio: number): [MocSo, MocSo, number] {
  const g = THREE.MathUtils.clamp(gio, 0, 1);
  const i = Math.max(1, BANG.findIndex((m) => m.gio >= g));
  const a = BANG[i - 1]!, b = BANG[i]!;
  return [a, b, (g - a.gio) / (b.gio - a.gio)];
}
const tronMau = ([a, b, k]: [MocSo, MocSo, number], ten: TenMau, ra: THREE.Color) =>
  ra.setRGB(a[ten][0] + (b[ten][0] - a[ten][0]) * k, a[ten][1] + (b[ten][1] - a[ten][1]) * k, a[ten][2] + (b[ten][2] - a[ten][2]) * k, THREE.SRGBColorSpace);

/** Màu trời theo gio, dùng để đổ nền CSS phía sau canvas: đỉnh, giữa, chân trời (#rrggbb). */
export function mauTroi(gio: number): { dinh: string; giua: string; chan: string } {
  const k = kep(gio), c = new THREE.Color();
  const hex = (ten: TenMau) => `#${tronMau(k, ten, c).getHexString()}`;
  return { dinh: hex("dinh"), giua: hex("giua"), chan: hex("chan") };
}

const vNhin = new THREE.Vector3();
/** Cao độ đường chân trời trên màn hình, 0 là mép trên, 1 là mép dưới. Ra ngoài màn hình thì kẹp về 0 hoặc 1. */
export function yChanTroi(camera: THREE.PerspectiveCamera): number {
  camera.updateMatrixWorld();
  camera.getWorldDirection(vNhin);
  const xuong = vNhin.y < 0;
  vNhin.y = 0;
  if (vNhin.lengthSq() < 1e-8) return xuong ? 0 : 1;
  vNhin.transformDirection(camera.matrixWorldInverse);
  if (vNhin.z > -1e-5) return xuong ? 0 : 1;
  const p = camera.projectionMatrix.elements;
  return THREE.MathUtils.clamp(0.5 - (0.5 * (p[5]! * vNhin.y + p[9]! * vNhin.z)) / -vNhin.z, 0, 1);
}

// ---------- Dữ liệu sinh sẵn ----------

/** Số ngẫu nhiên có hạt giống, để mỗi lần mở trang đồi và sóng đều như nhau. */
function hat(s: number) {
  return () => {
    s = (s + 0x6d2b79f5) | 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Ảnh sóng lặp liền mép: R, G là độ dốc theo x, z; B là nhiễu mềm để chia mảng gió. */
function taoAnhSong(): THREE.DataTexture {
  const N = 256, r = hat(17), sin = Float32Array.from({ length: N }, (_, i) => Math.sin((i / N) * Math.PI * 2));
  const doc = new Float32Array(N * N * 3), dinh = [0, 0, 0];
  const cong = (kenh: number, fx: number, fy: number, bien: number) => {
    const pha = Math.floor(r() * N);
    for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) doc[(y * N + x) * 3 + kenh]! += bien * sin[(fx * x + fy * y + pha) & (N - 1)]!;
  };
  // Mỗi con sóng góp vào cả hai độ dốc với cùng pha nên phải cộng chung, không gọi cong() hai lần.
  for (let i = 0; i < 90; i++) {
    const tan = 2 + 26 * r() ** 1.7, goc = 0.5 + (r() - 0.5) * 2.5;
    const fx = Math.round(tan * Math.cos(goc)), fy = Math.round(tan * Math.sin(goc)), dai = Math.hypot(fx, fy);
    if (!dai) continue;
    const bien = 1 / dai ** 0.55, pha = Math.floor(r() * N);
    for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
      const s = bien * sin[(fx * x + fy * y + pha) & (N - 1)]!, o = (y * N + x) * 3;
      doc[o]! += (s * fx) / dai;
      doc[o + 1]! += (s * fy) / dai;
    }
  }
  for (let i = 0; i < 40; i++) {
    const fx = Math.round((r() - 0.5) * 14), fy = Math.round((r() - 0.5) * 14);
    if (fx || fy) cong(2, fx, fy, 1 / Math.hypot(fx, fy));
  }
  for (let i = 0; i < doc.length; i++) dinh[i % 3] = Math.max(dinh[i % 3]!, Math.abs(doc[i]!));
  const anh = new Uint8Array(N * N * 4);
  for (let i = 0; i < N * N; i++) {
    for (let k = 0; k < 3; k++) anh[i * 4 + k] = Math.round(127.5 + (127.5 * doc[i * 3 + k]!) / dinh[k]!);
    anh[i * 4 + 3] = 255;
  }
  const tex = new THREE.DataTexture(anh, N, N);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.magFilter = THREE.LinearFilter;
  tex.generateMipmaps = true;
  tex.needsUpdate = true;
  return tex;
}

/** Ba lớp đồi, xa trước gần sau: bán kính, độ cao thấp nhất và cao nhất (mét), phần sương phủ. */
const DOI = [
  { r: 2500, thap: 60, cao: 140, suong: 0.78 },
  { r: 1600, thap: 26, cao: 92, suong: 0.66 },
  { r: 950, thap: 5, cao: 40, suong: 0.42 },
] as const;
const DOI_CAO = 200, DOI_N = 4096;

/** Đường sống đồi quanh vòng tròn: gò lớn, gò nhỏ, rồi tán cây lăn tăn. */
function songDoi(lop: number): Float32Array {
  const { thap, cao } = DOI[lop]!, r = hat(101 + lop * 31), ra = new Float32Array(DOI_N);
  const song = Array.from({ length: 46 }, (_, i) => {
    const k = Math.round(3 + i * 1.5 + (i / 46) ** 3 * 160 + r() * 3);
    return { k, bien: 1 / k ** 1.15, pha: r() * Math.PI * 2 };
  });
  const cay = Array.from({ length: 14 }, () => ({ k: Math.round(420 + r() * 1100), pha: r() * Math.PI * 2 }));
  let nho = Infinity, lon = -Infinity;
  for (let i = 0; i < DOI_N; i++) {
    const a = (i / DOI_N) * Math.PI * 2, lech = a + 0.05 * Math.sin(5 * a + lop) + 0.02 * Math.sin(13 * a);
    ra[i] = song.reduce((s, w) => s + w.bien * Math.sin(w.k * lech + w.pha), 0);
    nho = Math.min(nho, ra[i]!); lon = Math.max(lon, ra[i]!);
  }
  for (let i = 0; i < DOI_N; i++) {
    const a = (i / DOI_N) * Math.PI * 2, h = THREE.MathUtils.smoothstep(ra[i]!, nho, lon);
    ra[i] = thap + (cao - thap) * h + cay.reduce((s, w) => s + Math.sin(w.k * a + w.pha), 0) * 0.16 * (1 + h);
  }
  return ra;
}

// ---------- Shader ----------

const SO = (n: number) => n.toFixed(4);
const TROI = /* glsl */ `
uniform vec3 uDinh, uGiua, uChan, uQuang, uNangMau, uNang;
/** Màu trời theo hướng nhìn, hệ tuyến tính. */
vec3 troi(vec3 d) {
  float e = max(d.y, 0.0), s = max(dot(d, uNang), 0.0);
  vec3 c = mix(uChan, uGiua, smoothstep(0.0, 0.26, e));
  c = mix(c, uDinh, smoothstep(0.16, 0.75, e));
  return c + uQuang * (0.22 * pow(s, 6.0) + 0.55 * pow(s, 48.0)) * exp(-e * 1.6);
}`;

/** Xa hơn mặt phẳng xa của máy quay vẫn vẽ: ép độ sâu về sát mặt phẳng đó. */
const EP_XA = /* glsl */ `if (gl_Position.w > 0.0) gl_Position.z = min(gl_Position.z, gl_Position.w * 0.99999);`;

const NUOC_V = /* glsl */ `
#include <common>
#include <shadowmap_pars_vertex>
varying vec3 vP;
void main() {
  vec4 worldPosition = modelMatrix * vec4(position, 1.0);
  vec4 mvPosition = viewMatrix * worldPosition;
  vP = worldPosition.xyz;
  gl_Position = projectionMatrix * mvPosition;
  ${EP_XA}
  #include <shadowmap_vertex>
}`;

const NUOC_F = /* glsl */ `
#include <common>
#include <packing>
#include <lights_pars_begin>
#include <shadowmap_pars_fragment>
#include <shadowmask_pars_fragment>
${TROI}
uniform sampler2D tSong, tGuong, tDoi;
uniform mat4 uMaGuong;
uniform vec3 uNuoc, uDoi, uChanS;
uniform float uT, uLong, uSong, uMat, uTanDoi;
varying vec3 vP;

/** Xoay nền sóng mỗi lớp một góc để các ô lặp không bao giờ trùng nhau. */
vec2 doc(vec2 p, float co, float goc, vec2 troiDi) {
  float c = cos(goc), s = sin(goc);
  vec2 d = texture2D(tSong, mat2(c, -s, s, c) * p / co + troiDi * uT).xy * 2.0 - 1.0;
  return mat2(c, s, -s, c) * d;
}

vec3 nhinDoi(vec3 c, vec3 d) {
  vec2 h = normalize(d.xz + 1e-5);
  float len = d.y / max(length(d.xz), 1e-3);
  float R, y; vec2 q; vec3 m;
  ${DOI.map((l, i) => /* glsl */ `
  R = ${SO(l.r)}; q = vP.xz + h * R; y = len * R;
  m = texture2D(tDoi, vec2(atan(q.y, q.x) / PI2, 0.5)).rgb * ${SO(DOI_CAO)};
  c = mix(c, mix(uDoi, uChan, ${SO(l.suong)}), (1.0 - smoothstep(m[${i}] - 3.0, m[${i}] + 3.0, y)) * uTanDoi);`).join("")}
  return c;
}

void main() {
  vec3 V = cameraPosition - vP;
  float xa = length(V);
  V /= xa;

  // Sóng: hai lớp chính trôi ngược nhau, một lớp gợn nhỏ, mảng gió làm chỗ lặng chỗ gợn.
  vec2 p = vP.xz;
  float gio1 = texture2D(tSong, p / 330.0 + uT * vec2(0.0009, 0.0006)).z;
  float gio2 = texture2D(tSong, vec2(p.y, -p.x) / 117.0 - uT * vec2(0.0016, 0.0005)).z;
  float gioThoi = smoothstep(0.3, 0.72, gio1 * 0.65 + gio2 * 0.35);
  vec2 s = doc(p, 43.0, 0.35, vec2(0.011, 0.016)) * 0.09 + doc(p, 14.3, -0.8, vec2(-0.028, 0.021)) * 0.11;
  #ifndef NHE
  s += doc(p, 4.7, 1.9, vec2(0.05, -0.04)) * 0.10 * (1.0 - smoothstep(60.0, 260.0, xa));
  #endif
  float trenCao = smoothstep(240.0, 420.0, xa) * smoothstep(0.55, 0.8, V.y);
  gioThoi = mix(gioThoi, 0.5, trenCao * 0.8);
  // Nhìn từ rất cao thì gợn nhỏ hơn điểm ảnh, làm phẳng để mặt nước sạch, không nhòe
  s *= uSong * mix(0.45, 1.2, gioThoi) * (1.0 - trenCao);
  vec3 N = normalize(vec3(-s.x, 1.0, -s.y));

  vec3 r = reflect(-V, N);
  r.y = abs(r.y) + 0.002;
  r = normalize(r);

  // Trời và đồi in xuống nước, rồi đè ảnh cầu lên.
  // Trời trắng soi xuống nước ngả mint, không ngả xám.
  vec3 guong = nhinDoi(troi(r), r) * vec3(0.36, 0.86, 0.62);
  float D = clamp(${SO(-NUOC)} / r.y, 8.0, 48.0);
  vec4 q0 = uMaGuong * vec4(vP + r * D, 1.0);
  vec4 q1 = uMaGuong * vec4(vP + (r + vec3(0.0, 0.05 + 0.03 * gioThoi, 0.0)) * D, 1.0);
  vec2 u0 = q0.xy / q0.w, du = q1.xy / q1.w - u0;
  // Lấy mẫu trải theo chiều đứng: gợn nhỏ hơn điểm ảnh kéo hình thành vệt dài.
  vec4 cau = vec4(0.0);
  #ifdef NHE
  cau += texture2D(tGuong, u0 - du * 0.8, 1.0) * 0.28 + texture2D(tGuong, u0) * 0.44 + texture2D(tGuong, u0 + du * 0.8, 1.0) * 0.28;
  #else
  cau += texture2D(tGuong, u0) * 0.26;
  cau += (texture2D(tGuong, u0 - du * 0.5, 0.5) + texture2D(tGuong, u0 + du * 0.5, 0.5)) * 0.19;
  cau += (texture2D(tGuong, u0 - du * 1.2, 1.5) + texture2D(tGuong, u0 + du * 1.2, 1.5)) * 0.12;
  cau += (texture2D(tGuong, u0 - du * 2.4, 2.5) + texture2D(tGuong, u0 + du * 2.4, 2.5)) * 0.06;
  #endif
  vec3 mauCau = cau.rgb / max(cau.a, 1e-3), choi = max(cau.rgb - 1.0, 0.0);
  #ifdef TONE_MAPPING
  mauCau = toneMapping(mauCau);
  #endif
  guong = guong * (1.0 - cau.a) + mauCau * cau.a;

  float bong = getShadowMask();
  #if defined(USE_SHADOWMAP) && NUM_DIR_LIGHT_SHADOWS > 0
  // Cầu dài hơn vùng bóng: cho bóng nhạt dần ở hai đầu thay vì cụt.
  vec2 mepBong = abs(vDirectionalShadowCoord[0].xy * 2.0 - 1.0);
  bong = mix(bong, 1.0, max(smoothstep(0.7, 0.96, mepBong.x), smoothstep(0.9, 0.99, mepBong.y)));
  #endif
  float mat = max(dot(N, V), 0.0);
  // Giữ nước ra xanh thật: chỉ soi một phần trời trắng, nhưng soi đủ cây cầu.
  float F = 0.05 + 0.95 * pow(1.0 - mat, 4.0);
  F *= mix(0.5, 0.95, clamp(cau.a, 0.0, 1.0));
  vec3 long_ = uNuoc * mix(0.66, 1.0, bong) * (0.84 + 0.32 * gioThoi + 1.4 * dot(s, V.xz) + 2.6 * dot(s, uNang.xz));
  vec3 c = mix(long_, guong, F);
  // Đèn sáng quá ngưỡng (emissive lớn hơn 1) giữ phần dư, nên vệt đỏ trên nước vẫn rực.
  #ifdef TONE_MAPPING
  choi = toneMapping(choi * F);
  #else
  choi *= F;
  #endif
  c += choi;

  // Lóng lánh: vệt nắng mềm và các đốm chớp trên gợn nhỏ.
  vec3 H = normalize(V + uNang);
  float vet = pow(max(dot(N, H), 0.0), 160.0);
  vec2 g = s + doc(p, 2.9, 0.9, vec2(0.09, 0.07)) * 0.16;
  float dom = pow(max(dot(normalize(vec3(-g.x, 1.0, -g.y)), H), 0.0), 900.0);
  c += uNangMau * uLong * bong * (vet * 0.35 + dom * 2.2);

  gl_FragColor = linearToOutputTexel(vec4(min(c, 1.0), 1.0));
  // Tan vào màu chân trời ngay trong hệ màu của màn hình, để trùng khít nền CSS.
  float mo = 1.0 - exp(-uMat * uMat * xa * xa);
  gl_FragColor.rgb = mix(gl_FragColor.rgb, uChanS, max(mo, smoothstep(700.0, 2200.0, xa)));
  gl_FragColor.rgb += (rand(gl_FragCoord.xy) - 0.5) / 255.0;
}`;

const DOI_V = /* glsl */ `
attribute float aSuong;
varying vec2 vHuong;
varying float vCao, vSuong;
void main() {
  vCao = position.y - ${SO(NUOC)};
  vSuong = aSuong;
  vHuong = position.xz;
  gl_Position = projectionMatrix * viewMatrix * vec4(position, 1.0);
  ${EP_XA}
}`;
const DOI_F = /* glsl */ `
#include <common>
uniform vec3 uDoiS, uChanS, uGiuaS, uQuangS, uNang;
varying vec2 vHuong;
varying float vCao, vSuong;
void main() {
  // Chân đồi chìm trong sương nên bờ nước không có mép.
  float s = mix(1.0, vSuong, smoothstep(0.0, 1.0, vCao / (26.0 + 60.0 * vSuong)));
  // Phía mặt trời, sườn đồi ửng theo quầng sáng.
  float ung = pow(max(dot(normalize(vHuong), normalize(uNang.xz)), 0.0), 10.0);
  gl_FragColor = vec4(mix(mix(uDoiS, uQuangS, ung * 0.6), mix(uChanS, uGiuaS, smoothstep(10.0, 190.0, vCao)), s) + (rand(gl_FragCoord.xy) - 0.5) / 255.0, 1.0);
}`;

const VOM_V = /* glsl */ `
varying vec3 vD;
void main() {
  vD = position;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
}`;
const VOM_F = /* glsl */ `
#include <common>
${TROI}
uniform vec3 uNuoc;
varying vec3 vD;
void main() {
  vec3 d = normalize(vD);
  vec3 c = d.y > 0.0 ? troi(d) : mix(uChan, uNuoc, smoothstep(0.0, 0.35, -d.y));
  // Bớt sắc vàng để thép vẫn ra xanh rừng lúc mặt trời mọc.
  gl_FragColor = vec4(mix(c, uGiua, 0.3), 1.0);
}`;

// ---------- Dựng ----------

/** Đĩa nước bám theo máy quay, vòng càng xa càng thưa. */
function taoDia(): THREE.BufferGeometry {
  const VONG = 28, CANH = 96, vt: number[] = [0, 0, 0], ds: number[] = [];
  for (let i = 0; i < VONG; i++) for (let j = 0; j < CANH; j++) {
    const r = 6 * (9000 / 6) ** (i / (VONG - 1)), a = (j / CANH) * Math.PI * 2;
    vt.push(r * Math.cos(a), 0, r * Math.sin(a));
  }
  const o = (i: number, j: number) => 1 + i * CANH + (j % CANH);
  for (let j = 0; j < CANH; j++) {
    ds.push(0, o(0, j + 1), o(0, j));
    for (let i = 1; i < VONG; i++) ds.push(o(i - 1, j), o(i - 1, j + 1), o(i, j), o(i, j), o(i - 1, j + 1), o(i, j + 1));
  }
  return new THREE.BufferGeometry().setAttribute("position", new THREE.Float32BufferAttribute(vt, 3)).setIndex(ds);
}

function taoDoi(): { hinh: THREE.BufferGeometry; anh: THREE.DataTexture } {
  const vt: number[] = [], lop: number[] = [], ds: number[] = [], anh = new Uint8Array(DOI_N * 4).fill(255);
  DOI.forEach((d, l) => {
    const song = songDoi(l), dau = vt.length / 3;
    for (let i = 0; i < DOI_N; i++) {
      const a = (i / DOI_N) * Math.PI * 2, h = song[i]!, n = dau + i * 2, m = dau + ((i + 1) % DOI_N) * 2;
      anh[i * 4 + l] = Math.round((h / DOI_CAO) * 255);
      vt.push(d.r * Math.cos(a), NUOC, d.r * Math.sin(a), d.r * Math.cos(a), NUOC + h, d.r * Math.sin(a));
      lop.push(d.suong, d.suong);
      ds.push(n, m, n + 1, n + 1, m, m + 1);
    }
  });
  const hinh = new THREE.BufferGeometry().setAttribute("position", new THREE.Float32BufferAttribute(vt, 3)).setAttribute("aSuong", new THREE.Float32BufferAttribute(lop, 1)).setIndex(ds);
  const tex = new THREE.DataTexture(anh, DOI_N, 1);
  tex.wrapS = THREE.RepeatWrapping;
  tex.minFilter = tex.magFilter = THREE.LinearFilter;
  tex.needsUpdate = true;
  return { hinh, anh: tex };
}

/** Hộp cần đổ bóng: đoạn x từ -60 đến 60, từ mặt nước lên đỉnh tháp. */
const GOC_HOP = [-60, 60].flatMap((x) => [NUOC - 1, 46].flatMap((y) => [-11, 11].map((z) => new THREE.Vector3(x, y, z))));
/** Số bậc của gio; mỗi bậc sinh lại ánh xạ môi trường một lần. */
const BAC = 48;
const MAT_SUONG = 0.0011;

/** nhe = true cho điện thoại hoặc máy yếu. */
export function taoMoiTruong(renderer: THREE.WebGLRenderer, scene: THREE.Scene, nhe: boolean): MoiTruong {
  renderer.shadowMap.enabled = true;

  // Màu dùng chung: các shader trỏ vào cùng một đối tượng nên chỉ cập nhật một chỗ.
  const mau = Object.fromEntries(TEN_MAU.map((k) => [k, new THREE.Color()])) as Record<TenMau, THREE.Color>;
  const chanS = new THREE.Color(), doiS = new THREE.Color(), giuaS = new THREE.Color(), quangS = new THREE.Color(), huongNang = new THREE.Vector3();
  const uTroi = {
    uDinh: { value: mau.dinh }, uGiua: { value: mau.giua }, uChan: { value: mau.chan },
    uQuang: { value: mau.quang }, uNangMau: { value: mau.nang }, uNang: { value: huongNang },
  };

  const anhSong = taoAnhSong(), doi = taoDoi();
  anhSong.anisotropy = Math.min(nhe ? 2 : 8, renderer.capabilities.getMaxAnisotropy());
  const guong = new THREE.WebGLRenderTarget(2, 2, {
    type: THREE.HalfFloatType, samples: nhe ? 0 : 4, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter,
  });
  const maGuong = new THREE.Matrix4();

  const uNuoc = {
    ...THREE.UniformsUtils.clone(THREE.UniformsLib.lights),
    ...uTroi,
    tSong: { value: anhSong }, tGuong: { value: guong.texture }, tDoi: { value: doi.anh }, uMaGuong: { value: maGuong },
    uNuoc: { value: mau.nuoc }, uDoi: { value: mau.doi }, uChanS: { value: chanS },
    uT: { value: 0 }, uLong: { value: 0 }, uSong: { value: 1 }, uMat: { value: MAT_SUONG }, uTanDoi: { value: 0.75 },
  };
  const nuoc = new THREE.Mesh(taoDia(), new THREE.ShaderMaterial({
    uniforms: uNuoc, vertexShader: NUOC_V, fragmentShader: NUOC_F, lights: true, defines: nhe ? { NHE: 1 } : {},
  }));
  nuoc.position.y = NUOC;
  nuoc.receiveShadow = true;
  const dayDoi = new THREE.Mesh(doi.hinh, new THREE.ShaderMaterial({
    uniforms: { uDoiS: { value: doiS }, uChanS: { value: chanS }, uGiuaS: { value: giuaS }, uQuangS: { value: quangS }, uNang: uTroi.uNang }, vertexShader: DOI_V, fragmentShader: DOI_F,
    side: THREE.DoubleSide, depthTest: false, depthWrite: false,
  }));
  dayDoi.renderOrder = -10;
  nuoc.frustumCulled = dayDoi.frustumCulled = false;

  const nang = new THREE.DirectionalLight(), troi = new THREE.HemisphereLight();
  nang.castShadow = true;
  nang.shadow.mapSize.setScalar(nhe ? 1024 : 2048);
  nang.shadow.bias = -0.0004;
  nang.shadow.normalBias = 0.04;
  nang.shadow.radius = 2;

  const suong = new THREE.FogExp2(0, MAT_SUONG);
  scene.fog = suong;
  scene.add(nuoc, dayDoi, nang, nang.target, troi);

  // Ánh xạ môi trường: vòm trời riêng, không nằm trong cảnh chính.
  const canhTroi = new THREE.Scene();
  const vom = new THREE.Mesh(new THREE.SphereGeometry(10, 32, 24), new THREE.ShaderMaterial({
    uniforms: { ...uTroi, uNuoc: uNuoc.uNuoc }, vertexShader: VOM_V, fragmentShader: VOM_F, side: THREE.BackSide,
  }));
  canhTroi.add(vom);
  const pmrem = new THREE.PMREMGenerator(renderer);
  let moi: THREE.WebGLRenderTarget | null = null, bac = -1, sangBac = 1, gioCu = -1;

  const doSang = () => 0.2126 * mau.giua.r + 0.7152 * mau.giua.g + 0.0722 * mau.giua.b;
  const quay = new THREE.Matrix4(), goc = new THREE.Vector3(), tam = new THREE.Vector3(0, 12, 0);

  function doiGio(gio: number) {
    const k = kep(gio), [a, b, w] = k;
    const so = (ten: "cao" | "huong" | "sNang" | "sTroi" | "sMoi" | "sLong" | "song") => a[ten] + (b[ten] - a[ten]) * w;
    for (const ten of TEN_MAU) tronMau(k, ten, mau[ten]);
    // Sương tính trong hệ màu màn hình nên giữ thêm bản chưa đổi sang tuyến tính.
    chanS.copy(mau.chan).convertLinearToSRGB();
    doiS.copy(mau.doi).convertLinearToSRGB();
    giuaS.copy(mau.giua).convertLinearToSRGB();
    quangS.copy(mau.quang).convertLinearToSRGB();
    suong.color.copy(mau.chan);

    const cao = so("cao") * THREE.MathUtils.DEG2RAD, huong = so("huong") * THREE.MathUtils.DEG2RAD;
    huongNang.set(Math.cos(cao) * Math.sin(huong), Math.sin(cao), -Math.cos(cao) * Math.cos(huong));
    nang.color.copy(mau.nang);
    nang.intensity = so("sNang");
    nang.target.position.copy(tam);
    nang.position.copy(tam).addScaledVector(huongNang, 160);
    // Ôm sát vùng bóng quanh cầu theo hướng nắng hiện tại.
    quay.lookAt(nang.position, tam, THREE.Object3D.DEFAULT_UP).transpose();
    const c = nang.shadow.camera;
    c.left = c.bottom = Infinity;
    c.right = c.top = -Infinity;
    for (const g of GOC_HOP) {
      goc.copy(g).sub(tam).applyMatrix4(quay);
      c.left = Math.min(c.left, goc.x); c.right = Math.max(c.right, goc.x);
      c.bottom = Math.min(c.bottom, goc.y); c.top = Math.max(c.top, goc.y);
    }
    c.near = 60;
    c.far = 420;
    c.updateProjectionMatrix();

    troi.color.copy(mau.giua).lerp(mau.chan, 0.4);
    troi.groundColor.copy(mau.nuoc).lerp(mau.giua, 0.3);
    troi.intensity = so("sTroi");
    uNuoc.uLong.value = so("sLong");
    uNuoc.uSong.value = so("song");

    const n = Math.round(gio * BAC);
    if (n !== bac) {
      bac = n;
      sangBac = doSang();
      const cu = moi;
      moi = pmrem.fromScene(canhTroi, 0.03, 0.1, 50, { size: nhe ? 64 : 128 });
      scene.environment = moi.texture;
      cu?.dispose();
    }
    // Giữa hai bậc chỉ bù độ sáng, mắt không thấy nhảy.
    scene.environmentIntensity = (so("sMoi") * doSang()) / sangBac;
  }

  const mayGuong = new THREE.PerspectiveCamera(), mp = new THREE.Plane(), kc = new THREE.Vector4(), q = new THREE.Vector4();
  const xoay = new THREE.Matrix4(), nhin = new THREE.Vector3(), LEN = new THREE.Vector3(0, 1, 0);
  const mauNen = new THREE.Color();

  return {
    capNhat(gio, t, camera) {
      const g = THREE.MathUtils.clamp(gio, 0, 1);
      if (Math.abs(g - gioCu) > 1e-5) doiGio((gioCu = g));
      uNuoc.uT.value = t % 3600;
      nuoc.position.x = camera.position.x;
      nuoc.position.z = camera.position.z;
    },

    veGuong(may, canh, camera) {
      if (camera.position.y <= NUOC || yChanTroi(camera) >= 1) return;
      // Máy quay đối xứng qua mặt nước.
      mayGuong.position.setFromMatrixPosition(camera.matrixWorld);
      mayGuong.position.y = 2 * NUOC - mayGuong.position.y;
      xoay.extractRotation(camera.matrixWorld);
      nhin.set(0, 0, -1).applyMatrix4(xoay);
      nhin.y *= -1;
      mayGuong.up.set(0, 1, 0).applyMatrix4(xoay).reflect(LEN);
      mayGuong.lookAt(nhin.add(mayGuong.position));
      mayGuong.updateMatrixWorld();
      const pm = mayGuong.projectionMatrix.copy(camera.projectionMatrix), e = pm.elements;
      e[8]! *= -1;
      // Nới góc nhìn một chút để sóng ở mép màn hình vẫn có hình mà lấy.
      e[0]! *= 0.9;
      e[5]! *= 0.9;
      maGuong.set(0.5, 0, 0, 0.5, 0, 0.5, 0, 0.5, 0, 0, 0.5, 0.5, 0, 0, 0, 1).multiply(pm).multiply(mayGuong.matrixWorldInverse);
      // Mặt cắt gần trùng mặt nước, bỏ phần trụ nằm dưới nước (Lengyel, oblique near-plane clipping).
      mp.normal.copy(LEN);
      mp.constant = -NUOC;
      mp.applyMatrix4(mayGuong.matrixWorldInverse);
      kc.set(mp.normal.x, mp.normal.y, mp.normal.z, mp.constant);
      q.set((Math.sign(kc.x) + e[8]!) / e[0]!, (Math.sign(kc.y) + e[9]!) / e[5]!, -1, (1 + e[10]!) / e[14]!);
      kc.multiplyScalar(2 / kc.dot(q));
      e[2] = kc.x; e[6] = kc.y; e[10] = kc.z + 1; e[14] = kc.w;
      mayGuong.projectionMatrixInverse.copy(pm).invert();

      const dichCu = may.getRenderTarget(), bongCu = may.shadowMap.autoUpdate, moCu = may.getClearAlpha();
      may.getClearColor(mauNen);
      may.setClearColor(0, 0);
      may.shadowMap.autoUpdate = false;
      nuoc.visible = dayDoi.visible = false;
      may.setRenderTarget(guong);
      may.clear();
      may.render(canh, mayGuong);
      may.setRenderTarget(dichCu);
      nuoc.visible = dayDoi.visible = true;
      may.shadowMap.autoUpdate = bongCu;
      may.setClearColor(mauNen, moCu);
    },

    datCo(rong, cao, dpr) {
      const k = dpr / (nhe ? 3 : 2);
      guong.setSize(Math.max(2, Math.round(rong * k)), Math.max(2, Math.round(cao * k)));
    },

    huy() {
      scene.remove(nuoc, dayDoi, nang, nang.target, troi);
      if (scene.environment === moi?.texture) scene.environment = null;
      if (scene.fog === suong) scene.fog = null;
      scene.environmentIntensity = 1;
      for (const m of [nuoc, dayDoi, vom]) { m.geometry.dispose(); m.material.dispose(); }
      anhSong.dispose();
      doi.anh.dispose();
      guong.dispose();
      nang.dispose();
      troi.dispose();
      moi?.dispose();
      pmrem.dispose();
    },
  };
}
