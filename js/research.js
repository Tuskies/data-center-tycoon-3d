// Data Center Tycoon 3D - Technology Research Tree Manager

import { RESEARCH_TREE } from './config.js';

export class ResearchManager {
    constructor(game) {
        this.game = game;
        this.unlockedIds = [];
        this.activeResearch = null; // { id, elapsedDays, totalDays }
    }

    has(techId) {
        return this.unlockedIds.includes(techId);
    }

    getDef(techId) {
        return RESEARCH_TREE.find(t => t.id === techId) || null;
    }

    getName(techId) {
        const d = this.getDef(techId);
        return d ? d.name : techId;
    }

    canStart(techId) {
        if (this.has(techId)) return { ok: false, reason: 'Already researched.' };
        if (this.activeResearch) return { ok: false, reason: `Currently researching ${this.getName(this.activeResearch.id)}.` };
        const def = this.getDef(techId);
        if (!def) return { ok: false, reason: 'Unknown technology.' };

        const missingPrereqs = (def.prereqs || []).filter(p => !this.has(p));
        if (missingPrereqs.length > 0) {
            return { ok: false, reason: `Requires: ${missingPrereqs.map(p => this.getName(p)).join(', ')}` };
        }

        const cost = this.getEffectiveCost(def);
        if (!this.game.economy.canAfford(cost)) {
            return { ok: false, reason: `Need $${cost.toLocaleString()} funding.` };
        }
        return { ok: true, cost };
    }

    getEffectiveCost(def) {
        const disc = this.game.events.getModifier('researchCostMult', 1.0);
        return Math.round(def.cost * disc);
    }

    startResearch(techId) {
        const check = this.canStart(techId);
        if (!check.ok) return { ok: false, msg: check.reason };
        const def = this.getDef(techId);

        this.game.economy.spend(check.cost, `Research: ${def.name}`);
        this.activeResearch = {
            id: def.id,
            elapsedDays: 0,
            totalDays: def.durationDays
        };
        this.game.audio.playPurchase();
        this.game.notify(`Started R&D project: ${def.name} (${def.durationDays} days).`, 'info');
        return { ok: true };
    }

    update(dtDays) {
        if (!this.activeResearch) return;
        // Staff engineers accelerate research slightly!
        const speedBoost = 1 + Math.min(0.65, this.game.employees.staff.length * 0.05);
        this.activeResearch.elapsedDays += dtDays * speedBoost;

        if (this.activeResearch.elapsedDays >= this.activeResearch.totalDays) {
            const completedId = this.activeResearch.id;
            this.activeResearch = null;
            this.unlockedIds.push(completedId);
            const def = this.getDef(completedId);

            this.game.audio.playResearchComplete();
            this.game.notify(`Research Complete: ${def.name}! ${def.effectText}`, 'success');

            // Apply instant visual/world effects
            if (completedId === 'renewable_energy') {
                this.game.world.rebuildFacility(this.game.unlockedZones, true);
            }
            if (completedId === 'ai_infra') {
                this.game.customers.availableOffers.unshift(this.game.customers.generateOffer('ai_corp', true));
            }
        }
    }

    getProgressPct() {
        if (!this.activeResearch) return 0;
        return Math.min(100, Math.round((this.activeResearch.elapsedDays / this.activeResearch.totalDays) * 100));
    }

    serialize() {
        return {
            unlockedIds: [...this.unlockedIds],
            activeResearch: this.activeResearch ? { ...this.activeResearch } : null
        };
    }

    deserialize(data) {
        if (!data) return;
        this.unlockedIds = Array.isArray(data.unlockedIds) ? [...data.unlockedIds] : [];
        this.activeResearch = data.activeResearch ? { ...data.activeResearch } : null;
    }
}
