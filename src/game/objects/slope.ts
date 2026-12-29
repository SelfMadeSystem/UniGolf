import { LAYERS } from '../levelConfig';
import { registerLevelObject } from '../levelObjectRegistry';
import { PolyObject, PolyObjectSchema } from './polyObject';
import type { RigidBody } from './rigidBody';
import { type RenderInfo, type RenderPass } from '@/render/drawable';
import type { StyleCapabilities, StyleProfile } from '@/render/style';
import { wallStyleProfile } from '@/render/styles/wallStyle';
import { NormalVec2Schema, numberSchema } from '@/utils/data';
import { Vector2 } from '@/utils/vec';
import z from 'zod';

export const SlopeSchema = PolyObjectSchema.extend({
  slopeDirection: NormalVec2Schema.default(new Vector2(0, 1)),
  slopeForce: numberSchema.positive().default(2.5).meta({ step: 0.1 }),
});

export class Slope extends PolyObject<typeof SlopeSchema> {
  static override schema = SlopeSchema;
  static override styleProfile: StyleProfile = {
    ...wallStyleProfile,
    defaultPreset: 'slope',
    capabilities: [...wallStyleProfile.capabilities, 'direction'],
    defaults: {
      'top-outline': {
        layer: LAYERS.FLOOR_OBJECTS_3,
        color: '#7c4a31',
        width: 2,
      },
      'top-fill': { layer: LAYERS.FLOOR_OBJECTS_1, color: '#a67857' },
      'direction-repeating': { layer: LAYERS.FLOOR_OBJECTS_2 },
    },
  };

  constructor(options: z.input<typeof SlopeSchema>) {
    super(options);
  }

  override get isSolid(): boolean {
    return false;
  }

  override *render(info: RenderInfo): Iterable<RenderPass> {
    yield* this.polyRender(info);
  }

  override getCapabilities(info: RenderInfo): Partial<StyleCapabilities> {
    return {
      ...super.getCapabilities(info),
      direction: this.data.slopeDirection,
    };
  }

  override onIntersects(rigidBody: RigidBody<any>): void {
    const dir = this.data.slopeDirection.setLength(this.data.slopeForce);
    rigidBody.velocity = rigidBody.velocity.add(dir);
  }

  override editorRotateShapeCCW(): void {
    super.editorRotateShapeCCW();
    this.set('slopeDirection', this.data.slopeDirection.cw90());
  }

  override editorRotateShapeCW(): void {
    super.editorRotateShapeCW();
    this.set('slopeDirection', this.data.slopeDirection.ccw90());
  }
}
registerLevelObject('slope', Slope);
