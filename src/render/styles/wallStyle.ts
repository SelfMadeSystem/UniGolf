import { getCachePattern } from '../canvasCache';
import { LAYERS } from '@/game/levelConfig';
import { pass } from '@/render/drawable';
import {
  type StyleProfile,
  defineStyle,
  registerStyle,
  registerStylePreset,
} from '@/render/style';
import { directionPass, highlightPass } from '@/render/styles/builtin';
import { blendColors } from '@/utils/colorUtils';
import { Vec2Schema, rgbSchema } from '@/utils/data';
import { clamp } from '@/utils/mathUtils';
import { Vector2 } from '@/utils/vec';
import z from 'zod';

const DEFAULT_WIDTH = 4;
const color = '#388164';
const outline = '#29694f';

export const wallStyleProfile: StyleProfile = {
  capabilities: ['polygon', 'wall'],
  defaultPreset: 'default',
};

export const movingWallStyleProfile: StyleProfile = {
  ...wallStyleProfile,
  capabilities: ['polygon', 'wall', 'direction'],
};

export const doorStyleProfile: StyleProfile = {
  ...movingWallStyleProfile,
  defaults: {
    'top-fill': { color: '#815b38' },
    'top-stroke': { color: '#815b38' },
    outline: { color: '#694829' },
    'height-fill': { color: '#694829' },
    'height-stroke': { color: '#694829' },
  },
};

registerStyle(
  'top-fill',
  defineStyle({
    label: 'Top fill',
    requires: ['wall'],
    params: z.object({
      color: rgbSchema.default(color),
    }),
    *render({ wall: { getPaths }, z, params }) {
      const { topPath } = getPaths();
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
  'top-fill-activation',
  defineStyle({
    label: 'Top fill (activation)',
    requires: ['wall', 'ticksSinceActivation'],
    params: z.object({
      // TODO: Replace `top-fill`'s color with something that can use `ticksSinceActivation`
      // instead of making a whole ass new style for activation
      baseColor: rgbSchema.default(color),
      activeColor: rgbSchema.default(color),
      maxTicks: z.number().int().default(10),
    }),
    *render({
      wall: { getPaths },
      ticksSinceActivation,
      z,
      params,
      info: { tickInterp },
    }) {
      const { topPath } = getPaths();
      yield pass(
        LAYERS.WALL_FILL,
        ctx => {
          const { baseColor, activeColor, maxTicks } = params;
          const color = blendColors(
            activeColor,
            baseColor,
            ticksSinceActivation >= 0
              ? clamp((ticksSinceActivation + tickInterp) / maxTicks, 0, 1)
              : 1,
          );
          ctx.fillStyle = color;
          ctx.fill(topPath);
        },
        z,
      );
    },
  }),
);
registerStyle(
  'top-pattern',
  defineStyle({
    label: 'Top pattern',
    requires: ['wall'],
    params: z.object({
      fill: rgbSchema.default(''),
      stroke: rgbSchema.default(''),
      lineWidth: z.number().min(0).default(DEFAULT_WIDTH),
      lineCap: z.enum(['butt', 'round', 'square']).default('butt'),
      lineJoin: z.enum(['miter', 'round', 'bevel']).default('miter'),
      pattern: z.string().default(''),
      size: Vec2Schema.default(new Vector2(25, 25)),
      patternScale: z.number().int().default(0),
      align: Vec2Schema.default(new Vector2(-1, -1)),
      offset: Vec2Schema.default(new Vector2(0, 0)),
      relative: z.boolean().default(true),
    }),
    *render({ wall: { height, getPaths }, scale, origin, z, params, info }) {
      const { topPath } = getPaths();
      yield pass(
        LAYERS.WALL_FILL,
        ctx => {
          const {
            fill,
            stroke,
            lineWidth,
            lineCap,
            lineJoin,
            pattern: pstr,
            size,
            patternScale,
            align,
            offset,
            relative,
          } = params;

          const pattern = getCachePattern(
            ctx,
            [
              ...(fill ? [fill] : []),
              ...(stroke && lineWidth > 0
                ? [stroke, lineWidth, lineCap, lineJoin]
                : []),
              pstr,
            ].toString(),
            (ctx, scale) => {
              ctx.scale(scale, scale);
              const path = new Path2D(pstr);
              if (fill) {
                ctx.fillStyle = fill;
                ctx.fill(path);
              }
              if (stroke && lineWidth > 0) {
                ctx.strokeStyle = stroke;
                ctx.lineWidth = lineWidth;
                ctx.lineCap = lineCap;
                ctx.lineJoin = lineJoin;
                ctx.stroke(path);
              }
            },
            size,
            info.dprZoom,
            relative
              ? origin
                  .add(align.mult(scale).mult(0.5))
                  .add(offset)
                  .add([0, -height])
              : new Vector2(0, -height),
            info.dprZoom * 2 ** patternScale,
          );

          ctx.fillStyle = pattern;

          ctx.fill(topPath);
        },
        z,
      );
    },
  }),
);
registerStyle(
  'top-stroke',
  defineStyle({
    label: 'Top stroke',
    requires: ['wall'],
    params: z.object({
      color: rgbSchema.default(color),
      width: z.number().min(0).default(DEFAULT_WIDTH),
    }),
    *render({ wall: { getPaths }, z, params }) {
      const { topPath } = getPaths();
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
  'top-stroke-activation',
  defineStyle({
    label: 'Top stroke (activation)',
    requires: ['wall', 'ticksSinceActivation'],
    params: z.object({
      baseColor: rgbSchema.default(color),
      activeColor: rgbSchema.default(color),
      maxTicks: z.number().int().default(10),
      width: z.number().min(0).default(DEFAULT_WIDTH),
    }),
    *render({
      wall: { getPaths },
      z,
      params,
      ticksSinceActivation,
      info: { tickInterp },
    }) {
      const { topPath } = getPaths();
      if (params.width <= 0) return;
      yield pass(
        LAYERS.WALL_FILL,
        ctx => {
          ctx.save();
          ctx.clip(topPath);
          const { baseColor, activeColor, maxTicks } = params;
          const color = blendColors(
            activeColor,
            baseColor,
            ticksSinceActivation >= 0
              ? clamp((ticksSinceActivation + tickInterp) / maxTicks, 0, 1)
              : 1,
          );
          ctx.strokeStyle = color;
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
  'outline',
  defineStyle({
    label: 'Outline',
    requires: ['wall'],
    params: z.object({
      color: rgbSchema.default(outline),
      width: z.number().min(0).default(DEFAULT_WIDTH),
    }),
    *render({ wall: { getPaths }, z, params }) {
      const { topPath } = getPaths();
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
  'height-fill',
  defineStyle({
    label: 'Height fill',
    requires: ['wall'],
    params: z.object({
      color: rgbSchema.default(outline),
    }),
    *render({ wall: { height, getPaths }, z, params }) {
      if (height <= 0) return;
      const { heightPath } = getPaths();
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
  'height-stroke',
  defineStyle({
    label: 'Height stroke',
    requires: ['wall'],
    params: z.object({
      color: rgbSchema.default(outline),
      width: z.number().min(0).default(DEFAULT_WIDTH),
    }),
    *render({ wall: { height, getPaths }, z, params }) {
      if (height <= 0) return;
      const { heightPath } = getPaths();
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
  'water-wall',
  defineStyle({
    label: 'Water wall',
    requires: ['wall'],
    params: z.object({
      width: z.number().min(0).default(DEFAULT_WIDTH),
    }),
    *render({ params, info, wall: { getPaths } }) {
      const { waterWallColor } = info.config;
      const { waterWallPath } = getPaths();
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
registerStyle(
  'highlight',
  defineStyle({
    label: 'Highlight',
    requires: ['wall'],
    params: z.object({
      color: rgbSchema.default('#ffffff'),
      width: z.number().min(0).default(DEFAULT_WIDTH),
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
registerStyle(
  'direction',
  defineStyle({
    label: 'Direction indicator',
    requires: ['wall', 'direction'],
    params: z.object({
      color: rgbSchema.default('#ffffff'),
      size: z.number().positive().default(0.25).meta({ step: 0.05 }),
      opacity: z.number().min(0).max(1).default(0.5).meta({ step: 0.05 }),
    }),
    render: ctx => directionPass(ctx, ctx.params),
  }),
);

registerStylePreset('default', [
  'height-fill',
  'height-stroke',
  'outline',
  'top-fill',
  'water-wall',
]);
registerStylePreset('bouncy', [
  'height-fill',
  'height-stroke',
  'outline',
  'top-fill-activation',
  'top-pattern',
  'top-stroke-activation',
  'highlight',
  'water-wall',
]);
registerStylePreset('breakable', [
  'height-fill',
  'height-stroke',
  'outline',
  'top-fill',
  'top-pattern',
  'water-wall',
]);
