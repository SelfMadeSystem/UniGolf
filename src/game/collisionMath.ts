import type { Segment } from '@/utils/line';
import type { Vector2 } from '@/utils/vec';

export type SimpleCollision = {
  normal: Vector2;
  step: number;
  overlap?: number;
};

export type RigidBodyInfo = {
  position: Vector2;
  velocity: Vector2;
  radius: number;
};

/**
 * Collision times use the supplied velocity as displacement over one tick.
 * Significant initial overlaps are intentionally left unresolved.
 */
export function rigidBodyCollision(
  rba: RigidBodyInfo,
  rbb: RigidBodyInfo,
  contactVelocityTolerance = 0,
): SimpleCollision | null {
  const relPos = rbb.position.sub(rba.position);
  const relVel = rbb.velocity.sub(rba.velocity);
  const radiusSum = rba.radius + rbb.radius;
  const relPosLenSq = relPos.lenSq();
  const radiusSumSq = radiusSum * radiusSum;

  if (relPosLenSq + 0.001 < radiusSumSq) return null;
  if (relVel.dot(relPos) >= 0) return null;

  const c = relPosLenSq - radiusSumSq;
  if (
    contactVelocityTolerance > 0 &&
    c <= 0 &&
    relVel.dot(relPos) >= -contactVelocityTolerance * Math.sqrt(relPosLenSq)
  )
    return null;

  if (relPosLenSq < radiusSumSq) {
    return { normal: relPos.normalize(), step: 0 };
  }

  const a = relVel.dot(relVel);
  const b = 2 * relPos.dot(relVel);
  const discriminant = b * b - 4 * a * c;

  if (discriminant < 0) return null;

  const step = (-b - Math.sqrt(discriminant)) / (2 * a);
  if (step < 0 || step > 1) return null;

  const collisionPointA = rba.position.add(rba.velocity.mult(step));
  const collisionPointB = rbb.position.add(rbb.velocity.mult(step));
  const normal = collisionPointB.sub(collisionPointA).normalize();

  if (step <= 1e-9 && relVel.dot(normal) >= -contactVelocityTolerance)
    return null;

  return { normal, step };
}

/**
 * The segment face is one-sided: its outward normal is clockwise from its
 * start-to-end direction. Endpoint collisions are checked from either side.
 */
export function segmentCollision(
  { position, velocity, radius }: RigidBodyInfo,
  segment: Segment,
  contactVelocityTolerance = 0,
): SimpleCollision | null {
  const segDir = segment.normalizedDirection();
  const segNormal = segDir.cw90();
  let earliestCollision: SimpleCollision | null = null;

  const relativePos = position.sub(segment.start);
  const velAlongNormal = velocity.dot(segNormal);
  const distAlongNormal = relativePos.dot(segNormal);

  if (velAlongNormal < 0) {
    const timeToCollision = (radius - distAlongNormal) / velAlongNormal;
    if (
      timeToCollision >= 0 &&
      timeToCollision <= 1 &&
      (timeToCollision > 1e-9 || velAlongNormal < -contactVelocityTolerance)
    ) {
      const collisionPoint = position.add(velocity.mult(timeToCollision));
      const segStartToCollision = collisionPoint.sub(segment.start);
      const projLength = segStartToCollision.dot(segDir);
      if (projLength >= 0 && projLength <= segment.length()) {
        earliestCollision = {
          normal: segNormal,
          step: timeToCollision,
        };
      }
    }
  }

  const endpointCollision = (endpoint: Vector2) => {
    const a = velocity.lenSq();
    if (a === 0) return null;

    const relative = position.sub(endpoint);
    const b = 2 * relative.dot(velocity);
    const c = relative.lenSq() - radius * radius;
    const discriminant = b * b - 4 * a * c;
    if (discriminant < 0) return null;

    const sqrtDiscriminant = Math.sqrt(discriminant);
    const t1 = (-b - sqrtDiscriminant) / (2 * a);
    const t2 = (-b + sqrtDiscriminant) / (2 * a);
    const step = t1 >= 0 && t1 <= 1 ? t1 : t2 >= 0 && t2 <= 1 ? t2 : null;
    if (step === null) return null;

    const hit = position.add(velocity.mult(step));
    const normal = hit.sub(endpoint).normalize();
    if (
      velocity.dot(normal) >= 0 ||
      (step <= 1e-9 && velocity.dot(normal) >= -contactVelocityTolerance)
    )
      return null;

    return { normal, step };
  };

  const startCollision = endpointCollision(segment.start);
  if (
    startCollision &&
    (!earliestCollision || startCollision.step < earliestCollision.step)
  ) {
    earliestCollision = startCollision;
  }

  const endCollision = endpointCollision(segment.end);
  if (
    endCollision &&
    (!earliestCollision || endCollision.step < earliestCollision.step)
  ) {
    earliestCollision = endCollision;
  }

  return earliestCollision;
}

export function polyCollision(
  body: RigidBodyInfo,
  segments: Segment[],
  contactVelocityTolerance = 0,
): SimpleCollision | null {
  let earliestCollision: SimpleCollision | null = null;

  for (const segment of segments) {
    const collision = segmentCollision(body, segment, contactVelocityTolerance);
    if (
      collision &&
      (!earliestCollision || collision.step < earliestCollision.step)
    ) {
      earliestCollision = collision;
    }
  }

  return earliestCollision;
}
