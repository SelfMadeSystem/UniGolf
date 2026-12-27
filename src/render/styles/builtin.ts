import { LAYERS } from '@/game/levelConfig';
import { type RenderPass, pass } from '@/render/drawable';
import {
  type StyleBaseContext,
  type StyleCapabilities,
  defineStyle,
  registerStyle,
  registerStylePreset,
} from '@/render/style';
import z from 'zod';

registerStyle(
  'legacy',
  defineStyle({
    label: 'Object appearance',
    requires: ['legacy'],
    params: z.object({}),
    render: ctx => ctx.legacy.renderDefault(),
  }),
);
registerStylePreset('legacy', ['legacy']);

export function* highlightPass(
  { wall: { getPaths }, z }: StyleBaseContext & Pick<StyleCapabilities, 'wall'>,
  color: string,
  width: number,
  opacity: number,
): Iterable<RenderPass> {
  const { topPath } = getPaths();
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
  {
    origin,
    scale,
    wall: { height },
    direction,
    info,
    z,
  }: StyleBaseContext & Pick<StyleCapabilities, 'wall' | 'direction'>,
  params: { color: string; size: number; opacity: number },
): Iterable<RenderPass> {
  if (!direction || !direction.lenSq()) return;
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
