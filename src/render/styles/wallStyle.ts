import { LAYERS } from '@/game/levelConfig';
import { LevelObject } from '@/game/objects/levelObject';
import type { RenderPass } from '@/render/drawable';
import { type StyleGeometry, defineStyle, registerStyle } from '@/render/style';
import { directionPass, highlightPass } from '@/render/styles/builtin';
import { rgbSchema } from '@/utils/data';
import z from 'zod';

export function wallParamsSchema(color: string, outlineColor: string) {
  return z.object({
    color: rgbSchema.default(color),
    outlineColor: rgbSchema.default(outlineColor),
  });
}

export function renderWall(
  { info, polys, z, debug }: StyleGeometry,
  params: z.output<ReturnType<typeof wallParamsSchema>>,
): Iterable<RenderPass> {
  const { wallHeight, outlineWidth, waterWallHeight } = info.config;
  return LevelObject.renderPoints({
    info,
    polys,
    z,
    debug,
    heightLayer: LAYERS.WALL_HEIGHT,
    outlineLayer: LAYERS.WALL_OUTLINE,
    fillLayer: LAYERS.WALL_FILL,
    outlineColor: params.outlineColor,
    fillColor: params.color,
    height: wallHeight,
    lineWidth: outlineWidth * 2,
    waterWallHeight: waterWallHeight - outlineWidth,
  });
}

const WALL_TYPES = [
  ['wall', '#388164', '#29694f'],
  ['movingWall', '#388164', '#29694f'],
  ['door', '#815b38', '#694829'],
] as const;

for (const [type, color, outline] of WALL_TYPES) {
  const params = wallParamsSchema(color, outline);
  registerStyle(
    type,
    'default',
    defineStyle({
      params,
      render: ctx => renderWall(ctx, ctx.params),
    }),
  );
  registerStyle(
    type,
    'industrial',
    defineStyle({
      params: params.extend({
        highlight: rgbSchema.default('#ffffff'),
        showDirection: z.boolean().default(false),
      }),
      *render(ctx) {
        yield* renderWall(ctx, ctx.params);
        yield* highlightPass(ctx, ctx.params.highlight);
        if (ctx.params.showDirection) yield* directionPass(ctx);
      },
    }),
  );
}
