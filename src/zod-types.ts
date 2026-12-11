import type { LevelObject } from './game/objects/levelObject';

declare module 'zod' {
  interface GlobalMeta {
    showInEditor?: boolean;
    relativeTo?: string;
    multiplier?: number;
    ofType?: string;
    // for some reason this is slowing down intellisense a lot
    // filter?: (obj: LevelObject<any>) => obj is LevelObject<any>;
    step?: number;
  }
}
