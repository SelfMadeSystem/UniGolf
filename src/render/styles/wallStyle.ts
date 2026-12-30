import { MAX_CANVAS_DIM, getCachePattern } from '../canvasCache';
import { LAYERS, layerSchema } from '@/game/levelConfig';
import { pass } from '@/render/drawable';
import {
  type StyleProfile,
  defineStyle,
  registerStyle,
  registerStylePreset,
} from '@/render/style';
import { blendColors } from '@/utils/colorUtils';
import {
  Vec2Schema,
  lineCapSchema,
  lineJoinSchema,
  rgbSchema,
} from '@/utils/data';
import { calculateScaleFactor } from '@/utils/drawUtils';
import { clamp } from '@/utils/mathUtils';
import { Vector2 } from '@/utils/vec';
import z from 'zod';

const DEFAULT_WIDTH = 4;
const DEFAULT_COLOR = '#388164';
const DEFAULT_OUTLINE = '#29694f';

export const wallStyleProfile: StyleProfile = {
  capabilities: ['polygon', 'wall'],
  defaultPreset: 'default',
};

export const movingWallStyleProfile: StyleProfile = {
  ...wallStyleProfile,
  defaultPreset: 'moving',
  capabilities: ['polygon', 'wall', 'direction'],
};

registerStyle(
  'top-fill',
  defineStyle({
    label: 'Top fill',
    requires: ['wall'],
    params: z.object({
      layer: layerSchema.default(LAYERS.WALL_FILL),
      color: rgbSchema.default(DEFAULT_COLOR),
    }),
    *render({ wall: { getPaths }, z, params }) {
      const { topPath } = getPaths();
      yield pass(
        params.layer,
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
      layer: layerSchema.default(LAYERS.WALL_FILL),
      // TODO: Replace `top-fill`'s color with something that can use `ticksSinceActivation`
      // instead of making a whole ass new style for activation
      baseColor: rgbSchema.default(DEFAULT_COLOR),
      activeColor: rgbSchema.default(DEFAULT_COLOR),
      duration: z.number().int().default(10),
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
        params.layer,
        ctx => {
          const { baseColor, activeColor, duration } = params;
          const color = blendColors(
            activeColor,
            baseColor,
            ticksSinceActivation >= 0
              ? clamp((ticksSinceActivation + tickInterp) / duration, 0, 1)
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
  'top-fill-trigger',
  defineStyle({
    label: 'Top fill (trigger)',
    requires: ['wall', 'ticksSinceTrigger'],
    params: z.object({
      layer: layerSchema.default(LAYERS.WALL_FILL),
      // TODO: Replace `top-fill`'s color with something that can use `ticksSinceTrigger`
      // instead of making a whole ass new style for trigger
      baseColor: rgbSchema.default(DEFAULT_COLOR),
      triggeredColor: rgbSchema.default(DEFAULT_COLOR),
      duration: z.number().int().default(10),
    }),
    *render({
      wall: { getPaths },
      ticksSinceTrigger,
      z,
      params,
      info: { tickInterp },
    }) {
      const { topPath } = getPaths();
      yield pass(
        params.layer,
        ctx => {
          const { baseColor, triggeredColor, duration } = params;
          const color = blendColors(
            baseColor,
            triggeredColor,
            clamp((ticksSinceTrigger + tickInterp) / duration, 0, 1),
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
      layer: layerSchema.default(LAYERS.WALL_FILL),
      fill: rgbSchema.default(''),
      stroke: rgbSchema.default(''),
      lineWidth: z.number().min(0).default(DEFAULT_WIDTH),
      lineCap: lineCapSchema.default('butt'),
      lineJoin: lineJoinSchema.default('miter'),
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
        params.layer,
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
      layer: layerSchema.default(LAYERS.WALL_FILL),
      color: rgbSchema.default(DEFAULT_COLOR),
      width: z.number().min(0).default(DEFAULT_WIDTH),
      lineCap: lineCapSchema.default('round'),
      lineJoin: lineJoinSchema.default('round'),
      clip: z.boolean().default(true),
    }),
    *render({ wall: { getPaths }, z, params }) {
      const { topPath } = getPaths();
      if (params.width <= 0) return;
      yield pass(
        params.layer,
        ctx => {
          if (params.clip) {
            ctx.save();
            ctx.clip(topPath);
          }
          ctx.strokeStyle = params.color;
          ctx.lineWidth = params.width;
          ctx.lineCap = params.lineCap;
          ctx.lineJoin = params.lineJoin;
          ctx.stroke(topPath);
          if (params.clip) ctx.restore();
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
      layer: layerSchema.default(LAYERS.WALL_FILL),
      baseColor: rgbSchema.default(DEFAULT_COLOR),
      activeColor: rgbSchema.default(DEFAULT_COLOR),
      maxTicks: z.number().int().default(10),
      lineCap: lineCapSchema.default('round'),
      lineJoin: lineJoinSchema.default('round'),
      width: z.number().min(0).default(DEFAULT_WIDTH),
      clip: z.boolean().default(true),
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
        params.layer,
        ctx => {
          if (params.clip) {
            ctx.save();
            ctx.clip(topPath);
          }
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
          ctx.lineCap = params.lineCap;
          ctx.lineJoin = params.lineJoin;
          ctx.stroke(topPath);
          if (params.clip) ctx.restore();
        },
        z,
      );
    },
  }),
);
registerStyle(
  'top-outline',
  defineStyle({
    label: 'Top Outline',
    requires: ['wall'],
    params: z.object({
      layer: layerSchema.default(LAYERS.WALL_OUTLINE),
      color: rgbSchema.default(DEFAULT_OUTLINE),
      lineCap: lineCapSchema.default('round'),
      lineJoin: lineJoinSchema.default('round'),
      width: z.number().min(0).default(DEFAULT_WIDTH),
    }),
    *render({ wall: { getPaths }, z, params }) {
      const { topPath } = getPaths();
      if (params.width <= 0) return;
      yield pass(
        params.layer,
        ctx => {
          ctx.strokeStyle = params.color;
          ctx.lineWidth = params.width;
          ctx.lineCap = params.lineCap;
          ctx.lineJoin = params.lineJoin;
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
      layer: layerSchema.default(LAYERS.WALL_HEIGHT),
      color: rgbSchema.default(DEFAULT_OUTLINE),
    }),
    *render({ wall: { height, getPaths }, z, params }) {
      if (height <= 0) return;
      const { heightPath } = getPaths();
      yield pass(
        params.layer,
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
      layer: layerSchema.default(LAYERS.WALL_HEIGHT),
      lineCap: lineCapSchema.default('round'),
      lineJoin: lineJoinSchema.default('round'),
      color: rgbSchema.default(DEFAULT_OUTLINE),
      width: z.number().min(0).default(DEFAULT_WIDTH),
    }),
    *render({ wall: { height, getPaths }, z, params }) {
      if (height <= 0) return;
      const { heightPath } = getPaths();
      yield pass(
        params.layer,
        ctx => {
          ctx.strokeStyle = params.color;
          ctx.lineWidth = params.width;
          ctx.lineCap = params.lineCap;
          ctx.lineJoin = params.lineJoin;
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
      // no layer for this. it's my special littl boi~
      width: z.number().min(0).default(DEFAULT_WIDTH),
      lineCap: lineCapSchema.default('round'),
      lineJoin: lineJoinSchema.default('round'),
    }),
    *render({ params, info, wall: { getPaths } }) {
      const { waterWallColor } = info.config;
      const { waterWallPath } = getPaths();
      yield pass(LAYERS.WATER_WALL_FILL, ctx => {
        ctx.fillStyle = waterWallColor;
        ctx.fill(waterWallPath);
        if (params.width <= 0) return;
        ctx.lineJoin = params.lineJoin;
        ctx.lineCap = params.lineCap;
        ctx.strokeStyle = waterWallColor;
        ctx.lineWidth = params.width;
        ctx.stroke(waterWallPath);
      });
    },
  }),
);
registerStyle(
  'floor-stroke',
  defineStyle({
    label: 'Floor stroke',
    requires: ['wall'],
    params: z.object({
      layer: layerSchema.default(LAYERS.OBJECTS_1),
      color: rgbSchema.default(DEFAULT_COLOR),
      width: z.number().min(0).default(DEFAULT_WIDTH),
      lineCap: lineCapSchema.default('round'),
      lineJoin: lineJoinSchema.default('round'),
      clip: z.boolean().default(false),
    }),
    *render({ wall: { getPaths }, z, params }) {
      const { floorPath } = getPaths();
      if (params.width <= 0) return;
      yield pass(
        params.layer,
        ctx => {
          if (params.clip) {
            ctx.save();
            ctx.clip(floorPath);
          }
          ctx.strokeStyle = params.color;
          ctx.lineWidth = params.width;
          ctx.lineCap = params.lineCap;
          ctx.lineJoin = params.lineJoin;
          ctx.stroke(floorPath);
          if (params.clip) ctx.restore();
        },
        z,
      );
    },
  }),
);
registerStyle(
  'highlight',
  defineStyle({
    label: 'Highlight',
    requires: ['wall'],
    params: z.object({
      layer: layerSchema.default(LAYERS.WALL_FILL),
      color: rgbSchema.default('#ffffff'),
      lineCap: lineCapSchema.default('round'),
      lineJoin: lineJoinSchema.default('round'),
      width: z.number().min(0).default(DEFAULT_WIDTH),
      opacity: z.number().min(0).max(1).default(0.16).meta({ step: 0.05 }),
    }),
    *render({ wall: { getPaths }, z, params }) {
      yield pass(
        params.layer,
        ctx => {
          const { topPath } = getPaths();
          ctx.save();
          ctx.clip(topPath);
          ctx.strokeStyle = params.color;
          ctx.globalAlpha = params.opacity;
          ctx.lineWidth = params.width;
          ctx.lineCap = params.lineCap;
          ctx.lineJoin = params.lineJoin;
          ctx.stroke(topPath);
          ctx.restore();
        },
        z,
      );
    },
  }),
);
registerStyle(
  'direction',
  defineStyle({
    label: 'Direction indicator',
    requires: ['wall', 'direction'],
    params: z.object({
      layer: layerSchema.default(LAYERS.WALL_FILL),
      color: rgbSchema.default('#ffffff'),
      size: z.number().positive().default(0.25).meta({ step: 0.05 }),
      opacity: z.number().min(0).max(1).default(0.5).meta({ step: 0.05 }),
    }),
    *render({ direction, origin, scale, wall: { height }, info, z, params }) {
      if (!direction || !direction.lenSq()) return;
      const size = Math.min(Math.abs(scale.x), Math.abs(scale.y)) * params.size;
      yield pass(
        params.layer,
        ctx => {
          ctx.save();
          ctx.translate(origin.x, origin.y - height);
          ctx.rotate(direction.angle());
          ctx.strokeStyle = params.color;
          ctx.globalAlpha = params.opacity;
          ctx.lineWidth = info.config.outlineWidth;
          ctx.lineCap = 'round';
          ctx.lineJoin = 'round';
          ctx.beginPath();
          ctx.moveTo(-size, -size);
          ctx.lineTo(size, 0);
          ctx.lineTo(-size, size);
          ctx.stroke();
          ctx.restore();
        },
        z,
      );
    },
  }),
);
registerStyle(
  'direction-repeating',
  defineStyle({
    label: 'Direction repeating',
    requires: ['wall', 'direction'],
    params: z.object({
      layer: layerSchema.default(LAYERS.WALL_FILL),
      fill: rgbSchema.default('#0004'),
      stroke: rgbSchema.default(''),
      lineWidth: z.number().min(0).default(DEFAULT_WIDTH),
      lineCap: lineCapSchema.default('butt'),
      lineJoin: lineJoinSchema.default('miter'),
      pattern: z
        .string()
        .default(
          'M18.75 12.5L12.5 2.5L6.25 2.5L12.5 12.5L6.25 22.5L12.5 22.5Z',
        ),
      size: Vec2Schema.default(new Vector2(25, 25)),
      align: Vec2Schema.default(new Vector2(-1, -1)),
      offset: Vec2Schema.default(new Vector2(0, 0)),
      relative: z.boolean().default(true),
    }),
    *render({
      direction,
      origin,
      scale,
      wall: { height, getPaths },
      z,
      params,
      info,
    }) {
      if (!direction || !direction.lenSq()) return;
      const { topPath } = getPaths();
      yield pass(
        params.layer,
        ctx => {
          const {
            fill,
            stroke,
            lineWidth,
            lineCap,
            lineJoin,
            pattern: pstr,
            size,
            align,
            offset,
            relative,
          } = params;

          const patternScale = calculateScaleFactor(
            size,
            info.dprZoom,
            MAX_CANVAS_DIM,
          );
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
          );
          pattern.setTransform(
            new DOMMatrix()
              .translate(
                ...(relative
                  ? origin
                      .add(align.mult(scale).mult(0.5))
                      .add(offset)
                      .add([0, -height])
                  : new Vector2(0, -height)
                ).a,
              )
              .scale(1 / patternScale)
              .rotate((direction.angle() * 180) / Math.PI),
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
  'direction-repeating-moving',
  defineStyle({
    label: 'Direction repeating moving',
    requires: ['wall', 'direction', 'speed'],
    params: z.object({
      layer: layerSchema.default(LAYERS.WALL_FILL),
      fill: rgbSchema.default('#0004'),
      stroke: rgbSchema.default(''),
      lineWidth: z.number().min(0).default(DEFAULT_WIDTH),
      lineCap: lineCapSchema.default('butt'),
      lineJoin: lineJoinSchema.default('miter'),
      pattern: z
        .string()
        .default(
          'M18.75 12.5L12.5 2.5L6.25 2.5L12.5 12.5L6.25 22.5L12.5 22.5Z',
        ),
      size: Vec2Schema.default(new Vector2(25, 25)),
      align: Vec2Schema.default(new Vector2(-1, -1)),
      offset: Vec2Schema.default(new Vector2(0, 0)),
      relative: z.boolean().default(true),
    }),
    *render({
      direction,
      origin,
      scale,
      speed,
      wall: { height, getPaths },
      z,
      params,
      info,
    }) {
      if (!direction || !direction.lenSq()) return;
      const { topPath } = getPaths();
      yield pass(
        params.layer,
        ctx => {
          const {
            fill,
            stroke,
            lineWidth,
            lineCap,
            lineJoin,
            pattern: pstr,
            size,
            align,
            offset,
            relative,
          } = params;

          const patternScale = calculateScaleFactor(
            size,
            info.dprZoom,
            MAX_CANVAS_DIM,
          );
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
          );
          pattern.setTransform(
            new DOMMatrix()
              .translate(
                ...(relative
                  ? origin
                      .add(align.mult(scale).mult(0.5))
                      .add(offset)
                      .add([0, -height])
                  : new Vector2(0, -height)
                ).a,
              )
              .scale(1 / patternScale)
              .rotate((direction.angle() * 180) / Math.PI)
              .translate(info.tickWithInterp * speed * patternScale, 0),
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
  'pulse',
  defineStyle({
    label: 'Pulse',
    requires: [],
    params: z.object({
      layer: layerSchema.default(LAYERS.FLOOR_OBJECTS_3),
      color1: rgbSchema.default('#ffff00'),
      color2: rgbSchema.default('#00000000'),
      duration: z.number().default(15),
    }),
    *render({
      z,
      params,
      radius,
      wall,
      info: { tickWithInterp },
      origin,
      scale,
    }) {
      yield pass(
        params.layer,
        ctx => {
          let path: Path2D;

          if (radius !== undefined) {
            path = new Path2D();
            path.arc(origin.x, origin.y, radius, 0, 2 * Math.PI);
          } else if (wall) {
            path = wall.getPaths().topPath;
          } else {
            throw new Error('Cannot determine path for pulse style');
          }

          const gradient = ctx.createRadialGradient(
            origin.x,
            origin.y + (wall?.height ?? 0),
            0,
            origin.x,
            origin.y + (wall?.height ?? 0),
            Math.hypot(scale.x, scale.y),
          );

          const t = tickWithInterp / params.duration;

          gradient.addColorStop(
            0,
            blendColors(
              params.color1,
              params.color2,
              Math.abs(((t + 1) % 2) - 1),
            ),
          );
          gradient.addColorStop(
            t % 1,
            blendColors(
              params.color1,
              params.color2,
              Math.sign((t % 2) - 1) * 0.5 + 0.5,
            ),
          );
          gradient.addColorStop(
            1,
            blendColors(params.color1, params.color2, Math.abs((t % 2) - 1)),
          );

          ctx.fillStyle = gradient;
          ctx.fill(path);
        },
        z,
      );
    },
  }),
);

registerStylePreset('default', [
  'height-fill',
  'height-stroke',
  'top-outline',
  'top-fill',
  'water-wall',
]);
registerStylePreset('moving', [
  'height-fill',
  'height-stroke',
  'top-outline',
  'top-fill',
  'direction-repeating',
  'water-wall',
]);
registerStylePreset('bouncy', [
  'height-fill',
  'height-stroke',
  'top-outline',
  'top-fill-activation',
  'top-pattern',
  'top-stroke-activation',
  'highlight',
  'water-wall',
]);
registerStylePreset('breakable', [
  'height-fill',
  'height-stroke',
  'top-outline',
  'top-fill',
  'top-pattern',
  'water-wall',
]);
registerStylePreset('button', [
  'height-fill',
  'top-fill-trigger',
  'floor-stroke',
  'water-wall',
]);
registerStylePreset('slope', [
  'top-outline',
  'top-fill',
  'direction-repeating',
]);
registerStylePreset('conveyor', [
  'top-outline',
  'top-fill',
  'direction-repeating-moving',
  'direction-repeating-moving',
]);
registerStylePreset('boost', ['top-outline', 'top-fill-activation', 'pulse']);
