import { EditScene } from './editScene';
import { defaultLevel } from '@/game/defaultLevel';
import type { Scene } from '@/scenes/scene';
import { atom } from 'nanostores';

export const $scene = atom<Scene>(new EditScene(defaultLevel()));

$scene.listen((scene, previous) => {
  if (scene !== previous) {
    previous?.dispose();
    scene.activate();
  }
});
