/** Màn nào nằm sâu hơn thì đi tới, nông hơn thì là quay về. */
const SAU = ["gioi-thieu", "dang-nhap", "dang-ky", "", "ke-hoach", "dam-phan", "duyet", "ban-cho-khach"];
const sau = (p: string) => SAU.indexOf(p.split("/").filter(Boolean).at(-1) ?? "");
const daXem = new Set<string>();
let truoc = "", hen = 0;

/** Gọi ngay trước khi vẽ màn mới. `data-huong`: đi tới hay quay về. `data-lai`: màn đã xem trong phiên này,
 * nên mọi hiệu ứng mở màn nhảy thẳng tới trạng thái cuối, không diễn lại. */
export function sangMan(duong: string): void {
  if (duong === truoc) return;
  const d = document.documentElement.dataset;
  d.huong = truoc && sau(duong) < sau(truoc) ? "ve" : "toi";
  // Rời đi khi hộp đang mở: tấm trắng nằm dưới lớp tối, không được tách ra trượt riêng.
  if (document.querySelector("dialog[open]")) d.hop = ""; else delete d.hop;
  clearTimeout(hen);
  if (daXem.has(duong)) { d.lai = ""; hen = window.setTimeout(() => { delete d.lai; }, 2500); } else delete d.lai;
  daXem.add(duong); truoc = duong;
}
export const dangXemLai = () => "lai" in document.documentElement.dataset;
