import {
  type RigidBodyInfo,
  type SimpleCollision,
  polyCollision,
  rigidBodyCollision,
} from './collisionMath';
import type { LevelRuntime } from './levelRuntime';
import { KinematicObject } from './objects/kinematicObject';
import type { LevelObject } from './objects/levelObject';
import { PolyObject } from './objects/polyObject';
import { RigidBody } from './objects/rigidBody';
import { Vector2 } from '@/utils/vec';

export {
  type RigidBodyInfo,
  type SimpleCollision,
  polyCollision,
  rigidBodyCollision,
  segmentCollision,
} from './collisionMath';

export type RigidCollision = SimpleCollision & {
  kind: 'rigid';
  body: RigidBody<any>;
  object: RigidBody<any>;
};

export type PolyCollision = SimpleCollision & {
  kind: 'poly';
  body: RigidBody<any>;
  object: PolyObject<any>;
};

export type KinematicCollision = SimpleCollision & {
  kind: 'kinematic';
  body: RigidBody<any>;
  object: KinematicObject<any>;
};

export type ObjectCollision =
  RigidCollision | PolyCollision | KinematicCollision;

function getRigidCollision(
  info: RigidBodyInfo,
  body: RigidBody,
  obj: RigidBody,
): RigidCollision | undefined {
  if (
    !body.canCollide(obj) ||
    !body.getMovementAABB().intersects(obj.getMovementAABB())
  )
    return;
  const infoB = {
    position: obj.pos,
    velocity: obj.velocity,
    radius: obj.radius,
  };
  const result = rigidBodyCollision(info, infoB);
  if (!result) return;
  return { ...result, body: body, object: obj, kind: 'rigid' };
}

function getKinematicCollision(
  info: RigidBodyInfo,
  body: RigidBody,
  obj: KinematicObject,
): KinematicCollision | undefined {
  if (!obj.isSolid) return;
  if (!body.getMovementAABB().intersects(obj.getMovementAABB())) return;
  const result = polyCollision(
    {
      ...info,
      velocity: body.velocity.sub(obj.velocity),
    },
    obj.getSegments(),
  );
  if (!result) return;
  return { ...result, body, object: obj, kind: 'kinematic' };
}

function getPolyCollision(
  info: RigidBodyInfo,
  body: RigidBody,
  obj: PolyObject,
): PolyCollision | undefined {
  if (!obj.isSolid) return;
  if (!body.getMovementAABB().intersects(obj.getAABB())) return;
  const result = polyCollision(info, obj.getSegments());
  if (!result) return;
  return { ...result, body, object: obj, kind: 'poly' };
}

function getCollision(
  info: RigidBodyInfo,
  body: RigidBody,
  obj: LevelObject<any>,
): ObjectCollision | undefined {
  if (obj instanceof RigidBody) return getRigidCollision(info, body, obj);
  if (obj instanceof KinematicObject)
    return getKinematicCollision(info, body, obj);
  if (obj instanceof PolyObject) return getPolyCollision(info, body, obj);
}

function getLevelCollision(
  body: RigidBody,
  level: LevelRuntime,
): ObjectCollision | null {
  let earliestCollision: ObjectCollision | null = null;
  const aabb = body.getMovementAABB();
  const infoA = {
    position: body.pos,
    velocity: body.velocity,
    radius: body.radius,
  };

  for (const obj of level.objects.queryByBBox(aabb)) {
    if (obj === body) continue;

    let collision: ObjectCollision | undefined = getCollision(infoA, body, obj);

    if (
      collision &&
      (!earliestCollision || collision.step < earliestCollision.step)
    ) {
      earliestCollision = collision;
    }
  }

  return earliestCollision;
}

export function resolveRigidCollision(collision: RigidCollision): void {
  const { body: objectA, object: objectB, normal, overlap } = collision;

  if (overlap) {
    // Separate the objects to resolve overlap
    // const totalRadius = objectA.radius + objectB.radius;
    const separationA = normal.mult(overlap);
    const separationB = normal.mult(-overlap);
    objectA.pos = objectA.pos.add(separationA);
    objectB.pos = objectB.pos.add(separationB);
    return;
  }

  const relativeVelocity = objectB.velocity.sub(objectA.velocity);
  const velAlongNormal = relativeVelocity.dot(normal);
  if (velAlongNormal > 0) return;

  const impulseMagnitude =
    (-2 * velAlongNormal) / (1 / objectA.totalMass + 1 / objectB.totalMass);
  const impulse = normal.mult(impulseMagnitude);

  objectA.velocity = objectA.velocity.sub(impulse.div(objectA.totalMass));
  objectB.velocity = objectB.velocity.add(impulse.div(objectB.totalMass));
}

export function resolvePolyCollision(
  collision: PolyCollision,
  runtime: LevelRuntime,
): void {
  const { body, normal, object } = collision;
  const velAlongNormal = body.velocity.dot(normal);
  if (velAlongNormal > 0) return;

  body.velocity = body.velocity.sub(
    normal.mult((1 + object.bounciness) * velAlongNormal),
  );
  if (!body.getConstraint()) object.onCollision(body, runtime);
}

export function resolveKinematicCollision(
  collision: KinematicCollision,
  runtime: LevelRuntime,
): void {
  const { body, normal, object } = collision;
  const vRelBefore = body.velocity.sub(object.velocity);
  const velAlongNormal = vRelBefore.dot(normal);
  if (velAlongNormal > 0) return;
  const bodyNormal = body.velocity.dot(normal);
  const surfaceNormal = object.velocity.dot(normal);

  const outgoingNormal = Math.max(
    surfaceNormal,
    -object.bounciness * bodyNormal +
      object.transfer * (1 + object.bounciness) * surfaceNormal,
  );

  body.velocity = body.velocity.add(normal.mult(outgoingNormal - bodyNormal));
  if (!body.getConstraint()) object.onCollision(body, runtime);
}

export function resolveCollision(
  collision: ObjectCollision,
  runtime: LevelRuntime,
): void {
  switch (collision.kind) {
    case 'rigid':
      resolveRigidCollision(collision);
      break;
    case 'poly':
      resolvePolyCollision(collision, runtime);
      break;
    case 'kinematic':
      resolveKinematicCollision(collision, runtime);
      break;
  }
}

type ContactConstraint = {
  normal: Vector2;
  minVelocity: number;
};

const CONTACT_TOLERANCE = 1e-7;
const VELOCITY_TOLERANCE = 1e-9;
const MAX_COLLISIONS_PER_BODY = 256;

function isSquished(body: RigidBody, level: LevelRuntime): boolean {
  const contacts: ContactConstraint[] = [];
  const tolerance = CONTACT_TOLERANCE * Math.max(1, body.radius);

  for (const obj of level.objects.queryByBBox(
    body.getBaseAABB().expand(tolerance),
  )) {
    if (!(obj instanceof PolyObject) || !obj.isSolid) continue;

    const surfaceVelocity =
      obj instanceof KinematicObject ? obj.velocity : new Vector2(0, 0);
    for (const segment of obj.getSegments()) {
      const direction = segment.direction();
      const lengthSq = direction.lenSq();
      const projection =
        lengthSq === 0
          ? 0
          : body.pos.sub(segment.start).dot(direction) / lengthSq;
      const offset = body.pos.sub(segment.closestPointTo(body.pos));
      const distance = offset.length();
      if (Math.abs(distance - body.radius) > tolerance || distance === 0)
        continue;

      const normal = offset.div(distance);
      if (
        lengthSq > 0 &&
        projection >= 0 &&
        projection <= 1 &&
        normal.dot(direction.cw90()) < 0
      )
        continue;

      contacts.push({ normal, minVelocity: normal.dot(surfaceVelocity) });
    }
  }

  // Find a velocity satisfying every contact's non-penetration half-plane.
  let velocity = new Vector2(0, 0);
  for (let i = 0; i < contacts.length; i++) {
    const contact = contacts[i]!;
    if (
      velocity.dot(contact.normal) >=
      contact.minVelocity - VELOCITY_TOLERANCE
    )
      continue;

    const origin = contact.normal.mult(contact.minVelocity);
    const tangent = contact.normal.ccw90();
    let lower = -Infinity;
    let upper = Infinity;
    for (let j = 0; j < i; j++) {
      const previous = contacts[j]!;
      const coefficient = previous.normal.dot(tangent);
      const required = previous.minVelocity - previous.normal.dot(origin);
      if (Math.abs(coefficient) < 1e-12) {
        if (required > VELOCITY_TOLERANCE) return true;
      } else if (coefficient > 0) {
        lower = Math.max(lower, required / coefficient);
      } else {
        upper = Math.min(upper, required / coefficient);
      }
    }
    if (lower > upper + VELOCITY_TOLERANCE) return true;
    const alongTangent = Math.max(
      lower,
      Math.min(upper, velocity.dot(tangent)),
    );
    velocity = origin.add(tangent.mult(alongTangent));
  }
  return false;
}

export function stepPhysics(level: LevelRuntime): void {
  resetPhysicsProperties(level);

  let timeRemaining = 1;
  const squishedBodies = new Set<RigidBody>();
  const collisionLimit =
    MAX_COLLISIONS_PER_BODY *
    Math.max(1, level.objects.getByType<RigidBody>(RigidBody).length);
  let collisionCount = 0;

  while (timeRemaining > 0) {
    let earliestCollision: ObjectCollision | null = null;

    for (const obj of level.objects.getByType<RigidBody>(RigidBody)) {
      if (squishedBodies.has(obj)) continue;
      const collision = getLevelCollision(obj, level);
      if (
        collision &&
        collision.step <= timeRemaining &&
        (!earliestCollision || collision.step < earliestCollision.step)
      ) {
        earliestCollision = collision;
      }
    }

    if (!earliestCollision) {
      // No collisions, move all objects by their full velocity
      moveBodies(level, timeRemaining);
      break;
    }

    if (collisionCount >= collisionLimit) {
      console.warn(
        'Physics collision limit reached; leaving the rest of the tick unadvanced.',
      );
      break;
    }

    // Move all objects up to the point of collision
    const step = earliestCollision.step;
    moveBodies(level, step);

    // Resolve the collision
    resolveCollision(earliestCollision, level);

    timeRemaining -= step;
    collisionCount++;
    const { body, kind } = earliestCollision;
    if (timeRemaining > 0 && kind !== 'rigid' && isSquished(body, level)) {
      body.squash();
      squishedBodies.add(body);
    }
  }

  for (const obj of level.objects.getByType<RigidBody>(RigidBody)) {
    obj.postPhysics(level);
  }
}

function resetPhysicsProperties(level: LevelRuntime) {
  for (const obj of level.objects.getByType<RigidBody>(RigidBody)) {
    obj.startTickPos = obj.pos;
    obj.velocityAccum = new Vector2(0, 0);
  }
  for (const obj of level.objects.getByType<KinematicObject>(KinematicObject)) {
    obj.startTickPos = obj.posDelta;
    obj.velocityAccum = new Vector2(0, 0);
  }
}

function moveBodies(level: LevelRuntime, step: number) {
  for (const obj of level.objects.getByType<RigidBody>(RigidBody)) {
    obj.velocityAccum = obj.velocityAccum.add(obj.velocity.mult(step));
    obj.pos = obj.startTickPos.add(obj.velocityAccum);
  }
  for (const obj of level.objects.getByType<KinematicObject>(KinematicObject)) {
    obj.velocityAccum = obj.velocityAccum.add(obj.velocity.mult(step));
    obj.posDelta = obj.startTickPos.add(obj.velocityAccum);
  }
}
