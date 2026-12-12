import { LAYERS } from '@/game/levelConfig';
import { LevelObject } from '@/game/objects/levelObject';
import { pass } from '@/render/drawable';
import { ANY_OBJECT, DEFAULT_STYLE_ID, registerStyle } from '@/render/style';

// Exactly what objects rendered before styles existed.
registerStyle(ANY_OBJECT, DEFAULT_STYLE_ID, {
  *render({ info, polys, z, debug, base }) {
    yield* LevelObject.renderPoints({ info, polys, z, debug, ...base });
  },
});

// The default look plus an inner highlight along the top face edge.
registerStyle(ANY_OBJECT, 'industrial', {
  *render(ctx) {
    const { info, polys, z, debug, base, paths, state, params } = ctx;
    yield* LevelObject.renderPoints({ info, polys, z, debug, ...base });

    const highlight =
      typeof params.highlight === 'string' ? params.highlight : '#ffffff';
    yield pass(
      base.fillLayer ?? LAYERS.WALL_FILL,
      c => {
        c.save();
        c.clip(paths.fillPath);
        c.lineJoin = 'round';
        c.strokeStyle = highlight;
        c.globalAlpha = 0.18 + 0.4 * (state.active ?? 0);
        c.lineWidth = info.config.outlineWidth * 2;
        c.stroke(paths.fillPath);
        c.restore();
      },
      z,
    );
  },
});
