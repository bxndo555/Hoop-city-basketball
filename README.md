# Hoop City Basketball

Original browser basketball game project.

## Animation modules

- src/dribble-animation-controller.js — time-based keyframe playback, 0.12s cross-fades, mirrored poses, bounce squash feedback, release callbacks, and movement impulses.
- src/player-animation-integration.js — adapter for the Three.js rig parts root, hips, torso, ball, leftArm, rightArm, leftLeg, and rightLeg.
- src/mobile-dribble-input.js — virtual touch-stick and gesture input.

## Connect the animation controller

```js
import { createPlayerAnimationController, playDribbleGesture } from "./src/player-animation-integration.js";
import keyframes from "./src/animation-presets.json" assert { type: "json" };

const animation = createPlayerAnimationController({
  root: this.root, hips: this.hips, torso: this.torso, ball: this.ball,
  leftArm: this.leftArm, rightArm: this.rightArm,
  leftLeg: this.leftLeg, rightLeg: this.rightLeg,
  onImpulse: ({ x, z }) => {
    this.velocity.x += x;
    this.velocity.z += z;
  },
  onBounceImpact: () => this.cameraController?.dribbleImpact?.(),
  onBallReleased: () => this.ballController?.releaseFromHand?.()
});

// Call every frame:
animation.update(deltaSeconds);

// Start an animation:
animation.play(keyframes.animations.moving_crossover_right_to_left);

// Or route a mobile gesture:
playDribbleGesture(animation, keyframes, "crossover");
```

The controller expects each keyframe time to be normalized from 0 to 1 and each animation duration to be seconds. Hand and foot positions are applied to the corresponding limb groups. If the rig uses separate upper/lower limb meshes, add an IK/limb-pose adapter before using those values.

## Current project status

These are animation/input building blocks, not a complete playable game. The repository still needs the actual Three.js scene, court, player construction, camera, ball physics, game loop, UI, and a deployable entry page. The animation preset JSON must be added as src/animation-presets.json before the example import above can run.
