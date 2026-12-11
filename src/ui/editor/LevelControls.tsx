import { PlayScene } from '@/scenes/playScene';
import { $scene } from '@/scenes/state';
import { isCurrentScene, useEditScene } from '@/ui/sceneContext';
import { Icon } from '@iconify/react';
import { useState } from 'react';
import { LevelManagerDialog } from './LevelManagerDialog';

export function LevelControls() {
  const levelScene = useEditScene();
  const handlePlay = () => {
    if (!isCurrentScene(levelScene)) return;
    $scene.set(new PlayScene(levelScene.level));
  };

  const [open, setOpen] = useState(false);

  return (
    <div className="flex gap-2 p-2">
      <button
        title="Play Level"
        className="cursor-pointer rounded bg-green-600 px-4 py-2 text-white hover:bg-green-700"
        onClick={handlePlay}
      >
        <Icon icon="mdi:play" width={20} height={20} />
      </button>
      <button
        title="Save / Load Levels"
        className="cursor-pointer rounded bg-blue-600 px-4 py-2 text-white hover:bg-blue-700"
        onClick={() => setOpen(true)}
      >
        <Icon icon="mdi:content-save" width={20} height={20} />
      </button>
      {open && <LevelManagerDialog onClose={() => setOpen(false)} />}
    </div>
  );
}
