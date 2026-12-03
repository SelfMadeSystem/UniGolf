import type { LAYERS, LevelConfig } from '@/game/levelConfig';
import type { Tee } from '@/game/objects/tee';
import type { AABB } from '@/utils/aabb';

export type RenderPass = {
  layer: LAYERS;
  draw: (ctx: CanvasRenderingContext2D) => void;
};

export type CanvasRenderInfo = {
  delta: number;
  tickInterp: number;
  tick: number;
  tickWithInterp: number;
};

export type RenderInfo = CanvasRenderInfo & {
  visibleArea: AABB;
  zoom: number;
  dprZoom: number;
  // All current drawables belong to a level; split this only if generic views need it.
  config: LevelConfig;
  playing: boolean;
  activeTee: Tee | null;
  shadowPath: Path2D;
};

export interface Drawable {
  render(info: RenderInfo): Iterable<RenderPass>;
}

export function pass(
  layer: LAYERS,
  draw: (ctx: CanvasRenderingContext2D) => void,
): RenderPass {
  return { layer, draw };
}

export function renderDrawables(
  drawables: Drawable[],
  info: RenderInfo,
  ctx: CanvasRenderingContext2D,
  passes: RenderPass[] = [],
) {
  const renderPasses: RenderPass[][] = [];

  const addPasses = (passes: Iterable<RenderPass>) => {
    for (const pass of passes) {
      if (!renderPasses[pass.layer]) {
        renderPasses[pass.layer] = [];
      }
      renderPasses[pass.layer]!.push(pass);
    }
  };

  for (const drawable of drawables) {
    addPasses(drawable.render(info));
  }

  addPasses(passes);

  for (const layerPasses of renderPasses) {
    if (!layerPasses) continue;
    for (const pass of layerPasses) {
      pass.draw(ctx);
    }
  }
}
