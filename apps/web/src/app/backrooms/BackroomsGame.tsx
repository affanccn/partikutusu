'use client';

import { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import {
  BACKROOMS_MAP_SIZE,
  createBackroomsItems,
  createBackroomsMaze,
  type BackroomsPublicState,
  type GameStreamPayload,
} from '@parti/shared';

const SIZE = BACKROOMS_MAP_SIZE;
type Cell = { x: number; z: number };
type GameState = 'intro' | 'playing' | 'won' | 'caught';
type RemoteAvatar = {
  group: THREE.Group;
  target: THREE.Vector3;
  yaw: number;
  flashlight: THREE.SpotLight;
};

export interface BackroomsMultiplayerProps {
  state: BackroomsPublicState;
  currentPlayerId: string;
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
  const [gameState, setGameState] = useState<GameState>(multiplayer ? 'playing' : 'intro');
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [seed] = useState(
    () => multiplayer?.state.seed ?? (Math.floor(Math.random() * 0xffffff) || 1),
  );
  const [items, setItems] = useState(0);
  const [totalItems, setTotalItems] = useState(0);
  const [battery, setBattery] = useState(100);
  const [stamina, setStamina] = useState(100);
  const [sanity, setSanity] = useState(100);
  const [objective, setObjective] = useState('');
  const gameStateRef = useRef<GameState>(multiplayer ? 'playing' : 'intro');
  const multiplayerRef = useRef(multiplayer);
  multiplayerRef.current = multiplayer;
  const startRef = useRef<(() => void) | null>(null);

  useEffect(() => {
    gameStateRef.current = gameState;
  }, [gameState]);

  useEffect(() => {
    const updateFullscreen = () => setIsFullscreen(document.fullscreenElement === hostRef.current);
    document.addEventListener('fullscreenchange', updateFullscreen);
    return () => document.removeEventListener('fullscreenchange', updateFullscreen);
  }, []);

  useEffect(() => {
    const host = hostRef.current;
    if (!host) return;
    const scene = new THREE.Scene();
    scene.background = new THREE.Color('#b6a76a');
    scene.fog = new THREE.FogExp2('#b6a76a', 0.045);
    const camera = new THREE.PerspectiveCamera(74, host.clientWidth / host.clientHeight, 0.08, 90);
    camera.position.set(1.5, 1.62, 1.5);
    const renderer = new THREE.WebGLRenderer({
      antialias: false,
      powerPreference: 'high-performance',
    });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 1.35));
    renderer.setSize(host.clientWidth, host.clientHeight);
    renderer.domElement.style.touchAction = 'none';
    renderer.domElement.style.cursor = 'none';
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 0.82;
    host.appendChild(renderer.domElement);

    const textures: THREE.CanvasTexture[] = [];
    const wallpaperCanvas = document.createElement('canvas');
    wallpaperCanvas.width = 128;
    wallpaperCanvas.height = 128;
    const wallpaperContext = wallpaperCanvas.getContext('2d');
    if (wallpaperContext) {
      wallpaperContext.fillStyle = '#c8bc69';
      wallpaperContext.fillRect(0, 0, 128, 128);
      for (let x = 0; x < 128; x += 16) {
        wallpaperContext.fillStyle = x % 32 === 0 ? 'rgba(111,96,41,.12)' : 'rgba(255,240,163,.12)';
        wallpaperContext.fillRect(x, 0, 2, 128);
      }
      for (let i = 0; i < 380; i++) {
        const x = (i * 47) % 128;
        const y = (i * 73) % 128;
        wallpaperContext.fillStyle = i % 2 ? 'rgba(92,77,33,.10)' : 'rgba(255,245,190,.12)';
        wallpaperContext.fillRect(x, y, 1 + (i % 3), 1);
      }
    }
    const wallpaperTexture = new THREE.CanvasTexture(wallpaperCanvas);
    wallpaperTexture.wrapS = THREE.RepeatWrapping;
    wallpaperTexture.wrapT = THREE.RepeatWrapping;
    wallpaperTexture.repeat.set(1, 3);
    wallpaperTexture.colorSpace = THREE.SRGBColorSpace;
    textures.push(wallpaperTexture);

    const carpetCanvas = document.createElement('canvas');
    carpetCanvas.width = 128;
    carpetCanvas.height = 128;
    const carpetContext = carpetCanvas.getContext('2d');
    if (carpetContext) {
      carpetContext.fillStyle = '#777044';
      carpetContext.fillRect(0, 0, 128, 128);
      for (let i = 0; i < 1800; i++) {
        const x = (i * 37) % 128;
        const y = (i * 61) % 128;
        carpetContext.fillStyle = i % 3 ? 'rgba(207,193,115,.17)' : 'rgba(35,32,20,.14)';
        carpetContext.fillRect(x, y, 1, 1);
      }
    }
    const carpetTexture = new THREE.CanvasTexture(carpetCanvas);
    carpetTexture.wrapS = THREE.RepeatWrapping;
    carpetTexture.wrapT = THREE.RepeatWrapping;
    carpetTexture.repeat.set(SIZE / 2, SIZE / 2);
    carpetTexture.colorSpace = THREE.SRGBColorSpace;
    textures.push(carpetTexture);

    const ambient = new THREE.HemisphereLight('#fff1bb', '#34311c', 1.7);
    scene.add(ambient);
    const ceilingLight = new THREE.PointLight('#fff4b5', 11, 9, 1.8);
    ceilingLight.position.set(2.5, 3.35, 2.5);
    scene.add(ceilingLight);
    const flashlight = new THREE.SpotLight('#fff8dc', 34, 16, Math.PI / 7, 0.48, 1.4);
    flashlight.position.copy(camera.position);
    flashlight.target.position.set(0, 0, -6);
    camera.add(flashlight, flashlight.target);
    scene.add(camera);

    const floorMat = new THREE.MeshStandardMaterial({ map: carpetTexture, roughness: 1 });
    const wallMat = new THREE.MeshStandardMaterial({ map: wallpaperTexture, roughness: 0.92 });
    const trimMat = new THREE.MeshStandardMaterial({ color: '#a89a45', roughness: 0.9 });
    const floor = new THREE.Mesh(new THREE.PlaneGeometry(SIZE, SIZE), floorMat);
    floor.rotation.x = -Math.PI / 2;
    floor.position.set(SIZE / 2, 0, SIZE / 2);
    floor.receiveShadow = true;
    scene.add(floor);
    const ceiling = new THREE.Mesh(
      new THREE.PlaneGeometry(SIZE, SIZE),
      new THREE.MeshStandardMaterial({ color: '#b5a954', roughness: 1 }),
    );
    ceiling.rotation.x = Math.PI / 2;
    ceiling.position.set(SIZE / 2, 3.5, SIZE / 2);
    scene.add(ceiling);
    const wallGeo = new THREE.BoxGeometry(1, 3.5, 1);
    const trimGeo = new THREE.BoxGeometry(1, 0.12, 1);
    const trimLineGeo = new THREE.BoxGeometry(1, 0.025, 1);
    const mazeRoot = new THREE.Group();
    scene.add(mazeRoot);
    const itemRoot = new THREE.Group();
    scene.add(itemRoot);
    const enemy = new THREE.Group();
    const creature = new THREE.Group();
    const hideMat = new THREE.MeshStandardMaterial({ color: '#171614', roughness: 0.98 });
    const boneMat = new THREE.MeshStandardMaterial({ color: '#706d58', roughness: 0.86 });
    const eyeMat = new THREE.MeshBasicMaterial({ color: '#ff281b' });
    const torso = new THREE.Mesh(new THREE.CapsuleGeometry(0.31, 0.76, 5, 8), hideMat);
    torso.position.y = 1.08;
    torso.scale.set(1, 1, 0.76);
    creature.add(torso);
    const mantle = new THREE.Mesh(new THREE.ConeGeometry(0.56, 1.08, 7, 1), hideMat);
    mantle.position.set(0, 0.66, -0.04);
    mantle.rotation.x = Math.PI;
    creature.add(mantle);
    const skull = new THREE.Mesh(new THREE.IcosahedronGeometry(0.29, 1), boneMat);
    skull.position.set(0, 1.82, 0.08);
    skull.scale.set(0.76, 1.22, 0.72);
    creature.add(skull);
    const jaw = new THREE.Mesh(new THREE.ConeGeometry(0.14, 0.3, 5), boneMat);
    jaw.position.set(0, 1.55, 0.2);
    jaw.rotation.x = -Math.PI / 2;
    creature.add(jaw);
    for (const side of [-1, 1]) {
      const eye = new THREE.Mesh(new THREE.SphereGeometry(0.045, 8, 6), eyeMat);
      eye.position.set(side * 0.105, 1.86, 0.29);
      creature.add(eye);
      const arm = new THREE.Mesh(new THREE.CapsuleGeometry(0.095, 0.77, 3, 5), hideMat);
      arm.position.set(side * 0.42, 0.98, 0.05);
      arm.rotation.z = side * -0.31;
      creature.add(arm);
      const claw = new THREE.Mesh(new THREE.ConeGeometry(0.11, 0.34, 5), boneMat);
      claw.position.set(side * 0.54, 0.43, 0.14);
      claw.rotation.x = Math.PI;
      creature.add(claw);
      const leg = new THREE.Mesh(new THREE.CapsuleGeometry(0.13, 0.56, 3, 5), hideMat);
      leg.position.set(side * 0.15, 0.31, 0);
      creature.add(leg);
    }
    enemy.add(creature);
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
    const keys = new Set<string>();
    const collectibles: Array<{ mesh: THREE.Mesh; cell: Cell }> = [];
    const remotePlayers = new Map<string, RemoteAvatar>();
    const enemyTarget = new THREE.Vector3(SIZE - 2.5, 0, SIZE - 2.5);
    let streamElapsed = 0;
    let hudElapsed = 0;
    let lastRemoteState: BackroomsPublicState | undefined;
    let deathReported = false;
    const lamps: THREE.PointLight[] = [];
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
    const generate = (s: number) => {
      mazeRoot.clear();
      itemRoot.clear();
      collectibles.length = 0;
      lamps.length = 0;
      maze = createBackroomsMaze(s);
      const sharedItems = createBackroomsItems(s, maze);
      const wallCount = maze.flat().filter((walkable) => !walkable).length;
      const wallInstances = new THREE.InstancedMesh(wallGeo, wallMat, wallCount);
      const trimInstances = new THREE.InstancedMesh(trimGeo, trimMat, wallCount);
      const trimLineInstances = new THREE.InstancedMesh(trimLineGeo, wallMat, wallCount);
      const instanceTransform = new THREE.Object3D();
      let wallIndex = 0;
      wallInstances.castShadow = true;
      wallInstances.receiveShadow = true;
      for (let z = 0; z < SIZE; z++)
        for (let x = 0; x < SIZE; x++) {
          if (!maze[z]![x]) {
            instanceTransform.position.set(x + 0.5, 1.75, z + 0.5);
            instanceTransform.updateMatrix();
            wallInstances.setMatrixAt(wallIndex, instanceTransform.matrix);
            instanceTransform.position.y = 0.09;
            instanceTransform.updateMatrix();
            trimInstances.setMatrixAt(wallIndex, instanceTransform.matrix);
            instanceTransform.position.y = 0.16;
            instanceTransform.updateMatrix();
            trimLineInstances.setMatrixAt(wallIndex, instanceTransform.matrix);
            wallIndex++;
            continue;
          }
          // Buzzing fluorescent panels interrupt the darkness along the corridors.
          if ((x * 7 + z * 11 + s) % 9 === 0) {
            const lamp = new THREE.PointLight('#fff1a0', 4.5, 5, 1.7);
            lamp.position.set(x + 0.5, 3.25, z + 0.5);
            scene.add(lamp);
            lamps.push(lamp);
            const panel = new THREE.Mesh(
              new THREE.BoxGeometry(0.72, 0.035, 0.34),
              new THREE.MeshBasicMaterial({ color: '#fff1b0' }),
            );
            panel.position.copy(lamp.position);
            mazeRoot.add(panel);
          }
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
      wallInstances.instanceMatrix.needsUpdate = true;
      trimInstances.instanceMatrix.needsUpdate = true;
      trimLineInstances.instanceMatrix.needsUpdate = true;
      mazeRoot.add(wallInstances, trimInstances, trimLineInstances);
      // A fixed exit sits at the far end of the generated maze.
      const gate = new THREE.Group();
      const frame = new THREE.Mesh(
        new THREE.BoxGeometry(0.12, 2.7, 2.15),
        new THREE.MeshStandardMaterial({ color: '#24241d', metalness: 0.55, roughness: 0.45 }),
      );
      const glow = new THREE.Mesh(
        new THREE.PlaneGeometry(0.06, 2.2),
        new THREE.MeshBasicMaterial({ color: '#ff4026' }),
      );
      glow.position.set(-0.08, 1.4, 0);
      gate.add(frame, glow);
      gate.position.set(SIZE - 1.5, 0, SIZE - 1.5);
      gate.rotation.y = Math.PI / 2;
      mazeRoot.add(gate);
      const initialPlayer = multiplayerRef.current?.state.players.find(
        (player) => player.id === multiplayerRef.current?.currentPlayerId,
      );
      camera.position.set(initialPlayer?.x ?? 1.5, 1.62, initialPlayer?.z ?? 1.5);
      const enemyStart = Array.from({ length: SIZE * SIZE }, (_, n) => ({
        x: n % SIZE,
        z: Math.floor(n / SIZE),
      }))
        .filter(({ x, z }) => maze[z]?.[x] && x > SIZE - 5 && z > SIZE - 5)
        .sort((a, b) => b.x + b.z - (a.x + a.z))[0] ?? { x: SIZE - 2, z: SIZE - 2 };
      enemy.position.set(enemyStart.x + 0.5, 0, enemyStart.z + 0.5);
      const openStartDirection = [
        { dx: 0, dz: -1, yaw: 0 },
        { dx: 1, dz: 0, yaw: -Math.PI / 2 },
        { dx: 0, dz: 1, yaw: Math.PI },
        { dx: -1, dz: 0, yaw: Math.PI / 2 },
      ].find(({ dx, dz }) => maze[1 + dz]?.[1 + dx]);
      yaw = initialPlayer?.yaw ?? openStartDirection?.yaw ?? 0;
      pitch = 0;
      collected = 0;
      staminaNow = 100;
      batteryNow = 100;
      sanityNow = 100;
      setItems(
        multiplayerRef.current ? sharedItems.length - multiplayerRef.current.state.items.length : 0,
      );
      setTotalItems(sharedItems.length);
      setBattery(100);
      setStamina(100);
      setSanity(100);
      setObjective(
        `Tohum ${s.toString(16).toUpperCase()} · ${collectibles.length} sinyal parçasını topla`,
      );
    };
    generate(seed);

    const keyDown = (e: KeyboardEvent) => {
      if (['KeyW', 'KeyA', 'KeyS', 'KeyD', 'ShiftLeft', 'ShiftRight', 'Space'].includes(e.code))
        e.preventDefault();
      keys.add(e.code);
      if (e.code === 'KeyF' && gameStateRef.current === 'playing' && batteryNow > 0)
        flashlightOn = !flashlightOn;
    };
    const keyUp = (e: KeyboardEvent) => keys.delete(e.code);
    let previousPointer = { x: 0, y: 0 };
    let pointerKnown = false;
    const pointerEnter = (e: PointerEvent) => {
      previousPointer = { x: e.clientX, y: e.clientY };
      pointerKnown = true;
    };
    const pointerLeave = () => {
      pointerKnown = false;
    };
    const pointerMove = (e: PointerEvent) => {
      if (gameStateRef.current !== 'playing') return;
      let dx = 0,
        dy = 0;
      if (document.pointerLockElement === renderer.domElement) {
        dx = e.movementX;
        dy = e.movementY;
      } else if (pointerKnown) {
        dx = e.clientX - previousPointer.x;
        dy = e.clientY - previousPointer.y;
        previousPointer = { x: e.clientX, y: e.clientY };
      } else return;
      yaw -= dx * 0.0022;
      pitch = THREE.MathUtils.clamp(pitch - dy * 0.0022, -1.15, 1.15);
    };
    window.addEventListener('keydown', keyDown);
    window.addEventListener('keyup', keyUp);
    renderer.domElement.addEventListener('pointerenter', pointerEnter);
    renderer.domElement.addEventListener('pointermove', pointerMove);
    renderer.domElement.addEventListener('pointerleave', pointerLeave);
    startRef.current = () => {
      try {
        void Promise.resolve(renderer.domElement.requestPointerLock?.()).catch(() => {});
      } catch {
        // Pointer lock is optional; drag-to-look remains available.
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
          group.add(jacket);
          const head = new THREE.Mesh(
            new THREE.SphereGeometry(0.14, 10, 8),
            new THREE.MeshStandardMaterial({ color: '#b99071', roughness: 0.9 }),
          );
          head.position.set(0, 1.15, -0.025);
          group.add(head);
          const limbMaterial = new THREE.MeshStandardMaterial({ color, roughness: 0.9 });
          for (const side of [-1, 1]) {
            const arm = new THREE.Mesh(new THREE.CapsuleGeometry(0.065, 0.38, 3, 5), limbMaterial);
            arm.position.set(side * 0.23, 0.76, -0.02);
            arm.rotation.z = side * -0.12;
            group.add(arm);
            const leg = new THREE.Mesh(
              new THREE.CapsuleGeometry(0.075, 0.36, 3, 5),
              new THREE.MeshStandardMaterial({ color: '#332f29', roughness: 0.95 }),
            );
            leg.position.set(side * 0.09, 0.27, 0);
            group.add(leg);
          }
          const nameCanvas = document.createElement('canvas');
          nameCanvas.width = 320;
          nameCanvas.height = 72;
          const nameContext = nameCanvas.getContext('2d');
          if (nameContext) {
            nameContext.fillStyle = 'rgba(8, 9, 8, .72)';
            nameContext.roundRect(4, 4, 312, 64, 18);
            nameContext.fill();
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
          label.position.y = 1.55;
          label.scale.set(1.1, 0.25, 1);
          group.add(label);
          const flashlightBody = new THREE.Mesh(
            new THREE.CylinderGeometry(0.035, 0.055, 0.27, 8),
            new THREE.MeshStandardMaterial({ color: '#17191a', metalness: 0.62, roughness: 0.4 }),
          );
          flashlightBody.position.set(0.27, 0.76, -0.13);
          flashlightBody.rotation.x = -Math.PI / 2;
          group.add(flashlightBody);
          const beam = new THREE.SpotLight('#dce8ff', 12, 14, Math.PI / 8, 0.65, 1.2);
          beam.position.set(0.27, 0.78, -0.2);
          const beamTarget = new THREE.Object3D();
          beamTarget.position.set(0.27, 0.7, -6);
          group.add(beamTarget);
          beam.target = beamTarget;
          group.add(beam);
          scene.add(group);
          avatar = {
            group,
            target: new THREE.Vector3(player.x, 0, player.z),
            yaw: player.yaw,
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
      const total = createBackroomsItems(state.seed).length;
      setItems(total - state.items.length);
      setTotalItems(total);
      setObjective(
        state.exitOpen
          ? 'Çıkış açıldı · kırmızı kapıya ulaş'
          : `${state.items.length} sinyal parçası kaldı`,
      );
      if (state.finished) {
        setGameState(
          state.players.some(
            (player) =>
              player.id === multiplayerRef.current?.currentPlayerId && player.status === 'escaped',
          )
            ? 'won'
            : 'caught',
        );
        document.exitPointerLock?.();
      }
      const self = state.players.find(
        (player) => player.id === multiplayerRef.current?.currentPlayerId,
      );
      if (self && self.status !== 'playing' && !state.finished) setGameState('caught');
    };
    if (multiplayerRef.current) applyRemoteState(multiplayerRef.current.state);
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
      ceilingLight.intensity =
        10 + Math.sin(tick * 13) * 1.3 + (Math.sin(tick * 37) > 0.985 ? -6 : 0);
      lamps.forEach((lamp, i) => {
        lamp.intensity = 3.8 + Math.sin(tick * (9 + (i % 4)) + i) * 0.8;
      });
      if (gameStateRef.current === 'playing') {
        camera.rotation.order = 'YXZ';
        camera.rotation.set(pitch, yaw, 0);
        const forward = new THREE.Vector3(-Math.sin(yaw), 0, -Math.cos(yaw));
        const right = new THREE.Vector3(Math.cos(yaw), 0, -Math.sin(yaw));
        const direction = new THREE.Vector3();
        if (keys.has('KeyW') || keys.has('ArrowUp')) direction.add(forward);
        if (keys.has('KeyS') || keys.has('ArrowDown')) direction.sub(forward);
        if (keys.has('KeyD') || keys.has('ArrowRight')) direction.add(right);
        if (keys.has('KeyA') || keys.has('ArrowLeft')) direction.sub(right);
        const sprinting =
          (keys.has('ShiftLeft') || keys.has('ShiftRight')) &&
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
        if (flashlightOn && batteryNow > 0) batteryNow = Math.max(0, batteryNow - dt * 1.15);
        if (batteryNow <= 0) flashlightOn = false;
        flashlight.intensity = flashlightOn ? 34 : 0;
        const distEnemy = enemy.position.distanceTo(camera.position);
        const chase =
          !multiplayerRef.current && (distEnemy < 8 || (flashlightOn && distEnemy < 11));
        if (chase) {
          const from = { x: Math.floor(enemy.position.x), z: Math.floor(enemy.position.z) };
          const to = { x: Math.floor(camera.position.x), z: Math.floor(camera.position.z) };
          const queue: Cell[] = [from];
          const previous = new Map<string, Cell | null>([[`${from.x},${from.z}`, null]]);
          for (let qi = 0; qi < queue.length && !previous.has(`${to.x},${to.z}`); qi++) {
            const at = queue[qi]!;
            for (const [dx, dz] of [
              [1, 0],
              [-1, 0],
              [0, 1],
              [0, -1],
            ] as Array<[number, number]>) {
              const next = { x: at.x + dx, z: at.z + dz },
                id = `${next.x},${next.z}`;
              if (maze[next.z]?.[next.x] && !previous.has(id)) {
                previous.set(id, at);
                queue.push(next);
              }
            }
          }
          let step: Cell | undefined = previous.has(`${to.x},${to.z}`) ? to : undefined;
          while (step) {
            const parent = previous.get(`${step.x},${step.z}`);
            if (!parent) break;
            if (parent.x === from.x && parent.z === from.z) break;
            step = parent;
          }
          const target = step
            ? new THREE.Vector3(step.x + 0.5, 0, step.z + 0.5)
            : camera.position.clone();
          const toward = target.sub(enemy.position);
          toward.y = 0;
          if (toward.length() > 0.16) {
            toward.normalize().multiplyScalar(dt * (distEnemy < 4 ? 1.72 : 1.05));
            const ex = enemy.position.x + toward.x,
              ez = enemy.position.z + toward.z;
            if (!collides(ex, enemy.position.z)) enemy.position.x = ex;
            if (!collides(enemy.position.x, ez)) enemy.position.z = ez;
          }
          enemy.lookAt(camera.position.x, 0.8, camera.position.z);
          sanityNow = Math.max(0, sanityNow - dt * Math.max(0, (8 - distEnemy) * 0.9));
        } else sanityNow = Math.min(100, sanityNow + dt * 0.8);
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
          if (multiplayerRef.current.state !== lastRemoteState)
            applyRemoteState(multiplayerRef.current.state);
          if (streamElapsed >= 0.05) {
            streamElapsed = 0;
            multiplayerRef.current.onSendStream({
              type: 'SYNC',
              x: camera.position.x,
              z: camera.position.z,
              yaw,
              battery: batteryNow,
              stamina: staminaNow,
              flashlightOn,
            });
          }
        }
        if (
          collected > 0 &&
          collectibles.length === 0 &&
          camera.position.distanceTo(new THREE.Vector3(SIZE - 1.5, 1.5, SIZE - 1.5)) < 1.7
        ) {
          setGameState('won');
          document.exitPointerLock?.();
        }
        if (distEnemy < 0.62 || sanityNow <= 0) {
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
        avatar.group.position.lerp(avatar.target, smoothing);
        const turn =
          THREE.MathUtils.euclideanModulo(
            avatar.yaw - avatar.group.rotation.y + Math.PI,
            Math.PI * 2,
          ) - Math.PI;
        avatar.group.rotation.y += turn * smoothing;
      }
      enemy.position.lerp(enemyTarget, 1 - Math.exp(-10 * dt));
      creature.position.y = Math.sin(tick * 3.4) * 0.035;
      creature.rotation.z = Math.sin(tick * 2.1) * 0.018;
      enemy.lookAt(camera.position.x, 0.9, camera.position.z);
      if (multiplayerRef.current && gameStateRef.current === 'caught') {
        const target =
          multiplayerRef.current.state.players.find((player) => player.status === 'playing') ??
          multiplayerRef.current.state.players.find((player) => player.status === 'escaped');
        if (target) {
          const behindX = Math.sin(target.yaw) * 1.8;
          const behindZ = Math.cos(target.yaw) * 1.8;
          camera.position.set(target.x + behindX, 1.62, target.z + behindZ);
          camera.lookAt(target.x, 1.2, target.z);
        }
      }
      renderer.render(scene, camera);
      frame = requestAnimationFrame(animate);
    };
    let frame = requestAnimationFrame(animate);
    return () => {
      cancelAnimationFrame(frame);
      window.removeEventListener('keydown', keyDown);
      window.removeEventListener('keyup', keyUp);
      renderer.domElement.removeEventListener('pointerenter', pointerEnter);
      renderer.domElement.removeEventListener('pointermove', pointerMove);
      renderer.domElement.removeEventListener('pointerleave', pointerLeave);
      window.removeEventListener('resize', resize);
      unsubscribe?.();
      renderer.dispose();
      renderer.domElement.remove();
      scene.traverse((obj) => {
        if (obj instanceof THREE.Mesh) {
          obj.geometry.dispose();
          const materials = Array.isArray(obj.material) ? obj.material : [obj.material];
          materials.forEach((m) => m.dispose());
        }
      });
      textures.forEach((texture) => texture.dispose());
      lamps.forEach((lamp) => scene.remove(lamp));
    };
  }, [seed]);

  const begin = () => {
    setGameState('playing');
    startRef.current?.();
  };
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
      className="relative h-[100svh] min-h-[540px] w-full overflow-hidden bg-[#b6a76a]"
      ref={hostRef}
    >
      <div className="pointer-events-none absolute inset-0 z-10 bg-[radial-gradient(ellipse_at_center,transparent_25%,rgba(10,9,4,.52)_100%)]" />
      <div className="pointer-events-none absolute inset-x-0 top-0 z-20 flex items-start justify-between p-5 pt-20 sm:px-8 sm:pt-7">
        <div>
          <div className="font-mono text-[10px] font-bold uppercase tracking-[.35em] text-amber-100/65">
            SEVİYE 0 · SONSUZ OFİS
          </div>
          <div className="mt-1 text-sm font-black tracking-widest text-amber-50">{objective}</div>
        </div>
        <div className="pointer-events-auto flex items-start gap-2">
          <Stat label="SİNYAL" value={`${items}/${totalItems}`} color="text-cyan-200" />
          <Stat label="PİL" value={`${battery}%`} color="text-amber-200" />
          <button
            type="button"
            onClick={() => void toggleFullscreen()}
            className="rounded-xl border border-white/15 bg-black/50 px-3 py-2 text-[10px] font-black tracking-wider text-white/85 backdrop-blur hover:bg-black/75"
            aria-label={isFullscreen ? 'Tam ekrandan çık' : 'Tam ekrana geç'}
          >
            {isFullscreen ? '⤢ ÇIK' : '⛶ TAM EKRAN'}
          </button>
        </div>
      </div>
      <div className="pointer-events-none absolute bottom-5 left-5 z-20 w-44 space-y-2 sm:bottom-7 sm:left-8">
        <Meter label="DAYANIKLILIK" value={stamina} color="bg-emerald-400" />
        <Meter label="AKIL SAĞLIĞI" value={sanity} color="bg-fuchsia-400" />
      </div>
      <div className="pointer-events-none absolute bottom-5 right-5 z-20 rounded-xl border border-white/10 bg-black/45 px-3 py-2 font-mono text-[10px] leading-5 text-white/65 backdrop-blur sm:bottom-7 sm:right-8">
        <span className="text-white/90">W A S D</span> yürü ·{' '}
        <span className="text-white/90">SHIFT</span> koş
        <br />
        <span className="text-white/90">F</span> fener · fareyi hareket ettir, bak
      </div>
      <div className="pointer-events-none absolute left-1/2 top-1/2 z-20 h-1 w-1 -translate-x-1/2 -translate-y-1/2 rounded-full bg-white/90 shadow-[0_0_8px_white]" />
      {gameState === 'intro' && (
        <Overlay
          eyebrow="PARTİ KUTUSU SUNAR"
          title="SON KAT"
          copy="Bu koridorların sonu yok. Anahtar sinyal parçalarını bul, çıkış kapısını aç ve seni izleyen şeyden kaç."
          action="İÇERİ GİR"
          onAction={begin}
        >
          <p className="mt-5 text-xs text-white/45">
            Her koşuda değişen harita · Kulaklık önerilir
          </p>
        </Overlay>
      )}
      {gameState === 'won' && (
        <Overlay
          eyebrow="SİNYAL KURTARILDI"
          title="DIŞARIDASIN"
          copy={
            multiplayer ? 'Takımınla birlikte bu koridordan çıktın.' : 'Koridorlar sustu. Şimdilik.'
          }
          action={multiplayer ? 'LOBİYE DÖN' : 'YENİ BİR TOHUM'}
          onAction={
            multiplayer
              ? () => {
                  void multiplayer.onReturnToLobby();
                }
              : reset
          }
        />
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
          action={multiplayer ? 'LOBİYE DÖN' : 'TEKRAR DENE'}
          onAction={
            multiplayer
              ? () => {
                  void multiplayer.onReturnToLobby();
                }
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
  action: string;
  onAction: () => void;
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
        <button
          onClick={onAction}
          className="mt-7 w-full bg-[#ddd083] px-6 py-4 text-xs font-black tracking-[.2em] text-[#17170f] transition hover:bg-white"
        >
          {action} <span aria-hidden="true">↗</span>
        </button>
        <div className="mt-4 text-center font-mono text-[9px] tracking-[.15em] text-white/30">
          DİKKAT ET · IŞIK HER ZAMAN GÜVENLİK DEĞİLDİR
        </div>
      </section>
    </div>
  );
}
