import { LAYERS } from '@/game/levelConfig';
import { LevelObject } from '@/game/objects/levelObject';
import { getCachePattern } from '@/render/canvasCache';
import { type PolyStyle, registerStyle } from '@/render/style';
import { directionPass, highlightPass } from '@/render/styles/builtin';
import { Vec2Schema, rgbSchema } from '@/utils/data';
import { Vector2 } from '@/utils/vec';
import z from 'zod';

function wallParamsSchema(color: string, outlineColor: string) {
  return z.object({
    color: rgbSchema.default(color),
    outlineColor: rgbSchema.default(outlineColor),
    patternColor: rgbSchema.default('#29694f'),
    /** SVG path data tiled over the wall; empty for a flat fill. */
    pattern: z.string().default(''),
    patternOffset: Vec2Schema.default(new Vector2(0, 0)),
    patternSize: Vec2Schema.default(new Vector2(25, 25)),
    patternRelative: z.boolean().default(true),
    patternSizeAlign: Vec2Schema.default(new Vector2(-1, -1)),
    patternStroke: z.boolean().default(false),
  });
}

export type WallParams = z.infer<ReturnType<typeof wallParamsSchema>>;

/** The plain wall look: flat fill or tiled pattern, outline and height. */
export function createWallStyle(
  color: string,
  outlineColor: string,
): PolyStyle {
  return {
    params: wallParamsSchema(color, outlineColor),
    *render({ info, polys, origin, scale, z, debug, params }) {
      const p = params as WallParams;
      const { wallHeight, outlineWidth, waterWallHeight } = info.config;

      const getPattern = () =>
        getCachePattern(
          info.ctx,
          `wall:${p.pattern}:${p.patternColor}:${p.patternStroke}`,
          (ctx, s) => {
            const path = new Path2D(p.pattern);
            ctx.scale(s, s);
            if (p.patternStroke) {
              ctx.strokeStyle = p.patternColor;
              ctx.lineWidth = outlineWidth;
              ctx.stroke(path);
              return;
            }
            ctx.fillStyle = p.patternColor;
            ctx.fill(path);
          },
          p.patternSize,
          info.dprZoom,
          p.patternOffset
            .add([0, -wallHeight])
            .add(p.patternRelative ? origin : [0, 0])
            .add(scale.mult(p.patternSizeAlign).mult(0.5)),
        );

      yield* LevelObject.renderPoints({
        info,
        polys,
        z,
        debug,
        heightLayer: LAYERS.WALL_HEIGHT,
        outlineLayer: LAYERS.WALL_OUTLINE,
        fillLayer: LAYERS.WALL_FILL,
        outlineColor: p.outlineColor,
        fillColor: p.pattern ? [p.color, getPattern] : p.color,
        height: wallHeight,
        lineWidth: outlineWidth * 2,
        waterWallHeight: waterWallHeight - outlineWidth,
      });
    },
  };
}

/** Wall look plus an inner highlight. */
function createIndustrialWallStyle(
  color: string,
  outlineColor: string,
): PolyStyle {
  const wall = createWallStyle(color, outlineColor);
  return {
    params: wall.params!.extend({
      highlight: rgbSchema.default('#ffffff'),
      showDirection: z.boolean().default(false),
    }),
    *render(ctx) {
      yield* wall.render(ctx);
      yield* highlightPass(ctx, ctx.params.highlight);
      if (ctx.params.showDirection) yield* directionPass(ctx);
    },
  };
}

const WALL_TYPES = [
  ['wall', '#388164', '#29694f'],
  ['movingWall', '#388164', '#29694f'],
  ['door', '#815b38', '#694829'],
] as const;

for (const [type, color, outline] of WALL_TYPES) {
  registerStyle(type, 'default', createWallStyle(color, outline));
  registerStyle(type, 'industrial', createIndustrialWallStyle(color, outline));
}
