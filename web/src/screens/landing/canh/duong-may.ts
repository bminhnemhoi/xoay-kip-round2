import { CANH, type TenCanh, type TrangThai } from "../hop-dong";

/** Mốc của đường máy: ở cảnh nào, đi được bao nhiêu phần, máy đứng đâu. Trường không ghi thì giữ theo mốc trước. */
type Moc = [TenCanh, number, Partial<TrangThai>];

const GOC: TrangThai = { px: -27, py: -1.6, pz: 55, tx: 8, ty: 5.6, tz: 0, goc: 43, gio: 0, lap: 0, mau: 0, xe: -29, chan: 0, dung: 0, dan: 0, dich: 0, nang: 0 };

const NGANG: Moc[] = [
  ["mo-dau", 0, GOC],
  ["mo-dau", 0.35, { px: -24, py: -0.6, pz: 62 }],
  ["vi-sao", 0.12, { px: 0, py: 0, pz: 168, tx: 0, ty: 0.5, goc: 21, gio: 0.08, nang: 0.05 }],
  ["vi-sao", 0.72, { pz: 160 }],
  ["so-du", 0.06, { pz: 150, gio: 0.14, nang: 0.26 }],
  ["so-du", 0.8, { pz: 146 }],
  ["doc-tin", 0.1, { px: 14, py: 5, pz: 56, tx: -15, ty: 0, goc: 38, gio: 0.17, lap: 0, dich: 0.05, nang: 0 }],
  ["doc-tin", 0.41, { px: 12, py: 5.5, pz: 57, lap: 0 }],
  ["doc-tin", 0.56, { lap: 2, gio: 0.24 }],
  ["doc-tin", 0.66, { lap: 2 }],
  // Lắp đủ mười đốt đúng lúc nhịp màu của cách đó đứng yên, nhấc ra khi nhịp trượt đi
  ["so-sanh", 0, { px: -9, py: 6, pz: 84, tx: 0, ty: 0.2, goc: 36, gio: 0.44, lap: 5, mau: 0, dich: 0.18, nang: 0.06 }],
  ["so-sanh", 0.09, { lap: 10 }],
  ["so-sanh", 0.13, { lap: 10 }],
  ["so-sanh", 0.172, { lap: 0, mau: 0 }],
  ["so-sanh", 0.18, { px: -4, mau: 1 }],
  ["so-sanh", 0.265, { lap: 10, gio: 0.5 }],
  ["so-sanh", 0.302, { lap: 10 }],
  ["so-sanh", 0.344, { lap: 0, mau: 1 }],
  ["so-sanh", 0.352, { px: 3, mau: 2 }],
  ["so-sanh", 0.437, { lap: 10, gio: 0.55 }],
  ["so-sanh", 0.474, { lap: 10 }],
  ["so-sanh", 0.53, { px: 8, lap: 0, mau: 2 }],
  ["so-sanh", 0.72, { px: 10, lap: 0, mau: 0, gio: 0.62 }],
  ["nguon-so", 0.04, { px: 0, py: 104, pz: 0.6, tx: 0, ty: 0, goc: 34, dung: 1, lap: 0, gio: 0.68, dich: 0, nang: 0 }],
  ["nguon-so", 0.46, { py: 92, lap: 10 }],
  ["nguon-so", 0.56, { py: 91 }],
  ["duyet", 0.06, { px: -46, py: 4.8, pz: 11.5, tx: -1, ty: 4.6, goc: 38, dung: 0, lap: 10, gio: 0.74, xe: -29, chan: 0, dich: -0.13 }],
  ["duyet", 0.236, { chan: 0, xe: -29 }],
  ["duyet", 0.33, { chan: 1, xe: -28 }],
  ["duyet", 0.8, { px: -40, xe: 34, dan: 0 }],
  ["moi-sang", 0.1, { px: 0, py: 440, pz: 225, tx: 0, ty: 0, tz: -86, goc: 31, gio: 0.86, dan: 1, xe: 60, dich: 0.17, nang: -0.16 }],
  ["moi-sang", 0.9, { py: 434, pz: 229 }],
  ["ket", 0, { px: 10, py: -6, pz: 96, tx: 0, ty: 15, tz: 0, goc: 40, gio: 0.95, dan: 0, xe: -70, chan: 1, lap: 10, dich: 0, nang: 0.1 }],
  ["ket", 1, { px: 0, py: -4, pz: 94, gio: 1, xe: 40 }],
];

/** Điện thoại dựng đứng: máy lùi ra và ngắm lệch để cầu nằm trong nửa màn không có chữ. */
const DOC: Partial<Record<`${TenCanh}:${number}`, Partial<TrangThai>>> = {
  "mo-dau:0": { px: -58, py: 7, pz: 42, tx: 14, ty: 9.5, tz: -3, goc: 62 },
  "mo-dau:0.35": { px: -54, py: 7, pz: 48 },
  "vi-sao:0.12": { pz: 236, goc: 32 },
  "vi-sao:0.72": { pz: 226 },
  "so-du:0.06": { pz: 226, goc: 32 },
  "so-du:0.8": { pz: 220 },
  "so-sanh:0": { pz: 112, ty: 2, goc: 48 },
  "nguon-so:0.04": { py: 150 },
  "nguon-so:0.46": { py: 138 },
  "duyet:0.06": { px: -44, tx: -9, ty: -1, goc: 50 },
  "moi-sang:0.1": { px: 0, tx: 0, goc: 34 },
  "ket:0": { px: -20, tx: -27, pz: 124, ty: 6, goc: 50 },
  "ket:1": { px: -27, pz: 124 },
};

const TRUONG = Object.keys(GOC) as (keyof TrangThai)[];
const TEN = Object.keys(CANH) as TenCanh[];

/** Nội suy bậc ba đơn điệu: mượt qua từng mốc mà không vọt quá, và đứng yên khi hai mốc bằng nhau. */
function duongCong(u: number[], v: number[]) {
  const doan = u.slice(1).map((x, i) => { const u0 = u[i]!, v0 = v[i]!, h = x - u0; return { u0, v0, h, v1: v[i + 1]!, d: (v[i + 1]! - v0) / h, m0: 0, m1: 0 }; });
  doan.forEach((b, i) => {
    const a = doan[i - 1];
    if (!a || a.d * b.d <= 0) return;
    a.m1 = b.m0 = (3 * (a.h + b.h)) / ((2 * b.h + a.h) / a.d + (b.h + 2 * a.h) / b.d);
  });
  return (x: number) => {
    const s = doan.findLast((k) => x >= k.u0) ?? doan[0]!, t = Math.min(1, Math.max(0, (x - s.u0) / s.h)), t2 = t * t, t3 = t2 * t;
    return (2 * t3 - 3 * t2 + 1) * s.v0 + (t3 - 2 * t2 + t) * s.h * s.m0 + (3 * t2 - 2 * t3) * s.v1 + (t3 - t2) * s.h * s.m1;
  };
}

/** Trả về hàm: ở cảnh thứ mấy cộng phần đã đi, ghi trạng thái vào `ra`. */
export function taoDuongMay(doc: boolean) {
  const u = NGANG.map(([c, p]) => TEN.indexOf(c) + p);
  let truoc = GOC;
  const day = NGANG.map(([c, p, s]) => (truoc = { ...truoc, ...s, ...(doc ? { ...DOC[`${c}:${p}`], dich: 0 } : undefined) }));
  const cong = TRUONG.map((k) => [k, duongCong(u, day.map((s) => s[k]))] as const);
  return (x: number, ra: TrangThai) => { for (const [k, f] of cong) ra[k] = f(x); };
}
export const trangThaiDau = (): TrangThai => ({ ...GOC });
