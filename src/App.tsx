import './index.css';
import { CanvasComponent } from './render/canvasComponent';
import type { Scene } from './scenes/scene';
import { $scene } from './scenes/state';
import { FpsChart } from './ui/FpsChart';
import { SceneContent } from './ui/sceneContent';
import { SceneContext } from './ui/sceneContext';
import { useStore } from '@nanostores/react';
import { AnimatePresence, motion } from 'motion/react';
import { useRef } from 'react';

export function App() {
  const fpsDetailsRef = useRef<HTMLDetailsElement>(null);
  const scene = useStore($scene);
  return (
    <>
      <CanvasComponent />
      <details
        ref={fpsDetailsRef}
        className="group absolute top-14 left-4 select-none"
        onClick={e => {
          e.preventDefault();
          fpsDetailsRef.current!.open = !fpsDetailsRef.current!.open;
        }}
        open
      >
        <summary className="group-open:hidden">Show FPS</summary>
        <FpsChart />
      </details>
      <AnimatePresence>
        <SceneUI key={scene.key} scene={scene} />
      </AnimatePresence>
    </>
  );
}

function SceneUI({ scene }: { scene: Scene }) {
  const activeScene = useStore($scene);
  return (
    <motion.div exit={{ opacity: 0 }} inert={scene !== activeScene}>
      <SceneContext.Provider value={scene}>
        <SceneContent scene={scene} />
      </SceneContext.Provider>
    </motion.div>
  );
}

export default App;
