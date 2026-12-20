import type { BanChoKhach, KeHoach } from "../../api/types";
import { ngay, ngayDu, so, thayMa, trieu } from "../../lib/dinh-dang";

const SO_TUAN = 8;
/** Gom các dòng "- ..." vào dòng đứng trước, để mỗi việc lớn chỉ có một số thứ tự. */
const gom = (dong: string[]) => dong.reduce<{ viec: string; con: string[] }[]>((r, x) => {
  if (x.startsWith("- ") && r.length) r[r.length - 1]!.con.push(x.slice(2)); else r.push({ viec: x, con: [] });
  return r;
}, []);

/** Tờ một trang cho khách. Không có giá trần, nhóm nợ hay lời khuyên nội bộ. Số dư theo tuần lấy từ kế hoạch đã duyệt. */
export function ToKhach({ b, kh }: { b: BanChoKhach; kh: KeHoach }) {
  const pt = kh.phan_tich, t = pt.tuan.slice(0, SO_TUAN), max = Math.max(1, ...t.map((x) => Math.abs(x.so_du))), am = t.some((x) => x.so_du < 0), tren = t.some((x) => x.so_du > 0) ? Math.max(0, ...t.map((x) => x.so_du)) / max : 0, duoi = am ? Math.max(...t.map((x) => -x.so_du)) / max : 0;
  const H = 96 / (tren + duoi || 1);
  return (
    <article className="to">
      <header><b className="td">Xoay Kịp</b><span>{b.sme_id}, {ngayDu(b.ngay)}</span></header>
      <h2 className="td">{b.tieu_de}</h2>
      {!!b.so_tien_thieu && <p className="chinh1">Dự báo thiếu <b className="td">{trieu(b.so_tien_thieu)}</b>{b.thieu_tu && <> từ {ngay(b.thieu_tu)}{b.thieu_den && <> tới {ngay(b.thieu_den)}</>}</>}.{b.khoan_tra && <> Khoản lớn nhất: trả {b.khoan_tra.nha_cung_cap} {trieu(b.khoan_tra.so_tien)}, hạn {ngay(b.khoan_tra.han)}.</>} Tính cả {trieu(pt.muc_dem)} dự phòng thì cần thêm {trieu(pt.nhu_cau)}.</p>}
      {!b.so_tien_thieu && <p className="chinh1">{pt.nhu_cau ? `Tài khoản không âm nhưng xuống dưới mức dự phòng ${trieu(pt.muc_dem)}; cần thêm ${trieu(pt.nhu_cau)} để giữ mức đó.` : `Dự báo ${pt.tuan.length} tuần tới tài khoản không bị thiếu tiền.`}</p>}
      {t.length > 0 && <figure role="img" aria-label={`Số dư theo tuần: ${t.map((x) => `${ngay(x.tu)} ${so(x.so_du)} triệu`).join(", ")}`}>
        <div className="cot" style={{ gridTemplateColumns: `repeat(${t.length},minmax(0,1fr))` }}>{t.map((x) => <div key={x.tu}><span style={{ height: tren * H + 16 }}>{x.so_du >= 0 && <><small>{so(x.so_du)}</small><i style={{ height: (x.so_du / max) * H }} /></>}</span><span className="am" style={{ height: duoi * H + (am ? 16 : 0) }}>{x.so_du < 0 && <><i style={{ height: (-x.so_du / max) * H }} /><small>−{so(-x.so_du)}</small></>}</span><em>{ngay(x.tu)}</em></div>)}</div>
        <figcaption>Số dư dự báo cuối mỗi tuần nếu chưa làm gì thêm, triệu đồng</figcaption>
      </figure>}
      <h3>Việc cần làm</h3><ol>{gom(b.cac_buoc).map(({ viec, con }) => <li key={viec}><div>{thayMa(viec, kh)}{con.length > 0 && <ul>{con.map((x) => <li key={x}>{thayMa(x, kh)}</li>)}</ul>}</div></li>)}</ol>
      {b.luu_y.length > 0 && <p className="luu">Lưu ý: {b.luu_y.map((x) => `${thayMa(x, kh)}.`).join(" ")}</p>}
      <footer>{b.cam_ket}</footer>
    </article>
  );
}
