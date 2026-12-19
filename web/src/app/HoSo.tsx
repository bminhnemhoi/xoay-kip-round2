import { useState, type ReactNode } from "react";
import { Link } from "react-router";
import { api, ApiError } from "../api/client";
import type { KeHoach, KeHoachQuery } from "../api/types";
import { BaoLoi, DangTai } from "../components/chung";
import { Icon } from "../components/Icon";
import { MAU, noTu } from "../lib/hat";
import { useKeHoach } from "../lib/tai";
import { Canh, KhachTiep } from "./Canh";

export interface BoHoSo { kh: KeHoach; id: string; query: KeHoachQuery; doi: (q: KeHoachQuery) => void; taiLai: () => Promise<void>; dang: boolean }

/** Lo các trạng thái chung của màn hồ sơ: đang tải, chưa đồng ý, lỗi. Có kế hoạch mới vẽ màn. */
export function HoSo({ id, children }: { id: string; children: (b: BoHoSo) => ReactNode }) {
  const { data, loi, dang, query, doi, taiLai } = useKeHoach(id);
  if (data) return <>{children({ kh: data, id, query, doi, taiLai, dang })}{loi && <p className="baonoi" role="alert">{loi.thong_bao}<button type="button" onClick={() => void taiLai()}>Thử lại</button></p>}</>;
  return (
    <Canh phai={<KhachTiep />}>
      <div className="giua">
        {loi?.ma === "chua_dong_y" ? <DongY id={id} xong={taiLai} />
          : loi ? <BaoLoi loi={loi} thuLai={loi.status === 404 ? undefined : () => void taiLai()}><Link className="nut" to="/">Về Hôm nay</Link></BaoLoi>
          : <DangTai chu="Đang tải hồ sơ" />}
      </div>
    </Canh>
  );
}

function DongY({ id, xong }: { id: string; xong: () => Promise<void> }) {
  const [a, datA] = useState(false), [b, datB] = useState(false), [gui, datGui] = useState(false), [loi, datLoi] = useState("");
  return (
    <form className="o dongy vao" onSubmit={async (e) => {
      e.preventDefault();
      const nut = e.currentTarget.querySelector(".chinh")!;
      datGui(true); datLoi("");
      try { await api.dongY(id, { dung_du_lieu: a, tra_cuu_cic: b }); noTu(nut, MAU.nut); await xong(); }
      catch (x) { datLoi(x instanceof ApiError ? x.thong_bao : "Chưa lưu được. Thử lại."); datGui(false); }
    }}>
      <div><h1 className="td">Khách {id} đã đồng ý chưa?</h1><p>Cần cả hai mới xem được kế hoạch.</p></div>
      <label><input type="checkbox" checked={a} onChange={(e) => datA(e.target.checked)} /><span><b>Dùng dữ liệu tài chính</b>Dòng tiền, hóa đơn, sao kê</span></label>
      <label><input type="checkbox" checked={b} onChange={(e) => datB(e.target.checked)} /><span><b>Tra cứu CIC</b>Xem nhóm nợ, bản thử chỉ giả lập</span></label>
      {loi && <p className="loi" role="alert">{loi}</p>}
      <button className="nut chinh" disabled={!a || !b || gui}>{gui ? <><i className="quay" />Đang lưu</> : <><Icon n="duyet" />Lưu và xem kế hoạch</>}</button>
    </form>
  );
}
