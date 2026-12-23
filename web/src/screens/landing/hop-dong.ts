/** Hợp đồng chung của trang giới thiệu: thứ tự cảnh, trạng thái cảnh 3D và ví dụ xuyên suốt. */

/** Độ dài cuộn của từng cảnh, tính bằng số màn hình. Lớp 3D và lớp chữ cùng đọc từ đây nên luôn khớp nhau. */
export const CANH = {
  "mo-dau": 1.6,
  "vi-sao": 1.7,
  "so-du": 2.1,
  "doc-tin": 2.2,
  "so-sanh": 3.2,
  "nguon-so": 2,
  "duyet": 2.1,
  "moi-sang": 1.9,
  "hoi-dap": 0,
  "ket": 1.5,
} as const;
export type TenCanh = keyof typeof CANH;

/** GSAP đổi thẳng các số này, vòng vẽ đọc lại mỗi khung hình. Đơn vị mét: x dọc cầu, y lên trên, z về phía người xem. */
export interface TrangThai {
  px: number; py: number; pz: number;
  tx: number; ty: number; tz: number;
  goc: number;
  /** 0 trước rạng sáng, 0.5 mặt trời mọc, 1 ban ngày. */
  gio: number;
  /** Số đốt đã khớp, 0 đến 10. */
  lap: number;
  /** 0 mint, 1 vàng, 2 cam: màu đốt mới lắp theo cách xử lý. */
  mau: number;
  /** Vị trí xe theo x. */
  xe: number;
  /** Tay chắn: 0 hạ, 1 mở. */
  chan: number;
  /** 1 thì cầu dựng dọc màn hình khi nhìn thẳng từ trên xuống. */
  dung: number;
  /** Các cầu ở xa của cảnh "mỗi sáng". */
  dan: number;
  /** Dời cả khung hình 3D sang phải (dich) và lên trên (nang), tính bằng phần màn hình, để cầu nằm đúng ô không có chữ. */
  dich: number; nang: number;
}

/** Mặt cầu ở y = 0, mặt nước ở y = NUOC. Đốt của ngày d chiếm từ x = (d - 25) * 4 đến (d - 24) * 4. */
export const NUOC = -14.5;
export const xNgay = (d: number) => (d - 25) * 4;

/** Ví dụ minh họa, không lấy từ dữ liệu của khách nào. Đơn vị triệu đồng. Phí vay = 1.200 × lãi năm × 60 / 365. */
export const VI_DU = {
  phaiTra: 1500, thieu: 1200, thuVe: 1800, ngayTra: 20, ngayThu: 30,
  soDu: [[1, 420], [5, 360], [10, 520], [15, 340], [19, 300], [20, -1200], [29, -1200], [30, 600], [31, 600]] as [number, number][],
  cach: [
    { ten: "Xin giãn hạn trả", phi: "15 triệu", ngay: "Trả ngày 30/12", tinh: "1.500 triệu × 1%" },
    { ten: "Vay thường", phi: "23,7 triệu", ngay: "Có tiền ngày 18/12", tinh: "1.200 triệu × 12%/năm × 60 ngày" },
    { ten: "Vay nhanh", phi: "47,3 triệu", ngay: "Có tiền ngày 10/12", tinh: "1.200 triệu × 24%/năm × 60 ngày" },
    { ten: "Không làm gì", phi: "0 đồng", ngay: "Trả trễ 10 ngày", tinh: "Trễ hẹn với nhà cung cấp" },
  ],
};

/** Cảnh "mỗi sáng": mỗi khách một cây cầu, `ho` là số ngày thiếu tiền, mỗi ngày một đốt hở. Cầu chính ở z = 0 là xưởng bao bì đã xử lý xong. */
export const CAU_KHACH = [
  { ten: "Nông sản", con: 4, thieu: 320, ho: 8, z: -186 },
  { ten: "Cơ khí", con: 9, thieu: 860, ho: 12, z: -124 },
  { ten: "Dệt may", con: 24, thieu: 450, ho: 4, z: -62 },
];
