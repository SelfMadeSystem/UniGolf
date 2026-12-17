import { LAYERS } from '@/game/levelConfig';
import { type RenderPass, pass } from '@/render/drawable';
import {
  ANY_OBJECT,
  DEFAULT_STYLE_ID,
  type StyleGeometry,
  defineStyle,
  registerStyle,
  registerStylePreset,
} from '@/render/style';
import z from 'zod';

registerStyle(
  ANY_OBJECT,
  DEFAULT_STYLE_ID,
  defineStyle({
    label: 'Object appearance',
    params: z.object({}),
    render: ctx => ctx.renderDefault(),
  }),
);
registerStylePreset(ANY_OBJECT, 'default', [DEFAULT_STYLE_ID]);

export function* highlightPass(
  { info, getPaths, height, z }: StyleGeometry,
  color: string,
  width: number,
  opacity: number,
): Iterable<RenderPass> {
  const { topPath } = getPaths(
    height,
    info.config.waterWallHeight - info.config.outlineWidth,
  );
  yield pass(
    LAYERS.WALL_FILL,
    c => {
      c.save();
      c.clip(topPath);
      c.lineJoin = 'round';
      c.strokeStyle = color;
      c.globalAlpha = opacity;
      c.lineWidth = width;
      c.stroke(topPath);
      c.restore();
    },
    z,
  );
}

export function* directionPass(
  { origin, scale, height, state, info, z }: StyleGeometry,
  params: { color: string; size: number; opacity: number },
): Iterable<RenderPass> {
  const { direction } = state;
  if (!direction) return;
  const size = Math.min(Math.abs(scale.x), Math.abs(scale.y)) * params.size;
  yield pass(
    LAYERS.WALL_FILL,
    c => {
      c.save();
      c.translate(origin.x, origin.y - height);
      c.rotate(direction.angle());
      c.strokeStyle = params.color;
      c.globalAlpha = params.opacity;
      c.lineWidth = info.config.outlineWidth;
      c.lineCap = 'round';
      c.lineJoin = 'round';
      c.beginPath();
      c.moveTo(-size, -size);
      c.lineTo(size, 0);
      c.lineTo(-size, size);
      c.stroke();
      c.restore();
    },
    z,
  );
}
