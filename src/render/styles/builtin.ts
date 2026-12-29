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
