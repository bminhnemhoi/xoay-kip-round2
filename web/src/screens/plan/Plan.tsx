import { useEffect, useMemo, useRef, useState } from "react";
import { Link, useLocation } from "react-router";
import type { KeHoach, PhuongAn } from "../../api/types";
import { Canh, KhachTiep } from "../../app/Canh";
import type { BoHoSo } from "../../app/HoSo";
import { Cuon, DongMuc, tt } from "../../components/chung";
import { Icon, type TenIcon } from "../../components/Icon";
import { TraceValue } from "../../components/TraceValue";
import { cach, cong, hoa, HOM_NAY, ngay, pt, so, tenNgan, thayMa, trieu } from "../../lib/dinh-dang";
import { nay } from "../../lib/hat";
import { BieuDo, type BieuDoApi } from "./BieuDo";
import { CacHop, type TenHop } from "./Hop";
import { Truc, type Hang } from "./Truc";

const TINH_HUONG = [["", "Đúng dự báo"], ["tre_1_tuan", "Khách trả trễ 1 tuần"], ["chi_tra_mot_nua", "Khách chỉ trả một nửa"]] as const;
const CHO = "khong_vay"; // mã của mo_phong_gian khi chỉ cần giãn là đủ

/** Các hàng trên trục: tối đa hai khoản vay tốt nhất, luôn có VPBank nếu dùng được, và "chỉ xin giãn". */
function cacHang(kh: KeHoach): Hang[] {
  const t = kh.phan_tich, bat = kh.ngay_danh_gia, han = t.nguyen_nhan?.han;
  if (!han || kh.co_nen_vay?.ket_luan === "khong_nen_vay") return [];
  const vay = kh.phuong_an.filter((p) => p.loai === "vay" && p.ap_dung_duoc && p.ngay_tien_ve).sort((a, b) => a.hang - b.hang);
  const gian = kh.phuong_an.find((p) => p.loai === "khong_vay" && p.ap_dung_duoc && (p.ma === "gian_no" || p.ma.startsWith("GN"))); // API trả gian_no, số mẫu dùng GN-30
  const het = t.thieu_den ? cach(cong(t.thieu_den, 1), bat) : Infinity, coCho = !!gian && het <= cach(han, bat) + 30;
  const n = coCho ? 2 : 3, lay = vay.slice(0, n), vpb = vay.find((p) => p.la_vpbank);
  if (vpb && !lay.includes(vpb)) lay[n - 1] = vpb;
  const trung = (p: PhuongAn) => lay.filter((x) => tenNgan(x) === tenNgan(p)).length > 1; // nhiều gói cùng một nơi thì gọi bằng tên gói
  const giaLap = (p: PhuongAn) => /giả lập/i.test(p.nha_cung_cap ?? "");
  const r = lay.map((p): Hang => ({
    id: p.ma, ten: trung(p) ? p.ten.replace(` ${p.nha_cung_cap}`, "") : hoa(tenNgan(p)).replace(/ theo .*| \(.*\)/, ""), phu: `${trung(p) ? `${p.nha_cung_cap}, ` : giaLap(p) ? "Giả lập, " : ""}${so(p.so_tien)} ${trung(p) ? "tr" : "triệu"}${p.ty_le_phu_pct === undefined ? "" : `, đủ ${pt(p.ty_le_phu_pct)}`}`,
    hinh: /đối tác/i.test(p.nha_cung_cap ?? "") ? "set" : "nha", ve: cach(p.ngay_tien_ve!, bat),
    giay: kh.giay_thieu.length ? kh.dong_ho_han?.kenh.find((k) => k.product === p.ma)?.doc_delay_days ?? 0 : 0, p,
  }));
  if (coCho) r.push({ id: CHO, ten: "Chỉ xin giãn", phu: "Chờ dòng tiền hồi lại", hinh: "cho", ve: het, giay: 0, p: gian });
  return r;
}

export function Plan({ kh, id, query, doi, dang }: BoHoSo) {
  const { search } = useLocation();
  const t = kh.phan_tich, nn = t.nguyen_nhan, kn = kh.khuyen_nghi, bat = kh.ngay_danh_gia, thieu = t.thieu_thuc_te > 0 && !!nn;
  const khongNen = kh.co_nen_vay?.ket_luan === "khong_nen_vay", han = nn ? cach(nn.han, bat) : 0;
  const [g, datG] = useState(0), [xem, datXem] = useState<string | null>(null), [soTuan, datTuan] = useState(8), [mo, datMo] = useState<TenHop>(null);
  const bd = useRef<BieuDoApi>(null), khuyen = useRef<HTMLElement>(null);
  const hang = useMemo(() => cacHang(kh), [kh]);
  const mp = kh.mo_phong_gian?.find((m) => m.ngay === g);
  const goiY = mp ? mp.goi_y : g ? null : kn.hanh_dong === "vay" ? kn.phuong_an : null;
  const goc = useMemo(() => t.tuan.map((w) => w.so_du / 1e6), [t]);
  // Chưa kéo, chưa bấm cách nào: cho thấy chỗ thiếu thật. Có chọn: số dư sau khi làm, do API tính sẵn.
  const theo = xem ?? (g ? goiY : null);
  const sau = useMemo(() => {
    if (!mp || (!g && !theo)) return goc;
    return (theo && mp.so_du_theo[theo] ? mp.so_du_theo[theo] : mp.so_du).map((v) => v / 1e6);
  }, [mp, g, theo, goc]);
  const tenTheo = hang.find((h) => h.id === theo), moTaBD = [g ? `giãn ${g} ngày` : "", tenTheo && tenTheo.id !== CHO ? tenTheo.ten.replace(/^Vay/, "vay") : ""].filter(Boolean).join(", ");
  useEffect(() => { nay(khuyen.current, 0.28); }, [goiY]);
  useEffect(() => { document.querySelector(".dat")?.classList.add("lan"); const x = setTimeout(() => document.querySelector(".dat")?.classList.remove("lan"), 1800); return () => clearTimeout(x); }, []);

  // Ô "nên làm gì"
  const chon = hang.find((h) => h.id === goiY), ncc = nn?.nha_cung_cap ?? "nhà cung cấp", hanMoi = ngay(cong(bat, han + g));
  const lapTen = (h: Hang) => hang.filter((x) => x.p.nha_cung_cap === h.p.nha_cung_cap).length > 1;
  let L: { t: string; p: string; so: [string, string][]; di: "dam-phan" | "duyet" };
  if (khongNen) L = { t: "Không nên vay", p: g ? `Giãn ${g} ngày giúp dời khoản trả tới ${hanMoi}, chưa hết lỗ.` : `${kh.co_nen_vay!.so_tin_hieu} cảnh báo đang bật. Vay thêm chỉ thêm lãi.`, so: [["Cần dời", trieu(nn?.so_tien ?? 0)], ["Hạn", hanMoi]], di: kh.phuong_an.some((p) => p.ma === "gian_no" && p.ap_dung_duoc) ? "dam-phan" : "duyet" };
  else if (chon && chon.id === CHO) L = { t: "Chưa cần vay", p: `Dự báo hết thiếu từ ${ngay(cong(t.thieu_den!, 1))}, trước hạn mới.`, so: [["Vay", "0 đồng"], ["Phí", trieu(chon.p.tong_chi_phi)], ["Dư", `${han + g - chon.ve} ngày`]], di: "dam-phan" };
  else if (chon) L = { t: lapTen(chon) ? chon.p.ten : chon.ten, p: `${g ? `Nếu ${ncc} cho giãn ${g} ngày, tiền` : "Tiền"} về ${ngay(chon.p.ngay_tien_ve!)}, kịp hạn ${hanMoi}.`, so: [["Vay", trieu(chon.p.so_tien)], ["Phí", trieu(chon.p.tong_chi_phi)], ["Dư", `${han + g - chon.ve} ngày`]], di: g ? "dam-phan" : "duyet" };
  else if (kn.so_ngay_can_gian) L = { t: `Gọi ${ncc} trước`, p: `Chưa khoản vay nào kịp hạn ${hanMoi}.`, so: [["Cần xin", `${kn.so_ngay_can_gian} ngày`], ["Để kịp", hoa(hang.find((h) => h.p.la_vpbank)?.p.nha_cung_cap ?? "khoản rẻ")]], di: "dam-phan" };
  else { const k = hang.filter((h) => h.ve <= han + g).length; L = { t: k ? `${k} cách kịp hạn` : "Chưa cách nào kịp", p: `Hạn trả ${hanMoi}.`, so: [], di: "dam-phan" }; }
  const phiMax = Math.max(1, ...hang.map((h) => h.p.tong_chi_phi));

  return (
    <>
      <Canh className="m-ke" phai={<KhachTiep />}>
        <div className="san" aria-busy={dang}>
          <section className="no o vao">
            <div className="ai"><div><h1 className="td">{id}</h1><p>{kh.ho_so.nganh}</p></div>{thieu && <span className={`the ${han <= HOM_NAY ? "do" : "xanh"}`}>Còn {han} ngày</span>}</div>
            {thieu ? <>
              <div className="thieu td">Thiếu <b><TraceValue ma="thieu_thuc_te" nhan="số tiền thiếu">{so(t.thieu_thuc_te)}</TraceValue></b> triệu</div>
              <ThuChi kh={kh} />
              <p className="dem">Cần <b>{trieu(t.nhu_cau)}</b>, gồm <b>{so(t.muc_dem)}</b> để dự phòng</p>
            </> : <><div className="thieu td"><b className="du">Đủ tiền</b></div><p>Dự báo 26 tuần không xuống dưới 0 đồng.</p></>}
          </section>
          <section className="bd">
            <header>
              <h2 className="td">Số dư dự báo {!moTaBD && <small>(triệu)</small>}</h2><p>{moTaBD && `nếu ${moTaBD}`}</p>
              <label className="chontinh"><span className="sr-only">Tình huống</span><select value={query.tinh_huong ?? ""} onChange={(e) => doi({ tinh_huong: e.target.value || undefined })}>{TINH_HUONG.map(([m, n]) => <option key={m} value={m}>{n}</option>)}</select></label>
              <div className="tuan" role="group" aria-label="Khoảng thời gian">{[8, 26].map((n) => <button type="button" key={n} aria-pressed={soTuan === n} onClick={() => datTuan(n)}>{n} tuần</button>)}</div>
            </header>
            <BieuDo ref={bd} goc={goc} sau={sau} bat={t.tuan[0]!.tu} soTuan={Math.min(soTuan, goc.length)} han={han + g} khoan={nn ? { ten: nn.nha_cung_cap, tien: `${so(nn.so_tien)} triệu` } : null} />
          </section>
          <BaO kh={kh} datMo={datMo} />
        </div>
      </Canh>
      <section className="mat m-ke">
        {!thieu ? <div className="duroi"><h2 className="td">Chưa cần làm gì thêm</h2><Link className="nut chinh" to={`/ho-so/${id}/duyet${search}`}><Icon n="duyet" />Sang bước duyệt</Link></div> : (
          <div className="hai">
            <Cuon nhan="So sánh các cách" className="trucuon">
              <Truc ncc={ncc} bat={bat} han={han} g={g} datG={datG} hang={hang} goiY={goiY} xem={xem} datXem={datXem} onHan={(d) => bd.current?.han(d)} moTa={`${L.t}. ${L.p}`}>
                {khongNen && <ol className="thaythe">{kn.viec_thay_the.map((v, i) => <li key={v} className="vao" style={tt(i)}><b className="td">{i + 1}</b><span>{thayMa(v, kh)}</span></li>)}</ol>}
                <button type="button" className="lk" onClick={() => datMo("tatca")}><Icon n="bang" />So tất cả {kh.phuong_an.filter((p) => p.ap_dung_duoc).length} cách{khongNen ? "" : ", và gói bị loại"}</button>
              </Truc>
            </Cuon>
            <section aria-label="Nên làm gì" ref={khuyen} className={`khuyen${khongNen ? " ko" : ""}`} aria-live="polite">
              <DongMuc />
              <h2 className="td">{L.t}</h2><p>{L.p}</p>
              {hang.length > 1 && <div className="sop" aria-hidden="true">{hang.map((h) => <div key={h.id} className={h.id === goiY ? "nay" : ""}><span>{h.ten.replace(/^Vay (?=[A-Z])/, "")}</span><span className="ray"><i style={{ transform: `scaleX(${h.p.tong_chi_phi / phiMax})` }} /></span><b>{so(h.p.tong_chi_phi)} tr</b></div>)}</div>}
              {L.so.length > 0 && <dl className="so3">{L.so.map(([a, b]) => <div key={a}><dt>{a}</dt><dd className="td">{b}</dd></div>)}</dl>}
              <div className="nhomnut"><button type="button" className="nut toi" onClick={() => datMo("visao")}>Vì sao?</button>
                <Link className="nut chinh" viewTransition to={`/ho-so/${id}/${L.di}${search}`}>{L.di === "duyet" ? <><Icon n="duyet" />Sang duyệt</> : <><Icon n="dam" />Xin giãn</>}</Link></div>
            </section>
          </div>
        )}
      </section>
      <CacHop kh={kh} mo={mo} dong={() => datMo(null)} query={query} doi={doi} dang={dang} />
    </>
  );
}

/** Hai thanh cùng tỷ lệ cho tuần thấp nhất: có bao nhiêu, phải chi bao nhiêu, hụt chỗ nào. */
function ThuChi({ kh }: { kh: KeHoach }) {
  const t = kh.phan_tich, i = kh.dong_tien.tuan_thap_nhat - 1, w = t.tuan[i], nn = t.nguyen_nhan!;
  if (!w) return null;
  const co = w.chi + w.so_du, coNN = nn.han >= w.tu && nn.han <= w.den && nn.so_tien <= w.chi;
  if (co <= 0) return null;
  return (
    <div className="so2" role="img" aria-label={`Tuần ${ngay(w.tu)} có ${trieu(co)}, phải chi ${trieu(w.chi)}${coNN ? `, trong đó trả ${nn.nha_cung_cap} ${trieu(nn.so_tien)}` : ""}`}>
      <div><span>Có</span><u><i className="co1" style={{ flex: co, ...tt(0) }}><span>Tuần {ngay(w.tu)}</span></i><i className="hut" style={{ flex: -w.so_du }} /></u><b>{so(co)}</b></div>
      <div><span>Phải chi</span><u>{coNN && <i className="ncc" style={{ flex: nn.so_tien, ...tt(1) }}><span>{nn.nha_cung_cap}</span><span>{so(nn.so_tien)}</span></i>}{(!coNN || nn.so_tien < w.chi) && <i className="khac" style={{ flex: coNN ? w.chi - nn.so_tien : w.chi, ...tt(2) }}><span>Khác</span></i>}</u><b>{so(w.chi)}</b></div>
    </div>
  );
}

function BaO({ kh, datMo }: { kh: KeHoach; datMo: (h: TenHop) => void }) {
  const cb = kh.chuan_bi_ho_so, tong = Math.max(cb.khach_dua.length + cb.ngan_hang_tu_lay.length, kh.giay_thieu.length), thieu = kh.giay_thieu.length;
  const th = kh.co_nen_vay?.tin_hieu ?? [], bat = th.filter((x) => x.on);
  const O = (p: { i: number; h: TenHop; n: TenIcon; t: string; s: string; c: string; k?: React.ReactNode }) => (
    <button type="button" className="o vao" style={tt(p.i)} onClick={() => datMo(p.h)}><span className="dau"><Icon n={p.n} />{p.t}<b className="td">{p.s}</b></span>{p.k}<span className="chu">{p.c}</span></button>);
  return (
    <div className="phu3">
      {O({ i: 2, h: "giay", n: "giay", t: "Giấy tờ", s: !tong ? "0" : thieu ? `Thiếu ${thieu}` : "Đủ", c: !tong ? "Không cần hồ sơ vay" : thieu ? kh.giay_thieu.map((g) => g.ten.replace(" quý gần nhất", "")).join(", ") : "Nộp được ngay",
        k: tong > 0 && <span className="xap" aria-hidden="true">{Array.from({ length: tong }, (_, i) => i < tong - thieu ? <i key={i}><Icon n="duyet" /></i> : <i key={i} className="thieu1" />)}</span> })}
      {O({ i: 3, h: "canh", n: "canh", t: "Cảnh báo", s: `${bat.length}/${th.length}`, c: kh.canh_bao_lech.length ? "Có số liệu lệch nhau" : bat[0]?.name ?? "Chưa thấy gì xấu",
        k: <span className="den" aria-hidden="true">{[...th].sort((a, b) => Number(b.on) - Number(a.on)).map((x) => <i key={x.code} className={x.on ? "do1" : ""} />)}</span> })}
      {O({ i: 4, h: "no", n: "no", t: "Nợ cũ", s: so(kh.canh_bao_no_goc.du_no), c: "triệu, chưa rõ ngày trả gốc" })}
    </div>
  );
}
