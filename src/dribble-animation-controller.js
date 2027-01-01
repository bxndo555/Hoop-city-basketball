/**
 * DribbleAnimationController
 * Plays data-driven basketball dribble animations on a Three.js player rig.
 * Expected rig: { player, hips, torso, ball, leftHand, rightHand, leftFoot, rightFoot }
 * Position values in keyframes are [x, y, z].
 */
export class DribbleAnimationController {
  constructor({ rig, onImpulse, onBounceImpact, crossFadeSeconds = 0.12 } = {}) {
    if (!rig?.player) throw new Error("DribbleAnimationController requires rig.player");
    this.rig = rig;
    this.onImpulse = onImpulse;
    this.onBounceImpact = onBounceImpact;
    this.crossFadeSeconds = crossFadeSeconds;
    this.current = null;
    this.fade = null;
    this.elapsed = 0;
    this.bounceUntil = 0;
    this.baseBallScale = rig.ball?.scale?.clone?.() ?? null;
  }

  play(animation, { mirror = false } = {}) {
    if (!animation?.keyframes?.length || !(animation.duration > 0)) {
      throw new Error("Animation needs a positive duration and keyframes");
    }
    const next = mirror ? mirrorAnimation(animation) : animation;
    this.fade = this.current
      ? { from: this._capture(), elapsed: 0, duration: this.crossFadeSeconds }
      : null;
    this.current = next;
    this.elapsed = 0;
  }

  stop() {
    this.current = null;
    this.fade = null;
    this._restoreBallScale();
  }

  update(deltaSeconds) {
    if (!this.current) return;
    const dt = Math.max(0, Math.min(deltaSeconds || 0, 0.1));
    this.elapsed += dt;
    const t = Math.min(1, this.elapsed / this.current.duration);
    const pose = sampleKeyframes(this.current.keyframes, t);

    if (this.fade) {
      this.fade.elapsed += dt;
      const alpha = Math.min(1, this.fade.elapsed / this.fade.duration);
      this._applyPose(blendPose(this.fade.from, pose, alpha));
      if (alpha >= 1) this.fade = null;
    } else {
      this._applyPose(pose);
    }

    if (pose.velocityImpulse && !pose._impulseApplied) {
      const [localX, localZ] = pose.velocityImpulse;
      const yaw = this.rig.player.rotation?.y || 0;
      const impulse = {
        x: localX * Math.cos(yaw) + localZ * Math.sin(yaw),
        z: -localX * Math.sin(yaw) + localZ * Math.cos(yaw)
      };
      this.onImpulse?.(impulse, this.rig.player);
      pose._impulseApplied = true;
    }

    if (pose.ballState === "bounce_impact" && this.rig.ball?.scale && this.bounceUntil <= 0) {
      this.rig.ball.scale.set(1.12, 0.85, 1.12);
      this.bounceUntil = 0.05;
      this.onBounceImpact?.();
    }
    if (this.bounceUntil > 0) {
      this.bounceUntil -= dt;
      if (this.bounceUntil <= 0) this._restoreBallScale();
    }
    if (t >= 1) this.stop();
  }

  _capture() {
    const pose = {};
    for (const [key, object] of Object.entries(this.rig)) {
      if (!object) continue;
      if (object.position?.toArray) pose[key + "Pos"] = object.position.toArray();
      if (object.rotation) pose[key + "RotY"] = object.rotation.y;
    }
    return pose;
  }

  _applyPose(pose) {
    const pairs = [
      ["player", "playerPos"], ["hips", "hipsPos"], ["torso", "torsoPos"],
      ["ball", "ballPos"], ["leftHand", "leftHandPos"], ["rightHand", "rightHandPos"],
      ["leftFoot", "leftFootPos"], ["rightFoot", "rightFootPos"]
    ];
    for (const [objectKey, valueKey] of pairs) {
      const object = this.rig[objectKey];
      const value = pose[valueKey];
      if (object?.position && value) object.position.set(value[0], value[1], value[2]);
    }
    if (this.rig.hips?.rotation && Number.isFinite(pose.hipsRotY)) this.rig.hips.rotation.y = pose.hipsRotY;
    if (this.rig.torso?.rotation) {
      if (Number.isFinite(pose.torsoLeanX)) this.rig.torso.rotation.x = pose.torsoLeanX;
      if (Number.isFinite(pose.torsoLeanZ)) this.rig.torso.rotation.z = pose.torsoLeanZ;
    }
  }

  _restoreBallScale() {
    if (this.rig.ball?.scale && this.baseBallScale) this.rig.ball.scale.copy(this.baseBallScale);
  }
}

function sampleKeyframes(frames, normalizedTime) {
  const time = Math.max(0, Math.min(1, normalizedTime));
  const scaled = time * (frames.length - 1);
  const index = Math.min(frames.length - 2, Math.floor(scaled));
  if (frames.length === 1) return { ...frames[0] };
  const a = frames[index], b = frames[index + 1], alpha = scaled - index;
  const out = { ...a };
  const vectorKeys = ["ballPos", "hipsPos", "torsoPos", "leftHandPos", "rightHandPos", "leftFootPos", "rightFootPos", "playerPos"];
  for (const key of vectorKeys) {
    if (a[key] && b[key]) out[key] = a[key].map((v, i) => lerp(v, b[key][i], alpha));
  }
  for (const key of ["hipsRotY", "torsoLeanX", "torsoLeanZ"]) {
    if (Number.isFinite(a[key]) && Number.isFinite(b[key])) out[key] = lerp(a[key], b[key], alpha);
  }
  if (b.velocityImpulse) out.velocityImpulse = b.velocityImpulse;
  out.ballState = alpha < 0.5 ? a.ballState : b.ballState;
  return out;
}

function blendPose(a, b, alpha) {
  const out = { ...b };
  for (const [key, value] of Object.entries(b)) {
    if (Array.isArray(value) && Array.isArray(a[key]) && value.length === 3) {
      out[key] = value.map((v, i) => lerp(a[key][i], v, alpha));
    } else if (typeof value === "number" && typeof a[key] === "number") {
      out[key] = lerp(a[key], value, alpha);
    }
  }
  return out;
}

const lerp = (a, b, t) => a + (b - a) * t;

/** Returns a mirrored copy; the source animation is never mutated. */
export function mirrorAnimation(animation) {
  const swap = { left: "right", right: "left" };
  const mirrored = {
    ...animation,
    keyframes: animation.keyframes.map(frame => {
      const out = { ...frame };
      for (const key of Object.keys(out)) {
        if (key.endsWith("Pos") && Array.isArray(out[key])) out[key] = [-out[key][0], out[key][1], out[key][2]];
      }
      if (Number.isFinite(out.hipsRotY)) out.hipsRotY = -out.hipsRotY;
      if (Number.isFinite(out.torsoLeanZ)) out.torsoLeanZ = -out.torsoLeanZ;
      for (const [key, value] of Object.entries(frame)) {
        if (/left|right/.test(key)) {
          const target = key.replace(/left|right/g, match => swap[match]);
          out[target] = value;
          delete out[key];
        }
      }
      if (typeof out.ballState === "string") {
        out.ballState = out.ballState.replace(/left|right/g, match => swap[match]);
      }
      return out;
    })
  };
  return mirrored;
}
