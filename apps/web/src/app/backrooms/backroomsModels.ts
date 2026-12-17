import * as THREE from 'three';
import { FBXLoader } from 'three/addons/loaders/FBXLoader.js';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import * as SkeletonUtils from 'three/addons/utils/SkeletonUtils.js';

export interface LoadedMonsterModel {
  root: THREE.Group;
  mixer: THREE.AnimationMixer | null;
  activeAction: THREE.AnimationAction | null;
}

export interface HazmatRigController {
  root: THREE.Group;
  animate: (phase: number, speedFactor: number) => void;
}

interface PrepareCharacterOptions {
  targetHeight: number;
  rotationOffsetY?: number;
  convertPhongToStandard?: boolean;
  pixelFilter?: boolean;
  overrideMap?: THREE.Texture;
  texturesSet: Set<THREE.Texture>;
}

const COLLECTIBLE_MATERIAL_TEXTURE_KEYS = [
  'map',
  'emissiveMap',
  'metalnessMap',
  'roughnessMap',
  'normalMap',
  'aoMap',
] as const;

function collectAndUpgradeMaterial(
  material: THREE.Material,
  options: Pick<
    PrepareCharacterOptions,
    'convertPhongToStandard' | 'pixelFilter' | 'overrideMap' | 'texturesSet'
  >,
): THREE.Material {
  const mat = material as THREE.MeshStandardMaterial & { map?: THREE.Texture | null };
  if (mat.map) {
    mat.map.colorSpace = THREE.SRGBColorSpace;
  }

  let result: THREE.Material = material;
  if (
    options.convertPhongToStandard &&
    (material instanceof THREE.MeshPhongMaterial || material instanceof THREE.MeshLambertMaterial)
  ) {
    const standard = new THREE.MeshStandardMaterial({
      color: options.overrideMap
        ? new THREE.Color('#ffffff')
        : (material.color?.clone() ?? new THREE.Color('#ffffff')),
      map: options.overrideMap ?? material.map ?? null,
      roughness: 0.85,
      metalness: 0.06,
      transparent: material.transparent,
      opacity: material.opacity,
    });
    material.dispose();
    result = standard;
  }

  const standardLike = result as THREE.MeshStandardMaterial;
  if (options.overrideMap) {
    standardLike.map = options.overrideMap;
    if (standardLike.emissiveMap || material.name.toLowerCase().includes('glow')) {
      standardLike.emissiveMap = options.overrideMap;
    }
    standardLike.needsUpdate = true;
    options.texturesSet.add(options.overrideMap);
  }

  for (const key of COLLECTIBLE_MATERIAL_TEXTURE_KEYS) {
    const texture = standardLike[key];
    if (texture instanceof THREE.Texture) {
      if (options.pixelFilter) {
        texture.magFilter = THREE.NearestFilter;
        texture.minFilter = THREE.NearestFilter;
        texture.generateMipmaps = false;
        texture.needsUpdate = true;
      }
      options.texturesSet.add(texture);
    }
  }
  return result;
}

/**
 * Normalizes a loaded character or monster model to stand grounded at y = 0 with a consistent height.
 */
export function prepareCharacterModel(
  rawScene: THREE.Object3D,
  options: PrepareCharacterOptions,
): THREE.Group {
  rawScene.traverse((obj) => {
    if (obj instanceof THREE.Mesh) {
      obj.castShadow = true;
      obj.receiveShadow = true;
      obj.frustumCulled = false;
      if (Array.isArray(obj.material)) {
        obj.material = obj.material.map((m) => collectAndUpgradeMaterial(m, options));
      } else if (obj.material) {
        obj.material = collectAndUpgradeMaterial(obj.material, options);
      }
    }
  });

  rawScene.updateMatrixWorld(true);
  const initialBox = new THREE.Box3().setFromObject(rawScene);
  const size = new THREE.Vector3();
  initialBox.getSize(size);
  const scale = options.targetHeight / Math.max(size.y, 0.01);

  rawScene.scale.multiplyScalar(scale);
  if (options.rotationOffsetY) {
    rawScene.rotation.y += options.rotationOffsetY;
  }

  rawScene.updateMatrixWorld(true);
  const normalizedBox = new THREE.Box3().setFromObject(rawScene);
  const center = new THREE.Vector3();
  normalizedBox.getCenter(center);

  rawScene.position.x -= center.x;
  rawScene.position.z -= center.z;
  rawScene.position.y -= normalizedBox.min.y;

  const wrapper = new THREE.Group();
  wrapper.add(rawScene);
  return wrapper;
}

/**
 * Loads one of the PSX Horror Monsters GLB models and initializes its chase animation clip.
 */
export async function loadBackroomsMonsterModel(
  seed: number,
  texturesSet: Set<THREE.Texture>,
): Promise<LoadedMonsterModel> {
  const isHound = seed % 2 === 1;
  const modelUrl = isHound
    ? '/models/backrooms-entities/hound_black.glb'
    : '/models/backrooms-entities/shambler_patient.glb';
  const textureUrl = isHound
    ? '/models/backrooms-entities/hound_black.png'
    : '/models/backrooms-entities/shambler_patient.png';
  const gltfLoader = new GLTFLoader();
  const textureLoader = new THREE.TextureLoader();
  const [gltf, monsterTexture] = await Promise.all([
    gltfLoader.loadAsync(modelUrl),
    textureLoader.loadAsync(textureUrl),
  ]);
  monsterTexture.flipY = false;
  monsterTexture.colorSpace = THREE.SRGBColorSpace;
  monsterTexture.magFilter = THREE.NearestFilter;
  monsterTexture.minFilter = THREE.NearestFilter;
  monsterTexture.generateMipmaps = false;
  monsterTexture.needsUpdate = true;

  const root = prepareCharacterModel(gltf.scene, {
    targetHeight: isHound ? 1.15 : 2.1,
    pixelFilter: true,
    overrideMap: monsterTexture,
    texturesSet,
  });

  let mixer: THREE.AnimationMixer | null = null;
  let activeAction: THREE.AnimationAction | null = null;
  if (gltf.animations.length > 0) {
    mixer = new THREE.AnimationMixer(gltf.scene);
    const preferredClip =
      gltf.animations.find((clip) => /^(run|chase|stalk)$/i.test(clip.name)) ??
      gltf.animations.find((clip) => /run|walk|chase|move/i.test(clip.name)) ??
      gltf.animations[0]!;
    activeAction = mixer.clipAction(preferredClip);
    activeAction.reset().setLoop(THREE.LoopRepeat, Infinity).play();
  }

  return { root, mixer, activeAction };
}

/**
 * Loads the rigged Hazmat character FBX template facing -Z at 1.72m tall.
 */
export async function loadBackroomsHazmatTemplate(
  texturesSet: Set<THREE.Texture>,
): Promise<THREE.Group> {
  const fbxLoader = new FBXLoader();
  const textureLoader = new THREE.TextureLoader();
  const [fbx, hazmatTexture] = await Promise.all([
    fbxLoader.loadAsync('/models/backrooms-entities/Hazmat_Character.fbx'),
    textureLoader.loadAsync('/models/backrooms-entities/Hazmet_Tex.png'),
  ]);
  hazmatTexture.flipY = true;
  hazmatTexture.colorSpace = THREE.SRGBColorSpace;
  hazmatTexture.needsUpdate = true;

  const upperArmL = fbx.getObjectByName('upper_armL');
  const upperArmR = fbx.getObjectByName('upper_armR');
  if (upperArmL) upperArmL.rotation.z -= 1.05;
  if (upperArmR) upperArmR.rotation.z += 1.05;

  // Hazmat_Character.fbx faces +Z in rest pose; rotate Math.PI so it faces -Z at yaw = 0.
  const prepared = prepareCharacterModel(fbx, {
    targetHeight: 1.72,
    rotationOffsetY: Math.PI,
    convertPhongToStandard: true,
    pixelFilter: false,
    overrideMap: hazmatTexture,
    texturesSet,
  });
  prepared.name = 'mcsteeg-hazmat-template';
  return prepared;
}

/**
 * Creates an independent rigged Hazmat teammate instance using SkeletonUtils.clone.
 */
export function instantiateHazmatAvatar(template: THREE.Group): HazmatRigController {
  const cloned = SkeletonUtils.clone(template) as THREE.Group;
  cloned.traverse((obj) => {
    if (obj instanceof THREE.Mesh) {
      obj.frustumCulled = false;
      obj.castShadow = true;
      obj.receiveShadow = true;
    }
  });

  const thighL = cloned.getObjectByName('thighL');
  const thighR = cloned.getObjectByName('thighR');
  const armL = cloned.getObjectByName('upper_armL');
  const armR = cloned.getObjectByName('upper_armR');

  const baseThighLX = thighL?.rotation.x ?? 0;
  const baseThighRX = thighR?.rotation.x ?? 0;
  const baseArmLY = armL?.rotation.y ?? 0;
  const baseArmRY = armR?.rotation.y ?? 0;

  return {
    root: cloned,
    animate: (phase: number, speedFactor: number) => {
      const swing = Math.sin(phase) * 0.42 * THREE.MathUtils.clamp(speedFactor, 0, 1);
      if (thighL) thighL.rotation.x = baseThighLX - swing;
      if (thighR) thighR.rotation.x = baseThighRX + swing;
      if (armL) armL.rotation.y = baseArmLY + swing * 0.6;
      if (armR) armR.rotation.y = baseArmRY - swing * 0.6;
    },
  };
}

/**
 * Disposes all mesh geometries and materials inside a Three.js object tree.
 */
export function disposeObject3DResources(root: THREE.Object3D): void {
  root.traverse((obj) => {
    if (obj instanceof THREE.Mesh) {
      obj.geometry.dispose();
      const materials = Array.isArray(obj.material) ? obj.material : [obj.material];
      materials.forEach((material) => material?.dispose());
    }
  });
}
