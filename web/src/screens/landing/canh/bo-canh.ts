/** Thuyền, phao, hải âu, hải đăng và cảng quanh cây cầu. Hình và chuyển động tại chỗ dựng trong Blender; tệp này chỉ dẫn đường đi. */
import { AnimationClip, AnimationMixer, DoubleSide, Group, Mesh, MeshBasicMaterial, PlaneGeometry, ShaderMaterial, Vector3, type Object3D } from "three";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import { NUOC } from "../hop-dong";
import glb from "./bo-canh.glb?url";

/** Đường chạy hình sân vận động: hai đoạn thẳng song song nối bằng hai nửa vòng tròn. */
type Duong = { x0: number; x1: number; z0: number; z1: number; toc: number; dau: number };
function trenDuong({ x0, x1, z0, z1, toc, dau }: Duong, t: number, ra: Vector3): number {
  const r = (z0 - z1) / 2, thang = x1 - x0, cung = Math.PI * r, vong = 2 * (thang + cung);
  let s = (((t * toc + dau * vong) % vong) + vong) % vong;
  if (s < thang) { ra.set(x0 + s, 0, z0); return 0; }
  if ((s -= thang) < cung) { const a = s / r; ra.set(x1 + r * Math.sin(a), 0, z0 - r + r * Math.cos(a)); return a; }
  if ((s -= cung) < thang) { ra.set(x1 - s, 0, z1); return Math.PI; }
  const a = (s - thang) / r; ra.set(x0 - r * Math.sin(a), 0, z1 + r - r * Math.cos(a)); return Math.PI + a;
}

const THUYEN: { ten: string; di: Duong; dai: number; rong: number; vet: number }[] = [
  { ten: "tau", di: { x0: -90, x1: 92, z0: -26, z1: -58, toc: 5.2, dau: 0.24 }, dai: 27, rong: 7.6, vet: 46 },
  { ten: "buom", di: { x0: -60, x1: 110, z0: -76, z1: -112, toc: 3.6, dau: 0.13 }, dai: 10.5, rong: 3, vet: 20 },
  { ten: "cano", di: { x0: -16, x1: 8, z0: 7, z1: -31, toc: 7, dau: 0.86 }, dai: 7.2, rong: 2.5, vet: 26 },
];
const PHAO: [string, number, number][] = [["phao_do", -17, 13], ["phao_xanh", 17, 13], ["phao_do", -17, -15], ["phao_xanh", 17, -15]];

/** Vệt nước sau đuôi: hai dải bọt xòe ra và phần nước khuấy ở giữa. */
const vlVet = () => new ShaderMaterial({
  transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2, uniforms: { uT: { value: 0 }, uHep: { value: 0.2 } },
  vertexShader: "varying vec2 vU;void main(){vU=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}",
  fragmentShader: `varying vec2 vU;uniform float uT,uHep;
float h(vec2 p){return fract(sin(dot(p,vec2(41.3,289.1)))*43758.5);}
float n(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h(i),h(i+vec2(1,0)),f.x),mix(h(i+vec2(0,1)),h(i+vec2(1,1)),f.x),f.y);}
void main(){float d=1.-vU.x,y=abs(vU.y-.5)*2.,w=mix(uHep,.92,pow(d,.8));
float nh=n(vec2((d*30.+uT*2.2),vU.y*22.))*.6+n(vec2(d*70.+uT*4.,vU.y*46.))*.4;
float mep=smoothstep(.16,0.,abs(y-w))*smoothstep(.3,.75,nh+.25*(1.-d));
float giua=smoothstep(w*.55,0.,y)*smoothstep(.42,.8,nh)*(1.-smoothstep(0.,.55,d));
float a=(mep*.8+giua*.85)*pow(1.-d,1.3)*smoothstep(0.,.03,d);
gl_FragColor=vec4(vec3(.95,1.,.97),a);}`,
});

export interface BoCanh { nhom: Group; /** Chỗ đặt đèn phao. */ den: Vector3[]; capNhat(t: number, dung: number, caoXuong: boolean): void }

export async function taoBoCanh(nhe: boolean): Promise<BoCanh> {
  const { scene: goc, animations } = await new GLTFLoader().loadAsync(glb), nhom = new Group(), may: { m: AnimationMixer; lech: number }[] = [];
  const nut = (ten: string) => goc.getObjectByName(ten) as Object3D;
  /** Chép một vật cùng các con, gắn đúng những đoạn chuyển động của nó. */
  const chep = (ten: string, lech = 0) => {
    const o = nut(ten).clone(true), ds = new Set<string>(); o.traverse((c) => ds.add(c.name));
    const m = new AnimationMixer(o);
    for (const c of animations) { const tr = c.tracks.filter((k) => ds.has(k.name.slice(0, k.name.lastIndexOf(".")))); if (tr.length) m.clipAction(new AnimationClip(c.name, c.duration, tr)).play(); }
    may.push({ m, lech });
    const g = new Group(); g.add(o); nhom.add(g); return g;
  };

  const thuyen = THUYEN.map((d) => {
    const g = chep(d.ten), geo = new PlaneGeometry(d.vet, d.vet * 0.5).rotateX(-Math.PI / 2).translate(-d.vet / 2 + d.dai * 0.44, 0.1, 0), vl = vlVet();
    vl.uniforms.uHep!.value = d.rong / (d.vet * 0.5);
    const v = new Mesh(geo, vl); v.renderOrder = 2; g.add(v);
    return { ...d, g, vl };
  });
  const den: Vector3[] = [];
  PHAO.forEach(([ten, x, z], i) => { const g = chep(ten, i * 1.9); g.position.set(x, NUOC, z); den.push(new Vector3(x, NUOC + 3.5, z)); });
  const hd = chep("hai_dang"); hd.position.set(112, NUOC, -206);
  const tia: Mesh[] = [];
  hd.traverse((c) => { if (c instanceof Mesh && c.name.startsWith("den_tia")) { tia.push(c); c.material = new MeshBasicMaterial({ color: "#ffcf70", transparent: true, opacity: 0.34, depthWrite: false, side: DoubleSide }); } });
  if (!nhe) chep("cang").position.set(-84, NUOC, -152);
  const chim = Array.from({ length: nhe ? 4 : 8 }, (_, i) => {
    const g = chep("chim", i * 1.37); g.scale.setScalar(1.5);
    return { g, rx: 20 + (i % 3) * 7, rz: 20 + (i % 4) * 5, y: 15 + ((i * 5) % 8) * 2.3, toc: 0.15 + (i % 3) * 0.018, pha: i * 0.5 + (i % 2) * 2.4, cx: 46 + (i % 2) * 14 };
  });

  return {
    nhom, den,
    capNhat(t, dung, caoXuong) {
      for (const m of tia) m.visible = !caoXuong;
      // Cảnh nhìn thẳng từ trên xuống để trống mặt nước cho phần chữ
      nhom.position.z = -dung * 95;
      for (const { m, lech } of may) m.setTime((t + lech) % 8);
      for (const { g, di, vl } of thuyen) {
        g.rotation.y = trenDuong(di, t, g.position); g.position.y = NUOC;
        vl.uniforms.uT!.value = t % 600;
      }
      for (const c of chim) {
        const a = c.pha + t * c.toc, h = Math.sin(t * 0.31 + c.pha);
        c.g.position.set(c.cx + c.rx * Math.cos(a), c.y + h * 2.2, -14 - c.rz * Math.sin(a));
        c.g.rotation.set(0, Math.atan2(c.rz * Math.cos(a), -c.rx * Math.sin(a)), 0, "YXZ"); c.g.rotation.x = -0.32;
      }
    },
  };
}
