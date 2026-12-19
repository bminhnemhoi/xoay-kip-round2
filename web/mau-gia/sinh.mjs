// Sinh toàn bộ JSON mẫu (số tự bịa) trong web/mau-gia/ cho chế độ `pnpm mau`.
// Chạy từ thư mục web/:  node mau-gia/sinh.mjs
// KHÔNG phải dataset BTC. Mọi con số đều tự bịa nhưng khớp nhau theo hợp đồng.
import { mkdirSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { HO_SO, KHACH } from "./du-lieu.mjs";
import { D0, dot, sha } from "./lib.mjs";
import { adviceFor7Days1Pct, buildPlan } from "./tinh.mjs";

const OUT = dirname(fileURLToPath(import.meta.url));
const DEMO = ["SME0009", "SME1091", "SME0007", "SME0144"];

function stable(x) {
  if (Array.isArray(x)) return x.map(stable);
  if (x && typeof x === "object") {
    return Object.fromEntries(Object.keys(x).sort().map((k) => [k, stable(x[k])]));
  }
  return x;
}

function write(name, value) {
  writeFileSync(join(OUT, name), `${JSON.stringify(value, null, 1)}\n`, "utf8");
}

mkdirSync(OUT, { recursive: true });

const plans = {};
const phepTinh = {};
const docTin = {};
const nhatKy = {};

for (const sme of DEMO) {
  const profile = HO_SO[sme];
  const full = buildPlan(profile);
  const kn7 = adviceFor7Days1Pct(full);
  delete full._meta;
  phepTinh[sme] = Object.fromEntries(full.so_phep_tinh.map((c) => [c.ma, c]));
  delete full.so_phep_tinh;
  const planHash = sha(JSON.stringify(stable(full)));
  const out = { ...full, plan_hash: planHash };
  plans[sme] = out;
  write(`${sme}.json`, out);

  const bill = profile.hoa_don[0];
  docTin[sme] = {
    sme_id: sme,
    bo_doc: "luat",
    tin_nhan: "Cho chậm 7 ngày, thêm 1%",
    ma_hoa_don: bill.bill_id,
    trang_thai: "cho_rm_xac_nhan",
    ket_qua: {
      ma_hoa_don: bill.bill_id,
      loai_tra_loi: "dong_y",
      ngay_gian_them: 7,
      phu_phi_pct: 1,
      dieu_kien: [],
      trich_nguyen_van: ["Cho chậm 7 ngày", "thêm 1%"],
      do_chac: "chac",
    },
    loi_khuyen: { hanh_dong: kn7.hanh_dong, ly_do: kn7.ly_do },
    cau_hoi_lai: null,
    loi: [],
  };

  nhatKy[sme] = [
    {
      id: 1, sme_id: sme, hanh_dong: "xem_ho_so",
      chi_tiet: "RM mở hồ sơ từ danh sách việc hôm nay", rm_id: "RM01", luc: "2026-12-03T08:05:00+07:00",
    },
  ];
}

write("phep-tinh.json", phepTinh);
write("doc-tin.json", docTin);
write("nhat-ky.json", nhatKy);
write("danh-sach.json", { ngay: D0, khach: KHACH });

for (const sme of DEMO) {
  const p = plans[sme];
  const c = p.phan_tich;
  console.log(
    `${sme}: thiếu ${dot(c.thieu_thuc_te)} | đệm ${dot(c.muc_dem)} | cần ${dot(c.nhu_cau)} | ` +
      `kết luận ${p.co_nen_vay.ket_luan} (${p.co_nen_vay.so_tin_hieu}/5) | khuyên ${p.khuyen_nghi.hanh_dong} | ` +
      `hạng 1 ${p.phuong_an[0]?.ma ?? "—"} | vpbank gần nhất ${p.vpbank_gan_nhat?.ma ?? "null"} | ` +
      `đọc tin 7 ngày 1%: ${docTin[sme].loi_khuyen.hanh_dong}`,
  );
}
console.log(`Sinh xong ${DEMO.length} hồ sơ vào ${OUT}`);
