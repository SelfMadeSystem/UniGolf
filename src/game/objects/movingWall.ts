import { LAYERS } from '../levelConfig';
import { registerLevelObject } from '../levelObjectRegistry';
import { KinematicObject, KinematicSchema } from './kinematicObject';
import type { PathInfo } from './levelObject';
import type { LevelRuntime } from '@/game/levelRuntime';
import type { RenderInfo, RenderPass } from '@/render/drawable';
import type { RenderState, StyleCapabilities } from '@/render/style';
import { movingWallStyleProfile } from '@/render/styles/wallStyle';
import { InstantRelAbsVec2Schema, numberSchema, rgbSchema } from '@/utils/data';
import { Vector2 } from '@/utils/vec';
import z from 'zod';

export const MovingWallSchema = KinematicSchema.extend({
  poses: z
    .array(
      InstantRelAbsVec2Schema.default({
        vec: new Vector2(0, 0),
        relative: true,
        instant: false,
      }).meta({
        showInEditor: true,
        relativeTo: 'pos',
      }),
    )
    .min(1)
    .default([{ vec: new Vector2(0, 0), relative: true, instant: false }]),
  speed: numberSchema.default(5),
});

export class MovingWall extends KinematicObject<typeof MovingWallSchema> {
  static override schema = MovingWallSchema;
  static override styleProfile = movingWallStyleProfile;
  public moveFrom: Vector2 = new Vector2(0);
  public moveTo: Vector2 = new Vector2(0);
  public moveIndex: number = 0;

  public get speed(): number {
    return this.data.speed;
  }

  constructor(options: z.input<typeof MovingWallSchema>) {
    super(options);
  }

  getPosAtIndex(index: number): z.infer<typeof InstantRelAbsVec2Schema> {
    return this.data.poses[index % this.data.poses.length]!;
  }

  override getRenderHeight(info: RenderInfo): number {
    return info.config.wallHeight;
  }

  getRelativePos(p: z.output<typeof InstantRelAbsVec2Schema>) {
    if (p.relative) {
      return p.vec;
    }
    return p.vec.sub(this.data.position);
  }

  getAbsolutePos(p: z.output<typeof InstantRelAbsVec2Schema>) {
    if (p.relative) {
      return this.data.position.add(p.vec);
    }
    return p.vec;
  }

  nextPos(): Vector2 {
    const pos = this.getPosAtIndex(++this.moveIndex);
    if (pos.instant) {
      this.prevPos = this.moveFrom = this.pos = this.getAbsolutePos(pos);
      const peek = this.getPosAtIndex(this.moveIndex + 1);
      if (peek.instant) {
        // TODO: have a better way to report this error to the user
        throw new Error('Consecutive instant poses are not allowed');
      }
      return this.nextPos();
    }
    return this.getRelativePos(pos);
  }

  override getRenderState(info: RenderInfo): RenderState {
    if (!info.playing) {
      this.moveFrom = new Vector2(0, 0);
      this.moveTo = this.getRelativePos(this.getPosAtIndex(0));
      this.moveIndex = 0;
      this.setVelocityTowards(this.moveTo, this.speed);
    }
    return super.getRenderState(info);
  }

  override getCapabilities(info: RenderInfo): Partial<StyleCapabilities> {
    if (!info.playing) {
      this.moveFrom = new Vector2(0, 0);
      this.moveTo = this.getRelativePos(this.getPosAtIndex(0));
      this.moveIndex = 0;
      this.setVelocityTowards(this.moveTo, this.speed);
    }
    return super.getCapabilities(info);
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
    this.moveTo = this.getRelativePos(this.getPosAtIndex(0));
    this.moveIndex = 0;
    this.setVelocityTowards(this.moveTo, this.speed);
  }
}
registerLevelObject('movingWall', MovingWall);
