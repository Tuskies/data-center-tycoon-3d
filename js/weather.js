// Data Center Tycoon 3D - Dynamic Weather & Day/Night Time-of-Day Engine

import { WEATHER_TYPES } from './config.js';

export class WeatherManager {
    constructor(game) {
        this.game = game;
        this.currentId = 'sunny';
        this.nextId = 'cool_breeze';
        this.daysUntilChange = 5.0;
        this.timeOfDay = 0.72; // 0.0 = midnight, 0.25 = dawn, 0.5 = noon, 0.75 = dusk
    }

    getCurrent() {
        return WEATHER_TYPES[this.currentId] || WEATHER_TYPES.sunny;
    }

    getNext() {
        return WEATHER_TYPES[this.nextId] || WEATHER_TYPES.sunny;
    }

    _pickNextWeather() {
        const day = this.game.day || 1;
        // Grace period: keep early startup days mild so scratch players aren't punished before buying cooling/backup
        const pool = day < 7
            ? ['sunny', 'cool_breeze', 'sunny']
            : ['sunny', 'cool_breeze', 'heatwave', 'storm', 'sunny', 'cool_breeze'];
        const filtered = pool.filter(id => id !== this.currentId);
        return filtered[Math.floor(Math.random() * filtered.length)] || 'sunny';
    }

    update(dtDays) {
        // Advance time of day smoothly (1 full cycle per in-game day)
        this.timeOfDay = (this.timeOfDay + dtDays) % 1.0;

        this.daysUntilChange -= dtDays;
        if (this.daysUntilChange <= 0) {
            this.currentId = this.nextId;
            this.nextId = this._pickNextWeather();
            this.daysUntilChange = 3.5 + Math.random() * 3.0;

            const w = this.getCurrent();
            const tone = w.id === 'storm' ? 'warning' : w.id === 'heatwave' ? 'warning' : 'info';
            this.game.notify(`Weather Shift: ${w.name} (${w.effectText})`, tone);
        }
    }

    serialize() {
        return {
            currentId: this.currentId,
            nextId: this.nextId,
            daysUntilChange: Number(this.daysUntilChange.toFixed(2)),
            timeOfDay: Number(this.timeOfDay.toFixed(3))
        };
    }

    deserialize(data) {
        if (!data) return;
        this.currentId = WEATHER_TYPES[data.currentId] ? data.currentId : 'sunny';
        this.nextId = WEATHER_TYPES[data.nextId] ? data.nextId : 'cool_breeze';
        this.daysUntilChange = typeof data.daysUntilChange === 'number' ? data.daysUntilChange : 4.5;
        this.timeOfDay = typeof data.timeOfDay === 'number' ? data.timeOfDay : 0.72;
    }
}
