/**
 * 3D 舞台几何（八方旅人风黄昏露天暖石遗迹箱庭）：
 * 多层纵深空间：
 *   - 远景天空穹幕 + 暮色远山/遗迹剪影（z = -46..-24）
 *   - 后殿残破拱门 + 凹槽石柱廊 + 俯瞰深谷的石栏杆（z = -16..-6.9）
 *   - 主战斗台阶石台 + 像素砂岩石砖 + 红金织锦长毯 + 圣殿铜纹圆环（z = -6.8..+4.8）
 *   - 四座铁火盆台座 + 随风波动的残破战旗 + 垂落摆动铁链 + 石缝风吹草簇
 *   - 前景虚化遮挡碎石/断柱角落（z = +6.5..+9.5），提供强烈 3D 视差
 */
import * as THREE from 'three';
import { STAGE } from './stage';
import type { PixelTextures } from './textures';

export interface StageWorld {
  /** 火盆火焰中心的世界坐标，供 lighting 挂点光源与火星 */
  braziers: THREE.Vector3[];
  /** 每帧驱动旗帜、铁链、草簇的微动动画 */
  update(now: number): void;
}

interface ClothBanner {
  geo: THREE.PlaneGeometry;
  base: Float32Array;
  phase: number;
}

interface SwayProp {
  obj: THREE.Object3D;
  baseRotZ: number;
  amp: number;
  speed: number;
  phase: number;
}

export function buildTempleStage(
  root: THREE.Group,
  tex: PixelTextures,
  disposer: { dispose(): void }[],
): StageWorld {
  // ---------- 共用 PBR 暖石/金属材质 ----------
  const floorMat = new THREE.MeshStandardMaterial({
    map: tex.floorMap,
    bumpMap: tex.floorBump,
    bumpScale: 0.08,
    roughnessMap: tex.floorRough,
    roughness: 0.85,
    metalness: 0.05,
  });
  const wallMat = new THREE.MeshStandardMaterial({
    map: tex.wallMap,
    bumpMap: tex.wallBump,
    bumpScale: 0.07,
    roughness: 0.88,
    metalness: 0.04,
  });
  const pillarMat = new THREE.MeshStandardMaterial({
    map: tex.pillarMap,
    bumpMap: tex.pillarBump,
    bumpScale: 0.08,
    roughness: 0.82,
    metalness: 0.04,
  });
  const trimStoneMat = new THREE.MeshStandardMaterial({
    color: 0xc8b290,
    roughness: 0.78,
    metalness: 0.06,
  });
  const darkStoneMat = new THREE.MeshStandardMaterial({
    color: 0x6f5e4d,
    roughness: 0.92,
    metalness: 0.04,
  });
  const bronzeMat = new THREE.MeshStandardMaterial({
    color: 0xb88b48,
    roughness: 0.36,
    metalness: 0.78,
  });
  const ironMat = new THREE.MeshStandardMaterial({
    color: 0x2d2a2d,
    roughness: 0.55,
    metalness: 0.82,
  });
  const carpetMat = new THREE.MeshStandardMaterial({
    map: tex.carpetMap,
    roughness: 0.92,
    metalness: 0.05,
  });
  const bannerMat = new THREE.MeshStandardMaterial({
    map: tex.bannerMap,
    transparent: true,
    alphaTest: 0.4,
    side: THREE.DoubleSide,
    roughness: 0.85,
  });
  const grassMat = new THREE.MeshStandardMaterial({
    map: tex.grassMap,
    transparent: true,
    alphaTest: 0.4,
    side: THREE.DoubleSide,
    roughness: 0.9,
  });

  disposer.push(
    floorMat, wallMat, pillarMat, trimStoneMat, darkStoneMat,
    bronzeMat, ironMat, carpetMat, bannerMat, grassMat,
  );

  const add = <T extends THREE.Object3D>(parent: THREE.Object3D, obj: T, x: number, y: number, z: number): T => {
    obj.position.set(x, y, z);
    parent.add(obj);
    return obj;
  };

  // ---------- 1. 黄昏露天穹顶天空 & 远景山脉/古塔剪影 ----------
  const skyGeo = new THREE.PlaneGeometry(110, 56);
  const skyMat = new THREE.MeshBasicMaterial({ map: tex.skyMap, fog: false, depthWrite: false });
  disposer.push(skyGeo, skyMat);
  const sky = add(root, new THREE.Mesh(skyGeo, skyMat), 0, 12.5, -48);
  sky.renderOrder = -10;

  // 远山与残破古桥/塔楼剪影（2 层大气透视）
  buildDistantHorizon(root, disposer);

  // ---------- 2. 主战斗台阶石台（L2） ----------
  const w = STAGE.halfW * 2;
  const d = STAGE.nearZ - STAGE.farZ;
  const cz = (STAGE.farZ + STAGE.nearZ) / 2;

  // 顶层石砖台面
  const slabGeo = new THREE.BoxGeometry(w + 1.4, 0.55, d + 1.2);
  disposer.push(slabGeo);
  const slab = add(root, new THREE.Mesh(slabGeo, floorMat), 0, -0.275, cz);
  slab.receiveShadow = true;

  // 台阶底座与悬崖石基（往下延伸，不再是浮空薄片）
  const stepGeo = new THREE.BoxGeometry(w + 2.4, 0.55, d + 2.0);
  const baseGeo = new THREE.BoxGeometry(w + 3.8, 4.8, d + 3.0);
  disposer.push(stepGeo, baseGeo);
  const step = add(root, new THREE.Mesh(stepGeo, wallMat), 0, -0.82, cz);
  step.receiveShadow = true;
  add(root, new THREE.Mesh(baseGeo, darkStoneMat), 0, -3.5, cz);

  // 舞台前后暖石收边 + 青铜饰条
  const borderGeo = new THREE.BoxGeometry(w + 1.6, 0.14, 0.24);
  const goldTrimGeo = new THREE.BoxGeometry(w + 1.4, 0.04, 0.09);
  disposer.push(borderGeo, goldTrimGeo);
  for (const z of [STAGE.nearZ + 0.5, STAGE.farZ - 0.5]) {
    const b = add(root, new THREE.Mesh(borderGeo, trimStoneMat), 0, 0.04, z);
    b.receiveShadow = true;
    b.castShadow = true;
  }
  add(root, new THREE.Mesh(goldTrimGeo, bronzeMat), 0, 0.03, STAGE.nearZ + 0.34);

  // 铺在战场中央的红金织锦长毯（横贯 Boss 与我方之间，强暖色视觉引导）
  const carpetGeo = new THREE.PlaneGeometry(w - 1.2, 2.75);
  disposer.push(carpetGeo);
  const carpet = add(root, new THREE.Mesh(carpetGeo, carpetMat), 0, 0.012, -0.35);
  carpet.rotation.x = -Math.PI / 2;
  carpet.receiveShadow = true;

  // 中央圣殿青铜镶嵌圆环
  const ringGeo = new THREE.RingGeometry(1.55, 1.72, 32);
  const innerRingGeo = new THREE.RingGeometry(1.15, 1.22, 24);
  disposer.push(ringGeo, innerRingGeo);
  for (const g of [ringGeo, innerRingGeo]) {
    const r = add(root, new THREE.Mesh(g, bronzeMat), -0.3, 0.016, -0.35);
    r.rotation.x = -Math.PI / 2;
    r.receiveShadow = true;
  }

  // ---------- 3. 后殿残破拱门 + 石栏杆 + 侧翼石柱廊（L0/L1） ----------
  buildBackSanctuary(root, wallMat, pillarMat, trimStoneMat, darkStoneMat, disposer);

  // ---------- 4. 四座铁火盆（前中后呼应，提供暖橘点光源） ----------
  const braziers: THREE.Vector3[] = [];
  const brazierCoords: [number, number, number][] = [
    [-5.35, 0, -4.6],
    [5.35, 0, -4.6],
    [-5.65, 0, 1.8],
    [5.65, 0, 1.8],
  ];
  const plinthGeo = new THREE.BoxGeometry(0.92, 0.95, 0.92);
  const plinthCapGeo = new THREE.BoxGeometry(1.06, 0.14, 1.06);
  const bowlGeo = new THREE.CylinderGeometry(0.46, 0.24, 0.36, 8);
  const coalGeo = new THREE.CylinderGeometry(0.36, 0.3, 0.1, 8);
  const coalMat = new THREE.MeshBasicMaterial({ color: 0xff6b24 });
  disposer.push(plinthGeo, plinthCapGeo, bowlGeo, coalGeo, coalMat);

  for (const [bx, by, bz] of brazierCoords) {
    const plinth = add(root, new THREE.Mesh(plinthGeo, wallMat), bx, by + 0.475, bz);
    plinth.castShadow = true;
    plinth.receiveShadow = true;
    const cap = add(root, new THREE.Mesh(plinthCapGeo, trimStoneMat), bx, by + 1.02, bz);
    cap.castShadow = true;
    cap.receiveShadow = true;
    const bowl = add(root, new THREE.Mesh(bowlGeo, ironMat), bx, by + 1.26, bz);
    bowl.castShadow = true;
    add(root, new THREE.Mesh(coalGeo, coalMat), bx, by + 1.41, bz);
    braziers.push(new THREE.Vector3(bx, by + 1.66, bz));
  }

  // ---------- 5. 随风飘动的残破战旗 ----------
  const banners: ClothBanner[] = [];
  const bannerSpecs: { x: number; y: number; z: number; ry: number; phase: number }[] = [
    { x: -3.55, y: 4.0, z: -7.65, ry: 0.08, phase: 0.3 },
    { x: 3.55, y: 4.0, z: -7.65, ry: -0.08, phase: 1.9 },
    { x: -6.3, y: 3.6, z: -3.0, ry: 0.52, phase: 3.1 },
    { x: 6.3, y: 3.6, z: -3.0, ry: -0.52, phase: 4.6 },
  ];
  const rodGeo = new THREE.CylinderGeometry(0.035, 0.035, 1.35, 6);
  disposer.push(rodGeo);

  for (const bs of bannerSpecs) {
    const rod = add(root, new THREE.Mesh(rodGeo, bronzeMat), bs.x, bs.y + 1.32, bs.z);
    rod.rotation.z = Math.PI / 2;
    rod.rotation.y = bs.ry;

    const geo = new THREE.PlaneGeometry(1.15, 2.5, 4, 10);
    disposer.push(geo);
    const mesh = add(root, new THREE.Mesh(geo, bannerMat), bs.x, bs.y, bs.z);
    mesh.rotation.y = bs.ry;
    mesh.castShadow = true;
    const pos = geo.attributes.position;
    const base = new Float32Array(pos.array.length);
    base.set(pos.array);
    banners.push({ geo, base, phase: bs.phase });
  }

  // ---------- 6. 轻微摆动的垂落铁链 & 石缝风吹草簇 ----------
  const swayProps: SwayProp[] = [];
  const linkGeo = new THREE.TorusGeometry(0.08, 0.022, 6, 10);
  disposer.push(linkGeo);
  for (const [idx, side] of [-1, 1].entries()) {
    const pivot = add(root, new THREE.Group(), 4.5 * side, 7.6, -7.2);
    const links = new THREE.InstancedMesh(linkGeo, ironMat, 12);
    disposer.push(links);
    const m = new THREE.Matrix4();
    const e = new THREE.Euler();
    const q = new THREE.Quaternion();
    for (let i = 0; i < 12; i++) {
      q.setFromEuler(e.set(0, i % 2 ? Math.PI / 2 : 0, Math.PI / 2));
      links.setMatrixAt(i, m.compose(new THREE.Vector3(0, -i * 0.25, 0), q, new THREE.Vector3(1, 1, 1)));
    }
    pivot.add(links);
    swayProps.push({ obj: pivot, baseRotZ: 0, amp: 0.045, speed: 1.15, phase: idx * 2.1 });
  }

  // 舞台边缘石缝中的像素草簇（双交叉平面，受风微摆）
  const grassGeo = new THREE.PlaneGeometry(0.65, 0.52);
  disposer.push(grassGeo);
  const grassSpots: [number, number, number][] = [
    [-4.9, -5.8, 0.9], [-3.8, -6.3, 0.75], [4.7, -6.0, 0.85], [3.6, -6.2, 0.7],
    [-5.1, 3.6, 1.0], [-4.5, 4.3, 0.8], [5.0, 3.9, 0.95], [4.2, 4.4, 0.75],
    [-5.4, -1.2, 0.85], [5.3, -0.8, 0.8],
  ];
  grassSpots.forEach(([gx, gz, sc], idx) => {
    const holder = add(root, new THREE.Group(), gx, 0.01, gz);
    for (const rot of [0.25, -0.55]) {
      const p = new THREE.Mesh(grassGeo, grassMat);
      p.position.y = 0.24 * sc;
      p.scale.setScalar(sc);
      p.rotation.y = rot + idx * 0.4;
      holder.add(p);
    }
    swayProps.push({ obj: holder, baseRotZ: 0, amp: 0.09, speed: 2.2 + (idx % 3) * 0.35, phase: idx * 1.3 });
  });

  // ---------- 7. 前景箱庭虚化遮挡（L4：碎石、断柱头、矮墙角，制造强烈 3D 视差） ----------
  buildForegroundFraming(root, wallMat, pillarMat, darkStoneMat, disposer);

  return {
    braziers,
    update(now: number): void {
      // 战旗布料风波动画：顶部固定（v 接近顶部不动），越往下摆幅越大
      for (const b of banners) {
        const pos = b.geo.attributes.position as THREE.BufferAttribute;
        for (let i = 0; i < pos.count; i++) {
          const bx = b.base[i * 3];
          const by = b.base[i * 3 + 1];
          const bz = b.base[i * 3 + 2];
          // y ∈ [-1.25, +1.25] -> top=0, bottom=1
          const drop = Math.max(0, (1.25 - by) / 2.5);
          const wave = Math.sin(now * 2.4 + b.phase - drop * 3.8 + bx * 1.4) * 0.14 * drop * drop
            + Math.sin(now * 4.1 + b.phase + drop * 5.2) * 0.03 * drop;
          pos.setXYZ(i, bx + wave * 0.25, by, bz + wave);
        }
        pos.needsUpdate = true;
      }
      // 铁链与草簇轻摆
      for (const sp of swayProps) {
        sp.obj.rotation.z = sp.baseRotZ + Math.sin(now * sp.speed + sp.phase) * sp.amp;
      }
    },
  };
}

/** 远景暮色山峦与古遗迹剪影（不依赖复杂高模，靠大气层次撑起开阔天地） */
function buildDistantHorizon(root: THREE.Group, disposer: { dispose(): void }[]): void {
  const farMat = new THREE.MeshBasicMaterial({ color: 0x5c4750, fog: true });
  const midMat = new THREE.MeshBasicMaterial({ color: 0x45353c, fog: true });
  const ruinMat = new THREE.MeshStandardMaterial({ color: 0x6b5349, roughness: 0.95 });
  disposer.push(farMat, midMat, ruinMat);

  const ridgeShape = (pts: [number, number][]): THREE.ShapeGeometry => {
    const s = new THREE.Shape();
    s.moveTo(pts[0][0], -12);
    for (const [x, y] of pts) s.lineTo(x, y);
    s.lineTo(pts[pts.length - 1][0], -12);
    s.closePath();
    const g = new THREE.ShapeGeometry(s);
    disposer.push(g);
    return g;
  };

  // 最远层连绵暮色群山
  const farPts: [number, number][] = [
    [-46, 3], [-36, 9.5], [-26, 6.2], [-17, 11.8], [-8, 5.5],
    [0, 3.8], [10, 7.6], [20, 12.2], [31, 7.0], [46, 10.5],
  ];
  const farMesh = new THREE.Mesh(ridgeShape(farPts), farMat);
  farMesh.position.set(0, -1.5, -40);
  root.add(farMesh);

  // 中远层山崖与远处高塔剪影
  const midPts: [number, number][] = [
    [-38, 1.5], [-28, 6.4], [-19, 3.2], [-11, 4.6], [-4, 1.0],
    [5, 1.6], [14, 5.8], [23, 3.8], [34, 7.4], [42, 2.5],
  ];
  const midMesh = new THREE.Mesh(ridgeShape(midPts), midMat);
  midMesh.position.set(0, -2.5, -28);
  root.add(midMesh);

  // 远处山脊上的断塔与引水桥拱剪影（略偏左落进主拱门视野，强化“高塔遗迹”世界观）
  const towerGeo = new THREE.BoxGeometry(1.8, 7.6, 1.8);
  const spireGeo = new THREE.ConeGeometry(1.3, 2.4, 4);
  disposer.push(towerGeo, spireGeo);
  const tower = new THREE.Mesh(towerGeo, ruinMat);
  tower.position.set(-2.4, 4.6, -34);
  const spire = new THREE.Mesh(spireGeo, ruinMat);
  spire.position.set(-2.4, 9.5, -34);
  spire.rotation.y = Math.PI / 4;
  root.add(tower, spire);

  // 右侧远方破损引水桥
  const pierGeo = new THREE.BoxGeometry(0.9, 6, 1.2);
  const spanGeo = new THREE.BoxGeometry(9.5, 0.9, 1.1);
  disposer.push(pierGeo, spanGeo);
  for (let i = 0; i < 4; i++) {
    const p = new THREE.Mesh(pierGeo, ruinMat);
    p.position.set(11 + i * 2.8, 2.2, -25);
    root.add(p);
  }
  const span = new THREE.Mesh(spanGeo, ruinMat);
  span.position.set(15.2, 5.4, -25);
  root.add(span);
}

/** 后殿主景：中央石拱门 + 两侧残柱廊 + 低矮石护栏 */
function buildBackSanctuary(
  root: THREE.Group,
  wallMat: THREE.Material,
  pillarMat: THREE.Material,
  trimMat: THREE.Material,
  darkMat: THREE.Material,
  disposer: { dispose(): void }[],
): void {
  const add = (mesh: THREE.Mesh, x: number, y: number, z: number): THREE.Mesh => {
    mesh.position.set(x, y, z);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    root.add(mesh);
    return mesh;
  };

  // 后缘石栏杆（半透明镂空感：每隔 1.4m 一根石柱 + 顶部扶手，露出后方金色山谷）
  const balusterGeo = new THREE.BoxGeometry(0.24, 0.85, 0.24);
  const railGeo = new THREE.BoxGeometry(4.2, 0.16, 0.34);
  disposer.push(balusterGeo, railGeo);
  for (const side of [-1, 1]) {
    add(new THREE.Mesh(railGeo, trimMat), side * 4.1, 0.92, -7.15);
    for (let i = 0; i < 4; i++) {
      add(new THREE.Mesh(balusterGeo, wallMat), side * (2.3 + i * 1.15), 0.44, -7.15);
    }
  }

  // 中央宏伟残破石拱门（拱券完整落入镜头上中景，框住夕阳、光束与远方遗迹孤塔）
  const archPierGeo = new THREE.BoxGeometry(1.12, 3.35, 1.25);
  const archCapGeo = new THREE.BoxGeometry(1.42, 0.34, 1.42);
  disposer.push(archPierGeo, archCapGeo);
  for (const side of [-1, 1]) {
    add(new THREE.Mesh(archPierGeo, wallMat), side * 2.45, 1.68, -8.2);
    add(new THREE.Mesh(archCapGeo, trimMat), side * 2.45, 3.45, -8.2);
    add(new THREE.Mesh(archCapGeo, trimMat), side * 2.45, 0.17, -8.2);
  }
  // 半圆拱券块（右侧保留残破缺口，让夕阳金光斜穿而入）
  const voussoirGeo = new THREE.BoxGeometry(0.74, 0.56, 1.12);
  disposer.push(voussoirGeo);
  const archR = 2.45;
  for (let i = 0; i <= 10; i++) {
    if (i === 7 || i === 8) continue;
    const a = (i / 10) * Math.PI;
    const vx = -Math.cos(a) * archR;
    const vy = 3.55 + Math.sin(a) * (archR * 0.82);
    const v = add(new THREE.Mesh(voussoirGeo, i % 2 ? wallMat : trimMat), vx, vy, -8.2);
    v.rotation.z = Math.PI / 2 - a;
  }

  // 两侧纵深凹槽巨柱廊（完整柱与断柱交错，强化三维透视走廊感）
  const shaftFull = new THREE.CylinderGeometry(0.46, 0.54, 7.6, 12);
  const shaftBroken = new THREE.CylinderGeometry(0.48, 0.55, 3.6, 12);
  const colBase = new THREE.BoxGeometry(1.38, 0.42, 1.38);
  const colCap = new THREE.BoxGeometry(1.48, 0.38, 1.48);
  const lintelGeo = new THREE.BoxGeometry(1.15, 0.72, 6.2);
  disposer.push(shaftFull, shaftBroken, colBase, colCap, lintelGeo);

  const pillars: { x: number; z: number; broken?: boolean }[] = [
    { x: -6.4, z: -8.2 },
    { x: 6.4, z: -8.2 },
    { x: -6.8, z: -3.2 },
    { x: 6.8, z: -3.2, broken: true },
    { x: -7.1, z: 2.2, broken: true },
    { x: 7.1, z: 2.2 },
    { x: -8.8, z: -13.5 },
    { x: -4.2, z: -14.2, broken: true },
    { x: 4.2, z: -14.2 },
    { x: 8.8, z: -13.5 },
  ];

  for (const p of pillars) {
    add(new THREE.Mesh(colBase, trimMat), p.x, 0.21, p.z);
    if (p.broken) {
      const m = add(new THREE.Mesh(shaftBroken, pillarMat), p.x, 2.0, p.z);
      m.rotation.z = p.x < 0 ? 0.03 : -0.04;
    } else {
      add(new THREE.Mesh(shaftFull, pillarMat), p.x, 4.1, p.z);
      add(new THREE.Mesh(colCap, trimMat), p.x, 8.05, p.z);
    }
  }

  // 左侧顶部残存的石横梁（给斜射阳光留下立体投射间隙）
  add(new THREE.Mesh(lintelGeo, wallMat), -6.6, 8.6, -5.7);
  add(new THREE.Mesh(lintelGeo, wallMat), 6.6, 8.6, -10.8);

  // 倒塌在角落的圆石柱鼓与断墙块
  const drumGeo = new THREE.CylinderGeometry(0.45, 0.48, 1.35, 10);
  const blockGeo = new THREE.BoxGeometry(1.7, 1.2, 0.9);
  disposer.push(drumGeo, blockGeo);
  const d1 = add(new THREE.Mesh(drumGeo, pillarMat), 5.6, 0.42, -6.1);
  d1.rotation.set(0.1, 0.6, Math.PI / 2);
  const d2 = add(new THREE.Mesh(drumGeo, pillarMat), -5.8, 0.42, 3.8);
  d2.rotation.set(0.1, -0.8, Math.PI / 2);
  const w1 = add(new THREE.Mesh(blockGeo, darkMat), -7.4, 0.6, -5.6);
  w1.rotation.y = 0.22;
}

/** 前景箱庭遮挡（置于焦平面前方，配合移轴景深形成近景虚化与强烈 3D 视差） */
function buildForegroundFraming(
  root: THREE.Group,
  wallMat: THREE.Material,
  pillarMat: THREE.Material,
  darkMat: THREE.Material,
  disposer: { dispose(): void }[],
): void {
  const parapetGeo = new THREE.BoxGeometry(2.6, 1.35, 0.95);
  const rockGeo = new THREE.DodecahedronGeometry(0.38, 0);
  const fgColGeo = new THREE.CylinderGeometry(0.55, 0.62, 5.5, 10);
  disposer.push(parapetGeo, rockGeo, fgColGeo);

  // 左右近景低矮残墙角（只占画面左下/右下微弱边角，绝不挡住角色与指令栏）
  for (const side of [-1, 1]) {
    const wall = new THREE.Mesh(parapetGeo, wallMat);
    wall.position.set(side * 6.3, 0.15, STAGE.nearZ + 2.5);
    wall.rotation.y = side * -0.26;
    wall.receiveShadow = true;
    root.add(wall);

    // 极边缘的高大近景柱剪影（画面最左右外侧，相机微动时视差极强）
    const fgCol = new THREE.Mesh(fgColGeo, pillarMat);
    fgCol.position.set(side * 8.4, 2.2, STAGE.nearZ + 3.4);
    root.add(fgCol);
  }

  // 台缘前景碎石
  const rocks: [number, number, number, number][] = [
    [-4.8, 0.05, STAGE.nearZ + 1.15, 0.9],
    [-3.7, -0.02, STAGE.nearZ + 1.45, 0.65],
    [4.6, 0.06, STAGE.nearZ + 1.2, 1.0],
    [3.5, -0.03, STAGE.nearZ + 1.5, 0.6],
    [-5.6, 0.18, STAGE.nearZ + 1.9, 1.15],
    [5.5, 0.15, STAGE.nearZ + 1.85, 1.1],
  ];
  rocks.forEach(([x, y, z, s], i) => {
    const r = new THREE.Mesh(rockGeo, darkMat);
    r.position.set(x, y, z);
    r.scale.set(s * 1.15, s * 0.72, s);
    r.rotation.set(i * 0.8, i * 1.3, i * 0.5);
    root.add(r);
  });
}
