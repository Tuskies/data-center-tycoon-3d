// Data Center Tycoon 3D - Dynamic Random Events & Crisis Response System

export class EventManager {
    constructor(game) {
        this.game = game;
        this.activeEffects = []; // { id, label, modifierKey, value, flagKey, daysLeft, tone }
        this.pendingEvent = null; // Interactive modal event awaiting player decision
        this.eventLog = [];
        this._cooldownDays = 8; // Grace period before first random event
    }

    getModifier(key, defaultVal = 1.0) {
        let val = defaultVal;
        for (let i = 0; i < this.activeEffects.length; i++) {
            const ef = this.activeEffects[i];
            if (ef.modifierKey === key) val *= ef.value;
        }
        return val;
    }

    getFlag(key) {
        return this.activeEffects.some(ef => ef.flagKey === key);
    }

    addEffect(effect) {
        this.activeEffects.push(effect);
    }

    _logEvent(title, outcome, tone = 'info') {
        this.eventLog.unshift({
            day: Math.floor(this.game.day),
            title,
            outcome,
            tone
        });
        if (this.eventLog.length > 18) this.eventLog.pop();
    }

    _buildEventPool() {
        const sec = this.game.infrastructure.securityRating;
        const cashScale = Math.max(1, this.game.stage * 0.9);
        const repairFee = Math.round(2800 * cashScale);
        const cyberFee = Math.round(4200 * cashScale);

        return [
            {
                id: 'elec_surge',
                title: 'Regional Electricity Price Surge',
                severity: 'warning',
                description: 'Peak summer demand across the utility grid has driven industrial electricity tariffs up by +60% for the next 7 days.',
                choices: [
                    {
                        label: `Lock Wholesale Hedge (-$${Math.round(2400 * cashScale).toLocaleString()})`,
                        detail: 'Caps tariff hike to +15% instead of +60%.',
                        apply: () => {
                            const cost = Math.round(2400 * cashScale);
                            if (this.game.economy.canAfford(cost)) {
                                this.game.economy.spend(cost, 'Energy Hedge');
                                this.addEffect({ id: 'elec_hedge', label: 'Hedged Tariff (+15%)', modifierKey: 'electricityPriceMult', value: 1.15, daysLeft: 7, tone: 'warning' });
                                return 'Purchased wholesale hedge, limiting tariff spike to +15%.';
                            }
                            this.addEffect({ id: 'elec_hike', label: 'Electricity Surge (+60%)', modifierKey: 'electricityPriceMult', value: 1.60, daysLeft: 7, tone: 'danger' });
                            return 'Insufficient funds for hedge; paying full +60% peak electricity rate.';
                        }
                    },
                    {
                        label: 'Absorb Market Rate',
                        detail: '+60% electricity cost for 7 days (Solar & Batteries still reduce net bill).',
                        apply: () => {
                            this.addEffect({ id: 'elec_hike', label: 'Electricity Surge (+60%)', modifierKey: 'electricityPriceMult', value: 1.60, daysLeft: 7, tone: 'danger' });
                            return 'Absorbing +60% peak utility pricing for 7 days.';
                        }
                    }
                ]
            },
            {
                id: 'server_fault',
                title: 'Server Rack Hardware Failure',
                severity: 'danger',
                description: 'A batch of storage controllers and power supplies degraded simultaneously inside one of your active server racks.',
                choices: [
                    {
                        label: `Dispatch Emergency Swap (-$${repairFee.toLocaleString()})`,
                        detail: 'Restores affected servers immediately with zero downtime.',
                        apply: () => {
                            if (this.game.economy.canAfford(repairFee)) {
                                this.game.economy.spend(repairFee, 'Emergency Hardware Swap');
                                return 'Technicians hot-swapped the faulty backplanes cleanly.';
                            }
                            this._damageRandomServers(35);
                            return 'Not enough cash for express swap — several servers degraded.';
                        }
                    },
                    {
                        label: 'Let On-Site Staff Handle Gradually',
                        detail: 'Affected servers drop -35% health and must be repaired.',
                        apply: () => {
                            this._damageRandomServers(35);
                            return 'Hardware degraded by 35%; check the Servers panel to repair.';
                        }
                    }
                ]
            },
            {
                id: 'cooling_fault',
                title: 'Chiller Compressor Breakdown',
                severity: 'danger',
                description: 'A primary cooling manifold valve seized, threatening to cut facility cooling capacity by 40% for 5 days.',
                choices: [
                    {
                        label: `Emergency HVAC Contractor (-$${Math.round(3500 * cashScale).toLocaleString()})`,
                        detail: 'Restores 100% cooling immediately.',
                        apply: () => {
                            const cost = Math.round(3500 * cashScale);
                            if (this.game.economy.canAfford(cost)) {
                                this.game.economy.spend(cost, 'Emergency HVAC Repair');
                                return 'HVAC crew rebuilt the manifold valve before temperatures spiked.';
                            }
                            this.addEffect({ id: 'cool_drop', label: 'Cooling Degraded (-40%)', modifierKey: 'coolingMult', value: 0.60, daysLeft: 5, tone: 'danger' });
                            return 'Insufficient funds; cooling runs at 60% capacity for 5 days.';
                        }
                    },
                    {
                        label: 'Run Redundant Units Hard',
                        detail: '-40% cooling efficiency for 5 days. Watch hall temperature!',
                        apply: () => {
                            this.addEffect({ id: 'cool_drop', label: 'Cooling Degraded (-40%)', modifierKey: 'coolingMult', value: 0.60, daysLeft: 5, tone: 'danger' });
                            return 'Cooling efficiency cut by 40% for 5 days.';
                        }
                    }
                ]
            },
            {
                id: 'demand_spike',
                title: 'Unexpected Cloud Traffic Surge',
                severity: 'success',
                description: 'A viral product launch has driven massive short-term cloud compute demand across your region!',
                choices: [
                    {
                        label: 'Enable Elastic Burst Pricing',
                        detail: '+75% Spot Cloud Revenue for 8 days!',
                        apply: () => {
                            this.addEffect({ id: 'demand_boom', label: 'Cloud Demand Surge (+75%)', modifierKey: 'spotDemandMult', value: 1.75, daysLeft: 8, tone: 'success' });
                            return 'Activated elastic burst billing (+75% spot revenue for 8 days).';
                        }
                    }
                ]
            },
            {
                id: 'vip_contract',
                title: 'VIP Enterprise Contract Inquiry',
                severity: 'success',
                description: 'A flagship enterprise CTO toured your facility and submitted an exclusive high-margin VIP contract offer to your Customers board!',
                choices: [
                    {
                        label: 'Add VIP Offer to Marketplace',
                        detail: 'Generates a high-payout VIP SLA offer ready to sign in Customers.',
                        apply: () => {
                            const cat = this.game.stage >= 3 ? 'ai_corp' : (this.game.stage >= 2 ? 'gaming' : 'enterprise');
                            const vip = this.game.customers.generateOffer(cat, true);
                            this.game.customers.availableOffers.unshift(vip);
                            return `VIP offer from ${vip.companyName} ($${vip.dailyPayment.toLocaleString()}/day) added to Customers!`;
                        }
                    }
                ]
            },
            {
                id: 'cyber_incident',
                title: 'Coordinated DDoS & Intrusion Attempt',
                severity: 'danger',
                description: sec >= 55
                    ? `Your strong Security Rating (${sec}/100) caught an incoming botnet early! Confirm mitigation response.`
                    : `Automated scanners detected a volumetric DDoS flood targeting your edge routers (Current Security: ${sec}/100).`,
                choices: [
                    {
                        label: sec >= 55 ? 'Auto-Scrub Traffic (Free — High Security!)' : `Deploy Emergency Cloud Scrubbing (-$${cyberFee.toLocaleString()})`,
                        detail: sec >= 55 ? 'Your security stack neutralizes the attack cleanly.' : 'Blocks attack completely and protects uptime SLA.',
                        apply: () => {
                            if (sec >= 55) {
                                return 'Security Operations Hub and specialists scrubbed the attack with zero downtime!';
                            }
                            if (this.game.economy.canAfford(cyberFee)) {
                                this.game.economy.spend(cyberFee, 'DDoS Scrubbing');
                                return 'External mitigation scrubbed the DDoS flood safely.';
                            }
                            this.game.infrastructure.uptimePct = Math.max(85, this.game.infrastructure.uptimePct - 6);
                            return 'Insufficient funds for scrubbing; uptime dipped -6%.';
                        }
                    },
                    {
                        label: 'Reroute Internally',
                        detail: 'No fee, but uptime drops -5% and client satisfaction suffers slightly.',
                        apply: () => {
                            this.game.infrastructure.uptimePct = Math.max(82, this.game.infrastructure.uptimePct - 5);
                            this.game.customers.activeContracts.forEach(c => { c.satisfaction = Math.max(25, c.satisfaction - 8); });
                            return 'Mitigated internally; minor uptime and satisfaction dip.';
                        }
                    }
                ]
            },
            {
                id: 'supply_shortage',
                title: 'Global Semiconductor Supply Shortage',
                severity: 'warning',
                description: 'Fab capacity bottlenecks have spiked server hardware prices by +35% for 9 days.',
                choices: [
                    {
                        label: 'Acknowledge Market Conditions',
                        detail: 'Server purchases cost +35% for 9 days (Warehouses help offset this).',
                        apply: () => {
                            this.addEffect({ id: 'hw_shortage', label: 'Hardware Shortage (+35%)', modifierKey: 'hardwarePriceMult', value: 1.35, daysLeft: 9, tone: 'warning' });
                            return 'Server supply prices elevated +35% for 9 days.';
                        }
                    }
                ]
            },
            {
                id: 'tech_breakthrough',
                title: 'Engineering R&D Breakthrough',
                severity: 'success',
                description: 'Your engineering team published a firmware optimization whitepaper, cutting R&D costs by 30% for 10 days and earning an industry grant!',
                choices: [
                    {
                        label: `Claim Grant (+$${Math.round(5000 * cashScale).toLocaleString()}) & -30% R&D Cost`,
                        detail: 'Immediate cash bonus plus discounted Research projects.',
                        apply: () => {
                            const grant = Math.round(5000 * cashScale);
                            this.game.economy.earn(grant, 'R&D Industry Grant');
                            this.addEffect({ id: 'rd_grant', label: 'R&D Breakthrough (-30% Cost)', modifierKey: 'researchCostMult', value: 0.70, daysLeft: 10, tone: 'success' });
                            return `Received $${grant.toLocaleString()} grant and -30% R&D cost for 10 days!`;
                        }
                    }
                ]
            },
            {
                id: 'grid_outage',
                title: 'Municipal Power Grid Disruption!',
                severity: 'danger',
                description: 'A regional substation fault cut utility grid power for 2.5 days! Your Backup Generators and UPS Battery Banks will automatically sustain operations if you have enough backup capacity.',
                choices: [
                    {
                        label: 'Engage Backup Failover Systems',
                        detail: `Current Backup: ${Math.round(this.game.infrastructure.backupPowerKW + this.game.infrastructure.upsBufferKW)} kW vs Load: ${this.game.infrastructure.powerDemandKW.toFixed(1)} kW.`,
                        apply: () => {
                            this.addEffect({ id: 'grid_out', label: 'GRID OUTAGE (On Backup)', flagKey: 'gridOutage', value: true, daysLeft: 2.5, tone: 'danger' });
                            return 'Facility switched to Backup Generators & UPS Batteries for 2.5 days!';
                        }
                    }
                ]
            }
        ];
    }

    _damageRandomServers(amount) {
        const all = this.game.servers.getAllServers();
        if (all.length === 0) return;
        const count = Math.max(1, Math.min(4, Math.ceil(all.length * 0.35)));
        const touched = new Set();
        for (let i = 0; i < count; i++) {
            const pick = all[Math.floor(Math.random() * all.length)];
            pick.server.health = Math.max(15, pick.server.health - amount);
            touched.add(pick.rack);
        }
        touched.forEach(rack => this.game.buildingMgr.syncRackVisuals(rack.mesh, rack));
    }

    triggerRandomEvent() {
        if (this.pendingEvent) return;
        const pool = this._buildEventPool();
        const weather = this.game.weather ? this.game.weather.getCurrent() : { id: 'sunny', outageRiskMult: 1.0 };
        const hasSoc2 = this.game.progression && this.game.progression.hasCert('iso_soc2');

        // Build weighted candidate list based on weather & certifications
        const weighted = [];
        pool.forEach(ev => {
            if (ev.id === 'grid_outage' && this.game.day < 12) return;
            let weight = 2;
            if (ev.id === 'grid_outage') {
                weight = Math.max(1, Math.round(2 * (weather.outageRiskMult || 1.0)));
            } else if (ev.id === 'cyber_incident' && hasSoc2) {
                weight = 1; // SOC2 lowers cyber incident frequency
            } else if (ev.id === 'cooling_fault' && weather.id === 'heatwave') {
                weight = 3;
            }
            for (let k = 0; k < weight; k++) weighted.push(ev);
        });

        const chosen = weighted[Math.floor(Math.random() * weighted.length)] || pool[0];
        this.pendingEvent = chosen;

        if (chosen.severity === 'danger') this.game.audio.playAlert();
        else if (chosen.severity === 'warning') this.game.audio.playWarning();
        else this.game.audio.playPurchase();

        this.game.onPendingEventChanged && this.game.onPendingEventChanged(chosen);
    }

    resolvePendingEvent(choiceIdx) {
        if (!this.pendingEvent) return;
        const ev = this.pendingEvent;
        const choice = ev.choices[choiceIdx] || ev.choices[0];
        const outcome = choice.apply();
        this._logEvent(ev.title, outcome, ev.severity);
        this.game.notify(outcome, ev.severity === 'danger' ? 'warning' : ev.severity);
        this.pendingEvent = null;
        this.game.onPendingEventChanged && this.game.onPendingEventChanged(null);
    }

    update(dtDays) {
        // Tick active timed effects
        for (let i = this.activeEffects.length - 1; i >= 0; i--) {
            this.activeEffects[i].daysLeft -= dtDays;
            if (this.activeEffects[i].daysLeft <= 0) {
                const expired = this.activeEffects.splice(i, 1)[0];
                this.game.notify(`Event ended: ${expired.label}.`, 'info');
            }
        }

        if (this.pendingEvent) return;
        this._cooldownDays -= dtDays;
        if (this._cooldownDays <= 0) {
            this._cooldownDays = 10 + Math.random() * 8;
            this.triggerRandomEvent();
        }
    }

    serialize() {
        return {
            activeEffects: this.activeEffects,
            eventLog: this.eventLog,
            cooldownDays: Number(this._cooldownDays.toFixed(2))
        };
    }

    deserialize(data) {
        if (!data) return;
        this.activeEffects = Array.isArray(data.activeEffects) ? data.activeEffects : [];
        this.eventLog = Array.isArray(data.eventLog) ? data.eventLog : [];
        this._cooldownDays = typeof data.cooldownDays === 'number' ? data.cooldownDays : 9;
        this.pendingEvent = null;
    }
}
