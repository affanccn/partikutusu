import * as THREE from 'three';
import {
  SKY_DROP_FALL_OUT_Y,
  SKY_DROP_HEX_GRID,
  SKY_DROP_MESH_RADIUS,
  SKY_DROP_TILES_PER_LAYER,
  skyDropLayerY,
  skyDropTileFlatIndex,
  type PlayerColorId,
  type SkyDropPublicState,
  type SkyDropTileStatus,
} from '@parti/shared';

const LAYER_BASE_HEX: readonly string[] = ['#22d3ee', '#fbbf24', '#fb7185', '#a78bfa'];
const LAYER_RIM_HEX: readonly string[] = ['#06b6d4', '#f59e0b', '#f43f5e', '#8b5cf6'];

const PLAYER_COLOR_HEX: Record<PlayerColorId, string> = {
  amber: '#fbbf24',
  rose: '#fb7185',
  violet: '#a78bfa',
  emerald: '#34d399',
  cyan: '#22d3ee',
  fuchsia: '#e879f9',
  orange: '#fb923c',
  sky: '#38bdf8',
  lime: '#a3e635',
  pink: '#f472b6',
  teal: '#2dd4bf',
  indigo: '#818cf8',
};

interface Particle {
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  life: number;
  maxLife: number;
  color: THREE.Color;
}

interface RunnerVisual {
  group: THREE.Group;
  bodyMesh: THREE.Group;
  leftLeg: THREE.Mesh;
  rightLeg: THREE.Mesh;
  leftArm: THREE.Mesh;
  rightArm: THREE.Mesh;
  jetpackGlow: THREE.Mesh;
  shadowDisc: THREE.Mesh;
  labelTexture: THREE.CanvasTexture;
  stride: number;
}

interface StarVisual {
  group: THREE.Group;
  crystal: THREE.Mesh;
  halo: THREE.Mesh;
}

function createSkyDomeTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 512;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    const grad = ctx.createLinearGradient(0, 0, 0, 512);
    grad.addColorStop(0, '#070b1e');
    grad.addColorStop(0.45, '#1e1042');
    grad.addColorStop(0.75, '#0f3460');
    grad.addColorStop(1, '#082032');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 512, 512);

    ctx.fillStyle = 'rgba(255, 255, 255, 0.75)';
    for (let i = 0; i < 120; i += 1) {
      const sx = (i * 197 + 43) % 512;
      const sy = (i * 97 + 19) % 280;
      const r = (i % 3) * 0.65 + 0.5;
      ctx.beginPath();
      ctx.arc(sx, sy, r, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createNicknameSprite(nickname: string): {
  sprite: THREE.Sprite;
  texture: THREE.CanvasTexture;
} {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 64;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    ctx.clearRect(0, 0, 256, 64);
    ctx.fillStyle = 'rgba(9, 14, 28, 0.76)';
    ctx.beginPath();
    ctx.roundRect(12, 10, 232, 44, 16);
    ctx.fill();
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.25)';
    ctx.lineWidth = 2;
    ctx.stroke();

    ctx.font = '700 24px system-ui, -apple-system, sans-serif';
    ctx.fillStyle = '#f8fafc';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(nickname.slice(0, 14), 128, 33);
  }
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  const mat = new THREE.SpriteMaterial({ map: texture, transparent: true, depthWrite: false });
  const sprite = new THREE.Sprite(mat);
  sprite.scale.set(1.8, 0.45, 1);
  sprite.position.set(0, 1.85, 0);
  return { sprite, texture };
}

export interface SkyDropWorldController {
  scene: THREE.Scene;
  updateTiles: (
    tileStates: readonly SkyDropTileStatus[],
    layerCount: number,
    timeSec: number,
  ) => void;
  updateStars: (stars: SkyDropPublicState['stars'], timeSec: number) => void;
  syncRunner: (
    id: string,
    nickname: string,
    colorId: PlayerColorId | undefined,
    fallbackIndex: number,
    pose: {
      x: number;
      y: number;
      z: number;
      yaw: number;
      vy: number;
      grounded: boolean;
      dashing: boolean;
      alive: boolean;
      isLocal: boolean;
    },
    tileStates: readonly SkyDropTileStatus[],
    layerCount: number,
    dt: number,
  ) => void;
  removeStaleRunners: (activeIds: ReadonlySet<string>) => void;
  spawnBurst: (x: number, y: number, z: number, colorHex: string, count?: number) => void;
  updateEffects: (dt: number, timeSec: number) => void;
  dispose: () => void;
}

export function createSkyDropWorld(layerCount: number): SkyDropWorldController {
  const scene = new THREE.Scene();
  scene.fog = new THREE.FogExp2('#0f2147', 0.015);

  const skyTexture = createSkyDomeTexture();
  const skyGeo = new THREE.SphereGeometry(110, 24, 16);
  const skyMat = new THREE.MeshBasicMaterial({ map: skyTexture, side: THREE.BackSide });
  const skyDome = new THREE.Mesh(skyGeo, skyMat);
  scene.add(skyDome);

  // Aydınlatma
  const hemi = new THREE.HemisphereLight('#bae6fd', '#31105e', 1.15);
  scene.add(hemi);
  const dirLight = new THREE.DirectionalLight('#fff7ed', 1.6);
  dirLight.position.set(16, 36, 18);
  scene.add(dirLight);
  const rimLight = new THREE.DirectionalLight('#38bdf8', 0.75);
  rimLight.position.set(-18, 8, -20);
  scene.add(rimLight);

  // Uzak neon arena halkaları + alt bulutlar
  const ringGeo = new THREE.TorusGeometry(24, 0.22, 10, 64);
  const ringMat = new THREE.MeshBasicMaterial({
    color: '#38bdf8',
    transparent: true,
    opacity: 0.32,
  });
  const arenaRing = new THREE.Mesh(ringGeo, ringMat);
  arenaRing.rotation.x = Math.PI / 2;
  arenaRing.position.y = skyDropLayerY(0, layerCount) - 1;
  scene.add(arenaRing);

  const cloudGroup = new THREE.Group();
  const cloudGeo = new THREE.DodecahedronGeometry(3.2, 0);
  const cloudMat = new THREE.MeshStandardMaterial({
    color: '#1e3a5f',
    roughness: 0.9,
    metalness: 0.05,
    transparent: true,
    opacity: 0.65,
  });
  for (let i = 0; i < 16; i += 1) {
    const angle = (i / 16) * Math.PI * 2;
    const dist = 16 + (i % 3) * 8;
    const puff = new THREE.Mesh(cloudGeo, cloudMat);
    puff.position.set(
      Math.cos(angle) * dist,
      SKY_DROP_FALL_OUT_Y - 4 - (i % 3) * 2,
      Math.sin(angle) * dist,
    );
    puff.scale.set(1.8 + (i % 2) * 0.7, 0.45, 1.4);
    cloudGroup.add(puff);
  }
  scene.add(cloudGroup);

  // Tehlike sınırı kırmızı ızgara düzlemi
  const dangerGeo = new THREE.RingGeometry(1.5, 26, 32);
  const dangerMat = new THREE.MeshBasicMaterial({
    color: '#fb7185',
    side: THREE.DoubleSide,
    transparent: true,
    opacity: 0.14,
  });
  const dangerPlane = new THREE.Mesh(dangerGeo, dangerMat);
  dangerPlane.rotation.x = -Math.PI / 2;
  dangerPlane.position.y = SKY_DROP_FALL_OUT_Y;
  scene.add(dangerPlane);

  // Altıgen karolar (InstancedMesh)
  const totalInstances = layerCount * SKY_DROP_TILES_PER_LAYER;
  const hexGeo = new THREE.CylinderGeometry(
    SKY_DROP_MESH_RADIUS,
    SKY_DROP_MESH_RADIUS * 0.92,
    0.34,
    6,
  );
  const hexMat = new THREE.MeshStandardMaterial({
    color: '#ffffff',
    roughness: 0.35,
    metalness: 0.18,
  });
  const hexMesh = new THREE.InstancedMesh(hexGeo, hexMat, totalInstances);
  hexMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  scene.add(hexMesh);

  const prevStatuses = Array<SkyDropTileStatus>(totalInstances).fill(0);
  const tempObj = new THREE.Object3D();
  const tempColor = new THREE.Color();
  const crackColorHot = new THREE.Color('#f97316');
  const crackColorFlash = new THREE.Color('#fef08a');

  // Yıldız havuzu
  const starGeo = new THREE.OctahedronGeometry(0.42, 0);
  const starMat = new THREE.MeshStandardMaterial({
    color: '#fde047',
    emissive: '#f59e0b',
    emissiveIntensity: 0.85,
    roughness: 0.2,
    metalness: 0.4,
  });
  const starHaloGeo = new THREE.TorusGeometry(0.58, 0.045, 8, 24);
  const starHaloMat = new THREE.MeshBasicMaterial({
    color: '#fef08a',
    transparent: true,
    opacity: 0.65,
  });
  const starVisuals = new Map<string, StarVisual>();

  // Parçacıklar (InstancedMesh)
  const MAX_PARTICLES = 64;
  const particleGeo = new THREE.BoxGeometry(0.18, 0.18, 0.18);
  const particleMat = new THREE.MeshBasicMaterial({ color: '#ffffff' });
  const particleMesh = new THREE.InstancedMesh(particleGeo, particleMat, MAX_PARTICLES);
  particleMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  scene.add(particleMesh);
  const particles: Particle[] = [];

  // Karakter havuzu
  const runnerGeoTorso = new THREE.CapsuleGeometry(0.24, 0.38, 4, 10);
  const runnerGeoHead = new THREE.SphereGeometry(0.22, 12, 10);
  const runnerGeoVisor = new THREE.BoxGeometry(0.28, 0.11, 0.16);
  const runnerGeoLimb = new THREE.CapsuleGeometry(0.08, 0.26, 3, 6);
  const runnerGeoJetpack = new THREE.BoxGeometry(0.28, 0.32, 0.14);
  const runnerGeoJetGlow = new THREE.SphereGeometry(0.13, 8, 8);
  const runnerGeoShadow = new THREE.CircleGeometry(0.42, 16);

  const runners = new Map<string, RunnerVisual>();

  const spawnBurst = (x: number, y: number, z: number, colorHex: string, count = 8) => {
    const col = new THREE.Color(colorHex);
    for (let i = 0; i < count; i += 1) {
      if (particles.length >= MAX_PARTICLES) particles.shift();
      const angle = Math.random() * Math.PI * 2;
      const speed = 1.8 + Math.random() * 4.5;
      particles.push({
        x,
        y,
        z,
        vx: Math.cos(angle) * speed,
        vy: 1.5 + Math.random() * 4.2,
        vz: Math.sin(angle) * speed,
        life: 0,
        maxLife: 0.45 + Math.random() * 0.3,
        color: col,
      });
    }
  };

  const getOrCreateRunner = (
    id: string,
    nickname: string,
    colorId: PlayerColorId | undefined,
    fallbackIndex: number,
  ): RunnerVisual => {
    const existing = runners.get(id);
    if (existing) return existing;

    const paletteKeys = Object.values(PLAYER_COLOR_HEX);
    const hexColor = colorId
      ? PLAYER_COLOR_HEX[colorId]
      : paletteKeys[fallbackIndex % paletteKeys.length]!;
    const mainMat = new THREE.MeshStandardMaterial({
      color: hexColor,
      roughness: 0.35,
      metalness: 0.15,
    });
    const limbMat = new THREE.MeshStandardMaterial({
      color: '#e2e8f0',
      roughness: 0.5,
    });
    const visorMat = new THREE.MeshStandardMaterial({
      color: '#38bdf8',
      emissive: '#0ea5e9',
      emissiveIntensity: 0.65,
      roughness: 0.15,
    });
    const glowMat = new THREE.MeshBasicMaterial({
      color: '#38bdf8',
      transparent: true,
      opacity: 0.9,
    });
    const shadowMat = new THREE.MeshBasicMaterial({
      color: '#020617',
      transparent: true,
      opacity: 0.42,
      depthWrite: false,
    });

    const group = new THREE.Group();
    const bodyMesh = new THREE.Group();

    const torso = new THREE.Mesh(runnerGeoTorso, mainMat);
    torso.position.y = 0.66;
    bodyMesh.add(torso);

    const head = new THREE.Mesh(runnerGeoHead, mainMat);
    head.position.y = 1.15;
    bodyMesh.add(head);

    const visor = new THREE.Mesh(runnerGeoVisor, visorMat);
    visor.position.set(0, 1.16, -0.17);
    bodyMesh.add(visor);

    const jetpack = new THREE.Mesh(runnerGeoJetpack, limbMat);
    jetpack.position.set(0, 0.7, 0.24);
    bodyMesh.add(jetpack);

    const jetpackGlow = new THREE.Mesh(runnerGeoJetGlow, glowMat);
    jetpackGlow.position.set(0, 0.48, 0.26);
    jetpackGlow.visible = false;
    bodyMesh.add(jetpackGlow);

    const leftLeg = new THREE.Mesh(runnerGeoLimb, limbMat);
    leftLeg.position.set(-0.12, 0.22, 0);
    bodyMesh.add(leftLeg);

    const rightLeg = new THREE.Mesh(runnerGeoLimb, limbMat);
    rightLeg.position.set(0.12, 0.22, 0);
    bodyMesh.add(rightLeg);

    const leftArm = new THREE.Mesh(runnerGeoLimb, mainMat);
    leftArm.position.set(-0.32, 0.68, 0);
    bodyMesh.add(leftArm);

    const rightArm = new THREE.Mesh(runnerGeoLimb, mainMat);
    rightArm.position.set(0.32, 0.68, 0);
    bodyMesh.add(rightArm);

    group.add(bodyMesh);

    const { sprite, texture } = createNicknameSprite(nickname);
    group.add(sprite);

    const shadowDisc = new THREE.Mesh(runnerGeoShadow, shadowMat);
    shadowDisc.rotation.x = -Math.PI / 2;
    scene.add(shadowDisc);
    scene.add(group);

    const created: RunnerVisual = {
      group,
      bodyMesh,
      leftLeg,
      rightLeg,
      leftArm,
      rightArm,
      jetpackGlow,
      shadowDisc,
      labelTexture: texture,
      stride: 0,
    };
    runners.set(id, created);
    return created;
  };

  const updateTiles = (
    tileStates: readonly SkyDropTileStatus[],
    activeLayerCount: number,
    timeSec: number,
  ) => {
    for (let layer = 0; layer < activeLayerCount; layer += 1) {
      const ly = skyDropLayerY(layer, activeLayerCount);
      const baseHexColor = new THREE.Color(LAYER_BASE_HEX[layer % LAYER_BASE_HEX.length]!);
      const rimHexColor = new THREE.Color(LAYER_RIM_HEX[layer % LAYER_RIM_HEX.length]!);

      for (let i = 0; i < SKY_DROP_TILES_PER_LAYER; i += 1) {
        const flatIdx = skyDropTileFlatIndex(layer, i);
        const status = tileStates[flatIdx] ?? 2;
        const cell = SKY_DROP_HEX_GRID[i]!;

        if (prevStatuses[flatIdx] !== 2 && status === 2) {
          spawnBurst(cell.x, ly, cell.z, LAYER_BASE_HEX[layer % LAYER_BASE_HEX.length]!, 6);
        }
        prevStatuses[flatIdx] = status;

        if (status === 2) {
          tempObj.position.set(cell.x, ly - 50, cell.z);
          tempObj.scale.set(0, 0, 0);
          tempObj.updateMatrix();
          hexMesh.setMatrixAt(flatIdx, tempObj.matrix);
          continue;
        }

        if (status === 1) {
          const jitterX = Math.sin(timeSec * 42 + flatIdx) * 0.04;
          const jitterZ = Math.cos(timeSec * 38 + flatIdx) * 0.04;
          const pulse = 0.5 + 0.5 * Math.sin(timeSec * 18 + flatIdx);
          tempObj.position.set(cell.x + jitterX, ly - 0.19 - pulse * 0.05, cell.z + jitterZ);
          tempObj.scale.set(0.96, 1, 0.96);
          tempColor.copy(crackColorHot).lerp(crackColorFlash, pulse * 0.65);
        } else {
          // Hafif dıştan içe ton farkı görsel derinlik verir
          const ringFactor = Math.min(1, (Math.abs(cell.q) + Math.abs(cell.r)) / 8);
          tempObj.position.set(cell.x, ly - 0.17, cell.z);
          tempObj.scale.set(1, 1, 1);
          tempColor.copy(baseHexColor).lerp(rimHexColor, ringFactor * 0.55);
        }

        tempObj.rotation.set(0, 0, 0);
        tempObj.updateMatrix();
        hexMesh.setMatrixAt(flatIdx, tempObj.matrix);
        hexMesh.setColorAt(flatIdx, tempColor);
      }
    }
    hexMesh.instanceMatrix.needsUpdate = true;
    if (hexMesh.instanceColor) hexMesh.instanceColor.needsUpdate = true;
  };

  const updateStars = (stars: SkyDropPublicState['stars'], timeSec: number) => {
    const activeIds = new Set(stars.map((s) => s.id));
    for (const [id, vis] of starVisuals.entries()) {
      if (!activeIds.has(id)) {
        scene.remove(vis.group);
        starVisuals.delete(id);
      }
    }
    for (const star of stars) {
      let vis = starVisuals.get(star.id);
      if (!vis) {
        const group = new THREE.Group();
        const crystal = new THREE.Mesh(starGeo, starMat);
        const halo = new THREE.Mesh(starHaloGeo, starHaloMat);
        halo.rotation.x = Math.PI / 2;
        group.add(crystal);
        group.add(halo);
        scene.add(group);
        vis = { group, crystal, halo };
        starVisuals.set(star.id, vis);
      }
      vis.group.position.set(
        star.x,
        star.y + Math.sin(timeSec * 3.5 + star.tileIndex) * 0.18,
        star.z,
      );
      vis.crystal.rotation.y = timeSec * 2.6;
      vis.halo.rotation.z = timeSec * 1.9;
    }
  };

  const syncRunner: SkyDropWorldController['syncRunner'] = (
    id,
    nickname,
    colorId,
    fallbackIndex,
    pose,
    tileStates,
    activeLayerCount,
    dt,
  ) => {
    const vis = getOrCreateRunner(id, nickname, colorId, fallbackIndex);
    vis.group.visible = pose.alive || pose.y > SKY_DROP_FALL_OUT_Y - 3;
    if (!vis.group.visible) {
      vis.shadowDisc.visible = false;
      return;
    }

    if (pose.isLocal) {
      vis.group.position.set(pose.x, pose.y, pose.z);
      vis.bodyMesh.rotation.y = pose.yaw;
    } else {
      const alpha = Math.min(1, dt * 15);
      vis.group.position.lerp(new THREE.Vector3(pose.x, pose.y, pose.z), alpha);
      let diff = pose.yaw - vis.bodyMesh.rotation.y;
      while (diff > Math.PI) diff -= Math.PI * 2;
      while (diff < -Math.PI) diff += Math.PI * 2;
      vis.bodyMesh.rotation.y += diff * alpha;
    }

    vis.stride += dt * (pose.grounded ? 11 : 4);
    const swing = pose.grounded ? Math.sin(vis.stride) * 0.55 : 0.45;
    vis.leftLeg.rotation.x = swing;
    vis.rightLeg.rotation.x = -swing;
    vis.leftArm.rotation.x = -swing * 0.85;
    vis.rightArm.rotation.x = swing * 0.85;
    vis.jetpackGlow.visible = pose.dashing;

    // Gölge diskini altındaki ilk sağlam karoya hizala
    let shadowY: number | null = null;
    for (let layer = 0; layer < activeLayerCount; layer += 1) {
      const ly = skyDropLayerY(layer, activeLayerCount);
      if (vis.group.position.y >= ly - 0.15) {
        shadowY = ly + 0.03;
        break;
      }
    }
    if (shadowY !== null && tileStates.length > 0) {
      const heightGap = Math.max(0, vis.group.position.y - shadowY);
      const scale = Math.max(0.35, 1 - heightGap * 0.12);
      vis.shadowDisc.visible = true;
      vis.shadowDisc.position.set(vis.group.position.x, shadowY, vis.group.position.z);
      vis.shadowDisc.scale.set(scale, scale, 1);
    } else {
      vis.shadowDisc.visible = false;
    }
  };

  const removeStaleRunners = (activeIds: ReadonlySet<string>) => {
    for (const [id, vis] of runners.entries()) {
      if (!activeIds.has(id)) {
        scene.remove(vis.group);
        scene.remove(vis.shadowDisc);
        vis.labelTexture.dispose();
        runners.delete(id);
      }
    }
  };

  const updateEffects = (dt: number, timeSec: number) => {
    arenaRing.rotation.z = timeSec * 0.08;
    cloudGroup.rotation.y = timeSec * 0.015;

    for (let i = particles.length - 1; i >= 0; i -= 1) {
      const p = particles[i]!;
      p.life += dt;
      if (p.life >= p.maxLife) {
        particles.splice(i, 1);
        continue;
      }
      p.vy -= 14 * dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.z += p.vz * dt;
    }

    for (let i = 0; i < MAX_PARTICLES; i += 1) {
      const p = particles[i];
      if (!p) {
        tempObj.position.set(0, -100, 0);
        tempObj.scale.set(0, 0, 0);
        tempObj.updateMatrix();
        particleMesh.setMatrixAt(i, tempObj.matrix);
        continue;
      }
      const scale = 1 - p.life / p.maxLife;
      tempObj.position.set(p.x, p.y, p.z);
      tempObj.scale.set(scale, scale, scale);
      tempObj.rotation.set(p.life * 6, p.life * 4, 0);
      tempObj.updateMatrix();
      particleMesh.setMatrixAt(i, tempObj.matrix);
      particleMesh.setColorAt(i, p.color);
    }
    particleMesh.instanceMatrix.needsUpdate = true;
    if (particleMesh.instanceColor) particleMesh.instanceColor.needsUpdate = true;
  };

  const dispose = () => {
    skyGeo.dispose();
    skyMat.dispose();
    skyTexture.dispose();
    ringGeo.dispose();
    ringMat.dispose();
    cloudGeo.dispose();
    cloudMat.dispose();
    dangerGeo.dispose();
    dangerMat.dispose();
    hexGeo.dispose();
    hexMat.dispose();
    starGeo.dispose();
    starMat.dispose();
    starHaloGeo.dispose();
    starHaloMat.dispose();
    particleGeo.dispose();
    particleMat.dispose();
    runnerGeoTorso.dispose();
    runnerGeoHead.dispose();
    runnerGeoVisor.dispose();
    runnerGeoLimb.dispose();
    runnerGeoJetpack.dispose();
    runnerGeoJetGlow.dispose();
    runnerGeoShadow.dispose();
    for (const vis of runners.values()) {
      vis.labelTexture.dispose();
    }
    runners.clear();
    starVisuals.clear();
  };

  return {
    scene,
    updateTiles,
    updateStars,
    syncRunner,
    removeStaleRunners,
    spawnBurst,
    updateEffects,
    dispose,
  };
}
