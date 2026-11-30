type Point = { x: number; y: number; time: number };
type PanelEdge = { left: number; top: number; bottom: number };

function cross(a: Point, b: Point, c: Point) {
  return (b.x - a.x) * (c.y - a.y) - (b.y - a.y) * (c.x - a.x);
}

// Only defer a sibling switch when recent pointer travel is inside the triangle
// leading from its earlier position to the open panel's near edge.
export function isAimingAtPanel(
  history: Point[],
  edge: PanelEdge,
  now: number,
) {
  const recent = history.filter((point) => now - point.time < 300);
  const origin = recent[0];
  const current = recent[recent.length - 1];
  if (!origin || !current || current.x <= origin.x + 2 || current.x > edge.left)
    return false;

  const upper = { x: edge.left, y: edge.top - 12, time: now };
  const lower = { x: edge.left, y: edge.bottom + 12, time: now };
  const sides = [
    cross(origin, upper, current),
    cross(upper, lower, current),
    cross(lower, origin, current),
  ];
  return !(sides.some((side) => side < 0) && sides.some((side) => side > 0));
}
