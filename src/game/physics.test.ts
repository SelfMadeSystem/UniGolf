import { defaultLevelConfig } from './levelConfig';
import { Ball } from './objects/ball';
import { MovingWall } from './objects/movingWall';
import { Wall } from './objects/wall';
import { stepPhysics } from './physics';
import {
  polyCollision,
  rigidBodyCollision,
  segmentCollision,
} from '@/game/collisionMath';
import type { LevelDefinition } from '@/game/levelDefinition';
import { PlayScene } from '@/scenes/playScene';
import { $scene } from '@/scenes/state';
import { Segment } from '@/utils/line';
import { Vector2 } from '@/utils/vec';
import { afterAll, afterEach, describe, expect, spyOn, test } from 'bun:test';

const originalPath2D = Object.getOwnPropertyDescriptor(globalThis, 'Path2D');
Object.defineProperty(globalThis, 'Path2D', {
  configurable: true,
  value: class Path2D {},
});

const originalScene = $scene.get();

afterEach(() => {
  $scene.set(originalScene);
});

afterAll(() => {
  if (originalPath2D) {
    Object.defineProperty(globalThis, 'Path2D', originalPath2D);
  } else {
    Reflect.deleteProperty(globalThis, 'Path2D');
  }
});

function body(x: number, y: number, vx: number, vy: number, radius = 1) {
  return {
    position: new Vector2(x, y),
    velocity: new Vector2(vx, vy),
    radius,
  };
}

describe('continuous collision detection', () => {
  test.each([
    new Vector2(40, 40),
    new Vector2(-40, 40),
    new Vector2(40, -40),
    new Vector2(-40, -40),
  ])('keeps mirrored polygon faces outward for scale %s', scale => {
    const wall = new Wall({ scale });
    const hit = polyCollision(body(0, -30, 0, 20), wall.getSegments());
    expect(hit?.normal.x).toBeCloseTo(0);
    expect(hit?.normal.y).toBeCloseTo(-1);
  });

  test('finds a head-on ball collision using relative velocity', () => {
    const collision = rigidBodyCollision(body(0, 0, 3, 0), body(6, 0, -1, 0));
    expect(collision?.step).toBeCloseTo(1);
    expect(collision?.normal.x).toBeCloseTo(1);
    expect(collision?.normal.y).toBeCloseTo(0);
  });

  test('rejects stationary, separating, missed, and out-of-step ball pairs', () => {
    const stationary = body(0, 0, 0, 0);
    expect(rigidBodyCollision(stationary, body(5, 0, 0, 0))).toBeNull();
    expect(rigidBodyCollision(stationary, body(5, 0, 1, 0))).toBeNull();
    expect(rigidBodyCollision(stationary, body(5, 3, -10, 0))).toBeNull();
    expect(rigidBodyCollision(stationary, body(5, 0, -2, 0))).toBeNull();
  });

  test('treats a small approaching overlap as an immediate contact', () => {
    const collision = rigidBodyCollision(
      body(0, 0, 1, 0),
      body(1.9999, 0, -1, 0),
    );
    expect(collision?.step).toBe(0);
    expect(collision?.normal.x).toBeCloseTo(1);
    expect(collision?.normal.y).toBeCloseTo(0);
  });

  test('ignores a small overlap when bodies are separating', () => {
    expect(
      rigidBodyCollision(body(0, 0, -1, 0), body(1.9999, 0, 1, 0)),
    ).toBeNull();
  });

  test('preserves the existing policy of ignoring significant initial overlap', () => {
    expect(
      rigidBodyCollision(body(0, 0, 1, 0), body(1.5, 0, -1, 0)),
    ).toBeNull();
  });

  test('detects an approaching pair already touching at the start', () => {
    const hit = rigidBodyCollision(body(0, 0, 1, 0), body(2, 0, 0, 0));
    expect(hit?.step).toBe(0);
    expect(hit?.normal.x).toBeCloseTo(1);
  });

  test('contact stabilization ignores tiny closing speeds only at contact', () => {
    const first = body(0, 0, 1e-9, 0);
    expect(rigidBodyCollision(first, body(2, 0, 0, 0))).not.toBeNull();
    expect(rigidBodyCollision(first, body(2, 0, 0, 0), 1e-8)).toBeNull();
    expect(
      rigidBodyCollision(first, body(2 + 5e-10, 0, 0, 0), 1e-8)?.step,
    ).toBeCloseTo(0.5);
  });

  test('detects an oriented face hit and rejects its back face', () => {
    const segment = new Segment(new Vector2(0, 0), new Vector2(10, 0));
    const hit = segmentCollision(body(5, -5, 0, 8), segment);
    expect(hit?.step).toBeCloseTo(0.5);
    expect(hit?.normal.x).toBeCloseTo(0);
    expect(hit?.normal.y).toBeCloseTo(-1);
    expect(segmentCollision(body(5, 5, 0, -8), segment)).toBeNull();
  });

  test('detects a segment endpoint collision', () => {
    const segment = new Segment(new Vector2(0, 0), new Vector2(10, 0));
    const hit = segmentCollision(body(-5, 0, 8, 0), segment);
    expect(hit?.step).toBeCloseTo(0.5);
    expect(hit?.normal.x).toBeCloseTo(-1);
    expect(hit?.normal.y).toBeCloseTo(0);
  });

  test('treats a zero-length segment as an endpoint', () => {
    const point = new Segment(new Vector2(0, 0), new Vector2(0, 0));
    const hit = segmentCollision(body(-5, 0, 8, 0), point);
    expect(hit?.step).toBeCloseTo(0.5);
    expect(hit?.normal.x).toBeCloseTo(-1);
    expect(hit?.normal.y).toBeCloseTo(0);
  });

  test('chooses the earliest polygon segment regardless of order', () => {
    const far = new Segment(new Vector2(0, 0), new Vector2(10, 0));
    const near = new Segment(new Vector2(0, -4), new Vector2(10, -4));
    const hit = polyCollision(body(5, -10, 0, 10), [far, near]);
    expect(hit?.step).toBeCloseTo(0.5);
  });

  test('stabilization still finds later collisions on another segment', () => {
    const touching = new Segment(new Vector2(1, 10), new Vector2(1, -10));
    const later = new Segment(new Vector2(-10, 1.5), new Vector2(10, 1.5));
    const collision = polyCollision(
      body(0, 0, 1e-9, 1),
      [touching, later],
      1e-8,
    );
    expect(collision?.step).toBeCloseTo(0.5);
    expect(collision?.normal.y).toBeCloseTo(-1);
  });
});

describe('physics step', () => {
  function playScene(objects: LevelDefinition['objects']) {
    const scene = new PlayScene({
      objects,
      config: {
        ...defaultLevelConfig,
        dragCoefficient: 1,
        frictionForce: 1e-8,
      },
    });
    $scene.set(scene);
    return scene;
  }

  test('moves both balls through the remaining time after an elastic collision', () => {
    const first = new Ball({
      position: new Vector2(-5, 0),
      radius: 1,
      velocity: new Vector2(10, 0),
    });
    const second = new Ball({ position: new Vector2(0, 0), radius: 1 });
    const scene = playScene([first, second]);

    stepPhysics(scene.runtime);

    expect(first.pos.x).toBeCloseTo(-2);
    expect(second.pos.x).toBeCloseTo(7);
    expect(first.velocity.x).toBeCloseTo(0);
    expect(second.velocity.x).toBeCloseTo(10);
  });

  test('preserves momentum in an unequal-mass ball collision', () => {
    const first = new Ball({
      position: new Vector2(-5, 0),
      radius: 1,
      mass: 1,
      velocity: new Vector2(10, 0),
    });
    const second = new Ball({
      position: new Vector2(0, 0),
      radius: 1,
      mass: 3,
    });
    const scene = playScene([first, second]);

    stepPhysics(scene.runtime);

    expect(first.pos.x).toBeCloseTo(-5.5);
    expect(second.pos.x).toBeCloseTo(3.5);
    expect(first.velocity.x).toBeCloseTo(-5);
    expect(second.velocity.x).toBeCloseTo(5);
    expect(
      first.mass * first.velocity.x + second.mass * second.velocity.x,
    ).toBeCloseTo(10);
  });

  test('reflects a ball off a wall and advances the rest of the tick', () => {
    const ball = new Ball({
      position: new Vector2(0, 0),
      radius: 1,
      velocity: new Vector2(10, 0),
    });
    const wall = new Wall({
      position: new Vector2(5, 0),
      scale: new Vector2(2, 20),
    });
    const scene = playScene([ball, wall]);

    stepPhysics(scene.runtime);

    expect(ball.pos.x).toBeCloseTo(-4);
    expect(ball.velocity.x).toBeCloseTo(-10);
  });

  test.failing(
    'reflects relative to a moving wall and advances both objects',
    () => {
      const ball = new Ball({
        position: new Vector2(0, 0),
        radius: 1,
        velocity: new Vector2(6, 0),
      });
      const wall = new MovingWall({
        position: new Vector2(6, 0),
        scale: new Vector2(2, 20),
        bounciness: 1,
      });
      const scene = playScene([ball, wall]);
      wall.velocity = new Vector2(-2, 0);

      stepPhysics(scene.runtime);

      expect(ball.pos.x).toBeCloseTo(-2);
      expect(ball.velocity.x).toBeCloseTo(-10);
      expect(wall.pos.x).toBeCloseTo(4);
    },
  );

  test('allows more than ten legitimate collisions in one tick', () => {
    const ball = new Ball({
      radius: 0.5,
      velocity: new Vector2(42, 0),
    });
    const left = new Wall({
      position: new Vector2(-2, 0),
      scale: new Vector2(1, 20),
    });
    const right = new Wall({
      position: new Vector2(2, 0),
      scale: new Vector2(1, 20),
    });
    const scene = playScene([ball, left, right]);

    stepPhysics(scene.runtime);

    expect(ball.inWater).toBe(false);
    expect(ball.pos.x).toBeCloseTo(0);
    expect(ball.velocity.x).toBeCloseTo(-42);
  });

  test.each([-1, 0, 1])(
    'advances a packed grid of balls struck between walls at x=%s',
    strikerX => {
      const balls = Array.from(
        { length: 16 },
        (_, index) =>
          new Ball({
            position: new Vector2(
              (index % 4) * 2 - 3,
              Math.floor(index / 4) * 2,
            ),
            radius: 1,
          }),
      );
      const striker = new Ball({
        position: new Vector2(strikerX, 10),
        radius: 1,
        velocity: new Vector2(0, -8),
      });
      const freeBall = new Ball({
        position: new Vector2(30, 0),
        radius: 1,
        velocity: new Vector2(1, 0),
      });
      const left = new Wall({
        position: new Vector2(-5, 3),
        scale: new Vector2(2, 20),
      });
      const right = new Wall({
        position: new Vector2(5, 3),
        scale: new Vector2(2, 20),
      });
      const scene = playScene([...balls, striker, freeBall, left, right]);
      const warning = spyOn(console, 'warn').mockImplementation(() => {});
      try {
        for (let i = 0; i < 10; i++) stepPhysics(scene.runtime);
        expect(warning).not.toHaveBeenCalled();
        expect(balls.some(ball => ball.pos.y < -1)).toBe(true);
        expect(balls.every(ball => !ball.inWater)).toBe(true);
        expect(freeBall.pos.x).toBeCloseTo(40);
        for (let i = 0; i < balls.length; i++) {
          expect(Math.abs(balls[i]!.pos.x)).toBeLessThanOrEqual(3 + 1e-5);
          for (let j = 0; j < i; j++) {
            expect(balls[i]!.pos.dist(balls[j]!.pos)).toBeGreaterThanOrEqual(
              2 - 1e-5,
            );
          }
        }
      } finally {
        warning.mockRestore();
      }
    },
  );

  test('squashes a ball trapped between an advancing wall and a static wall', () => {
    const ball = new Ball({ radius: 1 });
    const left = new Wall({
      position: new Vector2(-2, 0),
      scale: new Vector2(2, 20),
    });
    const right = new MovingWall({
      position: new Vector2(3, 0),
      scale: new Vector2(2, 20),
    });
    const scene = playScene([ball, left, right]);
    right.velocity = new Vector2(-2, 0);

    stepPhysics(scene.runtime);

    expect(ball.inWater).toBe(true);
    expect(ball.pos.x).toBeCloseTo(0);
    expect(right.pos.x).toBeCloseTo(1);
  });

  test('squashes a ball between two walls moving towards each other', () => {
    const ball = new Ball({ radius: 1 });
    const left = new MovingWall({
      position: new Vector2(-2, 0),
      scale: new Vector2(2, 20),
    });
    const right = new MovingWall({
      position: new Vector2(2, 0),
      scale: new Vector2(2, 20),
    });
    const scene = playScene([ball, left, right]);
    left.velocity = new Vector2(1, 0);
    right.velocity = new Vector2(-1, 0);

    stepPhysics(scene.runtime);

    expect(ball.inWater).toBe(true);
    expect(ball.pos.x).toBeCloseTo(0);
  });

  test('does not squash a ball before a moving wall reaches it', () => {
    const ball = new Ball({ radius: 1 });
    const left = new Wall({
      position: new Vector2(-2, 0),
      scale: new Vector2(2, 20),
    });
    const right = new MovingWall({
      position: new Vector2(4, 0),
      scale: new Vector2(2, 20),
    });
    const scene = playScene([ball, left, right]);
    right.velocity = new Vector2(-1, 0);

    stepPhysics(scene.runtime);

    expect(ball.inWater).toBe(false);
    expect(ball.pos.x).toBeCloseTo(0);
  });

  test('does not squash a ball between walls moving together', () => {
    const ball = new Ball({ radius: 1 });
    const left = new MovingWall({
      position: new Vector2(-2, 0),
      scale: new Vector2(2, 20),
      bounciness: 0,
      transfer: 1,
    });
    const right = new MovingWall({
      position: new Vector2(2, 0),
      scale: new Vector2(2, 20),
      bounciness: 0,
      transfer: 1,
    });
    const scene = playScene([ball, left, right]);
    left.velocity = right.velocity = new Vector2(-1, 0);

    stepPhysics(scene.runtime);

    expect(ball.inWater).toBe(false);
    expect(ball.pos.x).toBeCloseTo(-1);
  });

  test('does not squash a ball that can escape perpendicular contacts', () => {
    const ball = new Ball({ radius: 1 });
    const left = new MovingWall({
      position: new Vector2(-2, 0),
      scale: new Vector2(2, 20),
    });
    const top = new Wall({
      position: new Vector2(0, -2),
      scale: new Vector2(20, 2),
    });
    const scene = playScene([ball, left, top]);
    left.velocity = new Vector2(1, 0);

    stepPhysics(scene.runtime);

    expect(ball.inWater).toBe(false);
    expect(ball.pos.x).toBeCloseTo(1.6);
  });

  test('detects a trap formed by three non-opposing contacts', () => {
    const ball = new Ball({ radius: 1 });
    const moving = new MovingWall({ scale: new Vector2(100, 100) });
    const upper = new Wall({ scale: new Vector2(100, 100) });
    const lower = new Wall({ scale: new Vector2(100, 100) });
    const scene = playScene([ball, moving, upper, lower]);
    moving.velocity = new Vector2(1, 0);

    const contact = (normal: Vector2) => {
      const center = normal.mult(-1);
      const tangent = normal.ccw90().mult(20);
      return new Segment(center.sub(tangent), center.add(tangent));
    };
    spyOn(moving, 'getSegments').mockReturnValue([contact(new Vector2(1, 0))]);
    spyOn(upper, 'getSegments').mockReturnValue([
      contact(new Vector2(-0.5, Math.sqrt(3) / 2)),
    ]);
    spyOn(lower, 'getSegments').mockReturnValue([
      contact(new Vector2(-0.5, -Math.sqrt(3) / 2)),
    ]);

    stepPhysics(scene.runtime);

    expect(ball.inWater).toBe(true);
    expect(ball.pos.x).toBeCloseTo(0);
  });

  test('stops safely when collision resolution makes no progress', () => {
    const ball = new Ball({
      radius: 1,
      velocity: new Vector2(2, 0),
    });
    const wall = new Wall({
      position: new Vector2(3, 0),
      scale: new Vector2(2, 20),
    });
    const scene = playScene([ball, wall]);
    const collision = spyOn(wall, 'onCollision').mockImplementation(body => {
      body.velocity = new Vector2(2, 0);
    });
    const warning = spyOn(console, 'warn').mockImplementation(() => {});

    try {
      stepPhysics(scene.runtime);

      expect(collision).toHaveBeenCalledTimes(256);
      expect(warning).toHaveBeenCalledTimes(1);
      expect(ball.inWater).toBe(false);
      expect(ball.pos.x).toBeCloseTo(1);
    } finally {
      collision.mockRestore();
      warning.mockRestore();
    }
  });

  test('resolves a small initial ball overlap before advancing the tick', () => {
    const first = new Ball({
      position: new Vector2(0, 0),
      radius: 1,
      velocity: new Vector2(1, 0),
    });
    const second = new Ball({
      position: new Vector2(1.9999, 0),
      radius: 1,
      velocity: new Vector2(-1, 0),
    });
    const scene = playScene([first, second]);

    stepPhysics(scene.runtime);

    expect(first.pos.x).toBeCloseTo(-1);
    expect(second.pos.x).toBeCloseTo(2.9999);
    expect(first.velocity.x).toBeCloseTo(-1);
    expect(second.velocity.x).toBeCloseTo(1);
  });

  test.each([0.5, 1.5, 3])(
    'high friction does not reverse a ball moving at %s',
    speed => {
      const ball = new Ball({
        radius: 1,
        velocity: new Vector2(speed, 0),
      });
      const scene = playScene([ball]);
      scene.level.config.frictionForce = 2;

      stepPhysics(scene.runtime);

      expect(ball.pos.x).toBeCloseTo(speed);
      expect(ball.velocity.x).toBeCloseTo(Math.max(0, speed - 2));
    },
  );

  test('preserves low-speed damping for the default friction setting', () => {
    const ball = new Ball({
      radius: 1,
      velocity: new Vector2(0.5, 0),
    });
    const scene = playScene([ball]);
    scene.level.config.frictionForce = 0.35;

    stepPhysics(scene.runtime);

    expect(ball.velocity.x).toBeCloseTo(0.325);
  });
});
