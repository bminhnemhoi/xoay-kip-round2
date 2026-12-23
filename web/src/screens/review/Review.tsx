import { useEffect, useRef, useState } from "react";
import { Link, useLocation } from "react-router";
import { api, ApiError } from "../../api/client";
import type { NhatKyItem, QuyetDinhDuyet } from "../../api/types";
import { Canh, KhachTiep, useKhachTiep } from "../../app/Canh";
import type { BoHoSo } from "../../app/HoSo";
import { Cuon, tt } from "../../components/chung";
import { Icon } from "../../components/Icon";
import { hoa, ngay, ngayDu, tenPA, thayMa, trieu } from "../../lib/dinh-dang";
import { nay } from "../../lib/hat";
import { mocThieu } from "../../lib/khach";
import { useDanhSach, useTai } from "../../lib/tai";
import { ToKhach } from "./ToKhach";

const VIEC: Record<string, string> = {
  xem_ho_so: "Mở hồ sơ", dong_y: "Khách đồng ý", doc_tin: "Đọc tin nhà cung cấp", nhap_tay: "Nhập tay kết quả", nhap_loi_hua: "Nhập tay kết quả", xac_nhan_loi_hua: "Ghi nhận giãn hạn",
  bo_loi_hua: "Bỏ phản hồi", duyet: "Duyệt kế hoạch", tra_lai: "Trả lại kế hoạch", mo_ban_cho_khach: "Mở bản cho khách", da_nhan_ncc: "Gửi yêu cầu giãn",
};
const hai = (n: number) => String(n).padStart(2, "0");
const luc = (s: string) => { const d = new Date(s); return `${hai(d.getHours())}:${hai(d.getMinutes())} ngày ${hai(d.getDate())}/${hai(d.getMonth() + 1)}`; };

export function Review({ kh, id, query, taiLai, dang }: BoHoSo) {
  const { search } = useLocation(), khoa = `${id}/${kh.plan_hash}/${JSON.stringify(query)}`;
  const ban = useTai(`ban/${khoa}`, () => api.banChoKhach(id, query)), nk = useTai<NhatKyItem[]>(`nhat-ky/${id}`, () => api.nhatKy(id));
  const [ghi, datGhi] = useState(""), [lyDo, datLyDo] = useState(""), [gui, datGui] = useState<QuyetDinhDuyet | null>(null), [loi, datLoi] = useState<ApiError | null>(null), [xong, datXong] = useState<QuyetDinhDuyet | null>(null);
  const dau = useRef<HTMLDivElement>(null);
  const mo = ban.data, kn = kh.khuyen_nghi, p = kh.phuong_an.find((x) => x.ma === kn.phuong_an), t = kh.phan_tich;
  const hua = kh.loi_hua_da_xac_nhan?.find((x) => x.ngay_gian_them > 0), nn = t.nguyen_nhan, han = nn ? mocThieu(nn.han, t.thieu_tu) : hua?.han_moi;
  const viec = p ? tenPA(p, kh) : kn.hanh_dong === "gian_no" ? "Xin giãn" : kn.hanh_dong === "khong_vay" ? "Không vay mới" : hua ? "Trả đúng hạn mới" : "Không phát sinh nhu cầu vốn";
  const khac = !!kh.de_xuat?.rm_chon_khac, dx = kh.phuong_an.find((x) => x.ma === kh.de_xuat?.phuong_an), tiep = useKhachTiep();
  // Danh sách đã báo hồ sơ này duyệt rồi mà tờ cho khách còn đang tải: đừng nháy hình ổ khóa.
  const daDuyet = useDanhSach().data?.khach.find((x) => x.sme_id === id)?.tinh_trang === "da_duyet", khoaLai = !mo && !(daDuyet && ban.dang && !ban.loi);

  useEffect(() => { // con dấu chạm giấy thì tờ giấy lún nhẹ; duyệt kế hoạch không phải chuyện để ăn mừng nên không bắn hạt
    if (xong !== "duyet" || !mo) return;
    const h = setTimeout(() => nay(dau.current?.closest(".giay1"), 0.1), 150);
    return () => clearTimeout(h);
  }, [xong, mo]);

  const quyet = async (q: QuyetDinhDuyet) => {
    datGui(q); datLoi(null);
    try { await api.duyet(id, { plan_hash: kh.plan_hash, quyet_dinh: q, ghi_chu: ghi.trim(), ly_do_chon: khac ? lyDo.trim() : "" }, query); datXong(q); datGhi(""); await ban.taiLai(); }
    catch (e) { datLoi(e instanceof ApiError ? e : new ApiError(0, {})); }
    await nk.taiLai();
    datGui(null);
  };
  const doiBan = loi?.ma === "ke_hoach_da_doi", loiBan = ban.loi && ban.loi.status !== 403 ? ban.loi : null;

  return (
    <Canh className="m-duyet" daDuyet={mo ? true : undefined} phai={khoaLai && <KhachTiep />}>
      <div className="san">
        <section className="quyet o">
          <header><h1 className="td">{viec}</h1>{khac && <span className="the vang">RM chọn</span>}</header>
          <Cuon nhan="Tóm tắt kế hoạch">
            <dl className="o2">
              <div><dt>Thiếu</dt><dd className="td">{trieu(t.thieu_thuc_te)}</dd></div><div><dt>{nn && han !== nn.han ? "Thiếu từ" : "Hạn trả"}</dt><dd className="td">{han ? ngay(han) : "Không có"}</dd></div>
              {p && <><div><dt>{(p.loi_rong ?? 0) < 0 ? "Lỗ" : "Lời"} dự kiến</dt><dd className="td">{p.loi_rong == null ? "Chưa tính được" : trieu(Math.abs(p.loi_rong))}</dd></div><div><dt>{p.loai === "khong_vay" ? "Phí" : kn.ngay_tra ? `Vay tới ${ngayDu(kn.ngay_tra)}` : "Vay"}</dt><dd className="td">{trieu(p.loai === "khong_vay" ? p.tong_chi_phi : p.so_tien)}</dd></div></>}
            </dl>
            <h2>Cần kiểm tra</h2>
            <ul className="kiem">
              {kh.giay_thieu.length > 0 && <li><Icon n="giay" />Thiếu {kh.giay_thieu.map((g) => g.ten.toLowerCase()).join(", ")}</li>}
              {kh.canh_bao_lech.map((c) => <li key={c.noi_dung}><Icon n="canh" />{c.noi_dung}</li>)}
              {kn.rui_ro.slice(0, 2).map((r) => <li key={r}><Icon n="canh" />{thayMa(r, kh)}</li>)}
              {(kn.cau_hoi_rm ?? []).map((c) => <li key={c} className="hoi1"><Icon n="dam" />{thayMa(c, kh)}</li>)}
            </ul>
          </Cuon>
          {khac && khoaLai && <label className="ghi">Lý do không theo đề xuất{dx ? ` (${tenPA(dx, kh)})` : ""}<input value={lyDo} maxLength={300} onChange={(e) => datLyDo(e.target.value)} /></label>}
          {khoaLai && <label className="ghi">Ghi chú nội bộ<textarea value={ghi} maxLength={500} rows={2} placeholder="Không bắt buộc" onChange={(e) => datGhi(e.target.value)} /></label>}
          {loi && <div className="loi" role="alert">{loi.thong_bao}{loi.cau_vi_pham.length > 0 && <> Cần bỏ: {loi.cau_vi_pham.map((c) => `“${c.replace(/^cụm cấm: '(.*)'$/, "$1")}”`).join(", ")}.</>}</div>}
          {xong === "tra_lai" && !loi && <p className="luuy" role="status">Đã trả lại kế hoạch. Bản cho khách đang khóa.</p>}
          <div className="nhomnut">
            {doiBan ? <button type="button" className="nut chinh" onClick={() => { datLoi(null); void taiLai(); }}>Tải kế hoạch mới</button> : <>
              <button type="button" className="nut" disabled={!!gui || dang} onClick={() => void quyet("tra_lai")}>{gui === "tra_lai" ? "Đang lưu" : !khoaLai ? "Rút lại" : "Trả lại"}</button>
              {!khoaLai ? <Link className="nut" viewTransition to={tiep?.toi ?? "/"}>{tiep ? "Khách tiếp theo" : "Về Hôm nay"}<Icon n="toi" /></Link>
                : <button type="button" className="nut chinh" disabled={!!gui || dang || (khac && !lyDo.trim())} onClick={() => void quyet("duyet")}>{gui === "duyet" ? <><i className="quay" />Đang lưu</> : <><Icon n="duyet" />Duyệt kế hoạch</>}</button>}</>}
          </div>
        </section>
        <section className={`giay1 vao${mo ? " mo1" : ""}`} style={tt(1)} aria-label="Bản cho khách">
          <Cuon nhan="Nội dung bản cho khách">{mo ? <><div ref={dau} className={`condau td${xong === "duyet" ? " dong" : ""}`}>Được gửi khách</div><ToKhach b={mo} kh={kh} /></> : <div className="to khoa1"><i /><i className="d" /><i className="d n" /><i className="h" /><i className="d" /><i className="d" /><i className="d n" /></div>}</Cuon>
          {khoaLai && <div className="khoa2" role="status"><Icon n="khoa" /><b className="td">{loiBan ? "Chưa mở được bản cho khách" : "Bản cho khách đang khóa"}</b><p>{loiBan?.thong_bao ?? "Duyệt để mở bản in. Xoay Kịp không tự gửi cho khách."}</p></div>}
        </section>
        <section aria-label="In và nhật ký" className="ben">
          {mo && <Link className="nut chinh vao" to={`/ho-so/${id}/ban-cho-khach${search}`}><Icon n="in" />In hoặc lưu PDF</Link>}
          <h2 className="td">Nhật ký</h2>
          <Cuon nhan="Nhật ký hồ sơ">{nk.data?.length ? <ol className="nhatky">{[...nk.data].reverse().map((x) => <li key={x.id}><b>{VIEC[x.hanh_dong] ?? hoa(x.hanh_dong.replaceAll("_", " "))}</b><time dateTime={x.luc}>{luc(x.luc)}, {x.rm_id}</time></li>)}</ol>
            : <p>{nk.loi ? <>{nk.loi.thong_bao} <button type="button" className="lk" onClick={() => void nk.taiLai()}>Thử lại</button></> : nk.dang ? "Đang tải nhật ký" : "Chưa có hoạt động."}</p>}</Cuon>
        </section>
      </div>
    </Canh>
  );
}
