export interface DebugInspectedObject {
  tag: string;
  type: string;
  atlasKey: string;
  frameName: string;
  frameCut: string;
  animKey: string | null;
  animPlaying: boolean;
  animFrame: string | null;
  x: number;
  y: number;
  depth: number;
  scale: string;
  displaySize: string;
  atlasSize: string;
  atlasFrameTotal: number;
}

export interface DebugSceneSnapshot {
  sceneKey: string;
  renderer: string;
  dpr: number;
  windowSize: string;
  scaleSize: string;
  canvasSize: string;
  cameraViewport: string;
  cameraScroll: string;
  cameraZoom: number;
  factionKey: string;
  atlasUrl: string;
  worldUrl: string;
  tapWorld: { x: number; y: number } | null;
  hitObjects: DebugInspectedObject[];
}

export interface DebugConsoleEntry {
  id: number;
  level: 'error' | 'warn';
  time: string;
  message: string;
}

export function isKingdomWarDebugEnabled(): boolean {
  if (typeof window === 'undefined') return false;
  try {
    const params = new URLSearchParams(window.location.search);
    return params.get('debug') === '1' || params.get('debug') === 'true';
  } catch {
    return false;
  }
}
