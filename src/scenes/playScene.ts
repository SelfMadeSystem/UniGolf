import { LevelScene } from './levelScene';
import type { LevelDefinition } from '@/game/levelDefinition';
import { markFpsTick } from '@/stores/fpsChart';

export class PlayScene extends LevelScene {
  constructor(level: LevelDefinition) {
    super(level);
    this.runtime.resetObjects();
    this.runtime.saveState();
  }

  override get playing() {
    return true;
  }

  override tick(): void {
    this.runtime.tick();
    markFpsTick();

    super.tick();
  }
}
