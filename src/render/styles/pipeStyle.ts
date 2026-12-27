import { LAYERS } from '@/game/levelConfig';
import { type RenderPass, pass } from '@/render/drawable';
import {
  type StyleBaseContext,
  type StyleCapabilities,
  defineStyle,
  registerStyle,
  registerStylePreset,
} from '@/render/style';
import '@/render/styles/wallStyle';
import { rgbSchema } from '@/utils/data';
import type { Vector2 } from '@/utils/vec';
import z from 'zod';

type SeamsParams = {
  seamColor: string;
  seamSpacing: number;
  seamLength: number;
  seamWidth: number;
};

type RivetsParams = {
  rivetColor: string;
  rivetInset: number;
  rivetSize: number;
};

const MAX_SEAMS_PER_EDGE = 1024;

export function seamCount(length: number, spacing: number): number {
  return Math.min(Math.floor(length / spacing), MAX_SEAMS_PER_EDGE);
}

function signedArea(poly: Vector2[]): number {
  let area = 0;
  for (let i = 0; i < poly.length; i++) {
    const a = poly[i]!;
    const b = poly[(i + 1) % poly.length]!;
    area += a.x * b.y - b.x * a.y;
  }
  return area / 2;
}

/** Seams across each long edge and rivets inside each convex corner. */
function* seamsDetails(
  {
    polygon: { polys },
    wall: { height },
    z,
  }: StyleBaseContext & Pick<StyleCapabilities, 'polygon' | 'wall'>,
  p: SeamsParams,
): Iterable<RenderPass> {
  const inset = p.seamLength;
  yield pass(
    LAYERS.WALL_FILL,
    ctx => {
      ctx.save();
      ctx.translate(0, -height);
      ctx.lineCap = 'round';
      ctx.lineWidth = p.seamWidth;
      ctx.strokeStyle = p.seamColor;

      for (const poly of polys) {
        const n = poly.length;
        const sign = Math.sign(signedArea(poly)) || 1;
        for (let i = 0; i < n; i++) {
          const prev = poly[(i + n - 1) % n]!;
          const curr = poly[i]!;
          const next = poly[(i + 1) % n]!;
          const prevEdge = curr.sub(prev);
          const nextEdge = next.sub(curr);
          const nextLen = nextEdge.length();
          const prevLen = prevEdge.length();
          if (nextLen === 0 || prevLen === 0) continue;
          const dir = nextEdge.mult(1 / nextLen);
          // Inward normal for either winding.
          const inward = dir.cw90().mult(-sign);
          if (p.seamSpacing > 0 && nextLen >= inset * 2) {
            const count = seamCount(nextLen, p.seamSpacing);
            ctx.beginPath();
            for (let k = 1; k < count + 1; k++) {
              const at = curr.add(dir.mult((nextLen * k) / (count + 1)));
              const to = at.add(inward.mult(inset));
              ctx.moveTo(at.x, at.y);
              ctx.lineTo(to.x, to.y);
            }
            ctx.stroke();
          }
        }
      }
      ctx.restore();
    },
    z,
  );
}

/** Seams across each long edge and rivets inside each convex corner. */
function* rivetsDetails(
  {
    polygon: { polys },
    wall: { height },
    z,
  }: StyleBaseContext & Pick<StyleCapabilities, 'polygon' | 'wall'>,
  p: RivetsParams,
): Iterable<RenderPass> {
  yield pass(
    LAYERS.WALL_FILL,
    ctx => {
      ctx.save();
      ctx.translate(0, -height);
      ctx.fillStyle = p.rivetColor;

      for (const poly of polys) {
        const n = poly.length;
        const sign = Math.sign(signedArea(poly)) || 1;
        for (let i = 0; i < n; i++) {
          const prev = poly[(i + n - 1) % n]!;
          const curr = poly[i]!;
          const next = poly[(i + 1) % n]!;
          const prevEdge = curr.sub(prev);
          const nextEdge = next.sub(curr);
          const nextLen = nextEdge.length();
          const prevLen = prevEdge.length();
          if (nextLen === 0 || prevLen === 0) continue;
          const dir = nextEdge.mult(1 / nextLen);
          // Inward normal for either winding.
          const inward = dir.cw90().mult(-sign);

          if (nextLen < p.rivetInset * 2 || prevLen < p.rivetInset * 2)
            continue;
          const incoming = curr.sub(prev);
          const convex = incoming.cross(nextEdge) * sign > 0;
          if (!convex) continue;
          const inDir = incoming.normalize();
          const bisector = inward.add(inDir.cw90().mult(-sign)).normalize();
          const at = curr.add(bisector.mult(p.rivetInset));
          ctx.beginPath();
          ctx.arc(at.x, at.y, p.rivetSize * 0.2, 0, Math.PI * 2);
          ctx.fill();
        }
      }
      ctx.restore();
    },
    z,
  );
}

function createSeamsStyle() {
  return defineStyle({
    label: 'Seams',
    requires: ['polygon', 'wall'],
    params: z.object({
      seamColor: rgbSchema.default('#29694f'),
      seamSpacing: z.number().positive().default(50),
      seamLength: z.number().positive().default(12.5),
      seamWidth: z.number().positive().default(1.5),
    }),
    *render(ctx) {
      yield* seamsDetails(ctx, ctx.params);
    },
  });
}

function createRivetsStyle() {
  return defineStyle({
    label: 'Rivets',
    requires: ['polygon', 'wall'],
    params: z.object({
      rivetColor: rgbSchema.default('#1d5440'),
      rivetInset: z.number().positive().default(5),
      rivetSize: z.number().positive().default(5),
    }),
    *render(ctx) {
      yield* rivetsDetails(ctx, ctx.params);
    },
  });
}

registerStyle('seams', createSeamsStyle());
registerStyle('rivets', createRivetsStyle());
registerStylePreset('industrial', [
  'height-fill',
  'height-stroke',
  'outline',
  'top-fill',
  'water-wall',
  'highlight',
]);
registerStylePreset('pipe', [
  'height-fill',
  'height-stroke',
  'outline',
  'top-fill',
  'water-wall',
  'seams',
  'rivets',
]);
