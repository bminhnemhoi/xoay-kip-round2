import { useEffect, useRef, useState } from "react";
import { Link, useLocation } from "react-router";
import { api, ApiError } from "../../api/client";
import type { NhatKyItem, QuyetDinhDuyet } from "../../api/types";
import { Canh, KhachTiep } from "../../app/Canh";
import type { BoHoSo } from "../../app/HoSo";
import { Cuon, tt } from "../../components/chung";
import { Icon } from "../../components/Icon";
import { hoa, ngay, tenNgan, thayMa, trieu } from "../../lib/dinh-dang";
import { itDong, MAU, no } from "../../lib/hat";
import { useTai } from "../../lib/tai";
import { ToKhach } from "./ToKhach";

const VIEC: Record<string, string> = {
  xem_ho_so: "Mở hồ sơ", dong_y: "Khách đồng ý", doc_tin: "Đọc tin nhà cung cấp", nhap_tay: "Nhập tay kết quả", nhap_loi_hua: "Nhập tay kết quả", xac_nhan_loi_hua: "Nhận lời hứa",
  bo_loi_hua: "Bỏ lời hứa", duyet: "Duyệt kế hoạch", tra_lai: "Trả lại kế hoạch", mo_ban_cho_khach: "Mở tờ cho khách",
};
const hai = (n: number) => String(n).padStart(2, "0");
const luc = (s: string) => { const d = new Date(s); return `${hai(d.getHours())}:${hai(d.getMinutes())} ngày ${hai(d.getDate())}/${hai(d.getMonth() + 1)}`; };

export function Review({ kh, id, query, taiLai, dang }: BoHoSo) {
  const { search } = useLocation(), khoa = `${id}/${kh.plan_hash}/${JSON.stringify(query)}`;
  const ban = useTai(`ban/${khoa}`, () => api.banChoKhach(id, query)), nk = useTai<NhatKyItem[]>(`nhat-ky/${id}`, () => api.nhatKy(id));
  const [ghi, datGhi] = useState(""), [gui, datGui] = useState<QuyetDinhDuyet | null>(null), [loi, datLoi] = useState<ApiError | null>(null), [xong, datXong] = useState<QuyetDinhDuyet | null>(null);
  const dau = useRef<HTMLDivElement>(null);
  const mo = ban.data, kn = kh.khuyen_nghi, p = kh.phuong_an.find((x) => x.ma === kn.phuong_an), t = kh.phan_tich;
  const hua = kh.loi_hua_da_xac_nhan?.find((x) => x.ngay_gian_them > 0), han = t.nguyen_nhan?.han ?? hua?.han_moi;
  const viec = kn.hanh_dong === "vay" && p ? hoa(tenNgan(p)) : kn.hanh_dong === "gian_no" ? `Xin ${t.nguyen_nhan?.nha_cung_cap ?? "nhà cung cấp"} giãn` : kn.hanh_dong === "khong_vay" ? "Không vay mới" : hua ? "Trả đúng hạn mới" : "Chưa cần làm gì";

  useEffect(() => { // con dấu chạm giấy thì nổ hạt, chỉ khi vừa bấm duyệt
    if (xong !== "duyet" || !mo || itDong()) return;
    const h = setTimeout(() => { const r = dau.current?.getBoundingClientRect(); if (r) no(r.left + r.width / 2, r.top + r.height / 2, MAU.kip, 40, 1.3); }, 260);
    return () => clearTimeout(h);
  }, [xong, mo]);

  const quyet = async (q: QuyetDinhDuyet) => {
    datGui(q); datLoi(null);
    try { await api.duyet(id, { plan_hash: kh.plan_hash, quyet_dinh: q, ghi_chu: ghi.trim() }, query); datXong(q); datGhi(""); await ban.taiLai(); }
    catch (e) { datLoi(e instanceof ApiError ? e : new ApiError(0, {})); }
    await nk.taiLai();
    datGui(null);
  };
  const doiBan = loi?.ma === "ke_hoach_da_doi", loiBan = ban.loi && ban.loi.status !== 403 ? ban.loi : null;

  return (
    <Canh className="m-duyet" phai={<KhachTiep />}>
      <div className="san">
        <section className="quyet o vao">
          <header><h1 className="td">{viec}</h1><span className="the xam1">{id}</span></header>
          <Cuon nhan="Tóm tắt kế hoạch">
            <dl className="o2">
              <div><dt>Thiếu</dt><dd className="td">{trieu(t.thieu_thuc_te)}</dd></div><div><dt>Hạn trả</dt><dd className="td">{han ? ngay(han) : "Không có"}</dd></div>
              {kn.hanh_dong === "vay" && p && <><div><dt>Vay</dt><dd className="td">{trieu(p.so_tien)}</dd></div><div><dt>Phí</dt><dd className="td">{trieu(p.tong_chi_phi)}</dd></div></>}
            </dl>
            <h2>Kiểm trước khi gửi</h2>
            <ul className="kiem">
              {kh.giay_thieu.length > 0 && <li><Icon n="giay" />Thiếu {kh.giay_thieu.map((g) => g.ten.toLowerCase()).join(", ")}</li>}
              {kh.canh_bao_lech.map((c) => <li key={c.noi_dung}><Icon n="canh" />{c.noi_dung}</li>)}
              {kn.rui_ro.slice(0, 2).map((r) => <li key={r}><Icon n="canh" />{thayMa(r, kh)}</li>)}
            </ul>
          </Cuon>
          <label className="ghi">Ghi chú nội bộ<textarea value={ghi} maxLength={500} rows={2} placeholder="Không bắt buộc" onChange={(e) => datGhi(e.target.value)} /></label>
          {loi && <div className="loi" role="alert">{loi.thong_bao}{loi.cau_vi_pham.length > 0 && <> Cần bỏ: {loi.cau_vi_pham.map((c) => `“${c}”`).join(", ")}.</>}</div>}
          {xong === "tra_lai" && !loi && <p className="luuy" role="status">Đã trả lại. Tờ cho khách vẫn khóa.</p>}
          <div className="nhomnut">
            {doiBan ? <button type="button" className="nut chinh" onClick={() => { datLoi(null); void taiLai(); }}>Tải kế hoạch mới</button> : <>
              <button type="button" className="nut" disabled={!!gui || dang} onClick={() => void quyet("tra_lai")}>{gui === "tra_lai" ? "Đang lưu" : mo ? "Rút lại" : "Trả lại"}</button>
              <button type="button" className="nut chinh" disabled={!!gui || dang || !!mo} onClick={() => void quyet("duyet")}>{gui === "duyet" ? <><i className="quay" />Đang lưu</> : <><Icon n="duyet" />{mo ? "Đã cho gửi" : "Cho gửi khách"}</>}</button></>}
          </div>
        </section>
        <section className={`giay1 vao${mo ? " mo1" : ""}`} style={tt(1)} aria-label="Tờ cho khách">
          <Cuon nhan="Nội dung tờ cho khách">{mo ? <ToKhach b={mo} kh={kh} /> : <div className="to khoa1"><i /><i className="d" /><i className="d n" /><i className="h" /><i className="d" /><i className="d" /><i className="d n" /></div>}</Cuon>
          {mo ? <div ref={dau} className={`condau td${xong === "duyet" ? " dong" : ""}`}>Được gửi khách</div>
            : <div className="khoa2" role="status"><Icon n="khoa" /><b className="td">{loiBan ? "Chưa mở được tờ này" : "Tờ cho khách đang khóa"}</b><p>{loiBan?.thong_bao ?? "Bạn cho gửi thì tờ này mới mở."}</p></div>}
        </section>
        <section aria-label="In và nhật ký" className="ben">
          {mo && <Link className="nut chinh vao" to={`/ho-so/${id}/ban-cho-khach${search}`}><Icon n="in" />In hoặc lưu PDF</Link>}
          <h2 className="td">Nhật ký</h2>
          <Cuon nhan="Nhật ký hồ sơ">{nk.data?.length ? <ol className="nhatky">{[...nk.data].reverse().map((x) => <li key={x.id}><b>{VIEC[x.hanh_dong] ?? hoa(x.hanh_dong.replaceAll("_", " "))}</b><time dateTime={x.luc}>{luc(x.luc)}, {x.rm_id}</time></li>)}</ol>
            : <p>{nk.loi ? <>{nk.loi.thong_bao} <button type="button" className="lk" onClick={() => void nk.taiLai()}>Thử lại</button></> : nk.dang ? "Đang tải nhật ký" : "Chưa có việc nào."}</p>}</Cuon>
        </section>
      </div>
    </Canh>
  );
}
