const HINH = {
  nay: "M4 6h10M4 12h16M4 18h7", ke: "M4 20V10M10 20V4M16 20v-7M21 20H3", dam: "M4 5h16v11H10l-4 4v-4H4z", duyet: "M4 12l5 5L20 6",
  goi: "M5 4h4l2 5-2.5 1.5a11 11 0 0 0 5 5L15 13l5 2v4a1 1 0 0 1-1 1A15 15 0 0 1 4 5a1 1 0 0 1 1-1z", toi: "M9 5l7 7-7 7", lui: "M15 5l-7 7 7 7",
  giay: "M6 3h9l4 4v14H6zM9 12h7M9 16h7", gian: "M12 7v5l3 2M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18z", vay: "M3 8a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2zM12 9.5a2.5 2.5 0 1 0 0 5 2.5 2.5 0 0 0 0-5z",
  tru: "M5 12h14", cong: "M5 12h14M12 5v14", nha: "M3 10l9-6 9 6M5 10v8M10 10v8M14 10v8M19 10v8M3 20h18", set: "M13 3L5 13h6l-1 8 8-11h-6z",
  cho: "M7 3h10M7 21h10M8 3c0 5 8 6 8 9s-8 4-8 9M16 3c0 5-8 6-8 9s8 4 8 9", canh: "M12 4l9 16H3zM12 10v4M12 17v.5", no: "M4 7h14a2 2 0 0 1 2 2v9H4zM4 7V5h12M16 13h.5",
  kinh: "M11 4.5a6.5 6.5 0 1 0 0 13 6.5 6.5 0 0 0 0-13zM16 16l4 4", chep: "M9 9h11v11H9zM5 15H4V4h11v1", khoa: "M6 11h12v9H6zM8.5 11V8a3.5 3.5 0 0 1 7 0v3", in: "M7 9V4h10v5M7 17H4V9h16v8h-3M7 14h10v6H7z",
  chuong: "M6 10a6 6 0 0 1 12 0c0 5 2 6 2 7H4c0-1 2-2 2-7zM10 20h4",
  nguoi: "M12 4a4 4 0 1 0 0 8 4 4 0 0 0 0-8zM4 21c0-4 3.5-6 8-6s8 2 8 6", mat: "M2 12s3.5-6.5 10-6.5S22 12 22 12s-3.5 6.5-10 6.5S2 12 2 12zM12 9a3 3 0 1 0 0 6 3 3 0 0 0 0-6z", matdong: "M2 12s3.5-6.5 10-6.5S22 12 22 12s-3.5 6.5-10 6.5S2 12 2 12zM4 4l16 16",
  dong: "M6 6l12 12M18 6L6 18", sua: "M4 20l1-5L16 4l4 4L9 19z", bang: "M4 5h16v14H4zM4 10h16M10 10v9",
} as const;
export type TenIcon = keyof typeof HINH;
export const Icon = ({ n }: { n: TenIcon }) => <svg className="ic" viewBox="0 0 24 24" aria-hidden="true"><path d={HINH[n]} /></svg>;
