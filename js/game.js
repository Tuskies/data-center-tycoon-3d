// Data Center Tycoon 3D - Master Game Controller, Simulation Loop & 3D Interaction Orchestrator

import * as THREE from 'three';
import {
    BUILDINGS,
    FLOOR_ZONES,
    GAME_DAY_SECONDS,
    GAME_STAGES,
    GLOBAL_REGIONS,
    MAX_UPGRADE_LEVEL
} from './config.js';
import { AudioManager } from './audio.js';
import { SaveManager } from './save.js';
import { World } from './world.js';
import { CameraController } from './camera.js';
import { BuildingManager } from './buildings.js';
import { ServerManager } from './servers.js';
import { InfrastructureManager } from './infrastructure.js';
import { EconomyManager } from './economy.js';
import { EmployeeManager } from './employees.js';
import { CustomerManager } from './customers.js';
import { ResearchManager } from './research.js';
import { EventManager } from './events.js';

export class Game {
    constructor(viewportEl) {
        this.viewportEl = viewportEl;
        this.companyName = 'Apex Cloud Infrastructure';
        this.day = 1.0;
        this.stage = 1;
        this.speed = 1; // 0 = paused, 1, 2, 4
        this.unlockedZones = ['main_hall', 'utility_yard'];
        this.globalRegions = {}; // regionId -> { level: 1..4 }

        this.selectedBuildingId = null;
        this.hoveredBuildingId = null;

        this.audio = new AudioManager();
        this.saveMgr = new SaveManager();
        this.settings = this.saveMgr.loadSettings();
        this.audio.applySettings(this.settings);

        // 3D Graphics & Camera
        this.world = new World(viewportEl);
        this.world.applyLightingMode(this.settings.lightingMode || 'dusk');
        this.world.setShadowsEnabled(this.settings.shadowsEnabled !== false);
        this.world.setShowGridAlways(Boolean(this.settings.showGridAlways));

        const w = viewportEl.clientWidth || window.innerWidth;
        const h = viewportEl.clientHeight || window.innerHeight;
        this.cameraCtrl = new CameraController(this.world.renderer.domElement, w, h);

        // Core Simulation Subsystems
        this.buildingMgr = new BuildingManager(this.world.scene);
        this.servers = new ServerManager(this);
        this.infrastructure = new InfrastructureManager(this);
        this.economy = new EconomyManager(this);
        this.employees = new EmployeeManager(this);
        this.customers = new CustomerManager(this);
        this.research = new ResearchManager(this);
        this.events = new EventManager(this);

        // UI callbacks hooked up by UIManager
        this.onNotify = null;
        this.onSelectionChanged = null;
        this.onPlacementModeChanged = null;
        this.onPendingEventChanged = null;
        this.onStageUp = null;

        // Raycasting & Pointer interaction
        this.raycaster = new THREE.Raycaster();
        this.pointerNdc = new THREE.Vector2();
        this.groundPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), -0.12);
        this._pointerDownPos = { x: 0, y: 0 };
        this._bindViewportEvents();

        // Auto-save & thermal overlay refresh timers
        this._autoSaveTimer = 0;
        this._thermalTimer = 0;

        // Try loading existing save, else start fresh starter facility!
        const saved = this.saveMgr.loadGame();
        if (saved) {
            this.loadState(saved);
        } else {
            this.startNewGame(false);
        }
    }

    notify(message, tone = 'info') {
        if (this.onNotify) this.onNotify(message, tone);
    }

    startNewGame(clearStorage = true) {
        if (clearStorage) this.saveMgr.clearSave();

        this.companyName = 'Apex Cloud Infrastructure';
        this.day = 1.0;
        this.stage = 1;
        this.speed = 1;
        this.unlockedZones = ['main_hall', 'utility_yard'];
        this.globalRegions = {};
        this.selectedBuildingId = null;

        this.buildingMgr.clearAll();
        this.servers = new ServerManager(this);
        this.infrastructure = new InfrastructureManager(this);
        this.economy = new EconomyManager(this);
        this.employees = new EmployeeManager(this);
        this.customers = new CustomerManager(this);
        this.research = new ResearchManager(this);
        this.events = new EventManager(this);

        this.world.rebuildFacility(this.unlockedZones, false);
        this.world.setViewMode('interior');
        this.cameraCtrl.setPreset('interior', true);

        // Populate an inviting, immediately playable Stage 1 Starter Data Center!
        // 1. Starter Server Rack #1 with 3 active Basic Servers (blinking green LEDs right away!)
        this.buildingMgr.addBuilding({
            typeId: 'server_rack',
            gx: -2,
            gz: -1,
            rotation: 0,
            level: 1,
            servers: [
                { id: 'srv_1', typeId: 'basic', level: 1, ramUpgrades: 0, storageUpgrades: 0, health: 100, online: true, status: 'operational' },
                { id: 'srv_2', typeId: 'basic', level: 1, ramUpgrades: 0, storageUpgrades: 0, health: 100, online: true, status: 'operational' },
                { id: 'srv_3', typeId: 'enterprise', level: 1, ramUpgrades: 0, storageUpgrades: 0, health: 100, online: true, status: 'operational' }
            ]
        }, false);
        this.servers.nextServerId = 4;

        // 2. Starter Server Rack #2 ready for immediate expansion
        this.buildingMgr.addBuilding({
            typeId: 'server_rack',
            gx: 0,
            gz: -1,
            rotation: 0,
            level: 1,
            servers: [
                { id: 'srv_4', typeId: 'basic', level: 1, ramUpgrades: 0, storageUpgrades: 0, health: 100, online: true, status: 'operational' }
            ]
        }, false);
        this.servers.nextServerId = 5;

        // 3. Starter Core Network Switch
        this.buildingMgr.addBuilding({ typeId: 'network_switch', gx: -4, gz: -1, rotation: 0, level: 1 }, false);

        // 4. Starter Industrial CRAC Cooling Unit (visible spinning fans!)
        this.buildingMgr.addBuilding({ typeId: 'cooling_unit', gx: 3, gz: -2, rotation: 0, level: 1 }, false);

        // 5. Starter UPS Unit
        this.buildingMgr.addBuilding({ typeId: 'ups_system', gx: -4, gz: 2, rotation: 0, level: 1 }, false);

        // 6. Starter Outdoor Utility Transformer so utility pad looks alive!
        this.buildingMgr.addBuilding({ typeId: 'transformer', gx: -10, gz: 8, rotation: 0, level: 1 }, false);

        // Starter customer contract & initial chart history
        this.customers.seedStarterState();
        this.economy.seedInitialHistory();

        // Run one immediate simulation sync so all HUD counters are accurate on Frame 1
        this.stepSimulation(0.001);
        if (this.onSelectionChanged) this.onSelectionChanged(null);
        if (this.onPlacementModeChanged) this.onPlacementModeChanged(null);
        if (this.onPendingEventChanged) this.onPendingEventChanged(null);

        this.notify('Welcome to Data Center Tycoon 3D! Build racks, install servers, and sign cloud contracts.', 'success');
    }

    // ---- Room Expansions (Server Room Construction) ----
    unlockZone(zoneId) {
        const zone = FLOOR_ZONES[zoneId];
        if (!zone) return { ok: false, msg: 'Unknown expansion wing.' };
        if (this.unlockedZones.includes(zoneId)) return { ok: false, msg: 'Already built.' };
        if (zone.minStage && this.stage < zone.minStage) {
            return { ok: false, msg: `Requires Stage ${zone.minStage} (${GAME_STAGES[zone.minStage - 1].title}).` };
        }
        if (!this.economy.canAfford(zone.cost)) {
            return { ok: false, msg: `Need $${zone.cost.toLocaleString()} to construct ${zone.name}.` };
        }
        this.economy.spend(zone.cost, `Built ${zone.name}`);
        this.unlockedZones.push(zoneId);
        this.world.rebuildFacility(this.unlockedZones, this.research.has('renewable_energy'));
        this.audio.playUpgrade();
        this.notify(`Constructed ${zone.name}! New indoor raised-floor tiles are ready for equipment.`, 'success');
        return { ok: true };
    }

    // ---- Stage 4/5 Global Regional Facilities ----
    buildOrUpgradeGlobalRegion(regionId) {
        if (this.stage < 4) {
            return { ok: false, msg: 'Global Regional Data Centers unlock at Stage 4 (Hyperscale Data Center).' };
        }
        const def = GLOBAL_REGIONS.find(r => r.id === regionId);
        if (!def) return { ok: false, msg: 'Unknown region.' };
        const current = this.globalRegions[regionId];

        if (!current) {
            if (!this.economy.canAfford(def.buildCost)) {
                return { ok: false, msg: `Need $${def.buildCost.toLocaleString()} to build ${def.name}.` };
            }
            this.economy.spend(def.buildCost, `Built Regional DC: ${def.name}`);
            this.globalRegions[regionId] = { level: 1 };
            this.audio.playUpgrade();
            this.notify(`Launched international data center: ${def.name}!`, 'success');
            return { ok: true };
        } else {
            if (current.level >= 4) return { ok: false, msg: 'Already at Tier IV Global Flagship.' };
            const cost = Math.round(def.upgradeBaseCost * Math.pow(1.6, current.level - 1));
            if (!this.economy.canAfford(cost)) {
                return { ok: false, msg: `Need $${cost.toLocaleString()} to upgrade ${def.name}.` };
            }
            this.economy.spend(cost, `Upgraded Regional DC: ${def.name}`);
            current.level += 1;
            this.audio.playUpgrade();
            this.notify(`Upgraded ${def.name} to Tier ${current.level}!`, 'success');
            return { ok: true };
        }
    }

    getGlobalRegionTotals() {
        let count = 0, dailyRevenue = 0, dailyExpense = 0, compute = 0, storage = 0, bandwidth = 0, assetValue = 0;
        for (const [id, data] of Object.entries(this.globalRegions)) {
            const def = GLOBAL_REGIONS.find(r => r.id === id);
            if (!def || !data) continue;
            count++;
            const mult = 1 + (data.level - 1) * 0.65;
            dailyRevenue += def.dailyRevenueBase * mult;
            dailyExpense += def.dailyExpenseBase * mult;
            compute += def.computeBonus * mult;
            storage += def.storageBonus * mult;
            bandwidth += def.bandwidthBonus * mult;
            assetValue += def.buildCost * (1 + (data.level - 1) * 0.6);
        }
        return { count, dailyRevenue, dailyExpense, compute, storage, bandwidth, assetValue };
    }

    // ---- Building Placement, Upgrade, Repair, Move & Demolish ----
    getBuildingCost(typeId) {
        const def = BUILDINGS[typeId];
        if (!def) return 0;
        const disc = this.infrastructure.getHardwareDiscount();
        return Math.round(def.cost * (1 - disc));
    }

    enterBuildMode(typeId) {
        const def = BUILDINGS[typeId];
        if (!def) return { ok: false, msg: 'Unknown building.' };
        if (def.researchReq && !this.research.has(def.researchReq)) {
            return { ok: false, msg: `Unlock via Research: ${this.research.getName(def.researchReq)}` };
        }
        this.audio.init();
        this.audio.playClick();
        this.selectBuilding(null);
        this.buildingMgr.startPlacement(typeId, null);
        this.world.setBuildGrid(true, def.zone);

        // Helpful camera guidance: switch to interior for indoor items, or glance at utility yard for outdoor items
        if (def.zone === 'indoor' && this.world.viewMode === 'building') {
            this.setViewMode('interior');
        } else if (def.zone === 'outdoor') {
            this.cameraCtrl.setPreset('utility', false);
        }

        if (this.onPlacementModeChanged) {
            this.onPlacementModeChanged({ typeId, mode: 'build', name: def.name, zone: def.zone, cost: this.getBuildingCost(typeId) });
        }
        return { ok: true };
    }

    enterMoveMode(buildingId) {
        const b = this.buildingMgr.getById(buildingId);
        if (!b) return;
        const def = BUILDINGS[b.typeId];
        this.audio.playClick();
        this.selectBuilding(null);
        this.buildingMgr.startPlacement(b.typeId, buildingId);
        this.world.setBuildGrid(true, def.zone);
        if (this.onPlacementModeChanged) {
            this.onPlacementModeChanged({ typeId: b.typeId, mode: 'move', name: def.name, zone: def.zone, cost: 0 });
        }
    }

    cancelPlacementMode() {
        if (!this.buildingMgr.ghostTypeId) return;
        this.buildingMgr.cancelPlacement();
        this.world.setBuildGrid(false, null);
        if (this.onPlacementModeChanged) this.onPlacementModeChanged(null);
    }

    rotatePlacement() {
        if (!this.buildingMgr.ghostTypeId) return;
        this.buildingMgr.rotateGhost();
        this.audio.playClick();
    }

    confirmPlacementAtGhost() {
        if (!this.buildingMgr.ghostTypeId) return;
        const typeId = this.buildingMgr.ghostTypeId;
        const { gx, gz } = this.buildingMgr.ghostGridPos;
        const rot = this.buildingMgr.ghostRotation;
        const moveId = this.buildingMgr.movingBuildingId;

        if (!this.buildingMgr.canPlace(typeId, gx, gz, rot, this.unlockedZones, moveId)) {
            this.audio.playWarning();
            const zoneName = BUILDINGS[typeId].zone === 'outdoor' ? 'Outdoor Utility Yard' : 'Unlocked Indoor Server Hall';
            this.notify(`Cannot place here! Place on open tiles inside the ${zoneName}.`, 'warning');
            return;
        }

        if (moveId) {
            this.buildingMgr.moveBuilding(moveId, gx, gz, rot);
            this.audio.playBuild();
            this.cancelPlacementMode();
            this.selectBuilding(moveId);
            this.notify(`Relocated ${BUILDINGS[typeId].name}.`, 'info');
            return;
        }

        const cost = this.getBuildingCost(typeId);
        if (!this.economy.canAfford(cost)) {
            this.audio.playWarning();
            this.notify(`Insufficient funds ($${cost.toLocaleString()} required).`, 'danger');
            return;
        }

        this.economy.spend(cost, `Built ${BUILDINGS[typeId].name}`);
        const created = this.buildingMgr.addBuilding({ typeId, gx, gz, rotation: rot, level: 1, servers: [] }, true);
        this.audio.playBuild();
        this.notify(`Installed ${BUILDINGS[typeId].name} (-$${cost.toLocaleString()}).`, 'success');

        // Keep build mode active for rapid rack/equipment placement if player can still afford another; immediately re-validate ghost so occupied tile turns red
        if (!this.economy.canAfford(cost)) {
            this.cancelPlacementMode();
            this.selectBuilding(created.id);
        } else {
            this.buildingMgr.updateGhostFromWorldPoint(created.worldX, created.worldZ, this.unlockedZones);
        }
    }

    getBuildingUpgradeCost(b) {
        const def = BUILDINGS[b.typeId];
        if (!def) return 0;
        return Math.round(def.cost * 0.72 * Math.pow(1.48, b.level - 1));
    }

    upgradeBuilding(buildingId) {
        const b = this.buildingMgr.getById(buildingId);
        if (!b) return { ok: false, msg: 'Building not found.' };
        if (b.level >= MAX_UPGRADE_LEVEL) return { ok: false, msg: 'Already at maximum level (Lv 5).' };

        const cost = this.getBuildingUpgradeCost(b);
        if (!this.economy.canAfford(cost)) {
            return { ok: false, msg: `Need $${cost.toLocaleString()} to upgrade.` };
        }
        this.economy.spend(cost, `Upgraded ${BUILDINGS[b.typeId].name}`);
        b.level += 1;
        b.health = 100;
        this.buildingMgr.syncUpgradePips(b.mesh, b.level);
        this.audio.playUpgrade();
        this.notify(`Upgraded ${BUILDINGS[b.typeId].name} to Level ${b.level}!`, 'success');
        return { ok: true, building: b };
    }

    repairBuilding(buildingId) {
        const b = this.buildingMgr.getById(buildingId);
        if (!b) return { ok: false, msg: 'Not found.' };
        if (b.health >= 99) return { ok: false, msg: 'Equipment is already at 100% condition.' };
        const def = BUILDINGS[b.typeId];
        const cost = Math.max(100, Math.round(def.cost * 0.18 * ((100 - b.health) / 100)));
        if (!this.economy.canAfford(cost)) return { ok: false, msg: `Need $${cost.toLocaleString()}.` };
        this.economy.spend(cost, 'Equipment Repair');
        b.health = 100;
        this.audio.playPurchase();
        return { ok: true };
    }

    sellBuilding(buildingId) {
        const b = this.buildingMgr.getById(buildingId);
        if (!b) return { ok: false };
        const def = BUILDINGS[b.typeId];
        let refund = Math.round(def.cost * 0.55 * (1 + (b.level - 1) * 0.3));
        if (b.servers && b.servers.length > 0) {
            b.servers.forEach(s => {
                refund += Math.round((this.servers.getServerPrice(s.typeId) || 1000) * 0.5);
            });
        }
        this.buildingMgr.removeBuilding(buildingId);
        this.economy.earn(refund, 'Equipment Sale');
        if (this.selectedBuildingId === buildingId) this.selectBuilding(null);
        this.audio.playDemolish();
        this.notify(`Sold ${def.name} for $${refund.toLocaleString()}.`, 'info');
        return { ok: true, refund };
    }

    selectBuilding(buildingId) {
        this.selectedBuildingId = buildingId;
        this.buildingMgr.setSelectedBuilding(buildingId);
        if (this.onSelectionChanged) {
            this.onSelectionChanged(buildingId ? this.buildingMgr.getById(buildingId) : null);
        }
    }

    focusBuilding(buildingId) {
        const b = this.buildingMgr.getById(buildingId);
        if (!b) return;
        this.selectBuilding(buildingId);
        const def = BUILDINGS[b.typeId];
        if (def.zone === 'indoor' && this.world.viewMode === 'building') {
            this.setViewMode('interior');
        }
        this.cameraCtrl.focusPosition(b.worldX, 1.5, b.worldZ, 11);
    }

    // ---- Camera & View Controls ----
    setViewMode(mode) {
        this.world.setViewMode(mode);
        if (mode === 'building') {
            this.cameraCtrl.setPreset('building', false);
        } else {
            this.cameraCtrl.setPreset('interior', false);
        }
    }

    toggleViewMode() {
        const next = this.world.viewMode === 'interior' ? 'building' : 'interior';
        this.setViewMode(next);
        this.audio.playClick();
        return next;
    }

    setCameraPreset(presetName) {
        const suggestedView = this.cameraCtrl.setPreset(presetName, false);
        this.world.setViewMode(suggestedView);
        this.audio.playClick();
    }

    resetCamera() {
        const view = this.cameraCtrl.reset();
        this.world.setViewMode(view);
        this.audio.playClick();
    }

    toggleThermalView() {
        const next = !this.world.thermalOverlayEnabled;
        this.world.setThermalOverlay(next);
        if (next) {
            this.world.updateThermalOverlay(this.buildingMgr.buildings, this.infrastructure.temperatureC);
        }
        this.audio.playClick();
        return next;
    }

    setSpeed(speed) {
        this.speed = speed;
        this.audio.playClick();
    }

    // ---- Stage Progression Checker ----
    getNextStageStatus() {
        const nextStageObj = GAME_STAGES.find(s => s.stage === this.stage + 1);
        if (!nextStageObj) return null;
        const req = nextStageObj.requirements;
        const srv = this.servers.totals || { rackCount: 0, counts: { total: 0 } };
        const globalCount = Object.keys(this.globalRegions).length;
        const val = Math.max(this.economy.cash, this.economy.companyValuation);

        const checks = [];
        if (req.racks) checks.push({ label: 'Server Racks', current: srv.rackCount, target: req.racks, met: srv.rackCount >= req.racks });
        if (req.servers) checks.push({ label: 'Installed Servers', current: srv.counts.total, target: req.servers, met: srv.counts.total >= req.servers });
        if (req.customers) checks.push({ label: 'Active Customers', current: this.customers.activeContracts.length, target: req.customers, met: this.customers.activeContracts.length >= req.customers });
        if (req.employees) checks.push({ label: 'Hired Employees', current: this.employees.staff.length, target: req.employees, met: this.employees.staff.length >= req.employees });
        if (req.researchCount) checks.push({ label: 'Technologies Researched', current: this.research.unlockedIds.length, target: req.researchCount, met: this.research.unlockedIds.length >= req.researchCount });
        if (req.globalRegions) checks.push({ label: 'Global Regions Built', current: globalCount, target: req.globalRegions, met: globalCount >= req.globalRegions });
        if (req.cashOrValuation) checks.push({ label: 'Company Valuation', current: val, target: req.cashOrValuation, met: val >= req.cashOrValuation, isCurrency: true });

        return {
            nextStage: nextStageObj,
            checks,
            allMet: checks.every(c => c.met)
        };
    }

    _checkStageAdvancement() {
        const status = this.getNextStageStatus();
        if (status && status.allMet) {
            const ns = status.nextStage;
            this.stage = ns.stage;
            if (ns.rewardCash) {
                this.economy.earn(ns.rewardCash, `Stage ${ns.stage} Milestone Grant`);
            }
            this.customers.refreshOffers(false);
            this.audio.playResearchComplete();
            this.notify(`STAGE ${ns.stage} REACHED: ${ns.title}! +$${(ns.rewardCash || 0).toLocaleString()} milestone bonus!`, 'success');
            if (this.onStageUp) this.onStageUp(ns);
        }
    }

    // ---- 3D Viewport Pointer & Raycasting ----
    _updatePointerNdc(ev) {
        const rect = this.world.renderer.domElement.getBoundingClientRect();
        this.pointerNdc.x = ((ev.clientX - rect.left) / rect.width) * 2 - 1;
        this.pointerNdc.y = -((ev.clientY - rect.top) / rect.height) * 2 + 1;
    }

    _bindViewportEvents() {
        const el = this.world.renderer.domElement;

        el.addEventListener('pointerdown', ev => {
            this.audio.init();
            this._pointerDownPos = { x: ev.clientX, y: ev.clientY };
        });

        el.addEventListener('pointermove', ev => {
            this._updatePointerNdc(ev);
            this.raycaster.setFromCamera(this.pointerNdc, this.cameraCtrl.camera);

            if (this.buildingMgr.ghostTypeId) {
                const hit = new THREE.Vector3();
                if (this.raycaster.ray.intersectPlane(this.groundPlane, hit)) {
                    this.buildingMgr.updateGhostFromWorldPoint(hit.x, hit.z, this.unlockedZones);
                }
                this.buildingMgr.setHoveredBuilding(null);
                return;
            }

            // Hover highlight over existing buildings
            const hits = this.raycaster.intersectObjects(this.buildingMgr.group.children, true);
            const hitId = hits.length > 0 ? hits[0].object.userData.buildingId : null;
            if (hitId !== this.hoveredBuildingId) {
                this.hoveredBuildingId = hitId;
                this.buildingMgr.setHoveredBuilding(hitId);
                el.style.cursor = hitId ? 'pointer' : 'grab';
            }
        });

        el.addEventListener('pointerup', ev => {
            // Only treat as click if pointer didn't drag the camera!
            const dist = Math.hypot(ev.clientX - this._pointerDownPos.x, ev.clientY - this._pointerDownPos.y);
            if (dist > 6) return;

            if (ev.button === 2) {
                // Right click cancels build mode
                if (this.buildingMgr.ghostTypeId) {
                    this.cancelPlacementMode();
                }
                return;
            }
            if (ev.button !== 0) return;

            this._updatePointerNdc(ev);
            this.raycaster.setFromCamera(this.pointerNdc, this.cameraCtrl.camera);

            if (this.buildingMgr.ghostTypeId) {
                const hit = new THREE.Vector3();
                if (this.raycaster.ray.intersectPlane(this.groundPlane, hit)) {
                    this.buildingMgr.updateGhostFromWorldPoint(hit.x, hit.z, this.unlockedZones);
                    this.confirmPlacementAtGhost();
                }
                return;
            }

            // Select clicked building
            const hits = this.raycaster.intersectObjects(this.buildingMgr.group.children, true);
            const hitId = hits.length > 0 ? hits[0].object.userData.buildingId : null;
            this.selectBuilding(hitId);
            if (hitId) this.audio.playClick();
        });
    }

    // ---- Main Update & Simulation Tick ----
    stepSimulation(dtDays) {
        // Infrastructure wear from intense heat
        if (this.infrastructure.isCriticalTemp) {
            this.buildingMgr.buildings.forEach(b => {
                if (b.typeId !== 'transformer') {
                    b.health = Math.max(20, b.health - 1.2 * dtDays);
                }
            });
        } else if (this.employees.getBonus('autoRepair') > 0) {
            const fix = this.employees.getBonus('autoRepair') * 0.45 * dtDays;
            this.buildingMgr.buildings.forEach(b => {
                if (b.health < 100) b.health = Math.min(100, b.health + fix);
            });
        }

        const serverTotals = this.servers.update(dtDays, this.infrastructure);
        this.infrastructure.update(dtDays, serverTotals);
        this.employees.update(dtDays);
        this.customers.update(dtDays);
        this.research.update(dtDays);
        this.events.update(dtDays);
        this.economy.update(dtDays, this.day);
        this._checkStageAdvancement();
    }

    update(dt, elapsed) {
        // Advance game simulation when not paused and no blocking event modal open
        if (this.speed > 0 && !this.events.pendingEvent) {
            const dtDays = (dt / GAME_DAY_SECONDS) * this.speed;
            this.day += dtDays;
            this.stepSimulation(dtDays);
        }

        // Update 3D world, camera, building animations
        this.world.update(dt, elapsed);
        this.cameraCtrl.update(dt);
        this.buildingMgr.updateAnimations(dt, elapsed, {
            isOverheating: this.infrastructure.isOverheating,
            gridOutage: this.infrastructure.gridOutage
        });

        // Refresh thermal overlay periodically when active
        if (this.world.thermalOverlayEnabled) {
            this._thermalTimer += dt;
            if (this._thermalTimer >= 1.0) {
                this._thermalTimer = 0;
                this.world.updateThermalOverlay(this.buildingMgr.buildings, this.infrastructure.temperatureC);
            }
        }

        // Auto-save timer
        if (this.settings.autoSaveIntervalSec > 0) {
            this._autoSaveTimer += dt;
            if (this._autoSaveTimer >= this.settings.autoSaveIntervalSec) {
                this._autoSaveTimer = 0;
                this.saveGame(true);
            }
        }

        this.world.render(this.cameraCtrl.camera);
    }

    resize() {
        const { width, height } = this.world.resize();
        this.cameraCtrl.resize(width, height);
    }

    // ---- Settings & Save / Load ----
    updateSettings(partial) {
        this.settings = { ...this.settings, ...partial };
        this.saveMgr.saveSettings(this.settings);
        this.audio.applySettings(this.settings);
        this.world.applyLightingMode(this.settings.lightingMode);
        this.world.setShadowsEnabled(this.settings.shadowsEnabled);
        this.world.setShowGridAlways(this.settings.showGridAlways);
    }

    serializeState() {
        return {
            companyName: this.companyName,
            day: Number(this.day.toFixed(3)),
            stage: this.stage,
            unlockedZones: [...this.unlockedZones],
            globalRegions: this.globalRegions,
            buildingsData: this.buildingMgr.serialize(),
            serversData: this.servers.serialize(),
            infraData: this.infrastructure.serialize(),
            economyData: this.economy.serialize(),
            employeesData: this.employees.serialize(),
            customersData: this.customers.serialize(),
            researchData: this.research.serialize(),
            eventsData: this.events.serialize()
        };
    }

    saveGame(silent = false) {
        const res = this.saveMgr.saveGame(this.serializeState());
        if (!silent) {
            if (res.ok) {
                this.audio.playPurchase();
                this.notify('Game progress saved to LocalStorage.', 'success');
            } else {
                this.notify(`Save failed: ${res.error}`, 'danger');
            }
        }
        return res;
    }

    loadState(state) {
        try {
            this.companyName = state.companyName || 'Apex Cloud Infrastructure';
            this.day = typeof state.day === 'number' ? state.day : 1;
            this.stage = state.stage || 1;
            this.unlockedZones = Array.isArray(state.unlockedZones) && state.unlockedZones.length > 0
                ? state.unlockedZones
                : ['main_hall', 'utility_yard'];
            this.globalRegions = state.globalRegions || {};

            this.buildingMgr.clearAll();
            this.research.deserialize(state.researchData);
            this.world.rebuildFacility(this.unlockedZones, this.research.has('renewable_energy'));

            if (state.buildingsData && Array.isArray(state.buildingsData.buildings)) {
                this.buildingMgr.nextId = state.buildingsData.nextId || 1;
                state.buildingsData.buildings.forEach(b => this.buildingMgr.addBuilding(b, false));
            }
            if (state.serversData) {
                this.servers.nextServerId = state.serversData.nextServerId || 1;
            }
            this.infrastructure.deserialize(state.infraData);
            this.economy.deserialize(state.economyData);
            this.employees.deserialize(state.employeesData);
            this.customers.deserialize(state.customersData);
            this.events.deserialize(state.eventsData);

            this.stepSimulation(0.001);
            if (this.onSelectionChanged) this.onSelectionChanged(null);
            return true;
        } catch (err) {
            console.error('Error hydrating save:', err);
            this.startNewGame(false);
            return false;
        }
    }
}
