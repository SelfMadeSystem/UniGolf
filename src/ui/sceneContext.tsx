import { EditScene } from '@/scenes/editScene';
import { PlayScene } from '@/scenes/playScene';
import type { Scene } from '@/scenes/scene';
import { $scene } from '@/scenes/state';
import { createContext, useContext } from 'react';

export const SceneContext = createContext<Scene | null>(null);

export function useEditScene(): EditScene {
  const scene = useContext(SceneContext);
  if (!(scene instanceof EditScene))
    throw new Error('Editor UI requires an edit scene');
  return scene;
}

export function usePlayScene(): PlayScene {
  const scene = useContext(SceneContext);
  if (!(scene instanceof PlayScene))
    throw new Error('Play UI requires a play scene');
  return scene;
}

export function isCurrentScene(scene: Scene): boolean {
  return $scene.get() === scene;
}
