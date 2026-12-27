import { LAYERS } from '../levelConfig';
import { registerLevelObject } from '../levelObjectRegistry';
import type { PathInfo } from './levelObject';
import { PolyObject, PolyObjectSchema } from './polyObject';
import type { RigidBody } from './rigidBody';
import { type RenderInfo, type RenderPass, pass } from '@/render/drawable';
import type { StyleCapabilities } from '@/render/style';
import { NormalVec2Schema, numberSchema, rgbSchema } from '@/utils/data';
import { Vector2 } from '@/utils/vec';
import z from 'zod';

export const ConveyorBeltSchema = PolyObjectSchema.extend({
  conveyorColor: rgbSchema.default('#468ce2'),
  conveyorArrowColor: rgbSchema.default('#68a8f0'),
  conveyorGroovesColor: rgbSchema.default('#2f75c1'),
  conveyorDirection: NormalVec2Schema.default(new Vector2(1, 0)),
  conveyorSpeed: numberSchema.nonnegative().default(10),
  conveyorAccel: numberSchema.nonnegative().default(0.75).meta({ step: 0.01 }),
});

const ARROW_UPSCALE = 10;
const ARROW_SIZE = 25;
const ARROW_WIDTH = 0.2;
const ARROW_HEIGHT = 0.3;

export class ConveyorBelt extends PolyObject<typeof ConveyorBeltSchema> {
  static override schema = ConveyorBeltSchema;
  static arrowPatterns: Map<string, CanvasPattern> = new Map();

  static getArrowPattern(
    arrowColor: string,
    groovesColor: string,
    outlineWidth: number,
  ): CanvasPattern {
    const key = `${arrowColor}:${groovesColor}:${outlineWidth}`;
    if (this.arrowPatterns.has(key)) {
      return this.arrowPatterns.get(key)!;
    }

    const size = ARROW_SIZE * ARROW_UPSCALE; // Base size of the arrow pattern
    // Create a temporary canvas to draw the arrow pattern
    const tempCanvas = document.createElement('canvas');
    tempCanvas.width = size;
    tempCanvas.height = size;
    const ctx = tempCanvas.getContext('2d')!;
    ctx.fillStyle = arrowColor;

    // Draw an arrow pointing in the direction of the conveyor
    const center = new Vector2(size / 2);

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

    ctx.strokeStyle = groovesColor;
    ctx.lineWidth = ARROW_UPSCALE * outlineWidth;
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(size, 0);
    ctx.moveTo(0, size);
    ctx.lineTo(size, size);
    const offset = (size * (ARROW_WIDTH / ARROW_HEIGHT)) / 4;
    ctx.moveTo(-offset, 0);
    ctx.lineTo(offset, size / 2);
    ctx.lineTo(-offset, size);
    ctx.moveTo(size - offset, 0);
    ctx.lineTo(size + offset, size / 2);
    ctx.lineTo(size - offset, size);
    ctx.stroke();

    const pattern = ctx.createPattern(tempCanvas, 'repeat')!;
    return pattern;
  }

  constructor(options: z.input<typeof ConveyorBeltSchema>) {
    super(options);
  }

  override get isSolid(): boolean {
    return false;
  }

  override getCapabilities(info: RenderInfo): Partial<StyleCapabilities> {
    return {
      ...super.getCapabilities(info),
      direction: this.data.conveyorDirection.normalize(),
      speed: this.data.conveyorSpeed,
    };
  }

  override getPathInfo(): PathInfo {
    return {
      outlineLayer: -1,
      fillLayer: LAYERS.FLOOR_OBJECTS_1,
      outlineColor: '#00000000',
      fillColor: this.data.conveyorColor,
      height: 0,
      outlineOutset: 0,
    };
  }

  override *render(info: RenderInfo): Iterable<RenderPass> {
    yield* this.polyRender(info);
    const { tickWithInterp } = info;

    yield pass(LAYERS.FLOOR_OBJECTS_3, ctx => {
      const path = this.getPath();
      ctx.strokeStyle = this.data.conveyorGroovesColor;
      ctx.lineJoin = 'round';
      ctx.lineWidth = info.config.outlineWidth;
      ctx.stroke(path);
    });
    // Draw animated directional arrows using pattern
    yield pass(LAYERS.FLOOR_OBJECTS_2, ctx => {
      const path = this.getPath();
      const direction = this.data.conveyorDirection.normalize();
      const pattern = ConveyorBelt.getArrowPattern(
        this.data.conveyorArrowColor,
        this.data.conveyorGroovesColor,
        info.config.outlineWidth,
      );

      const offset = tickWithInterp * this.data.conveyorSpeed * ARROW_UPSCALE;

      pattern.setTransform(
        new DOMMatrix()
          .scale(1 / ARROW_UPSCALE)
          .rotate((direction.angle() * 180) / Math.PI)
          .translate(offset, 0),
      );

      ctx.save();
      ctx.clip(path);

      ctx.fillStyle = pattern;
      const aabb = this.getAABB();
      ctx.fillRect(aabb.left, aabb.top, aabb.width, aabb.height);

      ctx.restore();
    });
  }

  override onIntersects(rigidBody: RigidBody<any>): void {
    const dir = this.data.conveyorDirection.normalize();
    const targetSpeed = this.data.conveyorSpeed;
    const accel = this.data.conveyorAccel * (targetSpeed || 1);

    const currentAlong = rigidBody.velocity.dot(dir);

    // Only speed up toward the belt's target speed.
    // Don't slow down balls that are already faster than the belt.
    const nextAlong =
      currentAlong < targetSpeed
        ? Math.min(currentAlong + accel, targetSpeed)
        : currentAlong;

    const parallel = dir.mult(currentAlong);
    const perpendicular = rigidBody.velocity.sub(parallel);

    rigidBody.velocity = perpendicular.add(dir.mult(nextAlong));
  }

  override editorRotateShapeCCW(): void {
    super.editorRotateShapeCCW();
    this.set('conveyorDirection', this.data.conveyorDirection.cw90());
  }

  override editorRotateShapeCW(): void {
    super.editorRotateShapeCW();
    this.set('conveyorDirection', this.data.conveyorDirection.ccw90());
  }
}
registerLevelObject('conveyorBelt', ConveyorBelt);
