/**
 * 3D 世界空间战斗特效层（刀光斩击、地面冲击波、治疗光柱、四连破防/落地爆裂）。
 * 所有特效均存在于真 3D 场景中，共享深度缓冲、后处理泛光（Bloom）与动态镜头。
 */
import * as THREE from 'three';
import type { World } from './stage';

export type VfxKind = 'slash' | 'bossHit' | 'magic' | 'shield' | 'heal' | 'combo' | 'smash';

interface ActiveVfx {
  obj: THREE.Object3D;
  born: number;
  life: number;
  update(t: number): void;
  dispose(): void;
}

export interface Vfx3D {
  spawn(kind: VfxKind, pos: World, now: number, colorHex?: number): void;
  update(now: number): void;
  clear(): void;
  dispose(): void;
}

export function createVfx3D(scene: THREE.Scene, glowTex: THREE.Texture): Vfx3D {
  const active: ActiveVfx[] = [];
  const root = new THREE.Group();
  scene.add(root);

  const spawn = (kind: VfxKind, pos: World, now: number, colorHex?: number): void => {
    if (kind === 'slash' || kind === 'bossHit') {
      const color = colorHex ?? (kind === 'bossHit' ? 0xff6b4a : 0xffdf82);
      const group = new THREE.Group();
      group.position.set(pos.x, pos.y + 1.05, pos.z + 0.15);

      // 发光 3D 弯月刀光弧 + 中心爆发星环
      const arcGeo = new THREE.RingGeometry(0.45, 0.92, 18, 1, -0.9, 2.2);
      const arcMat = new THREE.MeshBasicMaterial({
        color, transparent: true, opacity: 0.95, blending: THREE.AdditiveBlending,
        side: THREE.DoubleSide, depthWrite: false,
      });
      const arc = new THREE.Mesh(arcGeo, arcMat);
      arc.rotation.z = kind === 'bossHit' ? 0.6 : -0.45;

      const flashMat = new THREE.SpriteMaterial({
        map: glowTex, color: 0xffffff, transparent: true, opacity: 0.9,
        blending: THREE.AdditiveBlending, depthWrite: false,
      });
      const flash = new THREE.Sprite(flashMat);
      flash.scale.set(1.6, 1.6, 1);

      group.add(arc, flash);
      root.add(group);
      active.push({
        obj: group,
        born: now,
        life: 0.36,
        update(t) {
          const s = 0.65 + t * 1.45;
          arc.scale.set(s, s * 0.85, 1);
          arc.rotation.z += 0.14;
          arcMat.opacity = Math.max(0, 1 - t * t);
          flash.scale.setScalar(1.8 * (1 - t));
          flashMat.opacity = Math.max(0, (1 - t) * 0.85);
        },
        dispose() {
          arcGeo.dispose(); arcMat.dispose(); flashMat.dispose();
        },
      });
      return;
    }

    if (kind === 'magic') {
      // 法师/圣光魔法：双层反向旋转符文法阵 + 紫青星辉爆闪
      const color = colorHex ?? 0x9b6cff;
      const group = new THREE.Group();
      group.position.set(pos.x, pos.y + 1.05, pos.z + 0.18);

      const outerGeo = new THREE.RingGeometry(0.68, 0.96, 6);
      const outerMat = new THREE.MeshBasicMaterial({
        color, transparent: true, opacity: 0.95, blending: THREE.AdditiveBlending,
        side: THREE.DoubleSide, depthWrite: false,
      });
      const outer = new THREE.Mesh(outerGeo, outerMat);

      const innerGeo = new THREE.RingGeometry(0.28, 0.56, 3);
      const innerMat = new THREE.MeshBasicMaterial({
        color: 0x52ebd6, transparent: true, opacity: 0.9, blending: THREE.AdditiveBlending,
        side: THREE.DoubleSide, depthWrite: false,
      });
      const inner = new THREE.Mesh(innerGeo, innerMat);

      const orbMat = new THREE.SpriteMaterial({
        map: glowTex, color: 0xe6c8ff, transparent: true, opacity: 0.95,
        blending: THREE.AdditiveBlending, depthWrite: false,
      });
      const orb = new THREE.Sprite(orbMat);
      orb.scale.set(2.1, 2.1, 1);

      group.add(outer, inner, orb);
      root.add(group);
      active.push({
        obj: group,
        born: now,
        life: 0.52,
        update(t) {
          const s = 0.5 + t * 1.45;
          outer.scale.setScalar(s);
          outer.rotation.z = t * 5.2;
          inner.scale.setScalar(0.6 + t * 1.2);
          inner.rotation.z = -t * 7.5;
          outerMat.opacity = Math.max(0, 1 - t * t);
          innerMat.opacity = Math.max(0, (1 - t) * 0.9);
          orb.scale.setScalar(2.2 * Math.sin(t * Math.PI));
          orbMat.opacity = Math.max(0, (1 - t) * 0.9);
        },
        dispose() {
          outerGeo.dispose(); outerMat.dispose(); innerGeo.dispose(); innerMat.dispose(); orbMat.dispose();
        },
      });
      return;
    }

    if (kind === 'shield') {
      // 护盾/团队强化：脚下六角圣金阵 + 升腾半透明光罩
      const color = colorHex ?? 0xf0c265;
      const group = new THREE.Group();
      group.position.set(pos.x, pos.y + 0.06, pos.z);

      const hexGeo = new THREE.RingGeometry(0.55, 0.85, 6);
      const hexMat = new THREE.MeshBasicMaterial({
        color, transparent: true, opacity: 0.92, blending: THREE.AdditiveBlending,
        side: THREE.DoubleSide, depthWrite: false,
      });
      const hex = new THREE.Mesh(hexGeo, hexMat);
      hex.rotation.x = -Math.PI / 2;

      const domeGeo = new THREE.CylinderGeometry(0.82, 0.92, 2.1, 6, 1, true);
      const domeMat = new THREE.MeshBasicMaterial({
        color, transparent: true, opacity: 0.36, blending: THREE.AdditiveBlending,
        side: THREE.DoubleSide, depthWrite: false,
      });
      const dome = new THREE.Mesh(domeGeo, domeMat);
      dome.position.y = 1.05;

      group.add(hex, dome);
      root.add(group);
      active.push({
        obj: group,
        born: now,
        life: 0.62,
        update(t) {
          hex.scale.setScalar(0.8 + t * 0.75);
          hex.rotation.z = t * 2.4;
          hexMat.opacity = Math.max(0, (1 - t) * 0.92);
          dome.scale.set(0.9 + t * 0.25, 0.7 + t * 0.5, 0.9 + t * 0.25);
          dome.rotation.y = -t * 2.0;
          domeMat.opacity = Math.sin(t * Math.PI) * 0.38;
        },
        dispose() {
          hexGeo.dispose(); hexMat.dispose(); domeGeo.dispose(); domeMat.dispose();
        },
      });
      return;
    }

    if (kind === 'heal') {
      const group = new THREE.Group();
      group.position.set(pos.x, pos.y + 0.04, pos.z);
      const cylGeo = new THREE.CylinderGeometry(0.68, 0.72, 3.2, 16, 1, true);
      const cylMat = new THREE.MeshBasicMaterial({
        color: 0x6ee89a, transparent: true, opacity: 0.45, blending: THREE.AdditiveBlending,
        side: THREE.DoubleSide, depthWrite: false,
      });
      const cyl = new THREE.Mesh(cylGeo, cylMat);
      cyl.position.y = 1.6;
      const ringGeo = new THREE.RingGeometry(0.55, 0.82, 24);
      const ringMat = new THREE.MeshBasicMaterial({
        color: 0xa6ffcb, transparent: true, opacity: 0.85, blending: THREE.AdditiveBlending,
        side: THREE.DoubleSide, depthWrite: false,
      });
      const ring = new THREE.Mesh(ringGeo, ringMat);
      ring.rotation.x = -Math.PI / 2;
      group.add(cyl, ring);
      root.add(group);
      active.push({
        obj: group,
        born: now,
        life: 0.65,
        update(t) {
          cyl.scale.set(1 - t * 0.3, 0.7 + t * 0.6, 1 - t * 0.3);
          cylMat.opacity = Math.sin(t * Math.PI) * 0.42;
          ring.position.y = t * 2.2;
          ring.scale.setScalar(0.85 + t * 0.5);
          ringMat.opacity = (1 - t) * 0.85;
        },
        dispose() {
          cylGeo.dispose(); cylMat.dispose(); ringGeo.dispose(); ringMat.dispose();
        },
      });
      return;
    }

    // combo 或 smash：地面扩散冲击波 + 冲天能量光柱
    const isSmash = kind === 'smash';
    const color = colorHex ?? (isSmash ? 0xc68aff : 0xffb84d);
    const group = new THREE.Group();
    group.position.set(pos.x, pos.y + 0.05, pos.z);

    const waveGeo = new THREE.RingGeometry(0.6, 1.15, 32);
    const waveMat = new THREE.MeshBasicMaterial({
      color, transparent: true, opacity: 0.95, blending: THREE.AdditiveBlending,
      side: THREE.DoubleSide, depthWrite: false,
    });
    const wave = new THREE.Mesh(waveGeo, waveMat);
    wave.rotation.x = -Math.PI / 2;

    const pillarGeo = new THREE.CylinderGeometry(isSmash ? 1.25 : 0.75, isSmash ? 1.5 : 0.9, isSmash ? 8.5 : 5.2, 16, 1, true);
    const pillarMat = new THREE.MeshBasicMaterial({
      color, transparent: true, opacity: isSmash ? 0.68 : 0.42, blending: THREE.AdditiveBlending,
      side: THREE.DoubleSide, depthWrite: false,
    });
    const pillar = new THREE.Mesh(pillarGeo, pillarMat);
    pillar.position.y = isSmash ? 4.25 : 2.6;

    group.add(wave, pillar);
    root.add(group);
    active.push({
      obj: group,
      born: now,
      life: isSmash ? 0.85 : 0.58,
      update(t) {
        const expand = 0.7 + t * (isSmash ? 4.2 : 2.6);
        wave.scale.setScalar(expand);
        waveMat.opacity = Math.max(0, (1 - t) * 0.95);
        pillar.scale.set(1.1 - t * 0.6, 1 + t * 0.4, 1.1 - t * 0.6);
        pillarMat.opacity = Math.max(0, (1 - t * t) * (isSmash ? 0.72 : 0.45));
      },
      dispose() {
        waveGeo.dispose(); waveMat.dispose(); pillarGeo.dispose(); pillarMat.dispose();
      },
    });
  };

  const removeAt = (idx: number): void => {
    const it = active[idx];
    root.remove(it.obj);
    it.dispose();
    active.splice(idx, 1);
  };

  return {
    spawn,
    update(now: number): void {
      for (let i = active.length - 1; i >= 0; i--) {
        const it = active[i];
        const t = (now - it.born) / it.life;
        if (t >= 1) removeAt(i);
        else it.update(Math.max(0, t));
      }
    },
    clear(): void {
      while (active.length > 0) removeAt(active.length - 1);
    },
    dispose(): void {
      while (active.length > 0) removeAt(active.length - 1);
      scene.remove(root);
    },
  };
}
