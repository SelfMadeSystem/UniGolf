import { LAYERS } from '../levelConfig';
import { registerLevelObject } from '../levelObjectRegistry';
import type { PathInfo } from './levelObject';
import { PolyObject, PolyObjectSchema } from './polyObject';
import type { RigidBody } from './rigidBody';
import { BatchObjectRenderer } from '@/render/batchObjectRenderer';
import { type RenderInfo, type RenderPass, pass } from '@/render/drawable';
import type { LevelScene } from '@/scenes/levelScene';
import { getLevelConfig, getLevelScene } from '@/scenes/state';
import { generatePathsFromPolys } from '@/utils/pathUtils';
import z from 'zod';

export const WaterSchema = PolyObjectSchema.extend({});

export class Water extends PolyObject<typeof WaterSchema> {
  static override schema = WaterSchema;
  static batchRenderer = new BatchObjectRenderer<Water>();
  static draggingWaters: Set<Water> = new Set();

  override get isSolid(): boolean {
    return false;
  }

  constructor(options: z.input<typeof WaterSchema>) {
    super(options);
    this.onAny(() => {
      if (this.dragging) return;
      Water.batchRenderer.removeObject(this);
      Water.batchRenderer.addObject(this);
    });
    Water.batchRenderer.addObject(this);
  }

  override startDragging(): void {
    super.startDragging();
    Water.batchRenderer.removeObject(this);
    Water.draggingWaters.add(this);
  }

  override stopDragging(): void {
    super.stopDragging();
    Water.batchRenderer.addObject(this);
    Water.draggingWaters.delete(this);
  }

  override delete(fromLevel?: boolean, scene?: LevelScene): void {
    super.delete(fromLevel, scene);
    Water.batchRenderer.removeObject(this);
  }

  override getPathInfo(): PathInfo {
    return {
      heightLayer: 0,
      outlineLayer: 0,
      fillLayer: LAYERS.WATER_FILL,
      outlineColor: 'transparent',
      fillColor: 'transparent',
      height: 0,
      outline: 0,
      shadow: true,
    };
  }

  override intersectsRigidBody(rigidBody: RigidBody): boolean {
    return this.isPointInside(rigidBody.pos);
  }

  override onIntersects(rigidBody: RigidBody): void {
    rigidBody.inWater = true;
  }

  static override *staticRender(info: RenderInfo): Iterable<RenderPass> {
    const { waterFillColor, waterWallColor, waterWallHeight } =
      getLevelConfig();
    const clipPath = new Path2D();
    for (const water of this.draggingWaters) {
      const path = water.getPath();
      yield pass(LAYERS.WATER_FILL, ctx => {
        ctx.fillStyle = waterFillColor;
        ctx.fill(path);
      });
      yield pass(LAYERS.WALL_SHADOW, () => {
        getLevelScene()!.shadowPath.addPath(path);
      });
      clipPath.addPath(path);
    }
    yield pass(LAYERS.WATER_WALL_PRE, ctx => {
      ctx.save();
    });
    // water will add to the clipPath in WATER_WALL_CLIP_REGIONS
    const pathsIter = Water.batchRenderer.getPaths(info.visibleArea);
    for (const [, paths] of pathsIter) {
      for (const [path, polys] of paths) {
        yield pass(LAYERS.WATER_FILL, ctx => {
          ctx.fillStyle = waterFillColor;
          ctx.fill(path);
        });
        yield pass(LAYERS.WALL_SHADOW, () => {
          getLevelScene()!.shadowPath.addPath(path);
        });
        clipPath.addPath(path);
        const gened = generatePathsFromPolys(polys, 0, 0, waterWallHeight);
        yield pass(LAYERS.WATER_WALL_FILL, ctx => {
          ctx.fillStyle = waterWallColor;
          ctx.fill(gened.waterWallPath);
        });
      }
    }
    yield pass(LAYERS.WATER_WALL_CLIP, ctx => {
      ctx.clip(clipPath);
    });
    // yield pass(LAYERS.WATER_FILL, (ctx) => {
    //   ctx.save();
    //   ctx.translate(0, WALL_CONFIG.waterWallHeight);
    //   ctx.fillStyle = getLevelConfig().waterWallColor;
    //   ctx.fill(this.clipPath);
    //   ctx.restore();
    // });
    // // walls will render their "water walls" in WATER_WALL_FILL
    yield pass(LAYERS.WATER_WALL_POST, ctx => {
      ctx.restore();
    });
  }
}
registerLevelObject('water', Water);
