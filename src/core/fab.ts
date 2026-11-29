export interface FabPoint {
  x: number;
  y: number;
}

/**
 * Keep the floating button fully inside the viewport.
 * When the viewport is smaller than the button plus margins, the top-left
 * margin wins so the button remains reachable.
 */
export function clampFabPosition(
  x: number,
  y: number,
  viewportWidth: number,
  viewportHeight: number,
  size = 64,
  margin = 8,
): FabPoint {
  const maxX = Math.max(margin, viewportWidth - size - margin);
  const maxY = Math.max(margin, viewportHeight - size - margin);
  return {
    x: Math.min(Math.max(margin, Math.round(x)), maxX),
    y: Math.min(Math.max(margin, Math.round(y)), maxY),
  };
}
