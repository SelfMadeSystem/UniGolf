import { Vector2 } from '@/utils/vec';
import z from 'zod';

export const Vec2Schema = z.codec(
  z.union([
    z.object({
      x: z.number(),
      y: z.number(),
    }),
    z.tuple([z.number(), z.number()]),
  ]),
  z.instanceof(Vector2),
  {
    decode(input) {
      return new Vector2(input);
    },
    encode(vec: Vector2) {
      return { x: vec.x, y: vec.y };
    },
  },
);

export const NormalVec2Schema = z.codec(
  z.union([
    z.object({
      x: z.number(),
      y: z.number(),
    }),
    z.tuple([z.number(), z.number()]),
  ]),
  z.instanceof(Vector2),
  {
    decode(input) {
      return new Vector2(input).normalize();
    },
    encode(vec: Vector2) {
      return { x: vec.x, y: vec.y };
    },
  },
);

export const RelAbsVec2Schema = z.object({
  vec: Vec2Schema,
  relative: z.boolean(),
});

// for use in MovingWall
export const InstantRelAbsVec2Schema = RelAbsVec2Schema.extend({
  instant: z.boolean(),
});

// TODO: Make a proper color component
export const rgbSchema = z.string();
// .regex(/^#([0-9a-fA-F]{3}|[0-9a-fA-F]{4}|[0-9a-fA-F]{6}|[0-9a-fA-F]{8})$/);

export const polyShapeSchema = z.union([
  z.literal('rectangle'),
  z.literal('triangle'),
  z.literal('quarterCircle'),
  z.literal('inverseQuarterCircle'),
  z.literal('circle'),
  z.array(z.array(Vec2Schema)),
]);

export const floorShapeSchema = z.array(z.array(Vec2Schema));

export const rotationSchema = z.union([
  z.literal(0),
  z.literal(90),
  z.literal(180),
  z.literal(270),
]);

export const lineJoinSchema = z.union([
  z.literal('miter'),
  z.literal('round'),
  z.literal('bevel'),
]);
export const lineCapSchema = z.union([
  z.literal('butt'),
  z.literal('round'),
  z.literal('square'),
]);

export const numberSchema = z.number();
export const booleanSchema = z.boolean();
export const stringSchema = z.string();
/** Validated at runtime since it's non-trivial to enforce at compile or schema level */
export const objectIdSchema = z.nanoid();
