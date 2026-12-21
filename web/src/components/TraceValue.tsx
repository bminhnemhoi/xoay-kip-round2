import { useState, type ReactNode } from "react";
import { useParams } from "react-router";
import { api, ApiError } from "../api/client";
import type { PhepTinh } from "../api/types";
import { hoa, ngayDu } from "../lib/dinh-dang";
import { useThamSo } from "../lib/tai";
import { Hop } from "./chung";
import { Icon } from "./Icon";

const giaTri = (p: PhepTinh) => typeof p.gia_tri === "number" ? `${p.gia_tri.toLocaleString("vi-VN")} ${p.don_vi}`
  : p.gia_tri === null ? "Không có" : /^\d{4}-\d\d-\d\d$/.test(p.gia_tri) ? ngayDu(p.gia_tri) : `${p.gia_tri} ${p.don_vi}`;

/** Con số bấm được: mở công thức và dòng dữ liệu gốc. Esc để đóng. */
export function TraceValue({ ma, nhan, children }: { ma?: string; nhan: string; children: ReactNode }) {
  const { id = "" } = useParams();
  const { query } = useThamSo();
  const [duong, datDuong] = useState<string[]>([]);
  const [p, datP] = useState<PhepTinh | null>(null);
  const [loi, datLoi] = useState("");
  if (!ma) return <>{children}</>;
  const xem = async (d: string[]) => {
    datDuong(d); datP(null); datLoi("");
    try { datP(await api.phepTinh(id, d.at(-1)!, query)); } catch (e) { datLoi(e instanceof ApiError ? e.thong_bao : "Chưa tải được."); }
  };
  return (
    <>
      <button type="button" className="nguon" aria-label={`Xem cách tính ${nhan}`} onClick={() => void xem([ma])}>{children}</button>
      <Hop mo={duong.length > 0} tieuDe={duong.length > 1 ? "Số đầu vào" : `Cách tính ${nhan}`} onDong={() => datDuong([])}>
        {loi ? <p role="alert">{loi}</p> : !p ? <div className="xam" style={{ height: 160 }} aria-busy="true" /> : (
          <div className="pheptinh">
            <b className="td">{giaTri(p)}</b>
            <p>{p.cong_thuc}</p>
            {p.dau_vao.length > 0 && <><h3>Tính từ</h3><div className="dauvao">{p.dau_vao.map((m) => <button type="button" className="nut" key={m} onClick={() => void xem([...duong, m])}>{hoa(m.replace(/^.*\./, "").replaceAll("_", " "))}<Icon n="toi" /></button>)}</div></>}
            {p.nguon.length > 0 && <><h3>Dữ liệu gốc</h3><ul>{p.nguon.map((n) => <li key={n}><code>{n}</code></li>)}</ul></>}
            {duong.length > 1 && <button type="button" className="nut" onClick={() => void xem(duong.slice(0, -1))}><Icon n="lui" />Quay lại</button>}
          </div>
        )}
      </Hop>
    </>
  );
}
