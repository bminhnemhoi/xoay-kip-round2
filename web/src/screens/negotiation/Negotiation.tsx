import { useEffect, useRef, useState, type CSSProperties, type FormEvent, type ReactNode } from "react";
import { Link, useLocation } from "react-router";
import { api, ApiError } from "../../api/client";
import type { BoDoc, DocTinResult, HanhDongDamPhan, KeHoach, LoaiTraLoi, LoiHuaResult, NhapLoiHuaBody } from "../../api/types";
import { Canh, KhachTiep } from "../../app/Canh";
import type { BoHoSo } from "../../app/HoSo";
import { Cuon, DongMuc, Hop, Moc, tt } from "../../components/chung";
import { Icon } from "../../components/Icon";
import { TraceValue } from "../../components/TraceValue";
import { cach, cong, goi, hoa, HOM_NAY, ngay, pt, so, tenNgan, tenPA, thayMa, trieu } from "../../lib/dinh-dang";
import { MAU, nay, noTu } from "../../lib/hat";
import { useDanhSach } from "../../lib/tai";

const BO_DOC: Record<BoDoc, string> = { luat: "Đọc theo luật", local: "AI trên máy", api: "AI qua API", nhap_tay: "RM nhập tay" };
const LOAI: Record<LoaiTraLoi, string> = { dong_y: "Đồng ý", dong_y_co_dieu_kien: "Đồng ý có điều kiện", tu_choi: "Từ chối", hoi_lai: "Chưa rõ" };
const VIEC: Record<HanhDongDamPhan, string> = {
  nhan: "Trong mức chấp nhận", tra_gia: "Vượt giá trần", tu_choi_va_vay: "Nhà cung cấp từ chối", chua_du_ngay: "Chưa đủ số ngày",
  khong_can_gian: "Không cần giãn", khong_de_xuat_gian: "Giãn không có lợi", chuyen_rm: "Cần RM xem xét",
};
type KQ = DocTinResult | LoiHuaResult;
const loiCua = (e: unknown) => e instanceof ApiError ? e : new ApiError(0, {});

function Chep({ chu, children, chinh }: { chu: string; children: ReactNode; chinh?: boolean }) {
  const [s, dat] = useState("");
  return <button type="button" className={`nut${chinh ? " chinh" : ""}`} onClick={async () => {
    try { await navigator.clipboard.writeText(chu); dat("Đã chép"); } catch { dat("Chưa chép được"); }
    setTimeout(() => dat(""), 1800);
  }}><Icon n={s === "Đã chép" ? "duyet" : "chep"} /><span aria-live="polite">{s || children}</span></button>;
}

/** Tô sáng đoạn bộ đọc đã trích trong tin gốc. */
function ToSang({ tin, trich }: { tin: string; trich: string[] }) {
  const vung = trich.map((x) => [tin.toLowerCase().indexOf(x.toLowerCase()), x.length] as const).filter(([a]) => a >= 0).sort((a, b) => a[0] - b[0]);
  const ra: ReactNode[] = [];
  let c = 0;
  for (const [a, l] of vung) {
    if (a < c) continue;
    ra.push(tin.slice(c, a), <mark key={a}>{tin.slice(a, a + l)}</mark>);
    c = a + l;
  }
  return <blockquote>{ra}{tin.slice(c)}</blockquote>;
}

export function Negotiation({ kh, id, query, taiLai }: BoHoSo) {
  const { search } = useLocation();
  const [tin, datTin] = useState(""), [tinDoc, datTinDoc] = useState(""), [kq, datKq] = useState<KQ | null>(null), [dang, datDang] = useState(""), [loi, datLoi] = useState<ApiError | null>(null);
  const [mo, datMo] = useState(false), [truoc, datTruoc] = useState<{ kh: KeHoach; ngay: number } | null>(null);
  // Vừa nhận lời hứa thì màn này vẫn nói về hóa đơn vừa giãn, kể cả khi kế hoạch mới không còn thiếu tiền.
  const goc = truoc?.kh ?? kh, nn = goc.phan_tich.nguyen_nhan, dp = goc.dam_phan;
  const khuyen = useRef<HTMLElement>(null), ds = useDanhSach(), choNcc = ds.data?.khach.find((k) => k.sme_id === id)?.tinh_trang === "cho_ncc";
  const daGui = async () => { datDang("gui"); datLoi(null); try { await api.daNhanNcc(id); await ds.taiLai(); } catch (x) { datLoi(loiCua(x)); } datDang(""); };
  useEffect(() => { if (kq) nay(khuyen.current, 0.3); }, [kq]);

  const nhan = (k: KQ, goc: string) => { datKq(k); datTinDoc(goc); datTruoc(null); datLoi(null); };
  const doc = async (e: FormEvent) => {
    e.preventDefault();
    if (!tin.trim() || !nn) return;
    datDang("doc"); datLoi(null);
    try { nhan(await api.docTin(id, { tin_nhan: tin.trim(), ma_hoa_don: nn.ma_hoa_don }, query), tin.trim()); }
    catch (x) { const l = loiCua(x); datLoi(l); if (l.ma === "ai_khong_san_sang") datMo(true); }
    datDang("");
  };
  const chot = async (viec: "nhan" | "bo", nut: Element) => {
    if (!kq) return;
    datDang(viec); datLoi(null);
    try {
      if (viec === "bo") { await api.boLoiHua(id, kq.id); datKq(null); datTin(""); }
      else { const cu = { kh, ngay: kq.ket_qua.ngay_gian_them ?? 0 }; await api.xacNhanLoiHua(id, kq.id); noTu(nut, MAU.nut, 34, 1.3); await taiLai(); datTruoc(cu); datKq(null); datTin(""); }
    } catch (x) { datLoi(loiCua(x)); }
    datDang("");
  };

  if (!nn || !dp) return <Canh phai={<KhachTiep />}><div className="giua"><div className="o baoloi"><h1 className="td">Không cần xin giãn</h1><p>Hồ sơ không có khoản trả nào bị thiếu tiền.</p><Link className="nut chinh" to={`/ho-so/${id}/ke-hoach${search}`}>Về kế hoạch</Link></div></div></Canh>;

  const r = kq?.ket_qua, l = kq?.loi_khuyen, tran = l?.gia_tran_noi_bo ?? (kq ? undefined : dp.loi_khuyen_30_ngay_0pct.gia_tran_noi_bo), goc30 = dp.loi_khuyen_30_ngay_0pct;
  const ngayTran = r?.ngay_gian_them ?? goc30.offer_days, dongY = r?.loai_tra_loi === "dong_y" || r?.loai_tra_loi === "dong_y_co_dieu_kien";
  const khongNen = kh.co_nen_vay?.ket_luan === "khong_nen_vay", pa = kh.phuong_an.find((p) => p.ma === kh.khuyen_nghi.phuong_an);
  // Số ngày giãn ít nhất để có phương án kịp hạn; phương án "giãn rồi vay" RM chọn thì theo số ngày của nó.
  const canGian = khongNen ? 0 : pa?.loai === "ket_hop" ? pa.so_ngay_gian ?? 0 : pa?.loai === "vay" ? 0 : kh.mo_phong_gian?.find((m) => m.goi_y)?.ngay ?? 0;
  // Trả giá: nói rõ không theo được mức nào, xin lại mức nào. Không bao giờ nhắc giá trần.
  const tg = l?.tra_gia, tinTraGia = tg && r?.phu_phi_pct ? `Cảm ơn anh/chị đã phản hồi. Phụ thu ${pt(r.phu_phi_pct)} thì bên em chưa theo được. Bên em xin trả chậm ${tg.ngay} ngày, ${tg.pct ? `phụ thu ${pt(tg.pct)}` : "không phụ thu"}. Mong anh/chị cân nhắc giúp.` : "";
  const tinXin = dp.tin_xin_gian, hanMoi = cong(nn.han, truoc?.ngay ?? 0), con = cach(hanMoi, kh.ngay_danh_gia), conThieu = !!kh.phan_tich.nguyen_nhan;
  return (
    <>
      <Canh className="m-dam" phai={<KhachTiep />}>
        <div className="san">
          <section className="xin o">
            <header><div><h1 className="td"><span className="nw">{hoa(goi(nn.nha_cung_cap))}</span></h1><p>Trả {trieu(nn.so_tien)}, hạn {ngay(hanMoi)}</p></div><span className={`the ${con <= HOM_NAY ? "do" : "xanh"}`}>Còn {con} ngày</span></header>
            {truoc ? <p className="luuy">{truoc.ngay ? `Đã ghi nhận ${goi(nn.nha_cung_cap)} cho giãn thêm ${truoc.ngay} ngày.` : `Đã ghi nhận câu trả lời của ${goi(nn.nha_cung_cap)}.`}</p> : tinXin?.hop_le ? <><Cuon nhan="Tin soạn sẵn" className="tinsan"><p className="bongtin">{thayMa(tinXin.van_ban, kh)}</p></Cuon><div className="nhomnut"><Chep chu={thayMa(tinXin.van_ban, kh)}>Chép tin</Chep>{choNcc ? <span className="the vang"><Icon n="cho" />Chờ phản hồi</span> : <button type="button" className="nut" disabled={!!dang} onClick={() => void daGui()}>{dang === "gui" ? "Đang lưu" : "Đánh dấu đã gửi"}</button>}</div></>
              : <p className="luuy">Hồ sơ này chưa có tin soạn sẵn. Bạn gọi nhà cung cấp rồi nhập kết quả bên dưới.</p>}
          </section>
          {truoc ? <TruocSau cu={truoc.kh} moi={kh} hanMoi={hanMoi} /> : tran ? <Thuoc tran={tran} ngayGian={ngayTran} doi={dongY ? r?.phu_phi_pct ?? 0 : null} doiVnd={l?.phu_thu_vnd} ten={hoa(goi(nn.nha_cung_cap))} goc={!kq} />
            : <section className="kotran vao"><Icon n="khoa" /><h2 className="td">{kq ? "Chưa so được giá" : "Không có giá trần"}</h2><p>{kq ? "Cần số ngày và phụ phí rõ ràng để so với giá trần." : "Không có khoản vay nào phù hợp để so."}</p></section>}
        </div>
      </Canh>
      <section className="mat m-dam"><div className="hai">
        <div className="tl">
          {r ? <>
            <div className="mo"><h2 className="td">Nội dung phản hồi</h2><span className="the xam1">{BO_DOC[kq!.bo_doc]}</span></div>
            <Cuon nhan="Kết quả đọc tin">
              {tinDoc && <ToSang tin={tinDoc} trich={r.trich_nguyen_van} />}
              <dl className="doc4">
                <div><dt>Trả lời</dt><dd className="td">{LOAI[r.loai_tra_loi]}</dd></div><div><dt>Giãn thêm</dt><dd className="td">{r.ngay_gian_them ? `${r.ngay_gian_them} ngày` : "Chưa rõ"}</dd></div>
                <div><dt>Phụ phí</dt><dd className="td">{r.phu_phi_pct == null ? "Chưa rõ" : r.phu_phi_pct ? pt(r.phu_phi_pct) : "Không tính"}</dd></div><div><dt>Điều kiện</dt><dd className="td">{r.dieu_kien.join(", ") || "Không có"}</dd></div>
              </dl>
              {tinTraGia && <div className="tragia"><b>Tin trả giá</b><p>{tinTraGia}</p></div>}
            </Cuon>
            <div className="nhomnut"><button type="button" className="nut" disabled={!!dang} onClick={(e) => void chot("bo", e.currentTarget)}>{dang === "bo" ? "Đang bỏ" : "Bỏ, nhập tin khác"}</button><button type="button" className="nut" onClick={() => datMo(true)}><Icon n="sua" />Sửa tay</button>{l && l.hanh_dong !== "nhan" && pa?.loai === "vay" && <Link className="lk" viewTransition to={`/ho-so/${id}/duyet${search}`}>Không nhận, sang duyệt {tenPA(pa, kh).toLowerCase().replace(/ (\S+)$/, (_, x: string) => ` ${tenPA(pa, kh).split(" ").at(-1) ?? x}`)}</Link>}</div>
          </> : truoc ? <div className="xongdp"><h2 className="td">{conThieu ? "Vẫn thiếu tiền" : "Hết thiếu tiền"}</h2><p>{conThieu ? `Còn thiếu ${trieu(kh.phan_tich.thieu_thuc_te)} theo dự báo mới.` : "Theo dự báo mới, không phát sinh nhu cầu vay."}</p>{conThieu && <button type="button" className="nut" onClick={() => datTruoc(null)}>Xin giãn tiếp</button>}</div> : <form onSubmit={(e) => void doc(e)}>
            <div className="mo"><label className="td" htmlFor="tin">Phản hồi của nhà cung cấp</label><button type="button" className="lk" onClick={() => datMo(true)}><Icon n="sua" />Nhập tay</button></div>
            <textarea id="tin" value={tin} maxLength={2000} placeholder="Ví dụ: Cho chậm 7 ngày, thêm 1%" onChange={(e) => datTin(e.target.value)} />
            <button className="nut chinh" disabled={!tin.trim() || !!dang}>{dang === "doc" ? <><i className="quay" />Đang đọc</> : <><Icon n="kinh" />Đọc tin</>}</button>
          </form>}
          {loi && <p className="loi" role="alert">{loi.thong_bao}</p>}
        </div>
        <section aria-label="Kết quả" ref={khuyen} className="khuyen" aria-live="polite"><DongMuc />
          {truoc ? <><h2 className="td">Đã ghi nhận</h2><p>Kế hoạch tính lại theo hạn {ngay(hanMoi)}.</p><div className="nhomnut"><Link className="nut toi" viewTransition to={`/ho-so/${id}/duyet${search}`}>Sang duyệt</Link><Link className="nut chinh" viewTransition to={`/ho-so/${id}/ke-hoach${search}`}><Icon n="ke" />Xem kế hoạch</Link></div></>
            : kq?.trang_thai === "hoi_lai" ? <><h2 className="td">Cần hỏi lại</h2><p>{goi(kq.cau_hoi_lai ?? "")}</p>{kq.cau_hoi_lai && <div className="nhomnut"><Chep chu={goi(kq.cau_hoi_lai)}>Chép câu hỏi</Chep></div>}</>
            : kq?.trang_thai === "chuyen_rm" ? <><h2 className="td">Cần RM đọc và nhập tay</h2><p>{kq.loi.map((x) => hoa(x.replace(/;\s*/g, ". ").replace(/\. (.)/g, (_, c: string) => `. ${c.toUpperCase()}`))).join(" ") || "Không xác định được nội dung tin."}</p><div className="nhomnut"><button type="button" className="nut chinh" onClick={() => datMo(true)}><Icon n="sua" />Nhập tay</button></div></>
            : kq ? <><h2 className="td">{l ? VIEC[l.hanh_dong] : "Chờ RM xác nhận"}</h2>{l?.hanh_dong === "nhan" && l.gia_tran_noi_bo && r?.ngay_gian_them ? <><p>{r.phu_phi_pct ? `Phụ phí ${pt(r.phu_phi_pct)}` : "Không phụ phí"}, giá trần {pt(l.gia_tran_noi_bo.pct)}.</p><Moc m={[[nn.han, "Hạn trả hiện tại"], [cong(nn.han, r.ngay_gian_them), "Hạn trả mới"]]} /></> : tinTraGia ? <><p>Phụ thu {trieu(l!.phu_thu_vnd ?? 0)}, cao hơn trần {trieu(l!.vuot_tran_vnd ?? 0)}.</p></> : <p>{l ? thayMa(l.ly_do, kh) : "Kiểm tra nội dung trước khi ghi nhận."}</p>}
              <div className="nhomnut">{tinTraGia && <Chep chinh chu={tinTraGia}>Chép tin trả giá</Chep>}<button type="button" className={`nut ${!l || l.hanh_dong === "nhan" ? "chinh" : "toi"}`} disabled={!!dang} onClick={(e) => void chot("nhan", e.currentTarget)}>{dang === "nhan" ? <><i className="quay" />Đang lưu</> : <><Icon n="duyet" />{!dongY ? "Ghi nhận" : l && l.hanh_dong !== "nhan" ? "Vẫn nhận" : `Nhận ${r!.ngay_gian_them} ngày`}</>}</button></div></>
            : <><h2 className="td">{canGian ? `Cần giãn từ ${canGian} ngày` : pa?.loai === "vay" ? "Không bắt buộc" : "Chờ phản hồi"}</h2>
              {canGian ? <Moc m={[[nn.han, "Hạn trả hiện tại"], [cong(nn.han, canGian), "Hạn trả sớm nhất cần xin"]]} /> : <p>{khongNen ? "Hồ sơ không nên vay thêm." : pa?.loai === "vay" ? `${tenPA(pa, kh)} kịp hạn ${ngay(nn.han)}.` : `Hạn trả hiện tại ${ngay(nn.han)}.`}</p>}
              {!canGian && <div className="nhomnut"><Link className="nut toi" viewTransition to={`/ho-so/${id}/duyet${search}`}>Bỏ qua, sang duyệt</Link></div>}</>}
        </section>
      </div></section>
      <NhapTay key={`${mo}${kq?.id ?? ""}`} mo={mo} dong={() => datMo(false)} id={id} query={query} dau={r} maHD={nn.ma_hoa_don} xong={(k) => { datMo(false); nhan(k, ""); }} />
    </>
  );
}

/** Thước phụ phí: vạch vàng là giá trần, miếng gạch là mức nhà cung cấp đòi. */
function Thuoc({ tran, ngayGian, doi, doiVnd, ten, goc }: { doiVnd?: number; tran: { vnd: number; pct: number; lai_nam_tuong_duong_pct: number | null }; ngayGian: number; doi: number | null; ten: string; goc: boolean }) {
  const max = Math.max(tran.pct, doi ?? 0) * 1.4 || 1, x = (v: number) => `${(v / max) * 100}%`, vuot = doi !== null && doi > tran.pct;
  const gach = useRef<HTMLDivElement>(null);
  useEffect(() => { if (doi === null) return; const t = setTimeout(() => { if (gach.current) { nay(gach.current, 0.8); noTu(gach.current, vuot ? MAU.tre : MAU.kip, 16, 0.8); } }, 420); return () => clearTimeout(t); }, [doi, vuot]);
  const so_ = <>{so(tran.vnd)}</>;
  return (
    <section className="thuoc1">
      <header><span className="the vang"><Icon n="khoa" />Chỉ RM thấy</span>
        <h2 className="td">Giá trần <span className="nw">{goc ? <TraceValue ma="dam_phan.gia_tran" nhan="giá trần">{so_}</TraceValue> : so_} triệu</span></h2>
        <p>{tran.lai_nam_tuong_duong_pct === null
          ? `Mức đòi thêm cao nhất nên nhận cho ${ngayGian} ngày giãn. Có giãn thì khoản vay mới về kịp hạn.`
          : `Giãn ${ngayGian} ngày mà bị đòi thêm dưới mức này thì vẫn lợi hơn vay. Tương đương lãi ${pt(tran.lai_nam_tuong_duong_pct, 0)}/năm.`}</p></header>
      <div className={`do1 thuoc2${doi === null ? " cho1" : ""}`} role="img" aria-label={`Trần ${pt(tran.pct)}${doi === null ? "" : `, ${ten} đòi ${pt(doi)}, ${vuot ? "vượt trần" : "dưới trần"}`}`}>
        <div className="ray1"><i className="duoi" style={{ width: x(tran.pct) }}><span>Giãn lợi hơn</span></i><i className="tren"><span>Vay rẻ hơn</span></i></div>
        <div className="tran1" style={{ left: x(tran.pct) }}><span>Trần {pt(tran.pct)}</span></div>
        {doi !== null && <div className={`doi1${vuot ? " vuot" : ""}`} style={{ left: x(doi), "--x": (doi / max) * 100 } as CSSProperties} key={doi}><div ref={gach}>{ten}<b className="td">{pt(doi)}</b>{!!doiVnd && <span>{trieu(doiVnd)}</span>}</div></div>}
        <span className="dau0">0%</span><span className="cuoi0">Phụ phí trên hóa đơn</span>
      </div>
    </section>
  );
}

function TruocSau({ cu, moi, hanMoi }: { cu: KeHoach; moi: KeHoach; hanMoi: string }) {
  const a = cu.phan_tich, b = moi.phan_tich, r = useRef<HTMLElement>(null);
  const viec = (k: KeHoach) => { const p = k.phuong_an.find((x) => x.ma === k.khuyen_nghi.phuong_an), h = k.khuyen_nghi.hanh_dong; return h === "vay" && p ? hoa(tenNgan(p)) : h === "gian_no" ? "Xin giãn" : h === "khong_vay" ? "Không vay" : "Không cần làm gì"; };
  useEffect(() => { const t = setTimeout(() => { const e = r.current?.querySelector(".moi"); if (e) noTu(e, MAU.kip, 26); }, 380); return () => clearTimeout(t); }, []);
  const D: [string, string, string, boolean?][] = [["Hạn trả", a.nguyen_nhan ? ngay(a.nguyen_nhan.han) : "Không có", ngay(hanMoi)], ["Còn thiếu", trieu(a.thieu_thuc_te), trieu(b.thieu_thuc_te), b.thieu_thuc_te > a.thieu_thuc_te], ["Cần vay", trieu(a.nhu_cau), trieu(b.nhu_cau), b.nhu_cau > a.nhu_cau], ["Đề xuất", viec(cu), viec(moi)]];
  return <section ref={r} className="ts"><div className="o cu1 vao"><h2 className="td">Trước</h2><dl>{D.map(([n, x]) => <div key={n}><dt>{n}</dt><dd className="td">{x}</dd></div>)}</dl></div><Icon n="toi" /><div className="o moi vao" style={tt(4)}><h2 className="td">Sau khi giãn</h2><dl>{D.map(([n, x, y, xau]) => <div key={n} className={x === y ? "" : xau ? "doi xau" : "doi"}><dt>{n}</dt><dd className="td">{y}</dd></div>)}</dl></div></section>;
}

function NhapTay({ mo, dong, id, query, dau, maHD, xong }: { mo: boolean; dong: () => void; id: string; query: BoHoSo["query"]; dau?: NhapLoiHuaBody; maHD: string; xong: (k: LoiHuaResult) => void }) {
  const [loai, datLoai] = useState<LoaiTraLoi>(dau && dau.loai_tra_loi !== "hoi_lai" ? dau.loai_tra_loi : "dong_y"), [loi, datLoi] = useState(""), [gui, datGui] = useState(false), co = loai !== "tu_choi";
  const luu = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const f = new FormData(e.currentTarget), n = Number(f.get("ngay")), p = Number(String(f.get("phi") ?? "0").replace(",", "."));
    if (co && !(Number.isInteger(n) && n >= 1 && n <= 180)) return datLoi("Số ngày giãn từ 1 đến 180.");
    if (co && !(p >= 0 && p <= 100)) return datLoi("Phụ phí là số từ 0 đến 100, ví dụ 1,5.");
    datGui(true); datLoi("");
    const dk = String(f.get("dk") ?? "").trim();
    try { xong(await api.nhapLoiHua(id, { ma_hoa_don: maHD, loai_tra_loi: loai, ngay_gian_them: co ? n : null, phu_phi_pct: co ? p : null, dieu_kien: co && dk ? [dk] : [], trich_nguyen_van: [], do_chac: "chac" }, query)); }
    catch (x) { datLoi(loiCua(x).thong_bao); datGui(false); }
  };
  return (
    <Hop mo={mo} tieuDe="Nhập kết quả đàm phán" onDong={dong}>
      <form className="nhap" noValidate onSubmit={(e) => void luu(e)}>
        <div className="tab" role="group" aria-label="Nhà cung cấp trả lời">{(["dong_y", "dong_y_co_dieu_kien", "tu_choi"] as const).map((x) => <button type="button" key={x} aria-pressed={loai === x} onClick={() => datLoai(x)}>{x === "dong_y_co_dieu_kien" ? "Có điều kiện" : LOAI[x]}</button>)}</div>
        {co && <div className="hai2"><label>Giãn thêm (ngày)<input name="ngay" inputMode="numeric" defaultValue={dau?.ngay_gian_them ?? ""} autoFocus /></label><label>Phụ phí (%)<input name="phi" inputMode="decimal" defaultValue={String(dau?.phu_phi_pct ?? 0).replace(".", ",")} /></label></div>}
        {loai === "dong_y_co_dieu_kien" && <label>Điều kiện<input name="dk" maxLength={200} defaultValue={dau?.dieu_kien[0] ?? ""} /></label>}
        {loi && <p className="loi" role="alert">{loi}</p>}
        <button className="nut chinh" disabled={gui}>{gui ? "Đang lưu" : "Đối chiếu giá trần"}</button>
      </form>
    </Hop>
  );
}
