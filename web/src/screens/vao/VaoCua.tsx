import { useEffect, useLayoutEffect, useRef, useState, type FormEvent } from "react";
import { Link, Navigate, useLocation, useNavigate, useSearchParams } from "react-router";
import { ApiError } from "../../api/client";
import { DongMuc, XuNho } from "../../components/chung";
import { Icon } from "../../components/Icon";
import { itDong, MAU, no } from "../../lib/hat";
import { chuCai, dangKy, dangNhap, dungThu, usePhien } from "../../lib/phien";
import { sanDanhSach } from "../../lib/tai";
import { useLac } from "./lac";

type O = "ten" | "email" | "mat_khau" | "ma_moi";
const cho = (ms: number) => new Promise((r) => setTimeout(r, ms));
/** Chỉ nhận đường dẫn trong web này. */
const duongTrong = (s: string | null) => s && /^\/(?![/\\])/.test(s) ? s : "/";

/** Đăng nhập và tạo tài khoản: một tờ khai bên phải, thẻ RM bên trái in tên ngay khi gõ. */
export function VaoCua() {
  const { pathname } = useLocation(), moi = pathname === "/dang-ky", [q] = useSearchParams(), nav = useNavigate();
  const { tk, dang, het, canMaMoi, choDungThu } = usePhien();
  const [ten, datTen] = useState(""), [email, datEmail] = useState(""), [mk, datMk] = useState(""), [ma, datMa] = useState(""), [hien, datHien] = useState(false);
  const [gui, datGui] = useState<"" | "vao" | "thu">(""), [loi, datLoi] = useState<{ o?: O; chu: string } | null>(null), [xong, datXong] = useState(false), [quen, datQuen] = useState(false);
  const the = useRef<HTMLDivElement>(null), to = useRef<HTMLFormElement>(null), day = useLac(the);
  useEffect(() => { datLoi(null); datQuen(false); if (matchMedia("(hover:hover)").matches) to.current?.querySelector<HTMLElement>(moi ? "[name=ten]" : "[name=email]")?.focus({ preventScroll: true }); }, [moi]);

  useLayoutEffect(() => () => { document.documentElement.dataset.tu = "c-cua"; }, []);

  // Đã có tài khoản và không phải vừa vào xong ở đây thì khỏi điền lại.
  if (tk && !tk.dung_thu && !dang && !gui && !xong) return <Navigate to={duongTrong(q.get("tiep"))} replace />;

  const sai = (o: O | undefined, chu: string) => {
    datLoi({ o, chu });
    if (o) to.current?.querySelector<HTMLElement>(`[name=${o}]`)?.focus();
    if (!itDong()) to.current?.animate([0, -9, 7, -5, 3, 0].map((x) => ({ transform: `translateX(${x}px)` })), { duration: 320, easing: "ease-out" });
    day(5);
  };
  const vaoTrong = async (lanDau: boolean) => {
    datXong(true);
    day(-9);
    const b = the.current?.querySelector(".c-anh")?.getBoundingClientRect();
    if (b) no(b.left + b.width / 2, b.top + b.height / 2, MAU.nut, 26, 1);
    // Kịp nhìn thấy mã RM vừa in lên thẻ, và danh sách về xong thì sang thẳng, không qua khung xám.
    await Promise.all([sanDanhSach(), itDong() ? null : cho(moi ? 1250 : 700)]);
    await nav(duongTrong(q.get("tiep")), { viewTransition: true, replace: true, state: lanDau ? { moi: true } : null });
  };
  const nop = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const f = new FormData(e.currentTarget), giu = f.has("giu"), maMoi = String(f.get("ma_moi") ?? "");
    if (moi && ten.trim().length < 2) return sai("ten", "Tên từ 2 đến 40 ký tự.");
    if (!/^[^@\s]+@[^@\s.]+(\.[^@\s.]+)+$/.test(email.trim())) return sai("email", "Email chưa đúng dạng, ví dụ ten@nganhang.vn.");
    if (mk.length < (moi ? 8 : 1)) return sai("mat_khau", moi ? "Mật khẩu từ 8 ký tự." : "Nhập mật khẩu.");
    if (moi && canMaMoi && !maMoi.trim()) return sai("ma_moi", "Nhập mã mời của ngân hàng.");
    datGui("vao"); datLoi(null);
    try {
      if (moi) await dangKy({ ten, email, mat_khau: mk, giu, ma_moi: maMoi }); else await dangNhap({ email, mat_khau: mk, giu });
      await vaoTrong(moi);
    } catch (x) { datGui(""); if (x instanceof ApiError) sai(x.truong[0] as O | undefined, x.thong_bao); else sai(undefined, "Chưa gửi được. Thử lại."); }
  };
  const thu = async () => {
    datGui("thu"); datLoi(null);
    try { await dungThu(); await vaoTrong(true); } catch (x) { datGui(""); sai(undefined, x instanceof ApiError ? x.thong_bao : "Chưa vào được. Thử lại."); }
  };
  const o = (n: O, nhan: string, gt: string, dat: (s: string) => void, them: Record<string, unknown>) => (
    <label className={`c-o${loi?.o === n ? " sai" : ""}`}><span>{nhan}</span><input name={n} value={gt} onChange={(e) => { dat(e.target.value); if (loi) datLoi(null); day(e.target.value.length % 2 ? 1.1 : -1.1); }} aria-invalid={loi?.o === n} aria-describedby={loi?.o === n ? "loi-vao" : undefined} {...them} /></label>
  );
  const hienTen = (xong && tk?.ten) || (moi ? ten.trim() : ""), chu = xong && tk ? chuCai(tk.ten) : chuCai(ten) && moi ? chuCai(ten) : moi ? "" : email.trim().charAt(0).toUpperCase();
  return (
    <div className="c-cua g-rung"><DongMuc />
      <title>{moi ? "Tạo tài khoản, Xoay Kịp" : "Đăng nhập, Xoay Kịp"}</title>
      <header className="c-dinh"><Link to="/gioi-thieu" className="td ten-app" viewTransition><XuNho />Xoay Kịp</Link><Link to="/gioi-thieu" className="tron lui" viewTransition><Icon n="lui" /><span>Trang giới thiệu</span></Link></header>
      <main className="c-san">
        <div className="c-the" ref={the} aria-hidden="true">
          <i className="c-day" />
          <div className={`c-mat${xong ? " xong" : ""}`}>
            <i className="c-lo" />
            <p className="td"><XuNho />Xoay Kịp</p>
            <span className="c-anh td">{chu ? <b key={chu}>{chu}</b> : <Icon n="nguoi" />}</span>
            <strong className={`td${hienTen ? "" : " trong"}`}>{hienTen || (xong ? "Dùng thử" : moi ? "Tên của bạn" : "Chào bạn trở lại")}</strong>
            <small>Nhân viên quan hệ khách hàng</small>
            <footer><span>Mã RM</span>{xong && tk ? <b className="td in">{tk.rm_id}</b> : <b className="td">{moi ? "Cấp khi tạo" : "RM-····"}</b>}</footer>
          </div>
        </div>
        <form className="o c-to" ref={to} onSubmit={(e) => void nop(e)} noValidate>
          <nav aria-label="Vào web"><i className={moi ? "phai" : ""} />{([["/dang-nhap", "Đăng nhập"], ["/dang-ky", "Tạo tài khoản"]] as const).map(([d, t]) => <Link key={d} to={{ pathname: d, search: q.toString() }} replace aria-current={pathname === d ? "page" : undefined}>{t}</Link>)}</nav>
          <h1 className="td">{moi ? "Tạo tài khoản RM" : "Vào bảng việc"}</h1>
          <div className={`c-gap${moi ? " mo1" : ""}`} inert={!moi}><div>{o("ten", "Họ tên", ten, datTen, { autoComplete: "name", maxLength: 40, spellCheck: false, disabled: !moi })}</div></div>
          {o("email", "Email công việc", email, datEmail, { type: "email", autoComplete: "username", inputMode: "email", maxLength: 120, spellCheck: false })}
          <div className="c-mk">{o("mat_khau", "Mật khẩu", mk, datMk, { type: hien ? "text" : "password", autoComplete: moi ? "new-password" : "current-password", maxLength: 128 })}<button type="button" aria-pressed={hien} aria-label={hien ? "Ẩn mật khẩu" : "Hiện mật khẩu"} onClick={() => datHien(!hien)}><Icon n={hien ? "matdong" : "mat"} /></button></div>
          <div className={`c-gap${moi ? " mo1" : ""}`} inert={!moi}><div><p className={`c-dai${mk.length >= 8 ? " du" : ""}`}><i><u style={{ scale: `${Math.min(1, mk.length / 8)} 1` }} /></i><span role="status">{mk.length >= 8 ? <><Icon n="duyet" />Đủ dài</> : mk ? `Còn ${8 - mk.length} ký tự` : "Ít nhất 8 ký tự"}</span></p>{canMaMoi && o("ma_moi", "Mã mời của ngân hàng", ma, datMa, { autoComplete: "off", disabled: !moi })}</div></div>
          <div className="c-phu"><label className="chon1"><input type="checkbox" name="giu" />Giữ đăng nhập 30 ngày</label>{!moi && <button type="button" className="lk" aria-expanded={quen} onClick={() => datQuen(!quen)}>Quên mật khẩu</button>}</div>
          {het && !moi && !loi && <p className="c-quen" role="status">Phiên đăng nhập đã hết. Vào lại để làm tiếp chỗ đang dở.</p>}
          {quen && <p className="c-quen">Nhờ người quản trị máy chủ đặt lại. Bạn sẽ nhận một mật khẩu tạm rồi tự đổi trong hộp Tài khoản.</p>}
          {loi && <p className="loi" role="alert" id="loi-vao">{loi.chu}</p>}
          <button className="nut chinh" disabled={!!gui}>{xong && gui === "vao" ? <><Icon n="duyet" />Đang mở bảng việc</> : gui === "vao" ? <><i className="quay" />{moi ? "Đang tạo" : "Đang vào"}</> : moi ? "Tạo tài khoản" : "Đăng nhập"}</button>
          {choDungThu && <p className="c-thu">Chỉ muốn xem qua?<button type="button" className="lk" disabled={!!gui} onClick={() => void thu()}>{gui === "thu" ? "Đang mở" : "Dùng thử, không cần tài khoản"}</button></p>}
        </form>
      </main>
    </div>
  );
}
