import { LAYERS, defaultLevelConfig } from '../levelConfig';
import { registerLevelObject } from '../levelObjectRegistry';
import type { PathInfo } from './levelObject';
import { PolyObject, PolyObjectSchema } from './polyObject';
import { BatchObjectRenderer } from '@/render/batchObjectRenderer';
import { type RenderInfo, type RenderPass, pass } from '@/render/drawable';
import type { LevelScene } from '@/scenes/levelScene';
import { floorShapeSchema, numberSchema, rgbSchema } from '@/utils/data';
import { calculateScaleFactor } from '@/utils/drawUtils';
import { path2d } from '@/utils/pathUtils';
import { Vector2 } from '@/utils/vec';
import z from 'zod';

export const FloorSchema = PolyObjectSchema.extend({
  floorColor: rgbSchema.default('#79b87b'),
  dragCoefficient: numberSchema
    .nonnegative()
    .default(defaultLevelConfig.dragCoefficient)
    .meta({ step: 0.01 }),
  frictionForce: numberSchema
    .nonnegative()
    .default(defaultLevelConfig.frictionForce)
    .meta({ step: 0.01 }),
  floorShape: floorShapeSchema.default([]),
});

export class Floor extends PolyObject<typeof FloorSchema> {
  static override schema = FloorSchema;
  static batchRenderer = new BatchObjectRenderer<Floor>(
    floor => floor.data.floorColor,
  );
  static draggingFloors: Set<Floor> = new Set();
  static manualFloors: Set<Floor> = new Set();
  static shapeCache: Map<string, HTMLCanvasElement> = new Map();
  static readonly MAX_CACHE_SIZE = 32;
  static readonly MAX_CANVAS_DIM = 4096;

  private _floorShapeSize: Vector2 | null = null;

  get floorShapeSize(): Vector2 {
    if (!this._floorShapeSize) this.recalculateFloorShapeSize();
    return this._floorShapeSize!;
  }

  override get isSolid(): boolean {
    return false;
  }

  get dragCoefficient(): number {
    return this.data.dragCoefficient;
  }

  get frictionForce(): number {
    return this.data.frictionForce;
  }

  constructor(options: z.input<typeof FloorSchema>) {
    super(options);
    this.onAny(() => {
      if (this.dragging) return;
      this.removeFromRenderers();
      this.addToRenderer();
    });
    this.on('floorShape', () => {
      this.recalculateFloorShapeSize();
    });
    this.addToRenderer();
  }

  recalculateFloorShapeSize(): void {
    this._floorShapeSize = this.data.floorShape.reduce(
      (acc, polygon) =>
        polygon.reduce((innerAcc, point) => innerAcc.max(point), acc),
      new Vector2(0, 0),
    );
  }

  removeFromRenderers(): void {
    Floor.batchRenderer.removeObject(this);
    Floor.manualFloors.delete(this);
  }

  addToRenderer(): void {
    if (this.data.floorShape.length === 0) Floor.batchRenderer.addObject(this);
    else Floor.manualFloors.add(this);
  }

  override startDragging(): void {
    super.startDragging();
    this.removeFromRenderers();
    Floor.draggingFloors.add(this);
  }

  override stopDragging(): void {
    super.stopDragging();
    this.addToRenderer();
    Floor.draggingFloors.delete(this);
  }

  override getPathInfo(): PathInfo {
    return {
      fillLayer: LAYERS.FLOOR,
      fillColor: this.data.floorColor,
    };
  }

  *renderManual({ dprZoom, visibleArea }: RenderInfo): Iterable<RenderPass> {
    const path = this.getPath();

    yield pass(LAYERS.FLOOR, ctx => {
      if (this.data.floorShape.length === 0) {
        ctx.fillStyle = this.data.floorColor;
        ctx.fill(path);
        return;
      }

      if (
        dprZoom === 0 ||
        this.scale.x === 0 ||
        this.scale.y === 0 ||
        this.floorShapeSize.x === 0 ||
        this.floorShapeSize.y === 0
      ) {
        console.warn('Skipping rendering due to zero scale or zoom');
        return;
      }

      ctx.save();
      ctx.clip(path);

      const shapeCanvas = Floor.getShapeCache(
        this.data.floorShape,
        this.data.floorColor,
        this.floorShapeSize,
        dprZoom,
      );

      const getAxisRange = (
        pos: number,
        scale: number,
        minVis: number,
        maxVis: number,
        step: number,
      ): [number, number] => {
        if (Math.abs(scale) >= 1e10) return [minVis, maxVis];

        let start = pos - scale / 2;
        let end = pos + scale / 2;

        if (start < minVis) {
          start += Math.floor((minVis - start) / step) * step;
        }
        if (end > maxVis) {
          end -= Math.floor((end - maxVis) / step) * step;
        }

        return [start, end];
      };

      const stepX = this.floorShapeSize.x;
      const stepY = this.floorShapeSize.y;

      const [startX, endX] = getAxisRange(
        this.pos.x,
        this.scale.x,
        visibleArea.left,
        visibleArea.right,
        stepX,
      );
      const [startY, endY] = getAxisRange(
        this.pos.y,
        this.scale.y,
        visibleArea.top,
        visibleArea.bottom,
        stepY,
      );

      const pattern = ctx.createPattern(shapeCanvas, 'repeat');
      if (pattern) {
        const scale = calculateScaleFactor(
          this.floorShapeSize,
          dprZoom,
          Floor.MAX_CANVAS_DIM,
        );
        pattern.setTransform(
          new DOMMatrix()
            .translate(
              ...this.pos.mod(this.floorShapeSize).sub(
                this.scale
                  .map(v => (Math.abs(v) >= 1e10 ? 0 : v))
                  .div(2)
                  .mod(this.floorShapeSize),
              ).a,
            )
            .scale(1 / scale),
        );

        ctx.fillStyle = pattern;
        ctx.fillRect(startX, startY, endX - startX, endY - startY);
      } else {
        // console.warn('Failed to create pattern, falling back to manual tiling');
        for (let y = startY; y < endY; y += stepY) {
          for (let x = startX; x < endX; x += stepX) {
            ctx.drawImage(
              shapeCanvas,
              x,
              y,
              this.floorShapeSize.x,
              this.floorShapeSize.y,
            );
          }
        }
      }
      ctx.restore();
    });
  }

  override delete(fromLevel?: boolean, scene?: LevelScene): void {
    super.delete(fromLevel, scene);
    this.removeFromRenderers();
  }

  override editorOnAddToScene(): void {
    this.addToRenderer();
  }

  static override *staticRender(info: RenderInfo): Iterable<RenderPass> {
    for (const floor of [...Floor.draggingFloors, ...Floor.manualFloors]) {
      yield* floor.renderManual(info);
    }

    for (const [color, paths] of Floor.batchRenderer.getPaths(
      info.visibleArea,
    )) {
      yield pass(LAYERS.FLOOR, ctx => {
        ctx.fillStyle = color;
        for (const [path] of paths) {
          ctx.fill(path);
        }
      });
    }
  }

  static getShapeCache(
    polys: Vector2[][],
    color: string,
    size: Vector2,
    scale: number,
  ): HTMLCanvasElement {
    // Quantize to a power of two so continuous zooming reuses a few canvases.
    // Rounding up keeps the image at least as sharp as needed.
    scale = calculateScaleFactor(size, scale, Floor.MAX_CANVAS_DIM);

    const key = `${polys}:${color}:${size.s}:${scale}`;
    const cached = Floor.shapeCache.get(key);
    if (cached) {
      // Refresh recency (Map preserves insertion order)
      Floor.shapeCache.delete(key);
      Floor.shapeCache.set(key, cached);
      return cached;
    }

    const canvas = document.createElement('canvas');
    canvas.width = size.x * scale;
    canvas.height = size.y * scale;
    const ctx = canvas.getContext('2d')!;
    const path = path2d(polys, scale);
    ctx.fillStyle = color;
    ctx.fill(path);
    Floor.shapeCache.set(key, canvas);

    // Evict least recently used canvases
    while (Floor.shapeCache.size > Floor.MAX_CACHE_SIZE) {
      const oldest = Floor.shapeCache.keys().next().value!;
      const old = Floor.shapeCache.get(oldest)!;
      old.width = old.height = 0; // release backing memory
      Floor.shapeCache.delete(oldest);
    }
    return canvas;
  }
}
registerLevelObject('floor', Floor);
