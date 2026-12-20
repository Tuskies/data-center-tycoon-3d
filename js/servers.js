// Data Center Tycoon 3D - Server Hardware Management & Live Status Engine

import { MAX_UPGRADE_LEVEL, SERVER_TYPES } from './config.js';

export class ServerManager {
    constructor(game) {
        this.game = game;
        this.nextServerId = 1;
    }

    getMaxSlotsPerRack() {
        return this.game.research.has('high_density') ? 12 : 8;
    }

    getRacks() {
        return this.game.buildingMgr.buildings.filter(b => b.typeId === 'server_rack');
    }

    getAllServers() {
        const list = [];
        const racks = this.getRacks();
        for (let i = 0; i < racks.length; i++) {
            const rack = racks[i];
            for (let j = 0; j < rack.servers.length; j++) {
                list.push({ rack, server: rack.servers[j] });
            }
        }
        return list;
    }

    isServerUnlocked(typeId) {
        const def = SERVER_TYPES[typeId];
        if (!def) return { ok: false, reason: 'Unknown server type' };
        if (def.minStage && this.game.stage < def.minStage) {
            return { ok: false, reason: `Requires Stage ${def.minStage}` };
        }
        if (def.researchReq && !this.game.research.has(def.researchReq)) {
            return { ok: false, reason: `Requires Research: ${this.game.research.getName(def.researchReq)}` };
        }
        return { ok: true };
    }

    getServerPrice(typeId) {
        const def = SERVER_TYPES[typeId];
        if (!def) return 0;
        const discount = this.game.infrastructure.getHardwareDiscount();
        const shortageMult = this.game.events.getModifier('hardwarePriceMult', 1.0);
        return Math.round(def.price * (1 - discount) * shortageMult);
    }

    installServer(rackId, typeId) {
        const rack = this.game.buildingMgr.getById(rackId);
        if (!rack || rack.typeId !== 'server_rack') return { ok: false, msg: 'Select a valid Server Rack first.' };

        const unlock = this.isServerUnlocked(typeId);
        if (!unlock.ok) return { ok: false, msg: unlock.reason };

        const maxSlots = this.getMaxSlotsPerRack();
        if (rack.servers.length >= maxSlots) {
            return { ok: false, msg: `Rack is full (${maxSlots}/${maxSlots} slots).` };
        }

        const price = this.getServerPrice(typeId);
        if (!this.game.economy.canAfford(price)) {
            return { ok: false, msg: `Insufficient funds ($${price.toLocaleString()} required).` };
        }

        this.game.economy.spend(price, 'Hardware Purchase');
        const srv = {
            id: `srv_${this.nextServerId++}`,
            typeId,
            level: 1,
            ramUpgrades: 0,
            storageUpgrades: 0,
            health: 100,
            online: true,
            status: 'operational' // 'operational' | 'warning' | 'critical' | 'offline'
        };
        rack.servers.push(srv);
        this.game.buildingMgr.syncRackVisuals(rack.mesh, rack);
        this.game.audio.playPurchase();
        return { ok: true, server: srv };
    }

    fillRack(rackId, typeId) {
        const rack = this.game.buildingMgr.getById(rackId);
        if (!rack || rack.typeId !== 'server_rack') return { ok: false, count: 0, msg: 'Invalid rack.' };
        const maxSlots = this.getMaxSlotsPerRack();
        let installed = 0;
        while (rack.servers.length < maxSlots) {
            const res = this.installServer(rackId, typeId);
            if (!res.ok) {
                if (installed === 0) return { ok: false, count: 0, msg: res.msg };
                break;
            }
            installed++;
        }
        return { ok: true, count: installed };
    }

    getUpgradeCost(server) {
        const def = SERVER_TYPES[server.typeId] || SERVER_TYPES.basic;
        return Math.round(def.price * 0.65 * Math.pow(1.42, server.level - 1));
    }

    upgradeServer(rackId, serverId) {
        const rack = this.game.buildingMgr.getById(rackId);
        if (!rack) return { ok: false, msg: 'Rack not found.' };
        const srv = rack.servers.find(s => s.id === serverId);
        if (!srv) return { ok: false, msg: 'Server not found.' };
        if (srv.level >= MAX_UPGRADE_LEVEL) return { ok: false, msg: 'Already at max level.' };

        const cost = this.getUpgradeCost(srv);
        if (!this.game.economy.canAfford(cost)) {
            return { ok: false, msg: `Need $${cost.toLocaleString()} to upgrade.` };
        }

        this.game.economy.spend(cost, 'Server Upgrade');
        srv.level += 1;
        srv.health = 100;
        this.game.audio.playUpgrade();
        return { ok: true, server: srv };
    }

    upgradeHardwareAddon(rackId, serverId, addonType) {
        const rack = this.game.buildingMgr.getById(rackId);
        if (!rack) return { ok: false, msg: 'Rack not found.' };
        const srv = rack.servers.find(s => s.id === serverId);
        if (!srv) return { ok: false, msg: 'Server not found.' };

        const def = SERVER_TYPES[srv.typeId] || SERVER_TYPES.basic;
        const field = addonType === 'ram' ? 'ramUpgrades' : 'storageUpgrades';
        const current = srv[field] || 0;
        if (current >= 3) return { ok: false, msg: 'Hardware bay already maxed (3/3).' };

        const cost = Math.round(def.price * 0.35 * (current + 1));
        if (!this.game.economy.canAfford(cost)) {
            return { ok: false, msg: `Need $${cost.toLocaleString()}.` };
        }
        this.game.economy.spend(cost, 'Hardware Expansion');
        srv[field] = current + 1;
        this.game.audio.playUpgrade();
        return { ok: true, server: srv };
    }

    repairServer(rackId, serverId) {
        const rack = this.game.buildingMgr.getById(rackId);
        if (!rack) return { ok: false, msg: 'Rack not found.' };
        const srv = rack.servers.find(s => s.id === serverId);
        if (!srv) return { ok: false, msg: 'Server not found.' };
        if (srv.health >= 99) return { ok: false, msg: 'Server is already at 100% health.' };

        const def = SERVER_TYPES[srv.typeId] || SERVER_TYPES.basic;
        const damagePct = (100 - srv.health) / 100;
        const cost = Math.max(80, Math.round(def.price * 0.22 * damagePct));
        if (!this.game.economy.canAfford(cost)) {
            return { ok: false, msg: `Need $${cost.toLocaleString()} for parts.` };
        }
        this.game.economy.spend(cost, 'Server Repair');
        srv.health = 100;
        srv.online = true;
        this.game.buildingMgr.syncRackVisuals(rack.mesh, rack);
        this.game.audio.playPurchase();
        return { ok: true };
    }

    repairAllServers() {
        const all = this.getAllServers();
        let totalCost = 0;
        const broken = [];
        all.forEach(({ rack, server }) => {
            if (server.health < 99) {
                const def = SERVER_TYPES[server.typeId] || SERVER_TYPES.basic;
                totalCost += Math.max(60, Math.round(def.price * 0.2 * ((100 - server.health) / 100)));
                broken.push({ rack, server });
            }
        });
        if (broken.length === 0) return { ok: false, msg: 'All servers are already healthy.' };
        if (!this.game.economy.canAfford(totalCost)) {
            return { ok: false, msg: `Need $${totalCost.toLocaleString()} to repair ${broken.length} servers.` };
        }
        this.game.economy.spend(totalCost, 'Fleet Repair');
        const touchedRacks = new Set();
        broken.forEach(({ rack, server }) => {
            server.health = 100;
            server.online = true;
            touchedRacks.add(rack);
        });
        touchedRacks.forEach(rack => this.game.buildingMgr.syncRackVisuals(rack.mesh, rack));
        this.game.audio.playUpgrade();
        return { ok: true, count: broken.length, cost: totalCost };
    }

    toggleServerPower(rackId, serverId) {
        const rack = this.game.buildingMgr.getById(rackId);
        if (!rack) return false;
        const srv = rack.servers.find(s => s.id === serverId);
        if (!srv) return false;
        srv.online = !srv.online;
        srv.status = srv.online ? 'operational' : 'offline';
        this.game.buildingMgr.syncRackVisuals(rack.mesh, rack);
        this.game.audio.playClick();
        return true;
    }

    removeServer(rackId, serverId) {
        const rack = this.game.buildingMgr.getById(rackId);
        if (!rack) return { ok: false };
        const idx = rack.servers.findIndex(s => s.id === serverId);
        if (idx === -1) return { ok: false };
        const [srv] = rack.servers.splice(idx, 1);
        const def = SERVER_TYPES[srv.typeId] || SERVER_TYPES.basic;
        const refund = Math.round(def.price * 0.55 * (1 + (srv.level - 1) * 0.25));
        this.game.economy.earn(refund, 'Hardware Resale');
        this.game.buildingMgr.syncRackVisuals(rack.mesh, rack);
        this.game.audio.playDemolish();
        return { ok: true, refund };
    }

    getServerEffectiveStats(server, rackLevel = 1) {
        const def = SERVER_TYPES[server.typeId] || SERVER_TYPES.basic;
        const lvMult = 1 + (server.level - 1) * 0.34;
        const rackMult = 1 + (rackLevel - 1) * 0.1;
        const effTech = this.game.research.has('efficient_servers') ? 0.82 : 1.0;
        const liquidBonus = this.game.research.has('liquid_cooling') ? 0.80 : 1.0;
        const aiOpsBoost = this.game.research.has('auto_management') ? 1.15 : 1.0;
        const staffPerfBoost = 1 + this.game.employees.getBonus('serverPerf');
        const elecSave = 1 - this.game.employees.getBonus('powerSave');

        const healthFactor = server.online ? Math.max(0.15, server.health / 100) : 0;
        const perfMult = lvMult * rackMult * aiOpsBoost * staffPerfBoost * healthFactor;

        return {
            compute: server.online ? def.compute * perfMult : 0,
            ram: server.online ? def.ram * (1 + (server.level - 1) * 0.25 + (server.ramUpgrades || 0) * 0.35) : 0,
            storage: server.online ? def.storage * (1 + (server.level - 1) * 0.25 + (server.storageUpgrades || 0) * 0.45) : 0,
            power: server.online ? def.power * (1 + (server.level - 1) * 0.16) * effTech * elecSave : 0.05,
            heat: server.online ? def.heat * (1 + (server.level - 1) * 0.15) * effTech * liquidBonus : 0,
            performance: server.online ? Math.min(160, Math.round(def.performance * (1 + (server.level - 1) * 0.1) * healthFactor * aiOpsBoost)) : 0,
            revenuePotential: server.online ? def.baseRevenue * perfMult : 0,
            maintenance: def.maintenance * (1 + (server.level - 1) * 0.2)
        };
    }

    // Called each simulation tick (in game-days fraction dtDays)
    update(dtDays, infraState) {
        const racks = this.getRacks();
        const tempC = infraState.temperatureC;
        const powerDeficit = infraState.isPowerOverloaded || infraState.blackout;
        const itAutoRepairRate = this.game.employees.getBonus('autoRepair') + (this.game.research.has('auto_management') ? 6.5 : 0);
        const coolingWearReduction = 1 - Math.min(0.45, this.game.employees.getBonus('coolingBoost') * 0.4);

        let totalCompute = 0, totalRam = 0, totalStorage = 0, totalPower = 0, totalHeat = 0, totalRevPotential = 0, totalMaint = 0;
        let counts = { total: 0, operational: 0, warning: 0, critical: 0, offline: 0 };

        for (let r = 0; r < racks.length; r++) {
            const rack = racks[r];
            let visualsDirty = false;

            for (let s = 0; s < rack.servers.length; s++) {
                const srv = rack.servers[s];
                counts.total++;

                // Determine thermal / power degradation or auto-repair
                if (srv.online) {
                    let wear = 0.35 * dtDays; // natural baseline wear
                    if (tempC > 34) wear += (tempC - 34) * 0.65 * dtDays * coolingWearReduction;
                    if (tempC > 43) wear += (tempC - 43) * 1.6 * dtDays;
                    if (powerDeficit) wear += 3.8 * dtDays;

                    const netChange = (itAutoRepairRate * dtDays) - wear;
                    srv.health = Math.max(0, Math.min(100, srv.health + netChange));
                    if (srv.health <= 0.5) {
                        srv.health = 0;
                        srv.online = false;
                    }
                } else if (itAutoRepairRate > 2.5 && srv.health < 95 && !powerDeficit) {
                    // Technicians gradually bring crashed servers back online
                    srv.health = Math.min(100, srv.health + itAutoRepairRate * 1.4 * dtDays);
                    if (srv.health >= 85) srv.online = true;
                }

                // Determine live status indicator
                let newStatus = 'operational';
                if (!srv.online || infraState.blackout) {
                    newStatus = 'offline';
                } else if (srv.health < 45 || tempC >= 43 || infraState.isPowerOverloaded) {
                    newStatus = 'critical';
                } else if (srv.health < 75 || tempC >= 33) {
                    newStatus = 'warning';
                }

                if (srv.status !== newStatus) {
                    srv.status = newStatus;
                    visualsDirty = true;
                }
                counts[newStatus]++;

                const stats = this.getServerEffectiveStats(srv, rack.level);
                const throttle = infraState.blackout ? 0 : (tempC >= 43 ? 0.55 : tempC >= 35 ? 0.8 : 1.0) * (infraState.isPowerOverloaded ? 0.65 : 1.0);
                totalCompute += stats.compute * throttle;
                totalRam += stats.ram * throttle;
                totalStorage += stats.storage;
                totalPower += stats.power;
                totalHeat += stats.heat;
                totalRevPotential += stats.revenuePotential * throttle;
                totalMaint += stats.maintenance;
            }

            if (visualsDirty) {
                this.game.buildingMgr.syncRackVisuals(rack.mesh, rack);
            }
        }

        // Add global regional facilities bonus capacity (Stage 4/5)
        const globalBonus = this.game.getGlobalRegionTotals();
        this.totals = {
            compute: totalCompute + globalBonus.compute,
            ram: totalRam,
            storage: totalStorage + this.game.infrastructure.storageArrayTB + globalBonus.storage,
            powerKW: totalPower,
            heatKW: totalHeat,
            revenuePotential: totalRevPotential,
            maintenance: totalMaint,
            counts,
            rackCount: racks.length,
            totalSlots: racks.length * this.getMaxSlotsPerRack()
        };
        return this.totals;
    }

    serialize() {
        return { nextServerId: this.nextServerId };
    }
}
