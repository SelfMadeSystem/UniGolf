import { registerLevelObject } from '../levelObjectRegistry';
import { PolyObject, PolyObjectSchema } from './polyObject';
import type { RigidBody } from './rigidBody';
import type { LevelRuntime } from '@/game/levelRuntime';
import type { RenderInfo, RenderPass } from '@/render/drawable';
import { wallStyleProfile } from '@/render/styles/wallStyle';
import { numberSchema, rgbSchema } from '@/utils/data';
import z from 'zod';

export const WallSchema = PolyObjectSchema.extend({
  wallColor: rgbSchema.default('#388164'),
  wallOutlineColor: rgbSchema.default('#29694f'),
  boost: numberSchema.default(0),
});

export class BreakableWall extends PolyObject<typeof WallSchema> {
  static override schema = WallSchema;
  static override styleProfile = {
    ...wallStyleProfile,
    defaultPreset: 'breakable',
    defaults: {
      'height-fill': { color: '#806600' },
      'height-stroke': { color: '#806600' },
      'top-outline': { color: '#806600' },
      'top-fill': { color: '#ffcc00' },
      'top-pattern': {
        fill: '',
        stroke: '#0004',
        lineWidth: 2,
        pattern: 'M0 0H50V25H0ZM25 25V50M0 50H50',
        size: {
          x: 50,
          y: 50,
        },
        patternScale: 0,
        align: {
          x: 0,
          y: 0,
        },
        offset: {
          x: 0,
          y: 0,
        },
        relative: true,
      },
    },
  };

  constructor(options: z.input<typeof WallSchema>) {
    super(options);
  }

  override get isSolid() {
    return true;
  }

  override getRenderHeight(info: RenderInfo): number {
    return info.config.wallHeight;
  }

  override render(info: RenderInfo): Iterable<RenderPass> {
    return this.polyRender(info);
  }

  override onCollision(rigidBody: RigidBody<any>, runtime: LevelRuntime) {
    runtime.objects.remove(this);
    if (this.data.boost === 0 || rigidBody.velocity.lenSq() === 0) return;

    rigidBody.velocity = rigidBody.velocity.setLength(this.data.boost);
  }
}
registerLevelObject('breakableWall', BreakableWall);
