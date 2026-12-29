import { registerLevelObject } from '../levelObjectRegistry';
import { PolyObject, PolyObjectSchema } from './polyObject';
import type { RigidBody } from './rigidBody';
import type { LevelRuntime } from '@/game/levelRuntime';
import type { RenderInfo, RenderPass } from '@/render/drawable';
import { type StyleCapabilities, type StyleProfile } from '@/render/style';
import { wallStyleProfile } from '@/render/styles/wallStyle';
import { numberSchema } from '@/utils/data';
import z from 'zod';

export const BouncyWallSchema = PolyObjectSchema.extend({
  speed: numberSchema.default(60),
});

export class BouncyWall extends PolyObject<typeof BouncyWallSchema> {
  static override schema = BouncyWallSchema;
  static override styleProfile: StyleProfile = {
    capabilities: [...wallStyleProfile.capabilities, 'ticksSinceActivation'],
    defaultPreset: 'bouncy',
    defaults: {
      'height-fill': { color: '#cc5555' },
      'height-stroke': { color: '#cc5555' },
      'top-outline': { color: '#cc5555' },
      'top-fill-activation': {
        baseColor: '#ff6b6b',
        activeColor: '#ff8787',
      },
      'top-pattern': {
        fill: '',
        stroke: '#0004',
        lineWidth: 5,
        lineCap: 'square',
        lineJoin: 'miter',
        pattern: 'M12.5 0L25 12.5M0 12.5L12.5 25',
        size: {
          x: 25,
          y: 25,
        },
        patternScale: -1,
        align: {
          x: -1,
          y: -1,
        },
        offset: {
          x: 0,
          y: 0,
        },
        relative: true,
      },
      'top-stroke-activation': {
        baseColor: '#ff6b6b',
        activeColor: '#ff8787',
        width: 8,
      },
      highlight: { color: '#ffffff', width: 4, opacity: 0.16 },
    },
  };
  public boostTime: number = -1;

  constructor(options: z.input<typeof BouncyWallSchema>) {
    super(options);
  }

  override getRenderHeight(info: RenderInfo): number {
    return info.config.wallHeight;
  }

  override getCapabilities(info: RenderInfo): Partial<StyleCapabilities> {
    return {
      ...super.getCapabilities(info),
      ticksSinceActivation: this.boostTime,
    };
  }

  override render(info: RenderInfo): Iterable<RenderPass> {
    return this.polyRender(info);
  }

  override tick(runtime: LevelRuntime): void {
    super.tick(runtime);
    if (this.boostTime >= 0) {
      this.boostTime++;
    }
  }

  override onCollision(rigidBody: RigidBody<any>) {
    if (rigidBody.velocity.length() === 0) return;

    this.boostTime = 0;
    rigidBody.velocity = rigidBody.velocity.setLength(this.data.speed);
  }
}
registerLevelObject('bouncyWall', BouncyWall);
