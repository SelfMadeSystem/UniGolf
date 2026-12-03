import { Ball, BallSchema } from './ball';
import { Tee } from './tee';
import type { LevelScene } from '@/scenes/levelScene';
import { getLevelScene } from '@/scenes/state';
import { Vector2 } from '@/utils/vec';
import type z from 'zod';

export const PlayerBallSchema = BallSchema;

export class PlayerBall extends Ball {
  static override schema = PlayerBallSchema;

  public shouldExist = true;

  constructor(
    options: z.input<typeof PlayerBallSchema>,
    public tee: Tee,
    public active: boolean,
  ) {
    super(options);
  }

  override tick(): void {
    if (this.active) super.tick();
    else this.prevPos = this.pos;
    if (this.inWater) return;

    const scene = getLevelScene();
    if (!scene) return;

    const objs = scene.objects.queryByBBox(this.getBaseAABB());

    for (const tee of objs) {
      if (!(tee instanceof Tee) || tee === this.tee) continue;
      if (!tee.isPointInside(this.pos)) continue;

      this.setActiveTee(tee);
      scene.runtime.saveState();
      this.shouldExist = false;
      break;
    }
  }

  setActiveTee(tee: Tee): void {
    this.pos = tee.pos;
    this.velocity = new Vector2(0, 0);
    this.tee.ball = null;
    this.tee = tee;
    tee.ball = this;
    tee.activate();
    tee.focusCamera();
  }

  override loadState(state: Record<string, unknown>, scene?: LevelScene): void {
    this.delete(false, scene); // TODO: figure out a better way
    if (this.tee.ball === this) this.tee.ball = null;
  }
}
