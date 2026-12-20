// Data Center Tycoon 3D - Power, Cooling, Network, Security & Thermal Physics Engine

import { AMBIENT_TEMP_C, BUILDINGS, FLOOR_ZONES, GRID_POWER_TIERS } from './config.js';

export class InfrastructureManager {
    constructor(game) {
        this.game = game;
        this.gridPowerTier = 1; // Index 1..7 from GRID_POWER_TIERS
        this.temperatureC = 22.0;
        this.uptimePct = 99.6;
        this.batteryChargePct = 100.0;

        // Snapshot metrics computed every tick
        this.powerDemandKW = 0;
        this.powerCapacityKW = 60;
        this.backupPowerKW = 0;
        this.upsBufferKW = 0;
        this.heatGenKW = 0;
        this.coolingCapKW = 0;
        this.networkGbps = 0;
        this.securityRating = 10;
        this.storageArrayTB = 0;
        this.staffCapacity = 4; // Base Starter Operations desk space
        this.peakShavingDiscount = 0;
        this.maintenanceDiscount = 0;
        this.hardwareDiscount = 0;
        this.officeProductivityBonus = 0;

        this.isPowerOverloaded = false;
        this.isOverheating = false;
        this.isCriticalTemp = false;
        this.blackout = false;
        this.gridOutage = false;

        // v2.0 Thermal Architecture & PUE metrics
        this.aisleEfficiencyBonusPct = 0; // Up to +20% cooling efficiency for Cold-Aisle layouts
        this.coldAisleRackCount = 0;
        this.hottestRackTempC = 22.0;
        this.pue = 1.45;

        this._warnCooldown = 0;
    }

    getCurrentGridTier() {
        return GRID_POWER_TIERS[Math.min(GRID_POWER_TIERS.length - 1, this.gridPowerTier - 1)];
    }

    getNextGridTier() {
        return GRID_POWER_TIERS[this.gridPowerTier] || null;
    }

    upgradeGridCapacity() {
        const next = this.getNextGridTier();
        if (!next) return { ok: false, msg: 'Grid power capacity already at maximum tier.' };
        if (!this.game.economy.canAfford(next.upgradeCost)) {
            return { ok: false, msg: `Requires $${next.upgradeCost.toLocaleString()} to expand utility feed.` };
        }
        this.game.economy.spend(next.upgradeCost, 'Grid Utility Upgrade');
        this.gridPowerTier = next.level;
        this.game.audio.playUpgrade();
        return { ok: true, tier: next };
    }

    getHardwareDiscount() {
        return Math.min(0.30, this.hardwareDiscount);
    }

    getMaintenanceDiscount() {
        const mgrDiscount = this.game.employees.getBonus('maintDiscount');
        const achMaint = this.game.progression ? this.game.progression.getAchievementPerk('maintDisc') : 0;
        return Math.min(0.45, this.maintenanceDiscount + mgrDiscount + achMaint);
    }

    getElectricityDiscount() {
        const weather = this.game.weather ? this.game.weather.getCurrent() : { solarMult: 1.0 };
        const solar = this.game.research.has('renewable_energy') ? 0.26 * (weather.solarMult || 1.0) : 0;
        const batteryTech = this.game.research.has('better_batteries') ? 0.04 : 0;
        const certElec = this.game.progression ? this.game.progression.getElecDiscount() : 0;
        return Math.min(0.58, solar + batteryTech + this.peakShavingDiscount + certElec);
    }

    // Detects Hot-Aisle / Cold-Aisle rack arrangements and computes localized per-rack temperatures
    _evaluateColdAisleAndRackThermals(buildings, baseHallTempC) {
        const racks = buildings.filter(b => b.typeId === 'server_rack');
        const cracs = buildings.filter(b => b.typeId === 'cooling_unit');
        const liquidChillers = buildings.filter(b => b.typeId === 'liquid_cooling');

        let coldAisleCount = 0;
        let hottest = baseHallTempC;

        // Facing unit vectors for rotations 0,1,2,3
        const dirs = [
            [0, 1],   // rot 0: faces +Z
            [1, 0],   // rot 1: faces +X
            [0, -1],  // rot 2: faces -Z
            [-1, 0]   // rot 3: faces -X
        ];

        for (let i = 0; i < racks.length; i++) {
            const r = racks[i];
            const [fx, fz] = dirs[r.rotation % 4];
            let pairedFront = false;
            let rowMate = false;

            for (let j = 0; j < racks.length; j++) {
                if (i === j) continue;
                const o = racks[j];
                // Check opposing front-to-front Cold Aisle across 1–2 tile aisle gap
                const oppRot = (r.rotation + 2) % 4;
                if (o.rotation % 4 === oppRot) {
                    const dx = o.gx - r.gx;
                    const dz = o.gz - r.gz;
                    const alongFront = dx * fx + dz * fz;
                    const perp = Math.abs(dx * fz - dz * fx);
                    if (alongFront >= 2 && alongFront <= 3 && perp <= 1) {
                        pairedFront = true;
                        break;
                    }
                }
                // Or neat side-by-side aligned row with same facing
                if (o.rotation % 4 === r.rotation % 4 && Math.hypot(o.gx - r.gx, o.gz - r.gz) <= 1.5) {
                    rowMate = true;
                }
            }

            // Proximity to indoor CRAC cooling units
            let localCoolingRelief = liquidChillers.length > 0 ? Math.min(3.5, liquidChillers.length * 1.8) : 0;
            let nearCrac = false;
            for (let c = 0; c < cracs.length; c++) {
                const crac = cracs[c];
                const dist = Math.hypot(crac.gx - r.gx, crac.gz - r.gz);
                if (dist <= 4.6) {
                    nearCrac = true;
                    const strength = (1 - dist / 5.2) * (1 + (crac.level - 1) * 0.25);
                    localCoolingRelief += 3.2 * strength;
                }
            }
            localCoolingRelief = Math.min(6.5, localCoolingRelief);

            // Cold-Aisle certified if paired front-to-front across an aisle OR aligned row served by a nearby CRAC
            r.inColdAisle = pairedFront || (rowMate && nearCrac);
            if (r.inColdAisle) coldAisleCount++;

            // Per-rack localized heat concentration
            const rackHeat = r.rackHeatKW || 0;
            const coldAisleRelief = r.inColdAisle ? 3.2 : 0;
            const localDensitySpike = Math.max(0, rackHeat - 4.0) * 0.58;
            const localT = Math.min(64, Math.max(17.5, baseHallTempC + localDensitySpike - localCoolingRelief * 0.55 - coldAisleRelief));
            r.localTempC = Number(localT.toFixed(1));
            if (r.localTempC > hottest) hottest = r.localTempC;
        }

        this.coldAisleRackCount = coldAisleCount;
        this.aisleEfficiencyBonusPct = racks.length >= 2
            ? Math.min(20, Math.round((coldAisleCount / racks.length) * 20))
            : 0;
        this.hottestRackTempC = Number(hottest.toFixed(1));
    }

    update(dtDays, serverTotals = { powerKW: 0, heatKW: 0 }) {
        const buildings = this.game.buildingMgr.buildings;
        const gridTier = this.getCurrentGridTier();
        const weather = this.game.weather ? this.game.weather.getCurrent() : { ambientOffsetC: 0, solarMult: 1 };

        const coolingTechMult = this.game.research.has('advanced_cooling') ? 1.35 : 1.0;
        const networkTechMult = this.game.research.has('faster_network') ? 1.50 : 1.0;
        const batteryTechMult = this.game.research.has('better_batteries') ? 1.60 : 1.0;
        const cyberTechBonus = this.game.research.has('adv_cybersecurity') ? 40 : 0;

        const achCoolBonus = this.game.progression ? this.game.progression.getAchievementPerk('coolingBonus') : 0;
        const staffCoolBoost = 1 + this.game.employees.getBonus('coolingBoost') + achCoolBonus;
        const staffNetBoost = 1 + this.game.employees.getBonus('networkBoost');
        const staffPowerEff = 1 + this.game.employees.getBonus('gridEff');
        const staffSecurity = this.game.employees.getBonus('securityBonus');

        // Active event overrides
        this.gridOutage = Boolean(this.game.events.getFlag('gridOutage'));
        const coolingEventMult = this.game.events.getModifier('coolingMult', 1.0);

        let bldgPower = 2.0; // Base facility lighting & HVAC controls
        let bldgHeat = 0.8;
        let transformerCapKW = 0;
        let generatorCapKW = 0;
        let upsCapKW = 0;
        let coolingKW = 4.0; // Natural ambient hall ventilation baseline
        let netGbps = 12; // Base commercial fiber drop
        let storageTB = 0;
        let secScore = 10 + cyberTechBonus + staffSecurity;
        let desks = 4; // Base starter capacity
        let peakShave = 0;
        let maintDisc = 0;
        let hwDisc = 0;
        let officeProd = 0;
        let upsUptimeBonus = 0;
        let buildingMaint = 0;

        for (let i = 0; i < buildings.length; i++) {
            const b = buildings[i];
            const def = BUILDINGS[b.typeId];
            if (!def) continue;
            const lvMult = 1 + (b.level - 1) * 0.35;
            const healthFactor = Math.max(0.25, b.health / 100);
            const eff = lvMult * healthFactor;

            bldgPower += (def.powerDraw || 0) * (1 + (b.level - 1) * 0.14);
            bldgHeat += (def.heatGen || 0) * (1 + (b.level - 1) * 0.12);
            buildingMaint += (def.maintenance || 0) * (1 + (b.level - 1) * 0.22);

            if (def.powerCapacityKW) transformerCapKW += def.powerCapacityKW * eff;
            if (def.backupPowerKW) generatorCapKW += def.backupPowerKW * eff;
            if (def.upsBufferKW) upsCapKW += def.upsBufferKW * eff * batteryTechMult;
            if (def.coolingKW) {
                const techM = b.typeId === 'cooling_unit' ? coolingTechMult : 1.15;
                coolingKW += def.coolingKW * eff * techM * staffCoolBoost * coolingEventMult;
            }
            if (def.bandwidthGbps) netGbps += def.bandwidthGbps * eff * networkTechMult * staffNetBoost;
            if (def.storageTB) storageTB += def.storageTB * eff;
            if (def.securityScore) secScore += def.securityScore * eff;
            if (def.staffCapacity) desks += Math.round(def.staffCapacity * (1 + (b.level - 1) * 0.4));
            if (def.peakShavingPct) peakShave += def.peakShavingPct * (1 + (b.level - 1) * 0.25);
            if (def.maintenanceDiscount) maintDisc += def.maintenanceDiscount * (1 + (b.level - 1) * 0.2);
            if (def.hardwareDiscount) hwDisc += def.hardwareDiscount * (1 + (b.level - 1) * 0.2);
            if (def.productivityBonus) officeProd += def.productivityBonus * (1 + (b.level - 1) * 0.25);
            if (def.uptimeBonus) upsUptimeBonus += def.uptimeBonus;
        }

        // Apply Cold-Aisle layout efficiency bonus (up to +20% cooling effectiveness!)
        coolingKW *= (1 + (this.aisleEfficiencyBonusPct || 0) / 100);

        // Add room zone maintenance
        this.game.unlockedZones.forEach(zId => {
            const z = FLOOR_ZONES[zId];
            if (z) buildingMaint += z.maintenance || 0;
        });

        // Add global regions bandwidth bonus
        const globalBonus = this.game.getGlobalRegionTotals();

        const itPowerKW = Math.max(0.1, serverTotals.powerKW || 0);
        this.powerDemandKW = Number((bldgPower + (serverTotals.powerKW || 0)).toFixed(2));
        this.pue = serverTotals.powerKW > 0.5 ? Number(Math.min(3.5, this.powerDemandKW / itPowerKW).toFixed(2)) : 1.4;

        const normalGridCap = (gridTier.capacityKW + transformerCapKW) * staffPowerEff;
        this.backupPowerKW = generatorCapKW;
        this.upsBufferKW = upsCapKW;

        if (this.gridOutage) {
            const batterySupport = this.batteryChargePct > 2 ? upsCapKW : 0;
            this.powerCapacityKW = generatorCapKW + batterySupport;
            if (this.powerDemandKW > generatorCapKW && upsCapKW > 0) {
                const drawFromBat = this.powerDemandKW - generatorCapKW;
                const drainRate = (drawFromBat / Math.max(10, upsCapKW)) * 65 * dtDays;
                this.batteryChargePct = Math.max(0, this.batteryChargePct - drainRate);
            }
        } else {
            this.powerCapacityKW = normalGridCap;
            this.batteryChargePct = Math.min(100, this.batteryChargePct + 32 * dtDays);
        }

        this.isPowerOverloaded = this.powerDemandKW > this.powerCapacityKW * 1.01;
        this.blackout = this.gridOutage && this.powerCapacityKW < this.powerDemandKW * 0.5;

        // Thermal physics simulation (incorporating live outdoor weather ambient temperature!)
        this.heatGenKW = Number((bldgHeat + (serverTotals.heatKW || 0)).toFixed(2));
        this.coolingCapKW = Number(coolingKW.toFixed(2));

        const effectiveAmbient = AMBIENT_TEMP_C + (weather.ambientOffsetC || 0);
        const heatRatio = this.heatGenKW / Math.max(4, this.coolingCapKW);
        let targetTemp = effectiveAmbient + 1.8 + Math.min(8.0, heatRatio * 7.2);
        if (this.heatGenKW > this.coolingCapKW) {
            const excessKW = this.heatGenKW - this.coolingCapKW;
            targetTemp += Math.min(34, excessKW * 0.72 + (heatRatio - 1) * 14);
        }
        if (this.blackout) {
            targetTemp = Math.max(effectiveAmbient + 1.5, this.temperatureC - 6);
        }
        targetTemp = Math.min(62, Math.max(17.5, targetTemp));

        // Smooth thermal inertia
        this.temperatureC += (targetTemp - this.temperatureC) * Math.min(1, dtDays * 5.2);

        // Compute Cold-Aisle efficiency & per-rack localized temperatures!
        this._evaluateColdAisleAndRackThermals(buildings, this.temperatureC);

        this.isOverheating = this.temperatureC >= 33.5 || this.hottestRackTempC >= 36.0;
        this.isCriticalTemp = this.temperatureC >= 42.5 || this.hottestRackTempC >= 44.0;

        // Uptime SLA tracking (smooth moving average)
        let instantUptime = 99.75 + Math.min(0.24, upsUptimeBonus * 0.12 + this.game.employees.getBonus('uptimeBonus') + (this.game.research.has('auto_management') ? 0.35 : 0));
        if (this.blackout) instantUptime = 55.0;
        else if (this.isPowerOverloaded) instantUptime -= 8.5;
        if (this.isCriticalTemp) instantUptime -= 6.5;
        else if (this.isOverheating) instantUptime -= 2.0;
        instantUptime = Math.max(40, Math.min(99.99, instantUptime));

        this.uptimePct += (instantUptime - this.uptimePct) * Math.min(1, dtDays * 2.4);

        this.networkGbps = Math.round(netGbps + globalBonus.bandwidth);
        this.storageArrayTB = Math.round(storageTB);
        this.securityRating = Math.min(100, Math.round(secScore));
        this.staffCapacity = desks;
        this.peakShavingDiscount = Math.min(0.22, peakShave);
        this.maintenanceDiscount = Math.min(0.25, maintDisc);
        this.hardwareDiscount = Math.min(0.25, hwDisc);
        this.officeProductivityBonus = Math.min(0.30, officeProd);
        this.buildingMaintenanceDaily = buildingMaint;

        // Periodic warning toasts so player never misses thermal/power emergencies
        this._warnCooldown = Math.max(0, this._warnCooldown - dtDays);
        if (this._warnCooldown <= 0) {
            if (this.blackout) {
                this.game.notify('POWER BLACKOUT! Add Backup Generators or UPS Battery Banks immediately!', 'danger');
                this.game.audio.playAlert();
                this._warnCooldown = 1.6;
            } else if (this.isPowerOverloaded) {
                this.game.notify(`Power Overload (${this.powerDemandKW.toFixed(1)} / ${this.powerCapacityKW.toFixed(0)} kW)! Upgrade Grid Feed or build Transformers.`, 'danger');
                this.game.audio.playWarning();
                this._warnCooldown = 2.0;
            } else if (this.isCriticalTemp) {
                this.game.notify(`CRITICAL HEAT (Hall ${this.temperatureC.toFixed(1)}°C / Peak Rack ${this.hottestRackTempC.toFixed(1)}°C)! Place CRAC cooling nearby or form Cold Aisles!`, 'danger');
                this.game.audio.playAlert();
                this._warnCooldown = 1.8;
            } else if (this.isOverheating) {
                this.game.notify(`Thermal Warning (Peak Rack ${this.hottestRackTempC.toFixed(1)}°C). Add nearby CRAC cooling or Cold-Aisle spacing.`, 'warning');
                this.game.audio.playWarning();
                this._warnCooldown = 2.8;
            }
        }
    }

    serialize() {
        return {
            gridPowerTier: this.gridPowerTier,
            temperatureC: Number(this.temperatureC.toFixed(2)),
            uptimePct: Number(this.uptimePct.toFixed(2)),
            batteryChargePct: Number(this.batteryChargePct.toFixed(1))
        };
    }

    deserialize(data) {
        if (!data) return;
        this.gridPowerTier = data.gridPowerTier || 1;
        this.temperatureC = typeof data.temperatureC === 'number' ? data.temperatureC : 22.0;
        this.uptimePct = typeof data.uptimePct === 'number' ? data.uptimePct : 99.6;
        this.batteryChargePct = typeof data.batteryChargePct === 'number' ? data.batteryChargePct : 100.0;
    }
}
