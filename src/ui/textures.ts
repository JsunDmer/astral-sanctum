/**
 * HD-2D 程序化像素 PBR 贴图库：
 * 用离屏 Canvas 生成带 NearestFilter 像素锐利度的漫反射 + 凹凸 + 粗糙度贴图。
 * 这样 3D 几何体既有八方旅人式的温润暖石像素质感，又完全吃现代实时光照与高光。
 */
import * as THREE from 'three';

export interface PixelTextures {
  floorMap: THREE.CanvasTexture;
  floorBump: THREE.CanvasTexture;
  floorRough: THREE.CanvasTexture;
  wallMap: THREE.CanvasTexture;
  wallBump: THREE.CanvasTexture;
  pillarMap: THREE.CanvasTexture;
  pillarBump: THREE.CanvasTexture;
  carpetMap: THREE.CanvasTexture;
  bannerMap: THREE.CanvasTexture;
  grassMap: THREE.CanvasTexture;
  skyMap: THREE.CanvasTexture;
  softGlow: THREE.CanvasTexture;
  sunbeamMap: THREE.CanvasTexture;
  contactShadow: THREE.CanvasTexture;
}

function makeRng(seed: number): () => number {
  let s = seed | 0 || 1;
  return () => {
    s = (s * 16807) % 2147483647;
    return (s - 1) / 2147483646;
  };
}

function makeCanvas(w: number, h: number): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const ctx = c.getContext('2d')!;
  ctx.imageSmoothingEnabled = false;
  return [c, ctx];
}

function toPixelTex(
  canvas: HTMLCanvasElement,
  disposer: { dispose(): void }[],
  opts: { repeatX?: number; repeatY?: number; srgb?: boolean; linear?: boolean } = {},
): THREE.CanvasTexture {
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  if (opts.repeatX || opts.repeatY) {
    tex.repeat.set(opts.repeatX ?? 1, opts.repeatY ?? 1);
  }
  if (opts.linear) {
    tex.magFilter = THREE.LinearFilter;
    tex.minFilter = THREE.LinearMipmapLinearFilter;
  } else {
    tex.magFilter = THREE.NearestFilter;
    tex.minFilter = THREE.NearestFilter;
    tex.generateMipmaps = false;
  }
  if (opts.srgb) tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  disposer.push(tex);
  return tex;
}

/** 暖石殿石砖地面（漫反射 + 凹凸 + 粗糙度）：风化砂岩块 + 倒角高光 + 缝隙青苔 */
function createStoneFloor(disposer: { dispose(): void }[]): {
  map: THREE.CanvasTexture;
  bump: THREE.CanvasTexture;
  rough: THREE.CanvasTexture;
} {
  const W = 128, H = 128;
  const [cCol, col] = makeCanvas(W, H);
  const [cBmp, bmp] = makeCanvas(W, H);
  const [cRgh, rgh] = makeCanvas(W, H);
  const rnd = makeRng(104729);

  // 暗色砖缝底
  col.fillStyle = '#382e26';
  col.fillRect(0, 0, W, H);
  bmp.fillStyle = '#181818';
  bmp.fillRect(0, 0, W, H);
  rgh.fillStyle = '#f5f5f5'; // 缝隙极粗糙
  rgh.fillRect(0, 0, W, H);

  const rows = 4;
  const tileH = H / rows;
  const palette = [
    [164, 144, 118],
    [152, 134, 110],
    [174, 154, 126],
    [142, 126, 106],
    [158, 139, 113],
  ];

  for (let r = 0; r < rows; r++) {
    const cols = r % 2 === 0 ? 4 : 4;
    const tileW = W / cols;
    const shift = r % 2 === 0 ? 0 : tileW / 2;
    for (let c = -1; c <= cols; c++) {
      const x = Math.round(c * tileW + shift);
      const y = Math.round(r * tileH);
      const [br, bg, bb] = palette[Math.floor(rnd() * palette.length)];
      const bx = x + 2, by = y + 2, bw = tileW - 3, bh = tileH - 3;

      // 主石面
      col.fillStyle = `rgb(${br},${bg},${bb})`;
      col.fillRect(bx, by, bw, bh);
      bmp.fillStyle = '#c8c8c8';
      bmp.fillRect(bx, by, bw, bh);
      // 磨光石面中间偏光滑，反出黄昏暖光
      rgh.fillStyle = '#929292';
      rgh.fillRect(bx + 2, by + 2, bw - 4, bh - 4);

      // 像素倒角：左上受光亮边，右下暗边
      col.fillStyle = `rgb(${Math.min(255, br + 24)},${Math.min(255, bg + 20)},${Math.min(255, bb + 16)})`;
      col.fillRect(bx, by, bw, 2);
      col.fillRect(bx, by, 2, bh);
      col.fillStyle = `rgb(${Math.max(0, br - 28)},${Math.max(0, bg - 24)},${Math.max(0, bb - 20)})`;
      col.fillRect(bx, by + bh - 2, bw, 2);
      col.fillRect(bx + bw - 2, by, 2, bh);

      bmp.fillStyle = '#ececec';
      bmp.fillRect(bx + 1, by + 1, bw - 2, 1);
      bmp.fillStyle = '#707070';
      bmp.fillRect(bx, by + bh - 2, bw, 2);

      // 颗粒噪点 + 细裂纹
      for (let k = 0; k < 42; k++) {
        const px = bx + Math.floor(rnd() * bw);
        const py = by + Math.floor(rnd() * bh);
        const d = (rnd() - 0.5) * 26;
        col.fillStyle = `rgb(${Math.round(br + d)},${Math.round(bg + d * 0.9)},${Math.round(bb + d * 0.8)})`;
        col.fillRect(px, py, 1, 1);
        const bv = Math.round(185 + d * 1.4);
        bmp.fillStyle = `rgb(${bv},${bv},${bv})`;
        bmp.fillRect(px, py, 1, 1);
      }
      if (rnd() < 0.45) {
        let cx = bx + 4 + Math.floor(rnd() * (bw - 8));
        let cy = by + 4 + Math.floor(rnd() * (bh - 8));
        col.fillStyle = '#534538';
        bmp.fillStyle = '#303030';
        for (let s = 0; s < 6; s++) {
          col.fillRect(cx, cy, 1, 1);
          bmp.fillRect(cx, cy, 1, 1);
          cx += rnd() < 0.5 ? 1 : 0;
          cy += rnd() < 0.6 ? 1 : -1;
        }
      }
      // 砖缝角落偶发暖绿青苔（八方旅人露天遗迹味）
      if (rnd() < 0.35) {
        const mx = bx + (rnd() < 0.5 ? -1 : bw - 3);
        const my = by + (rnd() < 0.5 ? -1 : bh - 3);
        for (let m = 0; m < 6; m++) {
          col.fillStyle = rnd() < 0.5 ? '#5c7846' : '#738f52';
          col.fillRect(mx + Math.floor(rnd() * 5), my + Math.floor(rnd() * 4), 1, 1);
          rgh.fillStyle = '#e8e8e8';
          rgh.fillRect(mx + Math.floor(rnd() * 5), my + Math.floor(rnd() * 4), 1, 1);
        }
      }
    }
  }

  return {
    map: toPixelTex(cCol, disposer, { repeatX: 6, repeatY: 6, srgb: true }),
    bump: toPixelTex(cBmp, disposer, { repeatX: 6, repeatY: 6 }),
    rough: toPixelTex(cRgh, disposer, { repeatX: 6, repeatY: 6 }),
  };
}

/** 暖砂岩砌块墙面贴图 */
function createStoneWall(disposer: { dispose(): void }[]): { map: THREE.CanvasTexture; bump: THREE.CanvasTexture } {
  const W = 96, H = 96;
  const [cCol, col] = makeCanvas(W, H);
  const [cBmp, bmp] = makeCanvas(W, H);
  const rnd = makeRng(33921);

  col.fillStyle = '#3f342b';
  col.fillRect(0, 0, W, H);
  bmp.fillStyle = '#1d1d1d';
  bmp.fillRect(0, 0, W, H);

  const rows = 6;
  const rh = H / rows;
  for (let r = 0; r < rows; r++) {
    const cols = 3;
    const rw = W / cols;
    const shift = r % 2 === 0 ? 0 : rw / 2;
    for (let c = -1; c <= cols; c++) {
      const x = Math.round(c * rw + shift) + 1;
      const y = Math.round(r * rh) + 1;
      const bw = rw - 2, bh = rh - 2;
      const shade = Math.round((rnd() - 0.5) * 24);
      const br = 158 + shade, bg = 138 + shade, bb = 114 + shade;
      col.fillStyle = `rgb(${br},${bg},${bb})`;
      col.fillRect(x, y, bw, bh);
      col.fillStyle = `rgb(${br + 20},${bg + 16},${bb + 12})`;
      col.fillRect(x, y, bw, 1);
      col.fillStyle = `rgb(${br - 26},${bg - 22},${bb - 18})`;
      col.fillRect(x, y + bh - 2, bw, 2);

      bmp.fillStyle = '#c4c4c4';
      bmp.fillRect(x, y, bw, bh);
      for (let k = 0; k < 28; k++) {
        const px = x + Math.floor(rnd() * bw);
        const py = y + Math.floor(rnd() * bh);
        const d = (rnd() - 0.5) * 22;
        col.fillStyle = `rgb(${Math.round(br + d)},${Math.round(bg + d * 0.9)},${Math.round(bb + d * 0.8)})`;
        col.fillRect(px, py, 1, 1);
      }
      // 底部石块带一点苔藓风化
      if (r >= 4 && rnd() < 0.5) {
        for (let m = 0; m < 10; m++) {
          col.fillStyle = rnd() < 0.5 ? '#556f42' : '#6c874f';
          col.fillRect(x + Math.floor(rnd() * bw), y + bh - 1 - Math.floor(rnd() * 4), 1, 1);
        }
      }
    }
  }
  return {
    map: toPixelTex(cCol, disposer, { repeatX: 2, repeatY: 2, srgb: true }),
    bump: toPixelTex(cBmp, disposer, { repeatX: 2, repeatY: 2 }),
  };
}

/** 凹槽石柱贴图（古典柱身纵槽 + 节段石环） */
function createPillar(disposer: { dispose(): void }[]): { map: THREE.CanvasTexture; bump: THREE.CanvasTexture } {
  const W = 64, H = 128;
  const [cCol, col] = makeCanvas(W, H);
  const [cBmp, bmp] = makeCanvas(W, H);
  const rnd = makeRng(77123);

  for (let x = 0; x < W; x++) {
    const flute = Math.sin((x / W) * Math.PI * 16);
    const v = Math.round(flute * 18);
    const bv = Math.round(145 + flute * 60);
    col.fillStyle = `rgb(${168 + v},${149 + v},${122 + v})`;
    col.fillRect(x, 0, 1, H);
    bmp.fillStyle = `rgb(${bv},${bv},${bv})`;
    bmp.fillRect(x, 0, 1, H);
  }
  // 横向柱节拼缝
  for (let y = 24; y < H; y += 26) {
    col.fillStyle = '#5c4c3d';
    col.fillRect(0, y, W, 2);
    col.fillStyle = '#ccb696';
    col.fillRect(0, y + 2, W, 1);
    bmp.fillStyle = '#252525';
    bmp.fillRect(0, y, W, 2);
  }
  // 颗粒磨损 + 底部青苔
  for (let k = 0; k < 400; k++) {
    const px = Math.floor(rnd() * W);
    const py = Math.floor(rnd() * H);
    const dark = rnd() < 0.5;
    col.fillStyle = dark ? 'rgba(65,50,38,0.28)' : 'rgba(240,224,195,0.22)';
    col.fillRect(px, py, 1, 1);
  }
  for (let k = 0; k < 120; k++) {
    const px = Math.floor(rnd() * W);
    const py = H - 1 - Math.floor(rnd() * 24);
    col.fillStyle = rnd() < 0.5 ? '#587243' : '#6f8b52';
    col.fillRect(px, py, 2, 1);
  }
  return {
    map: toPixelTex(cCol, disposer, { srgb: true }),
    bump: toPixelTex(cBmp, disposer),
  };
}

/** 神殿红金织锦长地毯（像素刺绣边 + 风化破损感） */
function createCarpet(disposer: { dispose(): void }[]): THREE.CanvasTexture {
  const W = 128, H = 64;
  const [c, ctx] = makeCanvas(W, H);
  const rnd = makeRng(5521);

  ctx.fillStyle = '#6f2228';
  ctx.fillRect(0, 0, W, H);

  // 上下金线织边
  ctx.fillStyle = '#d4a24c';
  ctx.fillRect(0, 4, W, 3);
  ctx.fillRect(0, H - 7, W, 3);
  ctx.fillStyle = '#8e3236';
  ctx.fillRect(0, 8, W, H - 16);
  ctx.fillStyle = '#631d22';
  ctx.fillRect(0, 12, W, H - 24);

  // 中央菱形金纹（呼应素质四连宝石）
  for (let x = 10; x < W; x += 24) {
    ctx.fillStyle = '#cfa04e';
    for (let d = 0; d <= 7; d++) {
      ctx.fillRect(x - d, H / 2 - (7 - d), 1, 1);
      ctx.fillRect(x + d, H / 2 - (7 - d), 1, 1);
      ctx.fillRect(x - d, H / 2 + (7 - d), 1, 1);
      ctx.fillRect(x + d, H / 2 + (7 - d), 1, 1);
    }
    ctx.fillStyle = '#9b3634';
    ctx.fillRect(x - 2, H / 2 - 2, 5, 5);
    ctx.fillStyle = '#e8be6a';
    ctx.fillRect(x - 1, H / 2 - 1, 3, 3);
  }
  // 边缘金穗与尘土风化
  for (let k = 0; k < 280; k++) {
    const px = Math.floor(rnd() * W);
    const py = Math.floor(rnd() * H);
    ctx.fillStyle = rnd() < 0.5 ? 'rgba(30,12,12,0.22)' : 'rgba(195,165,120,0.16)';
    ctx.fillRect(px, py, 2, 1);
  }
  return toPixelTex(c, disposer, { repeatX: 3, repeatY: 1, srgb: true });
}

/** 垂挂战旗（透明底部破损流苏） */
function createBanner(disposer: { dispose(): void }[]): THREE.CanvasTexture {
  const W = 32, H = 64;
  const [c, ctx] = makeCanvas(W, H);
  ctx.clearRect(0, 0, W, H);

  for (let y = 0; y < H; y++) {
    for (let x = 0; x < W; x++) {
      // 底部燕尾+破损裁切
      const notch = Math.abs(x - W / 2) * 0.7;
      const jagged = ((x * 7 + 3) % 5) - 2;
      if (y > H - 14 + notch + jagged) continue;
      if (x < 2 || x >= W - 2) ctx.fillStyle = '#d4a149';
      else if (x === 3 || x === W - 4) ctx.fillStyle = '#4a151a';
      else ctx.fillStyle = (x + y) % 5 === 0 ? '#7d262b' : '#8d2d32';
      ctx.fillRect(x, y, 1, 1);
    }
  }
  // 旗面金色太阳纹章
  ctx.fillStyle = '#eac06b';
  const cx = W / 2, cy = 22;
  for (let d = 0; d <= 6; d++) {
    ctx.fillRect(cx - d, cy - (6 - d), d * 2 + 1, 1);
    ctx.fillRect(cx - d, cy + (6 - d), d * 2 + 1, 1);
  }
  ctx.fillStyle = '#8d2d32';
  ctx.fillRect(cx - 2, cy - 2, 5, 5);
  ctx.fillStyle = '#fff0b8';
  ctx.fillRect(cx - 1, cy - 1, 3, 3);

  const tex = toPixelTex(c, disposer, { srgb: true });
  tex.wrapS = THREE.ClampToEdgeWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  return tex;
}

/** 石缝风吹草簇（像素风） */
function createGrass(disposer: { dispose(): void }[]): THREE.CanvasTexture {
  const W = 24, H = 20;
  const [c, ctx] = makeCanvas(W, H);
  ctx.clearRect(0, 0, W, H);
  const blades = [
    { x: 5, h: 11, lean: -3, col: '#587840' },
    { x: 9, h: 15, lean: -1, col: '#779a50' },
    { x: 12, h: 17, lean: 1, col: '#8eb25c' },
    { x: 15, h: 13, lean: 2, col: '#698a47' },
    { x: 18, h: 10, lean: 4, col: '#506e3a' },
  ];
  for (const b of blades) {
    for (let i = 0; i < b.h; i++) {
      const t = i / b.h;
      const px = Math.round(b.x + b.lean * t * t);
      const py = H - 1 - i;
      ctx.fillStyle = i > b.h - 4 ? '#b7c96d' : b.col;
      ctx.fillRect(px, py, i < b.h * 0.5 ? 2 : 1, 1);
    }
  }
  const tex = toPixelTex(c, disposer, { srgb: true });
  tex.wrapS = THREE.ClampToEdgeWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  return tex;
}

/** 八方旅人式黄金黄昏露天穹顶天空 */
function createSkyDome(disposer: { dispose(): void }[]): THREE.CanvasTexture {
  const W = 512, H = 256;
  const [c, ctx] = makeCanvas(W, H);
  ctx.imageSmoothingEnabled = true;

  // 垂直黄昏渐变：深邃暮蓝天顶 → 暖紫过渡 → 琥珀金橘地平线
  const g = ctx.createLinearGradient(0, 0, 0, H);
  g.addColorStop(0.0, '#182542');
  g.addColorStop(0.26, '#2e3f63');
  g.addColorStop(0.46, '#6e5a72');
  g.addColorStop(0.62, '#c47b52');
  g.addColorStop(0.75, '#f0aa64');
  g.addColorStop(0.86, '#ffd592');
  g.addColorStop(1.0, '#785a48');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, W, H);

  // 偏左黄昏落日辉光
  const sx = W * 0.36, sy = H * 0.64;
  const sun = ctx.createRadialGradient(sx, sy, 4, sx, sy, 140);
  sun.addColorStop(0, 'rgba(255,250,220,0.95)');
  sun.addColorStop(0.18, 'rgba(255,214,132,0.68)');
  sun.addColorStop(0.48, 'rgba(244,148,78,0.28)');
  sun.addColorStop(1, 'rgba(244,148,78,0)');
  ctx.fillStyle = sun;
  ctx.fillRect(0, 0, W, H);

  // 水平带状晚霞云层
  const rnd = makeRng(88421);
  for (let i = 0; i < 36; i++) {
    const cx = rnd() * W;
    const cy = H * (0.34 + rnd() * 0.36);
    const cw = 36 + rnd() * 110;
    const ch = 4 + rnd() * 11;
    const warm = cy > H * 0.52;
    const cg = ctx.createRadialGradient(cx, cy, 2, cx, cy, cw * 0.55);
    cg.addColorStop(0, warm ? 'rgba(255,220,158,0.34)' : 'rgba(195,140,138,0.22)');
    cg.addColorStop(1, 'rgba(255,180,120,0)');
    ctx.fillStyle = cg;
    ctx.save();
    ctx.translate(cx, cy);
    ctx.scale(1, ch / (cw * 0.5));
    ctx.beginPath();
    ctx.arc(0, 0, cw * 0.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  return toPixelTex(c, disposer, { srgb: true, linear: true });
}

/** 柔光圆点（3D 浮尘/火星/魔法粒子） */
function createSoftGlow(disposer: { dispose(): void }[]): THREE.CanvasTexture {
  const S = 64;
  const [c, ctx] = makeCanvas(S, S);
  ctx.imageSmoothingEnabled = true;
  const g = ctx.createRadialGradient(S / 2, S / 2, 0, S / 2, S / 2, S / 2);
  g.addColorStop(0, 'rgba(255,255,255,1)');
  g.addColorStop(0.35, 'rgba(255,240,200,0.75)');
  g.addColorStop(0.7, 'rgba(255,190,110,0.2)');
  g.addColorStop(1, 'rgba(255,160,80,0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, S, S);
  return toPixelTex(c, disposer, { srgb: true, linear: true });
}

/** 体积光柱（丁达尔斜射阳光） */
function createSunbeam(disposer: { dispose(): void }[]): THREE.CanvasTexture {
  const W = 128, H = 256;
  const [c, ctx] = makeCanvas(W, H);
  ctx.imageSmoothingEnabled = true;
  const img = ctx.createImageData(W, H);
  for (let y = 0; y < H; y++) {
    const ty = y / (H - 1); // 0=顶 1=底
    const vFade = Math.sin(Math.min(1, ty * 1.15) * Math.PI) * Math.pow(1 - ty, 0.45);
    for (let x = 0; x < W; x++) {
      const tx = (x / (W - 1)) * 2 - 1;
      const hFade = Math.pow(Math.max(0, 1 - tx * tx), 2.1);
      // 细微光束条纹
      const streak = 0.78 + 0.22 * Math.sin(tx * 11 + 0.7);
      const a = Math.max(0, Math.min(1, vFade * hFade * streak));
      const idx = (y * W + x) * 4;
      img.data[idx] = 255;
      img.data[idx + 1] = 224;
      img.data[idx + 2] = 160;
      img.data[idx + 3] = Math.round(a * 255);
    }
  }
  ctx.putImageData(img, 0, 0);
  const tex = toPixelTex(c, disposer, { srgb: true, linear: true });
  tex.wrapS = THREE.ClampToEdgeWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  return tex;
}

/** 角色脚底接触软阴影 */
function createContactShadow(disposer: { dispose(): void }[]): THREE.CanvasTexture {
  const S = 64;
  const [c, ctx] = makeCanvas(S, S);
  ctx.imageSmoothingEnabled = true;
  const g = ctx.createRadialGradient(S / 2, S / 2, 2, S / 2, S / 2, S / 2);
  g.addColorStop(0, 'rgba(18,12,8,0.68)');
  g.addColorStop(0.55, 'rgba(18,12,8,0.32)');
  g.addColorStop(1, 'rgba(18,12,8,0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, S, S);
  const tex = toPixelTex(c, disposer, { linear: true });
  tex.wrapS = THREE.ClampToEdgeWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  return tex;
}

export function createPixelTextures(disposer: { dispose(): void }[]): PixelTextures {
  const floor = createStoneFloor(disposer);
  const wall = createStoneWall(disposer);
  const pillar = createPillar(disposer);
  return {
    floorMap: floor.map,
    floorBump: floor.bump,
    floorRough: floor.rough,
    wallMap: wall.map,
    wallBump: wall.bump,
    pillarMap: pillar.map,
    pillarBump: pillar.bump,
    carpetMap: createCarpet(disposer),
    bannerMap: createBanner(disposer),
    grassMap: createGrass(disposer),
    skyMap: createSkyDome(disposer),
    softGlow: createSoftGlow(disposer),
    sunbeamMap: createSunbeam(disposer),
    contactShadow: createContactShadow(disposer),
  };
}
