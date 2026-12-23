import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { Link, useLocation, useNavigate, useSearchParams } from "react-router";
import { thamSo } from "../../api/client";
import type { TinhTrang, ViecHomNayItem } from "../../api/types";
import { BUOC, Canh } from "../../app/Canh";
import { DongY } from "../../app/HoSo";
import { BaoLoi, Chay, Cuon, DangTai, Hop, tt, Vong } from "../../components/chung";
import { Icon, type TenIcon } from "../../components/Icon";
import { TaiKhoan } from "../../components/TaiKhoan";
import { hoa, HOM_NAY, ngay, so } from "../../lib/dinh-dang";
import { doDang } from "../../lib/do-dang";
import { itDong, MAU, no } from "../../lib/hat";
import { khongNen, sapKhach, tenKhach, type Khach } from "../../lib/khach";
import { LA_APP, nhacSangMai } from "../../lib/may";
import { bay, usePhien } from "../../lib/phien";
import { sanKeHoach, useDanhSach } from "../../lib/tai";
import { ChiDan } from "./ChiDan";
import { DongXu, mauXu } from "./DongXu";

type Nhom = Exclude<TinhTrang, "on_dinh">;
const NHOM: [Nhom, string, string][] = [["can_goi", "Cần gọi", "Cần gọi"], ["cho_ncc", "Chờ nhà cung cấp", "Chờ NCC"], ["cho_duyet", "Chờ duyệt", "Chờ duyệt"], ["da_duyet", "Đã duyệt", "Đã duyệt"]];
const nhomCua = (k: ViecHomNayItem): Nhom => k.tinh_trang && k.tinh_trang !== "on_dinh" ? k.tinh_trang : "can_goi";
/** Hạn nộp hồ sơ (dd/mm) nằm sau hạn trả vì khách tự xoay được vài ngày: thẻ ngắn không đủ chỗ giải thích nên không hiện. */
const sauHan = (nop: string, han: string) => {
  const [d, m] = nop.split("/").map(Number), [, m0, d0] = han.split("-").map(Number), x = m! * 31 + d! - (m0! * 31 + d0!);
  return (x > 186 ? x - 372 : x < -186 ? x + 372 : x) > 0;
};
/** API trả việc cần làm bằng câu dài; màn này chỉ cần nhãn ngắn: làm gì, trước ngày nào, còn thiếu gì. */
function viecNgan({ viec_can_lam: v, ly_do_uu_tien: l, tinh_trang, han }: ViecHomNayItem): { n: TenIcon; ten: string; phu: string } {
  if (tinh_trang === "da_duyet") return { n: "duyet", ten: "Đã duyệt kế hoạch", phu: "" };
  if (tinh_trang === "cho_ncc") return { n: "cho", ten: "Chờ phản hồi nhà cung cấp", phu: "" };
  const giay = `${v} ${l ?? ""}`.match(/thiếu (\d+) giấy/)?.[1], nop = `${v} ${l ?? ""}`.match(/chậm nhất (\d\d\/\d\d)/)?.[1];
  const phu = [nop && !(han && sauHan(nop, han)) && `muộn nhất ${nop}`, giay && `thiếu ${giay} giấy`].filter(Boolean).join(", ");
  if (khongNen({ viec_can_lam: v } as ViecHomNayItem)) { const tu = v.match(/ từ (\d\d\/\d\d)/)?.[1]; return { n: "canh", ten: "Không nên vay", phu: tu ? `thiếu từ ${tu}` : "" }; }
  if (/xin (?:nhà cung cấp )?(?:giãn|dời)/i.test(v)) { const d = v.match(/ít nhất (\d+) ngày/)?.[1]; return { n: "gian", ten: d ? `Xin giãn ít nhất ${d} ngày` : "Xin giãn hạn trả", phu }; }
  if (/hồ sơ/i.test(v)) { const noi = v.match(/hồ sơ vay ([^.;,(]+)/)?.[1]?.trim(); return { n: "vay", ten: `Làm hồ sơ vay${noi ? ` ${noi}` : ""}`, phu }; }
  return { n: "goi", ten: /^Gọi khách/.test(v) ? "Gọi khách" : hoa(v), phu };
}
const THU = ["Chủ nhật", "Thứ Hai", "Thứ Ba", "Thứ Tư", "Thứ Năm", "Thứ Sáu", "Thứ Bảy"];

/** Màn trống: đang thiếu gì, và khách nào sẽ vào đây. */
const TRONG: Record<Nhom, [string, string]> = {
  can_goi: ["Đã gọi hết khách", "Hồ sơ đang xử lý nằm ở ba mục bên cạnh."], cho_ncc: ["Không chờ nhà cung cấp nào", "Khách vào đây sau khi RM gửi tin xin giãn."],
  cho_duyet: ["Không có hồ sơ chờ duyệt", "Khách đã đồng ý tra cứu, có phương án thì vào đây."], da_duyet: ["Chưa duyệt khách nào", "Kế hoạch đã duyệt nằm ở đây để mở lại."],
};
/** Bỏ dấu để gõ "nong san" vẫn ra "Nông sản". */
const goc = (s: string) => s.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/đ/g, "d");

/** Mục đang mở lúc rời bảng việc, để từ hồ sơ quay về vẫn đúng chỗ. */
let tabCu: Nhom | null = null;

export function Today() {
  const [q] = useSearchParams(), ma = q.get("khach") ?? "", { tk } = usePhien();
  const { data, loi, taiLai } = useDanhSach(), [vua, datVua] = useState(bay.khach), nav = useNavigate(), { state } = useLocation() as { state: { moi?: boolean } | null };
  const [tabChon, datTab] = useState<Nhom | null>(() => bay.khach ? tabCu : null), [tu, datTu] = useState(""), [chon, datChon] = useState(ma), [sang, datSang] = useState(""), [chi, datChi] = useState(false), [tu1, datTu1] = useState<[number, number] | null>(null);
  // Vừa ở hồ sơ một khách ra: xu và dòng của khách đó sáng lên một lúc, cuộn tới đúng dòng.
  useEffect(() => {
    if (!vua) return;
    bay.khach = "";
    document.querySelector(`.k[data-m="${vua}"]`)?.scrollIntoView({ block: "nearest" });
    const x = setTimeout(() => datVua(""), 1500);
    return () => clearTimeout(x);
  }, [vua]);
  // Xu đáp xuống xong mới bật chỉ dẫn cho người mới; đang mở hộp khách thì đợi đóng hộp.
  const cho = !!state?.moi && !!data && !chon, doi = useRef(1300);
  useEffect(() => {
    if (chon) doi.current = 350;
    if (!cho) return;
    const x = setTimeout(() => datChi(true), doi.current);
    return () => clearTimeout(x);
  }, [cho, chon]);
  const mo = (m: string, e?: Element) => { datVua(""); const r = e?.getBoundingClientRect(); datTu1(r ? [r.left + r.width / 2, r.top + r.height / 2] : null); datChon(m); };
  useEffect(() => { tabCu = tabChon; }, [tabChon]);
  const K = useMemo(() => sapKhach(data), [data]), yen = useMemo(() => (data?.khach ?? []).filter((k) => !k.han), [data]);
  const xongChi = useCallback(() => { datChi(false); void nav(".", { replace: true, state: null }); }, [nav]);
  const nhom = Object.fromEntries(NHOM.map(([m]) => [m, K.filter((k) => nhomCua(k) === m)])) as Record<Nhom, Khach[]>;
  const t = goc(tu.trim()), hop = (k: ViecHomNayItem) => goc(`${k.sme_id} ${k.nganh ?? ""}`).includes(t);
  const xem = K.find((k) => k.sme_id === chon), tab = tabChon ?? NHOM.find(([m]) => nhom[m].length)?.[0] ?? "can_goi", viec = xem && viecNgan(xem);
  const loc = t ? K.filter(hop) : nhom[tab], locYen = t ? yen.filter(hop) : [];
  const maLa = /^sme\d{3,}$/.test(t) && ![...loc, ...locYen].some((k) => goc(k.sme_id) === t) ? t.toUpperCase() : "";

  const lit = new Set((loc.length ? loc : t ? [] : nhom.can_goi).map((k) => k.sme_id));

  if (!data) return <Canh phai={<TaiKhoan />}><title>Hôm nay, Xoay Kịp</title><div className="giua">{loi ? <BaoLoi loi={loi} thuLai={() => void taiLai()} /> : <DangTai chu="Đang tải danh sách" />}</div></Canh>;
  const gap = nhom.can_goi.filter((k) => k.con <= HOM_NAY).length, ten = tk?.ten;
  return (
    <>
      <title>Hôm nay, Xoay Kịp</title>
      <Canh className="m-nay" phai={<div className="phai1"><time dateTime={data.ngay}><span>{THU[new Date(`${data.ngay}T00:00:00Z`).getUTCDay()]}, </span>{ngay(data.ngay)}</time><button type="button" className="tron ngay" onClick={() => datChi(true)}>Hướng dẫn</button><TaiKhoan /></div>}>
        <div className="loi1">
          {ten && <p className="vao">Chào {ten}</p>}
          <h1 className="td vao">{nhom.can_goi.length ? <><Chay v={nhom.can_goi.length} /> khách cần gọi{gap > 0 && <>, <Chay v={gap} /> gấp</>}</> : "Không còn khách cần gọi"}</h1>
          <DongXu K={K} sangDs={lit} bat={data.ngay} sang={sang || vua} onSang={(m) => { datSang(m); if (m) document.querySelector(`.k[data-m="${m}"]`)?.scrollIntoView({ block: "nearest", behavior: itDong() ? "auto" : "smooth" }); }} onChon={(m, e) => {
            const r = e.getBoundingClientRect();
            no(r.left + r.width / 2, r.top + r.height / 2, e.classList.contains("gap") ? MAU.gap : MAU.thuong, 14, 0.8);
            mo(m, e);
          }} />
        </div>
      </Canh>
      <section className="mat m-nay">
        <div className="dau">
          <Tab chon={t ? "" : tab}>
            {NHOM.map(([m, n, gon]) => <button type="button" key={m} aria-pressed={!t && tab === m} onClick={() => { datTab(m); datTu(""); }}><span className="day">{n}</span><span className="gon1">{gon}</span><b className="td"><Chay v={nhom[m].length} /></b></button>)}
          </Tab>
          <form className="tim" role="search" onSubmit={(e) => { e.preventDefault(); const m = maLa || (!loc.length && locYen[0]?.sme_id); if (!t) return; if (m) void nav(`/ho-so/${m}/ke-hoach`); else if (loc[0]) mo(loc[0].sme_id, e.currentTarget); }}>
            <Icon n="kinh" /><label className="sr-only" htmlFor="tim">Tìm khách theo ngành hoặc mã</label>
            <input id="tim" type="search" autoComplete="off" spellCheck={false} placeholder="Tìm ngành hoặc mã" value={tu} onChange={(e) => datTu(e.target.value)} />
          </form>
        </div>
        <Cuon key={t ? "tim" : tab} nhan="Danh sách khách" className="ds">
          {loc.length > 0 && <ol className="hang1">{loc.map((k, i) => { const v = viecNgan(k); return (
            <li key={k.sme_id} style={tt(Math.min(i, 6))}><button type="button" className={`k${k.sme_id === (sang || vua) ? " sang" : ""}`} data-m={k.sme_id} aria-haspopup="dialog" onClick={(e) => mo(k.sme_id, e.currentTarget)} onPointerEnter={() => datSang(k.sme_id)} onPointerLeave={() => datSang("")}>
              <span className={`stt td${k.tinh_trang === "da_duyet" ? " xong" : mauXu(k)}`}>{i + 1}</span>
              <span className="ai1"><b>{tenKhach(k)}</b><small>{k.sme_id}</small></span>
              <span className="t td">{so(k.so_tien_thieu)} <small>triệu</small></span>
              <span className={`con1${k.con <= HOM_NAY ? " gap" : ""}`}><b>Còn {k.con} ngày</b><i><u style={{ width: `${Math.max(6, Math.min(100, (k.con / 30) * 100))}%` }} /></i></span>
              <span className={`v${khongNen(k) ? " ko" : ""}`}><Icon n={v.n} /><span>{v.ten}{v.phu && <small>{hoa(v.phu)}</small>}</span></span>
              <Icon n="toi" />
            </button></li>); })}</ol>}
          {locYen.length > 0 && <div className="yen">{locYen.map((k) => <Link className="the xanh" key={k.sme_id} to={`/ho-so/${k.sme_id}/ke-hoach`}>{tenKhach(k)}, {k.sme_id}, đủ tiền</Link>)}</div>}
          {maLa ? <p className="trong">{maLa} ngoài danh sách của bạn. <Link to={`/ho-so/${maLa}/ke-hoach`}>Mở hồ sơ {maLa}</Link></p>
            : !loc.length && !locYen.length && <div className="trong giua1"><i /><h2 className="td">{t ? `Không có khách nào khớp “${tu.trim()}”` : TRONG[tab][0]}</h2><p>{t ? "Thử tên ngành, hoặc mã đủ số như SME0009." : TRONG[tab][1]}</p>{t ? <button type="button" className="nut" onClick={() => datTu("")}>Xem tất cả</button> : tab !== "can_goi" && nhom.can_goi.length > 0 && <button type="button" className="nut" onClick={() => datTab("can_goi")}>Xem khách cần gọi</button>}</div>}
        </Cuon>
        {!t && yen.length > 0 && <p className="ondinh"><b>{yen.length} khách đủ tiền:</b>{yen.map((k) => <Link key={k.sme_id} to={`/ho-so/${k.sme_id}/ke-hoach`}>{tenKhach(k)}, {k.sme_id}</Link>)}</p>}
        <p className="sr-only" role="status">{loc.length + locYen.length} khách</p>
      </section>
      <Hop mo={!!xem} tu={tu1} tieuDe={xem ? tenKhach(xem) : ""} onDong={() => datChon("")}>
        {xem && <div className="goi">
          <div className="ai"><Vong d={xem.con} gap={xem.con <= HOM_NAY} /><div><p className="lon1 td">Thiếu {xem.moc !== xem.han && "tới "}<Chay key={xem.sme_id} v={xem.so_tien_thieu} f={so} /> triệu</p><p>{xem.sme_id}, {xem.moc === xem.han ? "hạn trả" : "bắt đầu thiếu"} {ngay(xem.moc)}</p></div>{LA_APP && <Nhac key={`n${xem.sme_id}`} id={xem.sme_id} viec={[viec!.ten, viec!.phu].filter(Boolean).join(", ")} />}</div>
          <p className="viec"><Icon n={viec!.n} /><span>{viec!.ten}{viec!.phu && xem.moc === xem.han && <small>{hoa(viec!.phu)}</small>}</span></p>
          {xem.dong_y === false ? <DongY key={xem.sme_id} id={xem.sme_id} xong={async () => { const d = `/ho-so/${xem.sme_id}/ke-hoach`; await sanKeHoach(d); await nav(d, { viewTransition: true }); }} /> : <MoHoSo k={xem} />}
        </div>}
      </Hop>
      {chi && <ChiDan xong={xongChi} />}
    </>
  );
}

/** Hàng tab có miếng nền trượt tới tab đang chọn. */
function Tab({ chon, children }: { chon: string; children: ReactNode }) {
  const r = useRef<HTMLDivElement>(null), [o, dat] = useState<{ left: number; top: number; width: number; height: number } | null>(null);
  useLayoutEffect(() => {
    const g = r.current!, tinh = () => {
      const e = g.querySelector<HTMLElement>("[aria-pressed=true]");
      dat(e && { left: e.offsetLeft, top: e.offsetTop, width: e.offsetWidth, height: e.offsetHeight });
    };
    tinh();
    const q = new ResizeObserver(tinh);
    q.observe(g);
    return () => q.disconnect();
  }, [chon]);
  return <div ref={r} className="tab" role="group" aria-label="Tình trạng hồ sơ">{o && <i className="truot" style={o} />}{children}</div>;
}

/** Chỉ có trong app: nhắc việc của khách này lúc 8:00 sáng mai. */
function Nhac({ id, viec }: { id: string; viec: string }) {
  const [s, dat] = useState("");
  return <button type="button" className="nut nhac" onClick={() => void nhacSangMai(id, viec).then((ok) => dat(ok ? "Đã đặt 8:00" : "Chưa có quyền"), () => dat("Chưa đặt được"))}><Icon n={s.startsWith("Đã") ? "duyet" : "chuong"} /><span aria-live="polite">{s || "Nhắc mai"}</span></button>;
}

/** Mở lại đúng bước đang làm dở; bản đã duyệt thì mở đúng đầu vào lúc duyệt. */
function MoHoSo({ k }: { k: ViecHomNayItem }) {
  const cu = doDang(k.sme_id), i = BUOC.findIndex(([d]) => d === cu?.buoc), daDuyet = k.tinh_trang === "da_duyet";
  const toi = `/ho-so/${k.sme_id}/${daDuyet ? `duyet${thamSo(k.dau_vao ?? {})}` : i > 0 ? `${cu!.buoc}${cu!.tim}` : `ke-hoach${cu?.tim ?? ""}`}`;
  useEffect(() => { void sanKeHoach(toi); }, [toi]);
  return <Link className="nut chinh" viewTransition to={toi}>{daDuyet ? <><Icon n="duyet" />Xem bản đã duyệt</> : i > 0 ? <><Icon n="toi" />Tiếp tục: {BUOC[i]![1]}</> : <><Icon n="ke" />Mở kế hoạch</>}</Link>;
}
