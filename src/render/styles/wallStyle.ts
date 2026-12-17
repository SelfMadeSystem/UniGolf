import { LAYERS } from '@/game/levelConfig';
import { pass } from '@/render/drawable';
import {
  defineStyle,
  registerStyle,
  registerStylePreset,
} from '@/render/style';
import { directionPass, highlightPass } from '@/render/styles/builtin';
import { rgbSchema } from '@/utils/data';
import z from 'zod';

const WALL_TYPES = [
  ['wall', '#388164', '#29694f'],
  ['movingWall', '#388164', '#29694f'],
  ['door', '#815b38', '#694829'],
] as const;

const DEFALUT_WIDTH = 4;

for (const [type, color, outline] of WALL_TYPES) {
  registerStyle(
    type,
    'top-fill',
    defineStyle({
      label: 'Top fill',
      params: z.object({
        color: rgbSchema.default(color),
      }),
      *render({ info, height, z, params, getPaths }) {
        const { waterWallHeight } = info.config;
        const { topPath } = getPaths(height, waterWallHeight);
        yield pass(
          LAYERS.WALL_FILL,
          ctx => {
            ctx.fillStyle = params.color;
            ctx.fill(topPath);
          },
          z,
        );
      },
    }),
  );
  registerStyle(
    type,
    'top-stroke',
    defineStyle({
      label: 'Top stroke',
      params: z.object({
        color: rgbSchema.default(color),
        width: z.number().min(0).default(DEFALUT_WIDTH),
      }),
      *render({ info, height, z, params, getPaths }) {
        const { waterWallHeight } = info.config;
        const { topPath } = getPaths(height, waterWallHeight);
        if (params.width <= 0) return;
        yield pass(
          LAYERS.WALL_FILL,
          ctx => {
            ctx.save();
            ctx.clip(topPath);
            ctx.strokeStyle = params.color;
            ctx.lineWidth = params.width;
            ctx.stroke(topPath);
            ctx.restore();
          },
          z,
        );
      },
    }),
  );
  registerStyle(
    type,
    'outline',
    defineStyle({
      label: 'Outline',
      params: z.object({
        color: rgbSchema.default(outline),
        width: z.number().min(0).default(DEFALUT_WIDTH),
      }),
      *render({ info, height, z, params, getPaths }) {
        const { waterWallHeight } = info.config;
        const { topPath } = getPaths(height, waterWallHeight);
        if (params.width <= 0) return;
        yield pass(
          LAYERS.WALL_OUTLINE,
          ctx => {
            ctx.lineJoin = 'round';
            ctx.lineCap = 'round';
            ctx.strokeStyle = params.color;
            ctx.lineWidth = params.width;
            ctx.stroke(topPath);
          },
          z,
        );
      },
    }),
  );
  registerStyle(
    type,
    'height-fill',
    defineStyle({
      label: 'Height fill',
      params: z.object({
        color: rgbSchema.default(outline),
      }),
      *render({ info, height, z, params, getPaths }) {
        if (height <= 0) return;
        const { waterWallHeight } = info.config;
        const { heightPath } = getPaths(height, waterWallHeight);
        yield pass(
          LAYERS.WALL_HEIGHT,
          ctx => {
            ctx.fillStyle = params.color;
            ctx.fill(heightPath);
          },
          z,
        );
      },
    }),
  );
  registerStyle(
    type,
    'height-stroke',
    defineStyle({
      label: 'Height stroke',
      params: z.object({
        color: rgbSchema.default(outline),
        width: z.number().min(0).default(DEFALUT_WIDTH),
      }),
      *render({ info, height, z, params, getPaths }) {
        if (height <= 0) return;
        const { waterWallHeight } = info.config;
        const { heightPath } = getPaths(height, waterWallHeight);
        yield pass(
          LAYERS.WALL_HEIGHT,
          ctx => {
            ctx.lineJoin = 'round';
            ctx.lineCap = 'round';
            ctx.strokeStyle = params.color;
            ctx.lineWidth = params.width;
            ctx.stroke(heightPath);
          },
          z,
        );
      },
    }),
  );
  registerStyle(
    type,
    'water-wall',
    defineStyle({
      label: 'Water wall',
      params: z.object({
        width: z.number().min(0).default(DEFALUT_WIDTH),
      }),
      *render({ params, info, height, getPaths }) {
        const { waterWallHeight, waterWallColor } = info.config;
        const { waterWallPath } = getPaths(height, waterWallHeight);
        yield pass(LAYERS.WATER_WALL_FILL, ctx => {
          ctx.fillStyle = waterWallColor;
          ctx.fill(waterWallPath);
          if (params.width <= 0) return;
          ctx.lineJoin = 'round';
          ctx.lineCap = 'round';
          ctx.strokeStyle = waterWallColor;
          ctx.lineWidth = params.width;
          ctx.stroke(waterWallPath);
        });
      },
    }),
  );
  registerStylePreset(type, 'default', [
    'height-fill',
    'height-stroke',
    'outline',
    'top-fill',
    'water-wall',
  ]);
  registerStyle(
    type,
    'highlight',
    defineStyle({
      label: 'Highlight',
      params: z.object({
        color: rgbSchema.default('#ffffff'),
        width: z.number().min(0).default(DEFALUT_WIDTH),
        opacity: z.number().min(0).max(1).default(0.16).meta({ step: 0.05 }),
      }),
      render: ctx =>
        highlightPass(
          ctx,
          ctx.params.color,
          ctx.params.width,
          ctx.params.opacity,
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
