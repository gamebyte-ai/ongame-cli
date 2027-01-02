// Springs that overshoot a little and settle, at any frame rate. By Allen Chou (MIT, see SPRING-LICENSE.txt):
// https://allenchou.net/2015/04/game-math-precise-control-over-numeric-springing/
import {Vector3} from 'three';

const AXES = ['x', 'y', 'z'];

export class Spring3 {
  constructor(beats, damping) {
    this.speed = beats * 2 * Math.PI; // `beats`: swings in a second
    this.damping = damping; // 1 settles without a swing
    this.value = new Vector3();
    this.velocity = new Vector3();
  }
  step(goal, dt) {
    const {value, velocity, speed, damping} = this,
      f = 1 + 2 * dt * damping * speed,
      h = dt * speed * speed,
      d = 1 / (f + dt * h);
    for (const a of AXES) {
      const x = value[a],
        v = velocity[a];
      value[a] = (f * x + dt * v + dt * h * goal[a]) * d;
      velocity[a] = (v + h * (goal[a] - x)) * d;
    }
    return value;
  }
}
