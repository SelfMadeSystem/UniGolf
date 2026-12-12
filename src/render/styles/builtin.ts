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
import { lerp } from '@/utils/mathUtils';
import { generatePathsFromPolys } from '@/utils/pathUtils';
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
  { info, polys, state, z }: StyleGeometry,
  color: string,
  minOpacity: number,
  maxOpacity: number,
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
      c.globalAlpha = Math.min(
        1,
        lerp(minOpacity, maxOpacity, state.active ?? 0),
      );
      c.lineWidth = info.config.outlineWidth * 2;
      c.stroke(fillPath);
      c.restore();
    },
    z,
  );
}

export function* directionPass(
  { origin, scale, state, info, z }: StyleGeometry,
  params: { color: string; size: number; opacity: number },
): Iterable<RenderPass> {
  const { direction } = state;
  if (!direction) return;
  const size = Math.min(Math.abs(scale.x), Math.abs(scale.y)) * params.size;
  yield pass(
    LAYERS.WALL_FILL,
    c => {
      c.save();
      c.translate(origin.x, origin.y - info.config.wallHeight);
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
