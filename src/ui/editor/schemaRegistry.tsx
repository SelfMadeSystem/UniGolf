import type { ComponentType } from 'react';
import z, { type GlobalMeta } from 'zod';
import type { $ZodTypeDef } from 'zod/v4/core';

export type FieldComponentProps<Z extends z.ZodType = z.ZodType> = {
  value: z.output<Z>;
  onChange: (v: z.output<Z>, undo?: () => void, redo?: () => void) => void;
  schema: Z;
  object: unknown;
  meta?: GlobalMeta;
};

export type FieldComponent<Z extends z.ZodType = z.ZodType> = ComponentType<
  FieldComponentProps<Z>
>;
type ZodTypeEnum = $ZodTypeDef['type'];

const componentRegistry = z.registry<{ comp: FieldComponent }>();
const zodTypeMap = new Map<ZodTypeEnum, FieldComponent>();

export function registerSchemaComponent<Z extends z.ZodType>(
  schema: Z,
  comp: FieldComponent<Z>,
) {
  // for some reason, this is crashing the TypeScript compiler
  (componentRegistry as any).add(schema, { comp });
}

export function registerZodTypeComponent<Z extends z.ZodType>(
  zodType: Z['type'],
  comp: FieldComponent<Z>,
) {
  zodTypeMap.set(zodType, comp as FieldComponent);
}

export function getSchemaComponent(schema: z.ZodType): FieldComponent | null {
  const meta = schema.meta();
  if (meta && 'hidden' in meta && meta.hidden) {
    // this schema won't be in the registry, so it should stay hidden if we don't unwrap it
    return null;
  }
  // .has doesn't behave the same as .get for some reason
  if (componentRegistry.get(schema)) {
    return (componentRegistry.get(schema)?.comp as FieldComponent) ?? null;
  }
  if (zodTypeMap.has(schema.type)) {
    return zodTypeMap.get(schema.type) ?? null;
  }
  if ('unwrap' in schema && typeof schema.unwrap === 'function') {
    return getSchemaComponent(schema.unwrap());
  }
  return null;
}

export function unwrapSchema<Z extends z.ZodType>(schema: Z): Z {
  if ('unwrap' in schema && typeof schema.unwrap === 'function') {
    return unwrapSchema(schema.unwrap() as Z);
  }
  return schema;
}
