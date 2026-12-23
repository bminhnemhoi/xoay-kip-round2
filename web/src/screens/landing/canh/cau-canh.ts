import {
  AddEquation, BufferAttribute, BufferGeometry, Color, CustomBlending, CylinderGeometry, DynamicDrawUsage, Group, InstancedMesh, LineBasicMaterial, LineSegments, MathUtils, Matrix4, Mesh,
  MeshStandardMaterial, OneFactor, OneMinusSrcAlphaFactor, PerspectiveCamera, Points, Quaternion, Scene, ShaderMaterial, SRGBColorSpace, TextureLoader, Vector3, WebGLRenderer,
  ACESFilmicToneMapping, type Object3D, type Texture,
} from "three";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import { CAU_KHACH, NUOC, type TrangThai } from "../hop-dong";
import { taoMoiTruong, yChanTroi } from "./moi-truong";
import { taoBoCanh } from "./bo-canh";
import aoDot from "./ao-dot.webp";
import aoThap from "./ao-thap.webp";
import aoXe from "./ao-xe.webp";
import glb from "./cau.glb?url";

const THAP = 52, DAI = 4, MEP = 20;
const MAU_LAP: [Color, Color, Color] = [new Color("#2f9a68"), new Color("#c99432"), new Color("#c8553a")];
/** Màu đèn viết thẳng theo màu màn hình, vì chấm đèn không qua chuyển màu của three. */
const mauMan = (h: string) => new Color(h).convertLinearToSRGB();
const DO = mauMan("#e5432b"), MINT = mauMan("#22b573");

export interface CanhCau { ve(s: TrangThai, t: number): void; datCo(): void; /** Cao độ chân trời, 0 là mép trên màn hình. */ chanTroi(): number; /** Điểm trong cảnh nằm ở đâu trên màn hình, 0 đến 1. */ diem(x: number, y: number, z: number): { x: number; y: number }; huy(): void }

/** Màu đã nhân sẵn độ đục, nên chấm đèn hiện rõ cả trên nền trời trắng CSS phía sau canvas. */
const TRON = { blending: CustomBlending, blendEquation: AddEquation, blendSrc: OneFactor, blendDst: OneMinusSrcAlphaFactor } as const;

/** Đèn: chấm sáng có quầng, cỡ theo mét nên xa thì nhỏ lại. Rẻ hơn nhiều so với hậu kỳ làm quầng sáng. */
function taoDen(so: number) {
  const g = new BufferGeometry(), vt = new BufferAttribute(new Float32Array(so * 3), 3), mau = new BufferAttribute(new Float32Array(so * 4), 4), co = new BufferAttribute(new Float32Array(so), 1);
  for (const a of [vt, mau, co]) a.setUsage(DynamicDrawUsage);
  g.setAttribute("position", vt); g.setAttribute("mau", mau); g.setAttribute("co", co);
  const cao = { value: 900 }, vl = new ShaderMaterial({
    uniforms: { cao }, transparent: true, depthWrite: false, ...TRON,
    vertexShader: "attribute vec4 mau;attribute float co;varying vec4 vMau;uniform float cao;void main(){vMau=mau;vec4 p=modelViewMatrix*vec4(position,1.);gl_Position=projectionMatrix*p;gl_PointSize=clamp(co*cao*projectionMatrix[1][1]/gl_Position.w,0.,420.);}",
    fragmentShader: "varying vec4 vMau;void main(){float r=length(gl_PointCoord-.5)*2.;if(r>1.)discard;float a=min(pow(1.-r,2.2)*.5+smoothstep(.24,.18,r),1.)*vMau.a;gl_FragColor=vec4(vMau.rgb*a,a);}",
  });
  const p = new Points(g, vl);
  p.frustumCulled = false;
  return { p, cao, dat(i: number, x: number, y: number, z: number, m: Color, manh: number, c: number) { vt.setXYZ(i, x, y, z); mau.setXYZW(i, m.r, m.g, m.b, manh); co.setX(i, manh > 0.01 ? c : 0); }, xong() { vt.needsUpdate = mau.needsUpdate = co.needsUpdate = true; } };
}

const len = (t: number) => 1 - Math.pow(1 - t, 2.2);

export async function taoCanhCau(canvas: HTMLCanvasElement, nhe: boolean, daTai: () => void): Promise<CanhCau> {
  const renderer = new WebGLRenderer({ canvas, alpha: true, antialias: true, powerPreference: "high-performance" });
  renderer.toneMapping = ACESFilmicToneMapping;
  renderer.outputColorSpace = SRGBColorSpace;
  renderer.shadowMap.enabled = !nhe;
  const scene = new Scene(), camera = new PerspectiveCamera(40, 1, 0.5, 1600), tai = new TextureLoader();
  const mt = taoMoiTruong(renderer, scene, nhe);
  const [bo, mau, ...ao] = await Promise.all([taoBoCanh(nhe).finally(daTai), new GLTFLoader().loadAsync(glb).finally(daTai), ...[aoDot, aoThap, aoXe].map((u) => tai.loadAsync(u))]);
  const AO: Record<string, Texture | undefined> = { dot: ao[0], thap: ao[1], xe: ao[2] };
  ao.forEach((x) => { x.flipY = false; });

  /** Các mảnh của một vật, mỗi mảnh một vật liệu. Vật liệu tách riêng theo vật vì ảnh bóng khe khác nhau. */
  const manh = (ten: string) => {
    const o = mau.scene.getObjectByName(ten) as Object3D, ds: Mesh[] = [];
    o.traverse((c) => { if (c instanceof Mesh) ds.push(c); });
    return ds.map((m) => {
      const vl = (m.material as MeshStandardMaterial).clone();
      const bong = AO[ten];
      if (bong) { vl.aoMap = bong; vl.aoMapIntensity = 1.15; }
      return { g: m.geometry as BufferGeometry, vl };
    });
  };
  const nhieu = (ten: string, so: number, loc?: (vl: MeshStandardMaterial) => boolean) => manh(ten).filter((m) => !loc || loc(m.vl)).map(({ g, vl }) => {
    const m = new InstancedMesh(g, vl, so);
    m.castShadow = m.receiveShadow = !nhe; m.frustumCulled = false;
    return m;
  });
  const nhom = (ten: string) => { const g = new Group(); for (const { g: geo, vl } of manh(ten)) { const m = new Mesh(geo, vl); m.castShadow = m.receiveShadow = !nhe; g.add(m); } return g; };
  const M = new Matrix4(), Q = new Quaternion(), Q0 = new Quaternion(), P = new Vector3(), S = new Vector3(1, 1, 1), TREN = new Vector3(0, 1, 0);
  const dat = (ds: InstancedMesh[], i: number, x: number, y: number, z: number, sx = 1) => { M.compose(P.set(x, y, z), Q0, S.set(sx, 1, 1)); for (const m of ds) m.setMatrixAt(i, M); S.set(1, 1, 1); };
  const them = (ds: Object3D[]) => ds.forEach((o) => scene.add(o));

  // Phần cầu đã xong: 34 đốt mỗi bên khoảng hở
  const BEN = 34, coDinh = nhieu("dot", BEN * 2);
  for (let i = 0; i < BEN; i++) { dat(coDinh, i, -MEP - DAI / 2 - i * DAI, 0, 0); dat(coDinh, BEN + i, MEP + DAI / 2 + i * DAI, 0, 0); }
  const thap = nhieu("thap", 2); dat(thap, 0, -THAP, 0, 0); dat(thap, 1, THAP, 0, 0);
  const tru = nhieu("tru", 6);
  // Mặt trên của bệ trụ trong mẫu trùng khít mặt nước nên hai mặt giành nhau, nhấp nháy. Nâng bệ nhô hẳn lên.
  for (const { geometry } of tru) { const p = geometry.getAttribute("position"); for (let i = 0; i < p.count; i++) if (Math.abs(p.getY(i) - NUOC) < 0.05) p.setY(i, NUOC + 0.8); }
  [88, 120, 152].forEach((x, i) => { dat(tru, i * 2, -x, 0, 0); dat(tru, i * 2 + 1, x, 0, 0); });

  // Mười đốt còn thiếu
  const lap = nhieu("dot", 10), vlLap = lap.map((m) => m.material as MeshStandardMaterial).filter((m) => m.name === "thep");
  for (const m of lap) m.instanceMatrix.setUsage(DynamicDrawUsage);

  // Cáp dây văng, mỗi bên tháp mười dây, hai mặt cầu
  type Day = { a: Vector3; b: Vector3; dot: number };
  const day: Day[] = [];
  for (const ben of [-1, 1]) for (const mat of [-1, 1]) for (let k = 0; k < 9; k++) {
    const cao = 29.2 + k * 0.98;
    for (const h of [-1, 1]) {
      const x = ben * THAP + h * ben * -1 * (10 + k * 5.4) * -1;
      const giua = Math.abs(x) < MEP;
      if (Math.abs(x) < 1.5) continue;
      day.push({ a: new Vector3(ben * THAP, cao, mat * 1.15), b: new Vector3(x, 0.32, mat * 4.62), dot: giua ? Math.floor((x + MEP) / DAI) : -1 });
    }
  }
  const cap = new InstancedMesh(new CylinderGeometry(1, 1, 1, 6, 1, true), new MeshStandardMaterial({ color: "#b9c8bf", roughness: 0.45, metalness: 0.6 }), day.length);
  cap.frustumCulled = false; cap.instanceMatrix.setUsage(DynamicDrawUsage);
  const neo = nhieu("neo", day.length);
  const D = new Vector3();
  const datDay = (i: number, dai: number) => {
    const { a, b } = day[i]!;
    D.subVectors(b, a); const l = D.length() * Math.max(dai, 0.0001);
    Q.setFromUnitVectors(TREN, D.normalize());
    M.compose(P.copy(a).addScaledVector(D, l / 2), Q, S.set(0.075, l, 0.075)); S.set(1, 1, 1);
    cap.setMatrixAt(i, M);
    dat(neo, i, b.x, dai >= 1 ? 0 : -900, b.z);
  };
  day.forEach((_, i) => datDay(i, 1));

  const xe = nhom("xe"), tram = nhom("tram"), chan = nhom("chan");
  xe.position.set(-29, 0.09, 1.75); tram.position.set(-22.4, 0.08, 3.62); chan.position.set(-22.4, 1.12, 3.62);
  // Các cầu khác của cảnh "mỗi sáng": cùng mẫu, bớt chi tiết
  const dan = new Group(), DAU = 39, CUOI = 34, SO_DOT = DAU + CUOI;
  // Mặt cầu kéo dài quá mép màn hình ở cả bốn cầu, bằng đốt giãn dài cho nhẹ: nhìn từ trên cao không lộ đầu cụt
  const GIAN = 5, NOI_T = 22, NOI_P = 16, SO_NOI = NOI_T + NOI_P;
  const danDot = nhieu("dot", CAU_KHACH.length * (SO_DOT + SO_NOI), (v) => v.name !== "thepsang" && v.name !== "vach"), danThap = nhieu("thap", CAU_KHACH.length * 2, (v) => v.name !== "thepsang");
  const danCap: number[] = [];
  let n = 0;
  CAU_KHACH.forEach(({ z, ho }, j) => {
    for (let k = -DAU; k < CUOI; k++) dat(danDot, n++, k * DAI + DAI / 2, k >= -ho / 2 && k < ho / 2 ? -900 : 0, z);
    for (const [q, b] of [[0, -1], [1, 1]] as const) { dat(danThap, j * 2 + q, b * THAP, 0, z); for (const mat of [-1, 1]) for (let k = 0; k < 7; k++) for (const h of [-1, 1]) { const c = b * THAP + h * (10 + k * 5.4); if (Math.abs(c) < ho * 2) continue; danCap.push(b * THAP, 30 + k, z + mat, c, 0.3, z + mat * 4.6); } }
  });
  // Cầu chính có phần nối riêng, vì nhóm cầu khách chìm xuống khi rời cảnh còn cầu chính đứng yên
  const noi = nhieu("dot", SO_NOI);
  const keoDai = (ds: InstancedMesh[], tu: number, z: number, dau: number, cuoi: number) => {
    let n = tu;
    for (let i = 0; i < NOI_T; i++) dat(ds, n++, -dau * DAI - (i + 0.5) * GIAN * DAI, 0, z, GIAN);
    for (let i = 0; i < NOI_P; i++) dat(ds, n++, cuoi * DAI + (i + 0.5) * GIAN * DAI, 0, z, GIAN);
  };
  CAU_KHACH.forEach(({ z }, j) => keoDai(danDot, n + j * SO_NOI, z, DAU, CUOI));
  keoDai(noi, 0, 0, BEN + MEP / DAI, BEN + MEP / DAI);
  const gc = new BufferGeometry(); gc.setAttribute("position", new BufferAttribute(new Float32Array(danCap), 3));
    dan.add(...danDot, ...danThap, new LineSegments(gc, new LineBasicMaterial({ color: "#6f8a7c", transparent: true, opacity: 0.7 })));

  // Đèn báo: mép hở của cầu chính, đỉnh tháp, mép hở của cầu từng khách
  const den = taoDen(10 + CAU_KHACH.length * 4 + bo.den.length);
  them([...coDinh, ...lap, ...thap, ...tru, ...neo, cap, xe, tram, chan, dan, ...noi, den.p, bo.nhom]);

  const mauDen = new Color(), mauMoi = new Color(), tam = new Vector3();
  let lapTruoc = -1;
  const datLap = (v: number) => {
    // Đốt cầu nhô lên từ mặt nước rồi khớp vào, như nhấc từ sà lan. Khoảng trời phía trên để yên cho chữ.
    for (let i = 0; i < 10; i++) {
      const t = MathUtils.clamp(v - i, 0, 1), x = -MEP + DAI / 2 + i * DAI, y = t <= 0 ? -900 : -17 * (1 - len(t));
      dat(lap, i, x, y, 0);
    }
    day.forEach((d, i) => { if (d.dot >= 0) datDay(i, MathUtils.smoothstep(v, d.dot + 0.9, d.dot + 1.9 > 10 ? 10 : d.dot + 1.9)); });
    for (const m of [...lap, ...neo, cap]) m.instanceMatrix.needsUpdate = true;
  };

  let cao = 1;
  const datCo = () => {
    const w = canvas.clientWidth, h = canvas.clientHeight, dpr = Math.min(devicePixelRatio, nhe ? 1.75 : 2) * giam;
    cao = h * dpr; renderer.setPixelRatio(dpr); renderer.setSize(w, h, false); mt.datCo(w, h, dpr);
    camera.aspect = w / h; den.cao.value = cao;
  };
  // Máy yếu: trung bình khung chậm thì hạ dần độ nét, không để giật
  // Khựng một lúc (tải trang, đổi tab) thì không tính; hết khựng thì trả lại độ nét.
  let giam = 1, tong = 0, dem = 0, cu = 0, cham = 0, nhanh = 0, luotNang = 2;
  const theoDoi = (t: number) => {
    const d = t - cu; cu = t;
    if (d > 0.25 || d <= 0) return;
    tong += d; dem++;
    if (dem < 45) return;
    const tb = tong / dem;
    cham = tb > 0.024 ? cham + 1 : 0; nhanh = tb < 0.0185 ? nhanh + 1 : 0;
    if (cham > 2 && giam > 0.7) { giam *= 0.86; cham = 0; datCo(); }
    else if (nhanh > 5 && giam < 1 && luotNang) { luotNang--; giam = Math.min(1, giam / 0.86); nhanh = 0; datCo(); }
    tong = dem = 0;
  };
  datCo();
  // Dịch sẵn mọi vật liệu, kể cả cầu xa đang ẩn, để lần cuộn đầu không khựng
  datLap(0.5);
  ao.forEach((x) => renderer.initTexture(x));
  await renderer.compileAsync(scene, camera);

  return {
    datCo,
    chanTroi: () => yChanTroi(camera),
    diem: (x, y, z) => { P.set(x, y, z).project(camera); return { x: P.x / 2 + 0.5, y: 0.5 - P.y / 2 }; },
    ve(s, t) {
      theoDoi(t);
      camera.position.set(s.px, Math.max(s.py, NUOC + 0.8), s.pz);
      camera.up.set(s.dung, 1 - s.dung, 0).normalize();
      camera.fov = s.goc;
      // Mặt cắt gần đi theo khoảng cách: nhìn từ rất cao thì chân trụ và mặt nước không tranh nhau
      camera.near = Math.max(0.5, Math.hypot(s.py, s.pz - s.tz) * 0.12 - 8); camera.updateProjectionMatrix();
      camera.projectionMatrix.elements[8]! -= 2 * s.dich; camera.projectionMatrix.elements[9]! -= 2 * s.nang;
      camera.projectionMatrixInverse.copy(camera.projectionMatrix).invert();
      camera.lookAt(tam.set(s.tx, s.ty, s.tz));
      camera.updateMatrixWorld();

      if (Math.abs(s.lap - lapTruoc) > 0.0005) { datLap(s.lap); lapTruoc = s.lap; }
      if (s.mau < 1) mauMoi.lerpColors(MAU_LAP[0], MAU_LAP[1], s.mau); else mauMoi.lerpColors(MAU_LAP[1], MAU_LAP[2], s.mau - 1);
      for (const m of vlLap) m.color.copy(mauMoi);
      xe.position.x = s.xe; chan.rotation.x = s.chan * 1.42;
      dan.visible = s.dan > 0.02; for (const m of noi) m.visible = dan.visible; dan.position.y = (s.dan - 1) * 24 - 62 * MathUtils.smoothstep(1 - s.dan, 0.28, 0.6); // tháp cao 43 m nên phải chìm sâu, không thì trơ cột trên mặt nước

      const xong = MathUtils.smoothstep(s.lap, 9.6, 10), nhay = 0.86 + 0.14 * Math.sin(t * 2.4);
      mauDen.lerpColors(DO, MINT, xong);
      let k = 0;
      const mep = -MEP + Math.floor(s.lap + 0.001) * DAI;
      for (const x of [Math.min(mep, MEP), MEP]) for (const z of [-4.3, 4.3]) { den.dat(k++, x, 1.5, z, mauDen, nhay * (1 - xong * 0.5) * (1 - s.dan), 1.9); den.dat(k++, x, -1.9, z, mauDen, nhay * 0.7 * (1 - xong) * (1 - s.dan), 1.3); }
      for (const x of [-THAP, THAP]) den.dat(k++, x, 42.6, 0, DO, 0.9 * nhay * (1 - s.dan), 1.7);
      for (const { z, ho } of CAU_KHACH) for (const b of [-1, 1]) for (const m of [-4, 4]) den.dat(k++, b * ho * 2, 1.6, z + m, DO, MathUtils.smoothstep(s.dan, 0.6, 0.85) * nhay, 7);
      bo.den.forEach((p, i) => den.dat(k++, p.x, p.y, p.z, i % 2 ? MINT : DO, Math.max(0, Math.sin(t * 2.2 + i * 1.6)) ** 3 * (1 - s.dan) * (1 - s.dung), 1.5));
      den.xong();
      bo.capNhat(t, s.dung, s.dung > 0.2 || s.dan > 0.2);

      mt.capNhat(s.gio, t, camera);
      den.p.visible = s.dan < 0.5; mt.veGuong(renderer, scene, camera); den.p.visible = true;
      renderer.render(scene, camera);
    },
    huy() {
      mt.huy();
      scene.traverse((o) => { if (o instanceof Mesh || o instanceof Points) { o.geometry.dispose(); for (const v of [o.material].flat()) v.dispose(); } if (o instanceof InstancedMesh) o.dispose(); });
      ao.forEach((x) => x.dispose()); renderer.dispose();
    },
  };
}
