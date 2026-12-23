import { useRef, useState, type KeyboardEvent, type ReactNode } from "react";
import type { KeHoach, KeHoachQuery, PhuongAn, SanPhamKetQua, TinHieu, TuanPhanTich } from "../../api/types";
import { BangNguon, Chay, Hop, tt } from "../../components/chung";
import { Icon } from "../../components/Icon";
import { TraceValue } from "../../components/TraceValue";
import { cach, cong, goi, hoa, ngay, ngayDu, pt, so, soHD, tachNguon, tenPA, thayMa, trieu } from "../../lib/dinh-dang";

/** Lớp "vì sao" nằm dưới màn Kế hoạch. Bấm con số nào ở màn chính thì mở đúng mục giải thích con số đó. */
export type TenHop = "visao" | "dong" | "no" | "canh" | "tatca" | "goi" | "giay" | null;
type Muc = Exclude<TenHop, "no" | null>;
const MUC: [Muc, string][] = [["visao", "Cơ sở tính"], ["dong", "Dòng tiền"], ["canh", "Rủi ro"], ["tatca", "Phương án"], ["goi", "Gói vay"], ["giay", "Giấy tờ"]];
interface Props { kh: KeHoach; id: string; mo: TenHop; datMo: (h: TenHop) => void; query: KeHoachQuery; doi: (q: KeHoachQuery) => void; dang: boolean; onChon: (p: PhuongAn) => void }

const DS = ({ t, l }: { t: string; l: string[] }) => l.length ? <section><h3>{t}</h3><ul>{l.map((x) => <li key={x}>{x}</li>)}</ul></section> : null;

export function PhanTichHoSo(p: Props) {
  const { kh, id, mo, datMo } = p, muc: Muc | null = mo === "no" ? "dong" : mo, thieu = kh.phan_tich.thieu_thuc_te > 0;
  const co = MUC.filter(([m]) => thieu || (m !== "visao" && m !== "tatca"));
  return (
    <Hop rong mo={!!mo} tieuDe={`Phân tích ${id}`} onDong={() => datMo(null)}
      dau={<div className="pt-muc" role="tablist" aria-label="Phần phân tích">{co.map(([m, t]) => <button type="button" role="tab" key={m} aria-selected={muc === m} onClick={() => datMo(m)}>{t}</button>)}</div>}>
      {mo && <div className="pt" key={muc} role="tabpanel">{muc === "visao" ? <CoSo {...p} /> : muc === "dong" ? <DongTien kh={kh} vao={mo === "no" ? "no" : undefined} /> : muc === "canh" ? <RuiRo kh={kh} /> : muc === "tatca" ? <TatCa {...p} /> : muc === "goi" ? <GoiVay kh={kh} /> : <GiayTo {...p} />}</div>}
    </Hop>
  );
}

/** Vì sao web đề xuất cách này, lấy gì trả nợ, và khác luật tham chiếu ở đâu. */
function CoSo({ kh }: Props) {
  const kn = kh.khuyen_nghi, t = (l: string[]) => l.map((x) => thayMa(x, kh));
  const khac = (kh.so_voi_tham_chieu ?? []).filter((d) => d.reference !== d.xoay_kip);
  return <>
    <div className="pt-hai"><DS t="Lý do" l={t(kn.ly_do.filter((x) => !kn.nguon_tra.length || !tachNguon(x)))} />
      {kn.nguon_tra.length > 0 ? <section><h3>Nguồn trả nợ</h3><BangNguon dong={kn.nguon_tra.map((n) => [`Hóa đơn ${soHD(n.ma)}`, ngay(n.ngay), trieu(n.so_tien)])} />{kn.ngay_tra && <p className="nho">Cần tiền từ {ngayDu(kn.ngay!)}, dự kiến trả hết {ngayDu(kn.ngay_tra)}.</p>}</section> : <DS t="Lợi ích" l={t(kn.loi_ich)} />}
    </div>
    {kn.dieu_kien && <p className="luuy">{thayMa(kn.dieu_kien, kh)} {kn.neu_khong && thayMa(kn.neu_khong, kh)}</p>}
    <div className="pt-hai"><DS t="Rủi ro" l={t(kn.rui_ro)} />{kn.nguon_tra.length > 0 && <DS t="Lợi ích" l={t(kn.loi_ich)} />}</div>
    {khac.length > 0 && <section><h3>Khác cách tính mẫu ở đâu</h3><div className="bang"><table className="pt-khac"><thead><tr><th /><th>Cách tính mẫu</th><th>Cypabos</th><th>Vì sao</th></tr></thead>
      <tbody>{khac.map((d) => <tr key={d.item}><th scope="row">{d.item}</th><td>{thayMa(d.reference)}</td><td><b>{thayMa(d.xoay_kip)}</b>{!!d.delta_vnd && <small>đỡ {trieu(d.delta_vnd)}</small>}</td><td className="rr">{thayMa(d.why)}</td></tr>)}</tbody></table></div></section>}
    <DS t="Giả định" l={t(kh.phan_tich.gia_dinh)} />
  </>;
}

type Nhom = "thu" | "tra" | "chi" | "no";
const LOAI_CHI: Record<string, string> = { luong: "Lương", mat_bang: "Mặt bằng", dien_nuoc: "Điện nước", van_hanh: "Vận hành", lai_vay: "Lãi vay" };

/** Tiền vào và ra từng tuần. Bấm một tuần thì thấy tuần đó phải trả ai, ai sẽ trả mình. */
function DongTien({ kh, vao }: { kh: KeHoach; vao?: Nhom }) {
  const t = kh.phan_tich, W = t.tuan, [i, dat] = useState(kh.dong_tien.tuan_thap_nhat - 1), [n, datN] = useState<Nhom>(vao ?? "thu"), r = useRef<HTMLDivElement>(null);
  const w = W[i]!, dinh = Math.max(...W.flatMap((x) => [x.thu, x.chi]), 1), nn = t.nguyen_nhan;
  const phim = (e: KeyboardEvent) => {
    const j = { ArrowRight: i + 1, ArrowLeft: i - 1, Home: 0, End: W.length - 1 }[e.key];
    if (j === undefined || !W[j]) return;
    e.preventDefault(); dat(j); r.current?.querySelectorAll<HTMLElement>("button")[j]?.focus();
  };
  const NHOM: [Nhom, string, number, string][] = [["thu", "Phải thu", t.phai_thu, `${t.khoan_phai_thu.length} hóa đơn`], ["tra", "Phải trả", t.phai_tra, `${t.khoan_phai_tra.length} hóa đơn`], ["chi", "Chi định kỳ", t.chi_dinh_ky_thang, "mỗi tháng"], ["no", "Hạn mức còn trống", t.han_muc_con, t.du_no ? `nợ cũ ${trieu(t.du_no)}` : "không có nợ cũ"]];
  const tre = (d: number) => d > 0 ? <span className="the do">trễ {d} ngày</span> : <span className="the xanh">đúng hạn</span>;
  return <>
    <div className="pt-dong">
      <section aria-label="Tiền vào và ra 26 tuần"><div className="pt-chu"><span><i className="thu" />Tiền vào</span><span><i className="chi" />Tiền ra</span><span><i className="am" />Tuần thiếu tiền</span></div>
        <div className="pt-cot" ref={r} role="group" aria-label="Chọn tuần" onKeyDown={phim}>{W.map((x, j) => (
          <button type="button" key={x.tu} tabIndex={j === i ? 0 : -1} aria-pressed={j === i} className={x.am ? "am" : ""} style={tt(j)} aria-label={`Tuần ${ngay(x.tu)}: vào ${trieu(x.thu)}, ra ${trieu(x.chi)}, cuối tuần ${trieu(x.so_du)}`} onClick={() => dat(j)}>
            <i className="thu" style={{ height: `${(x.thu / dinh) * 100}%` }} /><i className="chi" style={{ height: `${(x.chi / dinh) * 100}%` }} />
            {(j === 0 || x.tu.slice(5, 7) !== W[j - 1]!.tu.slice(5, 7)) && <span>{j === 0 ? ngay(x.tu) : `Tháng ${Number(x.tu.slice(5, 7))}`}</span>}
          </button>))}</div>
      </section>
      <TrongTuan kh={kh} w={w} />
    </div>
    {nn && <section><h3>Vì sao thiếu</h3><ul className="pt-visao"><li>Trả {goi(nn.nha_cung_cap)} <b>{trieu(nn.so_tien)}</b>, hạn {ngay(nn.han)}</li>{t.nguyen_nhan_khac.map((x) => <li key={x}>{thayMa(x)}</li>)}</ul></section>}
    <div className="pt-nhom" role="group" aria-label="Các khoản">{NHOM.map(([m, ten, v, phu]) => <button type="button" key={m} aria-pressed={n === m} onClick={() => datN(m)}><span>{ten}</span><b className="td">{so(v)} <small>triệu</small></b><small>{phu}</small></button>)}</div>
    <div className="pt-ds" key={n}>
      {n === "thu" ? <Bang dau={["Khách", "Hóa đơn", "Hạn", "Dự kiến về", "", "Số tiền"]} ma={t.ma_phep_tinh?.phai_thu} tong={t.phai_thu} nhan="tổng phải thu"
        dong={[...t.khoan_phai_thu].sort((a, b) => a.ngay_du_kien.localeCompare(b.ngay_du_kien)).map((x) => [hoa(goi(x.khach)), soHD(x.ma), ngay(x.han_hop_dong), ngay(x.ngay_du_kien), tre(cach(x.ngay_du_kien, x.han_hop_dong)), so(x.so_tien)])} />
        : n === "tra" ? <Bang dau={["Nhà cung cấp", "Hóa đơn", "Hạn trả", "Căn cứ", "Số tiền"]} ma={t.ma_phep_tinh?.phai_tra} tong={t.phai_tra} nhan="tổng phải trả" dong={t.khoan_phai_tra.map((x) => [hoa(goi(x.nha_cung_cap)), soHD(x.ma), ngay(x.han), x.nhan_tin_cay, so(x.so_tien)])} />
        : n === "chi" ? <Bang dau={["Khoản", "Ngày chi", "Căn cứ", "Mỗi tháng"]} ma={t.ma_phep_tinh?.chi_dinh_ky_thang} tong={t.chi_dinh_ky_thang} nhan="chi định kỳ" dong={t.chi_dinh_ky.map((x) => [LOAI_CHI[x.loai] ?? hoa(x.loai.replaceAll("_", " ")), `Ngày ${x.ngay_trong_thang}`, x.nhan_tin_cay, so(x.so_tien_thang)])} />
        : <NoCu kh={kh} />}
    </div>
  </>;
}

/** Các khoản có ngày rơi vào tuần đang chọn. Chỉ liệt kê, không cộng: tổng của tuần do lõi tính. */
function TrongTuan({ kh, w }: { kh: KeHoach; w: TuanPhanTich }) {
  const t = kh.phan_tich, trong = (d: string) => d >= w.tu && d <= w.den;
  const ds: [string, string, number, boolean][] = [
    ...t.khoan_phai_tra.filter((x) => trong(x.han)).map((x): [string, string, number, boolean] => [x.han, `Trả ${goi(x.nha_cung_cap)}`, x.so_tien, false]),
    ...t.khoan_phai_thu.filter((x) => trong(x.ngay_du_kien)).map((x): [string, string, number, boolean] => [x.ngay_du_kien, `${hoa(goi(x.khach))} trả`, x.so_tien, true]),
    ...Array.from({ length: 7 }, (_, d) => cong(w.tu, d)).filter(trong).flatMap((d) => t.chi_dinh_ky.filter((x) => x.ngay_trong_thang === Number(d.slice(8, 10))).map((x): [string, string, number, boolean] => [d, LOAI_CHI[x.loai] ?? x.loai, x.so_tien_thang, false])),
  ].sort((a, b) => b[2] - a[2]);
  return (
    <section className="pt-tuan" aria-live="polite"><h3 className="td">Tuần {ngay(w.tu)} tới {ngay(w.den)}</h3>
      <dl><div><dt>Vào</dt><dd className="td"><Chay v={w.thu} f={so} /></dd></div><div><dt>Ra</dt><dd className="td"><Chay v={w.chi} f={so} /></dd></div><div className={w.am ? "do" : "xanh"}><dt>Cuối tuần</dt><dd className="td"><Chay v={w.so_du} f={so} /></dd></div></dl>
      {ds.length ? <ul key={w.tu}>{ds.slice(0, 5).map(([d, ten, v, thu], j) => <li key={d + ten + v} style={tt(j)}><span>{ngay(d)}</span><span>{ten}</span><b className={thu ? "thu" : ""}>{thu ? "+" : "−"}{so(v)}</b></li>)}</ul> : <p className="nho">Không có hóa đơn nào đến hạn trong tuần.</p>}
    </section>
  );
}

const Bang = ({ dau, dong, ma, tong, nhan }: { dau: string[]; dong: ReactNode[][]; ma?: string; tong: number; nhan: string }) => (
  <div className="bang"><table className="pt-so"><thead><tr>{dau.map((d, i) => <th key={i}>{d}</th>)}</tr></thead>
    <tbody>{dong.map((h, i) => <tr key={i}>{h.map((c, j) => j ? <td key={j}>{c}</td> : <th key={j} scope="row">{c}</th>)}</tr>)}</tbody>
    <tfoot><tr><th scope="row" colSpan={dau.length - 1}>Tổng</th><td><TraceValue ma={ma} nhan={nhan}>{trieu(tong)}</TraceValue></td></tr></tfoot></table></div>
);

function NoCu({ kh }: { kh: KeHoach }) {
  const t = kh.phan_tich, g = kh.canh_bao_no_goc;
  if (!t.du_no && !t.han_muc_tong) return <p>Khách chưa có hạn mức và không có nợ cũ.</p>;
  return <>
    <div className="pt-muc1" role="img" aria-label={`Hạn mức ${trieu(t.han_muc_tong)}, đang nợ ${trieu(t.du_no)}, còn trống ${trieu(t.han_muc_con)}`}><i style={{ flex: Math.max(t.du_no, 1) }}><span>Đang nợ {trieu(t.du_no)}</span></i><u style={{ flex: Math.max(t.han_muc_con, t.han_muc_tong * 0.02) }} /></div>
    <dl className="o2"><div><dt>Tổng hạn mức</dt><dd><TraceValue ma={t.ma_phep_tinh?.han_muc_tong} nhan="tổng hạn mức">{trieu(t.han_muc_tong)}</TraceValue></dd></div><div><dt>Còn trống</dt><dd><TraceValue ma={t.ma_phep_tinh?.han_muc_con} nhan="hạn mức còn trống">{trieu(t.han_muc_con)}</TraceValue></dd></div>{!!g.lai_trong_du_bao_thang && <div><dt>Lãi mỗi tháng, đã tính</dt><dd><TraceValue ma={g.ma_phep_tinh?.lai_trong_du_bao_thang} nhan="lãi mỗi tháng">{trieu(g.lai_trong_du_bao_thang)}</TraceValue></dd></div>}</dl>
    {g.du_no > 0 && <p className="luuy"><b>Hỏi khách.</b> {thayMa(g.cau_hoi)}</p>}
  </>;
}

/** Năm tín hiệu của câu "có nên vay không". Tín hiệu nào có hai số thì vẽ hai số cạnh nhau. */
function RuiRo({ kh }: { kh: KeHoach }) {
  const th = kh.co_nen_vay;
  return <>
    {th && <>
      <div className="pt-ketluan"><span className="den" aria-hidden="true">{[...th.tin_hieu].sort((a, b) => Number(b.on) - Number(a.on)).map((x) => <i key={x.code} className={x.on ? "do1" : ""} />)}</span><p><b className="td">{th.so_tin_hieu} trên {th.tin_hieu.length} cảnh báo rủi ro</b> Từ {th.nguong} cảnh báo trở lên thì không nên vay.</p></div>
      <ul className="pt-hieu">{th.tin_hieu.map((x, i) => <li key={x.code} className={x.on ? "bat" : ""} style={tt(i)}><h3><Icon n={x.on ? "canh" : "duyet"} />{thayMa(x.name)}<span className="sr-only">{x.on ? ", có cảnh báo" : ", không có"}</span></h3><SoSanh x={x} /></li>)}</ul></>}
    {kh.canh_bao_lech.length > 0 && <section><h3>Số liệu không khớp</h3><ul>{kh.canh_bao_lech.map((c) => <li key={c.noi_dung}>{thayMa(c.noi_dung)}: <b>{trieu(c.so_a)}</b> so với <b>{trieu(c.so_b)}</b></li>)}</ul></section>}
  </>;
}
function SoSanh({ x }: { x: TinHieu }) {
  const e = x.evidence as Record<string, number | string | null>, s = (k: string) => typeof e[k] === "number" ? e[k] as number : 0;
  const h: [string, number, string][] | null = x.code === "icr_duoi_1" ? [["Lời hoạt động 12 tháng", s("ebitda_12m"), trieu(s("ebitda_12m"))], ["Lãi đã trả 12 tháng", s("lai_12m"), trieu(s("lai_12m"))]]
    : x.code === "lo_co_cau" ? [["Biên lợi nhuận gộp", s("bien_gop"), pt(s("bien_gop") * 100, 1)], ["Chi phí vận hành", s("chi_phi_van_hanh_tren_doanh_thu"), pt(s("chi_phi_van_hanh_tren_doanh_thu") * 100, 1)]] : null;
  if (x.code === "cic_hoac_qua_han") return <p className="pt-cic"><span aria-hidden="true">{[1, 2, 3, 4, 5].map((n) => <i key={n} className={n === s("nhom_no_cic") ? "o1" : ""}>{n}</i>)}</span>{thayMa(x.detail)}</p>;
  if (!h) return <p>{thayMa(x.detail)}</p>;
  const dinh = Math.max(...h.map((y) => Math.abs(y[1])), 1e-9);
  return <div className="pt-so2">{h.map(([ten, v, chu], i) => <div key={ten}><span>{ten}</span><u><i className={v < 0 || (i === 0 && x.on) ? "do1" : i ? "xam1" : ""} style={{ width: `${Math.max(2, (Math.abs(v) / dinh) * 100)}%` }} /></u><b>{chu}</b></div>)}</div>;
}

function TatCa({ kh, onChon, datMo, dang }: Props) {
  const kn = kh.khuyen_nghi, v = kh.vpbank_gan_nhat, khongNen = kh.co_nen_vay?.ket_luan === "khong_nen_vay";
  const A = v && kh.phuong_an.find((p) => p.ma === v.so_voi), B = v && kh.phuong_an.find((p) => p.ma === v.ma), nhac = kh.phuong_an.find((p) => p.cac_hoa_don?.length);
  // Cùng luật với lõi (recommend.pick): áp dụng được, kịp hạn, và cổng "không nên vay" chưa đóng.
  const chonDuoc = (p: PhuongAn) => p.kip_han && (p.loai !== "khong_vay" ? !khongNen : p.ma === "gian_no");
  return <>
    <div className="bang" tabIndex={0} role="region" aria-label="Bảng so sánh"><table>
      <thead><tr><th>Phương án</th><th>Lời dự kiến</th><th>Phí</th><th>Số tiền</th><th>Tiền về</th><th>Bù được</th><th>Kỳ hạn</th><th>Tài sản bảo đảm</th><th>Rủi ro</th></tr></thead>
      <tbody>{kh.phuong_an.filter((p) => p.ap_dung_duoc).map((p) => (
        <tr key={p.ma} className={p.ma === kn.phuong_an ? "chon" : ""}>
          <th scope="row">{tenPA(p, kh)}{p.loai === "vay" && <small>{p.ten}</small>}
            {p.ma === kn.phuong_an ? <span className="the xanh">Đang chọn</span> : chonDuoc(p) && <button type="button" className="lk" disabled={dang} onClick={() => { onChon(p); datMo(null); }}>Chọn cách này</button>}</th>
          <td><b>{p.loi_rong == null ? "Chưa tính được" : trieu(p.loi_rong)}</b></td><td>{p.ma_phep_tinh.tong_chi_phi ? <TraceValue ma={p.ma_phep_tinh.tong_chi_phi} nhan={`phí ${p.ten}`}>{trieu(p.tong_chi_phi)}</TraceValue> : trieu(p.tong_chi_phi)}</td><td>{trieu(p.so_tien)}</td>
          <td>{p.ngay_tien_ve && p.loai !== "khong_vay" ? ngay(p.ngay_tien_ve) : p.ngay_tien_ve ? `hạn ${ngay(p.ngay_tien_ve)}` : "Không có"}<span className={`the ${p.kip_han ? "xanh" : "do"}`}>{p.kip_han ? "Kịp" : "Trễ"}</span></td>
          <td>{p.ty_le_phu_pct === undefined ? "Chưa có" : pt(p.ty_le_phu_pct)}{!!p.con_thieu && <small>còn thiếu {so(p.con_thieu)}</small>}</td><td>{p.ky_han_ngay ? `${p.ky_han_ngay} ngày` : "Không có"}</td><td className="pt-ts">{hoa(p.tai_san ?? "Không có")}</td><td className="rr">{p.rui_ro.map((x) => thayMa(x, kh)).join(". ")}</td>
        </tr>))}</tbody>
    </table></div>
    {v?.tot_hon_khi && <section className="luuy">{A && B && A.ma !== B.ma && <div className="pt-vpb"><h3>{v.chi_tham_khao ? "Gói VPBank gần nhất, chỉ tham khảo" : "Gói VPBank gần nhất"}</h3><dl>{([["", tenPA(A, kh), tenPA(B, kh)], ["Phí", trieu(A.tong_chi_phi), trieu(B.tong_chi_phi)], ["Tiền về", A.ngay_tien_ve ? ngay(A.ngay_tien_ve) : "Không có", B.ngay_tien_ve ? ngay(B.ngay_tien_ve) : "Không có"], ["Tài sản", hoa(A.tai_san), hoa(B.tai_san)]] as const).map(([ten, a, b]) => <div key={ten}><dt>{ten}</dt><dd>{a}</dd><dd>{b}</dd></div>)}</dl></div>}
      <h3>Khi nào nên chọn VPBank</h3><ul>{(v.tot_hon_khi_ds?.length ? v.tot_hon_khi_ds : [v.tot_hon_khi]).map((x) => <li key={x}>{thayMa(x, kh)}</li>)}</ul></section>}
    {nhac && <section><h3>Khách cần nhắc trả đúng hạn</h3><div className="bang"><table className="pt-so"><thead><tr><th>Khách</th><th>Hóa đơn</th><th>Hạn</th><th>Dự kiến về</th><th>Số tiền</th></tr></thead><tbody>{nhac.cac_hoa_don!.map((x) => <tr key={x.ma}><th scope="row">{hoa(goi(x.khach))}</th><td>{soHD(x.ma)}</td><td>{ngay(x.han_hop_dong)}</td><td>{ngay(x.ngay_du_kien)}</td><td>{so(x.so_tien)}</td></tr>)}</tbody></table></div></section>}
    <DS t="Không áp dụng được" l={kh.phuong_an.filter((p) => !p.ap_dung_duoc).map((p) => `${p.ten}: ${thayMa(p.ly_do_khong_ap_dung ?? "Không áp dụng được", kh)}`)} />
  </>;
}

const DIEU_KIEN = ["Phạm vi tư vấn", "Nợ xấu, quá hạn", "Thời gian hoạt động", "Doanh thu", "Ngành", "Hóa đơn điện tử, ngân hàng chính", "Chương trình chuỗi", "Tài sản bảo đảm", "Nguồn tài trợ", "Vay tuần hoàn"];
const vuong = (s: SanPhamKetQua) => {
  const e = s.evidence as Record<string, number>;
  return s.code === "c4_revenue" ? `${s.reason}: ${trieu(e.doanh_thu!)}, cần từ ${trieu(e.toi_thieu!)}` : s.code === "c3_age" ? `${s.reason}: ${Math.floor(Number(e.so_thang))} tháng, cần từ ${Math.floor(Number(e.toi_thieu_thang))}` : thayMa(s.reason);
};
/** Mười điều kiện của đề cho từng gói. Lõi dừng ở điều kiện vướng đầu tiên, nên các ô sau đó là chưa xét. */
function GoiVay({ kh }: { kh: KeHoach }) {
  const ds = [...kh.san_pham].sort((a, b) => Number(b.eligible) - Number(a.eligible) || (b.condition ?? 0) - (a.condition ?? 0)), dat = ds.filter((s) => s.eligible).length, [m, datM] = useState(0);
  return <>
    <p><b>{dat} trên {ds.length} gói</b> đạt đủ 10 điều kiện hồ sơ. Đây chưa phải kết quả thẩm định.</p>
    <div className="pt-dk" role="group" aria-label="Mười điều kiện">{DIEU_KIEN.map((t, i) => <button type="button" key={t} aria-pressed={m === i + 1} onClick={() => datM(m === i + 1 ? 0 : i + 1)}><i>{i + 1}</i>{t}</button>)}</div>
    <ul className="pt-goi">{ds.map((s, i) => {
      const c = s.condition ?? 11, xet = (n: number) => n < c && !(s.code === "c9_marketplace" && n > 1);
      return <li key={s.product} className={`${s.eligible ? "dat" : ""}${m && s.condition !== m ? " lui" : ""}`} style={tt(Math.min(i, 14))}><b>{(s.ten ?? s.product).replace("(tổ chức giả lập))", ", giả lập)").replace(" ,", ",")}</b><span className="pip" role="img" aria-label={s.eligible ? "Đạt cả 10 điều kiện" : `Vướng điều kiện ${s.condition}`}>{DIEU_KIEN.map((t, j) => <i key={t} title={`${j + 1}. ${t}`} className={j + 1 === c ? "vuong" : xet(j + 1) ? "qua" : ""} />)}</span><span>{s.eligible ? "Đủ điều kiện hồ sơ" : vuong(s)}</span></li>;
    })}</ul>
  </>;
}

function GiayTo({ kh, query, doi, dang }: Props) {
  const cb = kh.chuan_bi_ho_so, kn = kh.khuyen_nghi, pa = kh.phuong_an.find((p) => p.ma === kn.phuong_an), kenh = kh.dong_ho_han?.kenh.find((k) => k.product === (pa?.kenh ?? pa?.ma));
  const dem = Object.values(kh.dong_ho_han?.tom_tat ?? {});
  return <>
    {cb.muc_dich && <p>{thayMa(cb.muc_dich)}</p>}
    <div className="pt-hai">
      {kh.giay_thieu.length > 0 && <section><h3>Còn thiếu {kh.giay_thieu.length} giấy, khách cần mấy ngày</h3>
        {kh.giay_thieu.map((g) => <SoNgay key={g.ma} ten={g.ten} n={query.giay?.[g.ma] ?? 2} dat={(n) => doi({ giay: { ...query.giay, [g.ma]: n } })} />)}
        <p className="nho" role="status">{dang ? "Đang tính lại" : pa && kenh ? `${tenPA(pa, kh)}: nộp hôm nay thì tiền về ${ngay(kenh.arrival_if_submit_today)}${cb.bat_dau_cham_nhat ? `, bắt đầu gom giấy trễ nhất ${ngay(cb.bat_dau_cham_nhat)}` : ""}.` : "Ngày tiền về tính theo số ngày này."}</p></section>}
      {dem.length > 0 && dem.some((d) => /tiền về|trễ/.test(d.cau)) && <section><h3>Tiền về ngày nào, theo ba cách đếm</h3><ul className="pt-dem">{dem.map((d) => <li key={d.cach_dem}><b>{d.cach_dem.replace(/, như luật tham chiếu BTC/, ", theo đề")}</b>{thayMa(d.cau.replace(/ \([^()]*\)\.$/, "."), kh)}</li>)}</ul></section>}
    </div>
    <div className="pt-hai"><DS t="Khách đưa" l={cb.khach_dua} /><DS t="Ngân hàng tự lấy" l={cb.ngan_hang_tu_lay} /></div>
    {cb.dieu_kien_kem && <p className="luuy">{thayMa(cb.dieu_kien_kem, kh)}</p>}
  </>;
}

function SoNgay({ ten, n, dat }: { ten: string; n: number; dat: (n: number) => void }) {
  const [v, datV] = useState(n);
  const doi = (x: number) => { const y = Math.max(0, Math.min(30, x)); datV(y); dat(y); };
  return (
    <div className="songay" role="group" aria-label={ten}><span>{ten}</span>
      <div className="buoc"><button type="button" aria-label={`Bớt 1 ngày cho ${ten}`} disabled={!v} onClick={() => doi(v - 1)}><Icon n="tru" /></button><output className="td">{v} ngày</output><button type="button" aria-label={`Thêm 1 ngày cho ${ten}`} disabled={v === 30} onClick={() => doi(v + 1)}><Icon n="cong" /></button></div>
    </div>
  );
}
