import { LAYERS } from '@/game/levelConfig';
import { type RenderPass, pass } from '@/render/drawable';
import {
  ANY_OBJECT,
  DEFAULT_STYLE_ID,
  type StyleGeometry,
  defineStyle,
  registerStyle,
} from '@/render/style';
import { generatePathsFromPolys } from '@/utils/pathUtils';
import z from 'zod';

registerStyle(
  ANY_OBJECT,
  DEFAULT_STYLE_ID,
  defineStyle({
    params: z.object({}),
    render: ctx => ctx.renderDefault(),
  }),
);

export function* highlightPass(
  { info, polys, state, z }: StyleGeometry,
  color: string,
): Iterable<RenderPass> {
  const { fillPath } = generatePathsFromPolys(
    polys,
    0,
    info.config.wallHeight,
    0,
  );
  yield pass(
    LAYERS.WALL_FILL,
    c => {
      c.save();
      c.clip(fillPath);
      c.lineJoin = 'round';
      c.strokeStyle = color;
      c.globalAlpha = 0.18 + 0.4 * (state.active ?? 0);
      c.lineWidth = info.config.outlineWidth * 2;
      c.stroke(fillPath);
      c.restore();
    },
    z,
  );
}

export function* directionPass({
  origin,
  scale,
  state,
  info,
  z,
}: StyleGeometry): Iterable<RenderPass> {
  const { direction } = state;
  if (!direction) return;
  const size = Math.min(Math.abs(scale.x), Math.abs(scale.y)) * 0.25;
  yield pass(
    LAYERS.WALL_FILL,
    c => {
      c.save();
      c.translate(origin.x, origin.y - info.config.wallHeight);
      c.rotate(direction.angle());
      c.strokeStyle = '#ffffff';
      c.globalAlpha = 0.5;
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
