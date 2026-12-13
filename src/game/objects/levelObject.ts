import { LAYERS } from '../levelConfig';
import {
  deserializeLevelObject,
  serializeLevelObject,
} from '../levelObjectRegistry';
import { GameObject, GameObjectSchema } from './gameObject';
import { type RenderInfo, type RenderPass, pass } from '@/render/drawable';
import type { PolygonPaths } from '@/render/polygonPathCache';
import { AABB } from '@/utils/aabb';
import { generatePathsFromPolys } from '@/utils/pathUtils';
import { Vector2 } from '@/utils/vec';
import { nanoid } from 'nanoid';
import type z from 'zod';

export const LevelObjectSchema = GameObjectSchema.extend({});

type BaseCanvasDrawType = string | CanvasGradient | CanvasPattern;
type CanvasDrawType = BaseCanvasDrawType | (() => BaseCanvasDrawType);
type DrawFillStroke = [CanvasDrawType, CanvasDrawType, number];
type SingleDrawType = CanvasDrawType | DrawFillStroke;
type DrawType = CanvasDrawType | SingleDrawType[];

export type PathInfo = {
  outlineLayer?: number;
  heightLayer?: number;
  fillLayer: number;
  outlineColor?: DrawType;
  fillColor: DrawType;
  height?: number;
  shadow?: boolean;
  outlineOutset?: number;
  lineWidth?: number;
  waterWallHeight?: number;
  z?: number;
};

function draw(
  ctx: CanvasRenderingContext2D,
  color: DrawType,
  path: Path2D,
  lineWidth: number,
) {
  for (const c of Array.isArray(color) ? color : [color]) {
    let [fill, stroke, lw] = Array.isArray(c)
      ? c
      : ([c, c, lineWidth] as const);
    if (typeof fill === 'function') fill = fill();
    if (typeof stroke === 'function') stroke = stroke();
    if (fill) {
      ctx.fillStyle = fill;
      ctx.fill(path);
    }
    if (lw <= 0 || !stroke) continue;
    ctx.strokeStyle = stroke;
    ctx.lineWidth = lw;
    ctx.stroke(path);
  }
}

export abstract class LevelObject<
  SchemaType extends typeof LevelObjectSchema = typeof LevelObjectSchema,
> extends GameObject<SchemaType> {
  static override schema = LevelObjectSchema;
  protected dragging: boolean = false;
  private readonly dragListeners = new Set<() => void>();
  protected aabbListeners: Set<() => void> = new Set();

  public override get pos(): Vector2 {
    return this._pos;
  }

  public override set pos(value: Vector2) {
    if (this._pos.equals(value)) return;
    this._pos = value;
    this.emitAabbChange();
  }

  constructor(options: z.input<SchemaType>) {
    super(options);
    this.on('position', () => {
      this.emitAabbChange();
    });
  }

  onAabbChange(listener: () => void): () => void {
    this.aabbListeners.add(listener);
    return () => {
      this.aabbListeners.delete(listener);
    };
  }

  protected emitAabbChange(): void {
    for (const listener of this.aabbListeners) {
      listener();
    }
  }

  startDragging() {
    this.dragging = true;
    for (const listener of this.dragListeners) listener();
  }

  stopDragging() {
    this.dragging = false;
    for (const listener of this.dragListeners) listener();
  }

  get isDragging(): boolean {
    return this.dragging;
  }

  onDragChange(listener: () => void): () => void {
    this.dragListeners.add(listener);
    return () => this.dragListeners.delete(listener);
  }
  abstract getAABB(): AABB;

  /**
   * Assumes valid AABBs according to this object's `getAABB`.
   */
  abstract setAABB(aabb: AABB): void;

  abstract getPath(): Path2D;

  abstract isPointInside(point: Vector2): boolean;

  static *renderPaths({
    info,
    shadowPath,
    heightPath,
    outlinePath,
    fillPath,
    waterWallPath,
    heightLayer,
    outlineLayer,
    fillLayer,
    outlineColor,
    fillColor,
    height,
    shadow,
    lineWidth = 0.25,
    z,
  }: {
    info: RenderInfo;
    shadowPath?: Path2D;
    heightPath: Path2D;
    outlinePath: Path2D;
    fillPath: Path2D;
    waterWallPath?: Path2D;
  } & PathInfo): Iterable<RenderPass> {
    if (outlineLayer !== undefined && outlineColor)
      yield pass(
        outlineLayer,
        ctx => {
          ctx.lineJoin = 'round';
          ctx.lineCap = 'round';
          draw(ctx, outlineColor, outlinePath, lineWidth);
        },
        z,
      );
    yield pass(
      fillLayer,
      ctx => {
        ctx.save();
        ctx.clip(fillPath);
        ctx.lineJoin = 'round';
        ctx.lineCap = 'round';
        draw(ctx, fillColor, fillPath, lineWidth);
        ctx.restore();
      },
      z,
    );
    if (
      height !== undefined &&
      height > 0 &&
      heightLayer !== undefined &&
      outlineColor
    ) {
      yield pass(
        heightLayer,
        ctx => {
          ctx.lineJoin = 'round';
          ctx.lineCap = 'round';
          draw(ctx, outlineColor, heightPath, lineWidth);
        },
        z,
      );
    }
    if (shadow && shadowPath) {
      yield pass(LAYERS.WALL_SHADOW, () => {
        info.shadowPath.addPath(shadowPath);
      });
    }
    if (waterWallPath) {
      yield pass(LAYERS.WATER_WALL_FILL, ctx => {
        ctx.fillStyle = info.config.waterWallColor;
        ctx.fill(waterWallPath);
        if (lineWidth <= 0) return;
        ctx.lineJoin = 'round';
        ctx.lineCap = 'round';
        ctx.strokeStyle = info.config.waterWallColor;
        ctx.lineWidth = lineWidth;
        ctx.stroke(waterWallPath);
      });
    }
  }

  static *renderPoints({
    info,
    polys,
    paths,
    outlineLayer,
    heightLayer,
    fillLayer,
    outlineColor,
    fillColor,
    height,
    shadow,
    outlineOutset,
    lineWidth,
    waterWallHeight,
    z,
    debug = false,
  }: {
    info: RenderInfo;
    polys: Vector2[][];
    paths?: PolygonPaths;
    debug?: boolean;
  } & PathInfo): Iterable<RenderPass> {
    const { shadowPath, heightPath, outlinePath, fillPath, waterWallPath } =
      paths ??
      generatePathsFromPolys(
        polys,
        outlineOutset ?? 0,
        height ?? 0,
        waterWallHeight ?? 0,
      );

    yield* this.renderPaths({
      info,
      shadowPath,
      heightPath,
      outlinePath,
      fillPath,
      waterWallPath,
      heightLayer,
      outlineLayer,
      fillLayer,
      outlineColor,
      fillColor,
      height,
      shadow,
      outlineOutset,
      lineWidth,
      waterWallHeight,
      z,
    });

    if (debug) {
      yield pass(LAYERS.DEBUG, ctx => {
        ctx.strokeStyle = '#0f0';
        ctx.lineWidth = 0.5;
        ctx.beginPath();
        for (const points of polys) {
          for (let i = 0; i < points.length; i++) {
            const curr = points[i]!;
            const next = points[(i + 1) % points.length]!;
            ctx.moveTo(curr.x, curr.y);
            ctx.lineTo(next.x, next.y);
          }
        }
        ctx.stroke();
      });
    }
  }

  /**
   * Scales the object relative to its center by the given scale factor.
   */
  abstract editorScale(scale: Vector2): void;

  /**
   * Called when the object is added to a scene or level.
   */
  editorOnAddToScene(): void {}

  /**
   * Duplicates the object, giving it a new ID. The duplicate is not added to any scene or level by default.
   */
  duplicate(): LevelObject<any> {
    const newObj = deserializeLevelObject(serializeLevelObject(this));
    newObj.data.id = nanoid();
    return newObj;
  }

  /**
   * Rotates the object around its center clockwise by 90 degrees.
   */
  editorRotateCW(): void {}
  /**
   * Rotates the object around its center counterclockwise by 90 degrees.
   */
  editorRotateCCW(): void {}

  /**
   * Rotates the object's shape counterclockwise by 90 degrees. The object's AABB should be the same after this operation.
   */
  editorRotateShapeCCW(): void {}

  /**
   * Rotates the object's shape clockwise by 90 degrees. The object's AABB should be the same after this operation.
   */
  editorRotateShapeCW(): void {}
}
