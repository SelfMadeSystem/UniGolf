import { EditMenu } from './EditMenu';
import { MainMenu } from './MainMenu';
import { PlayMenu } from './PlayMenu';
import { EditScene } from '@/scenes/editScene';
import { MenuScene } from '@/scenes/menuScene';
import { PlayScene } from '@/scenes/playScene';
import type { Scene } from '@/scenes/scene';

/**
 * Renders the appropriate menu component based on the current scene.
 *
 * This exists here instead of a Scene.ui property to prevent cyclic
 * dependencies between the scene and UI components.
 *
 * @param scene The current scene to determine which menu to display.
 */
export function SceneContent({ scene }: { scene: Scene }) {
  if (scene instanceof EditScene) return <EditMenu />;
  if (scene instanceof PlayScene) return <PlayMenu />;
  if (scene instanceof MenuScene) return <MainMenu />;
  return null;
}
