import { useEffect, useState, type ReactNode } from "react";
import { Link } from "react-router";
import { api, ApiError } from "../api/client";
import type { KeHoach, KeHoachQuery } from "../api/types";
import { BaoLoi, DangTai } from "../components/chung";
import { Icon } from "../components/Icon";
import { ngay, trieu } from "../lib/dinh-dang";
import { MAU, noTu } from "../lib/hat";
import { bay } from "../lib/phien";
import { useDanhSach, useKeHoach } from "../lib/tai";
import { Canh, KhachTiep, KhCtx } from "./Canh";

export interface BoHoSo { kh: KeHoach; id: string; query: KeHoachQuery; doi: (q: KeHoachQuery) => void; taiLai: () => Promise<void>; dang: boolean }

/** Lo các trạng thái chung của màn hồ sơ: đang tải, chưa đồng ý, lỗi. Có kế hoạch mới vẽ màn. */
export function HoSo({ id, children }: { id: string; children: (b: BoHoSo) => ReactNode }) {
  const { data, loi, dang, query, doi, taiLai } = useKeHoach(id);
  useEffect(() => { bay.khach = id; }, [id]);
  if (data) return <KhCtx value={data}>{children({ kh: data, id, query, doi, taiLai, dang })}{loi && loi.ma !== "khong_chon_duoc" && <p className="baonoi" role="alert">{loi.thong_bao}<button type="button" onClick={() => void taiLai()}>Thử lại</button></p>}</KhCtx>;
  return (
    <Canh phai={<KhachTiep />}>
      <div className="giua">
        {loi?.ma === "chua_dong_y" ? <TheDongY id={id} xong={taiLai} />
          : loi && loi.ma !== "khong_chon_duoc" ? <BaoLoi loi={loi} thuLai={loi.status === 404 ? undefined : () => void taiLai()}><Link className="nut" to="/">Về Hôm nay</Link></BaoLoi>
          : <DangTai chu="Đang tải hồ sơ" />}
      </div>
    </Canh>
  );
}

/** Mở thẳng bằng địa chỉ khi khách chưa đồng ý: vẫn thấy số của khách, kèm hai ô đồng ý. */
function TheDongY({ id, xong }: { id: string; xong: () => Promise<void> }) {
  const k = useDanhSach().data?.khach.find((x) => x.sme_id === id);
  return (
    <section className="o dongy vao">
      <h1 className="td">{id}</h1>
      {k?.han && <dl className="o2"><div><dt>Dự báo thiếu</dt><dd className="td">{trieu(k.so_tien_thieu)}</dd></div><div><dt>Hạn trả</dt><dd className="td">{ngay(k.han)}</dd></div></dl>}
      <DongY id={id} xong={xong} />
    </section>
  );
}

/** Hai ô đồng ý. Đủ cả hai thì nút mới sáng. */
export function DongY({ id, xong }: { id: string; xong: () => Promise<void> | void }) {
  const [a, datA] = useState(false), [b, datB] = useState(false), [gui, datGui] = useState(false), [loi, datLoi] = useState("");
  return (
    <form className="hoidy" onSubmit={async (e) => {
      e.preventDefault();
      const nut = e.currentTarget.querySelector(".chinh")!;
      datGui(true); datLoi("");
      try { await api.dongY(id, { dung_du_lieu: a, tra_cuu_cic: b }); noTu(nut, MAU.nut); await xong(); }
      catch (x) { datLoi(x instanceof ApiError ? x.thong_bao : "Chưa lưu được. Thử lại."); datGui(false); }
    }}>
      <fieldset><legend>Khách đồng ý tra cứu cả hai</legend>
        <label><input type="checkbox" checked={a} onChange={(e) => datA(e.target.checked)} />Dữ liệu tài chính</label>
        <label><input type="checkbox" checked={b} onChange={(e) => datB(e.target.checked)} />CIC (giả lập)</label>
      </fieldset>
      {loi && <p className="loi" role="alert">{loi}</p>}
      <button className="nut chinh" disabled={!a || !b || gui}>{gui ? <><i className="quay" />Đang lưu</> : <><Icon n="ke" />Mở kế hoạch</>}</button>
    </form>
  );
}
