/**
 * HD-2D 黄金黄昏光影与大气系统：
 * - 低角度黄金夕阳主光（2048px 软阴影，在暖石砖上拉出修长投影）
 * - 暮蓝天空 / 暖砂岩地面的高对比半球环境光（彻底告别纯黑死影）
 * - 冷青轮廓光 + 4 盏动态闪烁铁火盆点光源（多层火焰 + 上升 3D 火星）
 * - 斜射穿透残破拱门的 3D 丁达尔体积光柱（God Rays）
 * - 真 3D 世界空间的金色浮尘粒子（随相机运动呈现真实透视视差）
 */
import * as THREE from 'three';
import type { PixelTextures } from './textures';

export type BiomeId = 'dusk' | 'moon' | 'lava' | 'abyss';

/** 根据楼层决定 3D 场景光影主题（每 5 层一境） */
export function biomeForFloor(floor?: number): BiomeId {
  if (!floor || floor <= 5) return 'dusk';
  if (floor <= 10) return 'moon';
  if (floor <= 15) return 'lava';
  return 'abyss';
}

interface BiomePalette {
  bg: number; fog: number;
  hemiSky: number; hemiGround: number;
  sun: number; sunIntensity: number;
  rim: number;
  brazier: number; outerFlame: number; innerFlame: number; halo: number;
  beam: number; dust: number; ember: number;
}

const BIOMES: Record<BiomeId, BiomePalette> = {
  dusk: {
    bg: 0x2b2434, fog: 0x7c5b52,
    hemiSky: 0x8aa8d6, hemiGround: 0x7c5c42,
    sun: 0xffcf87, sunIntensity: 2.55,
    rim: 0x6ec3e8,
    brazier: 0xff9b3d, outerFlame: 0xff8c2b, innerFlame: 0xfff0b0, halo: 0xffaa44,
    beam: 0xffd796, dust: 0xffe4a8, ember: 0xffaa42,
  },
  moon: {
    bg: 0x161f32, fog: 0x3b4f6e,
    hemiSky: 0x7bb2e8, hemiGround: 0x3f4c63,
    sun: 0xb7d9ff, sunIntensity: 2.15,
    rim: 0x5ae2dc,
    brazier: 0x4fd8e8, outerFlame: 0x38b8d6, innerFlame: 0xdffeff, halo: 0x5ee0f5,
    beam: 0xa6d4ff, dust: 0xbbe8ff, ember: 0x6ceeff,
  },
  lava: {
    bg: 0x2b1414, fog: 0x753528,
    hemiSky: 0xd97352, hemiGround: 0x6b2f1f,
    sun: 0xff9152, sunIntensity: 2.65,
    rim: 0xffc66e,
    brazier: 0xff5a22, outerFlame: 0xff451a, innerFlame: 0xffe48c, halo: 0xff6b2e,
    beam: 0xffa466, dust: 0xffc082, ember: 0xff6229,
  },
  abyss: {
    bg: 0x1a122b, fog: 0x432b63,
    hemiSky: 0x9b7ee6, hemiGround: 0x46325e,
    sun: 0xe6c8ff, sunIntensity: 2.35,
    rim: 0xf0c265,
    brazier: 0xb36bff, outerFlame: 0x9b4dff, innerFlame: 0xf5e0ff, halo: 0xc280ff,
    beam: 0xf5d68e, dust: 0xe8c4ff, ember: 0xc77dff,
  },
};

export interface Lighting {
  setBiome(id: BiomeId): void;
  update(now: number, dt: number): void;
}

const BRAZIER_COLOR = 0xff9b3d;
const BRAZIER_INTENSITY = 9.5;
const FLICKER = 0.14;

export function createLighting(
  scene: THREE.Scene,
  braziers: THREE.Vector3[],
  tex: PixelTextures,
  disposer: { dispose(): void }[],
): Lighting {
  // 1. 暖冷双色半球环境光：天空淡靛紫 vs 地面暖砂岩反光
  const hemi = new THREE.HemisphereLight(0x8aa8d6, 0x7c5c42, 1.05);
  scene.add(hemi);

  // 2. 低角度夕阳主光（从左后上方斜射向战场，拉出清晰的像素角色影子与石柱长影）
  const sun = new THREE.DirectionalLight(0xffcf87, 2.55);
  sun.position.set(-11.5, 11.5, -5.5);
  sun.target.position.set(1.2, 0, 0.5);
  sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048);
  sun.shadow.camera.left = -12;
  sun.shadow.camera.right = 12;
  sun.shadow.camera.top = 11;
  sun.shadow.camera.bottom = -11;
  sun.shadow.camera.near = 2;
  sun.shadow.camera.far = 42;
  sun.shadow.bias = -0.0008;
  sun.shadow.normalBias = 0.025;
  scene.add(sun, sun.target);

  // 3. 柔和冷青侧轮廓光（勾出暗面石柱与角色立体边缘）
  const rim = new THREE.DirectionalLight(0x6ec3e8, 0.72);
  rim.position.set(9.5, 5.5, 8.0);
  scene.add(rim);

  // 4. 四座火盆：点光源 + 双层跳动火焰 + 核心光晕
  const outerFlameGeo = new THREE.ConeGeometry(0.18, 0.52, 6);
  const innerFlameGeo = new THREE.ConeGeometry(0.10, 0.34, 6);
  const outerFlameMat = new THREE.MeshBasicMaterial({ color: 0xff8c2b, transparent: true, opacity: 0.92 });
  const innerFlameMat = new THREE.MeshBasicMaterial({ color: 0xfff0b0 });
  const haloMat = new THREE.SpriteMaterial({
    map: tex.softGlow,
    color: 0xffaa44,
    transparent: true,
    opacity: 0.55,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
  disposer.push(outerFlameGeo, innerFlameGeo, outerFlameMat, innerFlameMat, haloMat);

  const lights: THREE.PointLight[] = [];
  const flames: { outer: THREE.Mesh; inner: THREE.Mesh; halo: THREE.Sprite }[] = [];

  for (const pos of braziers) {
    const light = new THREE.PointLight(BRAZIER_COLOR, BRAZIER_INTENSITY, 13, 1.7);
    light.position.copy(pos).add(new THREE.Vector3(0, 0.3, 0));
    scene.add(light);
    lights.push(light);

    const outer = new THREE.Mesh(outerFlameGeo, outerFlameMat);
    outer.position.copy(pos);
    const inner = new THREE.Mesh(innerFlameGeo, innerFlameMat);
    inner.position.copy(pos).add(new THREE.Vector3(0, -0.05, 0));
    const halo = new THREE.Sprite(haloMat);
    halo.position.copy(pos).add(new THREE.Vector3(0, 0.08, 0));
    halo.scale.set(1.85, 1.85, 1);
    scene.add(outer, inner, halo);
    flames.push({ outer, inner, halo });
  }

  // 5. 3D 丁达尔体积光柱（斜射穿过破损拱门与柱廊的金色夕阳光束）
  const beamGeo = new THREE.PlaneGeometry(3.4, 15.5);
  const beamMat = new THREE.MeshBasicMaterial({
    map: tex.sunbeamMap,
    color: 0xffd796,
    transparent: true,
    opacity: 0.16,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    side: THREE.DoubleSide,
  });
  disposer.push(beamGeo, beamMat);

  const beams: { mesh: THREE.Mesh; baseOp: number; phase: number }[] = [];
  const beamConfigs = [
    { x: -3.2, y: 4.5, z: -5.2, rz: -0.46, ry: 0.15, sx: 1.25, op: 0.25 },
    { x: 0.4, y: 4.6, z: -4.4, rz: -0.45, ry: 0.12, sx: 1.45, op: 0.23 },
    { x: 3.7, y: 4.4, z: -3.2, rz: -0.47, ry: 0.10, sx: 1.1, op: 0.19 },
    { x: -1.4, y: 4.3, z: -0.6, rz: -0.45, ry: 0.18, sx: 1.35, op: 0.16 },
  ];
  beamConfigs.forEach((bc, i) => {
    const m = new THREE.Mesh(beamGeo, beamMat.clone());
    disposer.push(m.material as THREE.Material);
    m.position.set(bc.x, bc.y, bc.z);
    m.rotation.set(0, bc.ry, bc.rz);
    m.scale.set(bc.sx, 1, 1);
    m.renderOrder = 15;
    scene.add(m);
    beams.push({ mesh: m, baseOp: bc.op, phase: i * 1.7 });
  });

  // 6. 真 3D 世界空间金色浮尘（140 粒，在阳光光束间缓缓飘浮）
  const DUST_N = 140;
  const dustPos = new Float32Array(DUST_N * 3);
  const dustVel = new Float32Array(DUST_N * 3);
  for (let i = 0; i < DUST_N; i++) {
    dustPos[i * 3] = (Math.random() - 0.5) * 16;
    dustPos[i * 3 + 1] = 0.2 + Math.random() * 6.8;
    dustPos[i * 3 + 2] = -10 + Math.random() * 17;
    dustVel[i * 3] = 0.12 + Math.random() * 0.22;
    dustVel[i * 3 + 1] = 0.08 + Math.random() * 0.18;
    dustVel[i * 3 + 2] = (Math.random() - 0.5) * 0.12;
  }
  const dustGeo = new THREE.BufferGeometry();
  dustGeo.setAttribute('position', new THREE.BufferAttribute(dustPos, 3));
  const dustMat = new THREE.PointsMaterial({
    map: tex.softGlow,
    color: 0xffe4a8,
    size: 0.16,
    transparent: true,
    opacity: 0.65,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    sizeAttenuation: true,
  });
  disposer.push(dustGeo, dustMat);
  const dustPoints = new THREE.Points(dustGeo, dustMat);
  dustPoints.renderOrder = 25;
  scene.add(dustPoints);

  // 7. 火盆升腾的 3D 橙红火星（每个火盆 16 粒）
  const EMBER_PER = 16;
  const EMBER_N = Math.max(1, braziers.length * EMBER_PER);
  const embPos = new Float32Array(EMBER_N * 3);
  const embLife = new Float32Array(EMBER_N);
  const resetEmber = (idx: number): void => {
    const b = braziers[idx % braziers.length];
    embPos[idx * 3] = b.x + (Math.random() - 0.5) * 0.35;
    embPos[idx * 3 + 1] = b.y + Math.random() * 0.2;
    embPos[idx * 3 + 2] = b.z + (Math.random() - 0.5) * 0.35;
    embLife[idx] = Math.random();
  };
  if (braziers.length > 0) {
    for (let i = 0; i < EMBER_N; i++) {
      resetEmber(i);
      embPos[i * 3 + 1] += Math.random() * 2.4;
    }
  }
  const embGeo = new THREE.BufferGeometry();
  embGeo.setAttribute('position', new THREE.BufferAttribute(embPos, 3));
  const embMat = new THREE.PointsMaterial({
    map: tex.softGlow,
    color: 0xffaa42,
    size: 0.14,
    transparent: true,
    opacity: 0.9,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    sizeAttenuation: true,
  });
  disposer.push(embGeo, embMat);
  const emberPoints = new THREE.Points(embGeo, embMat);
  emberPoints.renderOrder = 26;
  scene.add(emberPoints);

  let targetBiome: BiomePalette = BIOMES.dusk;
  const tmpCol = new THREE.Color();

  return {
    setBiome(id: BiomeId): void {
      targetBiome = BIOMES[id] ?? BIOMES.dusk;
    },
    update(now: number, dt: number): void {
      // 平滑过渡到当前楼层光影主题（每 5 层自然变幻氛围）
      const k = Math.min(1, dt * 3.2);
      if (scene.background instanceof THREE.Color) {
        scene.background.lerp(tmpCol.setHex(targetBiome.bg), k);
      }
      if (scene.fog instanceof THREE.FogExp2) {
        scene.fog.color.lerp(tmpCol.setHex(targetBiome.fog), k);
      }
      hemi.color.lerp(tmpCol.setHex(targetBiome.hemiSky), k);
      hemi.groundColor.lerp(tmpCol.setHex(targetBiome.hemiGround), k);
      sun.color.lerp(tmpCol.setHex(targetBiome.sun), k);
      sun.intensity += (targetBiome.sunIntensity - sun.intensity) * k;
      rim.color.lerp(tmpCol.setHex(targetBiome.rim), k);
      outerFlameMat.color.lerp(tmpCol.setHex(targetBiome.outerFlame), k);
      innerFlameMat.color.lerp(tmpCol.setHex(targetBiome.innerFlame), k);
      haloMat.color.lerp(tmpCol.setHex(targetBiome.halo), k);
      dustMat.color.lerp(tmpCol.setHex(targetBiome.dust), k);
      embMat.color.lerp(tmpCol.setHex(targetBiome.ember), k);
      for (const b of beams) {
        (b.mesh.material as THREE.MeshBasicMaterial).color.lerp(tmpCol.setHex(targetBiome.beam), k);
      }

      // 火盆火焰与光强实时跳动
      lights.forEach((l, i) => {
        l.color.lerp(tmpCol.setHex(targetBiome.brazier), k);
        const f = 1 + FLICKER * (Math.sin(now * 8.5 + i * 2.3) * 0.65 + Math.sin(now * 14.3 + i * 1.1) * 0.35);
        l.intensity = BRAZIER_INTENSITY * f;
        const fl = flames[i];
        fl.outer.scale.set(0.92 + 0.12 * f, 0.8 + 0.38 * f, 0.92 + 0.12 * f);
        fl.outer.rotation.y = now * 2.2 + i;
        fl.inner.scale.set(0.9 + 0.12 * f, 0.85 + 0.35 * f, 0.9 + 0.12 * f);
        fl.halo.scale.setScalar(1.65 + 0.35 * f);
      });

      // 光柱柔和呼吸
      for (const b of beams) {
        (b.mesh.material as THREE.MeshBasicMaterial).opacity =
          b.baseOp * (0.85 + 0.15 * Math.sin(now * 0.9 + b.phase));
      }

      // 3D 金色浮尘随风飘动
      const dp = dustGeo.attributes.position as THREE.BufferAttribute;
      for (let i = 0; i < DUST_N; i++) {
        let x = dp.getX(i) + dustVel[i * 3] * dt + Math.sin(now * 0.7 + i) * 0.08 * dt;
        let y = dp.getY(i) + dustVel[i * 3 + 1] * dt;
        let z = dp.getZ(i) + dustVel[i * 3 + 2] * dt;
        if (x > 8) x = -8;
        if (y > 7.2) y = 0.2;
        if (z > 7 || z < -10) z = -10 + Math.random() * 17;
        dp.setXYZ(i, x, y, z);
      }
      dp.needsUpdate = true;

      // 火盆火星螺旋升腾
      if (braziers.length > 0) {
        const ep = embGeo.attributes.position as THREE.BufferAttribute;
        for (let i = 0; i < EMBER_N; i++) {
          embLife[i] += dt * (0.45 + (i % 5) * 0.08);
          if (embLife[i] >= 1) {
            resetEmber(i);
            embLife[i] = 0;
          } else {
            const x = ep.getX(i) + Math.sin(now * 5 + i * 1.9) * 0.32 * dt + 0.12 * dt;
            const y = ep.getY(i) + (1.1 + (i % 4) * 0.25) * dt;
            const z = ep.getZ(i) + Math.cos(now * 4.5 + i) * 0.25 * dt;
            ep.setXYZ(i, x, y, z);
          }
        }
        ep.needsUpdate = true;
      }
    },
  };
}
