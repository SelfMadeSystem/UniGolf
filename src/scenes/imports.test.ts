import { describe, test } from 'bun:test';
import { join } from 'node:path';

const entryPoints = [
  'scenes/editScene.ts',
  'scenes/levelScene.ts',
  'scenes/playScene.ts',
  'scenes/menuScene.ts',
  'scenes/state.ts',
  'render/renderer.ts',
  'ui/EditMenu.tsx',
  'ui/PlayMenu.tsx',
  'ui/MainMenu.tsx',
  'ui/editor/EditorOptions.tsx',
  'ui/editor/LevelControls.tsx',
  'ui/sceneContext.tsx',
];

describe('scene module initialization', () => {
  for (const entryPoint of entryPoints) {
    test(`imports ${entryPoint} in a fresh process`, () => {
      const path = join(import.meta.dir, '..', entryPoint);
      const result = Bun.spawnSync([
        process.execPath,
        '-e',
        `import ${JSON.stringify(path)}`,
      ]);
      if (result.exitCode !== 0) {
        throw new Error(
          `Import failed: ${entryPoint}\n${result.stderr.toString()}`,
        );
      }
    });
  }
});
