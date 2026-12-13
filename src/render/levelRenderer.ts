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
import { generatePathsFromPolys } from '@/utils/pathUtils';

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
  constructor() {
    super(floor => floor.get('floorColor'));
  }

  protected isManual(floor: Floor): boolean {
    return floor.isDragging || floor.get('floorShape').length > 0;
  }

  override *render(info: RenderInfo): Iterable<RenderPass> {
    for (const floor of this.manual) {
      yield* floor.renderManual(info);
    }
    for (const [color, paths] of this.batch.getPaths(info.visibleArea)) {
      yield pass(LAYERS.FLOOR, ctx => {
        ctx.fillStyle = color;
        for (const [path] of paths) ctx.fill(path);
      });
    }
  }
}

class WaterRenderer extends BatchedRenderer<Water> {
  private readonly waterWallPaths = new WeakMap<
    Path2D,
    { height: number; path: Path2D }
  >();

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
        let cached = this.waterWallPaths.get(path);
        if (!cached || cached.height !== waterWallHeight) {
          cached = {
            height: waterWallHeight,
            path: generatePathsFromPolys(polys, 0, 0, waterWallHeight)
              .waterWallPath,
          };
          this.waterWallPaths.set(path, cached);
        }
        const waterWallPath = cached.path;
        yield pass(LAYERS.WATER_WALL_FILL, ctx => {
          ctx.fillStyle = waterWallColor;
          ctx.fill(waterWallPath);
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
