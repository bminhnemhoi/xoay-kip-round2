import type { BanChoKhach, KeHoach } from "../../api/types";
import { BangNguon } from "../../components/chung";
import { goi, ngay, ngayDu, so, tachNguon, thayMa, trieu } from "../../lib/dinh-dang";

const SO_TUAN = 8;
/** Tờ một trang cho khách. Không có giá trần, nhóm nợ hay lời khuyên nội bộ. Số dư theo tuần lấy từ kế hoạch đã duyệt. */
export function ToKhach({ b, kh }: { b: BanChoKhach; kh: KeHoach }) {
  const pt = kh.phan_tich, t = pt.tuan.slice(0, SO_TUAN), max = Math.max(1, ...t.map((x) => Math.abs(x.so_du))), am = t.some((x) => x.so_du < 0), tren = t.some((x) => x.so_du > 0) ? Math.max(0, ...t.map((x) => x.so_du)) / max : 0, duoi = am ? Math.max(...t.map((x) => -x.so_du)) / max : 0;
  const nop = kh.khuyen_nghi.nop_ho_so_cham_nhat, han = pt.nguyen_nhan?.han;
  const H = 96 / (tren + duoi || 1);
  return (
    <article className="to">
      <header><b className="td">Cypabos</b><span>{b.sme_id}, {ngayDu(b.ngay)}</span></header>
      <h2 className="td">{b.tieu_de}</h2>
      {!!b.so_tien_thieu && <p className="chinh1">Dự báo thiếu <b className="td">{trieu(b.so_tien_thieu)}</b>{b.thieu_tu && <> từ {ngay(b.thieu_tu)}{b.thieu_den && <> tới {ngay(b.thieu_den)}</>}</>}.{b.khoan_tra && <> Khoản lớn nhất: trả {goi(b.khoan_tra.nha_cung_cap)} {trieu(b.khoan_tra.so_tien)}, hạn {ngay(b.khoan_tra.han)}.</>} Tính cả {trieu(pt.muc_dem)} dự phòng thì cần thêm {trieu(pt.nhu_cau)}.</p>}
      {!b.so_tien_thieu && <p className="chinh1">{pt.nhu_cau ? `Tài khoản không âm nhưng xuống dưới mức dự phòng ${trieu(pt.muc_dem)}; cần thêm ${trieu(pt.nhu_cau)} để giữ mức đó.` : `Dự báo ${pt.tuan.length} tuần tới tài khoản không bị thiếu tiền.`}</p>}
      {nop && han && nop <= han && <p className="hanop">Nếu cân nhắc vay, cần bắt đầu làm hồ sơ muộn nhất <b className="td">{ngay(nop)}</b> để kịp hạn trả <b className="td">{ngay(han)}</b>.</p>}
      {t.length > 0 && <figure role="img" aria-label={`Số dư theo tuần: ${t.map((x) => `${ngay(x.tu)} ${so(x.so_du)} triệu`).join(", ")}`}>
        <div className="cot" style={{ gridTemplateColumns: `repeat(${t.length},minmax(0,1fr))` }}>{t.map((x) => <div key={x.tu}><span style={{ height: tren * H + 16 }}>{x.so_du >= 0 && <><small>{so(x.so_du)}</small><i style={{ height: (x.so_du / max) * H }} /></>}</span><span className="am" style={{ height: duoi * H + (am ? 16 : 0) }}>{x.so_du < 0 && <><i style={{ height: (-x.so_du / max) * H }} /><small>−{so(-x.so_du)}</small></>}</span><em>{ngay(x.tu)}</em></div>)}</div>
        <figcaption>Số dư dự báo cuối mỗi tuần, {t.length} tuần tới, nếu chưa làm gì thêm (triệu đồng)</figcaption>
      </figure>}
      <h3>Việc cần làm</h3><ol>{b.nhom_viec.map(({ viec, y_con: con }) => { const ng = tachNguon(viec); return <li key={viec}><div>{ng ? <>{ng.ten}:<BangNguon dong={ng.dong} /></> : thayMa(viec, kh)}{con.length > 0 && <ul>{con.map((x) => <li key={x}>{thayMa(x, kh)}</li>)}</ul>}</div></li>; })}</ol>
      {b.luu_y.length > 0 && <p className="luu">Lưu ý: {b.luu_y.map((x) => thayMa(x, kh)).join(" ")}</p>}
      <footer>{b.cam_ket}</footer>
    </article>
  );
}
