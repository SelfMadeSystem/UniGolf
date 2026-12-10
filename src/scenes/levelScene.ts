import { Scene } from './scene';
import type { LevelDefinition } from '@/game/levelDefinition';
import { LevelRuntime } from '@/game/levelRuntime';
import type { LevelObject } from '@/game/objects/levelObject';
import type { Tee } from '@/game/objects/tee';
import {
  type CanvasRenderInfo,
  type Drawable,
  type RenderPass,
} from '@/render/drawable';
import { LevelRenderer } from '@/render/levelRenderer';
import type { PointerInfo } from '@/render/pointerEvents';
import { $renderer } from '@/render/state';
import { AABB } from '@/utils/aabb';
import { clamp } from '@/utils/mathUtils';
import { Vector2 } from '@/utils/vec';

export abstract class LevelScene extends Scene {
  public readonly runtime: LevelRuntime;
  public drawables: Drawable[] = [];
  public cameraPos: Vector2 = new Vector2(0, 0);
  public cameraZoom: number = 1;
  private cameraTarget: Vector2 | null = null;
  private cameraZoomTarget: number | null = null;
  private cameraLerpAmount: number = 0.15;
  private cameraZoomLerpAmount: number = 0.15;
  public tickPointers: PointerInfo<PointerEvent>[] = [];
  private levelRenderer: LevelRenderer | null = null;
  public passes: RenderPass[] = [];

  constructor(public readonly level: LevelDefinition) {
    super();
    this.runtime = new LevelRuntime(level, (tee, immediate) =>
      this.focusTeeCamera(tee, immediate),
    );
  }

  get objects() {
    return this.runtime.objects;
  }

  get activeTee(): Tee | null {
    return this.runtime.activeTee;
  }

  set activeTee(tee: Tee | null) {
    this.runtime.activeTee = tee;
  }

  public getVisibleAABB(): AABB {
    const renderer = $renderer.get();
    if (!renderer) {
      throw new Error('Renderer not initialized');
    }
    const canvas = renderer.canvas;
    const topLeft = this.screenToWorld(
      new Vector2(-canvas.clientWidth / 2, -canvas.clientHeight / 2),
    );
    const bottomRight = this.screenToWorld(
      new Vector2(canvas.clientWidth / 2, canvas.clientHeight / 2),
    );
    return new AABB(topLeft, bottomRight);
  }

  override tick(): void {
    this.tickPointers.length = 0;
  }

  override render(info: CanvasRenderInfo, ctx: CanvasRenderingContext2D): void {
    this.updateCameraMovement(info.delta);

    const visibleArea = this.getVisibleAABB();

    ctx.save();
    ctx.scale(this.cameraZoom, this.cameraZoom);
    ctx.translate(-this.cameraPos.x, -this.cameraPos.y);
    // Lazy creation lets a disposed scene rebuild its view if it becomes active again.
    this.levelRenderer ??= new LevelRenderer(this.objects);
    this.levelRenderer.render(
      {
        ...info,
        ctx,
        visibleArea,
        zoom: this.cameraZoom,
        dprZoom: this.cameraZoom * window.devicePixelRatio,
        config: this.level.config,
        playing: this.playing,
        activeTee: this.activeTee,
        shadowPath: new Path2D(),
      },
      ctx,
      this.drawables,
      this.passes,
    );
    ctx.restore();
  }

  override dispose(): void {
    this.runtime.dispose();
    this.levelRenderer?.dispose();
    this.levelRenderer = null;
  }

  override pointermove(info: PointerInfo<PointerEvent>): void {
    this.tickPointers.push(info);
    this.activeTee?.onPointerMove(info, this.screenToWorld(info.pos));
  }

  override pointerup(info: PointerInfo<PointerEvent>): void {
    this.tickPointers.push(info);
    this.activeTee?.onPointerUp();
  }

  override pointerdown(info: PointerInfo<PointerEvent>): void {
    this.tickPointers.push(info);
    this.activeTee?.onPointerDown(this.runtime);
  }

  private focusTeeCamera(tee: Tee, immediate: boolean): void {
    const data = tee.getData();
    const zoom = clamp(
      tee.customCamera()
        ? this.getNecessaryZoom(
            data.cameraBr,
            data.cameraTl,
            data.cameraPadding,
          )
        : 1,
      data.cameraMinZoom,
      data.cameraMaxZoom,
    );
    const center = tee.customCamera()
      ? data.cameraBr.avg(data.cameraTl)
      : tee.pos;
    if (immediate) {
      this.snapCameraTo(center);
      this.snapCameraZoomTo(zoom);
    } else {
      this.moveCameraTo(center);
      this.zoomCameraTo(zoom);
    }
  }

  /**
   * Converts a pointer position (relative to the center of the canvas) to a world position, taking into account camera position and zoom
   */
  screenToWorld(pos: Vector2): Vector2 {
    return pos.div(this.cameraZoom).add(this.cameraPos);
  }

  worldToScreen(pos: Vector2): Vector2 {
    return pos.sub(this.cameraPos).mult(this.cameraZoom);
  }

  private updateCameraMovement(delta: number): void {
    if (!this.cameraTarget && !this.cameraZoomTarget) return;

    // Update position
    if (this.cameraTarget) {
      const distanceSq = this.cameraPos.distSq(this.cameraTarget);

      if (distanceSq < 0.0001) {
        this.cameraPos = this.cameraTarget;
        this.cameraTarget = null;
      } else {
        const baseFrameMs = 1000 / 60;
        const progress =
          1 - Math.pow(1 - this.cameraLerpAmount, delta / baseFrameMs);
        this.cameraPos = this.cameraPos.lerp(this.cameraTarget, progress);
      }
    }

    // Update zoom
    if (this.cameraZoomTarget !== null) {
      const difference = Math.abs(this.cameraZoom - this.cameraZoomTarget);

      if (difference < 0.0001) {
        this.cameraZoom = this.cameraZoomTarget;
        this.cameraZoomTarget = null;
      } else {
        const baseFrameMs = 1000 / 60;
        const progress =
          1 - Math.pow(1 - this.cameraZoomLerpAmount, delta / baseFrameMs);
        this.cameraZoom =
          this.cameraZoom +
          (this.cameraZoomTarget - this.cameraZoom) * progress;
      }
    }
  }

  /**
   * Smoothly moves the camera toward a world position.
   */
  moveCameraTo(pos: Vector2, lerpAmount: number = 0.15): void {
    this.cameraTarget = pos.clone();
    this.cameraLerpAmount = lerpAmount;
  }

  /**
   * Immediately places the camera at a world position and cancels any smooth movement.
   */
  snapCameraTo(pos: Vector2): void {
    this.cameraPos = pos.clone();
    this.cameraTarget = null;
  }

  /**
   * Smoothly changes the camera zoom toward a target zoom level.
   */
  zoomCameraTo(zoom: number, lerpAmount: number = 0.15): void {
    this.cameraZoomTarget = zoom;
    this.cameraZoomLerpAmount = lerpAmount;
  }

  /**
   * Immediately sets the camera zoom and cancels any smooth zoom movement.
   */
  snapCameraZoomTo(zoom: number): void {
    this.cameraZoom = zoom;
    this.cameraZoomTarget = null;
  }

  /**
   * Gets the necessary zoom level to contain two points with a certain amount of padding
   */
  getNecessaryZoom(a: Vector2, b: Vector2, padding: number = 0) {
    const aabb = new AABB(a, b);
    try {
      const renderer = $renderer.get();
      if (!renderer) return 1;
      const canvas = renderer.canvas;
      const zoomX = (canvas.clientWidth - padding) / aabb.width;
      const zoomY = (canvas.clientHeight - padding) / aabb.height;
      return Math.min(zoomX, zoomY);
    } catch (e) {
      return 1;
    }
  }

  getObjectAtPointer(pointer: PointerInfo | null): LevelObject<any> | null {
    if (!pointer) return null;
    const worldPos = this.screenToWorld(pointer.pos);
    for (const obj of this.objects.toReversed()) {
      if (obj.isPointInside(worldPos)) return obj;
    }
    return null;
  }

  removeObject(obj: LevelObject<any>): void {
    this.objects.remove(obj);
  }

  removeObjectFromLevel(obj: LevelObject<any>): void {
    this.removeObject(obj);
    const levelIndex = this.level.objects.indexOf(obj);
    if (levelIndex !== -1) {
      this.level.objects.splice(levelIndex, 1);
    }
  }

  addObject(obj: LevelObject<any>): void {
    this.objects.add(obj);
  }

  addObjectToLevel(obj: LevelObject<any>): void {
    this.addObject(obj);
    this.level.objects.push(obj);
    obj.editorOnAddToScene();
  }

  moveObjectToTop(obj: LevelObject<any>): void {
    this.removeObject(obj);
    this.addObject(obj);
  }

  moveObjectToBottom(obj: LevelObject<any>): void {
    this.removeObject(obj);
    this.objects.prepend(obj);
  }
}
