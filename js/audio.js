// Data Center Tycoon 3D - Procedural Web Audio Synthesizer & Ambient Engine

export class AudioManager {
    constructor() {
        this.ctx = null;
        this.enabled = true;
        this.masterVolume = 0.65;
        this.sfxVolume = 0.75;
        this.ambientVolume = 0.35;
        this.ambientRunning = false;
        this.ambientNodes = null;
        this.masterGain = null;
        this.sfxGain = null;
        this.ambientGain = null;
        this._initialized = false;
    }

    init() {
        if (this._initialized) {
            if (this.ctx && this.ctx.state === 'suspended') {
                this.ctx.resume().catch(() => {});
            }
            return;
        }
        try {
            const AudioCtx = window.AudioContext || window.webkitAudioContext;
            if (!AudioCtx) return;
            this.ctx = new AudioCtx();
            this.masterGain = this.ctx.createGain();
            this.sfxGain = this.ctx.createGain();
            this.ambientGain = this.ctx.createGain();

            this.sfxGain.connect(this.masterGain);
            this.ambientGain.connect(this.masterGain);
            this.masterGain.connect(this.ctx.destination);

            this._applyVolumes();
            this._initialized = true;

            if (this.enabled && this.ambientVolume > 0) {
                this.startAmbient();
            }
        } catch (err) {
            // Audio blocked or unsupported
        }
    }

    applySettings(settings) {
        if (!settings) return;
        this.enabled = settings.soundEnabled !== false;
        if (typeof settings.masterVolume === 'number') this.masterVolume = settings.masterVolume;
        if (typeof settings.sfxVolume === 'number') this.sfxVolume = settings.sfxVolume;
        if (typeof settings.ambientVolume === 'number') this.ambientVolume = settings.ambientVolume;
        this._applyVolumes();

        if (this._initialized) {
            if (this.enabled && this.ambientVolume > 0.01 && !this.ambientRunning) {
                this.startAmbient();
            } else if ((!this.enabled || this.ambientVolume <= 0.01) && this.ambientRunning) {
                this.stopAmbient();
            }
        }
    }

    _applyVolumes() {
        if (!this.ctx || !this.masterGain) return;
        const now = this.ctx.currentTime;
        const m = this.enabled ? this.masterVolume : 0;
        this.masterGain.gain.setTargetAtTime(m, now, 0.04);
        this.sfxGain.gain.setTargetAtTime(this.sfxVolume, now, 0.04);
        this.ambientGain.gain.setTargetAtTime(this.ambientVolume * 0.22, now, 0.15);
    }

    startAmbient() {
        if (!this.ctx || this.ambientRunning) return;
        try {
            // Subtle server-room airflow pink/brown noise + gentle 120Hz cooling hum
            const bufferSize = this.ctx.sampleRate * 3;
            const buffer = this.ctx.createBuffer(1, bufferSize, this.ctx.sampleRate);
            const data = buffer.getChannelData(0);
            let lastOut = 0;
            for (let i = 0; i < bufferSize; i++) {
                const white = Math.random() * 2 - 1;
                data[i] = (lastOut + 0.03 * white) / 1.03;
                lastOut = data[i];
                data[i] *= 2.4;
            }

            const noise = this.ctx.createBufferSource();
            noise.buffer = buffer;
            noise.loop = true;

            const filter = this.ctx.createBiquadFilter();
            filter.type = 'bandpass';
            filter.frequency.value = 340;
            filter.Q.value = 0.65;

            const humOsc = this.ctx.createOscillator();
            humOsc.type = 'sine';
            humOsc.frequency.value = 112;
            const humGain = this.ctx.createGain();
            humGain.gain.value = 0.07;

            noise.connect(filter);
            filter.connect(this.ambientGain);
            humOsc.connect(humGain);
            humGain.connect(this.ambientGain);

            noise.start();
            humOsc.start();

            this.ambientNodes = { noise, humOsc, filter, humGain };
            this.ambientRunning = true;
        } catch (e) {
            // Ignore audio start errors before gesture
        }
    }

    stopAmbient() {
        if (!this.ambientRunning || !this.ambientNodes) return;
        try {
            this.ambientNodes.noise.stop();
            this.ambientNodes.humOsc.stop();
            this.ambientNodes.noise.disconnect();
            this.ambientNodes.humOsc.disconnect();
        } catch (e) {}
        this.ambientNodes = null;
        this.ambientRunning = false;
    }

    _playTone({ freq = 440, endFreq = null, duration = 0.12, type = 'sine', gain = 0.25, delay = 0 }) {
        if (!this.enabled) return;
        this.init();
        if (!this.ctx || !this.sfxGain) return;

        const start = this.ctx.currentTime + delay;
        const osc = this.ctx.createOscillator();
        const env = this.ctx.createGain();

        osc.type = type;
        osc.frequency.setValueAtTime(freq, start);
        if (endFreq !== null) {
            osc.frequency.exponentialRampToValueAtTime(Math.max(20, endFreq), start + duration);
        }

        env.gain.setValueAtTime(0.0001, start);
        env.gain.linearRampToValueAtTime(gain, start + 0.012);
        env.gain.exponentialRampToValueAtTime(0.0001, start + duration);

        osc.connect(env);
        env.connect(this.sfxGain);
        osc.start(start);
        osc.stop(start + duration + 0.02);
    }

    playClick() {
        this._playTone({ freq: 620, endFreq: 480, duration: 0.055, type: 'triangle', gain: 0.14 });
    }

    playBuild() {
        // Metallic mechanical placement thud + crisp confirmation tick
        this._playTone({ freq: 145, endFreq: 55, duration: 0.18, type: 'sawtooth', gain: 0.22 });
        this._playTone({ freq: 520, endFreq: 780, duration: 0.11, type: 'triangle', gain: 0.16, delay: 0.05 });
    }

    playPurchase() {
        this._playTone({ freq: 587, duration: 0.09, type: 'sine', gain: 0.18, delay: 0 });
        this._playTone({ freq: 880, duration: 0.14, type: 'sine', gain: 0.2, delay: 0.07 });
    }

    playUpgrade() {
        this._playTone({ freq: 440, duration: 0.09, type: 'triangle', gain: 0.16, delay: 0 });
        this._playTone({ freq: 554, duration: 0.09, type: 'triangle', gain: 0.16, delay: 0.07 });
        this._playTone({ freq: 659, duration: 0.11, type: 'triangle', gain: 0.18, delay: 0.14 });
        this._playTone({ freq: 880, duration: 0.2, type: 'sine', gain: 0.2, delay: 0.21 });
    }

    playResearchComplete() {
        const notes = [523.25, 659.25, 783.99, 1046.5];
        notes.forEach((n, idx) => {
            this._playTone({ freq: n, duration: 0.22, type: 'sine', gain: 0.18, delay: idx * 0.085 });
        });
    }

    playWarning() {
        this._playTone({ freq: 540, endFreq: 480, duration: 0.13, type: 'square', gain: 0.11, delay: 0 });
        this._playTone({ freq: 540, endFreq: 480, duration: 0.14, type: 'square', gain: 0.11, delay: 0.17 });
    }

    playAlert() {
        this._playTone({ freq: 720, endFreq: 420, duration: 0.2, type: 'sawtooth', gain: 0.15, delay: 0 });
        this._playTone({ freq: 720, endFreq: 420, duration: 0.22, type: 'sawtooth', gain: 0.15, delay: 0.24 });
    }

    playDemolish() {
        this._playTone({ freq: 240, endFreq: 75, duration: 0.22, type: 'sawtooth', gain: 0.18 });
    }
}
