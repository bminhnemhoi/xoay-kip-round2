import { lazy, Suspense, type ReactNode } from "react";
import { createBrowserRouter, Link, Navigate, Outlet, ScrollRestoration, useLocation, useParams } from "react-router";
import { RouterProvider } from "react-router/dom";
import { sangMan } from "../lib/chuyen-man";
import { usePhien } from "../lib/phien";
import { Negotiation } from "../screens/negotiation/Negotiation";
import { Plan } from "../screens/plan/Plan";
import { CustomerPage } from "../screens/review/CustomerPage";
import { Review } from "../screens/review/Review";
import { Today } from "../screens/today/Today";
import { VaoCua } from "../screens/vao/VaoCua";
import { Canh } from "./Canh";
import { HoSo, type BoHoSo } from "./HoSo";

/** Trang giới thiệu mang theo cảnh 3D, tách riêng để người đã vào app không phải tải. */
const Landing = lazy(() => import("../screens/landing/Landing"));

const MAN: Record<string, [(b: BoHoSo) => ReactNode, string]> = { "ke-hoach": [Plan, "Kế hoạch"], "dam-phan": [Negotiation, "Xin giãn"], duyet: [Review, "Duyệt"] };
/** Một khung cho cả ba bước: chuyển bước giữ nguyên dữ liệu của khách, không tải lại từ đầu. */
function ManHoSo() {
  const { id = "", buoc = "" } = useParams(), m = MAN[buoc];
  if (!m) return <TrangLa />;
  const [M, ten] = m;
  return <><title>{`${ten} ${id}, Xoay Kịp`}</title><HoSo key={id} id={id}>{(b) => <M {...b} />}</HoSo></>;
}
const TrangLa = () => <Canh><div className="giua"><div className="o baoloi"><h1 className="td">Không có trang này</h1><Link className="nut chinh" to="/">Về Hôm nay</Link></div></div></Canh>;
const KhongCo = () => <main><TrangLa /></main>;

/** Màn nào có dữ liệu khách thì phải vào cửa trước. Vào xong thì quay lại đúng trang đang định mở. */
function CanVao() {
  const { tk, dang, het } = usePhien(), { pathname, search } = useLocation();
  if (tk) return <Outlet />;
  if (dang) return <main><Canh><span className="sr-only" role="status">Đang mở</span></Canh></main>;
  return <Navigate replace to={pathname === "/" && !search && !het ? "/gioi-thieu" : `/dang-nhap?tiep=${encodeURIComponent(pathname + search)}`} />;
}
const Goc = () => <><Outlet /><ScrollRestoration getKey={(l) => l.pathname} /></>;

const router = createBrowserRouter([
  {
    element: <Goc />, errorElement: <KhongCo />, children: [
      { path: "/gioi-thieu", element: <Suspense fallback={null}><Landing /></Suspense> },
      { path: "/dang-nhap", element: <VaoCua /> },
      { path: "/dang-ky", element: <VaoCua /> },
      {
        element: <CanVao />, children: [
          { element: <main><Outlet /></main>, children: [{ path: "/", element: <Today /> }, { path: "/ho-so/:id/:buoc", element: <ManHoSo /> }] },
          { path: "/ho-so/:id/ban-cho-khach", element: <CustomerPage /> },
        ],
      },
      { path: "*", element: <KhongCo /> },
    ],
  },
]);
sangMan(router.state.location.pathname);
router.subscribe((s) => sangMan(s.location.pathname));
export const App = () => <RouterProvider router={router} />;
