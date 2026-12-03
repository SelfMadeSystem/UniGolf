import { type LevelConfig, levelConfigSchema } from './levelConfig';
import {
  deserializeLevelObject,
  serializeLevelObject,
  serializedLevelObject,
} from './levelObjectRegistry';
import type { LevelObject } from './objects/levelObject';
import z from 'zod';

export type LevelDefinition = {
  objects: LevelObject<any>[];
  config: LevelConfig;
};

export const serializedLevelSchema = z.object({
  objects: z.array(serializedLevelObject),
  config: levelConfigSchema,
});
export type SerializedLevel = z.infer<typeof serializedLevelSchema>;

export function serializeLevel(level: LevelDefinition): SerializedLevel {
  return {
    objects: level.objects.map(obj => serializeLevelObject(obj)),
    config: level.config,
  };
}

export function deserializeLevel(serialized: SerializedLevel): LevelDefinition {
  return {
    objects: serialized.objects.map(obj => deserializeLevelObject(obj)),
    config: serialized.config,
  };
}
