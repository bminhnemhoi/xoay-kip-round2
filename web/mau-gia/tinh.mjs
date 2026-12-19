// Tính một kế hoạch mẫu từ hồ sơ tự bịa trong du-lieu.mjs, theo đúng dạng contracts/api.md.
import {
  CIC_TU_NHOM, D0, M, addDays, annualEquivalent, bufferOf, ceilMillion, clockCalc, diffDays, dot, extendWeeks,
  fmtDM, fmtDMY, pctText, recoveryDate, sentenceFor, trieu, vnd, weekStart, weeksFromBalances,
} from "./lib.mjs";

const FULL_COVER = 0.7;
const PART_COVER = 0.45;
const THRESHOLD = 2;
const DOC_DELAY = 2;

function balanceSummary(balances, opex) {
  const weekOfMin = balances.indexOf(Math.min(...balances)) + 1;
  const neg = balances.map((b, i) => (b < 0 ? i + 1 : 0)).filter(Boolean);
  const firstNeg = neg.length ? neg[0] : null;
  const buffer = bufferOf(opex);
  const min = Math.min(...balances);
  return {
    balances, min, weekMin: weekOfMin, firstNeg, buffer,
    deficit: Math.max(0, -min),
    need: ceilMillion(Math.max(0, buffer - min)),
    negativeWeeks: neg,
    weeksBelowBuffer: balances.map((b, i) => (b < buffer ? i + 1 : 0)).filter(Boolean),
  };
}

function deadlineFor(clockName, cash, critical) {
  let d = critical;
  const cap = clockName !== "than_trong";
  if (cap && cash.firstNeg !== null && cash.firstNeg <= 1) {
    const capped = addDays(D0, 4);
    if (capped < d) d = capped;
  }
  return d;
}

function namedInflows(p, until) {
  return (p.khoan_thu ?? []).filter((k) => k.ngay >= D0 && k.ngay <= until);
}

function makeOption(p, loan, cash, clockName, critical, drawDate) {
  const disb = loan.so_ngay_giai_ngan;
  const docDelay = clockName !== "tham_chieu" && (p.giay_thieu ?? []).length ? DOC_DELAY : 0;
  const clk = clockCalc(clockName, disb, docDelay, critical);
  const timely = clk.arrival <= critical;
  const amount = Math.min(cash.need, loan.han_muc ?? 1e15);
  if (amount < 50_000_000) return null;
  let start = addDays(D0, disb);
  if (drawDate && drawDate > start) start = drawDate;
  const end = recoveryDate(cash.balances, cash.buffer);
  const days = Math.max(7, diffDays(end, start));
  const tenor = loan.ky_han_ngay;
  if (days > 1.5 * tenor) return null;
  const rate = loan.lai_suat_pct / 100;
  const fee = loan.phi_pct / 100;
  const cost = Math.round(amount * ((rate * days) / 365 + fee));
  const coverage = amount / cash.need;
  const costScore = Math.min(1, Math.max(0, (0.1 - cost / amount) / 0.1));
  const tenorScore = days <= tenor ? 1 : Math.max(0, 1 - (days - tenor) / (0.5 * tenor));
  let score = 100 * (0.34 * Math.min(coverage, 1) + 0.36 * costScore + 0.16 * (timely ? 1 : 0.15) + 0.14 * tenorScore);
  if (days > 1.25 * tenor) score -= 25;
  return {
    product: loan.ma, group: loan.nhom, provider: loan.nha_cung_cap, source: "-", amount, coverage: +coverage.toFixed(4),
    rate, fee_pct: fee, start, end, days, tenor, cost, disbursement_days: disb, arrival: clk.arrival, deadline: critical,
    timely, score: +score.toFixed(2), clock: clockName, latest_start: clk.latestStart, latest_full: clk.latestFull,
    days_short: clk.daysShort, doc_delay: docDelay,
  };
}

function pickBest(options) {
  if (!options.length) return null;
  return [...options].sort((a, b) => b.score - a.score || a.cost - b.cost || a.disbursement_days - b.disbursement_days)[0];
}

export function buildPlan(p, offer = null) {
  const bill = p.hoa_don[0];
  let weeks = weeksFromBalances(p.b0, p.balances, p.inflow);
  if (!offer) {
    for (const w of weeks) if (w.so_du !== p.balances[w.tuan - 1]) throw new Error(`${p.sme_id} tuần ${w.tuan} lệch số dư`);
  } else {
    // Lời hứa đã xác nhận: dời hóa đơn thêm ngày, cộng phụ thu, hạn chi trong yếu đổi theo hạn mới.
    const ext = extendWeeks(p.b0, weeks, { so_tien: bill.so_tien, han: bill.han }, offer.days, offer.pct);
    weeks = ext.weeks;
    if (bill.han === p.ho_so.ngay_chi_trong_yeu) p = { ...p, ho_so: { ...p.ho_so, ngay_chi_trong_yeu: ext.newDue } };
  }
  const cash = balanceSummary(weeks.map((w) => w.so_du), p.opex_thang);
  const critical = p.ho_so.ngay_chi_trong_yeu;
  const recovery = recoveryDate(cash.balances, cash.buffer);
  const horizonEnd = addDays(D0, 182);
  const recovers = recovery < horizonEnd;
  const eligibleLoans = p.vay.filter((l) => !l.khong_ap_dung);

  // --- 5 tín hiệu ---
  const named = namedInflows(p, recovery);
  const namedSum = named.reduce((s, k) => s + k.so_tien, 0);
  const gm = p.loi_nhuan_gop_pct;
  const opexRatio = p.chi_phi_van_hanh_tren_doanh_thu;
  const signals = [
    {
      code: "icr_duoi_1", name: "Lời hoạt động không đủ trả lãi nợ cũ",
      on: p.lai_12m > 0 && p.ebitda_12m < p.lai_12m,
      detail: `EBITDA 12 tháng ${trieu(p.ebitda_12m)} so với lãi đã trả 12 tháng ${trieu(p.lai_12m)}`,
      evidence: { ebitda_12m: p.ebitda_12m, lai_12m: p.lai_12m },
    },
    {
      code: "lo_co_cau", name: "Lỗ từ hoạt động chính",
      on: gm - opexRatio < -0.005,
      detail: `Biên lợi nhuận gộp ${pctText(gm * 100)} so với chi phí vận hành ${pctText(opexRatio * 100)} doanh thu`,
      evidence: { bien_gop: gm, chi_phi_van_hanh_tren_doanh_thu: opexRatio },
    },
    {
      code: "nguon_tra_chua_co_ten", name: "Chưa có nguồn trả nợ có tên",
      on: cash.need > 0 && namedSum < cash.need,
      detail: `Đến ${fmtDMY(recovery)}, hóa đơn khách và đơn hàng có tên cộng lại ${trieu(namedSum)}, so với nhu cầu vay ${trieu(cash.need)}`,
      evidence: { den_ngay: recovery, hoa_don_khach: namedSum, don_hang: 0, nhu_cau: cash.need },
    },
    {
      code: "khong_tra_noi_goc", name: "Không trả nổi nợ gốc trong 26 tuần",
      on: cash.need > 0 && !recovers,
      detail: !recovers ? "Sau tuần thấp nhất, số dư không lần nào trở lại mức an toàn trong 26 tuần"
        : `Số dư trở lại mức an toàn từ ${fmtDMY(recovery)}`,
      evidence: { tuan_thap_nhat: cash.weekMin, hoi_phuc: recovers ? recovery : null },
    },
    {
      code: "cic_hoac_qua_han", name: `Nhóm nợ CIC từ ${CIC_TU_NHOM} hoặc có nợ quá hạn`,
      on: p.ho_so.nhom_no_cic >= CIC_TU_NHOM,
      detail: `Nhóm nợ CIC ${p.ho_so.nhom_no_cic}, nợ quá hạn không`,
      evidence: { nhom_no_cic: p.ho_so.nhom_no_cic, no_qua_han: 0 },
    },
  ];
  const count = signals.filter((s) => s.on).length;
  const isKhongNen = count >= THRESHOLD;

  // --- quyết định ---
  const decide = (balances, clockName, crit, drawDate, forJit) => {
    const c = balanceSummary(balances, p.opex_thang);
    if (c.need <= 0) return { code: "khong_can_von", need: 0, choice: null, options: [], capital_cost: 0, cash: c, deadline: crit };
    const dl = deadlineFor(clockName, c, crit);
    const opts = eligibleLoans.map((l) => makeOption(p, l, c, clockName, dl, drawDate)).filter(Boolean);
    const base = { need: c.need, options: opts, cash: c, deadline: dl };
    if (isKhongNen) return { ...base, code: "khong_nen_vay_thieu_hut_co_cau", choice: null, capital_cost: 0 };
    const full = opts.filter((o) => o.coverage >= FULL_COVER);
    const part = opts.filter((o) => o.coverage >= PART_COVER);
    const choice = pickBest(full) ?? pickBest(part);
    if (!choice) return { ...base, code: "khong_du_dieu_kien_tin_dung", choice: null, capital_cost: 0 };
    const code = full.length ? choice.group : "tai_tro_mot_phan_va_von_chu";
    return { ...base, code, choice, capital_cost: choice.cost, jit: forJit };
  };
  const needDate = cash.weeksBelowBuffer.length ? weekStart(cash.weeksBelowBuffer[0]) : null;
  const ref = decide(cash.balances, "tham_chieu", critical, null, false);
  const jit = decide(cash.balances, "lich_co_giay", critical, needDate, true);
  const saving = ref.choice && jit.choice ? Math.max(0, ref.capital_cost - jit.capital_cost) : 0;

  const publicOption = (o) => ({
    product: o.product, group: o.group, provider: o.provider, source: o.source, amount: o.amount, coverage: o.coverage,
    rate: o.rate, fee_pct: o.fee_pct, start: o.start, end: o.end, days: o.days, tenor: o.tenor, cost: o.cost,
    disbursement_days: o.disbursement_days, arrival: o.arrival, deadline: o.deadline, timely: o.timely, score: o.score,
  });
  const decisionOut = (d, extra = {}) => {
    const out = { ma_quyet_dinh: d.code, nhu_cau: d.need, co_vay: Boolean(d.choice), ...extra };
    if (d.choice) out.phuong_an = publicOption(d.choice);
    return out;
  };

  // --- đồng hồ hạn ---
  const missingN = (p.giay_thieu ?? []).length;
  const channelRows = (clockName, minCoverage) => {
    const dl = deadlineFor(clockName, cash, critical);
    const rows = eligibleLoans.map((l) => makeOption(p, l, cash, clockName, dl, null)).filter(Boolean)
      .filter((o) => o.coverage >= minCoverage)
      .map((o) => ({
        product: o.product, clock: clockName, clock_label: clockCalc(clockName, o.disbursement_days, o.doc_delay, dl).label,
        coverage: o.coverage, missing_docs: missingN, doc_delay_days: o.doc_delay,
        arrival_if_submit_today: o.arrival, deadline: dl, latest_start: o.latest_start,
        latest_full_submission: o.latest_full, timely: o.timely, days_short: o.days_short,
      }));
    rows.sort((a, b) => Number(a.timely) - Number(b.timely) || a.days_short - b.days_short
      || (a.arrival_if_submit_today < b.arrival_if_submit_today ? -1 : 1));
    return rows;
  };
  const allChannels = channelRows("lich_co_giay", 0).map((r) => ({
    ...r, clock_label: clockCalc("lich_co_giay", eligibleLoans.find((l) => l.ma === r.product).so_ngay_giai_ngan, r.doc_delay_days, deadlineFor("lich_co_giay", cash, critical)).label,
    latest_start: clockCalc("lich_co_giay", eligibleLoans.find((l) => l.ma === r.product).so_ngay_giai_ngan, r.doc_delay_days, deadlineFor("lich_co_giay", cash, critical)).latestStart,
    latest_full_submission: clockCalc("lich_co_giay", eligibleLoans.find((l) => l.ma === r.product).so_ngay_giai_ngan, 0, deadlineFor("lich_co_giay", cash, critical)).latestFull,
  }));
  const summary = {};
  for (const name of ["tham_chieu", "lich_co_giay", "than_trong"]) {
    const rows = channelRows(name, 0.7);
    const best = rows[0] ?? null;
    const label = clockCalc(name, 0, 0, critical).label;
    let sentence;
    if (!best) sentence = "Không có kênh vay nào phủ từ 70% nhu cầu.";
    else if (best.deadline === null) sentence = `${best.product}: không có ngày chi bắt buộc, không bị ép tiến độ (${label}).`;
    else sentence = sentenceFor(best.product, { timely: best.timely, latestStart: best.latest_start, arrival: best.arrival_if_submit_today, daysShort: best.days_short, label }, best.deadline);
    summary[name] = {
      cach_dem: label, co_kenh_kip: Boolean(best && best.timely), kenh_tot_nhat: best ? best.product : null,
      can_xin_gian_toi_thieu_ngay: best ? best.days_short : null, cau: sentence,
    };
  }

  // --- phép tính (sổ) ---
  const ledger = [];
  const addCalc = (id, value, unit, formula, inputs = [], sources = []) => {
    ledger.push({ ma: id, gia_tri: value, don_vi: unit, cong_thuc: formula, dau_vao: inputs, nguon: sources });
  };
  const caseSrc = (col) => `working_capital_cases[${p.sme_id}].${col}`;
  const forecastSrc = `weekly_cashflow_forecast[${p.sme_id}].thu_ky_vong_vnd, chi_ky_vong_vnd`;
  addCalc("tien_dau_ky", p.b0, "VND", "B(0) = tiền khả dụng ngày 03/12/2026", [], [caseSrc("tien_kha_dung_vnd")]);
  addCalc("so_du_thap_nhat", cash.min, "VND", "min B(k), k=1..26; B(k) = B(k−1) + thu(k) − chi(k)", ["tien_dau_ky"], [forecastSrc]);
  addCalc("tuan_so_du_thap_nhat", cash.weekMin, "tuần", "tuần đầu tiên B(k) đạt số dư thấp nhất", ["so_du_thap_nhat"]);
  addCalc("tuan_am_dau_tien", cash.firstNeg, "tuần", "tuần đầu tiên B(k) < 0 (None nếu không âm)", ["tien_dau_ky"], [forecastSrc]);
  addCalc("chi_phi_van_hanh_thang", p.opex_thang, "VND", "chi phí vận hành một tháng", [], [caseSrc("chi_phi_van_hanh_thang_vnd")]);
  addCalc("muc_dem_an_toan", cash.buffer, "VND", "max(14/30 × chi phí vận hành tháng, 30.000.000 VND), làm tròn tới nghìn", ["chi_phi_van_hanh_thang"]);
  addCalc("thieu_thuc_te", cash.deficit, "VND", "max(0, −số dư thấp nhất): phần âm thật, chưa cộng mức đệm", ["so_du_thap_nhat"]);
  addCalc("nhu_cau_von", cash.need, "VND", "làm tròn lên triệu của max(0, mức đệm − số dư thấp nhất)", ["muc_dem_an_toan", "so_du_thap_nhat"]);
  addCalc("cong_vay.so_tin_hieu", count, "tín hiệu", `đếm tín hiệu bật trong 5 tín hiệu; khuyên không vay khi từ ${THRESHOLD} trở lên`, [], [
    `monthly_financials[${p.sme_id}].ebitda_vnd`, `working_capital_cases[${p.sme_id}].nhom_no_cic, no_qua_han, loi_nhuan_gop_pct, chi_phi_van_hanh_tren_doanh_thu`,
  ]);

  const rec = (prefix, o, extraFormula = "") => {
    const prodSrc = `financing_products[${o.product}].lai_suat_nam_toi_thieu/toi_da, phi_khoan_vay_pct, so_ngay_giai_ngan`;
    addCalc(`${prefix}.san_pham`, o.product, "", "sản phẩm điểm cao nhất trong nhóm phủ ≥70% nhu cầu", [], [prodSrc]);
    addCalc(`${prefix}.so_tien`, o.amount, "VND", "min(nhu cầu, trần sản phẩm, giá trị nguồn × tỷ lệ ứng trước)", [], [prodSrc, caseSrc("nguon_tai_tro")]);
    addCalc(`${prefix}.lai_suat_nam`, o.rate, "/năm", "nội suy dải lãi theo CIC (0,15/0,55/0,85/1), +0,10 nếu dưới 3 năm", [], [prodSrc, caseSrc("nhom_no_cic, so_nam_hoat_dong")]);
    addCalc(`${prefix}.ngay_bat_dau_tinh_lai`, o.start, "", "ngày giải ngân (hoặc ngày rút vốn đúng hạn)");
    addCalc(`${prefix}.so_ngay_dung_von`, o.days, "ngày", "max(7, ngày nguồn trả về − ngày bắt đầu tính lãi)");
    addCalc(`${prefix}.chi_phi_von`, o.cost, "VND", "số tiền × (lãi năm × số ngày / 365 + phí khoản vay)" + extraFormula,
      [`${prefix}.so_tien`, `${prefix}.lai_suat_nam`, `${prefix}.so_ngay_dung_von`]);
  };
  if (ref.choice) rec("tham_chieu", ref.choice);
  if (jit.choice) {
    rec("rut_dung_ngay", jit.choice);
    addCalc("rut_dung_ngay.ngay_can_tien", needDate, "", "đầu tuần đầu tiên số dư cuối tuần dưới mức an toàn");
    addCalc("rut_dung_ngay.tiet_kiem", saving, "VND", "chi phí vốn tham chiếu (lãi từ ngày giải ngân) − chi phí vốn khi rút đúng ngày cần tiền",
      ["tham_chieu.chi_phi_von", "rut_dung_ngay.chi_phi_von"]);
  } else {
    addCalc("rut_dung_ngay.tiet_kiem", 0, "VND", "không có khoản vay nên không có chênh lệch chi phí vốn");
  }

  // --- đàm phán ---
  const g = p.loi_nhuan_gop_pct;
  const lotMargin = Math.round((bill.so_tien * g) / (1 - g));
  const ceilingOf = (days, pct) => {
    const now = decide(cash.balances, "lich_co_giay", critical, needDate, true);
    const timelyNow = Boolean(now.choice && now.choice.timely);
    const ext = extendWeeks(p.b0, weeks, { so_tien: bill.so_tien, han: bill.han }, days, pct);
    const newCrit = bill.han === critical ? ext.newDue : critical;
    const after = decide(ext.weeks.map((w) => w.so_du), "lich_co_giay", newCrit, null, true);
    const afterNeedDate = after.cash.weeksBelowBuffer.length ? weekStart(after.cash.weeksBelowBuffer[0]) : null;
    const afterJit = decide(ext.weeks.map((w) => w.so_du), "lich_co_giay", newCrit, afterNeedDate, true);
    const stillShort = after.need > 0 && !(afterJit.choice && afterJit.choice.timely);
    const costAfter = afterJit.capital_cost;
    const vndCeil = Math.max(0, timelyNow ? Math.min(now.capital_cost - costAfter, lotMargin - costAfter) : lotMargin - costAfter);
    return { now, timelyNow, ext, costAfter, stillShort, vndCeil, newCrit };
  };
  const adviceOf = (days, pct) => {
    const sur = Math.round((bill.so_tien * pct) / 100);
    if (isKhongNen || ref.code === "khong_nen_vay_thieu_hut_co_cau" || ref.code === "khong_du_dieu_kien_tin_dung") {
      return { action: "chuyen_rm", reason: "Hồ sơ không có khoản vay để so (lỗ cơ cấu hoặc không đủ điều kiện); RM xem giãn nợ cùng phương án xử lý.", offer_days: days, offer_pct: pct, surcharge_vnd: sur, ceiling: null, counter_days: null, counter_pct: null, fallback_pct: null };
    }
    const c = ceilingOf(days, 0);
    const c30 = ceilingOf(30, 0);
    const counter = () => {
      let fallback = null;
      const pct30 = (c30.vndCeil / bill.so_tien) * 100;
      if (!c30.stillShort && pct30 > 0) fallback = Math.min(0.5, Math.floor(pct30 * 10) / 10) || null;
      return [30, 0, fallback];
    };
    const ceilingObj = { vnd: c.vndCeil, pct: +((100 * c.vndCeil) / bill.so_tien).toFixed(3), lai_nam_tuong_duong_pct: +annualEquivalent((100 * c.vndCeil) / bill.so_tien, days).toFixed(2), chi_phi_vay_khong_gian: c.now.capital_cost, chi_phi_vay_sau_gian: c.costAfter, bien_gop_lo_hang: lotMargin, ma_hoa_don: bill.bill_id };
    if (c.stillShort) {
      const [cd, cp, fb] = counter();
      return { action: "chua_du_ngay", reason: `Giãn ${days} ngày vẫn chưa có kênh vay về kịp; cần xin thêm ngày.`, offer_days: days, offer_pct: pct, surcharge_vnd: sur, ceiling: ceilingObj, counter_days: cd, counter_pct: cp, fallback_pct: fb };
    }
    if (sur <= c.vndCeil) {
      return { action: "nhan", reason: "Phụ thu không vượt giá trần nội bộ: giãn không đắt hơn cách khác.", offer_days: days, offer_pct: pct, surcharge_vnd: sur, ceiling: ceilingObj, counter_days: null, counter_pct: null, fallback_pct: null };
    }
    if (c.vndCeil <= 0 && days >= 30) {
      return { action: "tu_choi_va_vay", reason: "Khoản vay rút đúng ngày rẻ hơn mọi mức phụ thu; cảm ơn và từ chối.", offer_days: days, offer_pct: pct, surcharge_vnd: sur, ceiling: ceilingObj, counter_days: null, counter_pct: null, fallback_pct: null };
    }
    const [cd, cp, fb] = counter();
    return { action: "tra_gia", reason: "Phụ thu vượt giá trần nội bộ; trả giá bằng câu xin mặc định.", offer_days: days, offer_pct: pct, surcharge_vnd: sur, ceiling: ceilingObj, counter_days: cd, counter_pct: cp, fallback_pct: fb };
  };
  const a30 = adviceOf(30, 0);
  const adviceForOffer = offer ? adviceOf(offer.days, offer.pct) : null;
  const rawAdvice = { ...a30 };
  delete rawAdvice.ceiling;
  if (a30.ceiling) rawAdvice.gia_tran_noi_bo = a30.ceiling;
  const ce = a30.ceiling;
  if (ce) {
    const src = `accounts_payable[${bill.bill_id}].con_lai_vnd, han_thanh_toan`;
    addCalc("dam_phan.hoa_don", bill.so_tien, "VND", "hóa đơn nhà cung cấp đang đàm phán", [], [src]);
    addCalc("dam_phan.ngay_gian", 30, "ngày", "số ngày nhà cung cấp đề nghị giãn");
    addCalc("dam_phan.phu_thu", 0, "VND", "giá trị hóa đơn × phụ thu %", ["dam_phan.hoa_don"]);
    addCalc("dam_phan.chi_phi_vay_khong_gian", ce.chi_phi_vay_khong_gian, "VND", "chi phí vay rút đúng ngày nếu không giãn");
    addCalc("dam_phan.chi_phi_vay_sau_gian", ce.chi_phi_vay_sau_gian, "VND", "chi phí vay rút đúng ngày sau khi giãn");
    addCalc("dam_phan.bien_gop_lo_hang", lotMargin, "VND", "giá trị hóa đơn × g / (1 − g)", ["dam_phan.hoa_don"], [caseSrc("loi_nhuan_gop_pct")]);
    addCalc("dam_phan.gia_tran", ce.vnd, "VND", "min(chi phí vay không giãn − sau giãn, biên gộp lô − sau giãn) nếu còn kênh kịp; không còn kênh kịp thì biên gộp lô − sau giãn; tối thiểu 0. Chỉ dùng nội bộ",
      ["dam_phan.chi_phi_vay_khong_gian", "dam_phan.chi_phi_vay_sau_gian", "dam_phan.bien_gop_lo_hang"]);
    addCalc("dam_phan.gia_tran_lai_nam", ce.lai_nam_tuong_duong_pct, "%/năm", "s/(1−s) × 365/d", ["dam_phan.gia_tran", "dam_phan.ngay_gian"]);
  }
  let tinXinGian = null;
  if (!isKhongNen && ref.code !== "khong_nen_vay_thieu_hut_co_cau" && ref.code !== "khong_du_dieu_kien_tin_dung") {
    const ext = a30.ceiling ? ceilingOf(30, 0).ext : null;
    const fb = a30.fallback_pct;
    const due = bill.han < D0 ? D0 : bill.han;
    const ar = (p.khoan_thu ?? []).filter((k) => k.ngay > due && k.ngay <= addDays(due, 30));
    let lyDo = "";
    if (ar.length) {
      const k = ar.sort((a, b) => b.so_tien - a.so_tien)[0];
      lyDo = `Khoản ${trieu(k.so_tien)} của [KHACH_HANG_1] dự kiến về ngày ${fmtDMY(k.ngay)}, bên em dùng khoản này để thanh toán. `;
    }
    let text = `Chào anh/chị ${bill.ma_ncc}, về hóa đơn ${bill.bill_id} trị giá ${dot(Math.round(bill.so_tien / M))} triệu, bên em xin dời ngày thanh toán sang ${fmtDMY(ext.newDue)} (30 ngày), không phụ thu. `;
    text += `${lyDo}Bên em trân trọng hợp tác lâu dài và sẽ báo ngay nếu tiền về sớm hơn.`;
    if (fb) text += ` Nếu chưa tiện, bên em xin phụ thu ${pctText(fb)} cho cùng thời hạn.`;
    const used = ["dam_phan.hoa_don", "dam_phan.ngay_gian"];
    addCalc("xin_gian.so_ngay", 30, "ngày", "câu xin mặc định");
    addCalc("xin_gian.ngay_moi", ext.newDue, "", "max(hạn cũ, 03/12/2026) + số ngày xin", ["xin_gian.so_ngay"]);
    addCalc("xin_gian.muc_lui", fb ?? 0, "%", "min(0,5%, giá trần của 30 ngày), làm tròn xuống 0,1%");
    used.push("xin_gian.ngay_moi", "xin_gian.so_ngay");
    if (fb) used.push("xin_gian.muc_lui");
    if (ar.length) used.push("xin_gian.khach_tra_so_tien", "xin_gian.khach_tra_ngay");
    tinXinGian = { van_ban: text, hop_le: true, vi_pham: [], ma_phep_tinh: used };
  }

  // --- so với tham chiếu ---
  const compareRows = [{ item: "Mã quyết định tham chiếu", reference: ref.code, xoay_kip: ref.code, why: "giữ nguyên mã của luật tham chiếu để đối chiếu; khác biệt nằm ở các dòng dưới", delta_vnd: null }];
  if (isKhongNen && cash.need > 0) {
    const on = signals.filter((s) => s.on).map((s) => s.name).join("; ");
    compareRows.push({ item: "Có nên vay không", reference: "không nên vay (lỗ cơ cấu)", xoay_kip: `không nên vay (${count}/5 tín hiệu)`, why: on, delta_vnd: null });
  }
  if (ref.choice && jit.choice && saving > 0) {
    compareRows.push({ item: "Ngày bắt đầu tính lãi", reference: `${fmtDM(ref.choice.start)} (ngày giải ngân)`, xoay_kip: `${fmtDM(jit.choice.start)} (tuần số dư xuống dưới mức an toàn)`, why: "rút vốn đúng ngày cần tiền, không trả lãi cho những ngày tiền nằm yên", delta_vnd: saving });
    compareRows.push({ item: "Chi phí vốn", reference: trieu(ref.capital_cost), xoay_kip: trieu(jit.capital_cost), why: "cùng sản phẩm, cùng số tiền, ít ngày dùng vốn hơn", delta_vnd: saving });
  }
  if (ref.choice) {
    const rowDef = allChannels.find((r) => r.product === ref.choice.product);
    if (rowDef && !rowDef.timely && ref.choice.timely) {
      compareRows.push({ item: "Kịp ngày chi", reference: "kịp (đếm ngày lịch)", xoay_kip: `trễ ${rowDef.days_short} ngày (ngày lịch, cộng 2 ngày nếu hồ sơ còn thiếu giấy)`, why: `hồ sơ thiếu ${missingN} giấy (+${rowDef.doc_delay_days} ngày bổ sung); cần xin nhà cung cấp giãn ít nhất ${rowDef.days_short} ngày hoặc đổi kênh`, delta_vnd: null });
    }
  }

  // --- phương án (theo cách đếm mặc định) ---
  const defaultLoans = ref.code === "khong_nen_vay_thieu_hut_co_cau" ? [] : eligibleLoans
    .map((l) => makeOption(p, l, cash, "lich_co_giay", critical, null)).filter(Boolean);
  const byMa = new Map();
  for (const o of defaultLoans) {
    const loan = eligibleLoans.find((l) => l.ma === o.product);
    const id = `pa.${o.product}.tong_chi_phi`;
    addCalc(id, o.cost, "VND", "số tiền × (lãi năm × số ngày / 365 + phí khoản vay)", [], [`financing_products[${o.product}].lai_suat_nam_toi_thieu/toi_da, phi_khoan_vay_chitiet`]);
    addCalc(`pa.${o.product}.so_tien`, o.amount, "VND", "min(nhu cầu, trần sản phẩm, giá trị nguồn × tỷ lệ ứng trước)");
    byMa.set(o.product, {
      ma: o.product, loai: "vay", ten: loan.ten, nha_cung_cap: loan.nha_cung_cap, hang: 0, la_vpbank: loan.la_vpbank,
      ap_dung_duoc: true, ly_do_khong_ap_dung: null, so_tien: o.amount, tong_chi_phi: o.cost, ngay_tien_ve: o.arrival,
      kip_han: o.timely, ky_han_ngay: o.tenor, tai_san: loan.tai_san, giay_to: loan.giay_to, rui_ro: loan.rui_ro,
      ma_phep_tinh: { tong_chi_phi: id },
    });
  }
  for (const k of p.khong_vay) {
    const id = `pa.${k.ma}.tong_chi_phi`;
    addCalc(id, k.tong_chi_phi, "VND", k.ma === "TT-AR" ? "số tiền × chiết khấu 0,8%" : "không mất phí khi nhà cung cấp đồng ý không phụ thu");
    addCalc(`pa.${k.ma}.so_tien`, k.so_tien, "VND", "số tiền đề nghị giãn hoặc thu sớm");
    byMa.set(k.ma, {
      ma: k.ma, loai: "khong_vay", ten: k.ten, nha_cung_cap: null, hang: 0, la_vpbank: false, ap_dung_duoc: k.ap_dung_duoc,
      ly_do_khong_ap_dung: k.ly_do_khong_ap_dung, so_tien: k.so_tien, tong_chi_phi: k.tong_chi_phi, ngay_tien_ve: k.ngay,
      kip_han: k.ap_dung_duoc, ky_han_ngay: k.ma === "GN-30" ? 30 : 0, tai_san: "Không cần tài sản bảo đảm",
      giay_to: k.giay_to, rui_ro: k.rui_ro, ma_phep_tinh: { tong_chi_phi: id },
    });
  }
  const order = [...p.xep_hang.filter((m) => byMa.has(m)), ...[...byMa.keys()].filter((m) => !p.xep_hang.includes(m))];
  const phuongAn = order.map((m, i) => ({ ...byMa.get(m), hang: i + 1 }));

  // --- VPBank gần nhất ---
  let vpbankGanNhat = null;
  if (p.ho_so.pham_vi_tu_van === "thi_truong" && !isKhongNen && phuongAn.length) {
    const top = phuongAn.find((x) => x.loai === "vay" && x.ap_dung_duoc);
    if (top && !top.la_vpbank) {
      const vpb = phuongAn.find((x) => x.loai === "vay" && x.la_vpbank && x.ap_dung_duoc);
      if (vpb) {
        vpbankGanNhat = { ma: vpb.ma, chenh_chi_phi: vpb.tong_chi_phi - top.tong_chi_phi, tot_hon_khi: p.vpbank_tot_hon_khi ?? "Cần nhiều kênh dự phòng hoặc muốn dồn giao dịch về ngân hàng chính.", dieu_kien_chan: p.vpbank_dieu_kien_chan ?? null };
      }
    }
  }

  // --- khuyến nghị ---
  const namedToRecovery = namedInflows(p, recovery).map((k) => ({ ma: k.ma, so_tien: k.so_tien, ngay: k.ngay }));
  let khuyenNghi;
  if (isKhongNen) {
    khuyenNghi = {
      hanh_dong: "khong_vay", phuong_an: "GN-30", so_tien: bill.so_tien, ngay: addDays(bill.han, 30),
      nguon_tra: [], nguon_tra_du: false,
      ly_do: p.ly_do_khong_vay ?? [], rui_ro: p.rui_ro_khong_vay ?? [], loi_ich: [], viec_thay_the: p.viec_thay_the ?? [],
    };
  } else if (p.khuyen_nghi_ep === "gian_no") {
    khuyenNghi = {
      hanh_dong: "gian_no", phuong_an: "GN-30", so_tien: bill.so_tien, ngay: addDays(bill.han, 30),
      nguon_tra: namedToRecovery, nguon_tra_du: namedSum >= cash.need,
      ly_do: p.ly_do_vay ?? [], rui_ro: p.rui_ro_vay ?? [], loi_ich: p.loi_ich_vay ?? [], viec_thay_the: [],
    };
  } else if (jit.choice && jit.choice.timely) {
    const choice = jit.choice;
    const loan = eligibleLoans.find((l) => l.ma === choice.product);
    khuyenNghi = {
      hanh_dong: "vay", phuong_an: choice.product, so_tien: choice.amount, ngay: choice.arrival,
      nguon_tra: namedToRecovery, nguon_tra_du: namedSum >= cash.need,
      ly_do: p.ly_do_vay ?? [], rui_ro: p.rui_ro_vay ?? [], loi_ich: p.loi_ich_vay ?? [], viec_thay_the: [],
      _ten: loan.ten,
    };
    addCalc("khuyen_nghi.so_tien", choice.amount, "VND", "số tiền vay đề xuất theo phương án xếp hạng 1", [], [`financing_products[${choice.product}].han_muc_toi_da_vnd`]);
    addCalc("khuyen_nghi.tong_chi_phi", choice.cost, "VND", "tổng chi phí vốn của phương án đề xuất", ["khuyen_nghi.so_tien"]);
    addCalc("khuyen_nghi.ngay_tien_ve", choice.arrival, "", "ngày tiền về nếu nộp hồ sơ hôm nay theo cách đếm mặc định");
  } else {
    khuyenNghi = {
      hanh_dong: "gian_no", phuong_an: "GN-30", so_tien: bill.so_tien, ngay: addDays(bill.han, 30),
      nguon_tra: namedToRecovery, nguon_tra_du: namedSum >= cash.need,
      ly_do: p.ly_do_vay ?? [], rui_ro: p.rui_ro_vay ?? [], loi_ich: p.loi_ich_vay ?? [], viec_thay_the: [],
    };
  }
  const knTen = khuyenNghi._ten;
  delete khuyenNghi._ten;

  // --- 26 tuần và phân tích ---
  const am = weeks.filter((w) => w.so_du < 0);
  const plan = {
    sme_id: p.sme_id,
    ngay_danh_gia: D0,
    cach_dem_ngay: "lich_co_giay",
    nhan_cach_dem: "Ngày lịch, cộng 2 ngày nếu hồ sơ còn thiếu giấy",
    so_ngay_giay_rm_nhap: {},
    cic_tu_nhom: CIC_TU_NHOM,
    ho_so: p.ho_so,
    dong_tien: {
      so_du_cuoi_tuan: cash.balances, so_du_thap_nhat: cash.min, tuan_thap_nhat: cash.weekMin,
      tuan_am_dau_tien: cash.firstNeg, muc_an_toan: cash.buffer, nhu_cau_von: cash.need,
    },
    phan_tich: {
      tuan: weeks, thieu_thuc_te: cash.deficit, muc_dem: cash.buffer, nhu_cau: cash.need,
      thieu_tu: am.length ? am[0].tu : null, thieu_den: am.length ? am[am.length - 1].den : null,
      nguyen_nhan: { ma_hoa_don: bill.bill_id, nha_cung_cap: bill.ma_ncc, so_tien: bill.so_tien, han: bill.han },
      phai_thu: p.phai_thu, phai_tra: p.phai_tra, chi_dinh_ky_thang: p.chi_dinh_ky_thang, du_no: p.du_no, han_muc_con: p.han_muc_con,
      gia_dinh: [
        "Ngày đánh giá 03/12/2026; tuần 1 là 03–09/12/2026; dự báo 26 tuần tới 02/06/2027.",
        "Số dư đầu kỳ B(0) lấy từ sao kê tài khoản; thu chi kỳ vọng lấy từ hóa đơn, đơn hàng và hợp đồng đã ký.",
        "Dự báo chưa gồm tiền gốc của các khoản nợ cũ; cần RM hỏi khách lịch trả gốc.",
        "Mức đệm an toàn = max(14/30 × chi phí vận hành tháng, 30 triệu), làm tròn tới nghìn.",
        "Cách đếm ngày mặc định: ngày lịch, cộng 2 ngày cho mỗi giấy còn thiếu (các giấy làm song song, lấy giấy lâu nhất).",
      ],
    },
    san_pham: p.san_pham.map((s) => ({
      sme_id: p.sme_id, product: s.ma, eligible: s.du_dieu_kien, condition: s.dieu_kien, code: s.ma_ly_do, reason: s.ly_do,
      evidence: s.dieu_kien ? { ly_do_chi_tiet: s.ly_do } : {},
    })).sort((a, b) => Number(b.eligible) - Number(a.eligible)),
    giay_thieu: (p.giay_thieu ?? []).map((x) => ({ ma: x.ma, ten: x.ten })),
    tham_chieu: decisionOut(ref),
    rut_dung_ngay: decisionOut(jit, { ngay_can_tien: needDate, tiet_kiem: saving }),
    co_nen_vay: { ket_luan: isKhongNen ? "khong_nen_vay" : "co_the_vay", so_tin_hieu: count, nguong: THRESHOLD, tin_hieu: signals },
    dong_ho_han: { tom_tat: summary, kenh: allChannels },
    dam_phan: { loi_khuyen_30_ngay_0pct: rawAdvice, ...(tinXinGian ? { tin_xin_gian: tinXinGian } : {}) },
    so_voi_tham_chieu: compareRows,
    phuong_an: phuongAn,
    vpbank_gan_nhat: vpbankGanNhat,
    khuyen_nghi: khuyenNghi,
    chuan_bi_ho_so: p.chuan_bi,
    canh_bao_no_goc: { du_no: p.du_no, cau_hoi: p.cau_hoi_no_goc },
    canh_bao_lech: p.canh_bao_lech ?? [],
    so_phep_tinh: ledger,
    _meta: { khuyen: adviceOf, loi_khuyen_de_nghi: adviceForOffer, ten_phuong_an_khuyen_nghi: knTen ?? null, so_tien_hoa_don: bill.so_tien,
      gia_tran_7_ngay: isKhongNen ? null : ceilingOf(7, 0).vndCeil, khoa_ban_cho_khach: { hanh_dong: khuyenNghi.hanh_dong, phuong_an: knTen ?? null, so_tien: khuyenNghi.so_tien, ngay: khuyenNghi.ngay, nguon_tra: khuyenNghi.nguon_tra, nguon_tra_du: khuyenNghi.nguon_tra_du, ten_ncc: bill.ma_ncc, hoa_don: bill.so_tien, han_hoa_don: bill.han } },
  };
  return plan;
}

export function adviceFor7Days1Pct(plan) {
  const sur = Math.round((plan._meta.so_tien_hoa_don) * 0.01);
  const c = plan._meta.gia_tran_7_ngay;
  if (c === null || c === undefined) {
    return { hanh_dong: "chuyen_rm", ly_do: "Hồ sơ không có khoản vay để so; RM xem giãn nợ cùng phương án xử lý." };
  }
  return sur <= c
    ? { hanh_dong: "nhan", ly_do: `Phụ thu ${vnd(sur)} không vượt giá trần nội bộ: giãn không đắt hơn cách khác.` }
    : { hanh_dong: "tra_gia", ly_do: `Phụ thu ${vnd(sur)} vượt giá trần nội bộ; trả giá bằng câu xin 30 ngày, 0%, lùi 0,5%.` };
}
