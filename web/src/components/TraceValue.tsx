import { useState, type ReactNode } from "react";
import { useParams } from "react-router";
import { api, ApiError } from "../api/client";
import type { PhepTinh } from "../api/types";
import { hoa, ngayDu } from "../lib/dinh-dang";
import { useThamSo } from "../lib/tai";
import { Hop } from "./chung";
import { Icon } from "./Icon";

const giaTri = (p: PhepTinh) => typeof p.gia_tri === "number" ? `${p.gia_tri.toLocaleString("vi-VN")} ${p.don_vi}`
  : p.gia_tri === null ? "Không có" : /^\d{4}-\d\d-\d\d$/.test(p.gia_tri) ? ngayDu(p.gia_tri) : `${p.gia_tri} ${p.don_vi}`;

/** Tên đầu vào trong sổ tính là mã không dấu; đổi sang chữ người đọc. */
const NHAN: Record<string, string> = {
  bien_gop_lo_hang: "Biên gộp lô hàng", bien_loi_giu_duoc_pct: "Biên lời giữ được", chi_phi_van_hanh_thang: "Chi phí vận hành tháng", chi_phi_vay_khong_gian: "Phí vay nếu không giãn", chi_phi_vay_sau_gian: "Phí vay sau giãn",
  diem_tham_chieu: "Điểm xếp hạng", han_can_tien: "Ngày cần tiền", han_cu: "Hạn cũ", han_moi: "Hạn mới", hoa_don: "Hóa đơn", ky_han_ngay: "Kỳ hạn", lai_suat_nam_pct: "Lãi suất năm", loi_giu_duoc: "Lời giữ được", muc_dem_an_toan: "Dự phòng",
  ngay_bat_dau_tinh_lai: "Ngày bắt đầu tính lãi", ngay_bo_sung_giay: "Ngày bổ sung giấy", ngay_cau_noi: "Số ngày cần vốn", ngay_tien_ve: "Ngày tiền về", ngay_tra: "Ngày trả", nhu_cau_con_lai: "Nhu cầu còn lại", nhu_cau_von: "Nhu cầu vốn", phi_pct: "Mức phí",
  so_du_thap_nhat: "Số dư thấp nhất", so_giay_thieu: "Số giấy thiếu", so_ngay: "Số ngày", so_ngay_dung_von: "Số ngày dùng vốn", so_ngay_gian: "Số ngày giãn", so_ngay_tu_xoay: "Số ngày tự xoay", so_tien: "Số tiền", thieu_thuc_te: "Số tiền thiếu",
  tien_dau_ky: "Tiền đầu kỳ", tong_chi_phi: "Tổng phí", ty_le_phu_pct: "Tỷ lệ đáp ứng",
};
const tenDauVao = (m: string) => { const k = m.replace(/^.*\./, ""); return NHAN[k] ?? hoa(k.replaceAll("_", " ")); };

/** Con số bấm được: mở công thức và dòng dữ liệu gốc. Esc để đóng. */
export function TraceValue({ ma, nhan, children }: { ma?: string; nhan: string; children: ReactNode }) {
  const { id = "" } = useParams(), { query } = useThamSo();
  const [duong, datDuong] = useState<string[]>([]);
  const [p, datP] = useState<PhepTinh | null>(null);
  const [loi, datLoi] = useState(""), [vao, datVao] = useState<Record<string, PhepTinh>>({});
  if (!ma) return <>{children}</>;
  const xem = async (d: string[]) => {
    datDuong(d); datP(null); datLoi("");
    try {
      const x = await api.phepTinh(id, d.at(-1)!, query);
      datP(x);
      const con = await Promise.allSettled(x.dau_vao.map((m) => api.phepTinh(id, m, query)));
      datVao((c) => ({ ...c, ...Object.fromEntries(con.flatMap((r, i) => r.status === "fulfilled" ? [[x.dau_vao[i]!, r.value]] : [])) }));
    } catch (e) { datLoi(e instanceof ApiError ? e.thong_bao : "Chưa tải được."); }
  };
  return (
    <>
      <button type="button" className="nguon" aria-label={`Xem cách tính ${nhan}`} onClick={() => void xem([ma])}>{children}</button>
      <Hop mo={duong.length > 0} tieuDe={duong.length > 1 ? "Số đầu vào" : `Cách tính ${nhan}`} onDong={() => datDuong([])}>
        {loi ? <p role="alert">{loi}</p> : !p ? <div className="xam" style={{ height: 160 }} aria-busy="true" /> : (
          <div className="pheptinh">
            <b className="td">{giaTri(p)}</b>
            <p>{hoa(p.cong_thuc)}</p>
            {p.dau_vao.length > 0 && <><h3>Tính từ</h3><div className="dauvao">{p.dau_vao.map((m) => <button type="button" key={m} onClick={() => void xem([...duong, m])}><span>{tenDauVao(m)}</span><b>{vao[m] && giaTri(vao[m])}</b><Icon n="toi" /></button>)}</div></>}
            {p.nguon.length > 0 && <><h3>Dữ liệu gốc</h3><ul>{p.nguon.map((n) => <li key={n}><code>{n}</code></li>)}</ul></>}
            {duong.length > 1 && <button type="button" className="nut" onClick={() => void xem(duong.slice(0, -1))}><Icon n="lui" />Quay lại</button>}
          </div>
        )}
      </Hop>
    </>
  );
}
