import type { LevelDefinition } from './levelDefinition';
import { LevelObjectCollection } from './levelObjectCollection';
import type { LevelObject } from './objects/levelObject';
import { Tee } from './objects/tee';
import { stepPhysics } from './physics';
import type { Vector2 } from '@/utils/vec';

export type LevelState = Map<LevelObject<any>, Record<string, unknown>>;

export class LevelRuntime {
  readonly objects: LevelObjectCollection;
  readonly stateStack: LevelState[] = [];
  activeTee: Tee | null;
  private readonly pendingFocus = new Set<ReturnType<typeof setTimeout>>();

  constructor(
    readonly definition: LevelDefinition,
    private readonly focusCamera: (tee: Tee, immediate: boolean) => void,
  ) {
    this.activeTee =
      (definition.objects.findLast(
        object => object instanceof Tee && object.get('active'),
      ) as Tee | undefined) ?? null;
    this.objects = new LevelObjectCollection(definition.objects);
  }

  tick(): void {
    for (const object of this.objects) {
      object.tick(this);
    }
    stepPhysics(this);
  }

  resetObjects(): void {
    for (const object of this.objects) {
      object.sceneReset(this);
    }
  }

  getCurrentState(): LevelState {
    const state: LevelState = new Map();
    for (const object of this.objects) {
      state.set(object, object.getState(this));
    }
    return state;
  }

  saveState(): void {
    this.stateStack.push(this.getCurrentState());
  }

  loadState(loadState: LevelState): void {
    this.cancelPendingFocus();
    this.activeTee = null;
    const state = new Map(loadState);
    for (const object of this.objects.toArray()) {
      if (this.objects.getById(object.id) !== object) continue;
      const saved = state.get(object);
      if (saved) {
        object.loadState(saved, this);
        state.delete(object);
      } else {
        this.objects.remove(object);
      }
    }
    for (const [object, saved] of state) {
      this.objects.add(object);
      object.loadState(saved, this);
    }
  }

  loadInitialState(): void {
    const state = this.stateStack[0];
    if (!state) throw new Error('No state initialized!');
    this.loadState(state);
  }

  loadLatestState(): void {
    const state = this.stateStack.at(-1);
    if (!state) throw new Error('No state initialized!');
    this.loadState(state);
  }

  popState(): void {
    if (this.stateStack.length > 1) this.stateStack.pop();
    this.loadLatestState();
  }

  resetState(): void {
    this.loadInitialState();
    this.stateStack.length = 1;
  }

  getObjectsAtPoint(point: Vector2): LevelObject<any>[] {
    return [...this.objects.queryByBBox(point)].filter(object =>
      object.isPointInside(point),
    );
  }

  activateTee(tee: Tee): void {
    this.activeTee = tee;
  }

  focusTee(tee: Tee, immediate = false): void {
    this.focusCamera(tee, immediate);
  }

  focusTeeLater(tee: Tee, delay: number): void {
    const timer = setTimeout(() => {
      this.pendingFocus.delete(timer);
      this.focusTee(tee);
    }, delay);
    this.pendingFocus.add(timer);
  }

  cancelPendingFocus(): void {
    for (const timer of this.pendingFocus) clearTimeout(timer);
    this.pendingFocus.clear();
  }

  dispose(): void {
    this.cancelPendingFocus();
  }
}
