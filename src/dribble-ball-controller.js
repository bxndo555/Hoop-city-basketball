import * as THREE from 'three';

export class DribbleBallController {
  constructor(ballMesh, playerRoot, options = {}) {
    this.ball = ballMesh;
    this.player = playerRoot;
    if (this.ball.parent !== playerRoot.parent && playerRoot.parent) {
      playerRoot.parent.attach(this.ball);
    }
    this.radius = options.radius || 0.12;
    this.handHeight = options.handHeight || 0.88;
    this.dribbleFreq = options.freq || 2.2;
    this.phase = 0;
    this.groundImpactPos = new THREE.Vector3();
    this.hasImpactAnchor = false;
    this._tempHandWorld = new THREE.Vector3();
    this._unitScale = new THREE.Vector3(1, 1, 1);
  }

  update(dt, activeHand = 'right', moveSpeed = 0, isShooting = false) {
    if (isShooting) {
      this.hasImpactAnchor = false;
      this.ball.scale.set(1, 1, 1);
      return;
    }
    this.player.updateWorldMatrix(true, false);
    const sideSign = activeHand === 'right' ? 1 : -1;
    const forwardLead = moveSpeed > 0.2 ? -0.58 : -0.35;
    this._tempHandWorld.set(sideSign * 0.45, this.handHeight, forwardLead);
    this._tempHandWorld.applyMatrix4(this.player.matrixWorld);

    const speedMult = moveSpeed > 0.2 ? 1.35 : 1.0;
    this.phase = (this.phase + dt * this.dribbleFreq * speedMult) % 1.0;
    const bounceArc = Math.abs(Math.cos(this.phase * Math.PI));

    if (this.phase > 0.25 && this.phase < 0.75) {
      if (!this.hasImpactAnchor) {
        this.groundImpactPos.set(this._tempHandWorld.x, this.radius, this._tempHandWorld.z);
        this.hasImpactAnchor = true;
      }
      const groundWeight = 1.0 - bounceArc;
      this.ball.position.x = THREE.MathUtils.lerp(this._tempHandWorld.x, this.groundImpactPos.x, groundWeight);
      this.ball.position.z = THREE.MathUtils.lerp(this._tempHandWorld.z, this.groundImpactPos.z, groundWeight);
    } else {
      this.hasImpactAnchor = false;
      this.ball.position.x = this._tempHandWorld.x;
      this.ball.position.z = this._tempHandWorld.z;
    }
    this.ball.position.y = THREE.MathUtils.lerp(this.radius, this.handHeight, bounceArc);
    if (bounceArc < 0.08) this.ball.scale.set(1.18, 0.78, 1.18);
    else this.ball.scale.lerp(this._unitScale, 0.35);
    this.ball.rotation.x -= dt * (6 + moveSpeed * 2.5);
  }
}
