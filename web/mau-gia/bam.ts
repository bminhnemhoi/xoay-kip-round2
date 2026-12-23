// SHA-256 đồng bộ cho WebView, thay `node:crypto` khi đóng gói app. Cho cùng kết quả với Node.
const nguyen: number[] = [];
for (let n = 2; nguyen.length < 64; n++) if (nguyen.every((p) => n % p)) nguyen.push(n);
const le = (x: number) => ((x - Math.floor(x)) * 2 ** 32) >>> 0, K = nguyen.map((p) => le(Math.cbrt(p))), H0 = nguyen.slice(0, 8).map((p) => le(Math.sqrt(p)));
const xoay = (x: number, n: number) => (x >>> n) | (x << (32 - n));

function sha256(s: string): string {
  const d = new TextEncoder().encode(s), b = new Uint8Array(((d.length + 72) >> 6) << 6), v = new DataView(b.buffer), h = [...H0], w = new Uint32Array(64);
  b.set(d); b[d.length] = 0x80;
  v.setUint32(b.length - 8, Math.floor(d.length / 2 ** 29)); v.setUint32(b.length - 4, (d.length << 3) >>> 0);
  for (let o = 0; o < b.length; o += 64) {
    for (let i = 0; i < 64; i++) {
      if (i < 16) { w[i] = v.getUint32(o + i * 4); continue; }
      const p = w[i - 15]!, q = w[i - 2]!;
      w[i] = w[i - 16]! + (xoay(p, 7) ^ xoay(p, 18) ^ (p >>> 3)) + w[i - 7]! + (xoay(q, 17) ^ xoay(q, 19) ^ (q >>> 10));
    }
    let [a, c, e, g, f, j, k, l] = h as [number, number, number, number, number, number, number, number];
    for (let i = 0; i < 64; i++) {
      const t1 = (l + (xoay(f, 6) ^ xoay(f, 11) ^ xoay(f, 25)) + ((f & j) ^ (~f & k)) + K[i]! + w[i]!) | 0;
      const t2 = ((xoay(a, 2) ^ xoay(a, 13) ^ xoay(a, 22)) + ((a & c) ^ (a & e) ^ (c & e))) | 0;
      l = k; k = j; j = f; f = (g + t1) | 0; g = e; e = c; c = a; a = (t1 + t2) | 0;
    }
    [a, c, e, g, f, j, k, l].forEach((x, i) => { h[i] = (h[i]! + x) >>> 0; });
  }
  return h.map((x) => x.toString(16).padStart(8, "0")).join("");
}
export const createHash = (_: string) => { let s = ""; const o = { update: (x: string) => { s += x; return o; }, digest: (_k: string) => sha256(s) }; return o; };
