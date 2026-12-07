import { LAYERS, defaultLevelConfig } from '../levelConfig';
import { registerLevelObject } from '../levelObjectRegistry';
import type { PathInfo } from './levelObject';
import { PolyObject, PolyObjectSchema } from './polyObject';
import { MAX_CANVAS_DIM, getCacheCanvas } from '@/render/canvasCache';
import { type RenderInfo, type RenderPass, pass } from '@/render/drawable';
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
    this.on('floorShape', () => {
      this.recalculateFloorShapeSize();
    });
  }

  recalculateFloorShapeSize(): void {
    this._floorShapeSize = this.data.floorShape.reduce(
      (acc, polygon) =>
        polygon.reduce((innerAcc, point) => innerAcc.max(point), acc),
      new Vector2(0, 0),
    );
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

      const { floorShape, floorColor } = this.data;
      const shapeCanvas = getCacheCanvas(
        `floor:${floorShape.toString()}:${floorColor}`,
        (cctx, scale) => {
          cctx.fillStyle = floorColor;
          cctx.fill(path2d(floorShape, scale));
        },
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
        Math.abs(this.scale.x),
        visibleArea.left,
        visibleArea.right,
        stepX,
      );
      const [startY, endY] = getAxisRange(
        this.pos.y,
        Math.abs(this.scale.y),
        visibleArea.top,
        visibleArea.bottom,
        stepY,
      );

      const pattern = ctx.createPattern(shapeCanvas, 'repeat');
      if (pattern) {
        const scale = calculateScaleFactor(
          this.floorShapeSize,
          dprZoom,
          MAX_CANVAS_DIM,
        );
        pattern.setTransform(
          new DOMMatrix()
            .translate(
              ...this.pos.mod(this.floorShapeSize).sub(
                this.scale
                  .map(v => (Math.abs(v) >= 1e10 ? 0 : Math.abs(v)))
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
}
registerLevelObject('floor', Floor);
