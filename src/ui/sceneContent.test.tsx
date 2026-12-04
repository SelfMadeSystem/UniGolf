import { EditMenu } from './EditMenu';
import { MainMenu } from './MainMenu';
import { PlayMenu } from './PlayMenu';
import { SceneContent } from './sceneContent';
import { $selectedPlaceable } from '@/game/editor/state';
import { defaultLevelConfig } from '@/game/levelConfig';
import { EditScene } from '@/scenes/editScene';
import { MenuScene } from '@/scenes/menuScene';
import { PlayScene } from '@/scenes/playScene';
import { Scene } from '@/scenes/scene';
import { expect, test } from 'bun:test';

test('selects the UI for each scene and leaves unknown scenes empty', () => {
  const selectedPlaceable = $selectedPlaceable.get();
  const level = { objects: [], config: defaultLevelConfig };
  const edit = new EditScene(level);
  const play = new PlayScene(level);
  const menu = new MenuScene();
  class OtherScene extends Scene {}

  try {
    expect(SceneContent({ scene: edit })?.type).toBe(EditMenu);
    expect(SceneContent({ scene: play })?.type).toBe(PlayMenu);
    expect(SceneContent({ scene: menu })?.type).toBe(MainMenu);
    expect(SceneContent({ scene: new OtherScene() })).toBeNull();
  } finally {
    edit.dispose();
    play.dispose();
    $selectedPlaceable.set(selectedPlaceable);
  }
});
