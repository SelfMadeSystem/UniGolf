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

export const ConveyorBeltSchema = PolyObjectSchema.extend({
  conveyorDirection: NormalVec2Schema.default(new Vector2(1, 0)),
  conveyorSpeed: numberSchema.nonnegative().default(10),
  conveyorAccel: numberSchema.nonnegative().default(0.75).meta({ step: 0.01 }),
});

export class ConveyorBelt extends PolyObject<typeof ConveyorBeltSchema> {
  static override schema = ConveyorBeltSchema;
  static override styleProfile: StyleProfile = {
    capabilities: [...wallStyleProfile.capabilities, 'direction', 'speed'],
    defaultPreset: 'conveyor',
    defaults: {
      'top-outline': {
        layer: LAYERS.FLOOR_OBJECTS_3,
        color: '#2f75c1',
        width: 2,
      },
      'top-fill': { layer: LAYERS.FLOOR_OBJECTS_1, color: '#468ce2' },
      'direction-repeating-moving': [
        {
          layer: LAYERS.FLOOR_OBJECTS_2,
          pattern:
            'M 0 0L 25 0M 0 25L 25 25M -4.166666666666667 0L 4.166666666666667 12.5L -4.166666666666667 25M 20.833333333333332 0L 29.166666666666668 12.5L 20.833333333333332 25',
          fill: '',
          stroke: '#2f75c1',
          lineWidth: 2,
        },
        {
          layer: LAYERS.FLOOR_OBJECTS_2,
          pattern: 'M17.5 12.5L12.5 5L7.5 5L12.5 12.5L7.5 20L12.5 20',
          fill: '#68a8f0',
        },
      ],
    },
  };

  constructor(options: z.input<typeof ConveyorBeltSchema>) {
    super(options);
  }

  override get isSolid(): boolean {
    return false;
  }

  override getCapabilities(info: RenderInfo): Partial<StyleCapabilities> {
    return {
      ...super.getCapabilities(info),
      direction: this.data.conveyorDirection.normalize(),
      speed: this.data.conveyorSpeed,
    };
  }

  override *render(info: RenderInfo): Iterable<RenderPass> {
    yield* this.polyRender(info);
  }

  override onIntersects(rigidBody: RigidBody<any>): void {
    const dir = this.data.conveyorDirection.normalize();
    const targetSpeed = this.data.conveyorSpeed;
    const accel = this.data.conveyorAccel * (targetSpeed || 1);

    const currentAlong = rigidBody.velocity.dot(dir);

    // Only speed up toward the belt's target speed.
    // Don't slow down balls that are already faster than the belt.
    const nextAlong =
      currentAlong < targetSpeed
        ? Math.min(currentAlong + accel, targetSpeed)
        : currentAlong;

    const parallel = dir.mult(currentAlong);
    const perpendicular = rigidBody.velocity.sub(parallel);

    rigidBody.velocity = perpendicular.add(dir.mult(nextAlong));
  }

  override editorRotateShapeCCW(): void {
    super.editorRotateShapeCCW();
    this.set('conveyorDirection', this.data.conveyorDirection.cw90());
  }

  override editorRotateShapeCW(): void {
    super.editorRotateShapeCW();
    this.set('conveyorDirection', this.data.conveyorDirection.ccw90());
  }
}
registerLevelObject('conveyorBelt', ConveyorBelt);
