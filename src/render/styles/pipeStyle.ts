import { LAYERS, layerSchema } from '@/game/levelConfig';
import { pass } from '@/render/drawable';
import {
  defineStyle,
  registerStyle,
  registerStylePreset,
} from '@/render/style';
import '@/render/styles/wallStyle';
import { rgbSchema } from '@/utils/data';
import type { Vector2 } from '@/utils/vec';
import z from 'zod';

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

registerStyle(
  'seams',
  defineStyle({
    label: 'Seams',
    requires: ['polygon', 'wall'],
    params: z.object({
      layer: layerSchema.default(LAYERS.WALL_FILL),
      seamColor: rgbSchema.default('#29694f'),
      seamSpacing: z.number().positive().default(50),
      seamLength: z.number().positive().default(12.5),
      seamWidth: z.number().positive().default(1.5),
    }),
    *render({ polygon: { polys }, wall: { height }, z, params }) {
      const inset = params.seamLength;
      yield pass(
        params.layer,
        ctx => {
          ctx.save();
          ctx.translate(0, -height);
          ctx.lineCap = 'round';
          ctx.lineWidth = params.seamWidth;
          ctx.strokeStyle = params.seamColor;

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
              if (params.seamSpacing > 0 && nextLen >= inset * 2) {
                const count = seamCount(nextLen, params.seamSpacing);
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
    },
  }),
);
registerStyle(
  'rivets',
  defineStyle({
    label: 'Rivets',
    requires: ['polygon', 'wall'],
    params: z.object({
      layer: layerSchema.default(LAYERS.WALL_FILL),
      rivetColor: rgbSchema.default('#1d5440'),
      rivetInset: z.number().positive().default(5),
      rivetSize: z.number().positive().default(5),
    }),
    *render({ polygon: { polys }, wall: { height }, z, params }) {
      yield pass(
        params.layer,
        ctx => {
          ctx.save();
          ctx.translate(0, -height);
          ctx.fillStyle = params.rivetColor;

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

              if (
                nextLen < params.rivetInset * 2 ||
                prevLen < params.rivetInset * 2
              )
                continue;
              const incoming = curr.sub(prev);
              const convex = incoming.cross(nextEdge) * sign > 0;
              if (!convex) continue;
              const inDir = incoming.normalize();
              const bisector = inward.add(inDir.cw90().mult(-sign)).normalize();
              const at = curr.add(bisector.mult(params.rivetInset));
              ctx.beginPath();
              ctx.arc(at.x, at.y, params.rivetSize * 0.2, 0, Math.PI * 2);
              ctx.fill();
            }
          }
          ctx.restore();
        },
        z,
      );
    },
  }),
);
registerStylePreset('industrial', [
  'height-fill',
  'height-stroke',
  'top-outline',
  'top-fill',
  'water-wall',
  'highlight',
]);
registerStylePreset('pipe', [
  'height-fill',
  'height-stroke',
  'top-outline',
  'top-fill',
  'water-wall',
  'seams',
  'rivets',
]);
