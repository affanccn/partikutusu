import * as THREE from 'three';
import type { BackroomsLayout, BackroomsRoom, BackroomsSetPiece } from '@parti/shared';

export interface BackroomsEnvironment {
  lights: THREE.PointLight[];
  textures: THREE.CanvasTexture[];
  proceduralProps: THREE.Group;
}

export interface BackroomsMonsterRig {
  group: THREE.Group;
  textures: THREE.CanvasTexture[];
  animate: (time: number) => void;
}

function createSeededRandom(seed: number) {
  let value = seed >>> 0;
  return () => {
    value = (value * 1664525 + 1013904223) >>> 0;
    return value / 4294967296;
  };
}

function createTexture(
  width: number,
  height: number,
  draw: (context: CanvasRenderingContext2D, random: () => number) => void,
  seed: number,
) {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const context = canvas.getContext('2d');
  if (context) draw(context, createSeededRandom(seed));
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 4;
  return texture;
}

function createMaterialTextures(seed: number) {
  const wallpaper = createTexture(
    512,
    512,
    (context, random) => {
      context.fillStyle = '#bfb46d';
      context.fillRect(0, 0, 512, 512);
      for (let x = 0; x < 512; x += 64) {
        context.fillStyle = x % 128 === 0 ? 'rgba(91,75,35,.22)' : 'rgba(255,241,169,.19)';
        context.fillRect(x, 0, 3, 512);
      }
      for (let y = 0; y < 512; y += 96) {
        context.fillStyle = 'rgba(78,69,36,.05)';
        context.fillRect(0, y, 512, 1);
      }
      for (let i = 0; i < 240; i++) {
        const x = random() * 512;
        const y = random() * 512;
        const radius = 5 + random() * 38;
        const stain = context.createRadialGradient(x, y, 0, x, y, radius);
        stain.addColorStop(0, random() > 0.5 ? 'rgba(83,72,36,.18)' : 'rgba(250,224,143,.16)');
        stain.addColorStop(1, 'rgba(89,77,39,0)');
        context.fillStyle = stain;
        context.fillRect(x - radius, y - radius, radius * 2, radius * 2);
      }
      for (let i = 0; i < 8500; i++) {
        context.fillStyle = random() > 0.5 ? 'rgba(55,49,31,.09)' : 'rgba(255,246,191,.1)';
        context.fillRect(random() * 512, random() * 512, 1 + random() * 2, 1);
      }
    },
    seed ^ 0x51f15e,
  );
  wallpaper.wrapS = THREE.RepeatWrapping;
  wallpaper.wrapT = THREE.RepeatWrapping;
  wallpaper.repeat.set(1, 2);

  const carpet = createTexture(
    512,
    512,
    (context, random) => {
      context.fillStyle = '#656045';
      context.fillRect(0, 0, 512, 512);
      for (let y = 0; y < 512; y += 64) {
        for (let x = 0; x < 512; x += 64) {
          context.fillStyle =
            (x / 64 + y / 64) % 2 ? 'rgba(199,180,103,.09)' : 'rgba(31,33,26,.08)';
          context.fillRect(x, y, 64, 64);
        }
      }
      for (let i = 0; i < 19000; i++) {
        const shade = random() > 0.5 ? 'rgba(224,205,135,.18)' : 'rgba(21,23,18,.2)';
        context.fillStyle = shade;
        context.fillRect(random() * 512, random() * 512, 1, 1 + random() * 3);
      }
      for (let i = 0; i < 28; i++) {
        const x = random() * 512;
        const y = random() * 512;
        const radius = 7 + random() * 22;
        const stain = context.createRadialGradient(x, y, 0, x, y, radius);
        stain.addColorStop(0, 'rgba(37,35,27,.34)');
        stain.addColorStop(1, 'rgba(37,35,27,0)');
        context.fillStyle = stain;
        context.fillRect(x - radius, y - radius, radius * 2, radius * 2);
      }
    },
    seed ^ 0x23ac17,
  );
  carpet.wrapS = THREE.RepeatWrapping;
  carpet.wrapT = THREE.RepeatWrapping;
  carpet.repeat.set(10, 10);

  const ceiling = createTexture(
    256,
    256,
    (context, random) => {
      context.fillStyle = '#888672';
      context.fillRect(0, 0, 256, 256);
      for (let y = 0; y < 256; y += 64) {
        for (let x = 0; x < 256; x += 64) {
          context.fillStyle = (x + y) % 128 ? '#969582' : '#858475';
          context.fillRect(x + 2, y + 2, 60, 60);
          context.fillStyle = 'rgba(38,39,33,.35)';
          context.fillRect(x, y, 64, 2);
          context.fillRect(x, y, 2, 64);
        }
      }
      for (let i = 0; i < 900; i++) {
        context.fillStyle = random() > 0.5 ? 'rgba(37,36,29,.08)' : 'rgba(255,255,238,.08)';
        context.fillRect(random() * 256, random() * 256, 1, 1);
      }
    },
    seed ^ 0x991e2d,
  );
  ceiling.wrapS = THREE.RepeatWrapping;
  ceiling.wrapT = THREE.RepeatWrapping;
  ceiling.repeat.set(20, 20);

  return { wallpaper, carpet, ceiling };
}

function createCreatureTexture(seed: number) {
  const texture = createTexture(
    256,
    256,
    (context, random) => {
      context.fillStyle = '#292522';
      context.fillRect(0, 0, 256, 256);
      for (let i = 0; i < 5200; i++) {
        const shade = random() > 0.63 ? 'rgba(130,107,78,.17)' : 'rgba(5,5,5,.22)';
        context.fillStyle = shade;
        context.fillRect(random() * 256, random() * 256, 1 + random() * 2, 1 + random() * 3);
      }
      for (let i = 0; i < 80; i++) {
        context.strokeStyle = 'rgba(118,94,68,.2)';
        context.lineWidth = 1 + random() * 2;
        context.beginPath();
        const x = random() * 256;
        context.moveTo(x, random() * 256);
        context.lineTo(x + random() * 18 - 9, random() * 256);
        context.stroke();
      }
    },
    seed ^ 0x4ca1b7,
  );
  texture.wrapS = THREE.RepeatWrapping;
  texture.wrapT = THREE.RepeatWrapping;
  return texture;
}

function zoneFor(x: number, z: number, size: number) {
  return (x < size / 2 ? 0 : 1) + (z < size / 2 ? 0 : 2);
}

function createRoomSign(room: BackroomsRoom, textures: THREE.CanvasTexture[]) {
  const canvas = document.createElement('canvas');
  canvas.width = 384;
  canvas.height = 96;
  const context = canvas.getContext('2d');
  if (!context) return null;
  context.fillStyle = 'rgba(13,16,16,.9)';
  context.roundRect(2, 2, 380, 92, 14);
  context.fill();
  context.strokeStyle = '#b8a45d';
  context.lineWidth = 4;
  context.roundRect(4, 4, 376, 88, 12);
  context.stroke();
  context.fillStyle = '#eadfa9';
  context.font = 'bold 37px Arial';
  context.textAlign = 'center';
  context.textBaseline = 'middle';
  const names = {
    office: 'AÇIK OFİS',
    archive: 'ARŞİV',
    utility: 'TEKNİK HACİM',
    lobby: 'ORTAK ALAN',
  };
  context.fillText(
    `${names[room.type]}  ·  ${String.fromCharCode(65 + room.row)}${room.column + 1}`,
    192,
    49,
  );
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  textures.push(texture);
  const material = new THREE.SpriteMaterial({ map: texture, depthWrite: false });
  const sign = new THREE.Sprite(material);
  sign.position.set(room.x + room.width / 2, 2.72, room.z + room.depth / 2);
  sign.scale.set(2.1, 0.53, 1);
  sign.renderOrder = 2;
  return sign;
}

type Shape = 'box' | 'cylinder' | 'sphere' | 'cone';
type PieceMaterial =
  'paint' | 'metal' | 'darkMetal' | 'wood' | 'plastic' | 'screen' | 'warning' | 'indicator';
interface PartDefinition {
  id: string;
  shape: Shape;
  material: PieceMaterial;
  position: [number, number, number];
  scale: [number, number, number];
  rotation?: [number, number, number];
}

const pieceParts: Record<BackroomsSetPiece['type'], PartDefinition[]> = {
  desk: [
    {
      id: 'desk-top',
      shape: 'box',
      material: 'wood',
      position: [0, 0.76, 0],
      scale: [0.86, 0.07, 0.72],
    },
    {
      id: 'desk-drawer',
      shape: 'box',
      material: 'paint',
      position: [0.19, 0.51, -0.2],
      scale: [0.36, 0.38, 0.44],
    },
    {
      id: 'desk-leg-left',
      shape: 'box',
      material: 'darkMetal',
      position: [-0.34, 0.37, 0.26],
      scale: [0.055, 0.72, 0.055],
    },
    {
      id: 'desk-leg-right',
      shape: 'box',
      material: 'darkMetal',
      position: [0.34, 0.37, 0.26],
      scale: [0.055, 0.72, 0.055],
    },
    {
      id: 'desk-monitor',
      shape: 'box',
      material: 'plastic',
      position: [0.06, 0.99, -0.22],
      scale: [0.34, 0.36, 0.2],
    },
    {
      id: 'desk-screen',
      shape: 'box',
      material: 'screen',
      position: [0.06, 1, -0.324],
      scale: [0.27, 0.23, 0.012],
    },
    {
      id: 'desk-keyboard',
      shape: 'box',
      material: 'darkMetal',
      position: [-0.18, 0.81, 0.18],
      scale: [0.3, 0.025, 0.11],
    },
    {
      id: 'desk-paper',
      shape: 'box',
      material: 'paint',
      position: [0.26, 0.81, 0.17],
      scale: [0.2, 0.012, 0.24],
    },
  ],
  shelf: [
    ...[-0.34, 0.34].flatMap((x) =>
      [-0.27, 0.27].map((z, index) => ({
        id: `shelf-post-${x}-${z}`,
        shape: 'box' as const,
        material: 'darkMetal' as const,
        position: [x, 1.05, z] as [number, number, number],
        scale: [0.055, 2.1, 0.055] as [number, number, number],
        rotation: index ? ([0, 0, 0] as [number, number, number]) : undefined,
      })),
    ),
    ...[0.34, 0.87, 1.4, 1.93].map((y) => ({
      id: `shelf-board-${y}`,
      shape: 'box' as const,
      material: 'metal' as const,
      position: [0, y, 0] as [number, number, number],
      scale: [0.78, 0.055, 0.66] as [number, number, number],
    })),
    {
      id: 'shelf-crate-a',
      shape: 'box',
      material: 'wood',
      position: [-0.16, 0.57, 0],
      scale: [0.28, 0.38, 0.28],
    },
    {
      id: 'shelf-crate-b',
      shape: 'box',
      material: 'paint',
      position: [0.17, 1.09, -0.04],
      scale: [0.26, 0.34, 0.3],
    },
  ],
  cabinet: [
    {
      id: 'cabinet-body',
      shape: 'box',
      material: 'paint',
      position: [0, 1.02, 0],
      scale: [0.76, 2.02, 0.76],
    },
    {
      id: 'cabinet-door-a',
      shape: 'box',
      material: 'metal',
      position: [-0.19, 1.02, -0.39],
      scale: [0.35, 1.94, 0.025],
    },
    {
      id: 'cabinet-door-b',
      shape: 'box',
      material: 'metal',
      position: [0.19, 1.02, -0.39],
      scale: [0.35, 1.94, 0.025],
    },
    ...[0.44, 0.82, 1.2, 1.58].map((y) => ({
      id: `cabinet-vent-${y}`,
      shape: 'box' as const,
      material: 'darkMetal' as const,
      position: [-0.02, y, -0.412] as [number, number, number],
      scale: [0.34, 0.025, 0.018] as [number, number, number],
    })),
    {
      id: 'cabinet-handle-a',
      shape: 'cylinder',
      material: 'darkMetal',
      position: [-0.12, 1.1, -0.44],
      scale: [0.018, 0.19, 0.018],
    },
    {
      id: 'cabinet-handle-b',
      shape: 'cylinder',
      material: 'darkMetal',
      position: [0.12, 1.1, -0.44],
      scale: [0.018, 0.19, 0.018],
    },
    {
      id: 'cabinet-warning',
      shape: 'box',
      material: 'warning',
      position: [0.25, 1.78, -0.42],
      scale: [0.16, 0.08, 0.018],
    },
  ],
  column: [
    {
      id: 'column-main',
      shape: 'box',
      material: 'paint',
      position: [0, 1.56, 0],
      scale: [0.66, 3.12, 0.66],
    },
    {
      id: 'column-base',
      shape: 'box',
      material: 'metal',
      position: [0, 0.12, 0],
      scale: [0.9, 0.24, 0.9],
    },
    {
      id: 'column-cap',
      shape: 'box',
      material: 'metal',
      position: [0, 3.08, 0],
      scale: [0.83, 0.2, 0.83],
    },
    ...[-0.3, 0.3].map((x) => ({
      id: `column-stripe-${x}`,
      shape: 'box' as const,
      material: 'warning' as const,
      position: [x, 0.4, -0.34] as [number, number, number],
      scale: [0.14, 0.26, 0.018] as [number, number, number],
    })),
  ],
  generator: [
    {
      id: 'generator-body',
      shape: 'box',
      material: 'darkMetal',
      position: [0, 0.62, 0],
      scale: [0.82, 1.12, 0.72],
    },
    {
      id: 'generator-front',
      shape: 'box',
      material: 'metal',
      position: [0, 0.65, -0.37],
      scale: [0.7, 0.94, 0.025],
    },
    ...[-0.24, -0.12, 0, 0.12, 0.24].map((x) => ({
      id: `generator-vent-${x}`,
      shape: 'box' as const,
      material: 'darkMetal' as const,
      position: [x, 0.5, -0.39] as [number, number, number],
      scale: [0.045, 0.32, 0.012] as [number, number, number],
    })),
    ...[-0.22, 0, 0.22].map((x) => ({
      id: `generator-light-${x}`,
      shape: 'sphere' as const,
      material: 'indicator' as const,
      position: [x, 0.98, -0.4] as [number, number, number],
      scale: [0.055, 0.055, 0.035] as [number, number, number],
      rotation: [0, 0, 0] as [number, number, number],
    })),
    {
      id: 'generator-exhaust',
      shape: 'cylinder',
      material: 'metal',
      position: [0.24, 1.35, 0.18],
      scale: [0.1, 0.38, 0.1],
    },
    {
      id: 'generator-exhaust-cap',
      shape: 'cylinder',
      material: 'darkMetal',
      position: [0.24, 1.56, 0.18],
      scale: [0.14, 0.08, 0.14],
    },
  ],
};

function addSetPieceInstances(
  scene: THREE.Scene,
  pieces: BackroomsSetPiece[],
  materials: Record<PieceMaterial, THREE.Material>,
) {
  const propRoot = new THREE.Group();
  propRoot.name = 'backrooms-procedural-set-pieces';
  const geometries: Record<Shape, THREE.BufferGeometry> = {
    box: new THREE.BoxGeometry(1, 1, 1),
    cylinder: new THREE.CylinderGeometry(1, 1, 1, 10),
    sphere: new THREE.SphereGeometry(0.5, 10, 8),
    cone: new THREE.ConeGeometry(0.5, 1, 8),
  };
  const pieceByType = new Map<BackroomsSetPiece['type'], BackroomsSetPiece[]>();
  for (const piece of pieces) {
    const group = pieceByType.get(piece.type) ?? [];
    group.push(piece);
    pieceByType.set(piece.type, group);
  }

  for (const [type, group] of pieceByType) {
    for (const part of pieceParts[type]) {
      const geometry = geometries[part.shape];
      const material = materials[part.material];
      const mesh = new THREE.InstancedMesh(geometry, material, group.length);
      mesh.name = `backrooms-${part.id}`;
      mesh.castShadow = part.id.endsWith('body') || part.id.endsWith('main');
      mesh.receiveShadow = true;
      const position = new THREE.Vector3();
      const scale = new THREE.Vector3(...part.scale);
      const rootRotation = new THREE.Quaternion();
      const localRotation = new THREE.Quaternion();
      const rotation = new THREE.Quaternion();
      const matrix = new THREE.Matrix4();
      const localPosition = new THREE.Vector3(...part.position);
      const euler = new THREE.Euler(...(part.rotation ?? [0, 0, 0]));
      for (let index = 0; index < group.length; index++) {
        const piece = group[index]!;
        rootRotation.setFromAxisAngle(THREE.Object3D.DEFAULT_UP, piece.rotation);
        localRotation.setFromEuler(euler);
        rotation.copy(rootRotation).multiply(localRotation);
        position
          .copy(localPosition)
          .applyQuaternion(rootRotation)
          .add(new THREE.Vector3(piece.x + 0.5, 0, piece.z + 0.5));
        matrix.compose(position, rotation, scale);
        mesh.setMatrixAt(index, matrix);
      }
      mesh.instanceMatrix.needsUpdate = true;
      propRoot.add(mesh);
    }
  }
  scene.add(propRoot);
  return propRoot;
}

export function buildBackroomsEnvironment(
  scene: THREE.Scene,
  layout: BackroomsLayout,
  seed: number,
): BackroomsEnvironment {
  const size = layout.maze.length;
  const { wallpaper, carpet, ceiling: ceilingTexture } = createMaterialTextures(seed);
  const textures = [wallpaper, carpet, ceilingTexture];
  const wallTints = ['#d3c570', '#c4ba77', '#aba97f', '#b5a77a'];
  const wallMaterials = wallTints.map(
    (color) => new THREE.MeshStandardMaterial({ map: wallpaper, color, roughness: 0.94 }),
  );
  const trimMaterials = ['#a49b5e', '#9b9160', '#878568', '#958861'].map(
    (color) => new THREE.MeshStandardMaterial({ color, roughness: 0.82 }),
  );
  const floorMaterial = new THREE.MeshStandardMaterial({ map: carpet, roughness: 1 });
  const ceilingMaterial = new THREE.MeshStandardMaterial({
    map: ceilingTexture,
    color: '#d3d0b4',
    roughness: 0.94,
    side: THREE.FrontSide,
  });
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(size, size), floorMaterial);
  floor.rotation.x = -Math.PI / 2;
  floor.position.set(size / 2, 0, size / 2);
  floor.receiveShadow = true;
  scene.add(floor);
  const ceiling = new THREE.Mesh(new THREE.PlaneGeometry(size, size), ceilingMaterial);
  ceiling.rotation.x = Math.PI / 2;
  ceiling.position.set(size / 2, 3.5, size / 2);
  scene.add(ceiling);

  const propCells = new Set(layout.setPieces.map(({ x, z }) => `${x},${z}`));
  const wallPanels: Array<{ x: number; z: number; rotation: number; zone: number }> = [];
  const baseTrim: typeof wallPanels = [];
  const upperTrim: typeof wallPanels = [];
  const directions = [
    { dx: 0, dz: -1, x: 0, z: -0.48, rotation: 0 },
    { dx: 0, dz: 1, x: 0, z: 0.48, rotation: 0 },
    { dx: -1, dz: 0, x: -0.48, z: 0, rotation: Math.PI / 2 },
    { dx: 1, dz: 0, x: 0.48, z: 0, rotation: Math.PI / 2 },
  ];
  for (let z = 1; z < size - 1; z++) {
    for (let x = 1; x < size - 1; x++) {
      if (!layout.maze[z]![x]) continue;
      const zone = zoneFor(x, z, size);
      for (const direction of directions) {
        const neighborX = x + direction.dx;
        const neighborZ = z + direction.dz;
        if (layout.maze[neighborZ]?.[neighborX]) continue;
        if (propCells.has(`${neighborX},${neighborZ}`)) continue;
        const entry = {
          x: x + 0.5 + direction.x,
          z: z + 0.5 + direction.z,
          rotation: direction.rotation,
          zone,
        };
        wallPanels.push(entry);
        baseTrim.push(entry);
        upperTrim.push(entry);
      }
    }
  }

  const wallGeometry = new THREE.BoxGeometry(1.04, 3.5, 0.14);
  const trimGeometry = new THREE.BoxGeometry(1.04, 0.15, 0.19);
  const upperGeometry = new THREE.BoxGeometry(1.04, 0.07, 0.2);
  const buildWallInstances = (
    entries: typeof wallPanels,
    geometry: THREE.BufferGeometry,
    materials: THREE.Material[],
    y: number,
    scaleY = 1,
  ) => {
    for (let zone = 0; zone < 4; zone++) {
      const zoneEntries = entries.filter((entry) => entry.zone === zone);
      if (!zoneEntries.length) continue;
      const mesh = new THREE.InstancedMesh(geometry, materials[zone]!, zoneEntries.length);
      mesh.castShadow = scaleY > 1;
      mesh.receiveShadow = true;
      const transform = new THREE.Object3D();
      zoneEntries.forEach((entry, index) => {
        transform.position.set(entry.x, y, entry.z);
        transform.rotation.set(0, entry.rotation, 0);
        transform.scale.set(1, scaleY, 1);
        transform.updateMatrix();
        mesh.setMatrixAt(index, transform.matrix);
      });
      mesh.instanceMatrix.needsUpdate = true;
      scene.add(mesh);
    }
  };
  buildWallInstances(wallPanels, wallGeometry, wallMaterials, 1.74);
  buildWallInstances(baseTrim, trimGeometry, trimMaterials, 0.1);
  buildWallInstances(upperTrim, upperGeometry, trimMaterials, 3.29);

  const lampCells: BackroomsCellLike[] = [];
  const pipeAlongX: BackroomsCellLike[] = [];
  const pipeAlongZ: BackroomsCellLike[] = [];
  for (let z = 1; z < size - 1; z++) {
    for (let x = 1; x < size - 1; x++) {
      if (!layout.maze[z]![x] || propCells.has(`${x},${z}`)) continue;
      const lampRoll = (x * 23 + z * 37 + seed) >>> 0;
      if (lampRoll % 19 === 0 && layout.maze[z - 1]?.[x] && layout.maze[z + 1]?.[x]) {
        lampCells.push({ x, z });
      }
      if (z % 9 === 3 && layout.maze[z]![x + 1] && x % 2 === 0) pipeAlongX.push({ x, z });
      if (x % 13 === 7 && layout.maze[z + 1]?.[x] && z % 2 === 0) pipeAlongZ.push({ x, z });
    }
  }
  const lampMaterial = new THREE.MeshStandardMaterial({
    color: '#fff3c2',
    emissive: '#fff0aa',
    emissiveIntensity: 2.4,
    roughness: 0.44,
  });
  const lampsMesh = new THREE.InstancedMesh(
    new THREE.BoxGeometry(1.35, 0.075, 0.48),
    lampMaterial,
    lampCells.length,
  );
  const transform = new THREE.Object3D();
  lampCells.forEach(({ x, z }, index) => {
    transform.position.set(x + 0.5, 3.23, z + 0.5);
    transform.rotation.set(0, (x + z) % 2 ? Math.PI / 2 : 0, 0);
    transform.updateMatrix();
    lampsMesh.setMatrixAt(index, transform.matrix);
  });
  lampsMesh.instanceMatrix.needsUpdate = true;
  scene.add(lampsMesh);

  const pipeGeometry = new THREE.CylinderGeometry(0.045, 0.045, 1.04, 8);
  const pipeMaterial = new THREE.MeshStandardMaterial({
    color: '#625f51',
    metalness: 0.58,
    roughness: 0.56,
  });
  for (const [pipes, rotation] of [
    [pipeAlongX, [0, 0, Math.PI / 2]],
    [pipeAlongZ, [Math.PI / 2, 0, 0]],
  ] as Array<[BackroomsCellLike[], [number, number, number]]>) {
    const mesh = new THREE.InstancedMesh(pipeGeometry, pipeMaterial, pipes.length);
    pipes.forEach(({ x, z }, index) => {
      transform.position.set(x + 0.5, 3.06, z + 0.5);
      transform.rotation.set(...rotation);
      transform.updateMatrix();
      mesh.setMatrixAt(index, transform.matrix);
    });
    mesh.instanceMatrix.needsUpdate = true;
    scene.add(mesh);
  }

  const pieceMaterials: Record<PieceMaterial, THREE.Material> = {
    paint: new THREE.MeshStandardMaterial({ color: '#686653', roughness: 0.9 }),
    metal: new THREE.MeshStandardMaterial({ color: '#929080', metalness: 0.48, roughness: 0.62 }),
    darkMetal: new THREE.MeshStandardMaterial({
      color: '#353a39',
      metalness: 0.72,
      roughness: 0.46,
    }),
    wood: new THREE.MeshStandardMaterial({ color: '#574735', roughness: 0.96 }),
    plastic: new THREE.MeshStandardMaterial({ color: '#393b37', roughness: 0.73 }),
    screen: new THREE.MeshStandardMaterial({
      color: '#77a38b',
      emissive: '#294c3a',
      emissiveIntensity: 0.75,
      roughness: 0.42,
    }),
    warning: new THREE.MeshStandardMaterial({ color: '#d1a541', roughness: 0.8 }),
    indicator: new THREE.MeshStandardMaterial({
      color: '#b5432c',
      emissive: '#ff3c1e',
      emissiveIntensity: 2.5,
    }),
  };
  const proceduralProps = addSetPieceInstances(scene, layout.setPieces, pieceMaterials);

  const lights: THREE.PointLight[] = [];
  const lightRooms = layout.rooms.filter((room, index) => index % 2 === 0);
  for (let index = 0; index < lightRooms.length; index++) {
    const room = lightRooms[index]!;
    const light = new THREE.PointLight(index % 4 === 0 ? '#fff3bd' : '#e6e4c2', 7, 18, 1.8);
    light.position.set(room.x + room.width / 2, 3.1, room.z + room.depth / 2);
    scene.add(light);
    lights.push(light);
  }

  for (let index = 0; index < layout.rooms.length; index += 2) {
    const sign = createRoomSign(layout.rooms[index]!, textures);
    if (sign) scene.add(sign);
  }

  return { lights, textures, proceduralProps };
}

interface BackroomsCellLike {
  x: number;
  z: number;
}

function createTaperedLimb(
  points: THREE.Vector3[],
  startRadius: number,
  endRadius: number,
  radialSegments = 8,
) {
  const curve = new THREE.CatmullRomCurve3(points);
  const segments = Math.max(12, points.length * 8);
  const frames = curve.computeFrenetFrames(segments, false);
  const vertices: number[] = [];
  const indices: number[] = [];
  const uvs: number[] = [];
  for (let index = 0; index <= segments; index++) {
    const t = index / segments;
    const point = curve.getPointAt(t);
    const radius = THREE.MathUtils.lerp(startRadius, endRadius, t);
    for (let side = 0; side <= radialSegments; side++) {
      const angle = (side / radialSegments) * Math.PI * 2;
      const normal = frames.normals[index]!.clone().multiplyScalar(Math.cos(angle));
      const binormal = frames.binormals[index]!.clone().multiplyScalar(Math.sin(angle));
      const vertex = point.clone().addScaledVector(normal.add(binormal), radius);
      vertices.push(vertex.x, vertex.y, vertex.z);
      uvs.push(side / radialSegments, t);
      if (index < segments && side < radialSegments) {
        const current = index * (radialSegments + 1) + side;
        const next = current + radialSegments + 1;
        indices.push(current, current + 1, next, current + 1, next + 1, next);
      }
    }
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(vertices, 3));
  geometry.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geometry.setIndex(indices);
  geometry.computeVertexNormals();
  return geometry;
}

function createRaggedCloak() {
  const geometry = new THREE.BufferGeometry();
  const vertices: number[] = [];
  const indices: number[] = [];
  const slices = 18;
  const levels = [0, 1, 2];
  const random = createSeededRandom(0x7a2b1d);
  for (const level of levels) {
    for (let slice = 0; slice <= slices; slice++) {
      const angle = (slice / slices) * Math.PI * 2;
      const wave = (random() - 0.5) * (level === 2 ? 0.28 : 0.06);
      const y = level === 0 ? 1.9 : level === 1 ? 1.05 : 0.14 + Math.abs(wave);
      const radiusX = level === 0 ? 0.36 : level === 1 ? 0.49 : 0.68 + wave;
      const radiusZ = level === 0 ? 0.31 : level === 1 ? 0.43 : 0.57 + wave * 0.7;
      vertices.push(Math.cos(angle) * radiusX, y, Math.sin(angle) * radiusZ - 0.04);
    }
  }
  const row = slices + 1;
  for (let level = 0; level < levels.length - 1; level++) {
    for (let slice = 0; slice < slices; slice++) {
      const top = level * row + slice;
      const bottom = top + row;
      indices.push(top, top + 1, bottom, top + 1, bottom + 1, bottom);
    }
  }
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(vertices, 3));
  geometry.setIndex(indices);
  geometry.computeVertexNormals();
  return geometry;
}

export function createBackroomsMonster(seed: number): BackroomsMonsterRig {
  const texture = createCreatureTexture(seed ^ 0x5f231a);
  const group = new THREE.Group();
  group.name = 'The Hollow Warden';
  const rig = new THREE.Group();
  group.add(rig);
  const cloth = new THREE.MeshStandardMaterial({
    color: '#b8a990',
    map: texture,
    roughness: 0.96,
    side: THREE.DoubleSide,
  });
  const flesh = new THREE.MeshStandardMaterial({ color: '#342b26', map: texture, roughness: 0.94 });
  const bone = new THREE.MeshStandardMaterial({ color: '#aba18a', roughness: 0.82 });
  const metal = new THREE.MeshStandardMaterial({
    color: '#484238',
    metalness: 0.42,
    roughness: 0.62,
  });
  const socket = new THREE.MeshStandardMaterial({ color: '#080706', roughness: 1 });
  const eye = new THREE.MeshStandardMaterial({
    color: '#ff7139',
    emissive: '#ff2c08',
    emissiveIntensity: 4.4,
    toneMapped: false,
  });
  const tooth = new THREE.MeshStandardMaterial({ color: '#d6c9a6', roughness: 0.42 });

  const body = new THREE.Mesh(new THREE.SphereGeometry(0.48, 18, 14), flesh);
  body.position.set(0, 1.29, -0.08);
  body.scale.set(0.78, 1.45, 0.65);
  rig.add(body);
  const cloak = new THREE.Mesh(createRaggedCloak(), cloth);
  cloak.position.z = -0.1;
  rig.add(cloak);

  const collar = new THREE.Mesh(new THREE.TorusGeometry(0.34, 0.09, 8, 16), metal);
  collar.position.set(0, 1.74, 0.04);
  collar.rotation.x = Math.PI / 2;
  collar.scale.set(1, 0.76, 1);
  rig.add(collar);
  const skull = new THREE.Mesh(new THREE.IcosahedronGeometry(0.32, 2), bone);
  skull.position.set(0, 2.04, 0.1);
  skull.scale.set(0.75, 1.12, 0.66);
  rig.add(skull);
  const muzzle = new THREE.Mesh(new THREE.SphereGeometry(0.2, 12, 8), bone);
  muzzle.position.set(0, 1.88, 0.34);
  muzzle.scale.set(0.82, 0.52, 1.16);
  rig.add(muzzle);
  const jaw = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.11, 0.28), metal);
  jaw.position.set(0, 1.74, 0.38);
  jaw.rotation.x = 0.12;
  rig.add(jaw);
  const mouth = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.08, 0.04), socket);
  mouth.position.set(0, 1.81, 0.48);
  rig.add(mouth);
  for (let index = 0; index < 7; index++) {
    const toothMesh = new THREE.Mesh(new THREE.ConeGeometry(0.026, 0.12, 5), tooth);
    toothMesh.position.set(-0.105 + index * 0.035, 1.79 + (index % 2) * 0.065, 0.51);
    toothMesh.rotation.x = index % 2 ? Math.PI : 0;
    rig.add(toothMesh);
  }

  const eyes: THREE.PointLight[] = [];
  for (const side of [-1, 1]) {
    const socketMesh = new THREE.Mesh(new THREE.SphereGeometry(0.09, 12, 8), socket);
    socketMesh.position.set(side * 0.12, 2.1, 0.34);
    socketMesh.scale.set(1.1, 0.78, 0.46);
    rig.add(socketMesh);
    const eyeMesh = new THREE.Mesh(new THREE.SphereGeometry(0.043, 12, 8), eye);
    eyeMesh.position.set(side * 0.12, 2.105, 0.395);
    rig.add(eyeMesh);
    const eyeLight = new THREE.PointLight('#ff3e18', 1.8, 4, 2);
    eyeLight.position.copy(eyeMesh.position);
    rig.add(eyeLight);
    eyes.push(eyeLight);

    const hornCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(side * 0.18, 2.26, 0.05),
      new THREE.Vector3(side * 0.32, 2.45, 0.02),
      new THREE.Vector3(side * 0.48, 2.51, 0.12),
      new THREE.Vector3(side * 0.53, 2.7, 0.23),
    ]);
    rig.add(new THREE.Mesh(new THREE.TubeGeometry(hornCurve, 18, 0.065, 7, false), bone));
    const hornBranch = new THREE.CatmullRomCurve3([
      new THREE.Vector3(side * 0.39, 2.49, 0.1),
      new THREE.Vector3(side * 0.48, 2.62, 0.02),
      new THREE.Vector3(side * 0.44, 2.76, -0.02),
    ]);
    rig.add(new THREE.Mesh(new THREE.TubeGeometry(hornBranch, 12, 0.034, 6, false), bone));
  }

  const ribs = new THREE.Group();
  for (let rib = 0; rib < 5; rib++) {
    const y = 1.1 + rib * 0.19;
    for (const side of [-1, 1]) {
      const curve = new THREE.CatmullRomCurve3([
        new THREE.Vector3(side * 0.08, y + 0.1, 0.29),
        new THREE.Vector3(side * 0.28, y + 0.05, 0.28),
        new THREE.Vector3(side * 0.43, y - 0.1, 0.14),
      ]);
      ribs.add(new THREE.Mesh(new THREE.TubeGeometry(curve, 10, 0.034, 5, false), bone));
    }
  }
  rig.add(ribs);

  const shoulderPivots: THREE.Group[] = [];
  for (const side of [-1, 1]) {
    const shoulder = new THREE.Group();
    shoulder.position.set(side * 0.36, 1.61, 0.02);
    const armGeometry = createTaperedLimb(
      [
        new THREE.Vector3(0, 0, 0),
        new THREE.Vector3(side * 0.08, -0.34, 0.04),
        new THREE.Vector3(side * 0.17, -0.83, 0.11),
        new THREE.Vector3(side * 0.28, -1.31, 0.19),
      ],
      0.15,
      0.055,
      9,
    );
    shoulder.add(new THREE.Mesh(armGeometry, flesh));
    const elbow = new THREE.Mesh(new THREE.SphereGeometry(0.105, 9, 7), metal);
    elbow.position.set(side * 0.16, -0.82, 0.1);
    shoulder.add(elbow);
    for (let clawIndex = 0; clawIndex < 3; clawIndex++) {
      const offset = (clawIndex - 1) * 0.09;
      const clawCurve = new THREE.CatmullRomCurve3([
        new THREE.Vector3(side * 0.28 + offset, -1.28, 0.18),
        new THREE.Vector3(side * 0.3 + offset, -1.45, 0.34),
        new THREE.Vector3(side * 0.24 + offset, -1.66, 0.39),
      ]);
      shoulder.add(new THREE.Mesh(new THREE.TubeGeometry(clawCurve, 8, 0.027, 5, false), tooth));
    }
    rig.add(shoulder);
    shoulderPivots.push(shoulder);
  }

  const legPivots: THREE.Group[] = [];
  for (const side of [-1, 1]) {
    const leg = new THREE.Group();
    leg.position.set(side * 0.19, 0.5, -0.04);
    const shin = new THREE.Mesh(
      createTaperedLimb(
        [
          new THREE.Vector3(0, 0.45, 0),
          new THREE.Vector3(side * 0.04, 0.12, -0.04),
          new THREE.Vector3(-side * 0.03, -0.25, 0.05),
          new THREE.Vector3(0, -0.5, 0.23),
        ],
        0.16,
        0.075,
      ),
      flesh,
    );
    leg.add(shin);
    const hoof = new THREE.Mesh(new THREE.ConeGeometry(0.15, 0.33, 6), metal);
    hoof.position.set(0, -0.52, 0.32);
    hoof.rotation.x = Math.PI / 2;
    leg.add(hoof);
    rig.add(leg);
    legPivots.push(leg);
  }

  const tendrils: THREE.Group[] = [];
  for (let index = 0; index < 5; index++) {
    const tendril = new THREE.Group();
    const side = index % 2 ? 1 : -1;
    const start = new THREE.Vector3(side * (0.2 + (index % 3) * 0.1), 1.4 - index * 0.22, -0.34);
    const curve = new THREE.CatmullRomCurve3([
      start,
      new THREE.Vector3(start.x + side * 0.18, start.y - 0.22, -0.48),
      new THREE.Vector3(start.x + side * 0.38, start.y - 0.48, -0.38),
      new THREE.Vector3(start.x + side * 0.45, start.y - 0.78, -0.53),
    ]);
    tendril.add(new THREE.Mesh(new THREE.TubeGeometry(curve, 16, 0.035, 6, false), metal));
    const tip = new THREE.Mesh(new THREE.ConeGeometry(0.045, 0.18, 5), tooth);
    tip.position.set(start.x + side * 0.45, start.y - 0.85, -0.53);
    tip.rotation.x = Math.PI;
    tendril.add(tip);
    rig.add(tendril);
    tendrils.push(tendril);
  }

  return {
    group,
    textures: [texture],
    animate: (time: number) => {
      rig.position.y = Math.sin(time * 2.1) * 0.035;
      rig.rotation.z = Math.sin(time * 1.2) * 0.015;
      shoulderPivots.forEach((arm, index) => {
        arm.rotation.z = Math.sin(time * 2.7 + index * Math.PI) * 0.095;
        arm.rotation.x = Math.sin(time * 1.8 + index) * 0.055;
      });
      legPivots.forEach((leg, index) => {
        leg.rotation.x = Math.sin(time * 2.7 + index * Math.PI) * 0.08;
      });
      tendrils.forEach((tendril, index) => {
        tendril.rotation.x = Math.sin(time * 2.3 + index) * 0.07;
        tendril.rotation.z = Math.sin(time * 1.7 + index * 2) * 0.09;
      });
      eyes.forEach((eyeLight, index) => {
        eyeLight.intensity = 1.55 + Math.sin(time * 5 + index) * 0.3;
      });
    },
  };
}
