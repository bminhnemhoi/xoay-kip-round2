import { Link, useLocation, useParams } from "react-router";
import { api } from "../../api/client";
import { BaoLoi } from "../../components/chung";
import { Icon } from "../../components/Icon";
import { useKeHoach, useTai } from "../../lib/tai";
import { inTrang } from "../../lib/may";
import { ToKhach } from "./ToKhach";

/** Trang in: một tờ A4, in hoặc lưu PDF rồi RM tự gửi. */
export function CustomerPage() {
  const { id = "" } = useParams(), { search } = useLocation(), ke = useKeHoach(id), { query } = ke;
  const { data, loi, taiLai } = useTai(`ban-in/${id}/${JSON.stringify(query)}`, () => api.banChoKhach(id, query));
  const kh = ke.data, hong = loi ?? (kh ? null : ke.loi);
  return (
    <div className="trangin">
      <title>{`Tóm tắt ${id}, Xoay Kịp`}</title>
      <nav><Link className="nut" to={`/ho-so/${id}/duyet${search}`}><Icon n="lui" />Quay lại</Link>{data && kh && <button type="button" className="nut chinh" onClick={() => void inTrang(`Ke hoach ${id}`)}><Icon n="in" />In hoặc lưu PDF</button>}</nav>
      {data && kh ? <ToKhach b={data} kh={kh} /> : hong ? <BaoLoi loi={hong} thuLai={hong.status === 403 || hong.status === 404 ? undefined : () => { void taiLai(); void ke.taiLai(); }} /> : <div className="to xam" aria-busy="true"><span className="sr-only" role="status">Đang tải tờ cho khách</span></div>}
    </div>
  );
}
