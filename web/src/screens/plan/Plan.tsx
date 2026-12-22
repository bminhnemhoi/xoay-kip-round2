import { useEffect, useMemo, useRef, useState } from "react";
import { Link, useLocation } from "react-router";
import type { KeHoach, PhuongAn } from "../../api/types";
import { Canh, KhachTiep } from "../../app/Canh";
import type { BoHoSo } from "../../app/HoSo";
import { Cuon, DongMuc, Moc, tt } from "../../components/chung";
import { Icon, type TenIcon } from "../../components/Icon";
import { TraceValue } from "../../components/TraceValue";
import { cach, cong, HOM_NAY, laGian, ngay, so, tenNgan, tenPA, thayMa, trieu } from "../../lib/dinh-dang";
import { nay } from "../../lib/hat";
import { BieuDo, type BieuDoApi } from "./BieuDo";
import { CacHop, type TenHop } from "./Hop";
import { Truc, type Hang } from "./Truc";

const TINH_HUONG = [["", "Đúng dự báo"], ["tre_1_tuan", "Khách trả trễ 1 tuần"], ["chi_tra_mot_nua", "Khách chỉ trả một nửa"]] as const;
const KHONG_VAY = "khong_vay"; // mã của mo_phong_gian khi chỉ cần giãn là đủ
const loi = (p: PhuongAn) => p.loi_rong ?? -Infinity;
const soNgayGian = (p: PhuongAn) => p.loai === "vay" ? 0 : p.so_ngay_gian ?? 30;

/** Ba hướng trên một trục: vay (tối đa hai khoản, luôn có VPBank nếu dùng được), xin giãn, giãn rồi vay.
 * Xếp: đủ và kịp hạn trước, rồi lời dự kiến cao tới thấp. */
function cacHang(kh: KeHoach): Hang[] {
  const t = kh.phan_tich, bat = kh.ngay_danh_gia, h0 = t.nguyen_nhan?.han, chon = kh.khuyen_nghi.phuong_an;
  if (!h0 || kh.co_nen_vay?.ket_luan === "khong_nen_vay") return [];
  const han = cach(h0, bat), dung = kh.phuong_an.filter((p) => p.ap_dung_duoc), du = (p: PhuongAn) => (p.ty_le_phu_pct ?? 100) >= 70;
  const vay = dung.filter((p) => p.loai === "vay" && p.ngay_tien_ve).sort((a, b) => Number(du(b)) - Number(du(a)) || Number(b.kip_han) - Number(a.kip_han) || loi(b) - loi(a));
  const uuTien = [vay.find((p) => p.ma === chon), vay.find((p) => p.la_vpbank), ...vay].filter((p): p is PhuongAn => !!p);
  const lay = [...new Set(uuTien)].slice(0, 2), trung = (p: PhuongAn) => lay.filter((x) => tenNgan(x) === tenNgan(p)).length > 1;
  const hinh = (p: PhuongAn): TenIcon => laGian(p) ? "cho" : p.loai !== "vay" ? "gian" : /đối tác/i.test(p.nha_cung_cap ?? "") ? "set" : "nha";
  const het = t.thieu_den ? cach(cong(t.thieu_den, 1), bat) : Infinity;
  const r = [...lay, ...dung.filter((p) => (p.loai === "ket_hop" && p.kenh) || laGian(p))].map((p): Hang => {
    const gian = soNgayGian(p), ve = laGian(p) ? Math.min(het, han + gian) : cach(p.ngay_tien_ve!, bat);
    const vay = `${so(p.so_tien)} triệu`;
    return {
      id: p.ma, p, hinh: hinh(p), ve, thieu: du(p) ? 0 : p.con_thieu ?? 0,
      ten: trung(p) ? p.ten.replace(` ${p.nha_cung_cap}`, "") : laGian(p) ? "Xin giãn" : tenPA(p, kh).replace(/ theo .*| \(.*\)| \d+ ngày/, ""),
      phu: laGian(p) ? "Không vay" : /giả lập/i.test(p.nha_cung_cap ?? "") ? `Giả lập, ${vay}` : vay,
      can: p.loai === "ket_hop" ? gian : Math.max(0, ve - han),
      giay: p.loai !== "khong_vay" && kh.giay_thieu.length ? kh.dong_ho_han?.kenh.find((k) => k.product === (p.kenh ?? p.ma))?.doc_delay_days ?? 0 : 0,
    };
  });
  return r.sort((a, b) => Number(!!a.thieu) - Number(!!b.thieu) || Number(b.p.kip_han) - Number(a.p.kip_han) || loi(b.p) - loi(a.p));
}

export function Plan({ kh, id, query, doi, dang }: BoHoSo) {
  const { search } = useLocation();
  const t = kh.phan_tich, nn = t.nguyen_nhan, kn = kh.khuyen_nghi, bat = kh.ngay_danh_gia, thieu = t.thieu_thuc_te > 0 && !!nn;
  const khongNen = kh.co_nen_vay?.ket_luan === "khong_nen_vay", han = nn ? cach(nn.han, bat) : 0;
  const hang = useMemo(() => cacHang(kh), [kh]);
  const chon = hang.find((h) => h.id === kn.phuong_an) ?? null, gianChon = chon ? soNgayGian(chon.p) : 0;
  const [g, datG] = useState(() => query.chon ? gianChon : 0), [daBam, datDaBam] = useState(!!query.chon), [soTuan, datTuan] = useState(() => kh.dong_tien.tuan_thap_nhat > 8 ? 26 : 8), [mo, datMo] = useState<TenHop>(null);
  const bd = useRef<BieuDoApi>(null), khuyen = useRef<HTMLElement>(null);
  const mp = kh.mo_phong_gian?.find((m) => m.ngay === g);
  // Kéo hạn trả là thử. Đứng đúng mức giãn của phương án đang chọn thì hiện phương án đó.
  const thu = g > 0 && (!chon || g !== gianChon), goiY = thu ? mp?.goi_y : null;
  const hangThu = !goiY ? null : goiY === KHONG_VAY ? hang.find((h) => laGian(h.p)) ?? null
    : hang.find((h) => h.p.kenh === goiY && h.can <= g) ?? hang.find((h) => h.id === goiY) ?? null;
  const sang = thu ? hangThu : chon;
  const goc = useMemo(() => t.tuan.map((w) => w.so_du / 1e6), [t]);
  // Chưa kéo, chưa bấm phương án nào: cho thấy chỗ thiếu thật. Sau đó: số dư do API tính sẵn.
  const maVay = sang && (g > 0 || daBam) ? sang.p.kenh ?? (sang.p.loai === "vay" ? sang.id : null) : null;
  const sau = useMemo(() => !mp || (!g && !maVay) ? goc : ((maVay && mp.so_du_theo[maVay]) || mp.so_du).map((v) => v / 1e6), [mp, g, maVay, goc]);
  const paVay = kh.phuong_an.find((p) => p.ma === maVay), moTaBD = [g ? `giãn ${g} ngày` : "", paVay ? tenNgan(paVay) : ""].filter(Boolean).join(", ");
  useEffect(() => { nay(khuyen.current, 0.28); }, [sang?.id, thu]);
  useEffect(() => { document.querySelector(".dat")?.classList.add("lan"); const x = setTimeout(() => document.querySelector(".dat")?.classList.remove("lan"), 1800); return () => clearTimeout(x); }, []);

  const deXuat = kh.de_xuat?.phuong_an ?? kn.phuong_an, khac = !!kh.de_xuat?.rm_chon_khac, hangDX = hang.find((h) => h.id === deXuat);
  const chonPA = (h: Hang) => { doi({ chon: h.id === deXuat ? undefined : h.id }); datDaBam(true); datG(soNgayGian(h.p)); };
  const ncc = nn?.nha_cung_cap ?? "nhà cung cấp", hanMoi = ngay(cong(bat, han + g)), nop = kn.nop_ho_so_cham_nhat;
  // Khách tự xoay được mấy ngày thì hạn nộp hồ sơ có thể sau hạn trả: phải nói rõ, kẻo nhìn như sai.
  const xoay = chon?.p.loai === "vay" && chon.p.han_can_tien && nn ? Math.max(0, cach(chon.p.han_can_tien, nn.han)) : 0;
  let L: { nhan?: string; t: string; p: string; moc?: [string, string][]; di: "dam-phan" | "duyet" };
  if (khongNen) L = { t: "Không nên vay", p: `${kh.co_nen_vay!.so_tin_hieu} cảnh báo đang bật, ngưỡng là ${kh.co_nen_vay!.nguong}.`, di: kh.phuong_an.some((p) => laGian(p) && p.ap_dung_duoc) ? "dam-phan" : "duyet" };
  else if (thu) {
    const v = hangThu && kh.phuong_an.find((p) => p.ma === goiY);
    L = { nhan: "Đang thử", t: `Giãn ${g} ngày`, di: "dam-phan", p: goiY === KHONG_VAY ? "Hết thiếu tiền trước hạn mới, không cần vay." : v ? `${tenPA(v, kh)} kịp hạn ${hanMoi}.` : `Chưa phương án nào kịp hạn ${hanMoi}.` };
  } else if (chon?.p.loai === "vay") L = { nhan: khac ? "RM chọn" : "Đề xuất", t: chon.ten, di: "duyet", p: "", moc: [...(nop ? [[nop, `Nộp hồ sơ muộn nhất${xoay ? `, khi khách tự xoay ${xoay} ngày` : ""}`] as [string, string]] : []), [chon.p.ngay_tien_ve!, "Tiền về sớm nhất"], [nn!.han, `Trả ${ncc}`]] };
  else if (chon) L = { nhan: khac ? "RM chọn" : "Đề xuất", t: tenPA(chon.p, kh), di: "dam-phan", p: `Cần ${ncc} đồng ý giãn.`, moc: [[nn!.han, "Hạn trả hiện tại"], [chon.p.han_moi ?? cong(bat, han + gianChon), "Hạn trả mới"], ...(chon.p.loai === "ket_hop" ? [[chon.p.ngay_tien_ve!, "Tiền vay về sớm nhất"] as [string, string]] : [])] };
  else L = { t: "Chưa có phương án kịp hạn", p: `Hạn trả ${ngay(nn?.han ?? bat)}.`, di: "dam-phan" };
  const xemHet = <button type="button" className="lk" onClick={() => datMo("tatca")}><Icon n="bang" />Xem tất cả {kh.phuong_an.filter((p) => p.ap_dung_duoc).length} phương án</button>;

  return (
    <>
      <Canh className="m-ke" anSo phai={<KhachTiep />}>
        <div className="san" aria-busy={dang}>
          <section className="no o vao">
            <h1 className="sr-only">Kế hoạch {id}</h1>
            <div className="ai"><p>{kh.ho_so.nganh}</p>{thieu && <span className={`the ${han <= HOM_NAY ? "do" : "xanh"}`}>Hạn {ngay(nn!.han)}, còn {han} ngày</span>}</div>
            {thieu ? <>
              <div className="thieu td">Thiếu <b><TraceValue ma="thieu_thuc_te" nhan="số tiền thiếu">{so(t.thieu_thuc_te)}</TraceValue></b> triệu</div>
              <ThuChi kh={kh} />
              <p className="dem">Dự phòng cộng thêm <b>{trieu(t.muc_dem)}</b></p>
            </> : <><div className="thieu td"><b className="du">Đủ tiền</b></div><p>Số dư dự báo 26 tuần không âm.</p></>}
          </section>
          <section className="bd">
            <header>
              <h2 className="td">Số dư dự báo {!moTaBD && <small>(triệu)</small>}</h2><p>{moTaBD}</p>
              <label className="chontinh"><span className="sr-only">Tình huống</span><select value={query.tinh_huong ?? ""} onChange={(e) => doi({ tinh_huong: e.target.value || undefined })}>{TINH_HUONG.map(([m, n]) => <option key={m} value={m}>{n}</option>)}</select></label>
              <div className="tuan" role="group" aria-label="Khoảng thời gian">{[8, 26].map((n) => <button type="button" key={n} aria-pressed={soTuan === n} onClick={() => datTuan(n)}>{n} tuần</button>)}</div>
            </header>
            <BieuDo ref={bd} goc={goc} sau={sau} bat={t.tuan[0]!.tu} soTuan={Math.min(soTuan, goc.length)} han={han + g} khoan={nn ? { ten: nn.nha_cung_cap, tien: `${so(nn.so_tien)} triệu` } : null} />
          </section>
          <BaO kh={kh} datMo={datMo} />
        </div>
      </Canh>
      <section className="mat m-ke">
        {!thieu ? <div className="duroi"><h2 className="td">Không phát sinh nhu cầu vốn</h2><Link className="nut chinh" to={`/ho-so/${id}/duyet${search}`}><Icon n="duyet" />Sang duyệt</Link></div> : (
          <div className="hai">
            <Cuon nhan="Các phương án" className="trucuon">
              {khongNen ? <div className="dua"><h2 className="td">Việc cần làm</h2>
                <ol className="thaythe">{kn.viec_thay_the.map((v, i) => <li key={v} className="vao" style={tt(i)}><b className="td">{i + 1}</b><span>{thayMa(v, kh)}</span></li>)}</ol>
                {xemHet}
              </div> : <Truc bat={bat} han={han} g={g} datG={datG} hang={hang} sang={sang?.id ?? null} chon={chon?.id ?? null} deXuat={deXuat} onChon={chonPA} onHan={(d) => bd.current?.han(d)} moTa={`${L.t}. ${L.p}`.trim()} dang={dang}>
                {xemHet}
              </Truc>}
            </Cuon>
            <section aria-label="Phương án đang chọn" ref={khuyen} className={`khuyen${khongNen ? " ko" : ""}`} aria-live="polite">
              <DongMuc />
              {L.nhan && <span className={`the ${L.nhan === "Đề xuất" ? "xanh" : "vang"}`}>{L.nhan}</span>}
              <h2 className="td">{L.t}</h2>{L.p && <p>{L.p}</p>}{L.moc && <Moc m={L.moc} />}
              {khac && !thu && hangDX && <button type="button" className="lk" onClick={() => chonPA(hangDX)}>Về đề xuất: {hangDX.ten}</button>}
              <div className="nhomnut">{thu ? <button type="button" className="nut toi" onClick={() => datG(0)}>Bỏ thử</button> : <button type="button" className="nut toi" onClick={() => datMo("visao")}>Cơ sở tính</button>}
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

/** Ba ô nhỏ. Có vấn đề thì mở đủ chi tiết, không thì thu thành một dòng; bấm vào vẫn xem được. */
function BaO({ kh, datMo }: { kh: KeHoach; datMo: (h: TenHop) => void }) {
  const cb = kh.chuan_bi_ho_so, thieu = kh.giay_thieu.length, tong = Math.max(cb.khach_dua.length + cb.ngan_hang_tu_lay.length, thieu);
  const th = kh.co_nen_vay?.tin_hieu ?? [], bat = th.filter((x) => x.on), lech = kh.canh_bao_lech.length, no = kh.canh_bao_no_goc.du_no;
  const O = (p: { i: number; h: TenHop; n: TenIcon; t: string; s: string; c?: string; k?: React.ReactNode }) => (
    <button type="button" className={`o vao${p.c ? "" : " thu"}`} style={tt(p.i)} onClick={() => datMo(p.h)}><span className="dau"><Icon n={p.n} />{p.t}<b className="td">{p.s}</b></span>{p.c && <>{p.k}<span className="chu">{p.c}</span></>}</button>);
  return (
    <div className="phu3">
      {O({ i: 2, h: "giay", n: "giay", t: "Giấy tờ", s: thieu ? `Thiếu ${thieu}` : tong ? "Đủ" : "Không cần", c: thieu ? kh.giay_thieu.map((g) => g.ten.replace(" quý gần nhất", "")).join(", ") : undefined,
        k: <span className="xap" aria-hidden="true">{Array.from({ length: tong }, (_, i) => i < tong - thieu ? <i key={i}><Icon n="duyet" /></i> : <i key={i} className="thieu1" />)}</span> })}
      {O({ i: 3, h: "canh", n: "canh", t: "Cảnh báo", s: bat.length ? `${bat.length}/${th.length}` : lech ? String(lech) : "Không có", c: lech ? "Số liệu không khớp" : bat[0]?.name,
        k: bat.length > 0 && <span className="den" aria-hidden="true">{[...th].sort((a, b) => Number(b.on) - Number(a.on)).map((x) => <i key={x.code} className={x.on ? "do1" : ""} />)}</span> })}
      {O({ i: 4, h: "no", n: "no", t: "Nợ cũ", s: no ? so(no) : "Không có", c: no ? "triệu, chưa có lịch trả gốc" : undefined })}
    </div>
  );
}
