import { DribbleAnimationController } from "./dribble-animation-controller.js";

/**
 * Bind the user's existing Three.js character parts to the animation controller.
 * Pass the actual THREE.Group/Object3D instances created by the player builder.
 *
 * Example:
 * const animation = createPlayerAnimationController({
 *   root: this.root, hips: this.hips, torso: this.torso, ball: this.ball,
 *   leftArm: this.leftArm, rightArm: this.rightArm,
 *   leftLeg: this.leftLeg, rightLeg: this.rightLeg,
 *   onImpulse: impulse => movementVelocity.add(new THREE.Vector3(impulse.x, 0, impulse.z))
 * });
 * animation.play(animationPresets.moving_crossover_right_to_left);
 * // in the render loop: animation.update(clock.getDelta());
 */
export function createPlayerAnimationController({
  root, hips, torso, ball, leftArm, rightArm, leftLeg, rightLeg,
  onImpulse, onBounceImpact, onBallReleased, crossFadeSeconds = 0.12
} = {}) {
  return new DribbleAnimationController({
    rig: { root, hips, torso, ball, leftArm, rightArm, leftLeg, rightLeg },
    onImpulse,
    onBounceImpact,
    onBallReleased,
    crossFadeSeconds
  });
}

/**
 * Maps mobile gesture names to the supplied animation preset names.
 * Pass your keyframe JSON as the presets argument to keep animation data separate.
 */
export function playDribbleGesture(controller, presets, gesture, { ballHand = "right" } = {}) {
  const names = {
    crossover: ballHand === "left" ? "moving_crossover_left_to_right" : "moving_crossover_right_to_left",
    between_the_legs: ballHand === "left" ? "between_the_legs_left_to_right" : "between_the_legs_right_to_left",
    moving_step_back: ballHand === "left" ? "moving_step_back_left" : "moving_step_back_right",
    snatch_back: ballHand === "left" ? "snatch_back_left" : "snatch_back_right",
    hesi: ballHand === "left" ? "moving_hesi_left" : "moving_hesi_right",
    spin: ballHand === "left" ? "spin_move_left" : "spin_move_right",
    behind_the_back: ballHand === "left" ? "moving_behind_the_back_right_to_left" : "moving_behind_the_back_left_to_right",
    in_and_out: ballHand === "left" ? "in_and_out_left" : "in_and_out_right"
  };
  const name = names[gesture] || gesture;
  const animation = presets?.animations?.[name] || presets?.[name];
  if (!animation) return false;
  controller.play(animation);
  return true;
}
