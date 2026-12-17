import { registerLevelObject } from '../levelObjectRegistry';
import { PolyObject, PolyObjectSchema } from './polyObject';
import type { RenderInfo, RenderPass } from '@/render/drawable';
import z from 'zod';

export const WallSchema = PolyObjectSchema.extend({});

export class Wall extends PolyObject<typeof WallSchema> {
  static override schema = WallSchema;

  constructor(options: z.input<typeof WallSchema>) {
    super(options);
  }

  override getRenderHeight(info: RenderInfo): number {
    return info.config.wallHeight;
  }

  override render(info: RenderInfo): Iterable<RenderPass> {
    return this.polyRender(info);
  }
}
registerLevelObject('wall', Wall);
