import type { EditManager } from '../editManager';
import type { InteractionMode } from './interactionMode';
import { CircleObject } from '@/game/objects/circleObject';
import { LevelObject } from '@/game/objects/levelObject';
import { PolyObject } from '@/game/objects/polyObject';
import { RigidBody } from '@/game/objects/rigidBody';
import type { PointerInfo } from '@/render/pointerEvents';
import { AABB } from '@/utils/aabb';
import { Vector2 } from '@/utils/vec';

type ResizeState = {
  position: Vector2;
  scale?: Vector2;
  radius?: number;
};

function captureState(
  objects: Set<LevelObject>,
): Map<LevelObject, ResizeState> {
  return new Map(
    [...objects].map(obj => [
      obj,
      {
        position: obj.pos,
        scale: obj instanceof PolyObject ? obj.scale : undefined,
        radius:
          obj instanceof CircleObject || obj instanceof RigidBody
            ? obj.radius
            : undefined,
      },
    ]),
  );
}

function restoreState(states: Map<LevelObject, ResizeState>): void {
  for (const [obj, state] of states) {
    obj.set('position', state.position);
    if (obj instanceof PolyObject && state.scale) obj.set('scale', state.scale);
    if (
      (obj instanceof CircleObject || obj instanceof RigidBody) &&
      state.radius !== undefined
    )
      obj.set('radius', state.radius);
  }
}

export class ResizeMode implements InteractionMode {
  private ogState = new Map<LevelObject, ResizeState>();
  private sourceAABB: AABB | null = null;
  private direction = new Vector2(1, 1);
  constructor(private editManager: EditManager) {}

  pointermove(info: PointerInfo): void {
    const scene = this.editManager.scene;
    const pointerPos = scene.screenToWorld(info.pos);

    if (!this.editManager.startPointer) return;

    const sourceAABB = this.sourceAABB;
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

    const anchor = sourceAABB.tl;
    const delta = pointerPos.sub(anchor);
    const direction = new Vector2(
      delta.x === 0 ? this.direction.x : Math.sign(delta.x),
      delta.y === 0 ? this.direction.y : Math.sign(delta.y),
    );
    const minSize = 1;
    let size = new Vector2(
      Math.max(Math.abs(delta.x), minSize),
      Math.max(Math.abs(delta.y), minSize),
    );
    if (!hasScale) size = new Vector2(Math.max(size.x, size.y));
    const targetAABB = new AABB(anchor, anchor.add(size.mult(direction)));
    restoreState(this.ogState);
    this.editManager.transformSelectionAABB(sourceAABB, targetAABB, direction);
    this.direction = direction;
  }

  pointerup(info: PointerInfo): void {
    const scene = this.editManager.scene;
    const currentAABB = this.editManager.getSelectedAABB();
    if (currentAABB) {
      const snappedTL = this.editManager.getSnappedPoint(currentAABB.tl);
      const snappedBR = this.editManager.getSnappedPoint(currentAABB.br);
      const minSize = scene.editorGrid.gridSize;
      const targetAABB = new AABB(
        new Vector2(
          this.direction.x < 0
            ? Math.min(snappedTL.x, snappedBR.x - minSize)
            : snappedTL.x,
          this.direction.y < 0
            ? Math.min(snappedTL.y, snappedBR.y - minSize)
            : snappedTL.y,
        ),
        new Vector2(
          this.direction.x < 0
            ? snappedBR.x
            : Math.max(snappedBR.x, snappedTL.x + minSize),
          this.direction.y < 0
            ? snappedBR.y
            : Math.max(snappedBR.y, snappedTL.y + minSize),
        ),
      );
      this.editManager.transformSelectionAABB(currentAABB, targetAABB);
    }

    for (const obj of this.editManager.selectedObjects) {
      obj.set('position', obj.pos);
      obj.stopDragging();
    }
    const newState = captureState(this.editManager.selectedObjects);

    this.editManager.startPointer = null;
    this.editManager.setMode(this.editManager.selectedTool);

    const oldState = this.ogState;

    this.editManager.history.push({
      name: `Resized ${this.editManager.selectedObjects.size} objects`,
      redo() {
        restoreState(newState);
      },
      undo() {
        restoreState(oldState);
      },
    });
  }

  pointerdown(info: PointerInfo): void {
    this.ogState = captureState(this.editManager.selectedObjects);
    this.sourceAABB = this.editManager.getSelectedAABB();
    this.direction = new Vector2(1, 1);
    for (const obj of this.editManager.selectedObjects) {
      obj.startDragging();
    }
  }
}
