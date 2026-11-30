import type { EditManager } from '../editManager';
import type { InteractionMode } from './interactionMode';
import { LevelObject } from '@/game/objects/levelObject';
import type { PointerInfo } from '@/render/pointerEvents';
import { AABB } from '@/utils/aabb';
import { Vector2 } from '@/utils/vec';

export class ResizeMode implements InteractionMode {
  public ogState: Map<LevelObject, AABB> = new Map();
  constructor(private editManager: EditManager) {}

  pointermove(info: PointerInfo): void {
    const scene = this.editManager.scene;
    const pointerPos = scene.screenToWorld(info.pos);

    if (!this.editManager.startPointer) return;

    const sourceAABB = this.editManager.getSelectedAABB();
    if (!sourceAABB) return;

    if (
      this.editManager.selectedObjects.size === 1 &&
      'doesntScale' in this.editManager.selectedObjects.values().next().value!
    )
      return;

    const hasScale =
      this.editManager.selectedObjects.size > 1 ||
      'scale' in
        this.editManager.selectedObjects.values().next().value!.getData();

    const minSize = 1;
    let targetBR: Vector2;

    if (hasScale)
      targetBR = new Vector2(
        Math.max(pointerPos.x, sourceAABB.tl.x + minSize),
        Math.max(pointerPos.y, sourceAABB.tl.y + minSize),
      );
    else {
      const maxDelta = Math.max(
        pointerPos.x - sourceAABB.tl.x,
        pointerPos.y - sourceAABB.tl.y,
        minSize,
      );
      targetBR = new Vector2(
        sourceAABB.tl.x + maxDelta,
        sourceAABB.tl.y + maxDelta,
      );
    }
    const targetAABB = new AABB(sourceAABB.tl, targetBR);
    this.editManager.transformSelectionAABB(sourceAABB, targetAABB);
  }

  pointerup(info: PointerInfo): void {
    const scene = this.editManager.scene;
    const currentAABB = this.editManager.getSelectedAABB();
    if (currentAABB) {
      const snappedTL = this.editManager.getSnappedPoint(currentAABB.tl);
      const snappedBR = this.editManager.getSnappedPoint(currentAABB.br);
      const minSize = scene.editorGrid.gridSize;
      const targetAABB = new AABB(
        snappedTL,
        new Vector2(
          Math.max(snappedBR.x, snappedTL.x + minSize),
          Math.max(snappedBR.y, snappedTL.y + minSize),
        ),
      );
      this.editManager.transformSelectionAABB(currentAABB, targetAABB);
    }

    const newState = new Map<LevelObject, AABB>();

    for (const obj of this.editManager.selectedObjects) {
      obj.set('position', obj.pos);
      obj.stopDragging();
      newState.set(obj, obj.getAABB());
    }

    this.editManager.startPointer = null;
    this.editManager.setMode(this.editManager.selectedTool);

    const oldState = this.ogState;

    this.editManager.history.push({
      name: `Resized ${this.editManager.selectedObjects.size} objects`,
      redo() {
        for (const [obj, aabb] of newState) {
          obj.setAABB(aabb);
        }
      },
      undo() {
        for (const [obj, aabb] of oldState) {
          obj.setAABB(aabb);
        }
      },
    });
  }

  pointerdown(info: PointerInfo): void {
    this.ogState = new Map();
    for (const obj of this.editManager.selectedObjects) {
      obj.startDragging();
      this.ogState.set(obj, obj.getAABB());
    }
  }
}
