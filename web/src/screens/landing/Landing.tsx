import { useEffect, useLayoutEffect, useRef, useState, type MouseEvent } from "react";
import { Link, useNavigate } from "react-router";
import { DongMuc, XuNho } from "../../components/chung";
import { Icon } from "../../components/Icon";
import { doiCanh } from "../../lib/doi-canh";
import { dungThu, usePhien } from "../../lib/phien";
import { sanDanhSach } from "../../lib/tai";
import { BonViec } from "./BonViec";
import { DocTin } from "./DocTin";
import { KipTre } from "./KipTre";
import { TachSo } from "./TachSo";

const MUC: [string, string][] = [["cach-lam", "Cách làm"], ["ai", "AI đọc tin"], ["nguon-so", "Nguồn số"], ["hoi-dap", "Hỏi đáp"]];
const HOI: [string, string][] = [
  ["Ai dùng Xoay Kịp?", "Nhân viên quan hệ khách hàng (RM) của ngân hàng. Chủ doanh nghiệp không cần tài khoản, họ nhận bản một trang sau khi RM duyệt."],
  ["Web có duyệt khoản vay không?", "Không. Web so ngày tiền về, phí và điều kiện của từng cách. Cho vay hay không vẫn theo quy trình thẩm định của ngân hàng."],
  ["Khi nào web khuyên không nên vay?", "Web xét năm tín hiệu rủi ro, ví dụ lỗ từ hoạt động chính hoặc nợ xấu. Từ hai tín hiệu trở lên thì kết luận là không nên vay, kèm việc nên làm thay."],
  ["AI đọc sai tin thì sao?", "Mỗi con số AI lấy ra phải có đúng trong tin gốc. Không khớp hoặc chưa chắc thì web chuyển cho RM. Lời hứa chỉ vào kế hoạch sau khi RM xác nhận."],
  ["Web có tự nhắn cho khách hay nhà cung cấp không?", "Không. Web soạn sẵn tin và bản in, RM đọc lại rồi tự gửi."],
  ["Có ưu tiên gói vay của VPBank không?", "Không. Mọi gói xếp theo cùng một cách tính. Gói đứng đầu không phải của VPBank thì web hiện thêm gói VPBank gần nhất để RM so."],
];

/** Vị trí cuộn mà phần đó hiện trọn, ngay dưới đầu trang. */
const diem = (s: HTMLElement) => s.id === "dau" ? 0 : s.offsetTop - 68;

/** Trang giới thiệu cho người chưa đăng nhập. Không gọi API khách nào: mọi con số ở đây là ví dụ và có ghi rõ. */
export function Landing() {
  const { tk, choDungThu } = usePhien(), nav = useNavigate(), [gui, datGui] = useState(false), [loi, datLoi] = useState(""), [o, datO] = useState(""), r = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const ds = [...r.current!.querySelectorAll<HTMLElement>("section[id]")];
    const f = () => datO(ds.findLast((s) => scrollY >= diem(s) - innerHeight * 0.45)?.id ?? "dau");
    const m = location.hash && document.getElementById(location.hash.slice(1));
    if (m && r.current!.contains(m)) scrollTo({ top: diem(m), behavior: "instant" });
    f();
    addEventListener("scroll", f, { passive: true });
    return () => removeEventListener("scroll", f);
  }, []);
  const toi = (e: MouseEvent<HTMLAnchorElement>, m: string) => {
    if (e.ctrlKey || e.metaKey || e.shiftKey || e.button) return;
    e.preventDefault();
    const s = document.getElementById(m)!;
    history.replaceState(history.state, "", m === "dau" ? location.pathname : `#${m}`);
    doiCanh(() => { scrollTo({ top: diem(s), behavior: "instant" }); datO(m); s.focus({ preventScroll: true }); });
  };
  useLayoutEffect(() => () => { document.documentElement.dataset.tu = "g-trang"; }, []);
  const thu = async () => {
    datGui(true); datLoi("");
    try { await dungThu(); await sanDanhSach(); await nav("/", { viewTransition: true, state: { moi: true } }); }
    catch { datLoi("Chưa vào được. Kiểm tra mạng rồi thử lại."); datGui(false); }
  };
  const nut = tk ? <Link className="nut chinh" to="/" viewTransition><Icon n="toi" />Vào bảng việc</Link>
    : <><Link className="nut chinh" to="/dang-ky" viewTransition>Tạo tài khoản</Link>{choDungThu && <button type="button" className="nut toi" disabled={gui} onClick={() => void thu()}>{gui ? <><i className="quay" />Đang mở</> : "Dùng thử"}</button>}</>;
  return (
    <div className="g-trang" ref={r} data-o={o || "dau"}>
      <title>Xoay Kịp, trợ lý vốn lưu động cho RM</title>
      <header className="g-dinh">
        <a href="#dau" className="td ten-app" onClick={(e) => toi(e, "dau")}><XuNho />Xoay Kịp</a>
        <nav aria-label="Trong trang">{MUC.map(([m, t]) => <a key={m} href={`#${m}`} onClick={(e) => toi(e, m)} aria-current={o === m ? "true" : undefined}>{t}</a>)}</nav>
        <div>{tk ? <Link className="tron" to="/" viewTransition>Vào bảng việc<Icon n="toi" /></Link> : <><Link className="g-vao" to="/dang-nhap" viewTransition>Đăng nhập</Link><Link className="nut chinh" to="/dang-ky" viewTransition>Tạo tài khoản</Link></>}</div>
      </header>
      <main className="g-chinh">
        <section className="g-dau" id="dau" tabIndex={-1} onFocus={(e) => { if (e.target !== e.currentTarget && scrollY > innerHeight * 0.4) scrollTo({ top: 0, behavior: "instant" }); }}><DongMuc />
          <div className="g-mo">
            <h1 className="td"><span>Khách sắp thiếu tiền,</span> <span>gọi trước khi trễ hạn</span></h1>
            <div><p>Xoay Kịp giúp nhân viên ngân hàng (RM) biết doanh nghiệp nhỏ thiếu tiền hôm nào, cách nào trả nhà cung cấp kịp hạn, và khi nào không nên vay.</p><div className="nhomnut">{nut}</div>{loi && <p className="g-loi" role="alert">{loi}</p>}</div>
          </div>
          <KipTre />
        </section>
        <BonViec />
        <DocTin />
        <TachSo />
        <section className="g-hoi" id="hoi-dap" tabIndex={-1}><h2 className="td">Hỏi đáp</h2><div>{HOI.map(([h, d]) => <details key={h} name="hoi"><summary className="td">{h}<Icon n="cong" /></summary><p>{d}</p></details>)}</div></section>
        <section className="g-cuoi g-rung" id="vao"><DongMuc /><div className="g-dich" aria-hidden="true"><b>Hạn trả</b><i><Icon n="duyet" /></i></div><h2 className="td">Xem hôm nay cần gọi ai trước</h2><div className="nhomnut">{nut}</div>{!tk && choDungThu && <p>Dùng thử vào thẳng, không cần tài khoản.</p>}
          <footer>Bản thử nghiệm. Khách hàng và số liệu trong web là dữ liệu mô phỏng. Kế hoạch là gợi ý cho RM, chưa phải phê duyệt khoản vay.</footer></section>
      </main>
    </div>
  );
}
