import { generatePathsFromPolys } from '@/utils/pathUtils';
import type { Vector2 } from '@/utils/vec';

export type PolygonPaths = ReturnType<typeof generatePathsFromPolys>;

type CacheEntry = {
  height: number;
  waterWallHeight: number;
  local: PolygonPaths;
  origin: Vector2;
  world: PolygonPaths;
};

const MAX_ENTRIES = 4;

function translatePaths(paths: PolygonPaths, origin: Vector2): PolygonPaths {
  const matrix: DOMMatrix2DInit = { e: origin.x, f: origin.y };
  const translate = (path: Path2D) => {
    const result = new Path2D();
    result.addPath(path, matrix);
    return result;
  };
  return {
    floorPath: translate(paths.floorPath),
    heightPath: translate(paths.heightPath),
    topPath: translate(paths.topPath),
    waterWallPath: translate(paths.waterWallPath),
  };
}

/** Call clear when the polygon changes, but not when it only translates. */
export class PolygonPathCache {
  private readonly entries: CacheEntry[] = [];

  clear(): void {
    this.entries.length = 0;
  }

  get(
    polys: Vector2[][],
    origin: Vector2,
    height: number,
    waterWallHeight: number,
  ): PolygonPaths {
    const index = this.entries.findIndex(
      entry =>
        entry.height === height && entry.waterWallHeight === waterWallHeight,
    );
    if (index >= 0) {
      const entry = this.entries.splice(index, 1)[0]!;
      this.entries.push(entry);
      if (!entry.origin.equals(origin)) {
        entry.world = translatePaths(entry.local, origin);
        entry.origin = origin;
      }
      return entry.world;
    }

    const localPolys = polys.map(poly => poly.map(point => point.sub(origin)));
    const local = generatePathsFromPolys(localPolys, height, waterWallHeight);
    const world = translatePaths(local, origin);
    this.entries.push({
      height,
      waterWallHeight,
      local,
      origin,
      world,
    });
    if (this.entries.length > MAX_ENTRIES) this.entries.shift();
    return world;
  }
}
