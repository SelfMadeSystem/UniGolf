import { LAYERS } from '../levelConfig';
import { registerLevelObject } from '../levelObjectRegistry';
import { KinematicObject, KinematicSchema } from './kinematicObject';
import type { PathInfo } from './levelObject';
import type { LevelRuntime } from '@/game/levelRuntime';
import type { RenderInfo, RenderPass } from '@/render/drawable';
import {
  RelAbsVec2Schema,
  Vec2Schema,
  numberSchema,
  rgbSchema,
} from '@/utils/data';
import { Vector2 } from '@/utils/vec';
import z from 'zod';

export const MovingWallSchema = KinematicSchema.extend({
  poses: z
    .array(
      RelAbsVec2Schema.default({
        vec: new Vector2(0, 0),
        relative: true,
      }).meta({
        showInEditor: true,
        relativeTo: 'pos',
      }),
    )
    .min(1)
    .default([{ vec: new Vector2(0, 0), relative: true }]),
  speed: numberSchema.default(5),
  wallColor: rgbSchema.default('#388164'),
  wallOutlineColor: rgbSchema.default('#29694f'),
});

export class MovingWall extends KinematicObject<typeof MovingWallSchema> {
  static override schema = MovingWallSchema;
  public moveFrom: Vector2 = new Vector2(0);
  public moveTo: Vector2 = new Vector2(0);
  public moveIndex: number = 0;

  public get speed(): number {
    return this.data.speed;
  }

  constructor(options: z.input<typeof MovingWallSchema>) {
    super(options);
  }

  getPosAtIndex(index: number): Vector2 {
    const result = this.data.poses[index % this.data.poses.length]!;
    if (result.relative) {
      return result.vec;
    }
    return result.vec.sub(this.data.position);
  }

  nextPos(): Vector2 {
    return this.getPosAtIndex(++this.moveIndex);
  }

  override tick(runtime: LevelRuntime): void {
    super.tick(runtime);

    if (this.data.poses.length <= 1 && this.moveTo.equals(this.moveFrom))
      return;

    // if past moveTo, swap moveTo and moveFrom
    if (this.hasReached(this.moveTo)) {
      this.moveFrom = this.moveTo;
      this.moveTo = this.nextPos();
    }
    this.setVelocityTowards(this.moveTo, this.speed);
  }

  override render(info: RenderInfo): Iterable<RenderPass> {
    return this.polyRender(info);
  }

  override getPathInfo(info: RenderInfo): PathInfo {
    const { wallHeight, outlineWidth, waterWallHeight } = info.config;
    return {
      heightLayer: LAYERS.WALL_HEIGHT,
      outlineLayer: LAYERS.WALL_OUTLINE,
      fillLayer: LAYERS.WALL_FILL,
      outlineColor: this.data.wallOutlineColor,
      fillColor: this.data.wallColor,
      height: wallHeight,
      shadow: true,
      outline: outlineWidth,
      waterWallHeight: waterWallHeight - outlineWidth,
    };
  }

  override getState(runtime: LevelRuntime): Record<string, unknown> {
    return {
      ...super.getState(runtime),
      moveFrom: this.moveFrom,
      moveTo: this.moveTo,
      moveIndex: this.moveIndex,
    };
  }

  override loadState(
    state: Record<string, unknown>,
    runtime: LevelRuntime,
  ): void {
    super.loadState(state, runtime);
    this.moveFrom = state.moveFrom as Vector2;
    this.moveTo = state.moveTo as Vector2;
    this.moveIndex = state.moveIndex as number;
  }

  override sceneReset(runtime: LevelRuntime): void {
    super.sceneReset(runtime);
    this.moveFrom = new Vector2(0, 0);
    this.moveTo = this.getPosAtIndex(0);
    this.moveIndex = 0;
    this.setVelocityTowards(this.moveTo, this.speed);
  }
}
registerLevelObject('movingWall', MovingWall);
