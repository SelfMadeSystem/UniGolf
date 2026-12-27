import { LAYERS } from '../levelConfig';
import { registerLevelObject } from '../levelObjectRegistry';
import { KinematicObject, KinematicSchema } from './kinematicObject';
import type { PathInfo } from './levelObject';
import type { RigidBody } from './rigidBody';
import type { Triggerable } from './triggerable';
import type { LevelRuntime } from '@/game/levelRuntime';
import type { RenderInfo, RenderPass } from '@/render/drawable';
import type { RenderState, StyleCapabilities } from '@/render/style';
import { doorStyleProfile } from '@/render/styles/wallStyle';
import {
  Vec2Schema,
  booleanSchema,
  numberSchema,
  rgbSchema,
} from '@/utils/data';
import { Vector2 } from '@/utils/vec';
import z from 'zod';

export const DoorSchema = KinematicSchema.extend({
  bounciness: numberSchema.default(1),
  poses: z
    .array(
      Vec2Schema.default(new Vector2(0, 0)).meta({
        showInEditor: true,
        relativeTo: 'pos',
      }),
    )
    .min(1)
    .default([new Vector2(0, 0)]),
  oneWay: booleanSchema.default(false),
  hitTrigger: booleanSchema.default(true),
  speed: numberSchema.default(5),
});

export class Door
  extends KinematicObject<typeof DoorSchema>
  implements Triggerable
{
  static override schema = DoorSchema;
  static override styleProfile = doorStyleProfile;
  public moveFrom: Vector2 = new Vector2(0);
  public moveTo: Vector2 = new Vector2(0);
  public moveIndex: number = 0;
  public moving = false;
  public hitCount: number = 0;

  public get speed(): number {
    return this.data.speed;
  }

  constructor(options: z.input<typeof DoorSchema>) {
    super(options);
  }

  trigger(runtime: LevelRuntime): void {
    if (
      this.moving ||
      (this.data.oneWay && this.hitCount === this.data.poses.length)
    )
      return;
    this.moving = true;
    this.hitCount++;
  }

  override getRenderHeight(info: RenderInfo): number {
    return info.config.wallHeight;
  }

  nextPos(): Vector2 {
    return this.data.poses[++this.moveIndex % this.data.poses.length]!;
  }

  override tick(runtime: LevelRuntime): void {
    super.tick(runtime);

    if (!this.moving) return;

    if (this.moveTo.equals(this.moveFrom)) return;

    // if past moveTo, swap moveTo and moveFrom
    if (this.hasReached(this.moveTo)) {
      this.moveFrom = this.moveTo;
      this.moveTo = this.nextPos();
      this.moving = false;
      this.velocity = new Vector2(0, 0);
    } else this.setVelocityTowards(this.moveTo, this.speed);
  }

  override getRenderState(info: RenderInfo): RenderState {
    const state = super.getRenderState(info);
    if (state.direction) return state;
    const toTarget = this.moveTo.sub(this.pos.sub(this.data.position));
    return toTarget.lenSq() > 0
      ? { ...state, direction: toTarget.normalize() }
      : state;
  }

  override getCapabilities(info: RenderInfo): Partial<StyleCapabilities> {
    const state = super.getCapabilities(info);
    if (state.direction?.lenSq()) return state;
    const toTarget = this.moveTo.sub(this.pos.sub(this.data.position));
    return toTarget.lenSq() > 0
      ? { ...state, direction: toTarget.normalize() }
      : state;
  }

  override onCollision(rigidBody: RigidBody<any>, runtime: LevelRuntime): void {
    if (!this.data.hitTrigger) return;
    this.trigger(runtime);
  }

  override render(info: RenderInfo): Iterable<RenderPass> {
    return this.polyRender(info);
  }

  override getState(runtime: LevelRuntime): Record<string, unknown> {
    return {
      ...super.getState(runtime),
      moving: this.moving,
      moveFrom: this.moveFrom,
      moveTo: this.moveTo,
      moveIndex: this.moveIndex,
      hitCount: this.hitCount,
    };
  }

  override loadState(
    state: Record<string, unknown>,
    runtime: LevelRuntime,
  ): void {
    super.loadState(state, runtime);
    this.moving = state.moving as boolean;
    this.moveFrom = state.moveFrom as Vector2;
    this.moveIndex = state.moveIndex as number;
    this.moveTo = state.moveTo as Vector2;
    this.hitCount = state.hitCount as number;
  }

  override sceneReset(runtime: LevelRuntime): void {
    super.sceneReset(runtime);
    this.moving = false;
    this.moveFrom = new Vector2(0, 0);
    this.moveTo = this.data.poses[0]!;
    this.moveIndex = 0;
    this.velocity = new Vector2(0, 0);
    this.hitCount = 0;
  }
}
registerLevelObject('door', Door);
