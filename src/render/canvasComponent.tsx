import { Renderer } from './renderer';
import { useEffect, useRef } from 'react';

export function CanvasComponent() {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const rendererRef = useRef<Renderer | null>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;

    let theRenderer: Renderer;

    if (!rendererRef.current) {
      const newRenderer = new Renderer(canvas);
      newRenderer.start();
      theRenderer = newRenderer;
      rendererRef.current = newRenderer;
    } else {
      theRenderer = rendererRef.current;
    }

    const handleResize = () => {
      canvas.width = canvas.clientWidth * window.devicePixelRatio;
      canvas.height = canvas.clientHeight * window.devicePixelRatio;
      theRenderer.render({
        tick: 0,
        tickInterp: 0,
        tickWithInterp: 0,
        ...theRenderer.lastRenderInfo,
        delta: 0,
      });
    };

    handleResize();
    const resizeObserver = new ResizeObserver(handleResize);
    resizeObserver.observe(canvas);

    return () => {
      resizeObserver.disconnect();
      theRenderer.stop();
    };
  }, [canvasRef]);

  return <canvas ref={canvasRef} className="absolute inset-0 h-full w-full" />;
}
