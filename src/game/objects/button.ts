import { LAYERS } from '../levelConfig';
import { registerLevelObject } from '../levelObjectRegistry';
import type { LevelRuntime } from '../levelRuntime';
import type { LevelObject, PathInfo } from './levelObject';
import { PolyObject, PolyObjectSchema } from './polyObject';
import type { RigidBody } from './rigidBody';
import type { Triggerable } from './triggerable';
import { type RenderInfo, type RenderPass, pass } from '@/render/drawable';
import { blendColors } from '@/utils/colorUtils';
import { booleanSchema, objectIdSchema, rgbSchema } from '@/utils/data';
import { lerp } from '@/utils/mathUtils';
import { path2d } from '@/utils/pathUtils';
import z from 'zod';

// Progress added per tick while animating the button press
const PRESS_SPEED = 0.2;

export const ButtonSchema = PolyObjectSchema.extend({
  buttonColor: rgbSchema.default('#ff3221'),
  buttonPressedColor: rgbSchema.default('#520202'),
  buttonShadeColor: rgbSchema.default('#520000'),
  buttonOutlineColor: rgbSchema.default('#555555'),
  once: booleanSchema.default(true),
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

  override get isSolid(): boolean {
    return false;
  }

  public pressed = false;
  public pressProgress = 0;

  constructor(options: z.input<typeof ButtonSchema>) {
    super(options);
  }

  override *render(info: RenderInfo): Iterable<RenderPass> {
    yield* this.polyRender(info);
    const polys = this.getRenderPolygons();
    const path = path2d(polys);
    yield pass(LAYERS.FLOOR_OBJECTS_1, ctx => {
      ctx.strokeStyle = this.data.buttonOutlineColor;
      ctx.lineJoin = 'round';
      ctx.lineWidth = 6;
      ctx.stroke(path);
    });
  }

  override onIntersects(
    rigidBody: RigidBody<any>,
    runtime: LevelRuntime,
  ): void {
    if (this.data.once) {
      if (this.pressed) return;
      this.pressed = true;
    }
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
    if (this.data.once && this.pressed && this.pressProgress < 1) {
      this.pressProgress = Math.min(1, this.pressProgress + PRESS_SPEED);
    }
  }

  override getPathInfo(info: RenderInfo): PathInfo {
    const { outlineWidth, waterWallHeight, buttonHeight } = info.config;
    let progress = 0;
    if (this.data.once && this.pressed) {
      const interp = info.playing ? info.tickInterp : 0;
      progress = Math.min(1, this.pressProgress + PRESS_SPEED * interp);
    }
    return {
      heightLayer: LAYERS.WALL_HEIGHT,
      outlineLayer: LAYERS.OBJECTS_2,
      fillLayer: LAYERS.OBJECTS_3,
      outlineColor: this.data.buttonShadeColor,
      fillColor:
        progress > 0
          ? blendColors(
              this.data.buttonColor,
              this.data.buttonPressedColor,
              progress,
            )
          : this.data.buttonColor,
      height: lerp(buttonHeight, 0, progress),
      shadow: false,
      outlineOutset: -outlineWidth,
      waterWallHeight: waterWallHeight - outlineWidth,
    };
  }

  override getState(runtime: LevelRuntime): Record<string, unknown> {
    return {
      ...super.getState(runtime),
      pressed: this.pressed,
      pressProgress: this.pressProgress,
    };
  }

  override loadState(
    state: Record<string, unknown>,
    runtime: LevelRuntime,
  ): void {
    super.loadState(state, runtime);
    this.pressed = state.pressed as boolean;
    this.pressProgress = state.pressProgress as number;
  }

  override sceneReset(runtime: LevelRuntime): void {
    super.sceneReset(runtime);
    this.pressed = false;
    this.pressProgress = 0;
  }
}
registerLevelObject('button', Button);
