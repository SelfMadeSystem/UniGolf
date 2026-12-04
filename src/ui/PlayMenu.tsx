import { isCurrentScene, usePlayScene } from './sceneContext';
import { EditScene } from '@/scenes/editScene';
import { MenuScene } from '@/scenes/menuScene';
import { $scene } from '@/scenes/state';
import { motion } from 'motion/react';

export function PlayMenu() {
  const levelScene = usePlayScene();
  return (
    <>
      <motion.div
        className="absolute top-0 left-0 flex items-center justify-center"
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        exit={{ opacity: 0 }}
      >
        <button
          className="hidden cursor-pointer rounded bg-gray-800 px-4 py-2 text-white"
          onClick={() => {
            if (isCurrentScene(levelScene)) $scene.set(new MenuScene());
          }}
        >
          Back to Menu
        </button>
        <button
          className="cursor-pointer rounded bg-gray-800 px-4 py-2 text-white"
          onClick={() => {
            if (isCurrentScene(levelScene)) {
              levelScene.runtime.loadInitialState();
              $scene.set(new EditScene(levelScene.level));
            }
          }}
        >
          Edit Level
        </button>
      </motion.div>
      <motion.div
        className="absolute top-0 right-0 flex items-center justify-center"
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        exit={{ opacity: 0 }}
      >
        <button
          className="cursor-pointer rounded bg-gray-800 px-4 py-2 text-white"
          onClick={() => {
            if (isCurrentScene(levelScene)) {
              levelScene.runtime.popState();
            }
          }}
        >
          Undo
        </button>
        <button
          className="cursor-pointer rounded bg-gray-800 px-4 py-2 text-white"
          onClick={() => {
            if (isCurrentScene(levelScene)) {
              levelScene.runtime.resetState();
            }
          }}
        >
          Reset
        </button>
      </motion.div>
    </>
  );
}
