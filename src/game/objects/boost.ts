import { LAYERS } from '../levelConfig';
import { registerLevelObject } from '../levelObjectRegistry';
import { PolyObject, PolyObjectSchema } from './polyObject';
import type { RigidBody } from './rigidBody';
import type { LevelRuntime } from '@/game/levelRuntime';
import { type RenderInfo, type RenderPass } from '@/render/drawable';
import type { StyleCapabilities, StyleProfile } from '@/render/style';
import { wallStyleProfile } from '@/render/styles/wallStyle';
import { numberSchema } from '@/utils/data';
import z from 'zod';

export const BoostSchema = PolyObjectSchema.extend({
  speed: numberSchema.default(60),
});

export class Boost extends PolyObject<typeof BoostSchema> {
  static override schema = BoostSchema;
  static override styleProfile: StyleProfile = {
    capabilities: [...wallStyleProfile.capabilities, 'ticksSinceActivation'],
    defaultPreset: 'boost',
    defaults: {
      'top-outline': { layer: LAYERS.FLOOR_OBJECTS_1, color: '#00ff00' },
      'top-fill-activation': {
        layer: LAYERS.FLOOR_OBJECTS_2,
        baseColor: '#66ff00',
        activeColor: '#ffff00',
      },
    },
  };
  public lastBoost: number = -1;

  override get isSolid(): boolean {
    return false;
  }

  constructor(options: z.input<typeof BoostSchema>) {
    super(options);
  }

  override tick(runtime: LevelRuntime): void {
    super.tick(runtime);
    if (this.lastBoost >= 0) {
      this.lastBoost++;
    }
  }

  override getCapabilities(info: RenderInfo): Partial<StyleCapabilities> {
    return {
      ...super.getCapabilities(info),
      ticksSinceActivation: this.lastBoost,
    };
  }

  override *render(info: RenderInfo): Iterable<RenderPass> {
    yield* this.polyRender(info);
  }

  override onIntersects(rigidBody: RigidBody<any>): void {
    if (rigidBody.velocity.lenSq() === 0) return;

    rigidBody.velocity = rigidBody.velocity.setLength(this.data.speed);
    this.lastBoost = 0;
  }

  override getState(runtime: LevelRuntime): Record<string, unknown> {
    return {
      ...super.getState(runtime),
      boostTime: this.lastBoost,
    };
  }

  override loadState(
    state: Record<string, unknown>,
    runtime: LevelRuntime,
  ): void {
    super.loadState(state, runtime);
    this.lastBoost = state.boostTime as number;
  }
}
registerLevelObject('boost', Boost);
