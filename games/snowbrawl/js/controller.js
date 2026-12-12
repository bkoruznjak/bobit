// Phone Controller: supports Touch Joystick OR Gyroscope tilt to move + Drag-to-aim & Tap/Release-to-shoot

export class PhoneController {
    constructor(elements, onSendInput) {
        this.el = elements;
        this.onSendInput = onSendInput;

        this.controlMode = 'touch'; // 'touch' | 'gyro'
        this.moveX = 0;
        this.moveY = 0;
        this.aimAngle = 0;

        // Touch joystick state
        this.joyTouchId = null;
        this.joyOrigin = { x: 0, y: 0 };
        this.joyMaxRadius = 56;

        // Aim & Shoot pad state
        this.aimTouchId = null;
        this.aimOrigin = { x: 0, y: 0 };
        this.aimDragged = false;

        // Gyroscope calibration
        this.gyroBaseBeta = 0;
        this.gyroBaseGamma = 0;
        this.gyroCalibrated = false;
        this.lastRawBeta = 0;
        this.lastRawGamma = 0;
        this.gyroReceived = false;

        this.active = false;
        this.sendInterval = null;

        this._bindEvents();
    }

    _isPortraitRotated() {
        return window.innerHeight > window.innerWidth;
    }

    _toLocalDelta(clientX, clientY, origin) {
        const rawDx = clientX - origin.x;
        const rawDy = clientY - origin.y;
        // When in portrait, CSS rotates the controller +90deg clockwise
        if (this._isPortraitRotated()) {
            return { dx: rawDy, dy: -rawDx };
        }
        return { dx: rawDx, dy: rawDy };
    }

    start() {
        if (this.active) return;
        this.active = true;
        this.sendInterval = setInterval(() => {
            if (!this.active) return;
            this.onSendInput({
                type: 'input',
                mx: Number(this.moveX.toFixed(3)),
                my: Number(this.moveY.toFixed(3)),
                aim: Number(this.aimAngle.toFixed(3)),
                firing: this.aimTouchId !== null,
                shoot: false
            });
        }, 33); // ~30Hz
    }

    stop() {
        this.active = false;
        if (this.sendInterval) {
            clearInterval(this.sendInterval);
            this.sendInterval = null;
        }
        this.moveX = 0;
        this.moveY = 0;
    }

    _fireNow() {
        if (!this.active) return;
        if (navigator.vibrate) {
            navigator.vibrate(18);
        }
        this.onSendInput({
            type: 'input',
            mx: Number(this.moveX.toFixed(3)),
            my: Number(this.moveY.toFixed(3)),
            aim: Number(this.aimAngle.toFixed(3)),
            firing: false,
            shoot: true
        });
    }

    async toggleControlMode() {
        if (this.controlMode === 'touch') {
            if (!window.isSecureContext && location.hostname !== 'localhost' && location.hostname !== '127.0.0.1') {
                this.el.joyHint.textContent = 'Gyro requires HTTPS on phones (use Touch on HTTP)';
            }
            // Request iOS 13+ permission if needed
            if (typeof DeviceOrientationEvent !== 'undefined' && typeof DeviceOrientationEvent.requestPermission === 'function') {
                try {
                    const res = await DeviceOrientationEvent.requestPermission();
                    if (res !== 'granted') {
                        this.el.joyHint.textContent = 'Gyro permission denied — using Touch';
                        return;
                    }
                } catch {
                    this.el.joyHint.textContent = 'Gyro blocked (needs HTTPS on iOS)';
                    return;
                }
            }
            this.controlMode = 'gyro';
            this.gyroCalibrated = false;
            this.gyroReceived = false;
            this.el.modeBtn.textContent = 'Mode: Gyro';
            this.el.recalBtn.hidden = false;
            this.el.joyHint.textContent = 'Tilt phone to move';

            setTimeout(() => {
                if (this.controlMode === 'gyro' && !this.gyroReceived) {
                    this.el.joyHint.textContent = 'No gyro signal (phones need HTTPS)';
                }
            }, 1500);
        } else {
            this.controlMode = 'touch';
            this.moveX = 0;
            this.moveY = 0;
            this._setKnob(this.el.joyKnob, 0, 0);
            this.el.modeBtn.textContent = 'Mode: Touch';
            this.el.recalBtn.hidden = true;
            this.el.joyHint.textContent = 'Drag to move';
        }
    }

    recalibrateGyro() {
        this.gyroBaseBeta = this.lastRawBeta;
        this.gyroBaseGamma = this.lastRawGamma;
        this.gyroCalibrated = true;
    }

    _setKnob(knobEl, dx, dy) {
        if (!knobEl) return;
        knobEl.style.transform = `translate(${dx}px, ${dy}px)`;
    }

    _bindEvents() {
        // Mode toggle & recalibrate
        this.el.modeBtn.addEventListener('click', () => this.toggleControlMode());
        this.el.recalBtn.addEventListener('click', () => this.recalibrateGyro());

        // Left Move Zone (Pointer events work for both touch and mouse testing)
        const moveZone = this.el.moveZone;
        moveZone.addEventListener('pointerdown', (e) => {
            if (this.controlMode !== 'touch') return;
            e.preventDefault();
            moveZone.setPointerCapture(e.pointerId);
            this.joyTouchId = e.pointerId;
            const rect = moveZone.getBoundingClientRect();
            this.joyOrigin = {
                x: rect.left + rect.width / 2,
                y: rect.top + rect.height / 2
            };
            this._updateJoy(e.clientX, e.clientY);
        });

        moveZone.addEventListener('pointermove', (e) => {
            if (e.pointerId !== this.joyTouchId || this.controlMode !== 'touch') return;
            e.preventDefault();
            this._updateJoy(e.clientX, e.clientY);
        });

        const endJoy = (e) => {
            if (e.pointerId !== this.joyTouchId) return;
            this.joyTouchId = null;
            this.moveX = 0;
            this.moveY = 0;
            this._setKnob(this.el.joyKnob, 0, 0);
        };
        moveZone.addEventListener('pointerup', endJoy);
        moveZone.addEventListener('pointercancel', endJoy);

        // Right Aim & Shoot Zone: Hold & drag to aim, tap or release to shoot!
        const aimZone = this.el.aimZone;
        aimZone.addEventListener('pointerdown', (e) => {
            e.preventDefault();
            aimZone.setPointerCapture(e.pointerId);
            this.aimTouchId = e.pointerId;
            this.aimDragged = false;
            const rect = aimZone.getBoundingClientRect();
            this.aimOrigin = {
                x: rect.left + rect.width / 2,
                y: rect.top + rect.height / 2
            };
            this._updateAim(e.clientX, e.clientY);
        });

        aimZone.addEventListener('pointermove', (e) => {
            if (e.pointerId !== this.aimTouchId) return;
            e.preventDefault();
            this.aimDragged = true;
            this._updateAim(e.clientX, e.clientY);
        });

        const endAim = (e) => {
            if (e.pointerId !== this.aimTouchId) return;
            this.aimTouchId = null;
            this._setKnob(this.el.aimKnob, 0, 0);
            this._fireNow();
        };
        aimZone.addEventListener('pointerup', endAim);
        aimZone.addEventListener('pointercancel', () => {
            this.aimTouchId = null;
            this._setKnob(this.el.aimKnob, 0, 0);
        });

        // Gyroscope orientation listener (always assumes landscape gamepad grip)
        window.addEventListener('deviceorientation', (e) => {
            if (e.beta == null || e.gamma == null) return;
            this.gyroReceived = true;
            this.lastRawBeta = e.beta;
            this.lastRawGamma = e.gamma;

            if (this.controlMode !== 'gyro' || !this.active) return;

            if (!this.gyroCalibrated) {
                this.gyroBaseBeta = e.beta;
                this.gyroBaseGamma = e.gamma;
                this.gyroCalibrated = true;
            }

            const dBeta = e.beta - this.gyroBaseBeta;
            const dGamma = e.gamma - this.gyroBaseGamma;

            // Account for screen orientation angle; even in portrait (angle 0) we assume
            // the player is holding the phone rotated +90deg as a landscape controller
            const angle = (screen.orientation && typeof screen.orientation.angle === 'number')
                ? screen.orientation.angle
                : (window.orientation || 0);

            let rawX, rawY;
            if (angle === 270 || angle === -90) {
                rawX = -dBeta;
                rawY = dGamma;
            } else {
                // Portrait (0, CSS-rotated +90deg) or Landscape-primary (90)
                rawX = dBeta;
                rawY = -dGamma;
            }

            const maxTilt = 20;
            const deadzone = 2.5;
            const normX = Math.abs(rawX) < deadzone ? 0 : Math.max(-1, Math.min(1, rawX / maxTilt));
            const normY = Math.abs(rawY) < deadzone ? 0 : Math.max(-1, Math.min(1, rawY / maxTilt));

            this.moveX = normX;
            this.moveY = normY;
            this._setKnob(this.el.joyKnob, normX * this.joyMaxRadius, normY * this.joyMaxRadius);
        });
    }

    _updateJoy(cx, cy) {
        let { dx, dy } = this._toLocalDelta(cx, cy, this.joyOrigin);
        const dist = Math.hypot(dx, dy);
        if (dist > this.joyMaxRadius) {
            dx = (dx / dist) * this.joyMaxRadius;
            dy = (dy / dist) * this.joyMaxRadius;
        }
        this.moveX = dx / this.joyMaxRadius;
        this.moveY = dy / this.joyMaxRadius;
        this._setKnob(this.el.joyKnob, dx, dy);
    }

    _updateAim(cx, cy) {
        const { dx, dy } = this._toLocalDelta(cx, cy, this.aimOrigin);
        const dist = Math.hypot(dx, dy);
        if (dist > 10) {
            this.aimAngle = Math.atan2(dy, dx);
        }
        const clamped = Math.min(dist, this.joyMaxRadius);
        const kx = dist > 0.001 ? (dx / dist) * clamped : 0;
        const ky = dist > 0.001 ? (dy / dist) * clamped : 0;
        this._setKnob(this.el.aimKnob, kx, ky);
    }
}
