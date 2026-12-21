import { useEffect, useRef, useState, type FormEvent, type ReactNode } from "react";
import { Link, useLocation } from "react-router";
import { api, ApiError } from "../../api/client";
import type { BoDoc, DocTinResult, HanhDongDamPhan, KeHoach, LoaiTraLoi, LoiHuaResult, NhapLoiHuaBody } from "../../api/types";
import { Canh, KhachTiep } from "../../app/Canh";
import type { BoHoSo } from "../../app/HoSo";
import { Cuon, DongMuc, Hop, tt } from "../../components/chung";
import { Icon } from "../../components/Icon";
import { TraceValue } from "../../components/TraceValue";
import { cach, cong, hoa, HOM_NAY, ngay, pt, so, tenNgan, thayMa, trieu } from "../../lib/dinh-dang";
import { MAU, nay, noTu } from "../../lib/hat";

const BO_DOC: Record<BoDoc, string> = { luat: "Đọc theo luật", local: "AI trên máy", api: "AI qua API", nhap_tay: "RM nhập tay" };
const LOAI: Record<LoaiTraLoi, string> = { dong_y: "Đồng ý", dong_y_co_dieu_kien: "Đồng ý có điều kiện", tu_choi: "Từ chối", hoi_lai: "Chưa rõ" };
const VIEC: Record<HanhDongDamPhan, string> = {
  nhan: "Nên nhận", tra_gia: "Nên trả giá", tu_choi_va_vay: "Không giãn được", chua_du_ngay: "Xin thêm ngày",
  khong_can_gian: "Không cần giãn", khong_de_xuat_gian: "Không nên giãn", chuyen_rm: "Cần RM xem",
};
type KQ = DocTinResult | LoiHuaResult;
const loiCua = (e: unknown) => e instanceof ApiError ? e : new ApiError(0, {});

function Chep({ chu, children }: { chu: string; children: ReactNode }) {
  const [s, dat] = useState("");
  return <button type="button" className="nut" onClick={async () => {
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
  const khuyen = useRef<HTMLElement>(null);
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

  if (!nn || !dp) return <Canh phai={<KhachTiep />}><div className="giua"><div className="o baoloi"><h1 className="td">Không cần xin giãn</h1><p>Khách chưa có khoản nào bị thiếu tiền.</p><Link className="nut chinh" to={`/ho-so/${id}/ke-hoach${search}`}>Về kế hoạch</Link></div></div></Canh>;

  const r = kq?.ket_qua, l = kq?.loi_khuyen, tran = l?.gia_tran_noi_bo ?? (kq ? undefined : dp.loi_khuyen_30_ngay_0pct.gia_tran_noi_bo), goc30 = dp.loi_khuyen_30_ngay_0pct;
  const ngayTran = r?.ngay_gian_them ?? goc30.offer_days, dongY = r?.loai_tra_loi === "dong_y" || r?.loai_tra_loi === "dong_y_co_dieu_kien";
  const tinXin = dp.tin_xin_gian, hanMoi = cong(nn.han, truoc?.ngay ?? 0), con = cach(hanMoi, kh.ngay_danh_gia), conThieu = !!kh.phan_tich.nguyen_nhan;
  return (
    <>
      <Canh className="m-dam" phai={<KhachTiep />}>
        <div className="san">
          <section className="xin o vao">
            <header><div><h1 className="td">{truoc ? "" : "Nhắn "}<span className="nw">{nn.nha_cung_cap}</span></h1><p>Trả {trieu(nn.so_tien)}, hạn {ngay(hanMoi)}</p></div><span className={`the ${con <= HOM_NAY ? "do" : "xanh"}`}>Còn {con} ngày</span></header>
            {truoc ? <p className="luuy">{truoc.ngay ? `Đã ghi nhận ${nn.nha_cung_cap} cho giãn thêm ${truoc.ngay} ngày.` : `Đã ghi nhận câu trả lời của ${nn.nha_cung_cap}.`}</p> : tinXin?.hop_le ? <><Cuon nhan="Tin soạn sẵn" className="tinsan"><p className="bongtin">{thayMa(tinXin.van_ban, kh)}</p></Cuon><Chep chu={thayMa(tinXin.van_ban, kh)}>Chép tin</Chep></>
              : <p className="luuy">Chưa có tin soạn sẵn cho hồ sơ này. Gọi trực tiếp rồi nhập kết quả bên dưới.</p>}
          </section>
          {truoc ? <TruocSau cu={truoc.kh} moi={kh} hanMoi={hanMoi} /> : tran ? <Thuoc tran={tran} ngayGian={ngayTran} doi={dongY ? r?.phu_phi_pct ?? 0 : null} ten={nn.nha_cung_cap} goc={!kq} />
            : <section className="kotran vao"><Icon n="khoa" /><h2 className="td">{kq ? "Chưa so được giá" : "Không có giá trần"}</h2><p>{kq ? "Cần số ngày và phụ phí rõ ràng để so với giá trần." : "Hồ sơ này không có khoản vay nào để so. RM bàn cách xử lý cùng khách."}</p></section>}
        </div>
      </Canh>
      <section className="mat m-dam"><div className="hai">
        <div className="tl">
          {r ? <>
            <div className="mo"><h2 className="td">Đọc được gì</h2><span className="the xam1">{BO_DOC[kq!.bo_doc]}</span></div>
            <Cuon nhan="Kết quả đọc tin">
              {tinDoc && <ToSang tin={tinDoc} trich={r.trich_nguyen_van} />}
              <dl className="doc4">
                <div><dt>Trả lời</dt><dd className="td">{LOAI[r.loai_tra_loi]}</dd></div><div><dt>Giãn thêm</dt><dd className="td">{r.ngay_gian_them ? `${r.ngay_gian_them} ngày` : "Chưa rõ"}</dd></div>
                <div><dt>Phụ phí</dt><dd className="td">{r.phu_phi_pct == null ? "Chưa rõ" : r.phu_phi_pct ? pt(r.phu_phi_pct) : "Không tính"}</dd></div><div><dt>Điều kiện</dt><dd className="td">{r.dieu_kien.join(", ") || "Không có"}</dd></div>
              </dl>
            </Cuon>
            <div className="nhomnut"><button type="button" className="nut" disabled={!!dang} onClick={(e) => void chot("bo", e.currentTarget)}>{dang === "bo" ? "Đang bỏ" : "Bỏ, đọc tin khác"}</button><button type="button" className="nut" onClick={() => datMo(true)}><Icon n="sua" />Sửa tay</button></div>
          </> : truoc ? <div className="xongdp"><h2 className="td">{conThieu ? "Vẫn còn thiếu tiền" : "Khách hết thiếu tiền"}</h2><p>{conThieu ? "Xem kế hoạch mới để biết việc tiếp theo." : "Theo dự báo, không cần vay và không cần xin giãn thêm."}</p>{conThieu && <button type="button" className="nut" onClick={() => datTruoc(null)}>Nhắn tiếp</button>}</div> : <form onSubmit={(e) => void doc(e)}>
            <div className="mo"><label className="td" htmlFor="tin"><span className="nw">{nn.nha_cung_cap}</span> trả lời sao?</label><button type="button" className="lk" onClick={() => datMo(true)}><Icon n="sua" />Nhập tay</button></div>
            <textarea id="tin" value={tin} maxLength={2000} placeholder="Dán tin nhắn, ví dụ: Cho chậm 7 ngày, thêm 1%" onChange={(e) => datTin(e.target.value)} />
            <button className="nut chinh" disabled={!tin.trim() || !!dang}>{dang === "doc" ? <><i className="quay" />Đang đọc</> : <><Icon n="kinh" />Đọc tin</>}</button>
          </form>}
          {loi && <p className="loi" role="alert">{loi.thong_bao}</p>}
        </div>
        <section aria-label="Nên làm gì" ref={khuyen} className="khuyen" aria-live="polite"><DongMuc />
          {truoc ? <><h2 className="td">Đã ghi lời hứa</h2><p>Kế hoạch đã tính lại theo hạn {ngay(hanMoi)}.</p><div className="nhomnut"><Link className="nut toi" viewTransition to={`/ho-so/${id}/ke-hoach${search}`}>Xem kế hoạch</Link><Link className="nut chinh" viewTransition to={`/ho-so/${id}/duyet${search}`}><Icon n="duyet" />Sang duyệt</Link></div></>
            : kq?.trang_thai === "hoi_lai" ? <><h2 className="td">Cần hỏi lại</h2><p>{kq.cau_hoi_lai}</p>{kq.cau_hoi_lai && <div className="nhomnut"><Chep chu={kq.cau_hoi_lai}>Chép câu hỏi</Chep></div>}</>
            : kq?.trang_thai === "chuyen_rm" ? <><h2 className="td">RM tự đọc tin này</h2><p>{kq.loi.join(" ") || "Bộ đọc không chắc về nội dung."}</p><div className="nhomnut"><button type="button" className="nut chinh" onClick={() => datMo(true)}><Icon n="sua" />Nhập tay</button></div></>
            : kq ? <><h2 className="td">{l ? VIEC[l.hanh_dong] : "Đã đọc xong"}</h2><p>{l ? thayMa(l.ly_do, kh) : "Xem lại rồi xác nhận."}</p>
              <div className="nhomnut"><button type="button" className={`nut ${!l || l.hanh_dong === "nhan" ? "chinh" : "toi"}`} disabled={!!dang} onClick={(e) => void chot("nhan", e.currentTarget)}>{dang === "nhan" ? <><i className="quay" />Đang lưu</> : <><Icon n="duyet" />{!dongY ? "Ghi nhận" : l && l.hanh_dong !== "nhan" ? `Vẫn nhận ${r!.ngay_gian_them} ngày` : `Nhận ${r!.ngay_gian_them} ngày`}</>}</button></div></>
            : <><h2 className="td">{kh.khuyen_nghi.so_ngay_can_gian ? `Cần ít nhất ${kh.khuyen_nghi.so_ngay_can_gian} ngày` : "Xin càng lâu càng tốt"}</h2><p>{kh.khuyen_nghi.dieu_kien ? thayMa(kh.khuyen_nghi.dieu_kien, kh) : (goc30.gia_tran_noi_bo ? "Có giãn thì đỡ lãi vay. Dán câu trả lời để so với giá trần." : thayMa(goc30.reason, kh))}</p>
              <ol className="ba"><li>Chép tin, gửi đi</li><li>Dán câu trả lời</li><li>Nhận hoặc trả giá</li></ol></>}
        </section>
      </div></section>
      <NhapTay key={`${mo}${kq?.id ?? ""}`} mo={mo} dong={() => datMo(false)} id={id} query={query} dau={r} maHD={nn.ma_hoa_don} xong={(k) => { datMo(false); nhan(k, ""); }} />
    </>
  );
}

/** Thước phụ phí: vạch vàng là giá trần, miếng gạch là mức nhà cung cấp đòi. */
function Thuoc({ tran, ngayGian, doi, ten, goc }: { tran: { vnd: number; pct: number; lai_nam_tuong_duong_pct: number | null }; ngayGian: number; doi: number | null; ten: string; goc: boolean }) {
  const max = Math.max(tran.pct, doi ?? 0) * 1.4 || 1, x = (v: number) => `${(v / max) * 100}%`, vuot = doi !== null && doi > tran.pct;
  const gach = useRef<HTMLDivElement>(null);
  useEffect(() => { if (doi === null) return; const t = setTimeout(() => { if (gach.current) { nay(gach.current, 0.8); noTu(gach.current, vuot ? MAU.tre : MAU.kip, 16, 0.8); } }, 420); return () => clearTimeout(t); }, [doi, vuot]);
  const so_ = <>{so(tran.vnd)}</>;
  return (
    <section className="thuoc1">
      <header><span className="the vang"><Icon n="khoa" />Chỉ RM thấy</span>
        <h2 className="td">Giá trần <span className="nw">{goc ? <TraceValue ma="dam_phan.gia_tran" nhan="giá trần">{so_}</TraceValue> : so_} triệu</span></h2>
        <p>{tran.lai_nam_tuong_duong_pct === null
          ? `Giãn ${ngayGian} ngày là mức tối thiểu để vay kịp hạn, nên trần không quy ra lãi năm.`
          : `Trả thêm quá mức này cho ${ngayGian} ngày giãn thì đi vay rẻ hơn. Bằng lãi ${pt(tran.lai_nam_tuong_duong_pct, 0)} một năm.`}</p></header>
      <div className="do1 thuoc2" role="img" aria-label={`Trần ${pt(tran.pct)}${doi === null ? "" : `, ${ten} đòi ${pt(doi)}, ${vuot ? "vượt trần" : "dưới trần"}`}`}>
        <div className="ray1"><i className="duoi" style={{ width: x(tran.pct) }}><span>Giãn lợi hơn</span></i><i className="tren"><span>Vay rẻ hơn</span></i></div>
        <div className="tran1" style={{ left: x(tran.pct) }}><span>Trần {pt(tran.pct)}</span></div>
        {doi !== null && <div className={`doi1${vuot ? " vuot" : ""}`} style={{ left: x(doi) }} key={doi}><div ref={gach}>{ten}<b className="td">{pt(doi)}</b></div></div>}
        <span className="dau0">0%</span><span className="cuoi0">Phụ phí trên hóa đơn</span>
      </div>
    </section>
  );
}

function TruocSau({ cu, moi, hanMoi }: { cu: KeHoach; moi: KeHoach; hanMoi: string }) {
  const a = cu.phan_tich, b = moi.phan_tich, r = useRef<HTMLElement>(null);
  const viec = (k: KeHoach) => { const p = k.phuong_an.find((x) => x.ma === k.khuyen_nghi.phuong_an), h = k.khuyen_nghi.hanh_dong; return h === "vay" && p ? hoa(tenNgan(p)) : h === "gian_no" ? "Xin giãn" : h === "khong_vay" ? "Không vay" : "Không cần làm gì"; };
  useEffect(() => { const t = setTimeout(() => { const e = r.current?.querySelector(".moi"); if (e) noTu(e, MAU.kip, 26); }, 380); return () => clearTimeout(t); }, []);
  const D: [string, string, string, boolean?][] = [["Hạn trả", a.nguyen_nhan ? ngay(a.nguyen_nhan.han) : "Không có", ngay(hanMoi)], ["Còn thiếu", trieu(a.thieu_thuc_te), trieu(b.thieu_thuc_te), b.thieu_thuc_te > a.thieu_thuc_te], ["Cần vay", trieu(a.nhu_cau), trieu(b.nhu_cau), b.nhu_cau > a.nhu_cau], ["Nên làm", viec(cu), viec(moi)]];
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
        <button className="nut chinh" disabled={gui}>{gui ? "Đang lưu" : "Xem nên nhận không"}</button>
      </form>
    </Hop>
  );
}
