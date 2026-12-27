import { PolyObject, PolyObjectSchema } from './polyObject';
import type { LevelRuntime } from '@/game/levelRuntime';
import type { RenderInfo, RenderPass } from '@/render/drawable';
import type { RenderState, StyleCapabilities } from '@/render/style';
import { numberSchema } from '@/utils/data';
import { Vector2 } from '@/utils/vec';
import z from 'zod';

export const KinematicSchema = PolyObjectSchema.extend({
  bounciness: numberSchema.default(1.0).meta({
    step: 0.1,
  }),
  transfer: numberSchema.default(0.8).meta({
    step: 0.1,
  }),
});

export abstract class KinematicObject<
  SchemaType extends typeof KinematicSchema = typeof KinematicSchema,
> extends PolyObject<SchemaType> {
  static override schema = KinematicSchema;

  public prevPos: Vector2;
  public renderPos: Vector2;
  private _velocity: Vector2 = new Vector2(0, 0);
  public get velocity(): Vector2 {
    return this._velocity;
  }
  public set velocity(value: Vector2) {
    if (this._velocity.equals(value)) return;
    this._velocity = value;
    this.emitAabbChange();
  }
  public velocityAccum: Vector2 = new Vector2(0);
  public startTickPos: Vector2 = new Vector2(0);
  protected _posDelta: Vector2 = new Vector2(0, 0);

  public get posDelta(): Vector2 {
    return this._posDelta;
  }

  public set posDelta(value: Vector2) {
    if (this._posDelta.equals(value)) return;
    this._posDelta = value;
    this.emitAabbChange();
  }

  public override get pos(): Vector2 {
    return this.data.position.add(this.posDelta);
  }
  public override set pos(value: Vector2) {
    console.warn("Shouldn't set pos...");
    this.posDelta = value.sub(this.data.position);
  }

  public get transfer(): number {
    return this.data.transfer;
  }

  constructor(options: z.input<SchemaType>) {
    super(options);
    this.prevPos = this.pos;
    this.renderPos = this.pos;
  }

  /**
   * @argument target The target position in relative space
   */
  public hasReached(target: Vector2) {
    return (
      target.distSq(this._posDelta) === 0 ||
      (this.velocity.lenSq() > 0 &&
        target.sub(this._posDelta).dot(this.velocity) <= 0)
    );
  }

  /**
   * @argument target The target position in relative space
   */
  public setVelocityTowards(target: Vector2, speed: number) {
    target = target.sub(this._posDelta);
    if (target.lenSq() < speed * speed) {
      this.velocity = target;
    } else {
      this.velocity = target.setLength(speed);
    }
  }

  override tick(runtime: LevelRuntime): void {
    super.tick(runtime);
    this.prevPos = this.pos;
  }

  override getRenderPolygons(): Vector2[][] {
    return this.getBasePolygons().map(p => p.map(v => v.add(this.renderPos)));
  }

  override getRenderState(_: RenderInfo): RenderState {
    const speed = this.velocity.length();
    return {
      active: speed > 0 ? 1 : 0,
      speed,
      direction: speed > 0 ? this.velocity.mult(1 / speed) : undefined,
    };
  }

  override getRenderOrigin(): Vector2 {
    return this.renderPos;
  }

  override getCapabilities(info: RenderInfo): Partial<StyleCapabilities> {
    return {
      ...super.getCapabilities(info),
      direction: this.velocity.normalizeZero(),
      speed: this.velocity.length(),
      velocity: this.velocity,
    };
  }

  override polyRender(info: RenderInfo): Iterable<RenderPass> {
    this.renderPos = this.prevPos.lerp(
      this.pos,
      info.playing ? info.tickInterp : 1,
    );
    return super.polyRender(info);
  }

  getBaseAABB() {
    return super.getAABB();
  }

  getMovementAABB() {
    return super.getAABB().expandVec(this.velocity);
  }

  override sceneReset(runtime: LevelRuntime): void {
    super.sceneReset(runtime);
    this.prevPos = this.data.position;
    this.renderPos = this.data.position;
  }

  override getState(runtime: LevelRuntime): Record<string, unknown> {
    return {
      posDelta: this.posDelta,
      velocity: this.velocity,
      prevPos: this.prevPos,
    };
  }

  override loadState(
    state: Record<string, unknown>,
    runtime: LevelRuntime,
  ): void {
    this.posDelta = state.posDelta as Vector2;
    this.velocity = state.velocity as Vector2;
    this.prevPos = state.prevPos as Vector2;
  }
}
