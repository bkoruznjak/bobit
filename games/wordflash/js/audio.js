// Web Speech API pronunciation + Web Audio API SFX

class WordAudio {
    constructor() {
        this.ctx = null;
        this.sfxEnabled = true;
        this.voiceEnabled = true;
    }

    unlock() {
        if (!this.ctx) {
            const AudioCtx = window.AudioContext || window.webkitAudioContext;
            if (AudioCtx) this.ctx = new AudioCtx();
        }
        if (this.ctx && this.ctx.state === 'suspended') {
            this.ctx.resume();
        }
    }

    speak(word) {
        if (!this.voiceEnabled || typeof window.speechSynthesis === 'undefined') return;
        try {
            window.speechSynthesis.cancel();
            const utter = new SpeechSynthesisUtterance(word);
            utter.lang = 'en-US';
            utter.rate = 0.96;
            utter.pitch = 1.02;
            window.speechSynthesis.speak(utter);
        } catch {
            // Ignore speech synthesis errors on restricted browsers
        }
    }

    _ready() {
        if (!this.sfxEnabled) return false;
        if (!this.ctx) this.unlock();
        return Boolean(this.ctx && this.ctx.state === 'running');
    }

    playCorrect(streak = 1) {
        if (!this._ready()) return;
        const now = this.ctx.currentTime;
        const pitchBoost = Math.min(streak * 28, 320);
        const osc = this.ctx.createOscillator();
        const gain = this.ctx.createGain();
        osc.type = 'triangle';
        osc.frequency.setValueAtTime(520 + pitchBoost, now);
        osc.frequency.exponentialRampToValueAtTime(780 + pitchBoost, now + 0.12);
        gain.gain.setValueAtTime(0.22, now);
        gain.gain.exponentialRampToValueAtTime(0.001, now + 0.16);
        osc.connect(gain);
        gain.connect(this.ctx.destination);
        osc.start(now);
        osc.stop(now + 0.17);
    }

    playPenalty() {
        if (!this._ready()) return;
        const now = this.ctx.currentTime;
        const osc = this.ctx.createOscillator();
        const gain = this.ctx.createGain();
        osc.type = 'sawtooth';
        osc.frequency.setValueAtTime(210, now);
        osc.frequency.exponentialRampToValueAtTime(110, now + 0.22);
        gain.gain.setValueAtTime(0.22, now);
        gain.gain.exponentialRampToValueAtTime(0.001, now + 0.24);
        osc.connect(gain);
        gain.connect(this.ctx.destination);
        osc.start(now);
        osc.stop(now + 0.25);
    }

    playTimeout() {
        if (!this._ready()) return;
        const now = this.ctx.currentTime;
        [320, 220].forEach((freq, idx) => {
            const osc = this.ctx.createOscillator();
            const gain = this.ctx.createGain();
            osc.type = 'triangle';
            osc.frequency.setValueAtTime(freq, now + idx * 0.12);
            gain.gain.setValueAtTime(0.2, now + idx * 0.12);
            gain.gain.exponentialRampToValueAtTime(0.001, now + idx * 0.12 + 0.16);
            osc.connect(gain);
            gain.connect(this.ctx.destination);
            osc.start(now + idx * 0.12);
            osc.stop(now + idx * 0.12 + 0.17);
        });
    }

    playBossIntro() {
        if (!this._ready()) return;
        const now = this.ctx.currentTime;
        [220, 277, 330, 440].forEach((freq, idx) => {
            const osc = this.ctx.createOscillator();
            const gain = this.ctx.createGain();
            osc.type = 'sawtooth';
            osc.frequency.setValueAtTime(freq, now + idx * 0.08);
            gain.gain.setValueAtTime(0.14, now + idx * 0.08);
            gain.gain.exponentialRampToValueAtTime(0.001, now + idx * 0.08 + 0.18);
            osc.connect(gain);
            gain.connect(this.ctx.destination);
            osc.start(now + idx * 0.08);
            osc.stop(now + idx * 0.08 + 0.19);
        });
    }

    playBossWin() {
        if (!this._ready()) return;
        const now = this.ctx.currentTime;
        [523, 659, 784, 1046].forEach((freq, idx) => {
            const osc = this.ctx.createOscillator();
            const gain = this.ctx.createGain();
            osc.type = 'triangle';
            osc.frequency.setValueAtTime(freq, now + idx * 0.09);
            gain.gain.setValueAtTime(0.24, now + idx * 0.09);
            gain.gain.exponentialRampToValueAtTime(0.001, now + idx * 0.09 + 0.28);
            osc.connect(gain);
            gain.connect(this.ctx.destination);
            osc.start(now + idx * 0.09);
            osc.stop(now + idx * 0.09 + 0.3);
        });
    }

    playBoom() {
        if (!this._ready()) return;
        const now = this.ctx.currentTime;

        // 1. Massive filtered explosion blast + debris tail
        const duration = 0.95;
        const bufferSize = Math.floor(this.ctx.sampleRate * duration);
        const buffer = this.ctx.createBuffer(1, bufferSize, this.ctx.sampleRate);
        const data = buffer.getChannelData(0);
        for (let i = 0; i < bufferSize; i++) {
            const t = i / bufferSize;
            data[i] = (Math.random() * 2 - 1) * Math.pow(1 - t, 1.35);
        }
        const noise = this.ctx.createBufferSource();
        noise.buffer = buffer;

        const filter = this.ctx.createBiquadFilter();
        filter.type = 'lowpass';
        filter.frequency.setValueAtTime(1600, now);
        filter.frequency.exponentialRampToValueAtTime(65, now + duration);

        const gain = this.ctx.createGain();
        gain.gain.setValueAtTime(0.65, now);
        gain.gain.exponentialRampToValueAtTime(0.001, now + duration);

        noise.connect(filter);
        filter.connect(gain);
        gain.connect(this.ctx.destination);
        noise.start(now);

        // 2. Deep sub-bass punch
        const sub = this.ctx.createOscillator();
        const subGain = this.ctx.createGain();
        sub.type = 'sine';
        sub.frequency.setValueAtTime(145, now);
        sub.frequency.exponentialRampToValueAtTime(22, now + 0.72);
        subGain.gain.setValueAtTime(0.55, now);
        subGain.gain.exponentialRampToValueAtTime(0.001, now + 0.78);
        sub.connect(subGain);
        subGain.connect(this.ctx.destination);
        sub.start(now);
        sub.stop(now + 0.8);

        // 3. Cartoonish metallic crunch hit
        const crunch = this.ctx.createOscillator();
        const crunchGain = this.ctx.createGain();
        crunch.type = 'sawtooth';
        crunch.frequency.setValueAtTime(260, now);
        crunch.frequency.exponentialRampToValueAtTime(42, now + 0.25);
        crunchGain.gain.setValueAtTime(0.28, now);
        crunchGain.gain.exponentialRampToValueAtTime(0.001, now + 0.28);
        crunch.connect(crunchGain);
        crunchGain.connect(this.ctx.destination);
        crunch.start(now);
        crunch.stop(now + 0.3);
    }

    playGameOver() {
        if (!this._ready()) return;
        const now = this.ctx.currentTime;
        [440, 392, 349, 293].forEach((freq, idx) => {
            const osc = this.ctx.createOscillator();
            const gain = this.ctx.createGain();
            osc.type = 'sine';
            osc.frequency.setValueAtTime(freq, now + idx * 0.11);
            gain.gain.setValueAtTime(0.2, now + idx * 0.11);
            gain.gain.exponentialRampToValueAtTime(0.001, now + idx * 0.11 + 0.24);
            osc.connect(gain);
            gain.connect(this.ctx.destination);
            osc.start(now + idx * 0.11);
            osc.stop(now + idx * 0.11 + 0.25);
        });
    }
}

export const audio = new WordAudio();
