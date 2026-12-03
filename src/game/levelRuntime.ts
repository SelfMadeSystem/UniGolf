import type { LevelDefinition } from './levelDefinition';
import { LevelObjectCollection } from './levelObjectCollection';
import type { LevelObject } from './objects/levelObject';
import { Tee } from './objects/tee';
import { Water } from './objects/water';
import { stepPhysics } from './physics';
import type { LevelScene } from '@/scenes/levelScene';

export type LevelState = Map<LevelObject<any>, Record<string, unknown>>;

export class LevelRuntime {
  readonly objects: LevelObjectCollection;
  readonly stateStack: LevelState[] = [];
  activeTee: Tee | null;

  constructor(
    readonly definition: LevelDefinition,
    private readonly scene: LevelScene,
  ) {
    this.activeTee =
      (definition.objects.findLast(
        object => object instanceof Tee && object.get('active'),
      ) as Tee | undefined) ?? null;
    this.objects = new LevelObjectCollection(definition.objects);
    this.objects.addType(Water);
  }

  tick(): void {
    for (const object of this.objects) {
      object.tick();
    }
    stepPhysics(this);
  }

  resetObjects(): void {
    for (const object of this.objects) {
      object.sceneReset(this.scene);
    }
  }

  getCurrentState(): LevelState {
    const state: LevelState = new Map();
    for (const object of this.objects) {
      state.set(object, object.getState(this.scene));
    }
    return state;
  }

  saveState(): void {
    this.stateStack.push(this.getCurrentState());
  }

  loadState(loadState: LevelState): void {
    const state = new Map(loadState);
    for (const object of this.objects.toArray()) {
      if (this.objects.getById(object.id) !== object) continue;
      const saved = state.get(object);
      if (saved) {
        object.loadState(saved, this.scene);
        state.delete(object);
      } else {
        object.delete(false, this.scene);
      }
    }
    for (const [object, saved] of state) {
      this.objects.add(object);
      object.loadState(saved, this.scene);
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
}
