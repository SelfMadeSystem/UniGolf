import { LAYERS } from '@/game/levelConfig';
import { LevelObject } from '@/game/objects/levelObject';
import { defineStyle, registerStyle } from '@/render/style';
import { directionPass, highlightPass } from '@/render/styles/builtin';
import { rgbSchema } from '@/utils/data';
import z from 'zod';

const WALL_TYPES = [
  ['wall', '#388164', '#29694f'],
  ['movingWall', '#388164', '#29694f'],
  ['door', '#815b38', '#694829'],
] as const;

for (const [type, color, outline] of WALL_TYPES) {
  registerStyle(
    type,
    'default',
    defineStyle({
      label: 'Wall body',
      params: z.object({
        color: rgbSchema.default(color),
        outlineColor: rgbSchema.default(outline),
      }),
      render({ info, polys, z, debug, params, getPaths }) {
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
          paths: getPaths(0, wallHeight, waterWallHeight - outlineWidth),
        });
      },
    }),
  );
  registerStyle(
    type,
    'highlight',
    defineStyle({
      label: 'Highlight',
      params: z.object({
        color: rgbSchema.default('#ffffff'),
        minOpacity: z.number().min(0).max(1).default(0.18).meta({ step: 0.05 }),
        maxOpacity: z.number().min(0).max(1).default(0.58).meta({ step: 0.05 }),
      }),
      render: ctx =>
        highlightPass(
          ctx,
          ctx.params.color,
          ctx.params.minOpacity,
          ctx.params.maxOpacity,
        ),
    }),
  );
}

for (const type of ['movingWall', 'door']) {
  registerStyle(
    type,
    'direction',
    defineStyle({
      label: 'Direction indicator',
      params: z.object({
        color: rgbSchema.default('#ffffff'),
        size: z.number().positive().default(0.25).meta({ step: 0.05 }),
        opacity: z.number().min(0).max(1).default(0.5).meta({ step: 0.05 }),
      }),
      render: ctx => directionPass(ctx, ctx.params),
    }),
  );
}
