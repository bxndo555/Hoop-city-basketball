/**
 * MobileDribbleInput
 * Virtual dual-stick input for touch devices.
 *
 * Pass two HTMLElement stick zones and callbacks:
 * { leftZone, rightZone, onMove, onSprint, onMoveName }
 */
export class MobileDribbleInput {
  constructor({ leftZone, rightZone, onMove = () => {}, onSprint = () => {}, onMoveName = () => {}, deadZone = 0.12 } = {}) {
    if (!leftZone || !rightZone) throw new Error("Both leftZone and rightZone are required");
    this.leftZone = leftZone;
    this.rightZone = rightZone;
    this.onMove = onMove;
    this.onSprint = onSprint;
    this.onMoveName = onMoveName;
    this.deadZone = deadZone;
    this.leftPointer = null;
    this.rightPointer = null;
    this.leftOrigin = null;
    this.rightOrigin = null;
    this.rightStart = null;
    this.rightPath = [];
    this.buffer = [];
    this.lastRight = null;
    this.sprinting = false;
    this._bind();
  }

  _bind() {
    this.leftZone.style.touchAction = "none";
    this.rightZone.style.touchAction = "none";
    this._leftDown = e => this._startLeft(e);
    this._leftMove = e => this._moveLeft(e);
    this._leftUp = e => this._endLeft(e);
    this._rightDown = e => this._startRight(e);
    this._rightMove = e => this._moveRight(e);
    this._rightUp = e => this._endRight(e);
    this.leftZone.addEventListener("pointerdown", this._leftDown);
    this.leftZone.addEventListener("pointermove", this._leftMove);
    this.leftZone.addEventListener("pointerup", this._leftUp);
    this.leftZone.addEventListener("pointercancel", this._leftUp);
    this.rightZone.addEventListener("pointerdown", this._rightDown);
    this.rightZone.addEventListener("pointermove", this._rightMove);
    this.rightZone.addEventListener("pointerup", this._rightUp);
    this.rightZone.addEventListener("pointercancel", this._rightUp);
  }

  _startLeft(e) {
    if (this.leftPointer !== null) return;
    this.leftPointer = e.pointerId;
    this.leftOrigin = point(e);
    this.leftZone.setPointerCapture?.(e.pointerId);
    this._moveLeft(e);
  }

  _moveLeft(e) {
    if (e.pointerId !== this.leftPointer || !this.leftOrigin) return;
    const dx = e.clientX - this.leftOrigin.x;
    const dy = e.clientY - this.leftOrigin.y;
    const radius = Math.max(36, Math.min(this.leftZone.clientWidth, this.leftZone.clientHeight) * 0.38);
    const length = Math.hypot(dx, dy);
    const magnitude = Math.min(1, length / radius);
    const scale = length > radius ? radius / length : 1;
    let x = dx * scale / radius, y = dy * scale / radius;
    if (magnitude < this.deadZone) x = y = 0;
    this.onMove({ x, y: -y, magnitude, angle: Math.atan2(-y, x) });
    const sprint = magnitude > 0.85;
    if (sprint !== this.sprinting) {
      this.sprinting = sprint;
      this.onSprint(sprint);
    }
  }

  _endLeft(e) {
    if (e.pointerId !== this.leftPointer) return;
    this.leftPointer = null;
    this.leftOrigin = null;
    this.sprinting = false;
    this.onMove({ x: 0, y: 0, magnitude: 0, angle: 0 });
    this.onSprint(false);
  }

  _startRight(e) {
    if (this.rightPointer !== null) return;
    this.rightPointer = e.pointerId;
    this.rightStart = point(e);
    this.rightPath = [{ ...this.rightStart, time: performance.now() }];
    this.rightZone.setPointerCapture?.(e.pointerId);
  }

  _moveRight(e) {
    if (e.pointerId !== this.rightPointer) return;
    this.rightPath.push({ x: e.clientX, y: e.clientY, time: performance.now() });
    if (this.rightPath.length > 24) this.rightPath.shift();
  }

  _endRight(e) {
    if (e.pointerId !== this.rightPointer) return;
    this._moveRight(e);
    const gesture = this._classifyGesture();
    this.rightPointer = null;
    this.rightStart = null;
    this.rightPath = [];
    if (gesture) this._queueMove(gesture);
  }

  _classifyGesture() {
    if (this.rightPath.length < 2) return null;
    const first = this.rightPath[0];
    const last = this.rightPath[this.rightPath.length - 1];
    const dx = last.x - first.x, dy = last.y - first.y;
    const distance = Math.hypot(dx, dy);
    const zoneSize = Math.min(this.rightZone.clientWidth, this.rightZone.clientHeight);
    if (distance < Math.max(22, zoneSize * 0.13)) return null;

    const angle = Math.atan2(dy, dx);
    const duration = last.time - first.time;
    const fastFlick = duration < 260;
    const curved = this._isQuarterCircle();

    if (curved) return "spin";
    // Screen coordinates: up is negative Y, down is positive Y.
    if (dy > Math.abs(dx) * 0.75 && this.sprinting) return "moving_step_back";
    if (dy < -Math.abs(dx) * 0.65) return "hesi";
    if (Math.abs(dx) > Math.abs(dy) * 0.8 && fastFlick) return "crossover";
    if (dy > Math.abs(dx) * 0.35 && Math.abs(dx) > 12) return "between_the_legs";
    return null;
  }

  _isQuarterCircle() {
    if (this.rightPath.length < 4) return false;
    let totalTurn = 0;
    let previous = null;
    for (let i = 1; i < this.rightPath.length; i++) {
      const a = this.rightPath[i - 1], b = this.rightPath[i];
      const angle = Math.atan2(b.y - a.y, b.x - a.x);
      if (previous !== null) {
        let diff = angle - previous;
        while (diff > Math.PI) diff -= Math.PI * 2;
        while (diff < -Math.PI) diff += Math.PI * 2;
        totalTurn += diff;
      }
      previous = angle;
    }
    return Math.abs(totalTurn) >= Math.PI * 0.42 && Math.abs(totalTurn) <= Math.PI * 1.15;
  }

  _queueMove(name) {
    const now = performance.now();
    this.buffer = this.buffer.filter(item => now - item.time <= 150);
    this.buffer.push({ name, time: now });
    this.lastRight = name;
    this.onMoveName(name, { buffered: true, time: now });
  }

  /** Returns the newest buffered move, if one exists within the 150ms window. */
  consumeMove() {
    const now = performance.now();
    this.buffer = this.buffer.filter(item => now - item.time <= 150);
    return this.buffer.pop()?.name ?? null;
  }

  destroy() {
    this.leftZone.removeEventListener("pointerdown", this._leftDown);
    this.leftZone.removeEventListener("pointermove", this._leftMove);
    this.leftZone.removeEventListener("pointerup", this._leftUp);
    this.leftZone.removeEventListener("pointercancel", this._leftUp);
    this.rightZone.removeEventListener("pointerdown", this._rightDown);
    this.rightZone.removeEventListener("pointermove", this._rightMove);
    this.rightZone.removeEventListener("pointerup", this._rightUp);
    this.rightZone.removeEventListener("pointercancel", this._rightUp);
    this.onMove({ x: 0, y: 0, magnitude: 0, angle: 0 });
    this.onSprint(false);
  }
}

const point = event => ({ x: event.clientX, y: event.clientY });
