'use client';

import { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import {
  BACKROOMS_MAP_SIZE,
  createBackroomsLayout,
  createBackroomsItems,
  type BackroomsSetPiece,
  type BackroomsPublicState,
  type GameStreamPayload,
} from '@parti/shared';
import { stepSoloEnemyChase, type EnemyChaseState } from './backroomsChase';
import {
  disposeObject3DResources,
  instantiateHazmatAvatar,
  loadBackroomsHazmatTemplate,
  loadBackroomsMonsterModel,
  type HazmatRigController,
  type LoadedMonsterModel,
} from './backroomsModels';
import { buildBackroomsEnvironment, createBackroomsMonster } from './backroomsWorld';
import { detectBrowserBackroomsControlMode, type BackroomsControlMode } from './backroomsControls';

const SIZE = BACKROOMS_MAP_SIZE;
type Cell = { x: number; z: number };
type GameState = 'intro' | 'playing' | 'paused' | 'escaped' | 'won' | 'caught';
type RemoteAvatar = {
  group: THREE.Group;
  proceduralBody: THREE.Group;
  hazmatRig?: HazmatRigController;
  target: THREE.Vector3;
  yaw: number;
  stridePhase: number;
  flashlight: THREE.SpotLight;
};

export interface BackroomsMultiplayerProps {
  state: BackroomsPublicState;
  currentPlayerId: string;
  isHost: boolean;
  onSendStream: (payload: unknown) => void;
  onSubscribeStream: (listener: (payload: GameStreamPayload) => void) => () => void;
  onReturnToLobby: () => Promise<void>;
}

export default function BackroomsGame({
  multiplayer,
}: {
  multiplayer?: BackroomsMultiplayerProps;
}) {
  const hostRef = useRef<HTMLDivElement>(null);
  const initialGameState: GameState = multiplayer
    ? multiplayer.state.players.find((player) => player.id === multiplayer.currentPlayerId)?.paused
      ? 'paused'
      : 'playing'
    : 'intro';
  const [gameState, setGameState] = useState<GameState>(initialGameState);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [canFullscreen, setCanFullscreen] = useState(false);
  const [detectedControlMode, setDetectedControlMode] = useState<BackroomsControlMode>('pc');
  const [manualControlMode, setManualControlMode] = useState<BackroomsControlMode | null>(null);
  const [isPointerLocked, setIsPointerLocked] = useState(false);
  const controlMode: BackroomsControlMode = manualControlMode ?? detectedControlMode;
  const isMobileControls = controlMode === 'mobile';
  const [seed] = useState(
    () => multiplayer?.state.seed ?? (Math.floor(Math.random() * 0xffffff) || 1),
  );
  const [items, setItems] = useState(0);
  const [totalItems, setTotalItems] = useState(0);
  const [battery, setBattery] = useState(100);
  const [stamina, setStamina] = useState(100);
  const [sanity, setSanity] = useState(100);
  const [objective, setObjective] = useState('');
  const gameStateRef = useRef<GameState>(initialGameState);
  const isMobileControlsRef = useRef(false);
  const multiplayerRef = useRef(multiplayer);
  multiplayerRef.current = multiplayer;
  const startRef = useRef<(() => void) | null>(null);
  const pauseRef = useRef<((paused: boolean) => void) | null>(null);
  const flashlightToggleRef = useRef<(() => void) | null>(null);
  const touchStickRef = useRef({ x: 0, y: 0 });
  const touchThumbRef = useRef<HTMLDivElement>(null);
  const touchStickPointerRef = useRef<number | null>(null);
  const touchSprintRef = useRef(false);
  const touchLookPointerRef = useRef<number | null>(null);
  const touchLookPositionRef = useRef({ x: 0, y: 0 });
  const touchLookDeltaRef = useRef({ x: 0, y: 0 });

  useEffect(() => {
    const coarsePointer = window.matchMedia('(pointer: coarse)');
    const finePointer = window.matchMedia('(pointer: fine)');
    const hoverCapable = window.matchMedia('(hover: hover)');
    const updateDeviceMode = () => {
      setDetectedControlMode(detectBrowserBackroomsControlMode());
    };
    updateDeviceMode();
    coarsePointer.addEventListener('change', updateDeviceMode);
    finePointer.addEventListener('change', updateDeviceMode);
    hoverCapable.addEventListener('change', updateDeviceMode);
    return () => {
      coarsePointer.removeEventListener('change', updateDeviceMode);
      finePointer.removeEventListener('change', updateDeviceMode);
      hoverCapable.removeEventListener('change', updateDeviceMode);
    };
  }, []);

  useEffect(() => {
    isMobileControlsRef.current = isMobileControls;
    if (isMobileControls) {
      document.exitPointerLock?.();
    } else {
      touchStickPointerRef.current = null;
      touchStickRef.current = { x: 0, y: 0 };
      touchSprintRef.current = false;
      touchLookPointerRef.current = null;
      touchLookDeltaRef.current = { x: 0, y: 0 };
    }
  }, [isMobileControls]);

  useEffect(() => {
    gameStateRef.current = gameState;
  }, [gameState]);

  useEffect(() => {
    setCanFullscreen(
      typeof document !== 'undefined' &&
        Boolean(document.fullscreenEnabled && hostRef.current?.requestFullscreen),
    );
    const updateFullscreen = () => setIsFullscreen(document.fullscreenElement === hostRef.current);
    document.addEventListener('fullscreenchange', updateFullscreen);
    return () => document.removeEventListener('fullscreenchange', updateFullscreen);
  }, []);

  const updateTouchStick = (event: React.PointerEvent<HTMLDivElement>) => {
    if (touchStickPointerRef.current !== event.pointerId) return;
    const rect = event.currentTarget.getBoundingClientRect();
    const maxOffset = rect.width * 0.34;
    const rawX = event.clientX - (rect.left + rect.width / 2);
    const rawY = event.clientY - (rect.top + rect.height / 2);
    const length = Math.hypot(rawX, rawY);
    const ratio = length > maxOffset ? maxOffset / length : 1;
    const x = rawX * ratio;
    const y = rawY * ratio;
    touchStickRef.current = { x: x / maxOffset, y: y / maxOffset };
    if (touchThumbRef.current) {
      touchThumbRef.current.style.transform = `translate(${x}px, ${y}px)`;
    }
  };

  const endTouchStick = (event: React.PointerEvent<HTMLDivElement>) => {
    if (touchStickPointerRef.current !== event.pointerId) return;
    touchStickPointerRef.current = null;
    touchStickRef.current = { x: 0, y: 0 };
    if (touchThumbRef.current) touchThumbRef.current.style.transform = 'translate(0, 0)';
  };

  const selectControlMode = (mode: BackroomsControlMode) => {
    setManualControlMode(mode === detectedControlMode ? null : mode);
    touchStickPointerRef.current = null;
    touchStickRef.current = { x: 0, y: 0 };
    touchSprintRef.current = false;
    touchLookPointerRef.current = null;
    touchLookDeltaRef.current = { x: 0, y: 0 };
    if (mode === 'mobile') {
      document.exitPointerLock?.();
    }
  };

  const startTouchLook = (event: React.PointerEvent<HTMLDivElement>) => {
    if (!isMobileControlsRef.current) return;
    const host = hostRef.current;
    if (!host || event.clientX < host.getBoundingClientRect().left + host.clientWidth * 0.4) return;
    event.preventDefault();
    touchLookPointerRef.current = event.pointerId;
    touchLookPositionRef.current = { x: event.clientX, y: event.clientY };
    event.currentTarget.setPointerCapture(event.pointerId);
  };

  const moveTouchLook = (event: React.PointerEvent<HTMLDivElement>) => {
    if (touchLookPointerRef.current !== event.pointerId) return;
    event.preventDefault();
    touchLookDeltaRef.current.x += event.clientX - touchLookPositionRef.current.x;
    touchLookDeltaRef.current.y += event.clientY - touchLookPositionRef.current.y;
    touchLookPositionRef.current = { x: event.clientX, y: event.clientY };
  };

  const endTouchLook = (event: React.PointerEvent<HTMLDivElement>) => {
    if (touchLookPointerRef.current === event.pointerId) touchLookPointerRef.current = null;
  };

  useEffect(() => {
    const host = hostRef.current;
    if (!host) return;
    const scene = new THREE.Scene();
    scene.background = new THREE.Color('#514c38');
    scene.fog = new THREE.FogExp2('#514c38', 0.021);
    const camera = new THREE.PerspectiveCamera(74, host.clientWidth / host.clientHeight, 0.08, 180);
    camera.position.set(1.5, 1.62, 1.5);
    const renderer = new THREE.WebGLRenderer({
      antialias: false,
      powerPreference: 'high-performance',
    });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 1.35));
    renderer.setSize(host.clientWidth, host.clientHeight);
    renderer.domElement.style.touchAction = 'none';
    renderer.domElement.style.cursor = 'crosshair';
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 0.82;
    host.appendChild(renderer.domElement);
    let textures: THREE.CanvasTexture[] = [];
    const modelTextures = new Set<THREE.Texture>();
    const decorRoot = new THREE.Group();
    decorRoot.name = 'humrooms-asset-props';
    scene.add(decorRoot);
    const modelTemplates = new Map<string, THREE.Object3D>();
    let proceduralProps: THREE.Group | undefined;
    let currentLayout: ReturnType<typeof createBackroomsLayout> | undefined;
    let disposed = false;

    const ambient = new THREE.HemisphereLight('#fff1bb', '#29271d', 1.15);
    scene.add(ambient);
    const flashlight = new THREE.SpotLight('#fff8dc', 34, 16, Math.PI / 7, 0.48, 1.4);
    flashlight.position.copy(camera.position);
    flashlight.target.position.set(0, 0, -6);
    camera.add(flashlight, flashlight.target);
    scene.add(camera);

    const itemRoot = new THREE.Group();
    scene.add(itemRoot);
    const enemy = new THREE.Group();
    const monster = createBackroomsMonster(seed);
    textures = monster.textures;
    enemy.add(monster.group);
    enemy.position.set(SIZE - 2.5, 0, SIZE - 2.5);
    scene.add(enemy);

    let maze: boolean[][] = [];
    let yaw = Math.PI;
    let pitch = 0;
    let last = performance.now();
    let flashlightOn = true;
    let staminaNow = 100;
    let batteryNow = 100;
    let sanityNow = 100;
    let collected = 0;
    let tick = 0;
    let enemyHeading = 0;
    let enemyMoveSpeed = 0;
    let enemyChaseState: EnemyChaseState = {
      x: SIZE - 2.5,
      z: SIZE - 2.5,
      nextStep: null,
      targetCell: '',
      pathElapsed: 0,
      heading: 0,
    };
    let loadedMonster: LoadedMonsterModel | null = null;
    let hazmatTemplate: THREE.Group | null = null;
    let lamps: THREE.PointLight[] = [];
    const keys = new Set<string>();
    const collectibles: Array<{ mesh: THREE.Mesh; cell: Cell }> = [];
    const remotePlayers = new Map<string, RemoteAvatar>();
    const enemyTarget = new THREE.Vector3(SIZE - 2.5, 0, SIZE - 2.5);
    let streamElapsed = 0;
    let hudElapsed = 0;
    let totalSharedItems = 0;
    let lastRemoteState: BackroomsPublicState | undefined;
    let lastAppliedPropState: BackroomsPublicState | undefined;
    let deathReported = false;
    const collides = (x: number, z: number) => {
      const radius = 0.2;
      for (const [cx, cz] of [
        [x - radius, z - radius],
        [x + radius, z - radius],
        [x - radius, z + radius],
        [x + radius, z + radius],
      ] as Array<[number, number]>) {
        const gx = Math.floor(cx),
          gz = Math.floor(cz);
        if (gx < 0 || gz < 0 || gx >= SIZE || gz >= SIZE || !maze[gz]?.[gx]) return true;
      }
      return false;
    };
    const placeDownloadedProps = () => {
      if (!currentLayout || modelTemplates.size === 0) return;
      decorRoot.clear();
      const modelsByType: Record<BackroomsSetPiece['type'], string[]> = {
        desk: ['HR_Prop_Desk', 'HR_Prop_Office_Chair', 'HR_Prop_CRT_TV_Cart'],
        shelf: ['HR_Prop_Lockers', 'HR_Prop_Filing_Cabinet'],
        cabinet: ['HR_Prop_Filing_Cabinet', 'HR_Prop_Lockers'],
        column: ['HR_Prop_Potted_Plant', 'HR_Prop_Office_Chair'],
        generator: ['HR_Prop_Vending_Machine', 'HR_Prop_CRT_TV_Cart', 'HR_Prop_Desk'],
      };
      currentLayout.setPieces.forEach((piece, index) => {
        const choices = modelsByType[piece.type];
        const name = choices[(index + seed) % choices.length]!;
        const template = modelTemplates.get(name);
        if (!template) return;
        const prop = template.clone(true);
        prop.name = `humrooms-${name}-${index}`;
        prop.position.set(piece.x + 0.5, 0, piece.z + 0.5);
        prop.rotation.y = piece.rotation;
        prop.scale.setScalar(name === 'HR_Prop_Potted_Plant' ? 0.68 : 0.8);
        decorRoot.add(prop);
      });
      if (proceduralProps) proceduralProps.visible = false;
    };
    const generate = (s: number) => {
      itemRoot.clear();
      collectibles.length = 0;
      const layout = createBackroomsLayout(s);
      currentLayout = layout;
      maze = layout.maze;
      const environment = buildBackroomsEnvironment(scene, layout, s);
      lamps = environment.lights;
      proceduralProps = environment.proceduralProps;
      if (modelTemplates.size > 0) placeDownloadedProps();
      textures.push(...environment.textures);
      const sharedItems = createBackroomsItems(s, maze);
      for (let z = 0; z < SIZE; z++)
        for (let x = 0; x < SIZE; x++) {
          if (!maze[z]![x]) continue;
          if (sharedItems.some((item) => item.x === x && item.z === z)) {
            const gem = new THREE.Mesh(
              new THREE.OctahedronGeometry(0.19),
              new THREE.MeshStandardMaterial({
                color: '#70ffe2',
                emissive: '#21a990',
                emissiveIntensity: 2.1,
                metalness: 0.5,
                roughness: 0.25,
              }),
            );
            gem.position.set(x + 0.5, 0.65, z + 0.5);
            itemRoot.add(gem);
            collectibles.push({ mesh: gem, cell: { x, z } });
          }
        }
      // A fixed exit sits at the far end of the generated maze.
      const gate = new THREE.Group();
      const gateMetal = new THREE.MeshStandardMaterial({
        color: '#262a28',
        metalness: 0.68,
        roughness: 0.4,
      });
      const gateDoor = new THREE.MeshStandardMaterial({
        color: '#463e2d',
        metalness: 0.2,
        roughness: 0.8,
      });
      const gateGlow = new THREE.MeshStandardMaterial({
        color: '#ff442e',
        emissive: '#d41c0c',
        emissiveIntensity: 2,
      });
      const frame = new THREE.Mesh(new THREE.BoxGeometry(0.18, 2.8, 2.5), gateMetal);
      const leftPost = new THREE.Mesh(new THREE.BoxGeometry(0.22, 3, 0.22), gateMetal);
      const rightPost = leftPost.clone();
      leftPost.position.z = -1.12;
      rightPost.position.z = 1.12;
      const lintel = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.24, 2.5), gateMetal);
      lintel.position.y = 2.92;
      const door = new THREE.Mesh(new THREE.BoxGeometry(0.08, 2.65, 2.12), gateDoor);
      door.position.x = 0.06;
      const warningLamp = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.12, 1.85), gateGlow);
      warningLamp.position.set(-0.16, 2.69, 0);
      const doorSlats = new THREE.Group();
      for (let z = -0.78; z <= 0.8; z += 0.32) {
        const slat = new THREE.Mesh(new THREE.BoxGeometry(0.025, 2.2, 0.025), gateMetal);
        slat.position.set(-0.01, 1.3, z);
        doorSlats.add(slat);
      }
      const exitSign = new THREE.Mesh(
        new THREE.BoxGeometry(0.15, 0.24, 0.9),
        new THREE.MeshStandardMaterial({
          color: '#c8d5a1',
          emissive: '#7a9d51',
          emissiveIntensity: 1.4,
        }),
      );
      exitSign.position.set(0, 3.16, 0);
      gate.add(frame, leftPost, rightPost, lintel, door, warningLamp, doorSlats, exitSign);
      gate.position.set(SIZE - 1.5, 0, SIZE - 1.5);
      gate.rotation.y = Math.PI / 2;
      scene.add(gate);
      const initialPlayer = multiplayerRef.current?.state.players.find(
        (player) => player.id === multiplayerRef.current?.currentPlayerId,
      );
      camera.position.set(initialPlayer?.x ?? 1.5, 1.62, initialPlayer?.z ?? 1.5);
      const enemyStart = multiplayerRef.current?.state.enemy ??
        Array.from({ length: SIZE * SIZE }, (_, n) => ({ x: n % SIZE, z: Math.floor(n / SIZE) }))
          .filter(({ x, z }) => maze[z]?.[x] && x > SIZE - 5 && z > SIZE - 5)
          .sort((a, b) => b.x + b.z - (a.x + a.z))[0] ?? { x: SIZE - 2, z: SIZE - 2 };
      enemy.position.set(enemyStart.x + 0.5, 0, enemyStart.z + 0.5);
      enemyTarget.copy(enemy.position);
      enemyHeading = Math.atan2(
        camera.position.x - enemy.position.x,
        camera.position.z - enemy.position.z,
      );
      enemy.rotation.y = enemyHeading;
      enemyChaseState = {
        x: enemy.position.x,
        z: enemy.position.z,
        nextStep: null,
        targetCell: '',
        pathElapsed: 0,
        heading: enemyHeading,
      };
      const openStartDirection = [
        { dx: 0, dz: -1, yaw: 0 },
        { dx: 1, dz: 0, yaw: -Math.PI / 2 },
        { dx: 0, dz: 1, yaw: Math.PI },
        { dx: -1, dz: 0, yaw: Math.PI / 2 },
      ].find(({ dx, dz }) => maze[1 + dz]?.[1 + dx]);
      yaw = initialPlayer?.yaw ?? openStartDirection?.yaw ?? 0;
      pitch = 0;
      collected = 0;
      totalSharedItems = sharedItems.length;
      staminaNow = 100;
      batteryNow = 100;
      sanityNow = 100;
      setItems(
        multiplayerRef.current ? totalSharedItems - multiplayerRef.current.state.items.length : 0,
      );
      setTotalItems(totalSharedItems);
      setBattery(100);
      setStamina(100);
      setSanity(100);
      setObjective(
        `Tohum ${s.toString(16).toUpperCase()} · ${collectibles.length} sinyal parçasını topla`,
      );
    };
    generate(seed);

    const assetFiles = [
      'HR_Prop_Desk',
      'HR_Prop_Office_Chair',
      'HR_Prop_Filing_Cabinet',
      'HR_Prop_Vending_Machine',
      'HR_Prop_Potted_Plant',
      'HR_Prop_Lockers',
      'HR_Prop_CRT_TV_Cart',
    ];
    const loader = new GLTFLoader();
    void Promise.all(
      assetFiles.map(
        async (name) => [name, await loader.loadAsync(`/models/humrooms/${name}.glb`)] as const,
      ),
    )
      .then((models) => {
        for (const [name, gltf] of models) {
          if (disposed) {
            gltf.scene.traverse((object) => {
              if (object instanceof THREE.Mesh) {
                object.geometry.dispose();
                const materials = Array.isArray(object.material)
                  ? object.material
                  : [object.material];
                materials.forEach((material) => material.dispose());
              }
            });
            continue;
          }
          gltf.scene.traverse((object) => {
            if (object.name.includes('_COL') || object.name.includes('_LOD1')) {
              object.visible = false;
              return;
            }
            if (object instanceof THREE.Mesh) {
              object.castShadow = true;
              object.receiveShadow = true;
              const materials = Array.isArray(object.material)
                ? object.material
                : [object.material];
              materials.forEach((material) => {
                const standard = material as THREE.MeshStandardMaterial;
                for (const texture of [
                  standard.map,
                  standard.emissiveMap,
                  standard.metalnessMap,
                  standard.roughnessMap,
                  standard.normalMap,
                  standard.aoMap,
                ])
                  if (texture) modelTextures.add(texture);
              });
            }
          });
          modelTemplates.set(name, gltf.scene);
        }
        if (!disposed) placeDownloadedProps();
      })
      .catch(() => {
        // Keep the generated furniture as a fallback if the asset download fails.
      });

    void loadBackroomsMonsterModel(seed, modelTextures)
      .then((loaded) => {
        if (disposed) {
          loaded.mixer?.stopAllAction();
          disposeObject3DResources(loaded.root);
          return;
        }
        loadedMonster = loaded;
        monster.group.visible = false;
        enemy.add(loaded.root);
      })
      .catch(() => {
        // Keep the procedural monster visible if the downloaded GLB fails to load.
      });

    void loadBackroomsHazmatTemplate(modelTextures)
      .then((template) => {
        if (disposed) {
          disposeObject3DResources(template);
          return;
        }
        hazmatTemplate = template;
        for (const avatar of remotePlayers.values()) {
          if (!avatar.hazmatRig) {
            const rig = instantiateHazmatAvatar(template);
            avatar.hazmatRig = rig;
            avatar.group.add(rig.root);
            avatar.proceduralBody.visible = false;
          }
        }
      })
      .catch(() => {
        // Keep the procedural teammate meshes visible if the Hazmat model fails to load.
      });

    const setPaused = (paused: boolean) => {
      if (paused && gameStateRef.current !== 'playing') return;
      if (!paused && gameStateRef.current !== 'paused') return;
      gameStateRef.current = paused ? 'paused' : 'playing';
      setGameState(gameStateRef.current);
      if (paused) {
        keys.clear();
        touchStickRef.current = { x: 0, y: 0 };
        touchStickPointerRef.current = null;
        touchSprintRef.current = false;
        touchLookPointerRef.current = null;
        touchLookDeltaRef.current = { x: 0, y: 0 };
        document.exitPointerLock?.();
      } else if (!isMobileControlsRef.current) startRef.current?.();
      multiplayerRef.current?.onSendStream({ type: 'PAUSE', paused });
    };
    pauseRef.current = setPaused;
    flashlightToggleRef.current = () => {
      if (gameStateRef.current === 'playing' && batteryNow > 0) flashlightOn = !flashlightOn;
    };
    const keyDown = (e: KeyboardEvent) => {
      if (e.code === 'Escape') {
        e.preventDefault();
        if (gameStateRef.current === 'playing') pauseRef.current?.(true);
        else if (gameStateRef.current === 'paused') pauseRef.current?.(false);
        return;
      }
      if (
        [
          'KeyW',
          'KeyA',
          'KeyS',
          'KeyD',
          'ArrowUp',
          'ArrowDown',
          'ArrowLeft',
          'ArrowRight',
          'ShiftLeft',
          'ShiftRight',
          'Space',
        ].includes(e.code)
      )
        e.preventDefault();
      if (gameStateRef.current !== 'playing') return;
      keys.add(e.code);
      if (e.code === 'KeyF') flashlightToggleRef.current?.();
    };
    const keyUp = (e: KeyboardEvent) => keys.delete(e.code);
    const windowBlur = () => {
      keys.clear();
    };
    let previousPointer = { x: 0, y: 0 };
    let pointerKnown = false;
    const pointerEnter = (e: PointerEvent) => {
      if (isMobileControlsRef.current || e.pointerType === 'touch') return;
      previousPointer = { x: e.clientX, y: e.clientY };
      pointerKnown = true;
    };
    const pointerLeave = () => {
      pointerKnown = false;
    };
    const pointerDownCanvas = (e: PointerEvent) => {
      if (isMobileControlsRef.current || e.pointerType === 'touch') return;
      if (gameStateRef.current !== 'playing') return;
      if (document.pointerLockElement !== renderer.domElement) {
        startRef.current?.();
      }
    };
    const pointerMove = (e: PointerEvent) => {
      if (gameStateRef.current !== 'playing') return;
      if (isMobileControlsRef.current || e.pointerType === 'touch') return;
      let dx = 0,
        dy = 0;
      if (document.pointerLockElement === renderer.domElement) {
        dx = e.movementX;
        dy = e.movementY;
      } else if (pointerKnown) {
        dx = e.clientX - previousPointer.x;
        dy = e.clientY - previousPointer.y;
        previousPointer = { x: e.clientX, y: e.clientY };
      } else {
        previousPointer = { x: e.clientX, y: e.clientY };
        pointerKnown = true;
        return;
      }
      yaw -= dx * 0.0022;
      pitch = THREE.MathUtils.clamp(pitch - dy * 0.0022, -1.15, 1.15);
    };
    const handlePointerLockChange = () => {
      const locked = document.pointerLockElement === renderer.domElement;
      setIsPointerLocked(locked);
      renderer.domElement.style.cursor = locked ? 'none' : 'crosshair';
    };
    window.addEventListener('keydown', keyDown);
    window.addEventListener('keyup', keyUp);
    window.addEventListener('blur', windowBlur);
    document.addEventListener('pointerlockchange', handlePointerLockChange);
    renderer.domElement.addEventListener('pointerdown', pointerDownCanvas);
    renderer.domElement.addEventListener('pointerenter', pointerEnter);
    renderer.domElement.addEventListener('pointermove', pointerMove);
    renderer.domElement.addEventListener('pointerleave', pointerLeave);
    startRef.current = () => {
      if (isMobileControlsRef.current) return;
      try {
        void Promise.resolve(renderer.domElement.requestPointerLock?.()).catch(() => {});
      } catch {
        // Pointer lock is optional; mouse-look remains available.
      }
    };
    const resize = () => {
      camera.aspect = host.clientWidth / host.clientHeight;
      camera.updateProjectionMatrix();
      renderer.setSize(host.clientWidth, host.clientHeight);
    };
    window.addEventListener('resize', resize);

    const applyRemoteState = (state: BackroomsPublicState) => {
      lastRemoteState = state;
      const present = new Set(
        state.players
          .filter((player) => player.id !== multiplayerRef.current?.currentPlayerId)
          .map((player) => player.id),
      );
      for (const [id, avatar] of remotePlayers)
        if (!present.has(id)) {
          scene.remove(avatar.group);
          remotePlayers.delete(id);
        }
      for (const player of state.players) {
        if (player.id === multiplayerRef.current?.currentPlayerId) continue;
        let avatar = remotePlayers.get(player.id);
        if (!avatar) {
          const group = new THREE.Group();
          const proceduralBody = new THREE.Group();
          const color = new THREE.Color().setHSL(
            (Array.from(player.id).reduce((n, c) => n + c.charCodeAt(0), 0) % 360) / 360,
            0.65,
            0.58,
          );
          const jacket = new THREE.Mesh(
            new THREE.CapsuleGeometry(0.2, 0.48, 4, 7),
            new THREE.MeshStandardMaterial({ color, roughness: 0.84 }),
          );
          jacket.position.y = 0.74;
          proceduralBody.add(jacket);
          const head = new THREE.Mesh(
            new THREE.SphereGeometry(0.14, 10, 8),
            new THREE.MeshStandardMaterial({ color: '#b99071', roughness: 0.9 }),
          );
          head.position.set(0, 1.15, -0.025);
          proceduralBody.add(head);
          const limbMaterial = new THREE.MeshStandardMaterial({ color, roughness: 0.9 });
          for (const side of [-1, 1]) {
            const arm = new THREE.Mesh(new THREE.CapsuleGeometry(0.065, 0.38, 3, 5), limbMaterial);
            arm.position.set(side * 0.23, 0.76, -0.02);
            arm.rotation.z = side * -0.12;
            proceduralBody.add(arm);
            const leg = new THREE.Mesh(
              new THREE.CapsuleGeometry(0.075, 0.36, 3, 5),
              new THREE.MeshStandardMaterial({ color: '#332f29', roughness: 0.95 }),
            );
            leg.position.set(side * 0.09, 0.27, 0);
            proceduralBody.add(leg);
          }
          group.add(proceduralBody);
          let hazmatRig: HazmatRigController | undefined;
          if (hazmatTemplate) {
            hazmatRig = instantiateHazmatAvatar(hazmatTemplate);
            group.add(hazmatRig.root);
            proceduralBody.visible = false;
          }
          const nameCanvas = document.createElement('canvas');
          nameCanvas.width = 320;
          nameCanvas.height = 72;
          const nameContext = nameCanvas.getContext('2d');
          if (nameContext) {
            nameContext.fillStyle = 'rgba(8, 9, 8, .72)';
            nameContext.roundRect(4, 4, 312, 64, 18);
            nameContext.fill();
            nameContext.strokeStyle = `#${color.getHexString()}`;
            nameContext.lineWidth = 3;
            nameContext.stroke();
            nameContext.font = 'bold 32px Arial';
            nameContext.textAlign = 'center';
            nameContext.textBaseline = 'middle';
            nameContext.fillStyle = '#f4e7bd';
            nameContext.fillText(player.nickname, 160, 37, 290);
          }
          const nameTexture = new THREE.CanvasTexture(nameCanvas);
          nameTexture.colorSpace = THREE.SRGBColorSpace;
          textures.push(nameTexture);
          const label = new THREE.Sprite(
            new THREE.SpriteMaterial({ map: nameTexture, transparent: true, depthWrite: false }),
          );
          label.position.y = 1.98;
          label.scale.set(1.1, 0.25, 1);
          group.add(label);
          const flashlightBody = new THREE.Mesh(
            new THREE.CylinderGeometry(0.035, 0.055, 0.27, 8),
            new THREE.MeshStandardMaterial({ color: '#17191a', metalness: 0.62, roughness: 0.4 }),
          );
          flashlightBody.position.set(0.28, 1.02, -0.16);
          flashlightBody.rotation.x = -Math.PI / 2;
          group.add(flashlightBody);
          const beam = new THREE.SpotLight('#dce8ff', 12, 14, Math.PI / 8, 0.65, 1.2);
          beam.position.set(0.28, 1.04, -0.22);
          const beamTarget = new THREE.Object3D();
          beamTarget.position.set(0.28, 0.96, -6);
          group.add(beamTarget);
          beam.target = beamTarget;
          group.add(beam);
          scene.add(group);
          avatar = {
            group,
            proceduralBody,
            hazmatRig,
            target: new THREE.Vector3(player.x, 0, player.z),
            yaw: player.yaw,
            stridePhase: 0,
            flashlight: beam,
          };
          group.position.copy(avatar.target);
          group.rotation.y = avatar.yaw;
          remotePlayers.set(player.id, avatar);
        }
        avatar.group.visible = player.status === 'playing';
        avatar.target.set(player.x, 0, player.z);
        avatar.yaw = player.yaw;
        avatar.flashlight.visible = player.flashlightOn && player.battery > 0;
      }
      enemyTarget.set(state.enemy.x + 0.5, 0, state.enemy.z + 0.5);
      const remaining = new Set(state.items.map(({ x, z }) => `${x},${z}`));
      for (const item of [...collectibles])
        if (!remaining.has(`${item.cell.x},${item.cell.z}`)) {
          itemRoot.remove(item.mesh);
          collectibles.splice(collectibles.indexOf(item), 1);
        }
      const total = totalSharedItems || Math.max(collectibles.length, state.items.length);
      setItems(Math.max(0, total - state.items.length));
      setTotalItems(total);
      setObjective(
        state.exitOpen
          ? 'Çıkış açıldı · kırmızı kapıya ulaş'
          : `${state.items.length} sinyal parçası kaldı`,
      );
      if (state.finished) {
        const nextEndState: GameState = state.players.some(
          (player) =>
            player.id === multiplayerRef.current?.currentPlayerId && player.status === 'escaped',
        )
          ? 'won'
          : 'caught';
        gameStateRef.current = nextEndState;
        setGameState(nextEndState);
        document.exitPointerLock?.();
      }
      const self = state.players.find(
        (player) => player.id === multiplayerRef.current?.currentPlayerId,
      );
      if (self) {
        sanityNow = self.sanity;
        if (self.status === 'playing' && !state.finished) {
          if (Math.hypot(camera.position.x - self.x, camera.position.z - self.z) > 2.2) {
            camera.position.x = self.x;
            camera.position.z = self.z;
          }
          if (self.paused && gameStateRef.current === 'playing') pauseRef.current?.(true);
          else if (!self.paused && gameStateRef.current === 'paused') pauseRef.current?.(false);
        } else if (!state.finished) {
          const nextWatchState: GameState = self.status === 'escaped' ? 'escaped' : 'caught';
          if (gameStateRef.current !== nextWatchState) {
            gameStateRef.current = nextWatchState;
            setGameState(nextWatchState);
            document.exitPointerLock?.();
          }
        }
      }
    };
    if (multiplayerRef.current) {
      lastAppliedPropState = multiplayerRef.current.state;
      applyRemoteState(multiplayerRef.current.state);
    }
    const unsubscribe = multiplayerRef.current?.onSubscribeStream((message) => {
      if (message.gameId === 'backrooms') {
        const payload = message.payload as BackroomsPublicState;
        if (payload.players && payload.enemy && payload.items) applyRemoteState(payload);
      }
    });

    const animate = (now: number) => {
      const dt = Math.min((now - last) / 1000, 0.04);
      last = now;
      tick += dt;
      lamps.forEach((lamp, i) => {
        lamp.intensity =
          6.2 +
          Math.sin(tick * (8 + (i % 4)) + i) * 0.75 +
          (Math.sin(tick * (27 + i)) > 0.996 ? -4 : 0);
      });
      if (multiplayerRef.current && multiplayerRef.current.state !== lastAppliedPropState) {
        lastAppliedPropState = multiplayerRef.current.state;
        applyRemoteState(multiplayerRef.current.state);
      }
      if (gameStateRef.current === 'playing') {
        const lookDelta = touchLookDeltaRef.current;
        yaw =
          THREE.MathUtils.euclideanModulo(yaw - lookDelta.x * 0.004 + Math.PI, Math.PI * 2) -
          Math.PI;
        pitch = THREE.MathUtils.clamp(pitch - lookDelta.y * 0.004, -1.15, 1.15);
        lookDelta.x = 0;
        lookDelta.y = 0;
        camera.rotation.order = 'YXZ';
        camera.rotation.set(pitch, yaw, 0);
        const forward = new THREE.Vector3(-Math.sin(yaw), 0, -Math.cos(yaw));
        const right = new THREE.Vector3(Math.cos(yaw), 0, -Math.sin(yaw));
        const direction = new THREE.Vector3();
        if (keys.has('KeyW') || keys.has('ArrowUp')) direction.add(forward);
        if (keys.has('KeyS') || keys.has('ArrowDown')) direction.sub(forward);
        if (keys.has('KeyD') || keys.has('ArrowRight')) direction.add(right);
        if (keys.has('KeyA') || keys.has('ArrowLeft')) direction.sub(right);
        direction.addScaledVector(forward, -touchStickRef.current.y);
        direction.addScaledVector(right, touchStickRef.current.x);
        const sprinting =
          (keys.has('ShiftLeft') || keys.has('ShiftRight') || touchSprintRef.current) &&
          staminaNow > 0 &&
          direction.lengthSq() > 0;
        if (direction.lengthSq()) {
          direction.normalize().multiplyScalar((sprinting ? 4.4 : 2.75) * dt);
          const nx = camera.position.x + direction.x,
            nz = camera.position.z + direction.z;
          if (!collides(nx, camera.position.z)) camera.position.x = nx;
          if (!collides(camera.position.x, nz)) camera.position.z = nz;
        }
        staminaNow = THREE.MathUtils.clamp(staminaNow + (sprinting ? -29 : 16) * dt, 0, 100);
        if (flashlightOn && batteryNow > 0) batteryNow = Math.max(0, batteryNow - dt * 0.62);
        if (batteryNow <= 0) flashlightOn = false;
        flashlight.intensity = flashlightOn ? 34 : 0;
        const chase = !multiplayerRef.current;
        if (chase) {
          const chaseResult = stepSoloEnemyChase({
            maze,
            enemy: enemyChaseState,
            playerX: camera.position.x,
            playerZ: camera.position.z,
            flashlightOn,
            dt,
          });
          enemyChaseState = chaseResult.enemy;
          enemy.position.set(enemyChaseState.x, 0, enemyChaseState.z);
          enemyHeading = enemyChaseState.heading;
          enemyMoveSpeed = dt > 0 ? chaseResult.movedDistance / dt : 0;
          sanityNow = Math.max(
            0,
            sanityNow - dt * Math.max(0, (8 - chaseResult.distanceToPlayer) * 0.9),
          );
        }
        const distEnemy = Math.hypot(
          camera.position.x - enemy.position.x,
          camera.position.z - enemy.position.z,
        );
        collectibles.forEach(({ mesh }) => {
          mesh.rotation.y += dt * 1.5;
          mesh.position.y = 0.64 + Math.sin(tick * 2 + mesh.position.x) * 0.08;
        });
        for (const item of [...collectibles])
          if (
            Math.hypot(
              camera.position.x - item.mesh.position.x,
              camera.position.z - item.mesh.position.z,
            ) < 0.78
          ) {
            itemRoot.remove(item.mesh);
            collectibles.splice(collectibles.indexOf(item), 1);
            collected++;
            setItems(collected);
            if (collectibles.length === 0) setObjective('Çıkış açıldı · kırmızı kapıya ulaş');
            else setObjective(`${collectibles.length} sinyal parçası kaldı`);
          }
        if (collected === 0 && collectibles.length === 0)
          setObjective('Çıkış açıldı · kırmızı kapıya ulaş');
        if (multiplayerRef.current) {
          streamElapsed += dt;
          if (streamElapsed >= 0.05) {
            streamElapsed = 0;
            const normalizedYaw =
              THREE.MathUtils.euclideanModulo(yaw + Math.PI, Math.PI * 2) - Math.PI;
            multiplayerRef.current.onSendStream({
              type: 'SYNC',
              x: camera.position.x,
              z: camera.position.z,
              yaw: normalizedYaw,
              battery: batteryNow,
              stamina: staminaNow,
              flashlightOn,
            });
          }
        } else if (
          collectibles.length === 0 &&
          camera.position.distanceTo(new THREE.Vector3(SIZE - 1.5, 1.5, SIZE - 1.5)) < 1.7
        ) {
          gameStateRef.current = 'won';
          setGameState('won');
          document.exitPointerLock?.();
        }
        if (distEnemy < 0.62 || sanityNow <= 0) {
          gameStateRef.current = 'caught';
          setGameState('caught');
          document.exitPointerLock?.();
          if (multiplayerRef.current && !deathReported) {
            deathReported = true;
            multiplayerRef.current.onSendStream({ type: 'DIE' });
          }
        }
        hudElapsed += dt;
        if (hudElapsed >= 0.2) {
          hudElapsed = 0;
          setBattery(Math.round(batteryNow));
          setStamina(Math.round(staminaNow));
          setSanity(Math.round(sanityNow));
        }
      }
      const smoothing = 1 - Math.exp(-14 * dt);
      for (const avatar of remotePlayers.values()) {
        const prevAx = avatar.group.position.x;
        const prevAz = avatar.group.position.z;
        avatar.group.position.lerp(avatar.target, smoothing);
        const stepSpeed =
          dt > 0
            ? Math.hypot(avatar.group.position.x - prevAx, avatar.group.position.z - prevAz) / dt
            : 0;
        if (avatar.hazmatRig) {
          if (stepSpeed > 0.1) {
            avatar.stridePhase += dt * (4.5 + Math.min(stepSpeed, 4.5) * 1.9);
            avatar.hazmatRig.animate(avatar.stridePhase, Math.min(1, stepSpeed / 2.75));
          } else {
            avatar.hazmatRig.animate(avatar.stridePhase, 0);
          }
        }
        const turn =
          THREE.MathUtils.euclideanModulo(
            avatar.yaw - avatar.group.rotation.y + Math.PI,
            Math.PI * 2,
          ) - Math.PI;
        avatar.group.rotation.y += turn * smoothing;
      }
      if (multiplayerRef.current) {
        const prevEx = enemy.position.x;
        const prevEz = enemy.position.z;
        enemy.position.lerp(enemyTarget, 1 - Math.exp(-10 * dt));
        const moveDx = enemy.position.x - prevEx;
        const moveDz = enemy.position.z - prevEz;
        const moved = Math.hypot(moveDx, moveDz);
        enemyMoveSpeed = dt > 0 ? moved / dt : 0;
        if (moved > 0.002) {
          enemyHeading = Math.atan2(moveDx, moveDz);
        } else {
          enemyHeading = Math.atan2(
            camera.position.x - enemy.position.x,
            camera.position.z - enemy.position.z,
          );
        }
      }
      const enemyTurn =
        THREE.MathUtils.euclideanModulo(enemyHeading - enemy.rotation.y + Math.PI, Math.PI * 2) -
        Math.PI;
      enemy.rotation.y += enemyTurn * (1 - Math.exp(-10 * dt));
      if (loadedMonster?.mixer) {
        const animScale =
          gameStateRef.current === 'paused'
            ? 0
            : THREE.MathUtils.clamp(enemyMoveSpeed / 2.1, 0.55, 1.85);
        loadedMonster.mixer.update(dt * animScale);
      } else {
        monster.animate(tick);
      }
      if (
        multiplayerRef.current &&
        (gameStateRef.current === 'caught' || gameStateRef.current === 'escaped')
      ) {
        const latestState = lastRemoteState ?? multiplayerRef.current.state;
        const target =
          latestState.players.find((player) => player.status === 'playing') ??
          latestState.players.find((player) => player.status === 'escaped');
        if (target) {
          const remoteAvatar = remotePlayers.get(target.id);
          const tx = remoteAvatar ? remoteAvatar.group.position.x : target.x;
          const tz = remoteAvatar ? remoteAvatar.group.position.z : target.z;
          const tyaw = remoteAvatar ? remoteAvatar.group.rotation.y : target.yaw;
          const behindX = Math.sin(tyaw) * 1.8;
          const behindZ = Math.cos(tyaw) * 1.8;
          camera.position.set(tx + behindX, 1.62, tz + behindZ);
          camera.lookAt(tx, 1.2, tz);
        }
      }
      renderer.render(scene, camera);
      frame = requestAnimationFrame(animate);
    };
    let frame = requestAnimationFrame(animate);
    return () => {
      disposed = true;
      cancelAnimationFrame(frame);
      window.removeEventListener('keydown', keyDown);
      window.removeEventListener('keyup', keyUp);
      window.removeEventListener('blur', windowBlur);
      document.removeEventListener('pointerlockchange', handlePointerLockChange);
      renderer.domElement.removeEventListener('pointerdown', pointerDownCanvas);
      renderer.domElement.removeEventListener('pointerenter', pointerEnter);
      renderer.domElement.removeEventListener('pointermove', pointerMove);
      renderer.domElement.removeEventListener('pointerleave', pointerLeave);
      window.removeEventListener('resize', resize);
      unsubscribe?.();
      renderer.dispose();
      renderer.domElement.remove();
      loadedMonster?.mixer?.stopAllAction();
      if (hazmatTemplate) {
        disposeObject3DResources(hazmatTemplate);
      }
      scene.traverse((obj) => {
        if (obj instanceof THREE.Mesh) {
          obj.geometry.dispose();
          const materials = Array.isArray(obj.material) ? obj.material : [obj.material];
          materials.forEach((m) => m.dispose());
        }
      });
      textures.forEach((texture) => texture.dispose());
      modelTextures.forEach((texture) => texture.dispose());
      lamps.forEach((lamp) => scene.remove(lamp));
      pauseRef.current = null;
      flashlightToggleRef.current = null;
      touchStickPointerRef.current = null;
      touchLookPointerRef.current = null;
      touchSprintRef.current = false;
      startRef.current = null;
    };
  }, [seed]);

  const begin = () => {
    gameStateRef.current = 'playing';
    setGameState('playing');
    startRef.current?.();
  };
  const togglePause = () => pauseRef.current?.(gameState === 'playing');
  const reset = () => {
    document.exitPointerLock?.();
    window.location.reload();
  };
  const toggleFullscreen = async () => {
    const host = hostRef.current;
    if (!host) return;
    try {
      if (document.fullscreenElement === host) await document.exitFullscreen();
      else await host.requestFullscreen({ navigationUI: 'hide' });
    } catch {
      setIsFullscreen(document.fullscreenElement === host);
    }
  };
  return (
    <div
      className={`relative w-full touch-none overflow-hidden bg-[#b6a76a] ${
        multiplayer && !isFullscreen
          ? 'h-[78dvh] min-h-[460px] rounded-2xl border border-amber-100/15 sm:h-[82dvh]'
          : 'h-[100dvh] min-h-[100dvh] sm:min-h-[540px]'
      }`}
      ref={hostRef}
    >
      <div className="pointer-events-none absolute inset-0 z-10 bg-[radial-gradient(ellipse_at_center,transparent_25%,rgba(10,9,4,.52)_100%)]" />
      {isMobileControls && (
        <div
          className="absolute inset-0 z-[15] touch-none"
          onPointerDown={startTouchLook}
          onPointerMove={moveTouchLook}
          onPointerUp={endTouchLook}
          onPointerCancel={endTouchLook}
          onLostPointerCapture={endTouchLook}
          aria-label="Etrafa bakmak için sürükle"
        />
      )}
      <div className="pointer-events-none absolute inset-x-0 top-0 z-20 flex items-start justify-between gap-2 p-3 pt-[max(0.75rem,env(safe-area-inset-top))] sm:px-8 sm:pt-7">
        <div>
          <div className="font-mono text-[10px] font-bold uppercase tracking-[.35em] text-amber-100/65">
            SEVİYE 0 · SONSUZ OFİS
          </div>
          <div className="mt-1 max-w-[54vw] text-xs font-black tracking-wide text-amber-50 sm:max-w-none sm:text-sm sm:tracking-widest">
            {objective}
          </div>
        </div>
        <div className="pointer-events-auto flex shrink-0 items-start gap-1.5 sm:gap-2">
          <Stat label="SİNYAL" value={`${items}/${totalItems}`} color="text-cyan-200" />
          <Stat label="PİL" value={`${battery}%`} color="text-amber-200" />
          {(!multiplayer || multiplayer.state.players.length <= 1) &&
            (gameState === 'playing' || gameState === 'paused') && (
              <button
                type="button"
                onClick={togglePause}
                className="inline-flex min-h-11 min-w-11 items-center justify-center rounded-xl border border-white/15 bg-black/50 px-2.5 py-2 text-[10px] font-black tracking-wider text-white/85 backdrop-blur hover:bg-black/75 sm:px-3"
                aria-label={gameState === 'playing' ? 'Oyunu duraklat' : 'Oyuna devam et'}
              >
                <span aria-hidden="true">{gameState === 'playing' ? 'Ⅱ' : '▶'}</span>
                <span className="ml-1 hidden sm:inline">
                  {gameState === 'playing' ? 'DURAKLAT' : 'DEVAM ET'}
                </span>
              </button>
            )}
          {canFullscreen ? (
            <button
              type="button"
              onClick={() => void toggleFullscreen()}
              className="inline-flex min-h-11 min-w-11 items-center justify-center rounded-xl border border-white/15 bg-black/50 px-2.5 py-2 text-[10px] font-black tracking-wider text-white/85 backdrop-blur hover:bg-black/75 sm:px-3"
              aria-label={isFullscreen ? 'Tam ekrandan çık' : 'Tam ekrana geç'}
            >
              <span className="sm:hidden" aria-hidden="true">
                {isFullscreen ? '⤢' : '⛶'}
              </span>
              <span className="hidden sm:inline">{isFullscreen ? '⤢ ÇIK' : '⛶ TAM EKRAN'}</span>
            </button>
          ) : null}
        </div>
      </div>
      <div
        className={`pointer-events-none absolute left-4 z-20 w-40 space-y-2 sm:left-8 sm:w-44 ${
          isMobileControls
            ? 'bottom-[calc(9.25rem+env(safe-area-inset-bottom))]'
            : 'bottom-5 sm:bottom-7'
        }`}
      >
        <Meter label="DAYANIKLILIK" value={stamina} color="bg-emerald-400" />
        <Meter label="AKIL SAĞLIĞI" value={sanity} color="bg-fuchsia-400" />
      </div>
      {!isMobileControls && (
        <>
          <div className="pointer-events-none absolute bottom-5 right-5 z-20 rounded-xl border border-white/10 bg-black/45 px-3 py-2 font-mono text-[10px] leading-5 text-white/65 backdrop-blur sm:bottom-7 sm:right-8">
            <span className="text-white/90">W A S D</span> yürü ·{' '}
            <span className="text-white/90">SHIFT</span> koş
            <br />
            <span className="text-white/90">F</span> fener ·{' '}
            <span className="text-white/90">FARE</span> bak ·{' '}
            <span className="text-white/90">ESC</span> duraklat
          </div>
          {gameState === 'playing' && !isPointerLocked && (
            <div className="pointer-events-none absolute bottom-5 left-1/2 z-20 -translate-x-1/2 rounded-full border border-amber-200/25 bg-black/55 px-3.5 py-1.5 font-mono text-[10px] font-bold tracking-wider text-amber-100/85 backdrop-blur">
              360° FARE KONTROLÜ İÇİN EKRANA TIKLA
            </div>
          )}
        </>
      )}
      <div className="pointer-events-none absolute left-1/2 top-1/2 z-20 h-1 w-1 -translate-x-1/2 -translate-y-1/2 rounded-full bg-white/90 shadow-[0_0_8px_white]" />
      {isMobileControls && gameState === 'playing' && (
        <>
          <div
            className="absolute bottom-[max(1.25rem,env(safe-area-inset-bottom))] left-5 z-30 flex h-28 w-28 touch-none items-center justify-center rounded-full border border-white/25 bg-black/35 shadow-lg shadow-black/30 backdrop-blur-sm"
            onPointerDown={(event) => {
              event.preventDefault();
              touchStickPointerRef.current = event.pointerId;
              event.currentTarget.setPointerCapture(event.pointerId);
              updateTouchStick(event);
            }}
            onPointerMove={updateTouchStick}
            onPointerUp={endTouchStick}
            onPointerCancel={endTouchStick}
            onLostPointerCapture={endTouchStick}
            onContextMenu={(event) => event.preventDefault()}
            aria-label="Hareket joysticki"
          >
            <div
              ref={touchThumbRef}
              className="pointer-events-none h-12 w-12 rounded-full border border-white/45 bg-amber-100/50 shadow-md shadow-black/40"
            />
          </div>
          <button
            type="button"
            onPointerDown={(event) => {
              event.preventDefault();
              touchSprintRef.current = true;
              event.currentTarget.setPointerCapture(event.pointerId);
            }}
            onPointerUp={() => {
              touchSprintRef.current = false;
            }}
            onPointerCancel={() => {
              touchSprintRef.current = false;
            }}
            onLostPointerCapture={() => {
              touchSprintRef.current = false;
            }}
            onContextMenu={(event) => event.preventDefault()}
            className="absolute bottom-[max(2rem,env(safe-area-inset-bottom))] right-24 z-30 min-h-14 min-w-14 touch-none select-none rounded-full border border-white/20 bg-black/55 px-4 py-4 text-[10px] font-black tracking-widest text-white shadow-lg backdrop-blur active:bg-amber-100/25"
            aria-label="Koş"
          >
            KOŞ
          </button>
          <button
            type="button"
            onClick={() => flashlightToggleRef.current?.()}
            className="absolute bottom-[max(2rem,env(safe-area-inset-bottom))] right-5 z-30 min-h-14 min-w-14 select-none rounded-full border border-amber-100/25 bg-black/55 px-4 py-4 text-[10px] font-black tracking-widest text-amber-100 shadow-lg backdrop-blur active:bg-amber-100/25"
            aria-label="Feneri aç veya kapat"
          >
            FENER
          </button>
          <div className="pointer-events-none absolute bottom-[max(0.5rem,env(safe-area-inset-bottom))] left-1/2 z-20 -translate-x-1/2 whitespace-nowrap rounded-full bg-black/35 px-3 py-1 font-mono text-[8px] font-bold tracking-wider text-white/70 sm:hidden">
            JOYSTICK İLE YÜRÜ · SAĞA SÜRÜKLE VE BAK
          </div>
        </>
      )}
      {gameState === 'intro' && (
        <Overlay
          eyebrow="PARTİ KUTUSU SUNAR"
          title="SON KAT"
          copy="Bu koridorların sonu yok. Anahtar sinyal parçalarını bul, çıkış kapısını aç ve seni izleyen şeyden kaç."
          action="İÇERİ GİR"
          onAction={begin}
        >
          <ControlModePicker
            mode={controlMode}
            detectedMode={detectedControlMode}
            onSelect={selectControlMode}
          />
          <p className="mt-5 text-xs text-white/45">
            Her koşuda değişen harita · Kulaklık önerilir
          </p>
        </Overlay>
      )}
      {gameState === 'paused' && (
        <Overlay
          eyebrow="OYUN DURAKLATILDI"
          title="DURAKLADI"
          copy="Hazır olduğunda devam et. Çok oyunculu oyunda sen dururken canavar seni hedef almaz."
          action="DEVAM ET"
          onAction={() => pauseRef.current?.(false)}
        >
          <p className="mt-5 text-xs text-white/45">
            {isMobileControls
              ? 'Devam ettiğinde joystick ve dokunmatik bakış aktif olur.'
              : 'ESC tuşuyla da devam edebilir, ekrana tıklayarak fareyi kilitleyebilirsin.'}
          </p>
          <ControlModePicker
            mode={controlMode}
            detectedMode={detectedControlMode}
            onSelect={selectControlMode}
          />
        </Overlay>
      )}
      {gameState === 'won' && (
        <Overlay
          eyebrow="SİNYAL KURTARILDI"
          title="DIŞARIDASIN"
          copy={
            multiplayer ? 'Takımınla birlikte bu koridordan çıktın.' : 'Koridorlar sustu. Şimdilik.'
          }
          action={multiplayer ? (multiplayer.isHost ? 'LOBİYE DÖN' : undefined) : 'YENİ BİR TOHUM'}
          onAction={
            multiplayer
              ? multiplayer.isHost
                ? () => {
                    void multiplayer.onReturnToLobby();
                  }
                : undefined
              : reset
          }
        />
      )}
      {gameState === 'escaped' && multiplayer && (
        <div className="pointer-events-none absolute left-1/2 top-24 z-30 -translate-x-1/2 border border-emerald-300/35 bg-black/65 px-4 py-2 text-center font-mono text-[10px] font-bold tracking-widest text-emerald-100 backdrop-blur">
          ÇIKIŞA ULAŞTIN · TAKIM ARKADAŞLARINI İZLİYORSUN
        </div>
      )}
      {gameState === 'caught' &&
      multiplayer &&
      multiplayer.state.players.some((player) => player.status === 'playing') &&
      !multiplayer.state.finished ? (
        <div className="pointer-events-none absolute left-1/2 top-24 z-30 -translate-x-1/2 border border-sky-300/25 bg-black/60 px-4 py-2 text-center font-mono text-[10px] font-bold tracking-widest text-sky-100 backdrop-blur">
          İZLEYİCİ MODU · TAKIM ARKADAŞINI İZLİYORSUN
        </div>
      ) : gameState === 'caught' ? (
        <Overlay
          eyebrow={multiplayer ? 'İZLEYİCİ MODU' : 'SİNYAL KESİLDİ'}
          title="SENİ BULDU"
          copy={
            multiplayer
              ? 'Takımın oyunu tamamladı. Koridorlardan şimdilik çıktın.'
              : 'Işık söndü. Koridorlar seni geri aldı.'
          }
          action={multiplayer ? (multiplayer.isHost ? 'LOBİYE DÖN' : undefined) : 'TEKRAR DENE'}
          onAction={
            multiplayer
              ? multiplayer.isHost
                ? () => {
                    void multiplayer.onReturnToLobby();
                  }
                : undefined
              : reset
          }
        />
      ) : null}
    </div>
  );
}

function Stat({ label, value, color }: { label: string; value: string; color: string }) {
  return (
    <div className="min-w-16 rounded-xl border border-white/10 bg-black/45 px-3 py-2 text-right backdrop-blur">
      <div className="text-[9px] font-bold tracking-[.18em] text-white/45">{label}</div>
      <div className={`font-mono text-sm font-bold ${color}`}>{value}</div>
    </div>
  );
}

function ControlModePicker({
  mode,
  detectedMode,
  onSelect,
}: {
  mode: BackroomsControlMode;
  detectedMode: BackroomsControlMode;
  onSelect: (mode: BackroomsControlMode) => void;
}) {
  return (
    <div className="mt-6">
      <div className="mb-2 flex items-center justify-between font-mono text-[9px] font-bold tracking-[.22em] text-white/50">
        <span>KONTROL MODU</span>
        <span className="text-amber-200/80">
          OTOMATİK: {detectedMode === 'mobile' ? 'MOBİL' : 'PC'}
        </span>
      </div>
      <div className="grid grid-cols-2 gap-2">
        <button
          type="button"
          onClick={() => onSelect('pc')}
          aria-pressed={mode === 'pc'}
          className={`min-h-14 border px-3 py-3 text-left transition ${mode === 'pc' ? 'border-amber-100/70 bg-amber-100/15 text-amber-50' : 'border-white/10 bg-black/20 text-white/55 hover:border-white/25'}`}
        >
          <span className="block text-xs font-black">PC (KLAVYE + FARE)</span>
          <span className="mt-1 block text-[10px] leading-4 opacity-75">
            WASD yürü · Fareyle bak · F fener
          </span>
        </button>
        <button
          type="button"
          onClick={() => onSelect('mobile')}
          aria-pressed={mode === 'mobile'}
          className={`min-h-14 border px-3 py-3 text-left transition ${mode === 'mobile' ? 'border-amber-100/70 bg-amber-100/15 text-amber-50' : 'border-white/10 bg-black/20 text-white/55 hover:border-white/25'}`}
        >
          <span className="block text-xs font-black">MOBİL (JOYSTICK)</span>
          <span className="mt-1 block text-[10px] leading-4 opacity-75">
            Sol joystick · Sağa sürükle bak
          </span>
        </button>
      </div>
    </div>
  );
}

function Meter({ label, value, color }: { label: string; value: number; color: string }) {
  return (
    <div>
      <div className="mb-1 flex justify-between font-mono text-[9px] font-bold tracking-widest text-white/55">
        <span>{label}</span>
        <span>{value}%</span>
      </div>
      <div className="h-1 overflow-hidden rounded-full bg-black/50">
        <div className={`h-full ${color} transition-[width]`} style={{ width: `${value}%` }} />
      </div>
    </div>
  );
}
function Overlay({
  eyebrow,
  title,
  copy,
  action,
  onAction,
  children,
}: {
  eyebrow: string;
  title: string;
  copy: string;
  action?: string;
  onAction?: () => void;
  children?: React.ReactNode;
}) {
  return (
    <div className="absolute inset-0 z-40 flex items-center justify-center bg-[#080a08]/65 p-5 backdrop-blur-[3px]">
      <section className="w-full max-w-xl border border-amber-100/15 bg-[#11120f]/90 p-7 shadow-2xl shadow-black/60 sm:p-10">
        <div className="mb-4 font-mono text-[10px] font-bold tracking-[.35em] text-amber-300">
          {eyebrow}
        </div>
        <h1 className="text-5xl font-black tracking-[-.07em] text-[#efe6b2] sm:text-7xl">
          {title}
        </h1>
        <p className="mt-5 max-w-md text-sm leading-7 text-white/65">{copy}</p>
        {children}
        {action && onAction ? (
          <button
            onClick={onAction}
            className="mt-7 w-full bg-[#ddd083] px-6 py-4 text-xs font-black tracking-[.2em] text-[#17170f] transition hover:bg-white"
          >
            {action} <span aria-hidden="true">↗</span>
          </button>
        ) : (
          <p className="mt-7 border border-white/10 bg-black/35 px-4 py-3 text-center font-mono text-[11px] font-bold tracking-wider text-amber-200/80">
            Oda kurucusu lobiye dönene kadar bekle...
          </p>
        )}
        <div className="mt-4 text-center font-mono text-[9px] tracking-[.15em] text-white/30">
          DİKKAT ET · IŞIK HER ZAMAN GÜVENLİK DEĞİLDİR
        </div>
      </section>
    </div>
  );
}
