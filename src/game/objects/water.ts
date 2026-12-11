import { LAYERS } from '../levelConfig';
import { registerLevelObject } from '../levelObjectRegistry';
import type { PathInfo } from './levelObject';
import { PolyObject, PolyObjectSchema } from './polyObject';
import type { RigidBody } from './rigidBody';

export const WaterSchema = PolyObjectSchema.extend({});

export class Water extends PolyObject<typeof WaterSchema> {
  static override schema = WaterSchema;

  override get isSolid(): boolean {
    return false;
  }

  override getPathInfo(): PathInfo {
    return {
      heightLayer: 0,
      outlineLayer: 0,
      fillLayer: LAYERS.WATER_FILL,
      outlineColor: 'transparent',
      fillColor: 'transparent',
      height: 0,
      outlineOutset: 0,
      shadow: true,
    };
  }

  override intersectsRigidBody(rigidBody: RigidBody<any>): boolean {
    return this.isPointInside(rigidBody.pos);
  }

  override onIntersects(rigidBody: RigidBody<any>): void {
    rigidBody.inWater = true;
  }
}
registerLevelObject('water', Water);
