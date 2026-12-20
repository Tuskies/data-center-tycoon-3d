// Data Center Tycoon 3D - LocalStorage Save, Load, Auto-Save & Settings Manager

import { SAVE_STORAGE_KEY, SETTINGS_STORAGE_KEY } from './config.js';

export const DEFAULT_SETTINGS = {
    soundEnabled: true,
    masterVolume: 0.65,
    sfxVolume: 0.75,
    ambientVolume: 0.35,
    autoSaveIntervalSec: 30,
    shadowsEnabled: true,
    lightingMode: 'dusk', // 'day' | 'dusk' | 'night'
    dynamicDayCycle: false,
    showGridAlways: false
};

export class SaveManager {
    constructor() {
        this.lastSavedAt = null;
    }

    hasSave() {
        try {
            const raw = localStorage.getItem(SAVE_STORAGE_KEY);
            return Boolean(raw && raw.length > 20);
        } catch (e) {
            return false;
        }
    }

    saveGame(gameState) {
        try {
            const payload = {
                version: 1,
                savedAt: Date.now(),
                state: gameState
            };
            localStorage.setItem(SAVE_STORAGE_KEY, JSON.stringify(payload));
            this.lastSavedAt = payload.savedAt;
            return { ok: true, savedAt: payload.savedAt };
        } catch (err) {
            return { ok: false, error: err.message || 'Storage quota exceeded' };
        }
    }

    loadGame() {
        try {
            const raw = localStorage.getItem(SAVE_STORAGE_KEY);
            if (!raw) return null;
            const parsed = JSON.parse(raw);
            if (!parsed || parsed.version !== 1 || !parsed.state) return null;
            this.lastSavedAt = parsed.savedAt || Date.now();
            return parsed.state;
        } catch (err) {
            console.warn('Failed to load save data:', err);
            return null;
        }
    }

    clearSave() {
        try {
            localStorage.removeItem(SAVE_STORAGE_KEY);
            this.lastSavedAt = null;
            return true;
        } catch (e) {
            return false;
        }
    }

    exportSaveString(gameState) {
        return JSON.stringify({
            version: 1,
            exportedAt: Date.now(),
            state: gameState
        }, null, 2);
    }

    parseImportedSave(jsonText) {
        try {
            const parsed = JSON.parse(jsonText);
            if (parsed && parsed.state && typeof parsed.state.cash === 'number') {
                return parsed.state;
            }
            return null;
        } catch (e) {
            return null;
        }
    }

    loadSettings() {
        try {
            const raw = localStorage.getItem(SETTINGS_STORAGE_KEY);
            if (!raw) return { ...DEFAULT_SETTINGS };
            return { ...DEFAULT_SETTINGS, ...JSON.parse(raw) };
        } catch (e) {
            return { ...DEFAULT_SETTINGS };
        }
    }

    saveSettings(settings) {
        try {
            localStorage.setItem(SETTINGS_STORAGE_KEY, JSON.stringify(settings));
            return true;
        } catch (e) {
            return false;
        }
    }
}
