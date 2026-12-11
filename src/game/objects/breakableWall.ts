import { LAYERS } from '../levelConfig';
import { registerLevelObject } from '../levelObjectRegistry';
import type { PathInfo } from './levelObject';
import { PolyObject, PolyObjectSchema } from './polyObject';
import type { RigidBody } from './rigidBody';
import type { LevelRuntime } from '@/game/levelRuntime';
import { getCacheBitmap } from '@/render/canvasCache';
import type { RenderInfo, RenderPass } from '@/render/drawable';
import { numberSchema, rgbSchema } from '@/utils/data';
import { createRepeatingPattern } from '@/utils/drawUtils';
import { Vector2 } from '@/utils/vec';
import z from 'zod';

export const WallSchema = PolyObjectSchema.extend({
  wallColor: rgbSchema.default('#388164'),
  wallOutlineColor: rgbSchema.default('#29694f'),
  boost: numberSchema.default(0),
});

const CANVAS_SIZE = new Vector2(50, 50);

export class BreakableWall extends PolyObject<typeof WallSchema> {
  static override schema = WallSchema;

  constructor(options: z.input<typeof WallSchema>) {
    super(options);
  }

  override get isSolid() {
    return true;
  }

  override getPathInfo(info: RenderInfo): PathInfo {
    const { wallHeight, outlineWidth } = info.config;
    return {
      heightLayer: LAYERS.WALL_HEIGHT,
      outlineLayer: LAYERS.WALL_OUTLINE,
      fillLayer: LAYERS.WALL_FILL,
      outlineColor: this.data.wallOutlineColor,
      fillColor: createRepeatingPattern(
        info.ctx,
        getCacheBitmap(
          `breakableWall:${this.data.wallColor}`,
          (ctx, scale, size) => {
            const inset = scale;
            const xy = new Vector2(size.x - inset * 2, size.y / 2 - inset * 2);
            ctx.fillStyle = '#000';
            ctx.fillRect(0, 0, size.x, size.y);
            ctx.fillStyle = this.data.wallColor;
            ctx.globalAlpha = 0.75;
            ctx.fillRect(0, 0, size.x, size.y);
            ctx.globalAlpha = 1;
            ctx.fillRect(inset, inset, ...xy.a);
            ctx.fillRect(size.x / 2 + inset, size.y / 2 + inset, ...xy.a);
            ctx.fillRect(-size.x / 2 + inset, size.y / 2 + inset, ...xy.a);
          },
          CANVAS_SIZE,
          info.dprZoom,
        ),
        info.dprZoom,
        CANVAS_SIZE,
        new Vector2(0, -wallHeight),
      ),
      height: wallHeight,
      shadow: true,
      outlineOutset: -outlineWidth,
    };
  }

  override render(info: RenderInfo): Iterable<RenderPass> {
    return this.polyRender(info);
  }

  override onCollision(rigidBody: RigidBody<any>, runtime: LevelRuntime) {
    runtime.objects.remove(this);
    if (this.data.boost === 0 || rigidBody.velocity.lenSq() === 0) return;

    rigidBody.velocity = rigidBody.velocity.setLength(this.data.boost);
  }
}
registerLevelObject('breakableWall', BreakableWall);
