import { LAYERS } from '@/game/levelConfig';
import type { LevelObjectCollection } from '@/game/levelObjectCollection';
import { Floor } from '@/game/objects/floor';
import type { LevelObject } from '@/game/objects/levelObject';
import type { PolyObject } from '@/game/objects/polyObject';
import { Water } from '@/game/objects/water';
import { BatchObjectRenderer } from '@/render/batchObjectRenderer';
import {
  type Drawable,
  type RenderInfo,
  type RenderPass,
  pass,
  renderDrawables,
} from '@/render/drawable';
import { calculateScaleFactor } from '@/utils/drawUtils';
import { generatePathsFromPolys, path2d } from '@/utils/pathUtils';
import type { Vector2 } from '@/utils/vec';

abstract class BatchedRenderer<T extends PolyObject<any>> implements Drawable {
  protected readonly batch: BatchObjectRenderer<T>;
  protected readonly manual = new Set<T>();
  private readonly subscriptions = new Map<T, (() => void)[]>();

  constructor(color?: (object: T) => string) {
    this.batch = new BatchObjectRenderer(color);
  }

  protected abstract isManual(object: T): boolean;

  add(object: T): void {
    const update = () => this.update(object);
    this.subscriptions.set(object, [
      object.onAny(update),
      object.onAabbChange(update),
      object.onDragChange(update),
    ]);
    this.update(object);
  }

  remove(object: T): void {
    for (const unsubscribe of this.subscriptions.get(object) ?? [])
      unsubscribe();
    this.subscriptions.delete(object);
    this.removeFromBatch(object);
    this.manual.delete(object);
  }

  private removeFromBatch(object: T): void {
    if (this.batch.objToColor.has(object)) this.batch.removeObject(object);
  }

  private update(object: T): void {
    this.removeFromBatch(object);
    this.manual.delete(object);
    if (this.isManual(object)) this.manual.add(object);
    else this.batch.addObject(object);
  }

  dispose(): void {
    for (const object of this.subscriptions.keys()) this.remove(object);
    this.batch.clear();
  }

  abstract render(info: RenderInfo): Iterable<RenderPass>;
}

class FloorRenderer extends BatchedRenderer<Floor> {
  // Kept per view for simple ownership, even though pattern canvases could be shared.
  private readonly shapeCache = new Map<string, HTMLCanvasElement>();
  private readonly maxCacheSize = 32;

  constructor() {
    super(floor => floor.get('floorColor'));
  }

  protected isManual(floor: Floor): boolean {
    return floor.isDragging || floor.get('floorShape').length > 0;
  }

  override *render(info: RenderInfo): Iterable<RenderPass> {
    for (const floor of this.manual) {
      yield* floor.renderManual(info, this.getShapeCache);
    }
    for (const [color, paths] of this.batch.getPaths(info.visibleArea)) {
      yield pass(LAYERS.FLOOR, ctx => {
        ctx.fillStyle = color;
        for (const [path] of paths) ctx.fill(path);
      });
    }
  }

  private readonly getShapeCache = (
    polys: Vector2[][],
    color: string,
    size: Vector2,
    scale: number,
  ): HTMLCanvasElement => {
    scale = calculateScaleFactor(size, scale, Floor.MAX_CANVAS_DIM);
    const key = `${polys}:${color}:${size.s}:${scale}`;
    const cached = this.shapeCache.get(key);
    if (cached) {
      this.shapeCache.delete(key);
      this.shapeCache.set(key, cached);
      return cached;
    }
    const canvas = document.createElement('canvas');
    canvas.width = size.x * scale;
    canvas.height = size.y * scale;
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('Failed to create floor pattern context');
    ctx.fillStyle = color;
    ctx.fill(path2d(polys, scale));
    this.shapeCache.set(key, canvas);
    while (this.shapeCache.size > this.maxCacheSize) {
      const oldest = this.shapeCache.keys().next().value!;
      const old = this.shapeCache.get(oldest)!;
      old.width = old.height = 0;
      this.shapeCache.delete(oldest);
    }
    return canvas;
  };

  override dispose(): void {
    super.dispose();
    for (const canvas of this.shapeCache.values())
      canvas.width = canvas.height = 0;
    this.shapeCache.clear();
  }
}

class WaterRenderer extends BatchedRenderer<Water> {
  protected isManual(water: Water): boolean {
    return water.isDragging;
  }

  override *render(info: RenderInfo): Iterable<RenderPass> {
    const { waterFillColor, waterWallColor, waterWallHeight } = info.config;
    const clipPath = new Path2D();
    for (const water of this.manual) {
      const path = water.getPath();
      yield pass(LAYERS.WATER_FILL, ctx => {
        ctx.fillStyle = waterFillColor;
        ctx.fill(path);
      });
      yield pass(LAYERS.WALL_SHADOW, () => info.shadowPath.addPath(path));
      clipPath.addPath(path);
    }
    // Water clipping must run even for levels without water.
    yield pass(LAYERS.WATER_WALL_PRE, ctx => ctx.save());
    for (const [, paths] of this.batch.getPaths(info.visibleArea)) {
      for (const [path, polys] of paths) {
        yield pass(LAYERS.WATER_FILL, ctx => {
          ctx.fillStyle = waterFillColor;
          ctx.fill(path);
        });
        yield pass(LAYERS.WALL_SHADOW, () => info.shadowPath.addPath(path));
        clipPath.addPath(path);
        const generated = generatePathsFromPolys(polys, 0, 0, waterWallHeight);
        yield pass(LAYERS.WATER_WALL_FILL, ctx => {
          ctx.fillStyle = waterWallColor;
          ctx.fill(generated.waterWallPath);
        });
      }
    }
    yield pass(LAYERS.WATER_WALL_CLIP, ctx => ctx.clip(clipPath));
    yield pass(LAYERS.WATER_WALL_POST, ctx => ctx.restore());
  }
}

export class LevelRenderer {
  private readonly floors = new FloorRenderer();
  private readonly waters = new WaterRenderer();
  private readonly unsubscribe: () => void;

  constructor(private readonly objects: LevelObjectCollection) {
    for (const object of objects) this.add(object);
    this.unsubscribe = objects.onChange((object, added) => {
      if (added) this.add(object);
      else if (object instanceof Floor) this.floors.remove(object);
      else if (object instanceof Water) this.waters.remove(object);
    });
  }

  private add(object: LevelObject<any>): void {
    if (object instanceof Floor) this.floors.add(object);
    else if (object instanceof Water) this.waters.add(object);
  }

  render(
    info: RenderInfo,
    ctx: CanvasRenderingContext2D,
    drawables: Drawable[] = [],
    passes: RenderPass[] = [],
  ): void {
    renderDrawables(
      [
        ...this.objects.drawableObjects(info.visibleArea),
        this.floors,
        this.waters,
        ...drawables,
      ],
      info,
      ctx,
      [
        pass(LAYERS.WALL_SHADOW_DRAW, ctx => {
          ctx.strokeStyle = info.config.shadowColor;
          ctx.lineWidth = info.config.shadowWidth;
          ctx.lineJoin = 'round';
          ctx.stroke(info.shadowPath);
        }),
        ...passes,
      ],
    );
  }

  dispose(): void {
    this.unsubscribe();
    this.floors.dispose();
    this.waters.dispose();
  }
}
