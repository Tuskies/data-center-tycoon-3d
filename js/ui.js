// Data Center Tycoon 3D - Complete v2.0 Management Dashboard UI, Canvas Charts, Global Network Map & 3D Inspector

import {
    ACHIEVEMENTS,
    BUILDING_CATEGORIES,
    BUILDINGS,
    CERTIFICATIONS,
    CONTRACT_TERM_OPTIONS,
    EMPLOYEE_ROLES,
    FLOOR_ZONES,
    GAME_BUILD_LABEL,
    GAME_STAGES,
    GAME_VERSION,
    GLOBAL_REGIONS,
    LOAN_PRODUCTS,
    MAX_UPGRADE_LEVEL,
    RACK_FAN_TIERS,
    RESEARCH_TREE,
    SAVE_STORAGE_KEY,
    SERVER_TYPES,
    SLA_TIERS,
    TILE_SIZE
} from './config.js';

function fmtMoney(n) {
    const abs = Math.abs(n);
    const sign = n < 0 ? '-' : '';
    if (abs >= 1_000_000) return `${sign}$${(abs / 1_000_000).toFixed(2)}M`;
    return `${sign}$${Math.round(abs).toLocaleString()}`;
}

export class UIManager {
    constructor(game) {
        this.game = game;
        this.activeTab = 'overview';
        this.drawerOpen = true;
        this.buildCategory = 'all';
        this.selectedRackId = null;
        this._lastPanelRenderTime = 0;

        this._drawerPointerDown = false;
        this._drawerHoverInteractive = false;
        this._inspectorPointerDown = false;

        // DOM References
        this.els = {
            cash: document.getElementById('hud-cash'),
            revSec: document.getElementById('hud-rev-sec'),
            servers: document.getElementById('hud-servers'),
            racks: document.getElementById('hud-racks'),
            power: document.getElementById('hud-power'),
            powerChip: document.getElementById('hud-power-chip'),
            powerBar: document.getElementById('hud-power-bar'),
            temp: document.getElementById('hud-temp'),
            tempChip: document.getElementById('hud-temp-chip'),
            coolRatio: document.getElementById('hud-cool-ratio'),
            uptime: document.getElementById('hud-uptime'),
            customers: document.getElementById('hud-customers'),
            weather: document.getElementById('hud-weather'),
            weatherSub: document.getElementById('hud-weather-sub'),
            weatherChip: document.getElementById('hud-weather-chip'),
            day: document.getElementById('hud-day'),
            stageBtn: document.getElementById('stage-badge-btn'),
            activeEventsBar: document.getElementById('active-events-bar'),
            drawer: document.getElementById('side-drawer'),
            drawerTitle: document.getElementById('drawer-title'),
            drawerBody: document.getElementById('drawer-body'),
            inspector: document.getElementById('inspector-card'),
            placementBanner: document.getElementById('placement-banner'),
            placementModeTag: document.getElementById('placement-mode-tag'),
            placementItemName: document.getElementById('placement-item-name'),
            placementItemMeta: document.getElementById('placement-item-meta'),
            viewModeLabel: document.getElementById('label-view-mode'),
            thermalBtn: document.getElementById('btn-thermal-toggle'),
            cableBtn: document.getElementById('btn-cable-toggle'),
            toasts: document.getElementById('toast-container'),
            modalBackdrop: document.getElementById('modal-backdrop'),
            modalBox: document.getElementById('modal-box')
        };

        this._bindCallbacks();
        this._bindGlobalControls();
        this.renderActivePanel(true);
        this.updateTopTelemetry();
    }

    _bindCallbacks() {
        this.game.onNotify = (msg, tone) => this.showToast(msg, tone);
        this.game.onSelectionChanged = (bldg) => this.renderInspector(bldg);
        this.game.onPlacementModeChanged = (info) => this.renderPlacementBanner(info);
        this.game.onPendingEventChanged = (ev) => this.renderEventModal(ev);
        this.game.onStageUp = (stageObj) => this.showStageMilestoneModal(stageObj);
    }

    _bindGlobalControls() {
        // Navigation Rail
        document.querySelectorAll('.nav-item').forEach(btn => {
            btn.addEventListener('click', () => {
                const tab = btn.dataset.tab;
                this.game.audio.init();
                this.game.audio.playClick();
                if (this.activeTab === tab && this.drawerOpen) {
                    this.setDrawerOpen(false);
                } else {
                    this.openTab(tab);
                }
            });
        });

        document.getElementById('btn-close-drawer').addEventListener('click', () => {
            this.setDrawerOpen(false);
            this.game.audio.playClick();
        });

        this.els.stageBtn.addEventListener('click', () => this.openTab('overview'));
        if (this.els.weatherChip) {
            this.els.weatherChip.style.cursor = 'pointer';
            this.els.weatherChip.addEventListener('click', () => this.openTab('power'));
        }

        // Speed buttons
        document.querySelectorAll('.speed-btn').forEach(btn => {
            btn.addEventListener('click', () => {
                const spd = Number(btn.dataset.speed);
                this.game.setSpeed(spd);
                this._syncSpeedButtons();
            });
        });

        // Quick lighting cycle
        document.getElementById('btn-quick-light').addEventListener('click', () => {
            const modes = ['dusk', 'day', 'night'];
            const idx = (modes.indexOf(this.game.settings.lightingMode) + 1) % modes.length;
            const next = modes[idx];
            this.game.updateSettings({ lightingMode: next, dynamicDayCycle: false });
            this.showToast(`Lighting mode: ${next.toUpperCase()}`, 'info');
            if (this.activeTab === 'settings') this.renderActivePanel(true);
        });

        // Quick save
        document.getElementById('btn-quick-save').addEventListener('click', () => {
            this.game.saveGame(false);
        });

        // Bottom Camera Controls Dock
        document.getElementById('btn-toggle-view').addEventListener('click', () => {
            const mode = this.game.toggleViewMode();
            this._syncCameraDock(mode, this.game.cameraCtrl.activePreset);
        });

        document.querySelectorAll('.cam-preset').forEach(btn => {
            btn.addEventListener('click', () => {
                const preset = btn.dataset.preset;
                this.game.setCameraPreset(preset);
                this._syncCameraDock(this.game.world.viewMode, preset);
            });
        });

        document.getElementById('btn-reset-camera').addEventListener('click', () => {
            this.game.resetCamera();
            this._syncCameraDock(this.game.world.viewMode, 'interior');
        });

        this.els.thermalBtn.addEventListener('click', () => {
            const on = this.game.toggleThermalView();
            this.els.thermalBtn.classList.toggle('active', on);
        });

        if (this.els.cableBtn) {
            this.els.cableBtn.addEventListener('click', () => {
                const on = this.game.toggleCableView();
                this.els.cableBtn.classList.toggle('active', on);
            });
        }

        // Placement banner buttons
        document.getElementById('btn-rotate-ghost').addEventListener('click', () => this.game.rotatePlacement());
        document.getElementById('btn-cancel-ghost').addEventListener('click', () => this.game.cancelPlacementMode());

        // Click-protection guards so periodic refreshes NEVER drop clicks
        this.els.drawerBody.addEventListener('pointerdown', () => { this._drawerPointerDown = true; });
        window.addEventListener('pointerup', () => {
            this._drawerPointerDown = false;
            this._inspectorPointerDown = false;
        });
        this.els.drawerBody.addEventListener('pointermove', ev => {
            this._drawerHoverInteractive = Boolean(ev.target.closest('button, input, select'));
        });
        this.els.drawerBody.addEventListener('pointerleave', () => {
            this._drawerHoverInteractive = false;
        });
        this.els.inspector.addEventListener('pointerdown', () => { this._inspectorPointerDown = true; });

        this.els.drawerBody.addEventListener('click', ev => this._handleDrawerClick(ev));
        this.els.drawerBody.addEventListener('input', ev => this._handleDrawerInput(ev));
        this.els.drawerBody.addEventListener('change', ev => this._handleDrawerChange(ev));
        this.els.inspector.addEventListener('click', ev => this._handleInspectorClick(ev));
    }

    _syncSpeedButtons() {
        document.querySelectorAll('.speed-btn').forEach(b => {
            b.classList.toggle('active', Number(b.dataset.speed) === this.game.speed);
        });
    }

    _syncCameraDock(viewMode, preset) {
        this.els.viewModeLabel.textContent = viewMode === 'building' ? 'Building View' : 'Interior View';
        document.querySelectorAll('.cam-preset').forEach(b => {
            b.classList.toggle('active', b.dataset.preset === preset);
        });
    }

    setDrawerOpen(open) {
        this.drawerOpen = open;
        this.els.drawer.classList.toggle('collapsed', !open);
        document.querySelectorAll('.nav-item').forEach(btn => {
            btn.classList.toggle('active', open && btn.dataset.tab === this.activeTab);
        });
    }

    openTab(tabName) {
        this.activeTab = tabName;
        this.setDrawerOpen(true);
        const titles = {
            overview: 'Operations Overview',
            build: 'Build & Construction',
            servers: 'Servers, Clearance & Blueprints',
            infrastructure: 'Infrastructure & Global Cloud Map',
            power: 'Power, Cooling & Weather',
            employees: 'Employees & 3D Operations Staff',
            customers: 'Customer Contracts & SLA Bidding',
            research: 'Technology Research Tree',
            finances: 'Corporate Finances & Bank Loans',
            empire: 'Certifications, Rivals & Trophies',
            statistics: 'Live Telemetry & Charts',
            settings: 'Settings & Save Management'
        };
        this.els.drawerTitle.textContent = titles[tabName] || 'Dashboard';
        this.renderActivePanel(true);
    }

    showToast(message, tone = 'info') {
        const div = document.createElement('div');
        div.className = `toast tone-${tone}`;
        div.textContent = message;
        this.els.toasts.appendChild(div);
        setTimeout(() => {
            div.style.opacity = '0';
            div.style.transform = 'translateX(14px)';
            div.style.transition = 'opacity 0.25s, transform 0.25s';
            setTimeout(() => div.remove(), 260);
        }, 4200);
    }

    renderPlacementBanner(info) {
        if (!info) {
            this.els.placementBanner.classList.add('hidden');
            return;
        }
        this.els.placementBanner.classList.remove('hidden');
        this.els.placementModeTag.textContent = info.mode === 'move' ? 'RELOCATE' : 'BUILD';
        this.els.placementItemName.textContent = info.name;
        const zoneLabel = info.zone === 'outdoor' ? 'Outdoor Utility Yard' : info.zone === 'any' ? 'Indoor or Outdoor' : 'Indoor Server Hall';
        this.els.placementItemMeta.textContent = info.mode === 'move'
            ? `${zoneLabel} · Click green tiles to place`
            : `${zoneLabel} · ${fmtMoney(info.cost)} · Click 3D floor to place`;
    }

    // ---- Top Telemetry Strip Update ----
    updateTopTelemetry() {
        const econ = this.game.economy;
        const infra = this.game.infrastructure;
        const srv = this.game.servers.totals || { counts: { total: 0 }, rackCount: 0 };
        const stageDef = GAME_STAGES[this.game.stage - 1] || GAME_STAGES[0];
        const weather = this.game.weather ? this.game.weather.getCurrent() : { name: 'Clear & Sunny', tone: 'good' };

        this.els.stageBtn.textContent = `Stage ${this.game.stage} · ${stageDef.title}`;
        this.els.cash.textContent = fmtMoney(econ.cash);
        this.els.cash.className = `metric-value ${econ.cash < 0 ? 'metric-crit' : 'metric-cash'}`;

        const rps = econ.revenuePerSec;
        const netSign = econ.dailyProfit >= 0 ? '+' : '';
        this.els.revSec.textContent = `${fmtMoney(rps)}/s · ${netSign}${fmtMoney(econ.dailyProfit)}/d`;

        this.els.servers.textContent = `${srv.counts.total} srv`;
        this.els.racks.textContent = `${srv.rackCount} racks`;

        const pPct = Math.min(100, Math.round((infra.powerDemandKW / Math.max(1, infra.powerCapacityKW)) * 100));
        this.els.power.textContent = `${infra.powerDemandKW.toFixed(1)} / ${Math.round(infra.powerCapacityKW)} kW`;
        this.els.powerBar.style.width = `${pPct}%`;
        this.els.powerBar.style.background = infra.isPowerOverloaded ? '#ef4444' : pPct > 82 ? '#f59e0b' : '#06b6d4';
        this.els.powerChip.className = `metric-chip ${infra.isPowerOverloaded || infra.blackout ? 'state-crit' : pPct > 84 ? 'state-warn' : ''}`;

        this.els.temp.textContent = `${infra.temperatureC.toFixed(1)}°C`;
        const aisleSub = infra.aisleEfficiencyBonusPct > 0 ? `Aisle +${infra.aisleEfficiencyBonusPct}%` : 'Optimal';
        this.els.coolRatio.textContent = infra.isCriticalTemp ? 'CRITICAL' : infra.isOverheating ? 'Hot Rack!' : aisleSub;
        this.els.tempChip.className = `metric-chip ${infra.isCriticalTemp ? 'state-crit' : infra.isOverheating ? 'state-warn' : ''}`;

        this.els.uptime.textContent = `${infra.uptimePct.toFixed(2)}%`;
        this.els.uptime.className = `metric-value ${infra.uptimePct < 96 ? 'metric-crit' : infra.uptimePct < 98.5 ? 'metric-warn' : 'metric-good'}`;
        this.els.customers.textContent = `${this.game.customers.activeContracts.length} client${this.game.customers.activeContracts.length === 1 ? '' : 's'}`;

        if (this.els.weather) {
            this.els.weather.textContent = weather.name;
            const rank = this.game.progression ? this.game.progression.lastKnownRank : 7;
            this.els.weatherSub.textContent = `Rank #${rank} · PUE ${infra.pue.toFixed(2)}`;
            this.els.weatherChip.className = `metric-chip ${weather.tone === 'crit' ? 'state-crit' : weather.tone === 'warn' ? 'state-warn' : ''}`;
        }

        this.els.day.textContent = `Day ${Math.floor(this.game.day)}`;

        // Active events ribbon
        const effects = this.game.events.activeEffects;
        if (effects.length === 0) {
            if (this.els.activeEventsBar.innerHTML !== '') this.els.activeEventsBar.innerHTML = '';
        } else {
            this.els.activeEventsBar.innerHTML = effects.map(e =>
                `<div class="event-chip tone-${e.tone}">${e.label} · ${e.daysLeft.toFixed(1)}d</div>`
            ).join('');
        }
    }

    // ---- Floating 3D Selection Inspector (with Rack-Level Thermal & Power Diagnostics!) ----
    renderInspector(building) {
        if (!building) {
            this.els.inspector.classList.add('hidden');
            return;
        }
        const def = BUILDINGS[building.typeId];
        const upgCost = this.game.getBuildingUpgradeCost(building);
        const canUpg = building.level < MAX_UPGRADE_LEVEL && this.game.economy.canAfford(upgCost);
        const sellVal = Math.round(def.cost * 0.55 * (1 + (building.level - 1) * 0.3));
        const maxSlots = this.game.servers.getMaxSlotsPerRack();

        let rackExtra = '';
        if (building.typeId === 'server_rack') {
            const dots = building.servers.map(s => `<span class="status-dot ${s.status}" title="${SERVER_TYPES[s.typeId]?.name} (${s.status})"></span>`).join('');
            const localT = typeof building.localTempC === 'number' ? building.localTempC : this.game.infrastructure.temperatureC;
            const tempTone = localT >= 40 ? 'crit' : localT >= 32 ? 'warn' : 'good';
            const reachPct = building.cracReachPct || 0;
            const cracDrop = building.cracCoolingC || 0;
            const fanCount = building.fanCount || 0;
            const fanDrop = building.fanCoolingC || 0;
            const nextFan = this.game.servers.getNextRackFanTier(building);
            const disc = this.game.infrastructure.getHardwareDiscount();
            const fanPrice = nextFan ? Math.round(nextFan.cost * (1 - disc)) : 0;
            const canBuyFan = nextFan && this.game.economy.canAfford(fanPrice);

            rackExtra = `
                <div class="specs-row">
                    <span class="spec-pill ${tempTone}">Rack Temp: ${localT.toFixed(1)}°C</span>
                    <span class="spec-pill ${reachPct > 0 || cracDrop > 0 ? 'info' : 'warn'}">${reachPct > 0 ? `CRAC Reach ${reachPct}% (-${cracDrop.toFixed(1)}°C)` : cracDrop > 0 ? `Liquid (-${cracDrop.toFixed(1)}°C)` : 'No CRAC in Range'}</span>
                    <span class="spec-pill ${fanCount > 0 ? 'good' : ''}">Fans: ${fanCount}/3${fanDrop > 0 ? ` (-${fanDrop.toFixed(1)}°C)` : ''}</span>
                    <span class="spec-pill ${building.inColdAisle ? 'info' : ''}">${building.inColdAisle ? 'Cold-Aisle' : 'Standard Aisle'}</span>
                    <span class="spec-pill">Load: ${(building.rackPowerKW || 0.6).toFixed(1)} kW</span>
                </div>
                <div class="card-row">
                    <span style="color:var(--text-secondary);font-size:11.5px;">Servers (${building.servers.length}/${maxSlots})</span>
                    <div style="display:flex;gap:4px;align-items:center;">${dots || '<span style="color:var(--text-muted);font-size:11px;">Empty Rack</span>'}</div>
                </div>
                ${nextFan
                    ? `<button class="btn btn-primary btn-sm btn-full" data-insp-action="install-fan" data-id="${building.id}" ${canBuyFan ? '' : 'disabled'}>+ Install Fan Tier ${nextFan.tier}: ${nextFan.name} (${fmtMoney(fanPrice)})</button>`
                    : `<span class="spec-pill good" style="text-align:center;">In-Rack Cooling Fans Maxed (3/3 · -11°C)</span>`}
                <div style="display:flex;gap:6px;">
                    <button class="btn btn-cyan btn-sm" style="flex:1;" data-insp-action="manage-rack" data-id="${building.id}">Manage Servers</button>
                    ${building.servers.length > 0 ? `<button class="btn btn-secondary btn-sm" data-insp-action="save-bp" data-id="${building.id}">Save Blueprint</button>` : ''}
                </div>
            `;
        } else if (building.typeId === 'cooling_unit') {
            const reachTiles = (def.coolingRadiusTiles || 9.0) + ((building.level || 1) - 1) * 1.2;
            const racksCooled = this.game.servers.getRacks().filter(r =>
                Math.hypot(r.worldX - building.worldX, r.worldZ - building.worldZ) / TILE_SIZE <= reachTiles
            ).length;
            rackExtra = `
                <div class="specs-row">
                    <span class="spec-pill info">Active Reach: ${reachTiles.toFixed(1)} tiles</span>
                    <span class="spec-pill ${racksCooled > 0 ? 'good' : 'warn'}">Cooling ${racksCooled} Server Rack${racksCooled === 1 ? '' : 's'}</span>
                </div>
            `;
        }

        const repairBtn = building.health < 98
            ? `<button class="btn btn-secondary btn-sm" data-insp-action="repair" data-id="${building.id}">Repair (${Math.round(building.health)}%)</button>`
            : '';

        this.els.inspector.classList.remove('hidden');
        this.els.inspector.innerHTML = `
            <div class="card-row">
                <div>
                    <div class="card-title">${def.name}</div>
                    <div style="font-size:11px;color:var(--accent-sky);">Level ${building.level} / ${MAX_UPGRADE_LEVEL} · Health ${Math.round(building.health)}%</div>
                </div>
                <button class="drawer-close" data-insp-action="close">✕</button>
            </div>
            <div class="specs-row">
                <span class="spec-pill info">${def.capacityLabel}</span>
                <span class="spec-pill">Base: ${(def.powerDraw * (1 + (building.level - 1) * 0.14)).toFixed(1)} kW</span>
                <span class="spec-pill">Maint: ${fmtMoney(def.maintenance * (1 + (building.level - 1) * 0.22))}/d</span>
            </div>
            ${rackExtra}
            <div style="display:flex;gap:6px;flex-wrap:wrap;">
                ${building.level < MAX_UPGRADE_LEVEL
                    ? `<button class="btn btn-primary btn-sm" style="flex:1;" data-insp-action="upgrade" data-id="${building.id}" ${canUpg ? '' : 'disabled'}>Upgrade (${fmtMoney(upgCost)})</button>`
                    : `<span class="spec-pill good" style="flex:1;text-align:center;">Max Level</span>`}
                ${repairBtn}
            </div>
            <div style="display:flex;gap:6px;">
                <button class="btn btn-secondary btn-sm" style="flex:1;" data-insp-action="move" data-id="${building.id}">Move</button>
                <button class="btn btn-secondary btn-sm" style="flex:1;" data-insp-action="focus" data-id="${building.id}">Focus</button>
                <button class="btn btn-danger btn-sm" data-insp-action="sell" data-id="${building.id}">Sell (${fmtMoney(sellVal)})</button>
            </div>
        `;
    }

    _handleInspectorClick(ev) {
        const btn = ev.target.closest('[data-insp-action]');
        if (!btn) return;
        const action = btn.dataset.inspAction;
        const id = btn.dataset.id;

        if (action === 'close') {
            this.game.selectBuilding(null);
        } else if (action === 'manage-rack') {
            this.selectedRackId = id;
            this.openTab('servers');
        } else if (action === 'install-fan') {
            const res = this.game.servers.installRackFan(id);
            this.showToast(res.ok ? `Installed ${res.tier.name} (-${res.tier.localTempDropC}°C local)!` : res.msg, res.ok ? 'success' : 'warning');
            this.renderInspector(this.game.buildingMgr.getById(id));
            this.renderActivePanel(false);
        } else if (action === 'save-bp') {
            const res = this.game.servers.saveRackBlueprint(id);
            this.showToast(res.ok ? `Saved Blueprint: ${res.blueprint.name}` : res.msg, res.ok ? 'success' : 'warning');
            if (this.activeTab === 'servers') this.renderActivePanel(false);
        } else if (action === 'upgrade') {
            const res = this.game.upgradeBuilding(id);
            if (!res.ok) this.showToast(res.msg, 'warning');
            this.renderInspector(this.game.buildingMgr.getById(id));
            this.renderActivePanel(false);
        } else if (action === 'repair') {
            const res = this.game.repairBuilding(id);
            if (!res.ok) this.showToast(res.msg, 'warning');
            this.renderInspector(this.game.buildingMgr.getById(id));
        } else if (action === 'move') {
            this.game.enterMoveMode(id);
        } else if (action === 'focus') {
            this.game.focusBuilding(id);
        } else if (action === 'sell') {
            this.game.sellBuilding(id);
            this.renderActivePanel(false);
        }
    }

    // ---- Periodic UI Refresh Loop ----
    tickUI(nowMs) {
        this.updateTopTelemetry();

        // Keep Global Network Map subsea fiber pulse animating smoothly while Infra tab is open
        if (this.drawerOpen && this.activeTab === 'infrastructure') {
            const mapCanvas = this.els.drawerBody.querySelector('canvas[data-chart="worldmap"]');
            if (mapCanvas) this._drawWorldMap(mapCanvas, nowMs * 0.001);
        }

        if (!this.drawerOpen) return;
        if (this.game.speed === 0) return;
        if (this.activeTab === 'settings' || this.activeTab === 'build') return;
        if (this._drawerPointerDown || this._drawerHoverInteractive) return;

        const throttleMs = 1500;
        if (nowMs - this._lastPanelRenderTime >= throttleMs) {
            this._lastPanelRenderTime = nowMs;
            this.renderActivePanel(false);
            if (this.game.selectedBuildingId && !this._inspectorPointerDown) {
                this.renderInspector(this.game.buildingMgr.getById(this.game.selectedBuildingId));
            }
        }
    }

    renderActivePanel(forceResetScroll = false) {
        const scrollTop = forceResetScroll ? 0 : this.els.drawerBody.scrollTop;
        let html = '';

        switch (this.activeTab) {
            case 'overview': html = this._renderOverview(); break;
            case 'build': html = this._renderBuild(); break;
            case 'servers': html = this._renderServers(); break;
            case 'infrastructure': html = this._renderInfrastructure(); break;
            case 'power': html = this._renderPowerCooling(); break;
            case 'employees': html = this._renderEmployees(); break;
            case 'customers': html = this._renderCustomers(); break;
            case 'research': html = this._renderResearch(); break;
            case 'finances': html = this._renderFinances(); break;
            case 'empire': html = this._renderEmpire(); break;
            case 'statistics': html = this._renderStatistics(); break;
            case 'settings': html = this._renderSettings(); break;
        }

        this.els.drawerBody.innerHTML = html;
        if (!forceResetScroll) this.els.drawerBody.scrollTop = scrollTop;

        this._drawVisibleCharts();
    }

    // =========================================================================
    // 1. OVERVIEW PANEL
    // =========================================================================
    _renderOverview() {
        const econ = this.game.economy;
        const infra = this.game.infrastructure;
        const srv = this.game.servers.totals || { compute: 0, ram: 0, storage: 0, rackCount: 0, counts: { total: 0, operational: 0, warning: 0, critical: 0, offline: 0 } };
        const custSum = this.game.customers.getFinancialSummary();
        const stageDef = GAME_STAGES[this.game.stage - 1];
        const nextStatus = this.game.getNextStageStatus();
        const lb = this.game.progression.getLeaderboard();

        const alerts = [];
        if (infra.blackout) alerts.push(`<div class="spec-pill crit">BLACKOUT: Backup power exhausted!</div>`);
        else if (infra.isPowerOverloaded) alerts.push(`<div class="spec-pill crit">Power Overload: Expand Grid or Transformers</div>`);
        if (infra.isCriticalTemp) alerts.push(`<div class="spec-pill crit">Critical Heat (Peak ${infra.hottestRackTempC.toFixed(1)}°C)</div>`);
        else if (infra.isOverheating) alerts.push(`<div class="spec-pill warn">Warm Rack (${infra.hottestRackTempC.toFixed(1)}°C)</div>`);
        if (srv.counts.critical > 0) alerts.push(`<div class="spec-pill crit">${srv.counts.critical} Critical Servers</div>`);

        const claimableCerts = CERTIFICATIONS.filter(c => !this.game.progression.hasCert(c.id) && this.game.progression.checkCertEligibility(c.id));
        if (claimableCerts.length > 0) {
            alerts.push(`<div class="spec-pill info">Ready to Certify: ${claimableCerts[0].name} (Empire tab)</div>`);
        }

        let progressionHtml = '';
        if (nextStatus) {
            const ns = nextStatus.nextStage;
            progressionHtml = `
                <div class="card">
                    <div class="card-row">
                        <span class="card-title">Next Milestone: Stage ${ns.stage} — ${ns.title}</span>
                        <span class="spec-pill good">+${fmtMoney(ns.rewardCash)}</span>
                    </div>
                    <div class="card-desc">${ns.unlocksText}</div>
                    <div>
                        ${nextStatus.checks.map(c => `
                            <div class="checklist-item ${c.met ? 'met' : 'unmet'}">
                                <span>${c.met ? '✓' : '○'} ${c.label}</span>
                                <span style="font-family:var(--font-mono);">${c.isCurrency ? fmtMoney(c.current) : c.current} / ${c.isCurrency ? fmtMoney(c.target) : c.target}</span>
                            </div>
                        `).join('')}
                    </div>
                </div>
            `;
        } else {
            progressionHtml = `
                <div class="card">
                    <div class="card-title" style="color:var(--status-good);">Stage 5 Achieved — Global Cloud Titan</div>
                    <div class="card-desc">Operate global hubs, claim Tier IV certification, and capture #1 Market Share!</div>
                </div>
            `;
        }

        const startupBanner = srv.counts.total === 0 ? `
            <div class="card" style="border-color:rgba(56,189,248,0.45);background:rgba(14,165,233,0.08);">
                <div class="card-title" style="color:var(--accent-sky);">Getting Started (From Scratch)</div>
                <div class="card-desc">Empty hall + $10,000 seed capital (or grab a Seed Loan in Finance):</div>
                <div class="checklist-item ${srv.rackCount > 0 ? 'met' : 'unmet'}"><span>${srv.rackCount > 0 ? '✓' : '1.'} Open <strong>Build</strong> &amp; place your first Server Rack ($2,800)</span></div>
                <div class="checklist-item ${srv.counts.total > 0 ? 'met' : 'unmet'}"><span>${srv.counts.total > 0 ? '✓' : '2.'} Open <strong>Servers</strong> &amp; install new or Clearance servers</span></div>
                <div class="checklist-item ${this.game.customers.activeContracts.length > 0 ? 'met' : 'unmet'}"><span>${this.game.customers.activeContracts.length > 0 ? '✓' : '3.'} Open <strong>Clients</strong> &amp; sign or negotiate your first SLA!</span></div>
            </div>
        ` : '';

        return `
            ${startupBanner}
            <div class="card">
                <div class="card-row">
                    <div>
                        <div class="card-title">${this.game.companyName}</div>
                        <div class="card-desc">Stage ${this.game.stage}: ${stageDef.title} · Rank #${lb.playerRank} (${lb.playerSharePct}% share)</div>
                    </div>
                    <span class="spec-pill info">${fmtMoney(econ.companyValuation)}</span>
                </div>
                ${alerts.length ? `<div class="specs-row">${alerts.join('')}</div>` : '<div class="spec-pill good" style="align-self:flex-start;">All Facility Systems Nominal</div>'}
            </div>

            <div class="kpi-grid">
                <div class="kpi-card">
                    <div class="label">Daily Profit</div>
                    <div class="val" style="color:${econ.dailyProfit >= 0 ? 'var(--status-good)' : 'var(--status-crit)'};">${econ.dailyProfit >= 0 ? '+' : ''}${fmtMoney(econ.dailyProfit)}</div>
                    <div class="sub">Rev ${fmtMoney(econ.dailyRevenue)} · Exp ${fmtMoney(econ.dailyExpenses)}</div>
                </div>
                <div class="kpi-card">
                    <div class="label">Compute &amp; Aisle</div>
                    <div class="val">${Math.round(srv.compute)} CU</div>
                    <div class="sub">${custSum.utilizationPct}% used · Aisle +${infra.aisleEfficiencyBonusPct}%</div>
                </div>
                <div class="kpi-card">
                    <div class="label">Fleet Health</div>
                    <div class="val">${srv.counts.operational}/${srv.counts.total} OK</div>
                    <div class="sub">${srv.counts.warning} warn · ${srv.counts.critical} crit · ${srv.counts.offline} off</div>
                </div>
                <div class="kpi-card">
                    <div class="label">Credit &amp; Certs</div>
                    <div class="val">${Math.round(econ.creditScore)} ${econ.getCreditGrade().grade}</div>
                    <div class="sub">${this.game.progression.earnedCertIds.length}/${CERTIFICATIONS.length} certs · ${this.game.progression.unlockedAchievements.length}/${ACHIEVEMENTS.length} trophies</div>
                </div>
            </div>

            ${progressionHtml}

            <div class="chart-card">
                <div class="chart-header">
                    <span class="card-title" style="font-size:12px;">Revenue vs Expenses (Daily)</span>
                    <div class="chart-legend">
                        <span class="legend-item"><span class="legend-swatch" style="background:#10b981;"></span>Rev</span>
                        <span class="legend-item"><span class="legend-swatch" style="background:#f59e0b;"></span>Exp</span>
                    </div>
                </div>
                <canvas class="chart-canvas" id="chart-overview-fin" data-chart="finance"></canvas>
            </div>

            <div class="panel-section-title">Quick Actions</div>
            <div style="display:grid;grid-template-columns:1fr 1fr;gap:8px;">
                <button class="btn btn-primary" data-action="goto-tab" data-tab="build">+ Build Equipment</button>
                <button class="btn btn-cyan" data-action="goto-tab" data-tab="servers">Servers &amp; Deals</button>
                <button class="btn btn-secondary" data-action="goto-tab" data-tab="empire">Empire &amp; Certs</button>
                <button class="btn btn-secondary" data-action="trigger-event">Simulate Event</button>
            </div>
        `;
    }

    // =========================================================================
    // 2. BUILD & CONSTRUCTION PANEL
    // =========================================================================
    _renderBuild() {
        const cats = BUILDING_CATEGORIES.map(c =>
            `<button class="filter-pill ${this.buildCategory === c.id ? 'active' : ''}" data-action="build-cat" data-cat="${c.id}">${c.label}</button>`
        ).join('');

        const expansions = Object.values(FLOOR_ZONES).filter(z => !z.unlockedByDefault);
        const expHtml = (this.buildCategory === 'all' || this.buildCategory === 'facility') ? `
            <div class="panel-section-title">Server Room Expansions</div>
            ${expansions.map(z => {
                const owned = this.game.unlockedZones.includes(z.id);
                const stageOk = !z.minStage || this.game.stage >= z.minStage;
                const canAfford = this.game.economy.canAfford(z.cost);
                return `
                    <div class="card">
                        <div class="card-row">
                            <span class="card-title">${z.name}</span>
                            ${owned ? '<span class="spec-pill good">Constructed</span>' : `<span class="spec-pill info">${fmtMoney(z.cost)}</span>`}
                        </div>
                        <div class="card-desc">${z.description}</div>
                        ${!owned ? `<button class="btn btn-cyan btn-sm" data-action="unlock-zone" data-zone="${z.id}" ${stageOk && canAfford ? '' : 'disabled'}>
                            ${!stageOk ? `Requires Stage ${z.minStage}` : `Construct Room (${fmtMoney(z.cost)})`}
                        </button>` : ''}
                    </div>
                `;
            }).join('')}
        ` : '';

        const items = Object.values(BUILDINGS).filter(b => this.buildCategory === 'all' || b.category === this.buildCategory);
        const itemsHtml = items.map(b => {
            const cost = this.game.getBuildingCost(b.id);
            const researchLocked = b.researchReq && !this.game.research.has(b.researchReq);
            const canAfford = this.game.economy.canAfford(cost);
            const zoneBadge = b.zone === 'outdoor' ? 'Outdoor Pad' : b.zone === 'any' ? 'Indoor / Outdoor' : 'Indoor Hall';

            return `
                <div class="card">
                    <div class="card-row">
                        <span class="card-title">${b.name}</span>
                        <span class="spec-pill ${canAfford ? 'good' : 'warn'}">${fmtMoney(cost)}</span>
                    </div>
                    <div class="card-desc">${b.description}</div>
                    <div class="specs-row">
                        <span class="spec-pill info">${b.capacityLabel}</span>
                        <span class="spec-pill">${zoneBadge}</span>
                        <span class="spec-pill">${b.size[0]}×${b.size[1]} tiles</span>
                        ${b.powerDraw > 0 ? `<span class="spec-pill">${b.powerDraw} kW</span>` : ''}
                        <span class="spec-pill">${fmtMoney(b.maintenance)}/d</span>
                    </div>
                    <button class="btn btn-primary btn-sm" data-action="place-building" data-type="${b.id}" ${researchLocked ? 'disabled' : ''}>
                        ${researchLocked ? `Locked: Research ${this.game.research.getName(b.researchReq)}` : `Place in 3D (${fmtMoney(cost)})`}
                    </button>
                </div>
            `;
        }).join('');

        return `
            <div class="filter-bar">${cats}</div>
            <div class="card" style="padding:8px 10px;">
                <div class="card-desc"><strong>Layout Tip:</strong> Face Server Racks front-to-front across a 1–2 tile aisle (use <strong>[R]</strong>) or pair rows near CRAC cooling units for up to <strong>+20% Cold-Aisle Cooling Efficiency</strong>!</div>
            </div>
            ${expHtml}
            <div class="panel-section-title">Equipment &amp; Infrastructure Catalog</div>
            ${itemsHtml}
        `;
    }

    // =========================================================================
    // 3. SERVERS, CLEARANCE MARKET & RACK BLUEPRINTS PANEL
    // =========================================================================
    _renderServers() {
        const racks = this.game.servers.getRacks();
        const maxSlots = this.game.servers.getMaxSlotsPerRack();
        const srvTotals = this.game.servers.totals || { counts: { total: 0, operational: 0, warning: 0, critical: 0, offline: 0 }, compute: 0, ram: 0, storage: 0 };

        if (racks.length === 0) {
            return `
                <div class="card">
                    <div class="card-title">No Server Racks Installed</div>
                    <div class="card-desc">Place at least one 42U Server Rack inside your Server Hall to install retail or discounted refurbished servers.</div>
                    <button class="btn btn-primary" data-action="place-building" data-type="server_rack">Build Server Rack ($2,800)</button>
                </div>
            `;
        }

        if (!this.selectedRackId || !racks.some(r => r.id === this.selectedRackId)) {
            this.selectedRackId = racks[0].id;
        }
        const activeRack = racks.find(r => r.id === this.selectedRackId) || racks[0];
        const rackTemp = typeof activeRack.localTempC === 'number' ? activeRack.localTempC : this.game.infrastructure.temperatureC;
        const tempTone = rackTemp >= 40 ? 'crit' : rackTemp >= 32 ? 'warn' : 'good';

        const rackTabs = racks.map((r, idx) => `
            <button class="filter-pill ${r.id === activeRack.id ? 'active' : ''}" data-action="select-rack" data-id="${r.id}">
                Rack #${idx + 1} (${r.servers.length}/${maxSlots})
            </button>
        `).join('');

        const installedHtml = activeRack.servers.length === 0
            ? `<div class="card-desc" style="padding:6px 0;">This rack is empty. Install new servers, deploy a saved Blueprint, or grab a refurbished Clearance deal below.</div>`
            : activeRack.servers.map((s, idx) => {
                const def = SERVER_TYPES[s.typeId] || SERVER_TYPES.basic;
                const stats = this.game.servers.getServerEffectiveStats(s, activeRack.level);
                const upgCost = this.game.servers.getUpgradeCost(s);
                const ramCost = Math.round(def.price * 0.35 * ((s.ramUpgrades || 0) + 1));
                const stoCost = Math.round(def.price * 0.35 * ((s.storageUpgrades || 0) + 1));

                return `
                    <div class="server-slot-item">
                        <div class="card-row">
                            <div style="display:flex;align-items:center;gap:7px;">
                                <span class="status-dot ${s.status}"></span>
                                <strong style="font-size:12.5px;">Slot ${idx + 1}: ${def.shortName} Lv.${s.level}${s.refurbished ? ' (Refurb)' : ''}</strong>
                            </div>
                            <span class="spec-pill ${s.status === 'operational' ? 'good' : s.status === 'warning' ? 'warn' : s.status === 'critical' ? 'crit' : ''}">${s.status.toUpperCase()} · ${Math.round(s.health)}%</span>
                        </div>
                        <div class="specs-row">
                            <span class="spec-pill info">${Math.round(stats.compute)} CU</span>
                            <span class="spec-pill">${Math.round(stats.ram)} GB</span>
                            <span class="spec-pill">${Math.round(stats.storage)} TB</span>
                            <span class="spec-pill">${stats.power.toFixed(1)} kW</span>
                            <span class="spec-pill good">~${fmtMoney(stats.revenuePotential)}/d</span>
                        </div>
                        <div style="display:flex;gap:5px;flex-wrap:wrap;">
                            ${s.level < MAX_UPGRADE_LEVEL
                                ? `<button class="btn btn-primary btn-sm" data-action="upg-srv" data-rack="${activeRack.id}" data-srv="${s.id}" ${this.game.economy.canAfford(upgCost) ? '' : 'disabled'}>Upgrade (${fmtMoney(upgCost)})</button>`
                                : `<span class="spec-pill good">Max Lv</span>`}
                            ${(s.ramUpgrades || 0) < 3
                                ? `<button class="btn btn-secondary btn-sm" data-action="addon-srv" data-addon="ram" data-rack="${activeRack.id}" data-srv="${s.id}">+RAM (${fmtMoney(ramCost)})</button>` : ''}
                            ${(s.storageUpgrades || 0) < 3
                                ? `<button class="btn btn-secondary btn-sm" data-action="addon-srv" data-addon="storage" data-rack="${activeRack.id}" data-srv="${s.id}">+NVMe (${fmtMoney(stoCost)})</button>` : ''}
                            ${s.health < 95 ? `<button class="btn btn-success btn-sm" data-action="repair-srv" data-rack="${activeRack.id}" data-srv="${s.id}">Repair</button>` : ''}
                            <button class="btn btn-secondary btn-sm" data-action="toggle-srv" data-rack="${activeRack.id}" data-srv="${s.id}">${s.online ? 'Power Off' : 'Power On'}</button>
                            <button class="btn btn-danger btn-sm" data-action="sell-srv" data-rack="${activeRack.id}" data-srv="${s.id}">Sell</button>
                        </div>
                    </div>
                `;
            }).join('');

        // Blueprints section
        const bps = this.game.servers.blueprints || [];
        const bpHtml = bps.length === 0
            ? `<div class="card-desc">No rack templates saved yet. Configure a rack and click <strong>Save Blueprint</strong> to copy-paste loadouts onto future racks in one click!</div>`
            : bps.map(bp => {
                const prev = this.game.servers.getBlueprintDeployPreview(activeRack.id, bp.id);
                const canDeploy = prev.ok && this.game.economy.canAfford(prev.totalCost);
                return `
                    <div class="card-row" style="padding:6px 0;border-bottom:1px solid var(--border-subtle);">
                        <div>
                            <div style="font-weight:600;font-size:12px;">${bp.name}</div>
                            <div style="font-size:10.5px;color:var(--text-secondary);">${bp.slots.length} slots template</div>
                        </div>
                        <div style="display:flex;gap:5px;">
                            <button class="btn btn-cyan btn-sm" data-action="deploy-bp" data-rack="${activeRack.id}" data-bp="${bp.id}" ${canDeploy ? '' : 'disabled'}>
                                ${prev.ok ? `Deploy +${prev.count} (${fmtMoney(prev.totalCost)})` : 'Full'}
                            </button>
                            <button class="btn btn-danger btn-sm" data-action="del-bp" data-bp="${bp.id}">✕</button>
                        </div>
                    </div>
                `;
            }).join('');

        // Used Hardware / Refurbished Clearance Market
        const deals = this.game.servers.clearanceDeals || [];
        const rackFull = activeRack.servers.length >= maxSlots;
        const clearanceHtml = deals.length === 0
            ? `<div class="card-desc">All current clearance lots sold out. Refreshing soon!</div>`
            : deals.map(d => {
                const afford = this.game.economy.canAfford(d.price);
                return `
                    <div class="card-row" style="padding:7px 0;border-bottom:1px solid var(--border-subtle);">
                        <div>
                            <div style="font-weight:650;font-size:12px;">${d.shortName} Lv.${d.level} <span class="spec-pill good">-${d.discountPct}%</span></div>
                            <div style="font-size:10.5px;color:var(--status-warn);">Refurbished · ${d.health}% Health · Retail ${fmtMoney(d.retailPrice)}</div>
                        </div>
                        <button class="btn btn-success btn-sm" data-action="buy-clearance" data-rack="${activeRack.id}" data-deal="${d.id}" ${!rackFull && afford ? '' : 'disabled'}>
                            ${rackFull ? 'Full' : `Buy ${fmtMoney(d.price)}`}
                        </button>
                    </div>
                `;
            }).join('');

        const catalogHtml = Object.values(SERVER_TYPES).map(st => {
            const unlock = this.game.servers.isServerUnlocked(st.id);
            const price = this.game.servers.getServerPrice(st.id);
            const afford = this.game.economy.canAfford(price);

            return `
                <div class="card">
                    <div class="card-row">
                        <span class="card-title">${st.name}</span>
                        <span class="spec-pill ${afford ? 'good' : 'warn'}">${fmtMoney(price)}</span>
                    </div>
                    <div class="card-desc">${st.description}</div>
                    <div class="specs-row">
                        <span class="spec-pill info">${st.compute} CU</span>
                        <span class="spec-pill">${st.ram} GB</span>
                        <span class="spec-pill">${st.storage} TB</span>
                        <span class="spec-pill">${st.power} kW / ${st.heat} kW</span>
                        <span class="spec-pill good">~${fmtMoney(st.baseRevenue)}/d</span>
                    </div>
                    <div style="display:flex;gap:6px;">
                        <button class="btn btn-primary btn-sm" style="flex:1;" data-action="install-srv" data-rack="${activeRack.id}" data-type="${st.id}" ${unlock.ok && !rackFull && afford ? '' : 'disabled'}>
                            ${!unlock.ok ? unlock.reason : rackFull ? 'Rack Full' : `Install 1 (${fmtMoney(price)})`}
                        </button>
                        ${unlock.ok && !rackFull ? `<button class="btn btn-cyan btn-sm" data-action="fill-rack" data-rack="${activeRack.id}" data-type="${st.id}" ${afford ? '' : 'disabled'}>Fill Rack</button>` : ''}
                    </div>
                </div>
            `;
        }).join('');

        const nextFan = this.game.servers.getNextRackFanTier(activeRack);
        const fanDisc = this.game.infrastructure.getHardwareDiscount();
        const fanPrice = nextFan ? Math.round(nextFan.cost * (1 - fanDisc)) : 0;
        const canBuyFan = nextFan && this.game.economy.canAfford(fanPrice);
        const fanCount = activeRack.fanCount || 0;
        const fanDrop = activeRack.fanCoolingC || 0;
        const reachPct = activeRack.cracReachPct || 0;
        const cracDrop = activeRack.cracCoolingC || 0;

        return `
            <div class="card">
                <div class="card-row">
                    <span class="card-title">Fleet Status (${srvTotals.counts.total} Servers)</span>
                    <button class="btn btn-success btn-sm" data-action="repair-all-srv">Repair All</button>
                </div>
                <div class="specs-row">
                    <span class="spec-pill good"><span class="status-dot operational"></span> ${srvTotals.counts.operational} OK</span>
                    <span class="spec-pill warn"><span class="status-dot warning"></span> ${srvTotals.counts.warning} Warn</span>
                    <span class="spec-pill crit"><span class="status-dot critical"></span> ${srvTotals.counts.critical} Crit</span>
                    <span class="spec-pill"><span class="status-dot offline"></span> ${srvTotals.counts.offline} Off</span>
                </div>
            </div>

            <div class="panel-section-title">
                <span>Select Rack (${racks.length})</span>
                <button class="btn btn-secondary btn-sm" data-action="focus-bldg" data-id="${activeRack.id}">Locate in 3D</button>
            </div>
            <div class="filter-bar">${rackTabs}</div>

            <div class="card">
                <div class="card-row">
                    <span class="card-title">Rack Diagnostics (${activeRack.servers.length}/${maxSlots})</span>
                    <span class="spec-pill ${tempTone}">${rackTemp.toFixed(1)}°C</span>
                </div>
                <div class="specs-row">
                    <span class="spec-pill ${reachPct > 0 || cracDrop > 0 ? 'info' : 'warn'}">${reachPct > 0 ? `CRAC Reach ${reachPct}% (-${cracDrop.toFixed(1)}°C)` : cracDrop > 0 ? `Liquid (-${cracDrop.toFixed(1)}°C)` : 'No CRAC in Range'}</span>
                    <span class="spec-pill ${fanCount > 0 ? 'good' : ''}">Rack Fans: ${fanCount}/3${fanDrop > 0 ? ` (-${fanDrop.toFixed(1)}°C)` : ''}</span>
                    <span class="spec-pill ${activeRack.inColdAisle ? 'info' : ''}">${activeRack.inColdAisle ? 'Cold-Aisle' : 'Standard Aisle'}</span>
                    <span class="spec-pill">Power: ${(activeRack.rackPowerKW || 0.6).toFixed(1)} kW</span>
                    <span class="spec-pill">Heat: ${(activeRack.rackHeatKW || 0.4).toFixed(1)} kW</span>
                </div>
                <div class="server-slot-item" style="background:rgba(6,182,212,0.07);border-color:rgba(56,189,248,0.28);">
                    <div class="card-row">
                        <strong style="font-size:12px;">In-Rack Cooling Fans (${fanCount}/3)</strong>
                        <span class="spec-pill ${fanCount > 0 ? 'good' : ''}">${fanCount > 0 ? `-${fanDrop.toFixed(1)}°C Active` : 'None Installed'}</span>
                    </div>
                    <div class="card-desc">${nextFan ? nextFan.desc : 'Maximum triple high-static fan chimney installed (-11.0°C local cooling & +16 kW heat removal).'}</div>
                    ${nextFan
                        ? `<button class="btn btn-cyan btn-sm" data-action="install-rack-fan" data-rack="${activeRack.id}" ${canBuyFan ? '' : 'disabled'}>+ Install ${nextFan.name} (${fmtMoney(fanPrice)})</button>`
                        : ''}
                </div>
                <div style="display:flex;flex-direction:column;gap:6px;">${installedHtml}</div>
            </div>

            <div class="card">
                <div class="card-row">
                    <span class="card-title">Rack Blueprints (${bps.length}/4)</span>
                    <button class="btn btn-secondary btn-sm" data-action="save-bp" data-rack="${activeRack.id}" ${activeRack.servers.length > 0 && bps.length < 4 ? '' : 'disabled'}>Save This Rack</button>
                </div>
                ${bpHtml}
            </div>

            <div class="card">
                <div class="card-row">
                    <span class="card-title">Refurbished Clearance Market</span>
                    <button class="btn btn-secondary btn-sm" data-action="refresh-clearance">Refresh Lots</button>
                </div>
                <div class="card-desc">Discounted used servers (35–48% off) with partial wear. Pair with IT Technicians to repair!</div>
                ${clearanceHtml}
            </div>

            <div class="panel-section-title">Brand-New Server Catalog</div>
            ${catalogHtml}
        `;
    }

    // =========================================================================
    // 4. INFRASTRUCTURE & INTERACTIVE GLOBAL NETWORK MAP PANEL
    // =========================================================================
    _renderInfrastructure() {
        const bldgs = this.game.buildingMgr.buildings;
        const globalTotals = this.game.getGlobalRegionTotals();

        const globalHtml = `
            <div class="chart-card">
                <div class="chart-header">
                    <span class="card-title" style="font-size:12px;">Global Cloud Subsea Network</span>
                    <span class="spec-pill info">${globalTotals.count} / ${GLOBAL_REGIONS.length} Regions Live</span>
                </div>
                <canvas class="chart-canvas" id="chart-worldmap" data-chart="worldmap" style="height:155px;cursor:pointer;"></canvas>
                <div class="card-desc" style="margin-top:6px;">
                    ${this.game.stage < 4
                        ? 'Previewing global cloud backbone. Reach <strong>Stage 4 (Hyperscale)</strong> to construct regional hubs!'
                        : `Active global revenue: <strong>+${fmtMoney(globalTotals.dailyRevenue)}/day</strong> across ${globalTotals.count} international regions.`}
                </div>
            </div>

            ${GLOBAL_REGIONS.map(r => {
                const owned = this.game.globalRegions[r.id];
                const nextCost = owned ? Math.round(r.upgradeBaseCost * Math.pow(1.6, owned.level - 1)) : r.buildCost;
                const mult = owned ? 1 + (owned.level - 1) * 0.65 : 1;
                const locked = this.game.stage < 4;
                return `
                    <div class="card">
                        <div class="card-row">
                            <span class="card-title">${r.name}</span>
                            ${owned ? `<span class="spec-pill good">Tier ${owned.level} Live</span>` : `<span class="spec-pill">${r.region}</span>`}
                        </div>
                        <div class="specs-row">
                            <span class="spec-pill good">+${fmtMoney(r.dailyRevenueBase * mult)}/d</span>
                            <span class="spec-pill info">+${Math.round(r.computeBonus * mult)} CU</span>
                            <span class="spec-pill">+${Math.round(r.bandwidthBonus * mult)} Gbps</span>
                        </div>
                        <button class="btn ${owned ? 'btn-cyan' : 'btn-primary'} btn-sm" data-action="global-region" data-region="${r.id}" ${locked || (owned && owned.level >= 4) ? 'disabled' : ''}>
                            ${locked ? 'Unlocks at Stage 4 (Hyperscale)' : !owned ? `Construct Hub (${fmtMoney(nextCost)})` : owned.level >= 4 ? 'Tier IV Flagship Maxed' : `Upgrade to Tier ${owned.level + 1} (${fmtMoney(nextCost)})`}
                        </button>
                    </div>
                `;
            }).join('')}
        `;

        const invHtml = bldgs.length === 0
            ? `<div class="card"><div class="card-desc">No on-site equipment built yet. Open <strong>Build</strong> to place your first Server Rack!</div></div>`
            : bldgs.map(b => {
                const def = BUILDINGS[b.typeId];
                const upgCost = this.game.getBuildingUpgradeCost(b);
                return `
                    <div class="card">
                        <div class="card-row">
                            <span class="card-title">${def.name} <span style="color:var(--accent-sky);font-size:11px;">Lv.${b.level}</span></span>
                            <span class="spec-pill ${b.health < 60 ? 'crit' : 'good'}">${Math.round(b.health)}% HP</span>
                        </div>
                        <div class="specs-row">
                            <span class="spec-pill">${def.capacityLabel}</span>
                            ${b.typeId === 'server_rack' ? `<span class="spec-pill info">${b.servers.length} srv · ${(b.localTempC || 22).toFixed(1)}°C</span>` : ''}
                        </div>
                        <div style="display:flex;gap:6px;">
                            <button class="btn btn-secondary btn-sm" data-action="focus-bldg" data-id="${b.id}">Focus 3D</button>
                            ${b.level < MAX_UPGRADE_LEVEL
                                ? `<button class="btn btn-primary btn-sm" data-action="upg-bldg" data-id="${b.id}" ${this.game.economy.canAfford(upgCost) ? '' : 'disabled'}>Upgrade (${fmtMoney(upgCost)})</button>`
                                : ''}
                            <button class="btn btn-secondary btn-sm" data-action="move-bldg" data-id="${b.id}">Move</button>
                            <button class="btn btn-danger btn-sm" data-action="sell-bldg" data-id="${b.id}">Sell</button>
                        </div>
                    </div>
                `;
            }).join('');

        return `
            <div class="kpi-grid">
                <div class="kpi-card">
                    <div class="label">Network Fabric</div>
                    <div class="val">${this.game.infrastructure.networkGbps} Gbps</div>
                    <div class="sub">Switches + Edge Routers</div>
                </div>
                <div class="kpi-card">
                    <div class="label">Security Rating</div>
                    <div class="val">${this.game.infrastructure.securityRating}/100</div>
                    <div class="sub">Physical &amp; Cyber Defense</div>
                </div>
            </div>
            ${globalHtml}
            <div class="panel-section-title">On-Site Equipment Inventory (${bldgs.length})</div>
            ${invHtml}
        `;
    }

    // =========================================================================
    // 5. POWER, COOLING, COLD AISLES & WEATHER PANEL
    // =========================================================================
    _renderPowerCooling() {
        const infra = this.game.infrastructure;
        const gridTier = infra.getCurrentGridTier();
        const nextTier = infra.getNextGridTier();
        const weather = this.game.weather.getCurrent();
        const nextWeather = this.game.weather.getNext();

        const pRatio = Math.min(100, Math.round((infra.powerDemandKW / Math.max(1, infra.powerCapacityKW)) * 100));
        const cRatio = Math.min(100, Math.round((infra.heatGenKW / Math.max(1, infra.coolingCapKW)) * 100));
        const backupTotal = infra.backupPowerKW + infra.upsBufferKW;

        return `
            <div class="card">
                <div class="card-row">
                    <span class="card-title">Outdoor Weather: ${weather.name}</span>
                    <span class="spec-pill ${weather.tone}">${weather.ambientOffsetC >= 0 ? '+' : ''}${weather.ambientOffsetC}°C Ambient</span>
                </div>
                <div class="card-desc">${weather.effectText}</div>
                <div class="specs-row">
                    <span class="spec-pill">Solar Mult: ${Math.round(weather.solarMult * 100)}%</span>
                    <span class="spec-pill">Forecast: ${nextWeather.name} in ${this.game.weather.daysUntilChange.toFixed(1)}d</span>
                </div>
            </div>

            <div class="card">
                <div class="card-row">
                    <span class="card-title">Electrical Grid &amp; PUE</span>
                    <span class="spec-pill ${infra.isPowerOverloaded ? 'crit' : pRatio > 80 ? 'warn' : 'good'}">${pRatio}% Load · PUE ${infra.pue.toFixed(2)}</span>
                </div>
                <div class="progress-track"><div class="progress-fill ${infra.isPowerOverloaded ? 'crit' : pRatio > 80 ? 'warn' : ''}" style="width:${pRatio}%"></div></div>
                <div class="specs-row">
                    <span class="spec-pill info">Demand: ${infra.powerDemandKW.toFixed(1)} kW</span>
                    <span class="spec-pill good">Capacity: ${Math.round(infra.powerCapacityKW)} kW</span>
                    <span class="spec-pill">Savings: -${Math.round(infra.getElectricityDiscount() * 100)}%</span>
                </div>
                <div class="card-desc">Utility Contract: <strong>${gridTier.label}</strong> (${fmtMoney(gridTier.dailyLease)}/d lease)</div>
                ${nextTier ? `
                    <button class="btn btn-primary btn-sm" data-action="upg-grid" ${this.game.economy.canAfford(nextTier.upgradeCost) ? '' : 'disabled'}>
                        Upgrade Grid → ${nextTier.label} (${fmtMoney(nextTier.upgradeCost)})
                    </button>
                ` : '<span class="spec-pill good">Max Utility Grid Feed</span>'}
            </div>

            <div class="card">
                <div class="card-row">
                    <span class="card-title">Backup Generators &amp; UPS</span>
                    <span class="spec-pill ${infra.gridOutage ? 'crit' : 'good'}">${infra.gridOutage ? 'ON BACKUP POWER' : `Battery ${Math.round(infra.batteryChargePct)}%`}</span>
                </div>
                <div class="specs-row">
                    <span class="spec-pill">Generators: ${Math.round(infra.backupPowerKW)} kW</span>
                    <span class="spec-pill">UPS/Bat: ${Math.round(infra.upsBufferKW)} kW</span>
                    <span class="spec-pill ${backupTotal >= infra.powerDemandKW ? 'good' : 'warn'}">Coverage: ${Math.min(100, Math.round((backupTotal / Math.max(1, infra.powerDemandKW)) * 100))}%</span>
                </div>
                <div style="display:flex;gap:6px;">
                    <button class="btn btn-secondary btn-sm" style="flex:1;" data-action="place-building" data-type="transformer">+ Transformer</button>
                    <button class="btn btn-secondary btn-sm" style="flex:1;" data-action="place-building" data-type="generator">+ Generator</button>
                    <button class="btn btn-secondary btn-sm" style="flex:1;" data-action="place-building" data-type="ups_system">+ UPS</button>
                </div>
            </div>

            <div class="card">
                <div class="card-row">
                    <span class="card-title">Thermal, CRAC Reach &amp; Cold Aisles</span>
                    <span class="spec-pill ${infra.isCriticalTemp ? 'crit' : infra.isOverheating ? 'warn' : 'good'}">Hall ${infra.temperatureC.toFixed(1)}°C · Peak ${infra.hottestRackTempC.toFixed(1)}°C</span>
                </div>
                <div class="progress-track"><div class="progress-fill ${cRatio > 95 ? 'crit' : cRatio > 78 ? 'warn' : 'good'}" style="width:${cRatio}%"></div></div>
                <div class="specs-row">
                    <span class="spec-pill warn">Heat: ${infra.heatGenKW.toFixed(1)} kW</span>
                    <span class="spec-pill info">Cooling: ${infra.coolingCapKW.toFixed(1)} kW</span>
                    <span class="spec-pill ${infra.aisleEfficiencyBonusPct > 0 ? 'good' : ''}">Cold-Aisle: +${infra.aisleEfficiencyBonusPct}%</span>
                    <span class="spec-pill info">CRAC Coverage: ${this.game.servers.getRacks().filter(r => (r.cracReachPct || 0) > 0 || (r.cracCoolingC || 0) > 0).length}/${this.game.servers.getRacks().length} racks</span>
                </div>
                <div class="card-desc">Each <strong>CRAC Unit</strong> actively chills air across a <strong>9-tile reach</strong> (+1.2 tiles/Lv). For heavy racks, install <strong>In-Rack Cooling Fans</strong> (up to -11°C) in the <strong>Servers</strong> tab or 3D Inspector!</div>
                <div style="display:flex;gap:6px;flex-wrap:wrap;">
                    <button class="btn btn-cyan btn-sm" style="flex:1;" data-action="place-building" data-type="cooling_unit">+ CRAC Unit</button>
                    <button class="btn btn-secondary btn-sm" data-action="toggle-thermal">${this.game.world.thermalOverlayEnabled ? 'Hide' : 'Show'} Thermal</button>
                    <button class="btn btn-secondary btn-sm" data-action="toggle-cables">${this.game.world.cableOverlayEnabled ? 'Hide' : 'Show'} Cables</button>
                </div>
            </div>

            <div class="chart-card">
                <div class="chart-header">
                    <span class="card-title" style="font-size:12px;">Power Load vs Capacity (kW)</span>
                    <div class="chart-legend">
                        <span class="legend-item"><span class="legend-swatch" style="background:#38bdf8;"></span>Load</span>
                        <span class="legend-item"><span class="legend-swatch" style="background:#64748b;"></span>Cap</span>
                    </div>
                </div>
                <canvas class="chart-canvas" id="chart-power-tab" data-chart="power"></canvas>
            </div>
        `;
    }

    // =========================================================================
    // 6. EMPLOYEES PANEL
    // =========================================================================
    _renderEmployees() {
        const empMgr = this.game.employees;
        const maxDesks = this.game.infrastructure.staffCapacity;
        const bonuses = empMgr.getSummaryBonuses();

        const rosterHtml = empMgr.staff.length === 0
            ? `<div class="card"><div class="card-desc">No staff hired yet. Every specialist you hire visibly walks your 3D data hall, patrols equipment, and repairs degraded server racks automatically!</div></div>`
            : empMgr.staff.map(e => {
                const role = EMPLOYEE_ROLES[e.roleId];
                const trainCost = empMgr.getTrainCost(e);
                return `
                    <div class="card">
                        <div class="card-row">
                            <div>
                                <div class="card-title">${e.name} <span style="color:var(--accent-sky);font-size:11px;">Lv.${e.level}</span></div>
                                <div style="font-size:11px;color:var(--text-secondary);">${role.name} · ${e.productivity}% Productivity</div>
                            </div>
                            <span class="spec-pill warn">${fmtMoney(e.dailySalary)}/d</span>
                        </div>
                        <div style="display:flex;gap:6px;">
                            ${e.level < 5
                                ? `<button class="btn btn-primary btn-sm" style="flex:1;" data-action="train-emp" data-id="${e.id}" ${this.game.economy.canAfford(trainCost) ? '' : 'disabled'}>Train Lv.${e.level + 1} (${fmtMoney(trainCost)})</button>`
                                : `<span class="spec-pill good" style="flex:1;text-align:center;">Senior Principal</span>`}
                            <button class="btn btn-danger btn-sm" data-action="fire-emp" data-id="${e.id}">Dismiss</button>
                        </div>
                    </div>
                `;
            }).join('');

        const candHtml = empMgr.candidates.map(c => {
            const role = EMPLOYEE_ROLES[c.roleId];
            const canHire = empMgr.staff.length < maxDesks && this.game.economy.canAfford(c.hireCost);
            return `
                <div class="card">
                    <div class="card-row">
                        <div>
                            <div class="card-title">${c.name}</div>
                            <div style="font-size:11.5px;color:var(--accent-sky);">${role.name}</div>
                        </div>
                        <span class="spec-pill good">${c.productivity}% Rating</span>
                    </div>
                    <div class="card-desc">${role.effectLabel}</div>
                    <div class="specs-row">
                        <span class="spec-pill">Hire: ${fmtMoney(c.hireCost)}</span>
                        <span class="spec-pill">Salary: ${fmtMoney(c.dailySalary)}/d</span>
                    </div>
                    <button class="btn btn-primary btn-sm" data-action="hire-emp" data-id="${c.id}" ${canHire ? '' : 'disabled'}>
                        ${empMgr.staff.length >= maxDesks ? 'Need Operations Office Desk' : `Hire Specialist (${fmtMoney(c.hireCost)})`}
                    </button>
                </div>
            `;
        }).join('');

        return `
            <div class="card">
                <div class="card-row">
                    <span class="card-title">Workforce &amp; 3D Staff On Floor</span>
                    <span class="spec-pill ${empMgr.staff.length >= maxDesks ? 'warn' : 'info'}">${empMgr.staff.length} / ${maxDesks} Desks</span>
                </div>
                <div class="specs-row">
                    <span class="spec-pill">Payroll: ${fmtMoney(empMgr.getDailyPayroll())}/d</span>
                    <span class="spec-pill good">Team Boost: ${bonuses.teamProductivityPct}%</span>
                    <span class="spec-pill info">Cool +${Math.round(bonuses.coolingBoost * 100)}%</span>
                    <span class="spec-pill info">Power -${Math.round(bonuses.powerSave * 100)}%</span>
                    <span class="spec-pill info">Auto-Repair ${bonuses.autoRepair.toFixed(1)}/d</span>
                </div>
                ${empMgr.staff.length >= maxDesks ? `<button class="btn btn-cyan btn-sm" data-action="place-building" data-type="office">+ Build Operations Office (+5 Desks)</button>` : ''}
            </div>

            <div class="panel-section-title">Active Roster (${empMgr.staff.length})</div>
            ${rosterHtml}

            <div class="panel-section-title">
                <span>Available Candidates</span>
                <button class="btn btn-secondary btn-sm" data-action="refresh-cands">Refresh Pool</button>
            </div>
            ${candHtml}
        `;
    }

    // =========================================================================
    // 7. CUSTOMERS & DYNAMIC SLA NEGOTIATION PANEL
    // =========================================================================
    _renderCustomers() {
        const custMgr = this.game.customers;
        const srv = this.game.servers.totals || { compute: 0, ram: 0, storage: 0 };
        const infra = this.game.infrastructure;
        const alloc = custMgr.getAllocatedResources();

        const freeComp = Math.max(0, Math.round(srv.compute - alloc.compute));
        const freeRam = Math.max(0, Math.round(srv.ram - alloc.ram));
        const freeSto = Math.max(0, Math.round(srv.storage - alloc.storage));
        const freeBw = Math.max(0, Math.round(infra.networkGbps - alloc.bandwidth));
        const certBonusPct = Math.round(this.game.progression.getContractPayoutBonus() * 100);

        const activeHtml = custMgr.activeContracts.length === 0
            ? `<div class="card"><div class="card-desc">No active SLA contracts yet. Sign or negotiate custom SLA terms on an offer below!</div></div>`
            : custMgr.activeContracts.map(c => `
                <div class="card">
                    <div class="card-row">
                        <div>
                            <div class="card-title">${c.companyName}</div>
                            <div style="font-size:11px;color:var(--text-secondary);">${c.categoryName} · ${c.slaLabel || 'Standard SLA'} · ${Math.ceil(c.daysRemaining)}d left</div>
                        </div>
                        <span class="spec-pill ${c.slaMet ? 'good' : 'crit'}">${c.slaMet ? 'SLA Met' : 'SLA Breach'}</span>
                    </div>
                    <div class="specs-row">
                        <span class="spec-pill good">${fmtMoney(c.dailyPayment)}/d</span>
                        <span class="spec-pill">Sat: ${Math.round(c.satisfaction)}%</span>
                        <span class="spec-pill">Min ${c.minUptime}%</span>
                        <span class="spec-pill">${c.reqCompute} CU</span>
                        <span class="spec-pill">${c.reqRam} GB</span>
                        <span class="spec-pill">${c.reqStorage} TB</span>
                    </div>
                    <div class="progress-track"><div class="progress-fill ${c.satisfaction < 50 ? 'crit' : c.satisfaction < 75 ? 'warn' : 'good'}" style="width:${Math.round(c.satisfaction)}%"></div></div>
                    <button class="btn btn-danger btn-sm" style="align-self:flex-end;" data-action="cancel-contract" data-id="${c.id}">Terminate</button>
                </div>
            `).join('');

        const offersHtml = custMgr.availableOffers.map(o => {
            const check = custMgr.checkOfferEligibility(o);
            return `
                <div class="card">
                    <div class="card-row">
                        <div>
                            <div class="card-title">${o.companyName}</div>
                            <div style="font-size:11px;color:var(--accent-sky);">${o.categoryName} · ${o.durationDays}d base term</div>
                        </div>
                        <span class="spec-pill good">${fmtMoney(o.dailyPayment)}/d</span>
                    </div>
                    <div class="specs-row">
                        <span class="spec-pill info">Bonus: +${fmtMoney(o.signingBonus)}</span>
                        <span class="spec-pill">${o.reqCompute} CU</span>
                        <span class="spec-pill">${o.reqRam} GB</span>
                        <span class="spec-pill">${o.reqStorage} TB</span>
                        <span class="spec-pill">${o.reqBandwidth} Gbps</span>
                        <span class="spec-pill">Min ${o.minUptime}%</span>
                        ${o.minSecurity > 0 ? `<span class="spec-pill">Sec ${o.minSecurity}+</span>` : ''}
                    </div>
                    ${!check.canSign ? `<div style="font-size:11px;color:var(--status-warn);">Missing: ${check.missing.join(' · ')}</div>` : ''}
                    <div style="display:flex;gap:6px;">
                        <button class="btn btn-success btn-sm" style="flex:1;" data-action="sign-contract" data-id="${o.id}" ${check.canSign ? '' : 'disabled'}>
                            ${check.canSign ? `Quick Sign (+${fmtMoney(o.signingBonus)})` : 'Need Capacity'}
                        </button>
                        <button class="btn btn-cyan btn-sm" data-action="negotiate-offer" data-id="${o.id}" ${check.canSign ? '' : 'disabled'}>Negotiate SLA</button>
                    </div>
                </div>
            `;
        }).join('');

        return `
            <div class="card">
                <div class="card-row">
                    <span class="card-title">Free Capacity for New Contracts</span>
                    ${certBonusPct > 0 ? `<span class="spec-pill good">+${certBonusPct}% Cert Bonus</span>` : ''}
                </div>
                <div class="specs-row">
                    <span class="spec-pill info">${freeComp} CU Free</span>
                    <span class="spec-pill info">${freeRam} GB RAM</span>
                    <span class="spec-pill info">${freeSto} TB</span>
                    <span class="spec-pill info">${freeBw} Gbps</span>
                    <span class="spec-pill">Sec ${infra.securityRating}/100</span>
                </div>
            </div>

            <div class="panel-section-title">Active Contracts (${custMgr.activeContracts.length})</div>
            ${activeHtml}

            <div class="panel-section-title">
                <span>Contract Marketplace</span>
                <button class="btn btn-secondary btn-sm" data-action="refresh-offers">Refresh Offers</button>
            </div>
            ${offersHtml}
        `;
    }

    // =========================================================================
    // 8. RESEARCH TREE PANEL
    // =========================================================================
    _renderResearch() {
        const resMgr = this.game.research;
        let activeBanner = '';
        if (resMgr.activeResearch) {
            const def = resMgr.getDef(resMgr.activeResearch.id);
            const pct = resMgr.getProgressPct();
            activeBanner = `
                <div class="card">
                    <div class="card-row">
                        <span class="card-title">Active R&amp;D: ${def.name}</span>
                        <span class="spec-pill info">${pct}%</span>
                    </div>
                    <div class="progress-track"><div class="progress-fill" style="width:${pct}%"></div></div>
                    <div class="card-desc">${def.effectText}</div>
                </div>
            `;
        }

        const nodesHtml = RESEARCH_TREE.map(t => {
            const unlocked = resMgr.has(t.id);
            const inProg = resMgr.activeResearch && resMgr.activeResearch.id === t.id;
            const check = resMgr.canStart(t.id);
            const effCost = resMgr.getEffectiveCost(t);

            return `
                <div class="card">
                    <div class="card-row">
                        <div>
                            <div class="card-title">${t.name}</div>
                            <div style="font-size:11px;color:var(--accent-sky);">${t.category} · ${t.durationDays} days</div>
                        </div>
                        ${unlocked
                            ? '<span class="spec-pill good">Unlocked</span>'
                            : inProg
                                ? `<span class="spec-pill info">Researching ${resMgr.getProgressPct()}%</span>`
                                : `<span class="spec-pill">${fmtMoney(effCost)}</span>`}
                    </div>
                    <div class="card-desc">${t.effectText}</div>
                    ${t.prereqs.length > 0 && !unlocked ? `<div style="font-size:11px;color:var(--text-muted);">Prereq: ${t.prereqs.map(p => resMgr.getName(p)).join(', ')}</div>` : ''}
                    ${!unlocked && !inProg ? `
                        <button class="btn btn-primary btn-sm" data-action="start-research" data-id="${t.id}" ${check.ok ? '' : 'disabled'}>
                            ${check.ok ? `Start Research (${fmtMoney(effCost)})` : check.reason}
                        </button>
                    ` : ''}
                </div>
            `;
        }).join('');

        return `
            <div class="card">
                <div class="card-row">
                    <span class="card-title">R&amp;D Progress</span>
                    <span class="spec-pill good">${resMgr.unlockedIds.length} / ${RESEARCH_TREE.length} Unlocked</span>
                </div>
                <div class="card-desc">Hiring more staff accelerates research completion speed automatically.</div>
            </div>
            ${activeBanner}
            ${nodesHtml}
        `;
    }

    // =========================================================================
    // 9. FINANCES, CORPORATE CREDIT RATING & BANK LOANS PANEL
    // =========================================================================
    _renderFinances() {
        const econ = this.game.economy;
        const cg = econ.getCreditGrade();

        const activeLoansHtml = econ.activeLoans.length === 0
            ? `<div class="card-desc">Zero corporate debt. Use startup loans strategically to accelerate rack expansion or save interest by paying off early!</div>`
            : econ.activeLoans.map(l => {
                const payoffCost = Math.max(100, Math.round(l.remainingPrincipal));
                const canPay = econ.canAfford(payoffCost);
                return `
                    <div class="server-slot-item">
                        <div class="card-row">
                            <strong style="font-size:12px;">${l.name} (${l.interestPct}%)</strong>
                            <span class="spec-pill warn">${Math.ceil(l.daysRemaining)}d left</span>
                        </div>
                        <div class="specs-row">
                            <span class="spec-pill">Payment: ${fmtMoney(l.dailyPayment)}/d</span>
                            <span class="spec-pill">Bal: ${fmtMoney(l.remainingTotal)}</span>
                        </div>
                        <button class="btn btn-success btn-sm" data-action="payoff-loan" data-id="${l.id}" ${canPay ? '' : 'disabled'}>
                            Pay Off Principal Early (${fmtMoney(payoffCost)}) · +25 Credit
                        </button>
                    </div>
                `;
            }).join('');

        const loanOffersHtml = LOAN_PRODUCTS.map(p => {
            const check = econ.canTakeLoan(p.id);
            const rateDisc = econ.creditScore >= 720 ? 0.78 : econ.creditScore >= 650 ? 0.88 : 1.0;
            const effRate = Number((p.interestPct * rateDisc).toFixed(1));
            const estDaily = Math.round((p.principal * (1 + effRate / 100)) / p.termDays);
            return `
                <div class="card">
                    <div class="card-row">
                        <span class="card-title">${p.name}</span>
                        <span class="spec-pill good">+${fmtMoney(p.principal)}</span>
                    </div>
                    <div class="card-desc">${p.description}</div>
                    <div class="specs-row">
                        <span class="spec-pill info">${effRate}% Interest</span>
                        <span class="spec-pill">${p.termDays} Days</span>
                        <span class="spec-pill warn">${fmtMoney(estDaily)}/day</span>
                    </div>
                    <button class="btn btn-primary btn-sm" data-action="take-loan" data-id="${p.id}" ${check.ok ? '' : 'disabled'}>
                        ${check.ok ? `Borrow ${fmtMoney(p.principal)}` : check.reason}
                    </button>
                </div>
            `;
        }).join('');

        return `
            <div class="kpi-grid">
                <div class="kpi-card">
                    <div class="label">Total Cash</div>
                    <div class="val" style="color:${econ.cash >= 0 ? 'var(--status-good)' : 'var(--status-crit)'};">${fmtMoney(econ.cash)}</div>
                    <div class="sub">Liquid Balance</div>
                </div>
                <div class="kpi-card">
                    <div class="label">Company Valuation</div>
                    <div class="val" style="color:var(--accent-sky);">${fmtMoney(econ.companyValuation)}</div>
                    <div class="sub">Debt ${fmtMoney(econ.getTotalDebtRemaining())}</div>
                </div>
                <div class="kpi-card">
                    <div class="label">Credit Score</div>
                    <div class="val">${Math.round(econ.creditScore)} <span class="spec-pill ${cg.tone}">${cg.grade}</span></div>
                    <div class="sub">${econ.loansPaidOff} loans repaid</div>
                </div>
                <div class="kpi-card">
                    <div class="label">Monthly Run Rate</div>
                    <div class="val" style="color:${econ.monthlyProfit >= 0 ? 'var(--status-good)' : 'var(--status-crit)'};">${econ.monthlyProfit >= 0 ? '+' : ''}${fmtMoney(econ.monthlyProfit)}</div>
                    <div class="sub">30-Day Projection</div>
                </div>
            </div>

            <div class="card">
                <div class="card-title">Daily Income &amp; Expense Breakdown</div>
                <div class="ledger-row"><span>Customer SLA Contracts</span><span class="amt" style="color:var(--status-good);">+${fmtMoney(econ.dailyContractRevenue)}</span></div>
                <div class="ledger-row"><span>Elastic Spot Cloud Compute</span><span class="amt" style="color:var(--status-good);">+${fmtMoney(econ.dailySpotRevenue)}</span></div>
                <div class="ledger-row"><span>Global Regional Facilities</span><span class="amt" style="color:var(--status-good);">+${fmtMoney(econ.dailyGlobalRevenue)}</span></div>
                <div class="ledger-row total"><span>Total Daily Revenue</span><span class="amt" style="color:var(--status-good);">+${fmtMoney(econ.dailyRevenue)}</span></div>

                <div class="ledger-row" style="margin-top:6px;"><span>Electricity Consumption</span><span class="amt" style="color:var(--status-warn);">-${fmtMoney(econ.dailyElectricityCost)}</span></div>
                <div class="ledger-row"><span>Equipment &amp; Hall Maintenance</span><span class="amt" style="color:var(--status-warn);">-${fmtMoney(econ.dailyMaintenanceCost)}</span></div>
                <div class="ledger-row"><span>Employee Salaries</span><span class="amt" style="color:var(--status-warn);">-${fmtMoney(econ.dailySalariesCost)}</span></div>
                <div class="ledger-row"><span>Utility Grid Feed Lease</span><span class="amt" style="color:var(--status-warn);">-${fmtMoney(econ.dailyGridLeaseCost)}</span></div>
                ${econ.dailyLoanPayment > 0 ? `<div class="ledger-row"><span>Bank Loan Repayments</span><span class="amt" style="color:var(--status-crit);">-${fmtMoney(econ.dailyLoanPayment)}</span></div>` : ''}
                ${econ.dailyGlobalExpense > 0 ? `<div class="ledger-row"><span>Global Region Operations</span><span class="amt" style="color:var(--status-warn);">-${fmtMoney(econ.dailyGlobalExpense)}</span></div>` : ''}
                <div class="ledger-row total"><span>Total Daily Expenses</span><span class="amt" style="color:var(--status-crit);">-${fmtMoney(econ.dailyExpenses)}</span></div>
            </div>

            <div class="card">
                <div class="card-row">
                    <span class="card-title">Active Loans (${econ.activeLoans.length}/2)</span>
                    <span class="spec-pill">Debt: ${fmtMoney(econ.getTotalDebtRemaining())}</span>
                </div>
                ${activeLoansHtml}
            </div>

            <div class="panel-section-title">Corporate Credit Lines</div>
            ${loanOffersHtml}

            <div class="chart-card">
                <div class="chart-header">
                    <span class="card-title" style="font-size:12px;">Cash Balance Trajectory</span>
                </div>
                <canvas class="chart-canvas" id="chart-fin-cash" data-chart="cash"></canvas>
            </div>
        `;
    }

    // =========================================================================
    // 10. EMPIRE PANEL (CERTIFICATIONS, RIVAL LEADERBOARD & ACHIEVEMENTS)
    // =========================================================================
    _renderEmpire() {
        const prog = this.game.progression;
        const lb = prog.getLeaderboard();

        const leaderboardHtml = lb.entries.map(e => `
            <div style="display:flex;flex-direction:column;gap:3px;padding:6px 8px;border-radius:6px;background:${e.isPlayer ? 'rgba(14,165,233,0.16)' : 'rgba(10,17,30,0.45)'};border:1px solid ${e.isPlayer ? 'rgba(56,189,248,0.5)' : 'var(--border-subtle)'};">
                <div class="card-row">
                    <span style="font-weight:${e.isPlayer ? '700' : '600'};font-size:12px;color:${e.isPlayer ? 'var(--accent-sky)' : 'var(--text-primary)'};">#${e.rank} ${e.name}</span>
                    <span style="font-family:var(--font-mono);font-size:11.5px;color:${e.isPlayer ? '#34d399' : 'var(--text-secondary)'};">${e.sharePct}% share</span>
                </div>
                <div class="progress-track" style="height:4px;">
                    <div class="progress-fill ${e.isPlayer ? 'good' : ''}" style="width:${Math.max(2, Math.min(100, e.sharePct * 1.4))}%"></div>
                </div>
            </div>
        `).join('');

        const certsHtml = CERTIFICATIONS.map(c => {
            const owned = prog.hasCert(c.id);
            const eligible = !owned && prog.checkCertEligibility(c.id);
            return `
                <div class="card">
                    <div class="card-row">
                        <span class="card-title">${c.name}</span>
                        <span class="spec-pill ${owned ? 'good' : eligible ? 'info' : ''}">${owned ? 'CERTIFIED' : c.badge}</span>
                    </div>
                    <div class="card-desc"><strong>Reward:</strong> ${c.rewardText}<br><strong>Requires:</strong> ${c.reqText}</div>
                    ${!owned ? `
                        <button class="btn ${eligible ? 'btn-success' : 'btn-secondary'} btn-sm" data-action="claim-cert" data-id="${c.id}" ${eligible ? '' : 'disabled'}>
                            ${eligible ? `Claim ${c.badge} Certification` : 'Requirements Pending'}
                        </button>
                    ` : ''}
                </div>
            `;
        }).join('');

        const achHtml = ACHIEVEMENTS.map(a => {
            const unlocked = prog.hasAchievement(a.id);
            return `
                <div class="server-slot-item" style="opacity:${unlocked ? '1' : '0.68'};border-color:${unlocked ? 'rgba(16,185,129,0.4)' : 'var(--border-subtle)'};">
                    <div class="card-row">
                        <strong style="font-size:12px;color:${unlocked ? '#34d399' : 'var(--text-primary)'};">${unlocked ? '★' : '☆'} ${a.name}</strong>
                        <span class="spec-pill ${unlocked ? 'good' : ''}">${a.rewardText}</span>
                    </div>
                    <div style="font-size:11px;color:var(--text-secondary);">${a.desc}</div>
                </div>
            `;
        }).join('');

        return `
            <div class="kpi-grid">
                <div class="kpi-card">
                    <div class="label">Global Rank</div>
                    <div class="val" style="color:var(--accent-sky);">#${lb.playerRank} of ${lb.entries.length}</div>
                    <div class="sub">${lb.playerSharePct}% Cloud Market Share</div>
                </div>
                <div class="kpi-card">
                    <div class="label">Prestige &amp; Trophies</div>
                    <div class="val">${prog.earnedCertIds.length}/${CERTIFICATIONS.length} Certs</div>
                    <div class="sub">${prog.unlockedAchievements.length}/${ACHIEVEMENTS.length} Trophies · +${Math.round(prog.getContractPayoutBonus() * 100)}% Pay</div>
                </div>
            </div>

            <div class="panel-section-title">Global Cloud Provider Leaderboard</div>
            <div class="card" style="gap:6px;">${leaderboardHtml}</div>

            <div class="panel-section-title">Official Industry Certifications</div>
            ${certsHtml}

            <div class="panel-section-title">Achievements &amp; Milestone Trophies (${prog.unlockedAchievements.length}/${ACHIEVEMENTS.length})</div>
            <div style="display:flex;flex-direction:column;gap:6px;">${achHtml}</div>
        `;
    }

    // =========================================================================
    // 11. STATISTICS & ANALYTICS PANEL
    // =========================================================================
    _renderStatistics() {
        const econ = this.game.economy;
        const eventsLog = this.game.events.eventLog.slice(0, 8);

        return `
            <div class="kpi-grid">
                <div class="kpi-card">
                    <div class="label">Lifetime Revenue</div>
                    <div class="val" style="color:var(--status-good);">${fmtMoney(econ.totalRevenueEarned)}</div>
                </div>
                <div class="kpi-card">
                    <div class="label">Lifetime Expenses</div>
                    <div class="val" style="color:var(--status-warn);">${fmtMoney(econ.totalExpensesPaid)}</div>
                </div>
            </div>

            <div class="chart-card">
                <div class="chart-header">
                    <span class="card-title" style="font-size:12px;">Revenue vs Expenses ($/day)</span>
                    <div class="chart-legend">
                        <span class="legend-item"><span class="legend-swatch" style="background:#10b981;"></span>Rev</span>
                        <span class="legend-item"><span class="legend-swatch" style="background:#f59e0b;"></span>Exp</span>
                    </div>
                </div>
                <canvas class="chart-canvas" id="chart-stat-fin" data-chart="finance"></canvas>
            </div>

            <div class="chart-card">
                <div class="chart-header">
                    <span class="card-title" style="font-size:12px;">Electricity Load vs Capacity (kW)</span>
                    <div class="chart-legend">
                        <span class="legend-item"><span class="legend-swatch" style="background:#38bdf8;"></span>Load</span>
                        <span class="legend-item"><span class="legend-swatch" style="background:#64748b;"></span>Cap</span>
                    </div>
                </div>
                <canvas class="chart-canvas" id="chart-stat-power" data-chart="power"></canvas>
            </div>

            <div class="chart-card">
                <div class="chart-header">
                    <span class="card-title" style="font-size:12px;">Temperature (°C) &amp; Server Utilization (%)</span>
                    <div class="chart-legend">
                        <span class="legend-item"><span class="legend-swatch" style="background:#ef4444;"></span>Temp °C</span>
                        <span class="legend-item"><span class="legend-swatch" style="background:#06b6d4;"></span>Util %</span>
                    </div>
                </div>
                <canvas class="chart-canvas" id="chart-stat-temp" data-chart="tempUtil"></canvas>
            </div>

            <div class="panel-section-title">Recent Operations Event Log</div>
            <div class="card">
                ${eventsLog.length === 0
                    ? '<div class="card-desc">No random incidents recorded yet.</div>'
                    : eventsLog.map(ev => `
                        <div class="ledger-row" style="flex-direction:column;align-items:flex-start;gap:2px;">
                            <div style="font-weight:600;font-size:12px;">Day ${ev.day} · ${ev.title}</div>
                            <div style="font-size:11px;color:var(--text-secondary);">${ev.outcome}</div>
                        </div>
                    `).join('')}
            </div>
        `;
    }

    // =========================================================================
    // 12. SETTINGS & SAVE MANAGEMENT PANEL
    // =========================================================================
    _renderSettings() {
        const s = this.game.settings;
        const lastSaved = this.game.saveMgr.lastSavedAt
            ? new Date(this.game.saveMgr.lastSavedAt).toLocaleTimeString()
            : 'Not saved yet';

        return `
            <div class="card">
                <div class="card-row">
                    <div>
                        <div class="card-title">Version</div>
                        <div style="font-size:11px;color:var(--text-secondary);">${GAME_BUILD_LABEL} · Save Slot <code>${SAVE_STORAGE_KEY}</code></div>
                    </div>
                    <span class="spec-pill info" id="settings-version-badge">${GAME_VERSION}</span>
                </div>
            </div>

            <div class="card">
                <div class="card-title">Company Profile</div>
                <div class="setting-row">
                    <span>Company Name</span>
                    <input type="text" class="ui-input" id="input-company-name" value="${this.game.companyName}" maxlength="32" style="width:190px;">
                </div>
            </div>

            <div class="card">
                <div class="card-title">Audio &amp; Ambient Sound</div>
                <div class="setting-row">
                    <span>Enable Sound Effects</span>
                    <input type="checkbox" id="set-sound-enabled" ${s.soundEnabled ? 'checked' : ''}>
                </div>
                <div class="setting-row">
                    <span>Master Volume (${Math.round(s.masterVolume * 100)}%)</span>
                    <input type="range" id="set-master-vol" min="0" max="1" step="0.05" value="${s.masterVolume}">
                </div>
                <div class="setting-row">
                    <span>SFX Volume (${Math.round(s.sfxVolume * 100)}%)</span>
                    <input type="range" id="set-sfx-vol" min="0" max="1" step="0.05" value="${s.sfxVolume}">
                </div>
                <div class="setting-row">
                    <span>Server Room Ambient (${Math.round(s.ambientVolume * 100)}%)</span>
                    <input type="range" id="set-amb-vol" min="0" max="1" step="0.05" value="${s.ambientVolume}">
                </div>
            </div>

            <div class="card">
                <div class="card-title">3D Graphics &amp; Viewport</div>
                <div class="setting-row">
                    <span>Dynamic Day / Night Cycle</span>
                    <input type="checkbox" id="set-day-cycle" ${s.dynamicDayCycle ? 'checked' : ''}>
                </div>
                <div class="setting-row">
                    <span>Static Lighting Mode</span>
                    <select class="ui-select" id="set-lighting">
                        <option value="dusk" ${s.lightingMode === 'dusk' ? 'selected' : ''}>Twilight Operations (Dusk)</option>
                        <option value="day" ${s.lightingMode === 'day' ? 'selected' : ''}>Architectural Daylight</option>
                        <option value="night" ${s.lightingMode === 'night' ? 'selected' : ''}>Night NOC Mode</option>
                    </select>
                </div>
                <div class="setting-row">
                    <span>Dynamic Shadows</span>
                    <input type="checkbox" id="set-shadows" ${s.shadowsEnabled ? 'checked' : ''}>
                </div>
                <div class="setting-row">
                    <span>Always Show Floor Grid</span>
                    <input type="checkbox" id="set-grid-always" ${s.showGridAlways ? 'checked' : ''}>
                </div>
            </div>

            <div class="card">
                <div class="card-title">Save &amp; Load (LocalStorage)</div>
                <div class="card-desc">Last saved: <strong>${lastSaved}</strong></div>
                <div class="setting-row">
                    <span>Auto-Save Interval</span>
                    <select class="ui-select" id="set-autosave">
                        <option value="0" ${s.autoSaveIntervalSec === 0 ? 'selected' : ''}>Disabled</option>
                        <option value="15" ${s.autoSaveIntervalSec === 15 ? 'selected' : ''}>Every 15 sec</option>
                        <option value="30" ${s.autoSaveIntervalSec === 30 ? 'selected' : ''}>Every 30 sec</option>
                        <option value="60" ${s.autoSaveIntervalSec === 60 ? 'selected' : ''}>Every 60 sec</option>
                    </select>
                </div>
                <div style="display:grid;grid-template-columns:1fr 1fr;gap:8px;margin-top:6px;">
                    <button class="btn btn-primary" data-action="manual-save">Save Game</button>
                    <button class="btn btn-secondary" data-action="manual-load">Load Last Save</button>
                    <button class="btn btn-secondary" data-action="export-save">Export JSON</button>
                    <button class="btn btn-danger" data-action="confirm-reset">New / Reset Game</button>
                </div>
            </div>

            <div class="card">
                <div class="card-title">Controls &amp; Shortcuts</div>
                <div class="card-desc">
                    <strong>Left Drag</strong>: Rotate · <strong>Right Drag</strong>: Pan · <strong>Scroll</strong>: Zoom<br>
                    <strong>[R]</strong>: Rotate Building · <strong>[Esc]</strong>: Cancel · <strong>[V]</strong>: Interior/Building · <strong>[Space]</strong>: Pause · <strong>[B]</strong>: Build
                </div>
            </div>
        `;
    }

    // ---- Drawer Event Delegation ----
    _handleDrawerClick(ev) {
        // Click directly on Global World Map Canvas to build/upgrade a regional hub!
        const mapCanvas = ev.target.closest('canvas[data-chart="worldmap"]');
        if (mapCanvas) {
            const rect = mapCanvas.getBoundingClientRect();
            const nx = (ev.clientX - rect.left) / rect.width;
            const ny = (ev.clientY - rect.top) / rect.height;
            let closest = null, bestD = 0.085;
            GLOBAL_REGIONS.forEach(r => {
                const d = Math.hypot(r.mapX - nx, r.mapY - ny);
                if (d < bestD) { bestD = d; closest = r; }
            });
            if (closest) {
                const res = this.game.buildOrUpgradeGlobalRegion(closest.id);
                if (!res.ok) this.showToast(res.msg, 'warning');
                this.renderActivePanel(false);
            }
            return;
        }

        const btn = ev.target.closest('[data-action]');
        if (!btn) return;
        const action = btn.dataset.action;
        this.game.audio.init();

        if (action === 'goto-tab') {
            this.openTab(btn.dataset.tab);
        } else if (action === 'trigger-event') {
            this.game.events.triggerRandomEvent();
        } else if (action === 'build-cat') {
            this.buildCategory = btn.dataset.cat;
            this.renderActivePanel(false);
        } else if (action === 'unlock-zone') {
            const res = this.game.unlockZone(btn.dataset.zone);
            if (!res.ok) this.showToast(res.msg, 'warning');
            this.renderActivePanel(false);
        } else if (action === 'place-building') {
            const res = this.game.enterBuildMode(btn.dataset.type);
            if (!res.ok) this.showToast(res.msg, 'warning');
            if (window.innerWidth < 960) this.setDrawerOpen(false);
        } else if (action === 'select-rack') {
            this.selectedRackId = btn.dataset.id;
            this.game.selectBuilding(this.selectedRackId);
            this.renderActivePanel(false);
        } else if (action === 'install-srv') {
            const res = this.game.servers.installServer(btn.dataset.rack, btn.dataset.type);
            if (!res.ok) this.showToast(res.msg, 'warning');
            this.renderActivePanel(false);
        } else if (action === 'fill-rack') {
            const res = this.game.servers.fillRack(btn.dataset.rack, btn.dataset.type);
            if (!res.ok) this.showToast(res.msg, 'warning');
            else this.showToast(`Installed ${res.count} servers into rack!`, 'success');
            this.renderActivePanel(false);
        } else if (action === 'install-rack-fan') {
            const res = this.game.servers.installRackFan(btn.dataset.rack);
            this.showToast(res.ok ? `Installed ${res.tier.name} (-${res.tier.localTempDropC}°C local)!` : res.msg, res.ok ? 'success' : 'warning');
            if (this.game.selectedBuildingId === btn.dataset.rack) {
                this.renderInspector(this.game.buildingMgr.getById(btn.dataset.rack));
            }
            this.renderActivePanel(false);
        } else if (action === 'buy-clearance') {
            const res = this.game.servers.buyClearanceServer(btn.dataset.rack, btn.dataset.deal);
            this.showToast(res.ok ? `Installed refurbished ${res.deal.shortName} (-${res.deal.discountPct}% off)!` : res.msg, res.ok ? 'success' : 'warning');
            this.renderActivePanel(false);
        } else if (action === 'refresh-clearance') {
            this.game.servers.refreshClearanceDeals();
            this.game.audio.playClick();
            this.renderActivePanel(false);
        } else if (action === 'save-bp') {
            const res = this.game.servers.saveRackBlueprint(btn.dataset.rack);
            this.showToast(res.ok ? `Saved Blueprint: ${res.blueprint.name}` : res.msg, res.ok ? 'success' : 'warning');
            this.renderActivePanel(false);
        } else if (action === 'deploy-bp') {
            const res = this.game.servers.deployBlueprint(btn.dataset.rack, btn.dataset.bp);
            this.showToast(res.ok ? `Deployed ${res.count} servers from Blueprint (-${fmtMoney(res.totalCost)})!` : res.msg, res.ok ? 'success' : 'warning');
            this.renderActivePanel(false);
        } else if (action === 'del-bp') {
            this.game.servers.deleteBlueprint(btn.dataset.bp);
            this.renderActivePanel(false);
        } else if (action === 'upg-srv') {
            const res = this.game.servers.upgradeServer(btn.dataset.rack, btn.dataset.srv);
            if (!res.ok) this.showToast(res.msg, 'warning');
            this.renderActivePanel(false);
        } else if (action === 'addon-srv') {
            const res = this.game.servers.upgradeHardwareAddon(btn.dataset.rack, btn.dataset.srv, btn.dataset.addon);
            if (!res.ok) this.showToast(res.msg, 'warning');
            this.renderActivePanel(false);
        } else if (action === 'repair-srv') {
            const res = this.game.servers.repairServer(btn.dataset.rack, btn.dataset.srv);
            if (!res.ok) this.showToast(res.msg, 'warning');
            this.renderActivePanel(false);
        } else if (action === 'repair-all-srv') {
            const res = this.game.servers.repairAllServers();
            this.showToast(res.ok ? `Repaired ${res.count} servers (-${fmtMoney(res.cost)}).` : res.msg, res.ok ? 'success' : 'info');
            this.renderActivePanel(false);
        } else if (action === 'toggle-srv') {
            this.game.servers.toggleServerPower(btn.dataset.rack, btn.dataset.srv);
            this.renderActivePanel(false);
        } else if (action === 'sell-srv') {
            const res = this.game.servers.removeServer(btn.dataset.rack, btn.dataset.srv);
            if (res.ok) this.showToast(`Sold server (+${fmtMoney(res.refund)}).`, 'info');
            this.renderActivePanel(false);
        } else if (action === 'focus-bldg') {
            this.game.focusBuilding(btn.dataset.id);
        } else if (action === 'upg-bldg') {
            const res = this.game.upgradeBuilding(btn.dataset.id);
            if (!res.ok) this.showToast(res.msg, 'warning');
            this.renderActivePanel(false);
        } else if (action === 'move-bldg') {
            this.game.enterMoveMode(btn.dataset.id);
        } else if (action === 'sell-bldg') {
            this.game.sellBuilding(btn.dataset.id);
            this.renderActivePanel(false);
        } else if (action === 'global-region') {
            const res = this.game.buildOrUpgradeGlobalRegion(btn.dataset.region);
            if (!res.ok) this.showToast(res.msg, 'warning');
            this.renderActivePanel(false);
        } else if (action === 'upg-grid') {
            const res = this.game.infrastructure.upgradeGridCapacity();
            if (!res.ok) this.showToast(res.msg, 'warning');
            else this.showToast(`Upgraded Utility Feed to ${res.tier.label}!`, 'success');
            this.renderActivePanel(false);
        } else if (action === 'toggle-thermal') {
            const on = this.game.toggleThermalView();
            this.els.thermalBtn.classList.toggle('active', on);
            this.renderActivePanel(false);
        } else if (action === 'toggle-cables') {
            const on = this.game.toggleCableView();
            if (this.els.cableBtn) this.els.cableBtn.classList.toggle('active', on);
            this.renderActivePanel(false);
        } else if (action === 'hire-emp') {
            const res = this.game.employees.hireCandidate(btn.dataset.id);
            this.showToast(res.ok ? `Hired ${res.employee.name}! Look for them walking the 3D floor.` : res.msg, res.ok ? 'success' : 'warning');
            this.renderActivePanel(false);
        } else if (action === 'train-emp') {
            const res = this.game.employees.trainEmployee(btn.dataset.id);
            this.showToast(res.ok ? `Promoted ${res.employee.name} to Lv.${res.employee.level}!` : res.msg, res.ok ? 'success' : 'warning');
            this.renderActivePanel(false);
        } else if (action === 'fire-emp') {
            this.game.employees.fireEmployee(btn.dataset.id);
            this.renderActivePanel(false);
        } else if (action === 'refresh-cands') {
            this.game.employees.refreshCandidates();
            this.game.audio.playClick();
            this.renderActivePanel(false);
        } else if (action === 'sign-contract') {
            const res = this.game.customers.signContract(btn.dataset.id, 'standard', 'standard');
            if (!res.ok) this.showToast(res.msg, 'warning');
            this.renderActivePanel(false);
        } else if (action === 'negotiate-offer') {
            this.showNegotiateModal(btn.dataset.id);
        } else if (action === 'cancel-contract') {
            this.game.customers.cancelContract(btn.dataset.id);
            this.renderActivePanel(false);
        } else if (action === 'refresh-offers') {
            this.game.customers.refreshOffers(true);
            this.game.audio.playClick();
            this.renderActivePanel(false);
        } else if (action === 'start-research') {
            const res = this.game.research.startResearch(btn.dataset.id);
            if (!res.ok) this.showToast(res.msg, 'warning');
            this.renderActivePanel(false);
        } else if (action === 'take-loan') {
            const res = this.game.economy.takeLoan(btn.dataset.id);
            if (!res.ok) this.showToast(res.msg, 'warning');
            this.renderActivePanel(false);
        } else if (action === 'payoff-loan') {
            const res = this.game.economy.payOffLoanEarly(btn.dataset.id);
            if (!res.ok) this.showToast(res.msg, 'warning');
            this.renderActivePanel(false);
        } else if (action === 'claim-cert') {
            const res = this.game.progression.claimCertification(btn.dataset.id);
            if (!res.ok) this.showToast(res.msg, 'warning');
            this.renderActivePanel(false);
        } else if (action === 'manual-save') {
            this.game.saveGame(false);
            this.renderActivePanel(false);
        } else if (action === 'manual-load') {
            const saved = this.game.saveMgr.loadGame();
            if (saved) {
                this.game.loadState(saved);
                this.showToast('Loaded saved game from LocalStorage.', 'success');
                this.renderActivePanel(false);
            } else {
                this.showToast('No saved game found in LocalStorage.', 'warning');
            }
        } else if (action === 'export-save') {
            const blob = new Blob([this.game.saveMgr.exportSaveString(this.game.serializeState())], { type: 'application/json' });
            const url = URL.createObjectURL(blob);
            const a = document.createElement('a');
            a.href = url;
            a.download = `data-center-tycoon-day${Math.floor(this.game.day)}.json`;
            a.click();
            URL.revokeObjectURL(url);
            this.showToast('Exported save file as JSON.', 'success');
        } else if (action === 'confirm-reset') {
            this.showResetConfirmModal();
        }
    }

    _handleDrawerInput(ev) {
        const id = ev.target.id;
        if (id === 'set-master-vol') {
            this.game.updateSettings({ masterVolume: parseFloat(ev.target.value) });
        } else if (id === 'set-sfx-vol') {
            this.game.updateSettings({ sfxVolume: parseFloat(ev.target.value) });
        } else if (id === 'set-amb-vol') {
            this.game.updateSettings({ ambientVolume: parseFloat(ev.target.value) });
        } else if (id === 'input-company-name') {
            this.game.companyName = ev.target.value.trim() || 'Apex Cloud Infrastructure';
        }
    }

    _handleDrawerChange(ev) {
        const id = ev.target.id;
        if (id === 'set-sound-enabled') {
            this.game.updateSettings({ soundEnabled: ev.target.checked });
        } else if (id === 'set-day-cycle') {
            this.game.updateSettings({ dynamicDayCycle: ev.target.checked });
            this.showToast(ev.target.checked ? 'Dynamic Day/Night cycle enabled.' : 'Static lighting mode active.', 'info');
        } else if (id === 'set-lighting') {
            this.game.updateSettings({ lightingMode: ev.target.value, dynamicDayCycle: false });
            this.renderActivePanel(false);
        } else if (id === 'set-shadows') {
            this.game.updateSettings({ shadowsEnabled: ev.target.checked });
        } else if (id === 'set-grid-always') {
            this.game.updateSettings({ showGridAlways: ev.target.checked });
        } else if (id === 'set-autosave') {
            this.game.updateSettings({ autoSaveIntervalSec: Number(ev.target.value) });
        }
    }

    // ---- Modals (SLA Negotiation, Random Events, Stage Up, Reset Confirm) ----
    showNegotiateModal(offerId) {
        const offer = this.game.customers.availableOffers.find(o => o.id === offerId);
        if (!offer) return;

        let chosenSla = 'strict';
        let chosenTerm = 'standard';

        const drawModal = () => {
            const prev = this.game.customers.previewNegotiatedTerms(offer, chosenSla, chosenTerm);
            this.els.modalBackdrop.classList.remove('hidden');
            this.els.modalBox.innerHTML = `
                <span class="modal-badge info">CONTRACT NEGOTIATION</span>
                <h3>${offer.companyName}</h3>
                <p>Customize SLA guarantees and contract length. Higher uptime guarantees boost daily pay, but breaches drop satisfaction faster.</p>
                <div style="display:flex;flex-direction:column;gap:8px;">
                    <div class="panel-section-title">SLA Guarantee Tier</div>
                    <div class="filter-bar">
                        ${Object.values(SLA_TIERS).map(s => `
                            <button class="filter-pill ${chosenSla === s.id ? 'active' : ''}" data-neg-sla="${s.id}">${s.label}</button>
                        `).join('')}
                    </div>
                    <div class="panel-section-title">Contract Term Length</div>
                    <div class="filter-bar">
                        ${Object.values(CONTRACT_TERM_OPTIONS).map(t => `
                            <button class="filter-pill ${chosenTerm === t.id ? 'active' : ''}" data-neg-term="${t.id}">${t.label}</button>
                        `).join('')}
                    </div>
                </div>
                <div class="card">
                    <div class="card-row">
                        <span class="card-title">Negotiated Payout</span>
                        <span class="spec-pill good">${fmtMoney(prev.dailyPayment)}/day</span>
                    </div>
                    <div class="specs-row">
                        <span class="spec-pill info">Min Uptime: ${prev.minUptime}%</span>
                        <span class="spec-pill">Term: ${prev.durationDays} days</span>
                        <span class="spec-pill warn">Breach Penalty: ${prev.breachPenaltyMult}×</span>
                        <span class="spec-pill">Bonus: +${fmtMoney(offer.signingBonus)}</span>
                    </div>
                </div>
                <div style="display:flex;gap:8px;justify-content:flex-end;">
                    <button class="btn btn-secondary" id="btn-neg-cancel">Cancel</button>
                    <button class="btn btn-success" id="btn-neg-sign">Sign Negotiated Contract</button>
                </div>
            `;

            this.els.modalBox.querySelectorAll('[data-neg-sla]').forEach(b => {
                b.addEventListener('click', () => { chosenSla = b.dataset.negSla; drawModal(); });
            });
            this.els.modalBox.querySelectorAll('[data-neg-term]').forEach(b => {
                b.addEventListener('click', () => { chosenTerm = b.dataset.negTerm; drawModal(); });
            });
            document.getElementById('btn-neg-cancel').addEventListener('click', () => {
                this.els.modalBackdrop.classList.add('hidden');
            });
            document.getElementById('btn-neg-sign').addEventListener('click', () => {
                this.els.modalBackdrop.classList.add('hidden');
                const res = this.game.customers.signContract(offerId, chosenSla, chosenTerm);
                if (!res.ok) this.showToast(res.msg, 'warning');
                this.renderActivePanel(false);
            });
        };

        drawModal();
    }

    renderEventModal(ev) {
        if (!ev) {
            this.els.modalBackdrop.classList.add('hidden');
            return;
        }
        this.els.modalBackdrop.classList.remove('hidden');
        this.els.modalBox.innerHTML = `
            <span class="modal-badge ${ev.severity}">${ev.severity === 'success' ? 'OPPORTUNITY' : 'OPERATIONS ALERT'}</span>
            <h3>${ev.title}</h3>
            <p>${ev.description}</p>
            <div class="modal-choices">
                ${ev.choices.map((c, idx) => `
                    <button class="choice-btn" data-event-choice="${idx}">
                        <strong>${c.label}</strong>
                        <span>${c.detail}</span>
                    </button>
                `).join('')}
            </div>
        `;
        this.els.modalBox.querySelectorAll('[data-event-choice]').forEach(btn => {
            btn.addEventListener('click', () => {
                this.game.events.resolvePendingEvent(Number(btn.dataset.eventChoice));
                this.renderActivePanel(false);
            });
        });
    }

    showStageMilestoneModal(stageObj) {
        this.els.modalBackdrop.classList.remove('hidden');
        this.els.modalBox.innerHTML = `
            <span class="modal-badge success">STAGE ${stageObj.stage} MILESTONE UNLOCKED</span>
            <h3>${stageObj.title}</h3>
            <p>${stageObj.subtitle}<br><br><strong>Unlocked:</strong> ${stageObj.unlocksText}<br><strong>Milestone Grant:</strong> +${fmtMoney(stageObj.rewardCash || 0)}</p>
            <button class="btn btn-primary" id="btn-close-stage-modal">Continue Expanding</button>
        `;
        document.getElementById('btn-close-stage-modal').addEventListener('click', () => {
            this.els.modalBackdrop.classList.add('hidden');
            this.renderActivePanel(false);
        });
    }

    showResetConfirmModal() {
        this.els.modalBackdrop.classList.remove('hidden');
        this.els.modalBox.innerHTML = `
            <span class="modal-badge danger">CONFIRM RESET</span>
            <h3>Start a New Data Center?</h3>
            <p>This will permanently erase your saved LocalStorage progress and reset your facility back to an empty Stage 1 hall with $10,000 seed capital.</p>
            <div style="display:flex;gap:10px;justify-content:flex-end;">
                <button class="btn btn-secondary" id="btn-cancel-reset">Cancel</button>
                <button class="btn btn-danger" id="btn-do-reset">Yes, Reset Progress</button>
            </div>
        `;
        document.getElementById('btn-cancel-reset').addEventListener('click', () => {
            this.els.modalBackdrop.classList.add('hidden');
        });
        document.getElementById('btn-do-reset').addEventListener('click', () => {
            this.els.modalBackdrop.classList.add('hidden');
            this.game.startNewGame(true);
            this.openTab('overview');
        });
    }

    // ---- Crisp HiDPI Charts & Interactive Global Network Map ----
    _drawVisibleCharts() {
        const canvases = this.els.drawerBody.querySelectorAll('canvas.chart-canvas');
        if (canvases.length === 0) return;
        const h = this.game.economy.history;

        canvases.forEach(canvas => {
            const kind = canvas.dataset.chart;
            if (kind === 'finance') {
                this._drawLineChart(canvas, [
                    { data: h.revenue, color: '#10b981', fill: 'rgba(16, 185, 129, 0.14)' },
                    { data: h.expenses, color: '#f59e0b', fill: 'rgba(245, 158, 11, 0.08)' }
                ], { prefix: '$' });
            } else if (kind === 'power') {
                this._drawLineChart(canvas, [
                    { data: h.powerCapKW, color: '#64748b', dashed: true },
                    { data: h.powerKW, color: '#38bdf8', fill: 'rgba(56, 189, 248, 0.16)' }
                ], { suffix: ' kW' });
            } else if (kind === 'tempUtil') {
                this._drawLineChart(canvas, [
                    { data: h.utilization, color: '#06b6d4', fill: 'rgba(6, 182, 212, 0.12)' },
                    { data: h.tempC, color: '#ef4444' }
                ], { fixedMax: 100 });
            } else if (kind === 'cash') {
                this._drawLineChart(canvas, [
                    { data: h.cash, color: '#34d399', fill: 'rgba(52, 211, 153, 0.16)' }
                ], { prefix: '$' });
            } else if (kind === 'worldmap') {
                this._drawWorldMap(canvas, performance.now() * 0.001);
            }
        });
    }

    _drawWorldMap(canvas, tSec) {
        const dpr = Math.min(window.devicePixelRatio || 1, 2);
        const rect = canvas.getBoundingClientRect();
        const w = Math.max(260, rect.width || 350);
        const h = Math.max(135, rect.height || 155);
        if (canvas.width !== Math.round(w * dpr) || canvas.height !== Math.round(h * dpr)) {
            canvas.width = Math.round(w * dpr);
            canvas.height = Math.round(h * dpr);
        }

        const ctx = canvas.getContext('2d');
        ctx.save();
        ctx.scale(dpr, dpr);
        ctx.clearRect(0, 0, w, h);

        // Deep ocean backdrop & subtle latitude/longitude graticule
        ctx.fillStyle = '#091222';
        ctx.fillRect(0, 0, w, h);
        ctx.strokeStyle = 'rgba(56, 189, 248, 0.08)';
        ctx.lineWidth = 1;
        for (let x = 1; x < 6; x++) {
            ctx.beginPath(); ctx.moveTo((w * x) / 6, 0); ctx.lineTo((w * x) / 6, h); ctx.stroke();
        }
        for (let y = 1; y < 4; y++) {
            ctx.beginPath(); ctx.moveTo(0, (h * y) / 4); ctx.lineTo(w, (h * y) / 4); ctx.stroke();
        }

        // Stylized low-poly continent silhouettes
        const continents = [
            // North America
            [[0.07, 0.22], [0.22, 0.15], [0.33, 0.24], [0.30, 0.44], [0.22, 0.50], [0.14, 0.41]],
            // South America
            [[0.26, 0.55], [0.36, 0.57], [0.39, 0.72], [0.32, 0.89], [0.27, 0.75]],
            // Europe
            [[0.45, 0.18], [0.58, 0.17], [0.60, 0.34], [0.47, 0.36]],
            // Africa
            [[0.46, 0.40], [0.60, 0.42], [0.63, 0.62], [0.55, 0.80], [0.48, 0.62]],
            // Asia
            [[0.59, 0.16], [0.87, 0.20], [0.91, 0.42], [0.78, 0.54], [0.62, 0.46]],
            // Australia
            [[0.78, 0.66], [0.90, 0.68], [0.91, 0.82], [0.79, 0.81]]
        ];

        ctx.fillStyle = '#182840';
        ctx.strokeStyle = 'rgba(148, 163, 184, 0.22)';
        ctx.lineWidth = 1;
        continents.forEach(poly => {
            ctx.beginPath();
            poly.forEach(([px, py], i) => {
                if (i === 0) ctx.moveTo(px * w, py * h);
                else ctx.lineTo(px * w, py * h);
            });
            ctx.closePath();
            ctx.fill();
            ctx.stroke();
        });

        // HQ Campus anchor (US West/Central)
        const hq = { x: 0.19 * w, y: 0.39 * h };

        // Draw curved subsea fiber arcs from HQ to every region (bright pulsing cyan if built, dashed dim if unbuilt)
        GLOBAL_REGIONS.forEach((r, idx) => {
            const rx = r.mapX * w;
            const ry = r.mapY * h;
            const owned = Boolean(this.game.globalRegions[r.id]);
            const midX = (hq.x + rx) / 2;
            const midY = Math.min(hq.y, ry) - 18 - (idx % 2) * 8;

            ctx.save();
            ctx.beginPath();
            ctx.moveTo(hq.x, hq.y);
            ctx.quadraticCurveTo(midX, midY, rx, ry);
            if (owned) {
                ctx.strokeStyle = '#38bdf8';
                ctx.lineWidth = 1.8;
            } else {
                ctx.strokeStyle = 'rgba(148, 163, 184, 0.22)';
                ctx.setLineDash([3, 3]);
                ctx.lineWidth = 1;
            }
            ctx.stroke();

            // Animated subsea fiber light packet along live arcs!
            if (owned) {
                const u = (tSec * 0.42 + idx * 0.23) % 1;
                const inv = 1 - u;
                const px = inv * inv * hq.x + 2 * inv * u * midX + u * u * rx;
                const py = inv * inv * hq.y + 2 * inv * u * midY + u * u * ry;
                ctx.fillStyle = '#e0f2fe';
                ctx.beginPath();
                ctx.arc(px, py, 2.5, 0, Math.PI * 2);
                ctx.fill();
            }
            ctx.restore();
        });

        // Draw HQ beacon
        ctx.fillStyle = '#10b981';
        ctx.beginPath(); ctx.arc(hq.x, hq.y, 4, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = '#cbd5e1';
        ctx.font = 'bold 9.5px sans-serif';
        ctx.textAlign = 'center';
        ctx.fillText('HQ', hq.x, hq.y - 7);

        // Draw 5 International Hubs
        GLOBAL_REGIONS.forEach((r, idx) => {
            const rx = r.mapX * w;
            const ry = r.mapY * h;
            const owned = this.game.globalRegions[r.id];

            if (owned) {
                const pulse = 5 + Math.sin(tSec * 3.5 + idx) * 2.5;
                ctx.strokeStyle = 'rgba(56, 189, 248, 0.55)';
                ctx.lineWidth = 1.5;
                ctx.beginPath(); ctx.arc(rx, ry, pulse, 0, Math.PI * 2); ctx.stroke();
            }

            ctx.fillStyle = owned ? '#38bdf8' : '#64748b';
            ctx.beginPath(); ctx.arc(rx, ry, owned ? 4.2 : 3.2, 0, Math.PI * 2); ctx.fill();

            ctx.fillStyle = owned ? '#f1f5f9' : '#94a3b8';
            ctx.font = '9px sans-serif';
            ctx.textAlign = 'center';
            ctx.fillText(owned ? `${r.shortName} T${owned.level}` : r.shortName, rx, ry + 13);
        });

        ctx.restore();
    }

    _drawLineChart(canvas, series, opts = {}) {
        const dpr = Math.min(window.devicePixelRatio || 1, 2);
        const rect = canvas.getBoundingClientRect();
        const w = Math.max(240, rect.width || 340);
        const h = Math.max(110, rect.height || 130);
        canvas.width = w * dpr;
        canvas.height = h * dpr;

        const ctx = canvas.getContext('2d');
        ctx.scale(dpr, dpr);
        ctx.clearRect(0, 0, w, h);

        const padL = 44, padR = 10, padT = 10, padB = 18;
        const plotW = w - padL - padR;
        const plotH = h - padT - padB;

        let maxVal = opts.fixedMax || 10;
        let minVal = 0;
        series.forEach(s => {
            s.data.forEach(v => {
                if (v > maxVal) maxVal = v;
                if (v < minVal) minVal = v;
            });
        });
        if (!opts.fixedMax) maxVal = maxVal * 1.14;
        const range = Math.max(1, maxVal - minVal);

        ctx.strokeStyle = 'rgba(148, 163, 184, 0.12)';
        ctx.fillStyle = '#64748b';
        ctx.font = '10px ui-monospace, monospace';
        ctx.textAlign = 'right';

        for (let i = 0; i <= 3; i++) {
            const ratio = i / 3;
            const y = padT + plotH * (1 - ratio);
            const val = minVal + range * ratio;
            ctx.beginPath();
            ctx.moveTo(padL, y);
            ctx.lineTo(padL + plotW, y);
            ctx.stroke();

            const lbl = opts.prefix === '$'
                ? (Math.abs(val) >= 1000 ? `$${(val / 1000).toFixed(1)}k` : `$${Math.round(val)}`)
                : `${Math.round(val)}${opts.suffix || ''}`;
            ctx.fillText(lbl, padL - 6, y + 3);
        }

        series.forEach(s => {
            const pts = s.data;
            if (!pts || pts.length < 2) return;

            ctx.save();
            ctx.beginPath();
            pts.forEach((v, idx) => {
                const x = padL + (idx / (pts.length - 1)) * plotW;
                const y = padT + plotH * (1 - (v - minVal) / range);
                if (idx === 0) ctx.moveTo(x, y);
                else ctx.lineTo(x, y);
            });

            ctx.strokeStyle = s.color;
            ctx.lineWidth = 2;
            if (s.dashed) ctx.setLineDash([4, 4]);
            ctx.stroke();

            if (s.fill) {
                ctx.lineTo(padL + plotW, padT + plotH);
                ctx.lineTo(padL, padT + plotH);
                ctx.closePath();
                ctx.fillStyle = s.fill;
                ctx.fill();
            }
            ctx.restore();
        });
    }
}
