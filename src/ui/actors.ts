/**
 * HD-2D 像素角色立绘（three.js 版）：
 * - 像素精灵贴在竖直平面上，采用受光 PBR 材质 + 自发光保底，既吃 3D 夕阳与火盆暖光，又保持像素清晰可读
 * - 配 customDepthMaterial，让斜射夕阳在石砖地面投下真实「像素轮廓阴影」而非方块影
 * - 脚底带贴地接触阴影（挑飞悬空时影子留在地面并按高度缩小淡出，强化三维高度差）
 * - 当前行动角色脚下出现 3D 旋转圣金光环
 */
import * as THREE from 'three';
import { frameAt, type AnimSpec } from './sprites';
import type { World } from './stage';

export interface Actor {
  /** 根容器（统一加入场景；包含立绘、脚底阴影、行动光环） */
  group: THREE.Group;
  mesh: THREE.Mesh;
  shadowMesh: THREE.Mesh;
  ringMesh: THREE.Mesh;
  /** 世界高度（米） */
  height: number;
}

/** 精灵表网格：裁剪当前帧用 */
export interface Sheet { cols: number; rows: number }

export interface ActorState {
  anim: AnimSpec;
  elapsed: number;
  /** 1 = 面朝 +X，-1 = 面朝 -X */
  facing: 1 | -1;
  opacity: number;
  /** 脚底世界坐标 */
  anchor: World;
  /** 攻击突进的世界位移（米） */
  lungeX: number;
  /** 额外抬升的世界高度（米），用于挑飞悬空 */
  liftY: number;
  /** 绕 Z 轴倾斜角（弧度），用于倒地/受击姿态 */
  tiltZ: number;
  /** 基础缩放，后备为 0.8 */
  scale: number;
  /** 横/纵向弹性形变（用于 Boss 呼吸、攻击拉伸与受击挤压） */
  squashX?: number;
  squashY?: number;
  /** 是否为当前行动者（脚下亮起 3D 圣金光环） */
  active: boolean;
  /** 受击闪白 */
  hurt: boolean;
  /** 行动冻结（冷青冰光） */
  frozen: boolean;
  /** 当前连携状态颜色（Boss 破防/倒地/挑飞微光） */
  auraColor: number;
  /** 敌种专属着色（默认 0xffffff 原色） */
  tintColor?: number;
  /** 被 Boss 单体预告锁定（脚下亮起红色预警锁环） */
  targeted?: boolean;
  /** 当前时间（驱动光环旋转） */
  now: number;
}

const WHITE = new THREE.Color(0xffffff);
const HURT_COL = new THREE.Color(0xfff5e0);
const FROZEN_COL = new THREE.Color(0x52e5ff);
const AURA_COL = new THREE.Color();
const RING_ACTIVE_COL = 0xffd670;
const RING_TARGET_COL = 0xff4d45;

export function createActor(
  sheet: HTMLImageElement,
  grid: Sheet,
  height: number,
  contactShadowTex: THREE.Texture,
  disposer: { dispose(): void }[],
): Actor {
  const tex = new THREE.Texture(sheet);
  tex.magFilter = THREE.NearestFilter;
  tex.minFilter = THREE.NearestFilter;
  tex.generateMipmaps = false;
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;

  // 受光像素材质：吃 3D 阳光与火盆暖光，同时保留 0.36 自发光保底，避免背光面发黑糊成一团
  const mat = new THREE.MeshStandardMaterial({
    map: tex,
    emissiveMap: tex,
    emissive: new THREE.Color(0xffffff),
    emissiveIntensity: 0.38,
    roughness: 0.72,
    metalness: 0.04,
    transparent: true,
    alphaTest: 0.45,
    side: THREE.DoubleSide,
  });

  // 像素级轮廓投影材质（不配这个的话透明平面会投出实心长方形黑影）
  const depthMat = new THREE.MeshDepthMaterial({
    depthPacking: THREE.RGBADepthPacking,
    map: tex,
    alphaTest: 0.45,
  });

  const geo = new THREE.PlaneGeometry(1, 1);
  const mesh = new THREE.Mesh(geo, mat);
  mesh.castShadow = true;
  mesh.receiveShadow = false;
  mesh.customDepthMaterial = depthMat;
  mesh.renderOrder = 20;

  // 脚底贴地接触软阴影（始终紧贴台面）
  const shGeo = new THREE.PlaneGeometry(height * 0.72, height * 0.42);
  const shMat = new THREE.MeshBasicMaterial({
    map: contactShadowTex,
    transparent: true,
    opacity: 0.72,
    depthWrite: false,
  });
  const shadowMesh = new THREE.Mesh(shGeo, shMat);
  shadowMesh.rotation.x = -Math.PI / 2;
  shadowMesh.renderOrder = 5;

  // 当前行动角色脚下的 3D 旋转圣金光环
  const ringGeo = new THREE.RingGeometry(height * 0.34, height * 0.43, 24);
  const ringMat = new THREE.MeshBasicMaterial({
    color: 0xffd670,
    transparent: true,
    opacity: 0.85,
    blending: THREE.AdditiveBlending,
    side: THREE.DoubleSide,
    depthWrite: false,
  });
  const ringMesh = new THREE.Mesh(ringGeo, ringMat);
  ringMesh.rotation.x = -Math.PI / 2;
  ringMesh.visible = false;
  ringMesh.renderOrder = 6;

  disposer.push(tex, mat, depthMat, geo, shGeo, shMat, ringGeo, ringMat);

  const group = new THREE.Group();
  group.add(shadowMesh, ringMesh, mesh);

  const actor: Actor = { group, mesh, shadowMesh, ringMesh, height };
  apply(actor, {
    anim: { row: 0, frames: 4, fps: 6, loop: true },
    elapsed: 0,
    facing: -1,
    opacity: 1,
    anchor: { x: 0, y: 0, z: 0 },
    lungeX: 0,
    liftY: 0,
    tiltZ: 0,
    scale: 1,
    active: false,
    hurt: false,
    frozen: false,
    auraColor: 0,
    now: 0,
  }, grid);
  return actor;
}

/** 让立绘平面始终面向相机（仅匹配相机朝向，再叠加自身的倒地倾角） */
export function faceCamera(actor: Actor, camera: THREE.Camera): void {
  actor.mesh.quaternion.copy(camera.quaternion);
}

const lastFrame = new WeakMap<THREE.Texture, string>();

/** 把当前动画帧、3D 位姿、受击闪白与光环状态同步到网格 */
export function apply(actor: Actor, st: ActorState, grid: Sheet): void {
  const mat = actor.mesh.material as THREE.MeshStandardMaterial;
  const tex = mat.map!;
  const { cols, rows } = grid;
  const fr = frameAt(st.anim, st.elapsed);
  const key = `${fr}/${st.anim.row}`;
  if (lastFrame.get(tex) !== key) {
    lastFrame.set(tex, key);
    tex.repeat.set(1 / cols, 1 / rows);
    tex.offset.set(fr / cols, 1 - (st.anim.row + 1) / rows);
  }

  actor.group.visible = true;
  const h = actor.height * st.scale;
  const sqX = st.squashX ?? 1;
  const sqY = st.squashY ?? 1;
  const wx = st.anchor.x + st.lungeX;
  const wz = st.anchor.z;

  // 像素平面：脚底落在 anchor.y + liftY（保持脚底锚定，纵向弹性向上延展）
  actor.mesh.position.set(wx, st.anchor.y + (h * sqY) / 2 + st.liftY, wz);
  actor.mesh.scale.set(h * sqX * st.facing, h * sqY, 1);
  if (st.tiltZ !== 0) {
    actor.mesh.rotateZ(st.tiltZ);
  }

  // 脚底阴影：始终贴地，随挑飞高度缩小变淡，直观表达三维腾空高度
  const airFactor = Math.max(0.35, 1 - st.liftY * 0.25);
  actor.shadowMesh.position.set(wx, st.anchor.y + 0.022, wz);
  actor.shadowMesh.scale.set(st.scale * airFactor, st.scale * airFactor, 1);
  (actor.shadowMesh.material as THREE.MeshBasicMaterial).opacity = 0.72 * st.opacity * airFactor;

  // 行动角色脚下圣金光环 / Boss 单体锁定红色预警圈
  const showRing = Boolean((st.active || st.targeted) && st.opacity > 0.55);
  actor.ringMesh.visible = showRing;
  if (showRing) {
    const ringMat = actor.ringMesh.material as THREE.MeshBasicMaterial;
    const isDanger = Boolean(st.targeted && !st.active);
    ringMat.color.setHex(isDanger ? RING_TARGET_COL : (st.targeted ? 0xff9254 : RING_ACTIVE_COL));
    const speed = st.targeted ? 9 : 5;
    const pulse = 1 + (st.targeted ? 0.12 : 0.08) * Math.sin(st.now * speed);
    actor.ringMesh.position.set(wx, st.anchor.y + 0.03, wz);
    actor.ringMesh.scale.set(st.scale * pulse, st.scale * pulse, 1);
    actor.ringMesh.rotation.z = st.now * (st.targeted ? -2.2 : 1.4);
  }

  // 透明度、敌种着色与状态色光（受击闪白 > 冰冻青光 > 连携微光 > 默认暖白）
  mat.color.setHex(st.tintColor ?? 0xffffff);
  mat.opacity = st.opacity;
  mat.depthWrite = st.opacity >= 0.99;
  actor.mesh.castShadow = st.opacity >= 0.7;

  if (st.hurt) {
    mat.emissive.copy(HURT_COL);
    mat.emissiveIntensity = 1.65;
  } else if (st.frozen) {
    mat.emissive.copy(FROZEN_COL);
    mat.emissiveIntensity = 0.85;
  } else if (st.auraColor) {
    AURA_COL.setHex(st.auraColor);
    mat.emissive.copy(AURA_COL);
    mat.emissiveIntensity = 0.55 + 0.18 * Math.sin(st.now * 6);
  } else {
    mat.emissive.copy(WHITE);
    mat.emissiveIntensity = st.active ? 0.52 : 0.36;
  }
}
