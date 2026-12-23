// API số mẫu: phục vụ JSON trong web/mau-gia/ ở /api/..., dùng cho `pnpm mau`, may-chu.ts và app Android,
// giữ đồng ý, lời hứa, duyệt và nhật ký trong bộ nhớ. Bản build thật không có nó.
/** Nơi lấy tệp mẫu: từ đĩa (nguon-node.ts) hoặc từ gói app (trong-app.ts). */
export interface Nguon { co(ten: string): boolean; docJson(ten: string): any; nap(ten: string): Promise<any> }

export function taoApiMau({ co, docJson, nap }: Nguon) {
  type TrangThai = { dongY?: any; loiHua: any[]; duyet: any[]; nhatKy: any[] };
  const nho = new Map<string, TrangThai>();
  const state = (sme: string): TrangThai => {
    if (!nho.has(sme)) nho.set(sme, { loiHua: [], duyet: [], nhatKy: [] });
    return nho.get(sme)!;
  };
  let seq = 100;
  /** Tài khoản của bản số mẫu: nhận mọi email và mật khẩu, chỉ để xem giao diện. Bản thật kiểm ở api/routes_tai_khoan.py. */
  const KHACH = { ten: "", email: "", rm_id: "RM-GIA-LAP", dung_thu: true };
  let taiKhoan: typeof KHACH | null = KHACH;

  const gui = (res: any, status: number, body: unknown) => {
    res.statusCode = status;
    res.setHeader("Content-Type", "application/json; charset=utf-8");
    res.end(JSON.stringify(body));
  };
  const loi = (res: any, status: number, ma: string, thong_bao: string, them: object = {}) =>
    gui(res, status, { ma, thong_bao, ...them });

  const onSong = (res: any, plan: any, sme: string, planHash: string) => {
    if (!plan) return loi(res, 404, "khong_thay_ho_so", `Không có hồ sơ ${sme}. Kiểm tra lại mã.`);
    if (!state(sme).dongY) return loi(res, 403, "chua_dong_y", "Cần ghi nhận khách đồng ý trước khi xem kế hoạch.");
    return gui(res, 200, { ...plan, plan_hash: planHash });
  };

  /** Kế hoạch theo đầu vào và lời hứa đã xác nhận. */
  const dungKeHoach = async (sme: string, vao: { giay?: Record<string, number>; tinh_huong?: string; chon?: string }) => {
    const cuoi = state(sme).loiHua.filter((x) => x.trang_thai === "da_xac_nhan" && x.ket_qua?.ngay_gian_them).at(-1);
    return (await nap("bo-sung.mjs")).keHoachMau(sme, {
      giay: vao.giay ?? {}, tinh_huong: vao.tinh_huong ?? "", chon: vao.chon ?? "",
      loiHua: cuoi ? { days: Number(cuoi.ket_qua.ngay_gian_them), pct: Number(cuoi.ket_qua.phu_phi_pct ?? 0) } : null,
    }).plan;
  };
  /** Danh sách kèm tình trạng hồ sơ. */
  const danhSach = async () => {
    const ds = (await nap("bo-sung.mjs")).danhSachMau(docJson("danh-sach.json"));
    // Chỉ liệt kê khách có hồ sơ mẫu, để bấm khách nào cũng mở được kế hoạch.
    ds.khach = ds.khach.filter((k: any) => co(`${k.sme_id}.json`));
    for (const k of ds.khach) {
      const st = state(k.sme_id), d = st.duyet.at(-1), viec = st.nhatKy.map((x) => x.hanh_dong);
      const gui = viec.lastIndexOf("da_nhan_ncc"), xong = viec.lastIndexOf("xac_nhan_loi_hua");
      const con = d?.quyet_dinh === "duyet" && (await dungKeHoach(k.sme_id, d.dau_vao)).plan_hash === d.plan_hash;
      Object.assign(k, {
        dong_y: !!st.dongY, dau_vao: con ? d.dau_vao : null,
        tinh_trang: con ? "da_duyet" : !st.dongY ? "can_goi" : gui > xong ? "cho_ncc"
          : xong < 0 && (await dungKeHoach(k.sme_id, {})).khuyen_nghi.hanh_dong === "gian_no" ? "can_goi" : "cho_duyet",
      });
    }
    return ds;
  };

  return async (req: any, res: any, next: () => void): Promise<void> => {
    const url = new URL(req.url ?? "/", "http://localhost");
    if (!url.pathname.startsWith("/api/")) return next();
    const phan = url.pathname.slice(5).split("/").filter(Boolean).map(decodeURIComponent);
    const docBody = async (): Promise<any> => {
      let raw = "";
      for await (const chunk of req) raw += chunk;
      try {
        return raw ? JSON.parse(raw) : {};
      } catch {
        return null;
      }
    };
    const method = req.method ?? "GET";

    if (phan[0] === "suc-khoe" && method === "GET") {
      return gui(res, 200, { so_ho_so: 10, da_noi: ["mau"] });
    }
    if (phan[0] === "tai-khoan") {
      const body = method === "POST" ? await docBody() ?? {} : {}, viec = phan[1];
      if (viec === "dang-ky" || viec === "dang-nhap") taiKhoan = { ten: body.ten ?? "RM thử", email: body.email ?? "", rm_id: "RM-0001", dung_thu: false };
      else if (viec === "dung-thu") taiKhoan = KHACH;
      else if (viec === "dang-xuat") taiKhoan = null;
      else if (viec === "doi-ten" && taiKhoan) taiKhoan = { ...taiKhoan, ten: body.ten ?? taiKhoan.ten };
      return gui(res, 200, { tai_khoan: taiKhoan, can_ma_moi: false, cho_dung_thu: true });
    }
    if (phan[0] === "viec-hom-nay" && method === "GET") {
      return gui(res, 200, await danhSach());
    }
    if (phan[0] !== "ho-so" || !phan[1]) {
      return loi(res, 404, "chua_co", "Phần này chưa được nối vào hệ thống.");
    }
    const sme = phan[1];
    const coHoSo = /^SME\d+$/.test(sme) && co(`${sme}.json`);
    const nguon = phan[2];
    const st = state(sme);
    // Lời hứa đã xác nhận, số ngày giấy và tình huống đều làm kế hoạch đổi, mã băm đổi theo.
    const dauVao = {
      giay: Object.fromEntries(url.searchParams.getAll("giay").flatMap((x) => x.split(",")).map((x) => x.split(":")).map(([m, n]) => [m, Number(n)])),
      tinh_huong: url.searchParams.get("tinh_huong") ?? "", chon: url.searchParams.get("chon") ?? "",
    };
    const keHoachHienTai = async (): Promise<{ plan: any; hash: string }> => {
      const plan = await dungKeHoach(sme, dauVao);
      return { plan, hash: plan.plan_hash };
    };

    // 2. Đồng ý
    if (nguon === "dong-y" && method === "POST") {
      if (!coHoSo) return loi(res, 404, "khong_thay_ho_so", `Không có hồ sơ ${sme}. Kiểm tra lại mã.`);
      const body = await docBody();
      if (!body || typeof body.dung_du_lieu !== "boolean" || typeof body.tra_cuu_cic !== "boolean") {
        return loi(res, 422, "du_lieu_sai", "Dữ liệu gửi lên chưa đúng.", { truong: ["dung_du_lieu", "tra_cuu_cic"] });
      }
      if (!body.dung_du_lieu || !body.tra_cuu_cic) {
        return loi(res, 422, "du_lieu_sai", "Cần bật cả hai đồng ý dùng dữ liệu và tra cứu CIC (giả lập).", { truong: ["dung_du_lieu", "tra_cuu_cic"] });
      }
      st.dongY = { sme_id: sme, ...body, rm_id: "RM01", luc: new Date().toISOString(), gia_lap: true };
      st.nhatKy.push({ id: ++seq, sme_id: sme, hanh_dong: "dong_y", chi_tiet: "Ghi nhận đồng ý dùng dữ liệu và tra cứu CIC (giả lập)", rm_id: "RM01", luc: new Date().toISOString() });
      return gui(res, 200, st.dongY);
    }

    if (!coHoSo) return loi(res, 404, "khong_thay_ho_so", `Không có hồ sơ ${sme}. Kiểm tra lại mã.`);
    if (!st.dongY) return loi(res, 403, "chua_dong_y", "Cần ghi nhận khách đồng ý trước khi xem kế hoạch.");

    if (dauVao.chon) {
      try { await dungKeHoach(sme, dauVao); }
      catch (e: any) {
        if (e?.constructor?.name !== "KhongChonDuoc") throw e;
        return loi(res, 422, "khong_chon_duoc", e.message, { truong: ["chon"] });
      }
    }

    // 11. Đã gửi yêu cầu giãn
    if (nguon === "da-nhan-ncc" && method === "POST") {
      const luc = new Date().toISOString();
      st.nhatKy.push({ id: ++seq, sme_id: sme, hanh_dong: "da_nhan_ncc", chi_tiet: "Đã gửi yêu cầu giãn", rm_id: "RM01", luc });
      return gui(res, 200, { sme_id: sme, luc });
    }

    // 3. Kế hoạch
    if (nguon === "ke-hoach" && method === "GET") {
      const hienTai = await keHoachHienTai();
      return onSong(res, hienTai.plan, sme, hienTai.hash);
    }

    // 4. Phép tính
    if (nguon === "phep-tinh" && phan[3] && method === "GET") {
      const so = docJson("phep-tinh.json")[sme] ?? {};
      const c = so[phan.slice(3).join("/")];
      if (!c) return loi(res, 404, "khong_thay_ho_so", `Không có phép tính ${phan.slice(3).join("/")} trong hồ sơ ${sme}.`);
      // Giá trị lấy từ kế hoạch hiện tại, để khớp với con số RM vừa bấm.
      const { plan } = await keHoachHienTai();
      const pa = plan.phuong_an.find((p: any) => c.ma === `pa.${p.ma}.tong_chi_phi`);
      const t = plan.phan_tich;
      const moi: Record<string, number> = { thieu_thuc_te: t.thieu_thuc_te, muc_dem_an_toan: t.muc_dem, nhu_cau_von: t.nhu_cau };
      return gui(res, 200, { ...c, gia_tri: pa?.tong_chi_phi ?? moi[c.ma] ?? c.gia_tri });
    }

    // 5. Đọc tin
    if (nguon === "doc-tin" && method === "POST") {
      const body = await docBody();
      if (!body || typeof body.tin_nhan !== "string" || !body.tin_nhan.trim()) {
        return loi(res, 422, "du_lieu_sai", "Thiếu tin nhắn cần đọc.", { truong: ["tin_nhan"] });
      }
      const mau = (await nap("bo-sung.mjs")).docTinMau(sme, body.tin_nhan, body.ma_hoa_don);
      const id = ++seq;
      st.loiHua.push({ ...mau, id, sme_id: sme, nguon: "ai", trang_thai: "cho_rm_xac_nhan", luc: new Date().toISOString() });
      st.nhatKy.push({ id: ++seq, sme_id: sme, hanh_dong: "doc_tin", chi_tiet: `Đọc tin bằng bộ đọc ${mau.bo_doc}: ${mau.trang_thai}`, rm_id: "RM01", luc: new Date().toISOString() });
      return gui(res, 200, { ...mau, id });
    }

    // 6. Nhập tay
    if (nguon === "loi-hua" && !phan[3] && method === "POST") {
      const body = await docBody();
      if (!body || typeof body.ma_hoa_don !== "string" || typeof body.loai_tra_loi !== "string") {
        return loi(res, 422, "du_lieu_sai", "Dữ liệu nhập tay chưa đủ.", { truong: ["ma_hoa_don", "loai_tra_loi"] });
      }
      const id = ++seq;
      const { keHoachMau, loiKhuyenMau } = await nap("bo-sung.mjs");
      const { plan, meta } = keHoachMau(sme);
      const loi_khuyen = body.ngay_gian_them ? loiKhuyenMau(plan, meta, body.ngay_gian_them, body.phu_phi_pct ?? 0) : null;
      const row = { id, sme_id: sme, bo_doc: "nhap_tay", nguon: "nhap_tay", trang_thai: "cho_rm_xac_nhan", ket_qua: body, loi_khuyen, cau_hoi_lai: null, loi: [], luc: new Date().toISOString() };
      st.loiHua.push(row);
      st.nhatKy.push({ id: ++seq, sme_id: sme, hanh_dong: "nhap_loi_hua", chi_tiet: "RM nhập tay kết quả đàm phán", rm_id: "RM01", luc: new Date().toISOString() });
      return gui(res, 200, row);
    }

    // 7. Xác nhận / bỏ lời hứa
    if (nguon === "loi-hua" && phan[3] && (phan[4] === "xac-nhan" || phan[4] === "bo") && method === "POST") {
      const id = Number(phan[3]);
      const row = st.loiHua.find((x) => x.id === id);
      if (!row) return loi(res, 404, "khong_thay_ho_so", `Không có lời hứa ${phan[3]} trong hồ sơ ${sme}.`);
      row.trang_thai = phan[4] === "xac-nhan" ? "da_xac_nhan" : "da_bo";
      st.nhatKy.push({ id: ++seq, sme_id: sme, hanh_dong: phan[4] === "xac-nhan" ? "xac_nhan_loi_hua" : "bo_loi_hua", chi_tiet: `Lời hứa ${id}`, rm_id: "RM01", luc: new Date().toISOString() });
      return gui(res, 200, row);
    }

    // 8. Duyệt / trả lại
    if (nguon === "duyet" && method === "POST") {
      const body = await docBody();
      if (!body || typeof body.plan_hash !== "string" || !["duyet", "tra_lai"].includes(body.quyet_dinh)) {
        return loi(res, 422, "du_lieu_sai", "Dữ liệu duyệt chưa đúng.", { truong: ["plan_hash", "quyet_dinh", "ghi_chu"] });
      }
      const { plan: keNay, hash: hashHienTai } = await keHoachHienTai();
      if (body.plan_hash !== hashHienTai) {
        return loi(res, 409, "ke_hoach_da_doi", "Kế hoạch đã thay đổi kể từ lúc RM xem. Tải lại kế hoạch rồi duyệt lại.");
      }
      if (body.quyet_dinh === "duyet" && keNay.de_xuat.rm_chon_khac && !String(body.ly_do_chon ?? "").trim()) {
        return loi(res, 422, "thieu_ly_do", "RM chọn phương án khác đề xuất. Cần ghi lý do trước khi duyệt.", { truong: ["ly_do_chon"] });
      }
      const cam = ["đã duyệt", "được duyệt", "được vay", "giải ngân ngay", "cam kết cho vay", "chắc chắn được", "da duyet", "duoc vay", "duoc duyet", "giai ngan ngay", "cam ket cho vay"];
      const note = String(body.ghi_chu ?? "").toLowerCase();
      const viPham = cam.filter((c) => note.includes(c));
      if (viPham.length) {
        return loi(res, 422, "cau_chu_khong_an_toan", "Ghi chú có câu ngụ ý khoản vay đã được duyệt. Sửa lại trước khi duyệt.", { cau_vi_pham: viPham });
      }
      const row = { id: ++seq, sme_id: sme, plan_hash: body.plan_hash, quyet_dinh: body.quyet_dinh, ghi_chu: body.ghi_chu ?? "", ly_do_chon: body.ly_do_chon ?? "", dau_vao: dauVao, rm_id: "RM01", luc: new Date().toISOString() };
      st.duyet.push(row);
      st.nhatKy.push({ id: ++seq, sme_id: sme, hanh_dong: body.quyet_dinh === "duyet" ? "duyet" : "tra_lai", chi_tiet: body.ghi_chu ? `Ghi chú: ${body.ghi_chu}` : "Không có ghi chú", rm_id: "RM01", luc: row.luc });
      return gui(res, 200, row);
    }

    // 9. Bản cho khách
    if (nguon === "ban-cho-khach" && method === "GET") {
      const { hash: hashHienTai } = await keHoachHienTai();
      const cuoi = st.duyet[st.duyet.length - 1];
      const ok = Boolean(cuoi && cuoi.quyet_dinh === "duyet" && cuoi.plan_hash === hashHienTai);
      if (!ok) return loi(res, 403, "chua_duyet", "Kế hoạch chưa được RM duyệt nên chưa có bản cho khách.");
      const { plan: banHienTai } = await keHoachHienTai();
      const kn = banHienTai.khuyen_nghi;
      st.nhatKy.push({ id: ++seq, sme_id: sme, hanh_dong: "mo_ban_cho_khach", chi_tiet: "Mở trang tóm tắt cho khách", rm_id: "RM01", luc: new Date().toISOString() });
      const buoc: string[] = (kn.viec_thay_the.length ? kn.viec_thay_the : [
        kn.dieu_kien, banHienTai.giay_thieu.length ? `Đưa cho ngân hàng: ${banHienTai.giay_thieu.map((g: any) => g.ten.toLowerCase()).join(", ")}.` : null, banHienTai.canh_bao_no_goc.cau_hoi,
      ]).filter(Boolean).slice(0, 3);
      return gui(res, 200, {
        sme_id: sme, plan_hash: hashHienTai, cam_ket: "Đây là gợi ý, chưa phải phê duyệt khoản vay.", hanh_dong: kn.hanh_dong,
        tieu_de: kn.hanh_dong === "khong_vay" ? "Nên xử lý theo hướng không vay mới" : kn.hanh_dong === "gian_no" ? "Đề nghị nhà cung cấp giãn nợ" : "Phương án vay đề xuất",
        cac_buoc: buoc, nhom_viec: buoc.map((viec) => ({ viec, y_con: [] })),
        luu_y: ["Dự báo chưa gồm tiền gốc của nợ cũ."], ngay: banHienTai.ngay_danh_gia,
        so_tien_thieu: banHienTai.phan_tich.thieu_thuc_te, thieu_tu: banHienTai.phan_tich.thieu_tu, thieu_den: banHienTai.phan_tich.thieu_den,
        khoan_tra: banHienTai.phan_tich.nguyen_nhan,
      });
    }

    // 10. Nhật ký
    if (nguon === "nhat-ky" && method === "GET") {
      const mau = docJson("nhat-ky.json")[sme] ?? [];
      return gui(res, 200, [...mau, ...st.nhatKy]);
    }

    return loi(res, 404, "chua_co", "Phần này chưa được nối vào hệ thống.");
  };
}
