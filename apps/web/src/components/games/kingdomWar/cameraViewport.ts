/**
 * Her ekran oranında (iPhone yatay, iPad, 16:9, 21:9 ultrawide) haritanın
 * kamera viewport'unu boşluk bırakmadan tamamen doldurmasını sağlayan alt zoom sınırı.
 * Bu değerin üstündeki her zoom'da: viewportW / zoom <= mapW ve viewportH / zoom <= mapH.
 */
export function computeCoverMinZoom(
  viewportW: number,
  viewportH: number,
  mapW: number,
  mapH: number,
  floorMinZoom: number,
): number {
  const safeW = Math.max(1, viewportW);
  const safeH = Math.max(1, viewportH);
  const safeMapW = Math.max(1, mapW);
  const safeMapH = Math.max(1, mapH);
  return Math.max(floorMinZoom, safeW / safeMapW, safeH / safeMapH);
}

export function clampZoomForViewport(
  zoom: number,
  viewportW: number,
  viewportH: number,
  mapW: number,
  mapH: number,
  floorMinZoom: number,
  maxZoom: number,
): number {
  const minZoom = computeCoverMinZoom(viewportW, viewportH, mapW, mapH, floorMinZoom);
  const effectiveMax = Math.max(minZoom, maxZoom);
  return Math.max(minZoom, Math.min(effectiveMax, zoom));
}
