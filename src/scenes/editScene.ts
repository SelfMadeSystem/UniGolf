import { LevelScene } from './levelScene';
import { EditManager } from '@/game/editor/editManager';
import { EditorGrid } from '@/game/editor/editorGrid';
import { defaultPlaceable } from '@/game/editor/placeables';
import { $selectedPlaceable } from '@/game/editor/state';
import type { LevelDefinition } from '@/game/levelDefinition';
import type { LevelObject } from '@/game/objects/levelObject';
import { Tee } from '@/game/objects/tee';
import type { PointerInfo } from '@/render/pointerEvents';
import { EditMenu } from '@/ui/EditMenu';
import { Vector2 } from '@/utils/vec';

export class EditScene extends LevelScene {
  public editManager: EditManager = new EditManager(this);
  public editorGrid: EditorGrid = new EditorGrid(25, this);
  private activeTouchPointers = new Map<number, Vector2>();
  private readonly teeListeners = new Map<Tee, () => void>();
  private stopTrackingTees: (() => void) | null = null;
  private multiTouchState: {
    initialCentroid: Vector2;
    initialDistance: number;
    startZoom: number;
    worldAtInitialCentroid: Vector2;
  } | null = null;

  constructor(level: LevelDefinition) {
    super(level);
    this.runtime.resetObjects();
    this.activate();
    this.drawables.push(this.editManager);
    this.drawables.push(this.editorGrid);
    $selectedPlaceable.set(defaultPlaceable);
  }

  override activate(): void {
    if (this.stopTrackingTees) return;
    for (const object of this.objects) this.trackTee(object);
    this.stopTrackingTees = this.objects.onChange((object, added) => {
      if (added) this.trackTee(object);
      else if (object instanceof Tee) {
        this.teeListeners.get(object)?.();
        this.teeListeners.delete(object);
      }
    });
  }

  private trackTee(object: LevelObject<any>): void {
    if (!(object instanceof Tee)) return;
    this.teeListeners.set(
      object,
      object.on('active', active => {
        if (!active || this.runtime.activeTee === object) return;
        this.runtime.activeTee?.set('active', false);
        this.runtime.activateTee(object);
      }),
    );
  }

  override dispose(): void {
    this.stopTrackingTees?.();
    this.stopTrackingTees = null;
    for (const unsubscribe of this.teeListeners.values()) unsubscribe();
    this.teeListeners.clear();
    super.dispose();
  }

  override get ui() {
    return EditMenu;
  }

  override pointermove(info: PointerInfo<PointerEvent>): void {
    if (info.event.pointerType === 'touch') {
      // Ignore touch move events for pointers that never received pointerdown
      // (e.g. browser scrolling inside a scrollable container).
      if (!this.activeTouchPointers.has(info.event.pointerId)) {
        return;
      }

      this.activeTouchPointers.set(info.event.pointerId, info.pos);

      if (this.activeTouchPointers.size >= 2) {
        const pointers = [...this.activeTouchPointers.values()];
        const firstPointer = pointers[0];
        const secondPointer = pointers[1];

        if (!firstPointer || !secondPointer) {
          return;
        }

        const centroid = new Vector2(
          (firstPointer.x + secondPointer.x) / 2,
          (firstPointer.y + secondPointer.y) / 2,
        );
        const distance = firstPointer.sub(secondPointer).length();

        if (!this.multiTouchState) {
          this.multiTouchState = {
            initialCentroid: centroid,
            initialDistance: distance,
            startZoom: this.cameraZoom,
            worldAtInitialCentroid: this.screenToWorld(centroid),
          };
        }

        if (this.multiTouchState) {
          const scale =
            distance / Math.max(this.multiTouchState.initialDistance, 0.0001);
          const newZoom = Math.max(
            0.1,
            Math.min(10, this.multiTouchState.startZoom * scale),
          );
          this.cameraZoom = newZoom;
          this.cameraPos = this.multiTouchState.worldAtInitialCentroid.sub(
            centroid.div(newZoom),
          );
        }

        info.event.preventDefault();
        info.event.stopPropagation();
        return;
      }

      this.multiTouchState = null;
    }

    this.editManager.pointermove(info);
  }

  override pointerdown(info: PointerInfo<PointerEvent>): void {
    if (info.event.pointerType === 'touch') {
      this.activeTouchPointers.set(info.event.pointerId, info.pos);

      if (this.activeTouchPointers.size <= 1) {
        this.multiTouchState = null;
        this.editManager.pointerdown(info);
        return;
      }

      this.multiTouchState = null;
      return;
    }

    this.editManager.pointerdown(info);
  }

  override pointerup(info: PointerInfo<PointerEvent>): void {
    if (info.event.pointerType === 'touch') {
      // Ignore touch end events for pointers that never started in-scene.
      if (!this.activeTouchPointers.has(info.event.pointerId)) {
        return;
      }

      this.activeTouchPointers.delete(info.event.pointerId);

      if (this.activeTouchPointers.size < 2) {
        this.multiTouchState = null;
        this.editManager.pointerup(info);
        return;
      }

      this.multiTouchState = null;
      return;
    }

    this.editManager.pointerup(info);
  }

  override pointerwheel(info: PointerInfo<WheelEvent>): void {
    const scale = Math.exp(-info.event.deltaY * 0.001);
    const worldBefore = this.screenToWorld(info.pos);

    const newZoom = Math.max(0.1, Math.min(10, this.cameraZoom * scale));
    this.cameraZoom = newZoom;

    this.cameraPos = worldBefore.sub(info.pos.div(newZoom));

    info.event.preventDefault();
    info.event.stopPropagation();
  }

  override keydown(event: KeyboardEvent): void {
    this.editManager.handleKeyDown(event);
  }
}
