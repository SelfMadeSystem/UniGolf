import { mod } from './mathUtils';
import { Vector2 } from './vec';

/**
 * Clips a line segment to specified bounds.
 */
export function clipLineSegment(
  start: Vector2,
  end: Vector2,
  left: number,
  right: number,
  top: number,
  bottom: number,
): { start: Vector2; end: Vector2 } | null {
  const dx = end.x - start.x;
  const dy = end.y - start.y;

  let t0 = 0;
  let t1 = 1;

  const p = [-dx, dx, -dy, dy];
  const q = [start.x - left, right - start.x, start.y - top, bottom - start.y];

  for (let i = 0; i < 4; i++) {
    const qi = q[i]!;
    const pi = p[i]!;

    if (pi === 0) {
      if (qi < 0) return null; // Line is parallel and outside the bounds
    } else {
      const t = qi / pi;
      if (pi < 0) {
        t0 = Math.max(t0, t);
      } else {
        t1 = Math.min(t1, t);
      }
    }
  }

  if (t0 > t1) return null; // No intersection

  return {
    start: new Vector2(start.x + t0 * dx, start.y + t0 * dy),
    end: new Vector2(start.x + t1 * dx, start.y + t1 * dy),
  };
}

/**
 * Moves a line segment by a specified distance in the direction perpendicular to the line.
 *
 * This "grows" the line segment outward when it's part of a polygon whose points are in clockwise order, and "shrinks" it inward when the points are in counterclockwise order.
 */
export function offsetLineSegment(
  start: Vector2,
  end: Vector2,
  distance: number,
): { start: Vector2; end: Vector2 } {
  const dx = end.x - start.x;
  const dy = end.y - start.y;
  const length = Math.hypot(dx, dy);

  if (length === 0) return { start, end }; // Degenerate line segment

  const offsetX = (dy / length) * distance;
  const offsetY = (-dx / length) * distance;

  return {
    start: new Vector2(start.x + offsetX, start.y + offsetY),
    end: new Vector2(end.x + offsetX, end.y + offsetY),
  };
}

/**
 * Returns a set of points in clockwise order.
 */
export function generateClockwisePoints(points: Vector2[]): Vector2[] {
  // Calculate the signed area of the polygon formed by the points
  let area = 0;
  for (let i = 0; i < points.length; i++) {
    const curr = points[i]!;
    const next = points[mod(i + 1, points.length)]!;
    area += curr.x * next.y - next.x * curr.y;
  }

  // If the area is negative, the points are in clockwise order, so we can return them as is
  if (area < 0) {
    return points;
  }

  // Otherwise, we need to reverse the order to make them clockwise
  return [...points].reverse();
}

export function generateCounterClockwisePoints(points: Vector2[]): Vector2[] {
  return generateClockwisePoints(points).reverse();
}

export function generatePathsFromPolys(
  polys: Vector2[][],
  height: number,
  waterWallHeight: number,
): {
  floorPath: Path2D;
  topPath: Path2D;
  heightPath: Path2D;
  waterWallPath: Path2D;
} {
  const floorPath = path2d(polys);
  const topPath = new Path2D();
  topPath.addPath(floorPath, { f: -height });
  const heightPath = new Path2D();
  const waterWallPath = new Path2D();

  for (const poly of polys) {
    for (let i = 0; i < poly.length; i++) {
      const curr = poly[i]!;
      const next = poly[(i + 1) % poly.length]!;
      if (height > 0) {
        const face = generateClockwisePoints([
          curr,
          new Vector2(curr.x, curr.y - height - 0.2),
          new Vector2(next.x, next.y - height - 0.2),
          next,
        ]);
        face.forEach((point, index) =>
          index === 0
            ? heightPath.moveTo(point.x, point.y)
            : heightPath.lineTo(point.x, point.y),
        );
        heightPath.closePath();
      }
      if (waterWallHeight > 0) {
        const face = generateClockwisePoints([
          new Vector2(curr.x, curr.y - 0.2),
          new Vector2(curr.x, curr.y + waterWallHeight),
          new Vector2(next.x, next.y + waterWallHeight),
          new Vector2(next.x, next.y - 0.2),
        ]);
        face.forEach((point, index) =>
          index === 0
            ? waterWallPath.moveTo(point.x, point.y)
            : waterWallPath.lineTo(point.x, point.y),
        );
        waterWallPath.closePath();
      }
    }
  }
  return { floorPath, topPath, heightPath, waterWallPath };
}

export function path2d(polys: Vector2[][], scale = 1): Path2D {
  const path = new Path2D();
  for (const poly of polys) {
    for (let i = 0; i < poly.length; i++) {
      const point = poly[i]!;
      const op = i === 0 ? 'moveTo' : 'lineTo';
      path[op](point.x * scale, point.y * scale);
    }
    path.closePath();
  }
  return path;
}
