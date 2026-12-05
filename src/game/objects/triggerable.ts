import type { LevelRuntime } from '../levelRuntime';

export interface Triggerable {
  trigger(runtime: LevelRuntime): void;
}
