import { useState } from "react";
import type { KeHoach, KeHoachQuery } from "../../api/types";
import { Hop } from "../../components/chung";
import { Icon } from "../../components/Icon";
import { TraceValue } from "../../components/TraceValue";
import { hoa, ngay, pt, tenNgan, thayMa, trieu } from "../../lib/dinh-dang";

export type TenHop = "giay" | "canh" | "no" | "tatca" | "visao" | null;
interface Props { kh: KeHoach; mo: TenHop; dong: () => void; query: KeHoachQuery; doi: (q: KeHoachQuery) => void; dang: boolean }

const DS = ({ t, l }: { t: string; l: string[] }) => l.length ? <><h3>{t}</h3><ul>{l.map((x) => <li key={x}>{x}</li>)}</ul></> : null;
const CACH = ["tham_chieu", "lich_co_giay", "than_trong"] as const;

export function CacHop({ kh, mo, dong, query, doi, dang }: Props) {
  const cb = kh.chuan_bi_ho_so, kn = kh.khuyen_nghi, th = kh.co_nen_vay, v = kh.vpbank_gan_nhat;
  const t = (l: string[]) => l.map((x) => thayMa(x, kh));
  const loai = [...kh.phuong_an.filter((p) => !p.ap_dung_duoc).map((p) => [p.ten, p.ly_do_khong_ap_dung ?? "Không áp dụng được"]), ...kh.san_pham.filter((s) => !s.eligible).map((s) => [!s.ten ? s.product : !s.nha_cung_cap || s.ten.includes(s.nha_cung_cap) ? s.ten : `${s.ten} (${s.nha_cung_cap})`, thayMa(s.reason, kh)])] as [string, string][];
  return (
    <>
      <Hop mo={mo === "giay"} tieuDe={kh.giay_thieu.length ? `Còn thiếu ${kh.giay_thieu.length} giấy` : "Giấy tờ"} onDong={dong}>
        <p>{cb.muc_dich}</p>
        {kh.giay_thieu.length > 0 && <>
          <h3>Mấy ngày nữa khách có?</h3>
          {kh.giay_thieu.map((g) => <SoNgay key={g.ma} ten={g.ten} n={query.giay?.[g.ma] ?? 2} dat={(n) => doi({ giay: { ...query.giay, [g.ma]: n } })} />)}
          <p className="nho" role="status">{dang ? "Đang tính lại" : "Ngày tiền về tính lại ngay khi bạn sửa."}</p>
        </>}
        {kh.dong_ho_han && kn.hanh_dong !== "khong_vay" && <><h3>Hạn nộp theo từng cách đếm</h3><ul>{CACH.map((c) => kh.dong_ho_han!.tom_tat[c]).filter(Boolean).map((c) => <li key={c.cach_dem}><b>{c.cach_dem}</b><br />{thayMa(c.cau.replace(/ \([^)]*\)\.?$/, "."), kh)}</li>)}</ul></>}
        <DS t="Khách đưa" l={cb.khach_dua} /><DS t="Ngân hàng tự lấy" l={cb.ngan_hang_tu_lay} />
        {cb.dieu_kien_kem && <p className="luuy">{thayMa(cb.dieu_kien_kem, kh)}</p>}
      </Hop>
      <Hop mo={mo === "canh"} tieuDe={th ? `${th.so_tin_hieu} trên ${th.tin_hieu.length} cảnh báo` : "Cảnh báo"} onDong={dong}>
        {th && <p>Từ {th.nguong} cảnh báo trở lên thì không nên vay thêm.</p>}
        <ul className="tinhieu">{th?.tin_hieu.map((x) => <li key={x.code} className={x.on ? "bat" : ""}><Icon n={x.on ? "canh" : "duyet"} /><div><b>{x.name}</b><span className="sr-only">{x.on ? ", đang bật" : ", không bật"}</span><br />{x.detail}</div></li>)}</ul>
        {kh.canh_bao_lech.length > 0 && <><h3>Số liệu lệch nhau</h3><ul>{kh.canh_bao_lech.map((c) => <li key={c.noi_dung}>{c.noi_dung}<br /><b>{trieu(c.so_a)}</b> so với <b>{trieu(c.so_b)}</b></li>)}</ul></>}
      </Hop>
      <Hop mo={mo === "no"} tieuDe={`Nợ cũ ${trieu(kh.canh_bao_no_goc.du_no)}`} onDong={dong}>
        <p>Dự báo chưa gồm tiền gốc của khoản này.</p>
        <h3>Câu cần hỏi khách</h3><p className="luuy">{kh.canh_bao_no_goc.cau_hoi}</p>
      </Hop>
      <Hop mo={mo === "visao"} tieuDe="Vì sao khuyên vậy?" onDong={dong}>
        <ul>{t(kn.ly_do).map((x) => <li key={x}>{x}</li>)}</ul>
        {kn.dieu_kien && <p className="luuy">{kn.dieu_kien} {kn.neu_khong}</p>}
        <DS t="Rủi ro" l={t(kn.rui_ro)} /><DS t="Được gì" l={t(kn.loi_ich)} />
        {kn.nguon_tra.length > 0 && <DS t="Nguồn trả nợ" l={kn.nguon_tra.map((n) => `${n.ma}: ${trieu(n.so_tien)}, về ${ngay(n.ngay)}`)} />}
        <DS t="Giả định" l={kh.phan_tich.gia_dinh} />
      </Hop>
      <Hop rong mo={mo === "tatca"} tieuDe="So tất cả các cách" onDong={dong}>
        <div className="bang" tabIndex={0} role="region" aria-label="Bảng so sánh"><table>
          <thead><tr><th>Cách</th><th>Số tiền</th><th>Phí</th><th>Tiền về</th><th>Lo được</th><th>Lời ròng</th><th>Rủi ro</th></tr></thead>
          <tbody>{kh.phuong_an.filter((p) => p.ap_dung_duoc).map((p) => (
            <tr key={p.ma} className={p.ma === kn.phuong_an ? "chon" : ""}>
              <th scope="row">{hoa(p.loai === "vay" ? tenNgan(p) : p.ten)}{p.loai === "vay" && <small>{p.ten}</small>}</th>
              <td>{trieu(p.so_tien)}</td><td><TraceValue ma={p.ma_phep_tinh.tong_chi_phi} nhan={`phí ${p.ten}`}>{trieu(p.tong_chi_phi)}</TraceValue></td>
              <td>{p.ngay_tien_ve && p.loai !== "khong_vay" ? ngay(p.ngay_tien_ve) : p.ngay_tien_ve ? `hạn ${ngay(p.ngay_tien_ve)}` : "Không có"}<span className={`the ${p.kip_han ? "xanh" : "do"}`}>{p.kip_han ? "Kịp" : "Trễ"}</span></td>
              <td>{p.ty_le_phu_pct === undefined ? "Chưa có" : pt(p.ty_le_phu_pct)}</td><td>{p.loi_rong == null ? "Chưa tính được" : trieu(p.loi_rong)}</td><td className="rr">{p.rui_ro.map((x) => thayMa(x, kh)).join(". ")}</td>
            </tr>))}</tbody>
        </table></div>
        {v && <p className="luuy">{v.chi_tham_khao ? "Chỉ tham khảo, không phải lời khuyên. " : ""}{thayMa(v.tot_hon_khi, kh)}</p>}
        {loai.length > 0 && <><h3>Không dùng được</h3><ul>{loai.map(([a, b]) => <li key={a}><b>{a}</b>: {b}</li>)}</ul></>}
      </Hop>
    </>
  );
}

function SoNgay({ ten, n, dat }: { ten: string; n: number; dat: (n: number) => void }) {
  const [v, datV] = useState(n);
  const doi = (x: number) => { const y = Math.max(0, Math.min(30, x)); datV(y); dat(y); };
  return (
    <div className="songay" role="group" aria-label={ten}><span>{ten}</span>
      <div className="buoc"><button type="button" aria-label={`Bớt 1 ngày cho ${ten}`} disabled={!v} onClick={() => doi(v - 1)}><Icon n="tru" /></button><output className="td">{v} ngày</output><button type="button" aria-label={`Thêm 1 ngày cho ${ten}`} disabled={v === 30} onClick={() => doi(v + 1)}><Icon n="cong" /></button></div>
    </div>
  );
}
