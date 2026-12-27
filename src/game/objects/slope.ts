import { LAYERS } from '../levelConfig';
import { registerLevelObject } from '../levelObjectRegistry';
import type { PathInfo } from './levelObject';
import { PolyObject, PolyObjectSchema } from './polyObject';
import type { RigidBody } from './rigidBody';
import { type RenderInfo, type RenderPass, pass } from '@/render/drawable';
import type { StyleCapabilities } from '@/render/style';
import { NormalVec2Schema, numberSchema } from '@/utils/data';
import { rgbSchema } from '@/utils/data';
import { Vector2 } from '@/utils/vec';
import z from 'zod';

export const SlopeSchema = PolyObjectSchema.extend({
  slopeColor: rgbSchema.default('#a67857'),
  slopeArrowColor: rgbSchema.default('#7c4a31'),
  slopeDirection: NormalVec2Schema.default(new Vector2(0, 1)),
  slopeForce: numberSchema.positive().default(2.5).meta({ step: 0.1 }),
});

const ARROW_UPSCALE = 10;
const ARROW_SIZE = 25;
const ARROW_WIDTH = 0.25;
const ARROW_HEIGHT = 0.4;

export class Slope extends PolyObject<typeof SlopeSchema> {
  static override schema = SlopeSchema;
  static arrowPatterns: Map<string, CanvasPattern> = new Map();

  static getArrowPattern(color: string): CanvasPattern {
    const key = `${color}`;
    if (this.arrowPatterns.has(key)) {
      return this.arrowPatterns.get(key)!;
    }

    const size = ARROW_SIZE * ARROW_UPSCALE; // Base size of the arrow pattern
    // Create a temporary canvas to draw the arrow pattern
    const tempCanvas = document.createElement('canvas');
    tempCanvas.width = size;
    tempCanvas.height = size;
    const ctx = tempCanvas.getContext('2d')!;
    ctx.fillStyle = color;

    // Draw an arrow pointing in the direction of the slope
    const center = new Vector2(size / 2);

    ctx.beginPath();
    const arrowWidth = size * ARROW_WIDTH;
    const arrowHeight = size * ARROW_HEIGHT;
    ctx.beginPath();
    ctx.moveTo(center.x + arrowWidth, center.y);
    ctx.lineTo(center.x, center.y - arrowHeight);
    ctx.lineTo(center.x - arrowWidth, center.y - arrowHeight);
    ctx.lineTo(center.x, center.y);
    ctx.lineTo(center.x - arrowWidth, center.y + arrowHeight);
    ctx.lineTo(center.x, center.y + arrowHeight);
    ctx.closePath();
    ctx.fill();
    ctx.fill();

    const pattern = ctx.createPattern(tempCanvas, 'repeat')!;
    this.arrowPatterns.set(key, pattern);
    return pattern;
  }

  constructor(options: z.input<typeof SlopeSchema>) {
    super(options);
  }

  override get isSolid(): boolean {
    return false;
  }

  override *render(info: RenderInfo): Iterable<RenderPass> {
    yield* this.polyRender(info);

    yield pass(LAYERS.FLOOR_OBJECTS_3, ctx => {
      const path = this.getPath();
      ctx.strokeStyle = this.data.slopeArrowColor;
      ctx.lineJoin = 'round';
      ctx.lineWidth = info.config.outlineWidth;
      ctx.stroke(path);
    });

    // Draw slope direction arrow
    yield pass(LAYERS.FLOOR_OBJECTS_2, ctx => {
      const path = this.getPath();
      const pattern = Slope.getArrowPattern(this.data.slopeArrowColor);
      ctx.save();
      ctx.clip(path);
      ctx.fillStyle = pattern;
      pattern.setTransform(
        new DOMMatrix()
          .scale(1 / ARROW_UPSCALE)
          .rotate((this.data.slopeDirection.angle() * 180) / Math.PI),
      );
      const aabb = this.getAABB();
      ctx.fillRect(aabb.left, aabb.top, aabb.width, aabb.height);
      ctx.restore();
    });
  }

  override getCapabilities(info: RenderInfo): Partial<StyleCapabilities> {
    return {
      ...super.getCapabilities(info),
      direction: this.data.slopeDirection,
    };
  }

  override getPathInfo(): PathInfo {
    return {
      outlineLayer: -1,
      fillLayer: LAYERS.FLOOR_OBJECTS_1,
      outlineColor: '#00000000',
      fillColor: this.data.slopeColor,
      height: 0,
      outlineOutset: 0,
    };
  }

  override onIntersects(rigidBody: RigidBody<any>): void {
    const dir = this.data.slopeDirection.setLength(this.data.slopeForce);
    rigidBody.velocity = rigidBody.velocity.add(dir);
  }

  override editorRotateShapeCCW(): void {
    super.editorRotateShapeCCW();
    this.set('slopeDirection', this.data.slopeDirection.cw90());
  }

  override editorRotateShapeCW(): void {
    super.editorRotateShapeCW();
    this.set('slopeDirection', this.data.slopeDirection.ccw90());
  }
}
registerLevelObject('slope', Slope);
