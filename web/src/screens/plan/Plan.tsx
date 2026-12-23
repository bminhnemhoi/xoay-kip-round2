import { useEffect, useLayoutEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { Link, useLocation } from "react-router";
import type { KeHoach, PhuongAn } from "../../api/types";
import { Canh, KhachTiep } from "../../app/Canh";
import type { BoHoSo } from "../../app/HoSo";
import { Chay, Cuon, DongMuc, Moc, tt } from "../../components/chung";
import { Icon, type TenIcon } from "../../components/Icon";
import { TraceValue } from "../../components/TraceValue";
import { cach, cong, goi, hoa, HOM_NAY, laGian, ngay, so, tenNgan, tenPA, thayMa, trieu } from "../../lib/dinh-dang";
import { nay } from "../../lib/hat";
import { mocThieu } from "../../lib/khach";
import { BieuDo, type BieuDoApi } from "./BieuDo";
import { PhanTichHoSo, type TenHop } from "./PhanTich";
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
      ten: trung(p) ? p.ten.replace(` ${p.nha_cung_cap}`, "") : laGian(p) ? "Xin giãn" : p.loai === "ket_hop" ? `Giãn rồi ${tenPA(p, kh).replace(/^.*\+ /, "").replace(/ theo .*| \(.*\)/, "")}` : tenPA(p, kh).replace(/ theo .*| \(.*\)/, ""),
      phu: laGian(p) ? `${gian} ngày, không vay` : p.loai === "ket_hop" ? `${gian} ngày, ${vay}` : /giả lập/i.test(p.nha_cung_cap ?? "") ? `Giả lập, ${vay}` : vay,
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
  const moc = nn ? mocThieu(nn.han, t.thieu_tu) : bat, conMoc = cach(moc, bat);
  const hang = useMemo(() => cacHang(kh), [kh]);
  const chon = hang.find((h) => h.id === kn.phuong_an) ?? null, gianChon = chon ? soNgayGian(chon.p) : 0;
  const [g, datG] = useState(() => query.chon ? gianChon : 0), [daBam, datDaBam] = useState(!!query.chon), [soTuan, datTuan] = useState(() => kh.dong_tien.tuan_thap_nhat > 8 ? 26 : 8), [mo, datMo] = useState<TenHop>(null);
  const bd = useRef<BieuDoApi>(null), khuyen = useRef<HTMLElement>(null);
  const mp = kh.mo_phong_gian?.find((m) => m.ngay === g);
  const timHang = (goiY: string | null | undefined, g: number) => !goiY ? null : goiY === KHONG_VAY ? hang.find((h) => laGian(h.p)) ?? null
    : hang.find((h) => h.p.kenh === goiY && h.can <= g) ?? hang.find((h) => h.id === goiY) ?? null;
  // Kéo hạn trả là thử. Đứng đúng mức giãn của phương án đang chọn thì hiện phương án đó.
  const thu = g > 0 && (!chon || g !== gianChon), goiY = thu ? mp?.goi_y : null;
  const hangThu = timHang(goiY, g);
  const sang = thu ? hangThu : chon;
  const goc = useMemo(() => t.tuan.map((w) => w.so_du / 1e6), [t]);
  // Chưa kéo, chưa bấm phương án nào: cho thấy chỗ thiếu thật. Sau đó: số dư do API tính sẵn.
  const maVay = sang && (g > 0 || daBam) ? sang.p.kenh ?? (sang.p.loai === "vay" ? sang.id : null) : null;
  const sau = useMemo(() => !mp || (!g && !maVay) ? goc : ((maVay && mp.so_du_theo[maVay]) || mp.so_du).map((v) => v / 1e6), [mp, g, maVay, goc]);
  // Trục dọc lấy đủ mọi mức giãn và mọi khoản vay đang bày, để kéo hạn trả thì trục đứng yên.
  const mien = useMemo(() => {
    const ma = hang.map((h) => h.p.kenh ?? h.id), v = [goc, ...(kh.mo_phong_gian ?? []).flatMap((m) => [m.so_du, ...ma.map((k) => m.so_du_theo[k] ?? [])].map((d) => d.map((x) => x / 1e6)))].flatMap((d) => d.slice(0, soTuan));
    return [Math.min(...v), Math.max(...v)] as const;
  }, [kh, hang, goc, soTuan]);
  const paVay = kh.phuong_an.find((p) => p.ma === maVay), moTaBD = [g ? `giãn ${g} ngày` : "", paVay ? tenNgan(paVay) : ""].filter(Boolean).join(", ");
  useEffect(() => { nay(khuyen.current, 0.28); }, [chon?.id]);
  useEffect(() => { document.querySelector(".dat")?.classList.add("lan"); const x = setTimeout(() => document.querySelector(".dat")?.classList.remove("lan"), 1800); return () => clearTimeout(x); }, []);

  const deXuat = kh.de_xuat?.phuong_an ?? kn.phuong_an, khac = !!kh.de_xuat?.rm_chon_khac, hangDX = hang.find((h) => h.id === deXuat);
  const chonMa = (p: PhuongAn) => { doi({ chon: p.ma === deXuat ? undefined : p.ma }); datDaBam(true); datG(soNgayGian(p)); }, chonPA = (h: Hang) => chonMa(h.p);
  const ncc = nn ? goi(nn.nha_cung_cap) : "nhà cung cấp", nop = kn.nop_ho_so_cham_nhat;
  // Khách tự xoay được mấy ngày thì hạn nộp hồ sơ có thể sau hạn trả: phải nói rõ, kẻo nhìn như sai.
  const xoay = chon?.p.loai === "vay" && chon.p.han_can_tien && nn ? Math.max(0, cach(chon.p.han_can_tien, nn.han)) : 0;
  const theChap = kn.rui_ro.find((r) => /^Phải thế chấp/.test(r));
  type O = { nhan?: string; t: string; p: string; moc?: [string, string][]; nopVe?: { ve: string; nop?: string | null; kip: string; xoay: number }; di: "dam-phan" | "duyet" };
  // Dựng nội dung ô bên phải cho một trạng thái. Dùng cho trạng thái đang xem và để giữ sẵn chỗ cho các trạng thái khác.
  const taoO = (chon: Hang | null, khac: boolean, g: number, thu: boolean, hangThu: Hang | null, goiY?: string | null): O => {
  const gianChon = chon ? soNgayGian(chon.p) : 0, hanMoi = ngay(cong(bat, han + g));
  let L: O;
  if (khongNen) L = { t: "Không nên vay", p: `Hồ sơ có ${kh.co_nen_vay!.so_tin_hieu} cảnh báo rủi ro. Từ ${kh.co_nen_vay!.nguong} trở lên thì không nên vay thêm.`, di: kh.phuong_an.some((p) => laGian(p) && p.ap_dung_duoc) ? "dam-phan" : "duyet" };
  else if (thu) {
    const v = hangThu && kh.phuong_an.find((p) => p.ma === goiY);
    L = { nhan: "Đang thử", t: `Giãn ${g} ngày`, di: "dam-phan", moc: [[nn!.han, "Hạn trả hiện tại"], [cong(bat, han + g), "Hạn trả mới"]], p: goiY === KHONG_VAY ? "Hết thiếu tiền trước hạn mới, không cần vay." : v ? `${tenPA(v, kh)} kịp hạn ${hanMoi}.` : `Chưa phương án nào kịp hạn ${hanMoi}.` };
  } else if (chon?.p.loai === "vay") L = { nhan: khac ? "RM chọn" : "Đề xuất", t: chon.ten, di: "duyet", p: theChap ? `${theChap.replace(/^Phải/, "Cần")}.` : "", nopVe: { ve: chon.p.ngay_tien_ve!, nop, kip: chon.p.han_can_tien ?? nn!.han, xoay } };
  else if (chon) L = { nhan: khac ? "RM chọn" : "Đề xuất", t: tenPA(chon.p, kh), di: "dam-phan", p: `Cần ${ncc} đồng ý giãn.${chon.thieu ? ` Vẫn thiếu ${trieu(chon.thieu)}, bàn thêm vốn chủ.` : ""}`, moc: [[nn!.han, "Hạn trả hiện tại"], [chon.p.han_moi ?? cong(bat, han + gianChon), "Hạn trả mới"], ...(chon.p.loai === "ket_hop" ? [[chon.p.ngay_tien_ve!, "Tiền về sớm nhất, nếu nộp hôm nay"] as [string, string]] : [])] };
  else L = { t: "Chưa có phương án kịp hạn", p: `Hạn trả ${ngay(nn?.han ?? bat)}.`, di: "dam-phan" };
  return L;
  };
  const L = taoO(chon, khac, g, thu, hangThu, goiY);
  // Ô luôn cao bằng trạng thái dài nhất, nên kéo hạn trả hay đổi phương án thì cả màn không xô.
  const giuCho = khongNen ? [] : [
    ...(hang.length ? hang : [null]).map((h) => [taoO(h, !!h && h.id !== deXuat, 0, false, null), !!h && h.id !== deXuat] as const),
    ...[...new Map((kh.mo_phong_gian ?? []).map((m) => [m.goi_y, m])).values()].map((m) => [taoO(null, false, m.ngay, true, timHang(m.goi_y, m.ngay), m.goi_y), false] as const),
  ];
  const veO = (L: O, veDX: ReactNode) => <>
    {L.nhan && <span className={`the ${L.nhan === "Đề xuất" ? "xanh" : "vang"}`}>{L.nhan}</span>}
    <h2 className="td">{L.t}</h2>{L.p && <p>{L.p}</p>}{L.moc && <Moc m={L.moc} />}{L.nopVe && <NopVe {...L.nopVe} />}{veDX}</>;
  // Đổi phương án thì API trả lời khác, chỗ giữ sẵn có thể thấp đi: nhớ mức cao nhất đã thấy, tới khi đổi cỡ cửa sổ.
  const oGiu = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => { const e = oGiu.current; if (e) e.style.minHeight = `${e.offsetHeight}px`; }, [kh]);
  useEffect(() => { const bo = () => { if (oGiu.current) oGiu.current.style.minHeight = ""; }; addEventListener("resize", bo); return () => removeEventListener("resize", bo); }, []);
  const xemHet = <button type="button" className="lk" onClick={() => datMo("tatca")}><Icon n="bang" />Xem tất cả {kh.phuong_an.filter((p) => p.ap_dung_duoc).length} phương án</button>;

  return (
    <>
      <Canh className="m-ke" anSo phai={<KhachTiep />}>
        <div className="san" aria-busy={dang}>
          <section className="no o">
            <h1 className="sr-only">Kế hoạch {id}</h1>
            <div className="ai"><p>{kh.ho_so.nganh}</p>{thieu && <span className={`the ${conMoc <= HOM_NAY ? "do" : "xanh"}`}>{moc === nn!.han ? "Hạn" : "Thiếu từ"} {ngay(moc)}, còn {conMoc} ngày</span>}</div>
            {thieu ? <>
              <div className="thieu td">Thiếu <b><TraceValue ma="thieu_thuc_te" nhan="số tiền thiếu"><Chay v={t.thieu_thuc_te} f={so} /></TraceValue></b> triệu</div>
              <ThuChi kh={kh} />
              <p className="dem">{t.thieu_tu && t.thieu_den && <span>Từ <b>{ngay(t.thieu_tu)}</b> tới <b>{ngay(t.thieu_den)}</b></span>}<span>Cần thêm <b>{trieu(t.muc_dem)}</b> dự phòng</span></p>
            </> : <><div className="thieu td"><b className="du">Đủ tiền</b></div><p>Số dư dự báo 26 tuần không âm.</p></>}
          </section>
          <section className="bd">
            <header>
              <h2 className="td">Số dư dự báo {!moTaBD && <small>(triệu)</small>}</h2><p>{moTaBD}</p>
              <button type="button" className="thuchi" onClick={() => datMo("dong")}><Icon n="bang" />Thu chi</button>
              <label className="chontinh"><span className="sr-only">Tình huống</span><select value={query.tinh_huong ?? ""} onChange={(e) => doi({ tinh_huong: e.target.value || undefined })}>{TINH_HUONG.map(([m, n]) => <option key={m} value={m}>{n}</option>)}</select></label>
              <div className="tuan" role="group" aria-label="Khoảng thời gian">{[8, 26].map((n) => <button type="button" key={n} aria-pressed={soTuan === n} onClick={() => datTuan(n)}>{n} tuần</button>)}</div>
            </header>
            <BieuDo ref={bd} goc={goc} sau={sau} bat={t.tuan[0]!.tu} mien={mien} soTuan={Math.min(soTuan, goc.length)} han={han + g} khoan={nn ? { ten: goi(nn.nha_cung_cap), tien: `${so(nn.so_tien)} triệu` } : null} />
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
                {xemHet}<HonKhi kh={kh} />
              </Truc>}
            </Cuon>
            <section aria-label="Phương án đang chọn" ref={khuyen} className={`khuyen${khongNen ? " ko" : ""}`} aria-live="polite">
              <DongMuc />
              <div className="giu-cho" ref={oGiu}>
                {giuCho.map(([o, dx], i) => <div key={i} className="cho" aria-hidden="true">{veO(o, dx && hangDX && <span className="lk">Về đề xuất: {hangDX.ten}</span>)}</div>)}
                <div>{veO(L, khac && !thu && hangDX && <button type="button" className="lk" onClick={() => chonPA(hangDX)}>Về đề xuất: {hangDX.ten}</button>)}</div>
              </div>
              <div className="nhomnut">{thu ? <button type="button" className="nut toi" onClick={() => datG(0)}>Bỏ thử</button> : <button type="button" className="nut toi" onClick={() => datMo("visao")}>Cơ sở tính</button>}
                <Link className="nut chinh" viewTransition to={`/ho-so/${id}/${L.di}${search}`}>{L.di === "duyet" ? <><Icon n="duyet" />Sang duyệt</> : <><Icon n="dam" />Xin giãn</>}</Link></div>
            </section>
          </div>
        )}
      </section>
      <PhanTichHoSo kh={kh} id={id} mo={mo} datMo={datMo} query={query} doi={doi} dang={dang} onChon={chonMa} />
    </>
  );
}

/** Nộp hôm nay thì bao giờ có tiền, trễ nhất nộp ngày nào còn kịp. Tách hai dòng để không đọc nhầm thành một chuỗi ngày. */
function NopVe({ ve, nop, kip, xoay }: { ve: string; nop?: string | null; kip: string; xoay: number }) {
  return (
    <table className="nopve"><thead><tr><th scope="col">Nộp hồ sơ</th><td /><th scope="col">Tiền về</th></tr></thead><tbody>
      <tr><td>Hôm nay</td><td><Icon n="toi" /></td><td className="td">{ngay(ve)}</td></tr>
      {nop && <tr><td>Muộn nhất <b className="td">{ngay(nop)}</b></td><td><Icon n="toi" /></td><td className="td"><mark>{ngay(kip)}</mark></td></tr>}
    </tbody>{nop && <caption>{xoay ? `${ngay(kip)} là hạn trả cộng ${xoay} ngày khách tự xoay` : `${ngay(kip)} là hạn trả nhà cung cấp`}</caption>}</table>
  );
}

/** Đề phải trả lời: khi nào gói VPBank gần nhất tốt hơn cách đang đề xuất. */
function HonKhi({ kh }: { kh: KeHoach }) {
  const v = kh.vpbank_gan_nhat;
  if (!v?.tot_hon_khi || v.chi_tham_khao || v.dieu_kien_chan) return null;
  const khi = [(v.som_hon_ngay ?? 0) > 0 && `cần tiền sớm hơn ${v.som_hon_ngay} ngày`, /Không phải thế chấp/.test(v.tot_hon_khi) && "khách không muốn thế chấp"].filter(Boolean).join(" hoặc "), c = v.chenh_chi_phi ?? 0;
  return khi && <p className="honkhi"><Icon n="nha" /><span>Chọn <b>VPBank</b> khi {khi}{c ? `; phí ${c > 0 ? "cao" : "thấp"} hơn ${trieu(Math.abs(c))}` : ""}.</span></p>;
}

/** Hai thanh cùng tỷ lệ cho tuần thấp nhất: có bao nhiêu, phải chi bao nhiêu, hụt chỗ nào. */
function ThuChi({ kh }: { kh: KeHoach }) {
  const t = kh.phan_tich, i = kh.dong_tien.tuan_thap_nhat - 1, w = t.tuan[i], nn = t.nguyen_nhan!;
  if (!w) return null;
  const co = w.chi + w.so_du, coNN = nn.han >= w.tu && nn.han <= w.den && nn.so_tien <= w.chi;
  if (co <= 0) return null;
  return (
    <div className="so2" role="img" aria-label={`Tuần ${ngay(w.tu)} có ${trieu(co)}, phải chi ${trieu(w.chi)}${coNN ? `, trong đó trả ${goi(nn.nha_cung_cap)} ${trieu(nn.so_tien)}` : ""}`}>
      <div><span>Có</span><u><i className="co1" style={{ flex: co, ...tt(0) }}><span>Tuần {ngay(w.tu)}</span></i><i className="hut" style={{ flex: -w.so_du }} /></u><b>{so(co)}</b></div>
      <div><span>Phải chi</span><u>{coNN && <i className="ncc" style={{ flex: nn.so_tien, ...tt(1) }}><span>{hoa(goi(nn.nha_cung_cap))}</span><span>{so(nn.so_tien)}</span></i>}{(!coNN || nn.so_tien < w.chi) && <i className="khac" style={{ flex: coNN ? w.chi - nn.so_tien : w.chi, ...tt(2) }}><span>Khác</span></i>}</u><b>{so(w.chi)}</b></div>
    </div>
  );
}

/** Ba ô nhỏ. Có vấn đề thì mở đủ chi tiết, không thì thu thành một dòng; bấm vào vẫn xem được. */
function BaO({ kh, datMo }: { kh: KeHoach; datMo: (h: TenHop) => void }) {
  const cb = kh.chuan_bi_ho_so, thieu = kh.giay_thieu.length, tong = Math.max(cb.khach_dua.length + cb.ngan_hang_tu_lay.length, thieu);
  const th = kh.co_nen_vay?.tin_hieu ?? [], bat = th.filter((x) => x.on), lech = kh.canh_bao_lech.length, no = kh.canh_bao_no_goc.du_no;
  const O = (p: { i: number; h: TenHop; n: TenIcon; t: string; s: React.ReactNode; c?: string; k?: React.ReactNode }) => (
    <button type="button" className={`o vao${p.c ? "" : " thu"}`} style={tt(p.i)} onClick={() => datMo(p.h)}><span className="dau"><Icon n={p.n} />{p.t}<b className="td">{p.s}</b></span>{p.c && <>{p.k}<span className="chu">{p.c}</span></>}</button>);
  return (
    <div className="phu3">
      {O({ i: 2, h: "giay", n: "giay", t: "Giấy tờ", s: thieu ? `Thiếu ${thieu}` : tong ? "Đủ" : "Không cần", c: thieu ? kh.giay_thieu.map((g) => g.ten.replace(" quý gần nhất", "")).join(", ") : undefined,
        k: <span className="xap" aria-hidden="true">{Array.from({ length: tong }, (_, i) => i < tong - thieu ? <i key={i}><Icon n="duyet" /></i> : <i key={i} className="thieu1" />)}</span> })}
      {O({ i: 3, h: "canh", n: "canh", t: "Cảnh báo", s: bat.length ? `${bat.length}/${th.length}` : lech ? String(lech) : "Không có", c: lech ? "Số liệu không khớp" : bat[0] && thayMa(bat[0].name),
        k: bat.length > 0 && <span className="den" aria-hidden="true">{[...th].sort((a, b) => Number(b.on) - Number(a.on)).map((x) => <i key={x.code} className={x.on ? "do1" : ""} />)}</span> })}
      {O({ i: 4, h: "no", n: "no", t: "Nợ cũ", s: no ? <>{so(no)} <small>triệu</small></> : "Không có", c: no ? "Chưa có lịch trả gốc" : undefined })}
    </div>
  );
}
