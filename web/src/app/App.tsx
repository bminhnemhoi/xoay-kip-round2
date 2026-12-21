import type { ReactNode } from "react";
import { createBrowserRouter, Link, Outlet, useParams } from "react-router";
import { RouterProvider } from "react-router/dom";
import { Negotiation } from "../screens/negotiation/Negotiation";
import { Plan } from "../screens/plan/Plan";
import { CustomerPage } from "../screens/review/CustomerPage";
import { Review } from "../screens/review/Review";
import { Today } from "../screens/today/Today";
import { Canh } from "./Canh";
import { HoSo, type BoHoSo } from "./HoSo";

const man = (M: (b: BoHoSo) => ReactNode, ten: string) => function Man() {
  const { id = "" } = useParams();
  return <><title>{`${ten} ${id}, Xoay Kịp`}</title><HoSo key={id} id={id}>{(b) => <M {...b} />}</HoSo></>;
};
const ManKe = man(Plan, "Kế hoạch"), ManDam = man(Negotiation, "Xin giãn"), ManDuyet = man(Review, "Duyệt");
const KhongCo = () => <main><Canh><div className="giua"><div className="o baoloi"><h1 className="td">Không có trang này</h1><Link className="nut chinh" to="/">Về Hôm nay</Link></div></div></Canh></main>;

const router = createBrowserRouter([
  {
    element: <main><Outlet /></main>, errorElement: <KhongCo />, children: [
      { path: "/", element: <Today /> },
      { path: "/ho-so/:id/ke-hoach", element: <ManKe /> },
      { path: "/ho-so/:id/dam-phan", element: <ManDam /> },
      { path: "/ho-so/:id/duyet", element: <ManDuyet /> },
    ],
  },
  { path: "/ho-so/:id/ban-cho-khach", element: <CustomerPage /> },
  { path: "*", element: <KhongCo /> },
]);
export const App = () => <RouterProvider router={router} />;
