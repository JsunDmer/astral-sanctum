/**
 * three.js HD-2D 3D 舞台主控：
 * - 组装黄昏暖石神殿箱庭 + 动态火盆/体积光束/3D 浮尘 + 受光像素角色 + 3D 技能特效
 * - 后处理管线：RenderPass → UnrealBloomPass → HD-2D 移轴景深（Tilt-Shift DoF）ShaderPass → OutputPass
 * - 动态电影镜头系统：
 *   1) 战斗中：丝滑待机呼吸微摆 + 鼠标视差 + 回合焦点跟拍（向行动方/Boss 平滑微移）+ 连携推镜 + 震屏
 *   2) 外壳（标题/大厅/地图）：慢速电影巡航镜头 + 圣殿内待机像素小队，一进游戏就有活态 3D 空间感
 */
import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { CAMERA, CHAR_H, BOSS_H, VIEW_H, VIEW_W, worldOf, type World } from './stage';
import { createPixelTextures } from './textures';
import { buildTempleStage, type StageWorld } from './stage3d';
import { createLighting, type BiomeId, type Lighting } from './lighting';
import { apply, createActor, faceCamera, type Actor, type Sheet } from './actors';
import { createVfx3D, type Vfx3D, type VfxKind } from './vfx3d';

/** 与 sprites.AnimSpec 同构；这里重新声明以避免 render ↔ scene3d 循环依赖 */
export interface RowedAnim { row: number; frames: number; fps: number; loop: boolean }

/** 一个单位在某一帧的 3D 表现数据（由 render.ts 从战斗状态推出） */
export interface UnitView {
  id: string;
  anim: RowedAnim;
  elapsed: number;
  facing: 1 | -1;
  opacity: number;
  scale: number;
  squashX?: number;
  squashY?: number;
  /** 脚底世界坐标 */
  anchor: World;
  lungeX: number;
  liftY?: number;
  tiltZ?: number;
  active?: boolean;
  hurt?: boolean;
  frozen?: boolean;
  auraColor?: number;
  tintColor?: number;
  targeted?: boolean;
}

/** 战斗中相机焦点意图（实现动态运镜） */
export interface CameraCue {
  /** 焦点偏向：-1=偏 Boss，0=居中，+1=偏我方 */
  focusX: number;
  /** 额外推进距离（连携/大招特写用） */
  push: number;
}

export interface Stage3D {
  /** 每帧：推进场景、特效与动态镜头并渲染（含单位） */
  render(
    views: UnitView[],
    now: number,
    shake: { x: number; y: number },
    zoom: number,
    cue?: CameraCue,
  ): void;
  /** 外壳界面背景：慢速电影巡航镜头 + 圣殿待机小队 */
  renderBackdrop(now: number, partyIds?: string[], showcase?: boolean): void;
  /** 触发真 3D 空间战斗特效 */
  spawnVfx(kind: VfxKind, pos: World, now: number, colorHex?: number): void;
  /** 清理残留 3D 特效（切入新战斗时调用） */
  clearVfx(): void;
  /** 传入归一化鼠标坐标 [-1, 1]，驱动轻柔的 3D 视差倾斜 */
  setPointer(nx: number, ny: number): void;
  /** 切换 20 层遗迹场景光影主题（每 5 层一境） */
  setBiome(id: BiomeId): void;
  dispose(): void;
}

/** 泛光参数：只让夕阳高光、火盆火焰、体积光与技能光效泛出暖辉 */
const BLOOM = { strength: 0.3, radius: 0.48, threshold: 0.82 };
const SHEET: Record<'char' | 'boss' | 'single', Sheet> = {
  char: { cols: 6, rows: 18 },
  boss: { cols: 5, rows: 5 },
  single: { cols: 1, rows: 1 },
};

/**
 * HD-2D 移轴景深（Tilt-Shift DoF）+ 轻柔电影暗角着色器：
 * - 画面中下焦平面（角色站立的石台区域）保持 100% 像素锐利
 * - 画面顶部远景（高柱、拱门、远山）与底部近景（前景石墙碎石）柔焦虚化，营造八方旅人式微缩箱庭景深
 */
const TiltShiftDofShader = {
  uniforms: {
    tDiffuse: { value: null },
    uResolution: { value: new THREE.Vector2(VIEW_W, VIEW_H) },
    uFocusY: { value: 0.42 },      // UV.y (0=底, 1=顶)：角色脚底~身体集中在 0.28..0.60
    uFocusBand: { value: 0.19 },   // 清晰焦带半宽
    uMaxBlur: { value: 1.8 },      // 最大虚化像素半径
  },
  vertexShader: /* glsl */ `
    varying vec2 vUv;
    void main() {
      vUv = uv;
      gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
    }
  `,
  fragmentShader: /* glsl */ `
    uniform sampler2D tDiffuse;
    uniform vec2 uResolution;
    uniform float uFocusY;
    uniform float uFocusBand;
    uniform float uMaxBlur;
    varying vec2 vUv;

    void main() {
      float dist = max(0.0, abs(vUv.y - uFocusY) - uFocusBand);
      float blur = smoothstep(0.0, 0.34, dist) * uMaxBlur;

      vec4 col = texture2D(tDiffuse, vUv);
      if (blur > 0.15) {
        vec2 px = blur / uResolution;
        // 8 方向圆盘散景采样，兼顾微缩柔和度与 60fps 性能
        vec4 sum = col * 2.0;
        sum += texture2D(tDiffuse, vUv + vec2( px.x,  0.0));
        sum += texture2D(tDiffuse, vUv + vec2(-px.x,  0.0));
        sum += texture2D(tDiffuse, vUv + vec2( 0.0,  px.y));
        sum += texture2D(tDiffuse, vUv + vec2( 0.0, -px.y));
        sum += texture2D(tDiffuse, vUv + vec2( px.x,  px.y) * 0.72);
        sum += texture2D(tDiffuse, vUv + vec2(-px.x,  px.y) * 0.72);
        sum += texture2D(tDiffuse, vUv + vec2( px.x, -px.y) * 0.72);
        sum += texture2D(tDiffuse, vUv + vec2(-px.x, -px.y) * 0.72);
        col = sum / 10.0;
      }

      // 极轻柔的电影边角压暗 + 暖金微调（保持画面通透明亮）
      vec2 p = vUv * 2.0 - 1.0;
      float vig = 1.0 - dot(p * vec2(0.45, 0.55), p * vec2(0.45, 0.55)) * 0.38;
      col.rgb *= clamp(vig, 0.68, 1.0);
      gl_FragColor = col;
    }
  `,
};

interface Build {
  renderer: THREE.WebGLRenderer;
  composer: EffectComposer;
  scene: THREE.Scene;
  camera: THREE.PerspectiveCamera;
  world: StageWorld;
  lighting: Lighting;
  vfx: Vfx3D;
  actors: Map<string, Actor>;
  disposer: { dispose(): void }[];
}

async function build(
  canvas: HTMLCanvasElement,
  chars: Record<string, HTMLImageElement>,
  boss: HTMLImageElement,
  enemySprites: Record<string, HTMLImageElement> = {},
): Promise<Build> {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: false, powerPreference: 'high-performance' });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  renderer.setSize(VIEW_W, VIEW_H, false);
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFShadowMap;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 0.88;

  const scene = new THREE.Scene();
  // 暖暮琥珀大气底色与远景薄雾（与天空地平线无缝融为一体，不再是纯黑死洞）
  scene.background = new THREE.Color(0x2b2434);
  scene.fog = new THREE.FogExp2(0x7c5b52, 0.0145);
  const pmrem = new THREE.PMREMGenerator(renderer);
  const room = new RoomEnvironment();
  const environment = pmrem.fromScene(room, 0.04);
  scene.environment = environment.texture;
  scene.environmentIntensity = 0.24;
  room.dispose();

  const camera = new THREE.PerspectiveCamera(CAMERA.fov, VIEW_W / VIEW_H, 0.2, 120);
  camera.position.set(CAMERA.pos.x, CAMERA.pos.y, CAMERA.pos.z);
  camera.lookAt(CAMERA.look.x, CAMERA.look.y, CAMERA.look.z);
  scene.add(camera);

  const root = new THREE.Group();
  scene.add(root);
  const disposer: { dispose(): void }[] = [environment, pmrem];

  const tex = createPixelTextures(disposer);
  const world = await buildTempleStage(root, tex, disposer);
  const lighting = createLighting(scene, world.braziers, tex, disposer);
  const vfx = createVfx3D(scene, tex.softGlow);

  // 创建并把全部角色与 Boss 真正加入 3D 场景！
  const actors = new Map<string, Actor>();
  for (const [id, img] of Object.entries(chars)) {
    const actor = createActor(img, SHEET.char, CHAR_H, tex.contactShadow, disposer);
    scene.add(actor.group);
    actors.set(id, actor);
  }
  const bossActor = createActor(boss, SHEET.boss, BOSS_H, tex.contactShadow, disposer);
  scene.add(bossActor.group);
  actors.set('boss', bossActor);

  // 为拥有专属 HD-2D 像素战斗精灵的敌种各自建立独立 3D 棋子
  for (const [eid, img] of Object.entries(enemySprites)) {
    const ea = createActor(img, SHEET.single, BOSS_H, tex.contactShadow, disposer);
    scene.add(ea.group);
    actors.set(`boss:${eid}`, ea);
  }

  for (const a of actors.values()) {
    faceCamera(a, camera);
    a.group.visible = false;
  }

  const composer = new EffectComposer(renderer);
  composer.addPass(new RenderPass(scene, camera));
  composer.addPass(new UnrealBloomPass(new THREE.Vector2(VIEW_W, VIEW_H), BLOOM.strength, BLOOM.radius, BLOOM.threshold));
  composer.addPass(new ShaderPass(TiltShiftDofShader));
  composer.addPass(new OutputPass());

  return { renderer, composer, scene, camera, world, lighting, vfx, actors, disposer };
}

/** 标题/大厅背景里的英雄待机站位（分布在石台两侧与中后方，不挡中央 UI 又让世界鲜活起来） */
const BACKDROP_SLOTS: { anchor: World; facing: 1 | -1 }[] = [
  { anchor: worldOf(0.18, 0.62), facing: 1 },
  { anchor: worldOf(0.28, 0.42), facing: 1 },
  { anchor: worldOf(0.82, 0.62), facing: -1 },
  { anchor: worldOf(0.72, 0.42), facing: -1 },
];
const IDLE_ANIM: RowedAnim = { row: 2, frames: 4, fps: 6, loop: true };

export async function createStage3D(
  canvas: HTMLCanvasElement,
  chars: Record<string, HTMLImageElement>,
  boss: HTMLImageElement,
  enemySprites: Record<string, HTMLImageElement> = {},
): Promise<Stage3D> {
  const b = await build(canvas, chars, boss, enemySprites);

  // 动态镜头平滑状态
  const curPos = new THREE.Vector3(CAMERA.pos.x, CAMERA.pos.y, CAMERA.pos.z);
  const curLook = new THREE.Vector3(CAMERA.look.x, CAMERA.look.y, CAMERA.look.z);
  const targetPos = new THREE.Vector3();
  const targetLook = new THREE.Vector3();
  const dirVec = new THREE.Vector3(
    CAMERA.look.x - CAMERA.pos.x,
    CAMERA.look.y - CAMERA.pos.y,
    CAMERA.look.z - CAMERA.pos.z,
  ).normalize();

  let pointerX = 0;
  let pointerY = 0;
  let lastNow = 0;

  const stepTime = (now: number): number => {
    const dt = lastNow === 0 ? 0.016 : Math.min(0.05, Math.max(0.001, now - lastNow));
    lastNow = now;
    return dt;
  };

  return {
    setPointer(nx: number, ny: number): void {
      pointerX = Math.max(-1, Math.min(1, nx));
      pointerY = Math.max(-1, Math.min(1, ny));
    },

    setBiome(id: BiomeId): void {
      b.lighting.setBiome(id);
    },

    spawnVfx(kind, pos, now, colorHex): void {
      b.vfx.spawn(kind, pos, now, colorHex);
    },

    clearVfx(): void {
      b.vfx.clear();
    },

    render(views, now, shake, zoom, cue): void {
      const dt = stepTime(now);
      b.world.update(now);
      b.lighting.update(now, dt);
      b.vfx.update(now);

      // 电影动态运镜：待机呼吸微摆 + 鼠标轻柔 3D 视差 + 回合焦点跟拍 + 连携推进
      const focusX = cue?.focusX ?? 0;
      const push = (cue?.push ?? 0) + (zoom - 1) * 7.5;
      const swayX = Math.sin(now * 0.55) * 0.26 + Math.sin(now * 0.23) * 0.14;
      const swayY = Math.cos(now * 0.42) * 0.10;
      const parX = pointerX * 0.52;
      const parY = -pointerY * 0.24;

      targetPos.set(
        CAMERA.pos.x + swayX + parX + focusX * 0.85,
        CAMERA.pos.y + swayY + parY - push * 0.12,
        CAMERA.pos.z,
      ).addScaledVector(dirVec, push);

      targetLook.set(
        CAMERA.look.x + focusX * 0.55 + parX * 0.18,
        CAMERA.look.y + swayY * 0.35 + parY * 0.12,
        CAMERA.look.z,
      );

      const smooth = 1 - Math.exp(-dt * 4.5);
      curPos.lerp(targetPos, smooth);
      curLook.lerp(targetLook, smooth);

      // 震屏瞬时叠加在平滑机位上，不破坏阻尼跟拍
      const sx = shake.x * 0.014;
      const sy = -shake.y * 0.014;
      b.camera.position.set(curPos.x + sx, curPos.y + sy, curPos.z);
      b.camera.lookAt(curLook.x + sx, curLook.y + sy, curLook.z);
      b.camera.updateMatrixWorld();

      // 更新本帧全部上场单位
      const shown = new Set<string>();
      for (const v of views) {
        const a = b.actors.get(v.id);
        if (!a) continue;
        shown.add(v.id);
        faceCamera(a, b.camera);
        apply(a, {
          anim: v.anim,
          elapsed: v.elapsed,
          facing: v.facing,
          opacity: v.opacity,
          scale: v.scale,
          squashX: v.squashX,
          squashY: v.squashY,
          anchor: v.anchor,
          lungeX: v.lungeX,
          liftY: v.liftY ?? 0,
          tiltZ: v.tiltZ ?? 0,
          active: v.active ?? false,
          hurt: v.hurt ?? false,
          frozen: v.frozen ?? false,
          auraColor: v.auraColor ?? 0,
          tintColor: v.tintColor,
          targeted: v.targeted ?? false,
          now,
        }, v.id.startsWith('boss:') ? SHEET.single : v.id === 'boss' ? SHEET.boss : SHEET.char);
      }
      for (const [id, a] of b.actors) {
        if (!shown.has(id)) a.group.visible = false;
      }

      b.composer.render();
    },

    renderBackdrop(now, partyIds, showcase = false): void {
      const dt = stepTime(now);
      b.world.update(now);
      b.lighting.update(now, dt);
      b.vfx.update(now);

      // 外壳界面慢速电影巡航镜头：缓慢大弧度摇镜展示黄昏遗迹大殿的三维立体感
      const orbitX = Math.sin(now * 0.22) * 2.1 + pointerX * 0.7;
      const orbitY = CAMERA.pos.y + 0.25 + Math.sin(now * 0.31) * 0.28 - pointerY * 0.3;
      const orbitZ = CAMERA.pos.z + 1.2 + Math.cos(now * 0.18) * 0.9;

      if (showcase) {
        const angle = Math.sin(now * 0.18) * 0.26 + pointerX * 0.16;
        targetPos.set(
          Math.sin(angle) * 17.2,
          7.4 + Math.sin(now * 0.24) * 0.55 - pointerY * 0.9,
          Math.cos(angle) * 17.2 - 1.2,
        );
        targetLook.set(0, 1.35, -1.9);
      } else {
        targetPos.set(orbitX, orbitY, orbitZ);
        targetLook.set(Math.sin(now * 0.16) * 0.7, 1.15, -2.4);
      }

      const smooth = 1 - Math.exp(-dt * 2.5);
      curPos.lerp(targetPos, smooth);
      curLook.lerp(targetLook, smooth);

      b.camera.position.copy(curPos);
      b.camera.lookAt(curLook);
      b.camera.updateMatrixWorld();

      // 在黄昏圣殿里展示待机像素冒险小队，让标题/大厅背景成为活生生的 HD-2D 场景
      const ids = (partyIds && partyIds.length > 0 ? partyIds : [...b.actors.keys()].filter(k => k !== 'boss' && !k.startsWith('boss:')))
        .slice(0, BACKDROP_SLOTS.length);
      const shown = new Set<string>();
      ids.forEach((id, i) => {
        const a = b.actors.get(id);
        if (!a) return;
        shown.add(id);
        const slot = BACKDROP_SLOTS[i];
        faceCamera(a, b.camera);
        apply(a, {
          anim: IDLE_ANIM,
          elapsed: now + i * 0.35,
          facing: slot.facing,
          opacity: 1,
          scale: 1,
          anchor: slot.anchor,
          lungeX: 0,
          liftY: 0,
          tiltZ: 0,
          active: false,
          hurt: false,
          frozen: false,
          auraColor: 0,
          now,
        }, SHEET.char);
      });
      for (const [id, a] of b.actors) {
        if (!shown.has(id)) a.group.visible = false;
      }

      b.composer.render();
    },

    dispose(): void {
      b.vfx.dispose();
      b.composer.dispose();
      b.disposer.forEach(d => d.dispose());
      b.renderer.dispose();
    },
  };
}
