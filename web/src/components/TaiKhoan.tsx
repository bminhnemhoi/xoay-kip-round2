import { useState, type FormEvent } from "react";
import { Link, useNavigate } from "react-router";
import { api, ApiError } from "../api/client";
import { chuCai, dangXuat, doiTen, usePhien } from "../lib/phien";
import { Hop } from "./chung";
import { Icon } from "./Icon";

/** Đồng xu có chữ cái của RM ở góc phải bảng việc. Bấm vào mở hộp tài khoản. */
export function TaiKhoan() {
  const { tk } = usePhien(), [tu, datTu] = useState<[number, number] | null>(null), nav = useNavigate(), [ra, datRa] = useState(false);
  if (!tk) return null;
  const chu = chuCai(tk.ten);
  const thoat = async () => {
    datRa(true);
    try { await dangXuat(); await nav("/gioi-thieu", { viewTransition: true }); } catch { datRa(false); }
  };
  return (
    <>
      <button type="button" className="c-xu td" aria-haspopup="dialog" aria-label={tk.dung_thu ? "Tài khoản, đang dùng thử" : `Tài khoản của ${tk.ten}`} onClick={(e) => { const b = e.currentTarget.getBoundingClientRect(); datTu([b.left + b.width / 2, b.top + b.height / 2]); }}>{chu || <Icon n="nguoi" />}</button>
      <Hop mo={!!tu} tu={tu} tieuDe={tk.dung_thu ? "Đang dùng thử" : "Tài khoản"} onDong={() => datTu(null)}>
        {tk.dung_thu ? <>
          <p>Việc bạn làm được ghi vào nhật ký dưới tên {tk.rm_id}. Tạo tài khoản để nhật ký ghi đúng mã của bạn.</p>
          <div className="nhomnut"><button type="button" className="nut" disabled={ra} onClick={() => void thoat()}>Thoát</button><Link className="nut chinh" to="/dang-ky" viewTransition>Tạo tài khoản</Link></div>
        </> : <>
          <Ten ten={tk.ten} />
          <dl className="o2"><div><dt>Email</dt><dd>{tk.email}</dd></div><div><dt>Mã RM trong nhật ký</dt><dd className="td">{tk.rm_id}</dd></div></dl>
          <MatKhau />
          <button type="button" className="nut" disabled={ra} onClick={() => void thoat()}>{ra ? "Đang thoát" : "Đăng xuất"}</button>
        </>}
      </Hop>
    </>
  );
}

function Ten({ ten }: { ten: string }) {
  const [t, dat] = useState(ten), [bao, datBao] = useState("");
  const luu = async (e: FormEvent) => { e.preventDefault(); try { await doiTen(t); datBao("Đã lưu"); } catch (x) { datBao(x instanceof ApiError ? x.thong_bao : "Chưa lưu được"); } };
  return <form className="c-doi" onSubmit={(e) => void luu(e)}><label className="c-o"><span>Họ tên</span><input value={t} maxLength={40} autoComplete="name" spellCheck={false} onChange={(e) => { dat(e.target.value); datBao(""); }} /></label><button className="nut" disabled={t.trim() === ten || t.trim().length < 2}>Lưu</button><p role="status">{bao}</p></form>;
}

function MatKhau() {
  const [bao, datBao] = useState<{ tot: boolean; chu: string } | null>(null), [gui, datGui] = useState(false);
  const luu = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const to = e.currentTarget, f = new FormData(to);
    datGui(true);
    try { await api.doiMatKhau(String(f.get("cu")), String(f.get("moi"))); to.reset(); datBao({ tot: true, chu: "Đã đổi. Máy khác phải đăng nhập lại." }); }
    catch (x) { datBao({ tot: false, chu: x instanceof ApiError ? x.thong_bao : "Chưa đổi được. Thử lại." }); }
    datGui(false);
  };
  return (
    <details className="c-mkm"><summary>Đổi mật khẩu<Icon n="cong" /></summary>
      <form onSubmit={(e) => void luu(e)}>
        <label className="c-o"><span>Mật khẩu hiện tại</span><input name="cu" type="password" autoComplete="current-password" required maxLength={128} /></label>
        <label className="c-o"><span>Mật khẩu mới, ít nhất 8 ký tự</span><input name="moi" type="password" autoComplete="new-password" required minLength={8} maxLength={128} /></label>
        {bao && <p className={bao.tot ? "c-tot" : "loi"} role="status">{bao.chu}</p>}
        <button className="nut" disabled={gui}>{gui ? "Đang đổi" : "Đổi mật khẩu"}</button>
      </form>
    </details>
  );
}
