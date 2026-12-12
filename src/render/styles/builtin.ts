import { LAYERS } from '@/game/levelConfig';
import { LevelObject } from '@/game/objects/levelObject';
import { type RenderPass, pass } from '@/render/drawable';
import {
  ANY_OBJECT,
  DEFAULT_STYLE_ID,
  type StyleContext,
  registerStyle,
} from '@/render/style';

// Exactly what objects rendered before styles existed.
registerStyle(ANY_OBJECT, DEFAULT_STYLE_ID, {
  *render({ info, polys, z, debug, base }) {
    yield* LevelObject.renderPoints({ info, polys, z, debug, ...base });
  },
});

/** Inner highlight along the top face edge; brightens with `state.active`. */
export function* highlightPass(
  { info, base, paths, state, z }: StyleContext,
  color: string,
): Iterable<RenderPass> {
  yield pass(
    base.fillLayer ?? LAYERS.WALL_FILL,
    c => {
      c.save();
      // c.clip(paths.fillPath);
      c.lineJoin = 'round';
      c.strokeStyle = color;
      c.globalAlpha = 0.18 + 0.4 * (state.active ?? 0);
      c.lineWidth = info.config.outlineWidth * 2;
      c.stroke(paths.fillPath);
      c.restore();
    },
    z,
  );
}

/** Chevron at the object's centre pointing along `state.direction`. */
export function* directionPass({
  origin,
  scale,
  state,
  info,
  z,
}: StyleContext): Iterable<RenderPass> {
  const { direction } = state;
  if (!direction) return;
  const size = Math.min(Math.abs(scale.x), Math.abs(scale.y)) * 0.25;
  const height = info.config.wallHeight;
  yield pass(
    LAYERS.WALL_FILL,
    c => {
      c.save();
      c.translate(origin.x, origin.y - height);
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
