// Hàm dùng chung khi sinh JSON mẫu. Số bịa, không lấy từ dataset BTC.
import { createHash } from "node:crypto";

export const D0 = "2026-12-03";
export const CIC_TU_NHOM = 3;
export const M = 1_000_000;
export const HOLIDAYS = new Set(["2027-01-01"]);

export const addDays = (iso, n) => {
  const d = new Date(`${iso}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
};
export const diffDays = (a, b) =>
  Math.round((Date.parse(`${a}T00:00:00Z`) - Date.parse(`${b}T00:00:00Z`)) / 86400000);
export const weekStart = (k) => addDays(D0, 7 * (k - 1));
export const weekEnd = (k) => addDays(D0, 7 * k - 1);
export const weekOf = (iso) => Math.floor(diffDays(iso, D0) / 7) + 1;
export const dow = (iso) => new Date(`${iso}T00:00:00Z`).getUTCDay();
export const fmtDM = (iso) => {
  const [, mo, d] = iso.split("-");
  return `${d}/${mo}`;
};
export const fmtDMY = (iso) => iso.split("-").reverse().join("/");
export const dot = (n) => String(Math.round(n)).replace(/\B(?=(\d{3})+(?!\d))/g, ".");
export const trieu = (v) => `${dot(Math.round(v / M))} triệu`;
export const vnd = (v) => `${dot(v)} đồng`;
export const pctText = (x) => `${String(Number(Number(x).toFixed(3))).replace(".", ",")}%`;
export const money = (xM) => Math.round(xM * M);
export const ceilMillion = (x) => Math.ceil(x / M) * M;
export const roundThousand = (x) => Math.floor(x / 1000 + 0.5) * 1000;
export const sha = (s) => createHash("sha256").update(s).digest("hex");

export function addBusinessDays(iso, n) {
  let d = iso;
  while (n > 0) {
    d = addDays(d, 1);
    const w = dow(d);
    if (w !== 0 && w !== 6 && !HOLIDAYS.has(d)) n -= 1;
  }
  return d;
}
export function subBusinessDays(iso, n) {
  let d = iso;
  while (n > 0) {
    d = addDays(d, -1);
    const w = dow(d);
    if (w !== 0 && w !== 6 && !HOLIDAYS.has(d)) n -= 1;
  }
  return d;
}

// Mức đệm an toàn theo luật tham chiếu: max(14/30 × chi phí vận hành tháng, 30 triệu), làm tròn nghìn.
export const bufferOf = (opex) => roundThousand(Math.max((14 / 30) * opex, 30_000_000));

// Lãi năm tương đương của phụ thu s% cho d ngày: s/(1−s) × 365/d.
export function annualEquivalent(pct, days) {
  const s = pct / 100;
  if (days <= 0 || s >= 1) return Infinity;
  return (100 * s) / (1 - s) * (365 / days);
}

// Dựng 26 tuần từ số dư đầu kỳ B(0) và đường số dư cuối tuần B(1..26) (VND).
// Mỗi tuần thu cố định `inflowBase`; chi = thu − (B(k) − B(k−1)) nên so_du luôn khớp.
export function weeksFromBalances(b0, balances, inflowBase) {
  const out = [];
  let prev = b0;
  for (let i = 0; i < balances.length; i++) {
    const k = i + 1;
    const delta = balances[i] - prev;
    const thu = inflowBase;
    const chi = thu - delta;
    out.push({ tuan: k, tu: weekStart(k), den: weekEnd(k), thu, chi, so_du: balances[i] });
    prev = balances[i];
  }
  return out;
}

// Dời hóa đơn `bill` thêm `days` ngày, phụ thu `pct`% trả cùng lúc trả hóa đơn (giống lõi `extend`).
export function extendWeeks(b0, weeks, bill, days, pct) {
  const sur = Math.round((bill.so_tien * pct) / 100);
  const due = bill.han < D0 ? D0 : bill.han;
  const newDue = addDays(due, days);
  const w = Math.max(1, weekOf(bill.han));
  const w2 = weekOf(newDue);
  const rows = weeks.map((r) => ({ ...r }));
  if (w <= 26) {
    rows[w - 1].chi -= bill.so_tien;
    if (w2 <= 26) rows[w2 - 1].chi += bill.so_tien + sur;
  }
  let b = b0;
  for (const r of rows) {
    b += r.thu - r.chi;
    r.so_du = b;
  }
  return { weeks: rows, sur, newDue };
}

export function cashSummary(weeks, opex) {
  const balances = weeks.map((w) => w.so_du);
  const min = Math.min(...balances);
  const weekMin = balances.indexOf(min) + 1;
  const neg = balances.map((b, i) => (b < 0 ? i + 1 : 0)).filter(Boolean);
  const firstNeg = neg.length ? neg[0] : null;
  let episode = null;
  if (firstNeg) {
    let end = firstNeg;
    while (end < 26 && balances[end] < 0) end += 1;
    episode = [firstNeg, end];
  }
  const buffer = bufferOf(opex);
  const deficit = Math.max(0, -min);
  const need = ceilMillion(Math.max(0, buffer - min));
  return {
    balances, min, weekMin, firstNeg, episode, buffer, deficit, need,
    negativeWeeks: neg,
    weeksBelowBuffer: balances.map((b, i) => (b < buffer ? i + 1 : 0)).filter(Boolean),
  };
}

// Ngày đầu tuần đầu tiên sau tuần thấp nhất có số dư ≥ mức đệm; không có thì lấy hết 26 tuần.
export function recoveryDate(balances, buffer) {
  const t = balances.indexOf(Math.min(...balances));
  for (let k = t + 1; k < balances.length; k++) {
    if (balances[k] >= buffer) return weekStart(k + 1);
  }
  return addDays(D0, 182);
}

// Đồng hồ hạn nộp: trả ngày tiền về, ngày nộp chậm nhất, kịp hay trễ.
export function clockCalc(name, disbursementDays, docDelay, deadline) {
  const base = {
    tham_chieu: { label: "Ngày lịch, như luật tham chiếu BTC", business: false, docDays: 0, buffer: 0, cap: true },
    lich_co_giay: { label: "Ngày lịch, cộng 2 ngày nếu hồ sơ còn thiếu giấy", business: false, docDays: 2, buffer: 0, cap: true },
    than_trong: { label: "Ngày làm việc, cộng 2 ngày giấy thiếu và 1 ngày dự phòng", business: true, docDays: 2, buffer: 1, cap: false },
  }[name];
  const delay = base.docDays === 0 ? 0 : docDelay;
  const lead = (d) => disbursementDays + d + base.buffer;
  const add = (iso, n) => (base.business ? addBusinessDays(iso, n) : addDays(iso, n));
  const sub = (iso, n) => (base.business ? subBusinessDays(iso, n) : addDays(iso, -n));
  const arrival = add(D0, lead(delay));
  const latestStart = sub(deadline, lead(delay));
  const latestFull = sub(deadline, lead(0));
  const timely = arrival <= deadline;
  return {
    label: base.label,
    arrival,
    latestStart,
    latestFull,
    timely,
    daysShort: timely ? 0 : diffDays(arrival, deadline),
  };
}

export function sentenceFor(product, c, deadline) {
  if (c.timely) {
    return `${product}: kịp. Chậm nhất bắt đầu ngày ${fmtDM(c.latestStart)}, tiền về ${fmtDM(c.arrival)} nếu nộp hôm nay (${c.label}).`;
  }
  return `${product}: trễ ${c.daysShort} ngày so với hạn ${fmtDM(deadline)}; cần xin nhà cung cấp giãn ít nhất ${c.daysShort} ngày (${c.label}).`;
}
