import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { assetUrl } from './sprites';
import type { PixelTextures } from './textures';

export interface StageWorld {
  braziers: THREE.Vector3[];
  update(now: number): void;
}

interface ClothBanner {
  geo: THREE.BufferGeometry;
  base: Float32Array;
  topY: number;
  height: number;
  phase: number;
}

interface Spinner {
  obj: THREE.Object3D;
  base: THREE.Euler;
  axis: 'x' | 'y' | 'z';
  speed: number;
}

export async function buildTempleStage(
  root: THREE.Group,
  tex: PixelTextures,
  disposer: { dispose(): void }[],
): Promise<StageWorld> {
  buildSky(root, tex, disposer);
  buildDistantHorizon(root, disposer);

  const gltf = await new GLTFLoader().loadAsync(assetUrl('/models/astral-sanctum.glb'));
  const model = gltf.scene;
  const banners: ClothBanner[] = [];
  const spinners: Spinner[] = [];
  const materials = new Set<THREE.Material>();
  const geometries = new Set<THREE.BufferGeometry>();

  model.traverse(obj => {
    if (obj.name === 'AstralRingA') spinners.push({ obj, base: obj.rotation.clone(), axis: 'y', speed: 0.34 });
    if (obj.name === 'AstralRingB') spinners.push({ obj, base: obj.rotation.clone(), axis: 'z', speed: -0.48 });
    if (obj.name === 'AstralRingC') spinners.push({ obj, base: obj.rotation.clone(), axis: 'x', speed: 0.62 });
    if (!(obj instanceof THREE.Mesh)) return;
    obj.castShadow = true;
    obj.receiveShadow = true;
    geometries.add(obj.geometry);
    const meshMaterials = Array.isArray(obj.material) ? obj.material : [obj.material];
    meshMaterials.forEach(mat => materials.add(mat));
    if (obj.name.startsWith('BannerCloth_')) {
      const bannerId = Number(obj.name.match(/BannerCloth_(\d+)/)?.[1] ?? 0);
      const pos = obj.geometry.attributes.position as THREE.BufferAttribute;
      const base = new Float32Array(pos.array.length);
      base.set(pos.array);
      banners.push({
        geo: obj.geometry,
        base,
        topY: bannerId < 2 ? 5.225 : 4.825,
        height: 2.45,
        phase: bannerId * 1.7,
      });
    }
  });
  disposer.push(...geometries, ...materials);
  root.add(model);

  const core = model.getObjectByName('AstralCore');
  const armillary = model.getObjectByName('AstralArmillary');
  const coreBaseScale = core?.scale.clone();

  return {
    braziers: [
      new THREE.Vector3(-5.35, 1.66, -4.6),
      new THREE.Vector3(5.35, 1.66, -4.6),
      new THREE.Vector3(-5.65, 1.66, 1.8),
      new THREE.Vector3(5.65, 1.66, 1.8),
    ],
    update(now: number): void {
      for (const banner of banners) {
        const pos = banner.geo.attributes.position as THREE.BufferAttribute;
        for (let i = 0; i < pos.count; i++) {
          const x = banner.base[i * 3];
          const y = banner.base[i * 3 + 1];
          const z = banner.base[i * 3 + 2];
          const drop = THREE.MathUtils.clamp((banner.topY - y) / banner.height, 0, 1);
          const wave = Math.sin(now * 2.5 + banner.phase - drop * 4 + x) * 0.13 * drop * drop;
          pos.setXYZ(i, x + wave * 0.16, y, z + wave);
        }
        pos.needsUpdate = true;
        banner.geo.computeVertexNormals();
      }
      for (const spinner of spinners) {
        spinner.obj.rotation[spinner.axis] = spinner.base[spinner.axis] + now * spinner.speed;
      }
      if (armillary) armillary.rotation.y = Math.sin(now * 0.3) * 0.16;
      if (core && coreBaseScale) {
        const pulse = 1 + Math.sin(now * 2.2) * 0.07;
        core.scale.copy(coreBaseScale).multiplyScalar(pulse);
      }
    },
  };
}

function buildSky(root: THREE.Group, tex: PixelTextures, disposer: { dispose(): void }[]): void {
  const geo = new THREE.PlaneGeometry(110, 56);
  const mat = new THREE.MeshBasicMaterial({ map: tex.skyMap, fog: false, depthWrite: false, side: THREE.DoubleSide });
  const sky = new THREE.Mesh(geo, mat);
  sky.position.set(0, 12.5, -48);
  sky.renderOrder = -10;
  root.add(sky);
  disposer.push(geo, mat);
}

function buildDistantHorizon(root: THREE.Group, disposer: { dispose(): void }[]): void {
  const farMat = new THREE.MeshBasicMaterial({ color: 0x5c4750, fog: true, side: THREE.DoubleSide });
  const midMat = new THREE.MeshBasicMaterial({ color: 0x45353c, fog: true, side: THREE.DoubleSide });
  const ruinMat = new THREE.MeshStandardMaterial({ color: 0x6b5349, roughness: 0.95 });
  disposer.push(farMat, midMat, ruinMat);

  const ridge = (points: [number, number][]): THREE.ShapeGeometry => {
    const shape = new THREE.Shape();
    shape.moveTo(points[0][0], -12);
    points.forEach(([x, y]) => shape.lineTo(x, y));
    shape.lineTo(points[points.length - 1][0], -12);
    shape.closePath();
    const geo = new THREE.ShapeGeometry(shape);
    disposer.push(geo);
    return geo;
  };

  const far = new THREE.Mesh(ridge([[-46, 3], [-36, 9.5], [-26, 6.2], [-17, 11.8], [-8, 5.5], [0, 3.8], [10, 7.6], [20, 12.2], [31, 7], [46, 10.5]]), farMat);
  far.position.set(0, -1.5, -40);
  const mid = new THREE.Mesh(ridge([[-38, 1.5], [-28, 6.4], [-19, 3.2], [-11, 4.6], [-4, 1], [5, 1.6], [14, 5.8], [23, 3.8], [34, 7.4], [42, 2.5]]), midMat);
  mid.position.set(0, -2.5, -28);
  root.add(far, mid);

  const towerGeo = new THREE.BoxGeometry(1.8, 7.6, 1.8);
  const spireGeo = new THREE.ConeGeometry(1.3, 2.4, 4);
  const pierGeo = new THREE.BoxGeometry(0.9, 6, 1.2);
  const spanGeo = new THREE.BoxGeometry(9.5, 0.9, 1.1);
  disposer.push(towerGeo, spireGeo, pierGeo, spanGeo);
  const tower = new THREE.Mesh(towerGeo, ruinMat);
  tower.position.set(-2.4, 4.6, -34);
  const spire = new THREE.Mesh(spireGeo, ruinMat);
  spire.position.set(-2.4, 9.5, -34);
  spire.rotation.y = Math.PI / 4;
  root.add(tower, spire);
  for (let i = 0; i < 4; i++) {
    const pier = new THREE.Mesh(pierGeo, ruinMat);
    pier.position.set(11 + i * 2.8, 2.2, -25);
    root.add(pier);
  }
  const span = new THREE.Mesh(spanGeo, ruinMat);
  span.position.set(15.2, 5.4, -25);
  root.add(span);
}
