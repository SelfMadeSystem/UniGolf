import { LAYERS } from '../levelConfig';
import { registerLevelObject } from '../levelObjectRegistry';
import type { PathInfo } from './levelObject';
import { PolyObject, PolyObjectSchema } from './polyObject';
import type { RigidBody } from './rigidBody';
import type { LevelRuntime } from '@/game/levelRuntime';
import { getCachePattern } from '@/render/canvasCache';
import type { RenderInfo, RenderPass } from '@/render/drawable';
import { type StyleProfile } from '@/render/style';
import { wallStyleProfile } from '@/render/styles/wallStyle';
import { blendColors } from '@/utils/colorUtils';
import { numberSchema, rgbSchema } from '@/utils/data';
import { Vector2 } from '@/utils/vec';
import z from 'zod';

export const BouncyWallSchema = PolyObjectSchema.extend({
  bouncyWallColor: rgbSchema.default('#ff6b6b'),
  bouncyWallBoostColor: rgbSchema.default('#ff8787'),
  bouncyWallOutlineColor: rgbSchema.default('#cc5555'),
  speed: numberSchema.default(60),
});

const BOOST_EFFECT_TIME = 10;
const CANVAS_SIZE = new Vector2(25, 25);

export class BouncyWall extends PolyObject<typeof BouncyWallSchema> {
  static override schema = BouncyWallSchema;
  static override styleProfile: StyleProfile = {
    capabilities: [...wallStyleProfile.capabilities, 'ticksSinceActivation'],
    defaultPreset: 'bouncy',
    defaults: {
      'height-fill': { color: '#cc5555' },
      'height-stroke': { color: '#cc5555' },
      outline: { color: '#cc5555' },
      'top-fill': { color: '#ff6b6b' },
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
      'top-stroke': { color: '#ff6b6b', width: 8 },
      highlight: { color: '#ffffff', width: 4, opacity: 0.16 },
    },
  };
  public boostTime: number = 0;

  constructor(options: z.input<typeof BouncyWallSchema>) {
    super(options);
  }

  override getRenderHeight(info: RenderInfo): number {
    return info.config.wallHeight;
  }

  override render(info: RenderInfo): Iterable<RenderPass> {
    return this.polyRender(info);
  }

  override tick(runtime: LevelRuntime): void {
    super.tick(runtime);
    if (this.boostTime > 0) {
      this.boostTime--;
    }
  }

  override getPathInfo(info: RenderInfo): PathInfo {
    const { wallHeight, outlineWidth, waterWallHeight } = info.config;
    const fillColor = blendColors(
      this.data.bouncyWallColor,
      this.data.bouncyWallBoostColor,
      this.boostTime / BOOST_EFFECT_TIME,
    );
    const fillPattern = getCachePattern(
      info.ctx,
      'bouncyWall',
      (ctx, _, size) => {
        ctx.fillStyle = '#000';
        ctx.globalAlpha = 0.25;
        const c = 0.25 * 0.5;
        ctx.beginPath();
        ctx.moveTo(size.x / 2 - size.x * c, 0);
        ctx.lineTo(size.x, size.y / 2 + size.y * c);
        ctx.lineTo(size.x, size.y / 2 - size.y * c);
        ctx.lineTo(size.x / 2 + size.x * c, 0);
        ctx.closePath();
        ctx.moveTo(0, size.y / 2 - size.y * c);
        ctx.lineTo(0, size.y / 2 + size.y * c);
        ctx.lineTo(size.x / 2 - size.x * c, size.y);
        ctx.lineTo(size.x / 2 + size.x * c, size.y);
        ctx.closePath();
        ctx.fill();
      },
      CANVAS_SIZE,
      info.dprZoom,
      new Vector2(0, -wallHeight),
      info.dprZoom * 0.5,
    );
    return {
      heightLayer: LAYERS.WALL_HEIGHT,
      outlineLayer: LAYERS.WALL_OUTLINE,
      fillLayer: LAYERS.WALL_FILL,
      outlineColor: this.data.bouncyWallOutlineColor,
      fillColor: [
        fillColor,
        [fillPattern, fillColor, info.config.outlineWidth * 4],
        ['#0000', '#fff2', info.config.outlineWidth * 2],
      ],
      height: wallHeight,
      shadow: true,
      lineWidth: outlineWidth * 2,
      waterWallHeight: waterWallHeight - outlineWidth,
    };
  }

  override onCollision(rigidBody: RigidBody<any>) {
    if (rigidBody.velocity.length() === 0) return;

    this.boostTime = BOOST_EFFECT_TIME;
    rigidBody.velocity = rigidBody.velocity.setLength(this.data.speed);
  }
}
registerLevelObject('bouncyWall', BouncyWall);
