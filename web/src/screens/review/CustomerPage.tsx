import { Link, useLocation, useParams } from "react-router";
import { api } from "../../api/client";
import { BaoLoi } from "../../components/chung";
import { Icon } from "../../components/Icon";
import { useTai, useThamSo } from "../../lib/tai";
import { ToKhach } from "./ToKhach";

/** Trang in: một tờ A4, in hoặc lưu PDF rồi RM tự gửi. */
export function CustomerPage() {
  const { id = "" } = useParams(), { search } = useLocation(), { query } = useThamSo();
  const { data, loi, taiLai } = useTai(`ban-in/${id}/${JSON.stringify(query)}`, () => api.banChoKhach(id, query));
  return (
    <div className="trangin">
      <title>{`Tóm tắt ${id}, Xoay Kịp`}</title>
      <nav><Link className="nut" to={`/ho-so/${id}/duyet${search}`}><Icon n="lui" />Quay lại</Link>{data && <button type="button" className="nut chinh" onClick={() => print()}><Icon n="in" />In hoặc lưu PDF</button>}</nav>
      {data ? <ToKhach b={data} /> : loi ? <BaoLoi loi={loi} thuLai={loi.status === 403 || loi.status === 404 ? undefined : () => void taiLai()} /> : <div className="to xam" aria-busy="true"><span className="sr-only" role="status">Đang tải tờ cho khách</span></div>}
    </div>
  );
}
