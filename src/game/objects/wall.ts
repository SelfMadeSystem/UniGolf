import { LAYERS } from '../levelConfig';
import { registerLevelObject } from '../levelObjectRegistry';
import type { PathInfo } from './levelObject';
import { PolyObject, PolyObjectSchema } from './polyObject';
import { getCachePattern } from '@/render/canvasCache';
import type { RenderInfo, RenderPass } from '@/render/drawable';
import { Vec2Schema, rgbSchema } from '@/utils/data';
import { Vector2 } from '@/utils/vec';
import z from 'zod';

export const WallSchema = PolyObjectSchema.extend({
  wallColor: rgbSchema.default('#388164'),
  wallOutlineColor: rgbSchema.default('#29694f'),
  wallPatternColor: rgbSchema.default('#29694f'),
  wallPattern: z.string().default(''),
  wallPatternOffset: Vec2Schema.default(new Vector2(0, 0)),
  wallPatternSize: Vec2Schema.default(new Vector2(25, 25)),
  wallPatternRelative: z.boolean().default(true),
  wallPatternSizeAlign: Vec2Schema.default(new Vector2(-1, -1)),
  wallPatternStroke: z.boolean().default(false),
});

export class Wall extends PolyObject<typeof WallSchema> {
  static override schema = WallSchema;

  constructor(options: z.input<typeof WallSchema>) {
    super(options);
  }

  override render(info: RenderInfo): Iterable<RenderPass> {
    return this.polyRender(info);
  }

  getPattern(info: RenderInfo): CanvasPattern {
    if (!this.data.wallPattern) throw new Error('Wall pattern is not defined');
    return getCachePattern(
      info.ctx,
      `wall:${this.data.wallPattern}:${this.data.wallPatternColor}`,
      (ctx, scale) => {
        const path = new Path2D(this.data.wallPattern);
        ctx.scale(scale, scale);
        if (this.data.wallPatternStroke) {
          ctx.strokeStyle = this.data.wallPatternColor;
          ctx.lineWidth = info.config.outlineWidth;
          ctx.stroke(path);
          return;
        }
        ctx.fillStyle = this.data.wallPatternColor;
        ctx.fill(path);
      },
      this.data.wallPatternSize,
      info.dprZoom,
      this.data.wallPatternOffset
        .add([0, -info.config.wallHeight])
        .add(this.data.wallPatternRelative ? this.pos : [0, 0])
        .add(this.scale.mult(this.data.wallPatternSizeAlign).mult(0.5)),
    );
  }

  override getPathInfo(info: RenderInfo): PathInfo {
    const { wallHeight, outlineWidth, waterWallHeight } = info.config;
    return {
      heightLayer: LAYERS.WALL_HEIGHT,
      outlineLayer: LAYERS.WALL_OUTLINE,
      fillLayer: LAYERS.WALL_FILL,
      outlineColor: this.data.wallOutlineColor,
      fillColor: this.data.wallPattern
        ? [this.data.wallColor, () => this.getPattern(info)]
        : this.data.wallColor,
      height: wallHeight,
      lineWidth: outlineWidth * 2,
      waterWallHeight: waterWallHeight - outlineWidth,
    };
  }
}
registerLevelObject('wall', Wall);
