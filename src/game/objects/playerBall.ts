import { Ball, BallSchema } from './ball';
import { Tee } from './tee';
import type { LevelRuntime } from '@/game/levelRuntime';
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

  override tick(runtime: LevelRuntime): void {
    if (this.active) super.tick(runtime);
    else this.prevPos = this.pos;
    if (this.inWater) return;

    const objs = runtime.objects.queryByBBox(this.getBaseAABB());

    for (const tee of objs) {
      if (!(tee instanceof Tee) || tee === this.tee) continue;
      if (!tee.isPointInside(this.pos)) continue;

      this.setActiveTee(tee, runtime);
      runtime.saveState();
      this.shouldExist = false;
      break;
    }
  }

  setActiveTee(tee: Tee, runtime: LevelRuntime): void {
    this.pos = tee.pos;
    this.velocity = new Vector2(0, 0);
    this.tee.ball = null;
    this.tee = tee;
    tee.ball = this;
    runtime.activateTee(tee);
    runtime.focusTee(tee);
  }

  override loadState(
    state: Record<string, unknown>,
    runtime: LevelRuntime,
  ): void {
    runtime.objects.remove(this);
    if (this.tee.ball === this) this.tee.ball = null;
  }
}
