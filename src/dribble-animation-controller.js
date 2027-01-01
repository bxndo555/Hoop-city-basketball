/**
 * Three.js keyframe player for Hoop City Basketball.
 * Rig may expose root/player, hips, torso, ball, leftArm/rightArm, leftLeg/rightLeg.
 * Hand/foot keyframe positions are applied to the corresponding limb groups.
 */
export class DribbleAnimationController {
  constructor({ rig, onImpulse = () => {}, onBounceImpact = () => {}, onBallReleased = () => {}, crossFadeSeconds = 0.12 } = {}) {
    if (!rig?.root && !rig?.player) throw new Error("Rig requires root or player THREE.Group");
    this.rig = rig;
    this.root = rig.root || rig.player;
    this.onImpulse = onImpulse;
    this.onBounceImpact = onBounceImpact;
    this.onBallReleased = onBallReleased;
    this.crossFadeSeconds = crossFadeSeconds;
    this.current = null;
    this.elapsed = 0;
    this.fade = null;
    this.bounceRemaining = 0;
    this.baseBallScale = rig.ball?.scale?.clone?.() ?? null;
    this.lastBallState = null;
    this.lastImpulseFrame = -1;
  }

  play(animation, { mirror = false, loop = animation?.loop ?? false } = {}) {
    if (!animation?.keyframes?.length || !(animation.duration > 0)) {
      throw new Error("Animation requires a positive duration and keyframes");
    }
    const next = mirror ? mirrorAnimation(animation) : animation;
    this.fade = this.current && this.crossFadeSeconds > 0
      ? { from: this._capture(), elapsed: 0, duration: this.crossFadeSeconds }
      : null;
    this.current = { ...next, loop };
    this.elapsed = 0;
    this.lastBallState = null;
    this.lastImpulseFrame = -1;
  }

  stop() {
    this.current = null;
    this.fade = null;
    this.lastBallState = null;
    this._restoreBallScale();
  }

  update(deltaSeconds) {
    if (!this.current) return;
    const dt = Math.max(0, Math.min(Number(deltaSeconds) || 0, 0.1));
    this.elapsed += dt;
    const raw = this.elapsed / this.current.duration;
    const normalized = this.current.loop ? raw % 1 : Math.min(1, raw);
    const sampled = sampleKeyframes(this.current.keyframes, normalized);

    if (this.fade) {
      this.fade.elapsed += dt;
      const alpha = Math.min(1, this.fade.elapsed / this.fade.duration);
      this._applyPose(blendPose(this.fade.from, sampled, alpha));
      if (alpha >= 1) this.fade = null;
    } else {
      this._applyPose(sampled);
    }

    const frameIndex = sampled._frameIndex ?? -1;
    if (sampled.velocityImpulse && frameIndex !== this.lastImpulseFrame) {
      this.lastImpulseFrame = frameIndex;
      const [x, z] = sampled.velocityImpulse;
      const yaw = this.root.rotation?.y || 0;
      this.onImpulse({
        x: x * Math.cos(yaw) + z * Math.sin(yaw),
        z: -x * Math.sin(yaw) + z * Math.cos(yaw)
      }, this.root);
    }

    if (sampled.ballState === "bounce_impact" && this.lastBallState !== "bounce_impact") {
      if (this.rig.ball?.scale) {
        this.rig.ball.scale.set(1.12, 0.85, 1.12);
        this.bounceRemaining = 0.05;
      }
      this.onBounceImpact(this.root);
    }
    if (sampled.ballState === "released" && this.lastBallState !== "released") {
      this.onBallReleased({ ball: this.rig.ball, root: this.root, pose: sampled });
    }
    this.lastBallState = sampled.ballState;

    if (this.bounceRemaining > 0) {
      this.bounceRemaining -= dt;
      if (this.bounceRemaining <= 0) this._restoreBallScale();
    }
    if (!this.current.loop && raw >= 1) this.stop();
  }

  _capture() {
    const out = {};
    const refs = this._refs();
    for (const [key, object] of Object.entries(refs)) {
      if (object?.position?.toArray) out[key + "Pos"] = object.position.toArray();
      if (object?.rotation) out[key + "RotY"] = object.rotation.y;
    }
    if (this.rig.torso?.rotation) {
      out.torsoLeanX = this.rig.torso.rotation.x;
      out.torsoLeanZ = this.rig.torso.rotation.z;
    }
    return out;
  }

  _refs() {
    return {
      hips: this.rig.hips,
      ball: this.rig.ball,
      leftHand: this.rig.leftHand || this.rig.leftArm,
      rightHand: this.rig.rightHand || this.rig.rightArm,
      leftFoot: this.rig.leftFoot || this.rig.leftLeg,
      rightFoot: this.rig.rightFoot || this.rig.rightLeg
    };
  }

  _applyPose(pose) {
    const refs = this._refs();
    for (const [key, object] of Object.entries(refs)) {
      if (key === "ball") continue; // DribbleBallController owns live ball positioning.
      const value = pose[key + "Pos"];
      if (object?.position && Array.isArray(value)) object.position.set(value[0], value[1], value[2]);
    }
    if (this.rig.hips?.rotation && Number.isFinite(pose.hipsRotY)) this.rig.hips.rotation.y = pose.hipsRotY;
    if (this.rig.torso?.rotation) {
      if (Number.isFinite(pose.torsoLeanX)) this.rig.torso.rotation.x = pose.torsoLeanX;
      if (Number.isFinite(pose.torsoLeanZ)) this.rig.torso.rotation.z = pose.torsoLeanZ;
    }
  }

  _restoreBallScale() {
    if (this.rig.ball?.scale && this.baseBallScale) this.rig.ball.scale.copy(this.baseBallScale);
    this.bounceRemaining = 0;
  }
}

export function sampleKeyframes(frames, normalizedTime) {
  if (frames.length === 1) return { ...frames[0], _frameIndex: 0 };
  const t = Math.max(0, Math.min(1, normalizedTime));
  let index = 0;
  while (index < frames.length - 2 && t > frames[index + 1].time) index++;
  const a = frames[index], b = frames[index + 1];
  const span = b.time - a.time;
  const alpha = span > 0 ? Math.max(0, Math.min(1, (t - a.time) / span)) : 0;
  const out = { ...a, _frameIndex: index };
  const vectorKeys = ["ballPos", "hipsPos", "leftHandPos", "rightHandPos", "leftFootPos", "rightFootPos"];
  for (const key of vectorKeys) {
    if (a[key] && b[key]) out[key] = a[key].map((v, i) => lerp(v, b[key][i], alpha));
  }
  for (const key of ["hipsRotY", "torsoLeanX", "torsoLeanZ"]) {
    if (Number.isFinite(a[key]) && Number.isFinite(b[key])) out[key] = lerp(a[key], b[key], alpha);
  }
  out.velocityImpulse = alpha < 0.5 ? a.velocityImpulse : b.velocityImpulse;
  out.ballState = alpha < 0.5 ? a.ballState : b.ballState;
  return out;
}

function blendPose(from, to, alpha) {
  const out = { ...to };
  for (const [key, value] of Object.entries(to)) {
    if (Array.isArray(value) && Array.isArray(from[key])) {
      out[key] = value.map((v, i) => lerp(from[key][i], v, alpha));
    } else if (typeof value === "number" && typeof from[key] === "number") {
      out[key] = lerp(from[key], value, alpha);
    }
  }
  return out;
}

const lerp = (a, b, t) => a + (b - a) * t;

export function mirrorAnimation(animation) {
  const swapSide = value => typeof value === "string"
    ? value.replace(/left|right/g, side => side === "left" ? "right" : "left")
    : value;
  return {
    ...animation,
    keyframes: animation.keyframes.map(frame => {
      const mirrored = {};
      for (const [key, value] of Object.entries(frame)) {
        let targetKey = key.replace(/left|right/g, side => side === "left" ? "right" : "left");
        if (key.endsWith("Pos") && Array.isArray(value)) mirrored[targetKey] = [-value[0], value[1], value[2]];
        else if (key === "hipsRotY" || key === "torsoLeanZ") mirrored[targetKey] = -value;
        else if (key === "ballState") mirrored[targetKey] = swapSide(value);
        else mirrored[targetKey] = value;
      }
      return mirrored;
    })
  };
}
