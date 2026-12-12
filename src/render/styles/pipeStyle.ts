import { LAYERS } from '@/game/levelConfig';
import { type RenderPass, pass } from '@/render/drawable';
import { type StyleGeometry, defineStyle, registerStyle } from '@/render/style';
import { highlightPass } from '@/render/styles/builtin';
import { renderWall, wallParamsSchema } from '@/render/styles/wallStyle';
import { rgbSchema } from '@/utils/data';
import type { Vector2 } from '@/utils/vec';
import z from 'zod';

type PipeParams = {
  seamColor: string;
  rivetColor: string;
  seamSpacing: number;
  seamLength: number;
  rivets: boolean;
};

const RIVET_INSET = 5;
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
function* pipeDetails(
  { info, polys, z }: StyleGeometry,
  p: PipeParams,
): Iterable<RenderPass> {
  const height = info.config.wallHeight;
  const inset = p.seamLength;
  yield pass(
    LAYERS.WALL_FILL,
    ctx => {
      ctx.save();
      ctx.translate(0, -height);
      ctx.lineCap = 'round';
      ctx.lineWidth = info.config.outlineWidth * 0.75;
      ctx.strokeStyle = p.seamColor;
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

          if (
            !p.rivets ||
            nextLen < RIVET_INSET * 2 ||
            prevLen < RIVET_INSET * 2
          )
            continue;
          const incoming = curr.sub(prev);
          const convex = incoming.cross(nextEdge) * sign > 0;
          if (!convex) continue;
          const inDir = incoming.normalize();
          const bisector = inward.add(inDir.cw90().mult(-sign)).normalize();
          const at = curr.add(bisector.mult(RIVET_INSET));
          ctx.beginPath();
          ctx.arc(at.x, at.y, RIVET_INSET * 0.2, 0, Math.PI * 2);
          ctx.fill();
        }
      }
      ctx.restore();
    },
    z,
  );
}

function createPipeStyle(color: string, outlineColor: string) {
  return defineStyle({
    params: wallParamsSchema(color, outlineColor).extend({
      highlight: rgbSchema.default('#ffffff'),
      seamColor: rgbSchema.default(outlineColor),
      rivetColor: rgbSchema.default('#1d5440'),
      seamSpacing: z.number().positive().default(50),
      seamLength: z.number().positive().default(12.5),
      rivets: z.boolean().default(true),
    }),
    *render(ctx) {
      yield* renderWall(ctx, ctx.params);
      yield* highlightPass(ctx, ctx.params.highlight);
      yield* pipeDetails(ctx, ctx.params);
    },
  });
}

for (const type of ['wall', 'movingWall'] as const) {
  registerStyle(type, 'pipe', createPipeStyle('#388164', '#29694f'));
}
