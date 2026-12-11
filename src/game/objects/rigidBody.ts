import { LAYERS } from '../levelConfig';
import { CircleObject } from './circleObject';
import { Floor } from './floor';
import { LevelObject, LevelObjectSchema, type PathInfo } from './levelObject';
import { PolyObject } from './polyObject';
import type { LevelRuntime } from '@/game/levelRuntime';
import { type RenderInfo, type RenderPass, pass } from '@/render/drawable';
import { AABB } from '@/utils/aabb';
import { Vec2Schema, numberSchema } from '@/utils/data';
import { lerp } from '@/utils/mathUtils';
import { Vector2 } from '@/utils/vec';
import z from 'zod';

export const RigidBodySchema = LevelObjectSchema.extend({
  radius: numberSchema.positive().default(12.5),
  mass: numberSchema.positive().default(1),
  velocity: Vec2Schema.default(new Vector2(0, 0)).meta({
    showInEditor: true,
    relativeTo: 'pos',
    multiplier: 10,
  }),
});

const WATER_ANIMATION_TIME = 10;
const WATER_ANIMATION_SPEED_INFLUENCE = 0.5;

export type Constraint = {
  pos: Vector2;
  radius: number;
};

export abstract class RigidBody<
  SchemaType extends typeof RigidBodySchema = typeof RigidBodySchema,
> extends LevelObject<SchemaType> {
  static override schema = RigidBodySchema;

  public prevPos: Vector2;
  private _velocity: Vector2;
  public get velocity(): Vector2 {
    return this._velocity;
  }
  public set velocity(value: Vector2) {
    if (this._velocity.equals(value)) return;
    this._velocity = value;
    this.emitAabbChange();
  }
  public constraint: Constraint | null = null;
  public inWater = false;

  public velocityAccum: Vector2 = new Vector2(0);
  public startTickPos: Vector2 = new Vector2(0);

  protected waterAnimation = 0;

  constructor(options: z.input<SchemaType>) {
    super(options);
    this._velocity = this.data.velocity;
    this.prevPos = this.pos;
    //@ts-expect-error abstract classes don't work well with generic schemas
    this.on('radius', () => {
      this.emitAabbChange();
    });
  }

  public get radius(): number {
    return this.data.radius;
  }

  public get mass(): number {
    return this.data.mass;
  }

  public get totalMass(): number {
    return this.radius * this.mass;
  }

  getRenderPos(info: RenderInfo): Vector2 {
    return this.prevPos.lerp(this.pos, info.playing ? info.tickInterp : 1);
  }

  getBaseAABB(): AABB {
    return AABB.fromCenterSize(this.pos, [this.radius * 2, this.radius * 2]);
  }

  override getAABB(): AABB {
    return this.getBaseAABB();
  }

  override setAABB(aabb: AABB): void {
    if (aabb.width !== aabb.height) {
      console.warn('RigidBody: aabb.width and aabb.height not same.', aabb);
    }
    //@ts-expect-error abstract classes don't work well with generic schemas
    this.set('radius', aabb.width / 2);
    //@ts-expect-error abstract classes don't work well with generic schemas
    this.set('position', aabb.center);
  }

  getMovementAABB(): AABB {
    return this.getBaseAABB().expandVec(this.velocity);
  }

  override getPath(): Path2D {
    const path = new Path2D();
    path.arc(this.pos.x, this.pos.y, this.radius, 0, Math.PI * 2);
    return path;
  }

  setConstraint(constraint: Constraint | null): void {
    this.constraint = constraint;
  }

  getConstraint(): Constraint | null {
    return this.constraint;
  }

  canCollide(other: RigidBody): boolean {
    if (this.inWater || other.inWater) return false;
    if (other.constraint === this.constraint) return true;
    if (!other.constraint || !this.constraint) return false;

    return (
      other.constraint.radius === this.constraint.radius &&
      other.constraint.pos.equals(this.constraint.pos)
    );
  }

  override isPointInside(point: Vector2): boolean {
    if (this.inWater) return false;
    const radius = this.radius;
    return this.pos.sub(point).length() <= radius;
  }

  abstract getPathInfo(): PathInfo;

  override tick(runtime: LevelRuntime): void {
    super.tick(runtime);
    this.prevPos = this.pos;

    if (this.inWater) {
      this.waterAnimation += 1;
      this.pos = this.pos.add(this.velocity);
      this.velocity = this.velocity.mult(0.9);
      return;
    }

    if (!this.constraint) {
      for (const obj of runtime.objects.queryByBBox(this.getBaseAABB())) {
        if (
          obj instanceof PolyObject &&
          !obj.isSolid &&
          obj.intersectsRigidBody(this)
        ) {
          obj.onIntersects(this, runtime);
        }
        if (obj instanceof CircleObject && obj.intersectsRigidBody(this)) {
          obj.onIntersects(this, runtime);
        }
      }
    }

    if (this.inWater) return;
  }

  getPhysicsConfig(runtime: LevelRuntime): {
    dragCoefficient: number;
    frictionForce: number;
  } {
    const objects = runtime.getObjectsAtPoint(this.pos);
    for (const obj of objects) {
      if (obj instanceof Floor) {
        return {
          dragCoefficient: obj.dragCoefficient,
          frictionForce: obj.frictionForce,
        };
      }
    }
    return runtime.definition.config;
  }

  postPhysics(runtime: LevelRuntime): void {
    const { dragCoefficient, frictionForce } = this.getPhysicsConfig(runtime);

    this.velocity = this.velocity.mult(dragCoefficient);
    const lenSq = this.velocity.lenSq();
    if (lenSq > frictionForce) {
      const friction = Math.min(frictionForce, Math.sqrt(lenSq));
      this.velocity = this.velocity.sub(this.velocity.setLength(friction));
    } else {
      this.velocity = this.velocity.mult(Math.max(0, 1 - frictionForce));
    }
    this.resolveConstraint(runtime);
  }

  resolveConstraint(runtime: LevelRuntime): void {
    if (!this.constraint) return;
    const delta = this.pos.sub(this.constraint.pos);
    const distSq = delta.lenSq();
    const maxDist = this.constraint.radius - this.radius;
    const maxDistSq = maxDist * maxDist;

    if (distSq > maxDistSq) {
      const dist = Math.sqrt(distSq);
      const correction = delta.mult((dist - maxDist) / dist);
      this.pos = this.pos.sub(correction);

      // Reflect velocity if moving outward
      const velAlongNormal = this.velocity.dot(delta.normalize());
      if (velAlongNormal > 0) {
        this.velocity = this.velocity.sub(
          delta.normalize().mult(2 * velAlongNormal),
        );
      }
    }

    // Spring toward center
    const SPRING_STRENGTH = 0.1;
    const desiredPos = this.constraint.pos;
    const springForce = desiredPos.sub(this.pos).mult(SPRING_STRENGTH);
    this.velocity = this.velocity
      .add(springForce)
      .mult(runtime.definition.config.constrainedDragMultiplier);
  }

  override *render(info: RenderInfo): Iterable<RenderPass> {
    const { tickInterp } = info;
    const pathInfo = this.getPathInfo();

    const pos = this.getRenderPos(info);

    let { radius } = this;
    let height = pathInfo.height ?? 0;

    if (this.inWater) {
      const anim = this.waterAnimation + tickInterp;
      const speed = this.velocity.length();
      const speedInfluence = 1 + speed * WATER_ANIMATION_SPEED_INFLUENCE;
      const interp = (anim / WATER_ANIMATION_TIME) * speedInfluence;
      radius = lerp(radius, 0, interp);
      height = lerp(height, 0, interp);
    }

    if (radius <= (pathInfo.outlineOutset ?? 0)) return;

    const shadowPath = new Path2D();
    shadowPath.arc(pos.x, pos.y, radius, 0, Math.PI * 2);
    const outlinePath = new Path2D();
    outlinePath.arc(pos.x, pos.y, radius, 0, Math.PI);
    outlinePath.arc(pos.x, pos.y - height, radius, Math.PI, 0);
    const fillPath = new Path2D();
    fillPath.arc(
      pos.x,
      pos.y - height,
      radius - (pathInfo.outlineOutset ?? 0),
      0,
      Math.PI * 2,
    );

    yield* RigidBody.renderPaths({
      info,
      shadowPath,
      heightPath: undefined as unknown as Path2D,
      fillPath,
      outlinePath,
      ...pathInfo,
      height: 0,
    });

    if (this.data.debug) {
      yield pass(LAYERS.DEBUG, ctx => {
        ctx.strokeStyle = '#f00';
        ctx.lineWidth = 0.5;
        ctx.beginPath();
        ctx.arc(this.pos.x, this.pos.y, this.radius, 0, Math.PI * 2);
        ctx.stroke();
      });
    }
  }

  override getState(runtime: LevelRuntime): Record<string, unknown> {
    const { prevPos, velocity, constraint, inWater, waterAnimation } = this;
    return {
      ...super.getState(runtime),
      prevPos,
      velocity,
      constraint,
      inWater,
      waterAnimation,
    };
  }

  override loadState(
    state: Record<string, unknown>,
    runtime: LevelRuntime,
  ): void {
    super.loadState(state, runtime);
    const { prevPos, velocity, constraint, inWater, waterAnimation } = state;
    this.prevPos = prevPos as Vector2;
    this.velocity = velocity as Vector2;
    this.constraint = constraint as Constraint | null;
    this.inWater = inWater as boolean;
    this.waterAnimation = waterAnimation as number;
  }

  override editorScale(scale: Vector2): void {
    this.set(
      // @ts-expect-error abstract classes don't work well with generic schemas
      'radius',
      (this.radius * (Math.abs(scale.x) + Math.abs(scale.y))) / 2,
    );
  }

  override sceneReset(runtime: LevelRuntime): void {
    super.sceneReset(runtime);
    this.velocity = this.data.velocity;
    this.prevPos = this.data.position;
  }

  squash() {
    this.inWater = true;
    this.velocity = new Vector2(0, 0);
  }
}
