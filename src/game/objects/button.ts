import { LAYERS } from '../levelConfig';
import { registerLevelObject } from '../levelObjectRegistry';
import type { LevelRuntime } from '../levelRuntime';
import type { LevelObject } from './levelObject';
import { PolyObject, PolyObjectSchema } from './polyObject';
import type { RigidBody } from './rigidBody';
import type { Triggerable } from './triggerable';
import { type RenderInfo, type RenderPass } from '@/render/drawable';
import type { StyleCapabilities, StyleProfile } from '@/render/style';
import { wallStyleProfile } from '@/render/styles/wallStyle';
import { booleanSchema, objectIdSchema } from '@/utils/data';
import { clamp, lerp } from '@/utils/mathUtils';
import z from 'zod';

export const ButtonSchema = PolyObjectSchema.extend({
  once: booleanSchema.default(true),
  pressDuration: z.number().default(10),
  triggers: z
    .array(
      objectIdSchema.optional().meta({
        filter: (obj: LevelObject<any>) => 'trigger' in obj,
      }),
    )
    .default([]),
});

export class Button extends PolyObject<typeof ButtonSchema> {
  static override schema = ButtonSchema;
  static override styleProfile: StyleProfile = {
    ...wallStyleProfile,
    capabilities: [
      ...wallStyleProfile.capabilities,
      'ticksSinceTrigger',
      'ticksSinceActivation',
    ],
    defaultPreset: 'button',
    defaults: {
      'height-fill': { layer: LAYERS.OBJECTS_2, color: '#520000' },
      'top-fill-activation': {
        layer: LAYERS.OBJECTS_3,
        baseColor: '#ff3221',
        activeColor: '#ff8221',
      },
      'top-fill-trigger': {
        layer: LAYERS.OBJECTS_3,
        baseColor: '#ff3221',
        triggeredColor: '#520202',
      },
      'floor-stroke': { color: '#555555' },
    },
  };

  override get isSolid(): boolean {
    return false;
  }

  public pressed = false;
  public pressTicks = -1;
  public activationTicks = -1;

  constructor(options: z.input<typeof ButtonSchema>) {
    super(options);
  }

  override getRenderHeight(info: RenderInfo): number {
    const progress = clamp(
      (this.pressTicks + info.tickInterp) / this.data.pressDuration,
      0,
      1,
    );
    return lerp(info.config.buttonHeight, 0, progress);
  }

  override getCapabilities(info: RenderInfo): Partial<StyleCapabilities> {
    return {
      ...super.getCapabilities(info),
      ticksSinceTrigger: this.pressTicks,
      ticksSinceActivation: this.activationTicks,
    };
  }

  override render(info: RenderInfo): Iterable<RenderPass> {
    return this.polyRender(info);
  }

  override onIntersects(
    rigidBody: RigidBody<any>,
    runtime: LevelRuntime,
  ): void {
    if (this.data.once) {
      if (this.pressed) return;
      this.pressed = true;
    }
    this.activationTicks = 0;
    for (const triggerId of this.data.triggers) {
      if (!triggerId) continue;
      const trigger = runtime.objects.getById(triggerId);
      if (!trigger) continue;
      if (!('trigger' in trigger)) continue;
      (trigger as Triggerable).trigger(runtime);
    }
  }

  override tick(runtime: LevelRuntime): void {
    super.tick(runtime);
    if (this.data.once && this.pressed) {
      this.pressTicks++;
    }
    if (this.activationTicks >= 0) {
      this.activationTicks++;
    }
  }

  override getState(runtime: LevelRuntime): Record<string, unknown> {
    return {
      ...super.getState(runtime),
      pressed: this.pressed,
      pressTicks: this.pressTicks,
    };
  }

  override loadState(
    state: Record<string, unknown>,
    runtime: LevelRuntime,
  ): void {
    super.loadState(state, runtime);
    this.pressed = state.pressed as boolean;
    this.pressTicks = state.pressTicks as number;
  }

  override sceneReset(runtime: LevelRuntime): void {
    super.sceneReset(runtime);
    this.pressed = false;
    this.pressTicks = -1;
  }
}
registerLevelObject('button', Button);
