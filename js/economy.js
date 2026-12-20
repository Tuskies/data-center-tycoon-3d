// Data Center Tycoon 3D - Tycoon Financial Ledger, Valuation & Chart History Engine

import { BASE_ELECTRICITY_COST_PER_KWH_DAY, BUILDINGS, GAME_DAY_SECONDS, SERVER_TYPES, STARTING_CASH } from './config.js';

export class EconomyManager {
    constructor(game) {
        this.game = game;
        this.cash = STARTING_CASH;
        this.totalRevenueEarned = 0;
        this.totalExpensesPaid = 0;

        // Live daily rates
        this.dailyContractRevenue = 0;
        this.dailySpotRevenue = 0;
        this.dailyGlobalRevenue = 0;
        this.dailyRevenue = 0;
        this.revenuePerSec = 0;

        this.dailyElectricityCost = 0;
        this.dailyMaintenanceCost = 0;
        this.dailySalariesCost = 0;
        this.dailyGridLeaseCost = 0;
        this.dailyGlobalExpense = 0;
        this.dailyExpenses = 0;
        this.dailyProfit = 0;
        this.monthlyProfit = 0;
        this.companyValuation = STARTING_CASH;

        // Rolling history snapshots (1 point per in-game day, max 50 points)
        this.history = {
            days: [],
            revenue: [],
            expenses: [],
            powerKW: [],
            powerCapKW: [],
            tempC: [],
            utilization: [],
            cash: []
        };
        this._lastRecordedDay = 0;
    }

    canAfford(amount) {
        return this.cash >= amount;
    }

    spend(amount, label = 'Expense') {
        const val = Math.max(0, amount);
        this.cash -= val;
        this.totalExpensesPaid += val;
        return val;
    }

    earn(amount, label = 'Revenue') {
        const val = Math.max(0, amount);
        this.cash += val;
        this.totalRevenueEarned += val;
        return val;
    }

    computeAssetValue() {
        let total = 0;
        const bldgs = this.game.buildingMgr.buildings;
        for (let i = 0; i < bldgs.length; i++) {
            const b = bldgs[i];
            const def = BUILDINGS[b.typeId];
            if (def) {
                total += def.cost * (1 + (b.level - 1) * 0.55);
            }
            if (b.servers) {
                for (let s = 0; s < b.servers.length; s++) {
                    const srv = b.servers[s];
                    const sDef = SERVER_TYPES[srv.typeId];
                    if (sDef) total += sDef.price * (1 + (srv.level - 1) * 0.45);
                }
            }
        }
        // Global regional data centers equity
        const gTotals = this.game.getGlobalRegionTotals();
        total += gTotals.assetValue;
        return Math.round(total);
    }

    update(dtDays, currentDayFloat) {
        const infra = this.game.infrastructure;
        const srvTotals = this.game.servers.totals || { revenuePotential: 0, maintenance: 0, compute: 0 };
        const custSummary = this.game.customers.getFinancialSummary();
        const globalTotals = this.game.getGlobalRegionTotals();

        // 1. Revenue Streams
        // Active customer SLA contracts + elastic spot cloud utilization on spare capacity (keeps early game rewarding!)
        const contractRev = custSummary.dailyRevenue;
        const demandBoost = this.game.events.getModifier('spotDemandMult', 1.0);
        const spareComputeRatio = Math.max(0, 1 - custSummary.utilizationRatio);
        const spotRev = srvTotals.revenuePotential * (0.28 + 0.32 * spareComputeRatio) * demandBoost * (infra.blackout ? 0 : 1);
        const globalRev = globalTotals.dailyRevenue;

        this.dailyContractRevenue = contractRev;
        this.dailySpotRevenue = spotRev;
        this.dailyGlobalRevenue = globalRev;
        this.dailyRevenue = contractRev + spotRev + globalRev;

        // 2. Expense Streams
        const tariffMult = this.game.events.getModifier('electricityPriceMult', 1.0);
        const elecDiscount = infra.getElectricityDiscount();
        this.dailyElectricityCost = infra.powerDemandKW * BASE_ELECTRICITY_COST_PER_KWH_DAY * tariffMult * (1 - elecDiscount);

        const maintDisc = infra.getMaintenanceDiscount();
        this.dailyMaintenanceCost = ((infra.buildingMaintenanceDaily || 0) + (srvTotals.maintenance || 0)) * (1 - maintDisc);

        this.dailySalariesCost = this.game.employees.getDailyPayroll();
        this.dailyGridLeaseCost = infra.getCurrentGridTier().dailyLease;
        this.dailyGlobalExpense = globalTotals.dailyExpense;

        this.dailyExpenses = this.dailyElectricityCost + this.dailyMaintenanceCost + this.dailySalariesCost + this.dailyGridLeaseCost + this.dailyGlobalExpense;

        this.dailyProfit = this.dailyRevenue - this.dailyExpenses;
        this.monthlyProfit = this.dailyProfit * 30;
        this.revenuePerSec = (this.dailyRevenue / GAME_DAY_SECONDS) * this.game.speed;

        // Apply continuous cash flow for this tick
        const netDelta = this.dailyProfit * dtDays;
        this.cash += netDelta;
        if (this.dailyRevenue > 0) this.totalRevenueEarned += this.dailyRevenue * dtDays;
        if (this.dailyExpenses > 0) this.totalExpensesPaid += this.dailyExpenses * dtDays;

        // Company Valuation: Cash + Infrastructure Equity + Annualized Profit Multiple + Stage Brand Value
        const assetVal = this.computeAssetValue();
        const annualEarnings = Math.max(0, this.dailyProfit * 365);
        const stageBonus = (this.game.stage - 1) * 25000;
        this.companyValuation = Math.max(1000, Math.round(Math.max(0, this.cash) + assetVal + annualEarnings * 0.45 + stageBonus));

        // Record daily chart point once per in-game day
        const dayInt = Math.floor(currentDayFloat);
        if (dayInt > this._lastRecordedDay) {
            this._lastRecordedDay = dayInt;
            this._pushHistoryPoint(dayInt, custSummary.utilizationPct);
        }
    }

    _pushHistoryPoint(dayInt, utilPct) {
        const infra = this.game.infrastructure;
        const maxLen = 45;
        const pushTrim = (arr, val) => {
            arr.push(Number(val.toFixed(1)));
            if (arr.length > maxLen) arr.shift();
        };
        pushTrim(this.history.days, dayInt);
        pushTrim(this.history.revenue, this.dailyRevenue);
        pushTrim(this.history.expenses, this.dailyExpenses);
        pushTrim(this.history.powerKW, infra.powerDemandKW);
        pushTrim(this.history.powerCapKW, infra.powerCapacityKW);
        pushTrim(this.history.tempC, infra.temperatureC);
        pushTrim(this.history.utilization, utilPct);
        pushTrim(this.history.cash, this.cash);
    }

    seedInitialHistory() {
        if (this.history.days.length > 0) return;
        // Clean empty Day 0 & Day 1 baseline reflecting true zero-to-empire start
        for (let i = 0; i < 2; i++) {
            this.history.days.push(i);
            this.history.revenue.push(0);
            this.history.expenses.push(96);
            this.history.powerKW.push(2.0);
            this.history.powerCapKW.push(60);
            this.history.tempC.push(22.0);
            this.history.utilization.push(0);
            this.history.cash.push(STARTING_CASH);
        }
    }

    serialize() {
        return {
            cash: Number(this.cash.toFixed(2)),
            totalRevenueEarned: Math.round(this.totalRevenueEarned),
            totalExpensesPaid: Math.round(this.totalExpensesPaid),
            lastRecordedDay: this._lastRecordedDay,
            history: this.history
        };
    }

    deserialize(data) {
        if (!data) return;
        this.cash = typeof data.cash === 'number' ? data.cash : STARTING_CASH;
        this.totalRevenueEarned = data.totalRevenueEarned || 0;
        this.totalExpensesPaid = data.totalExpensesPaid || 0;
        this._lastRecordedDay = data.lastRecordedDay || 0;
        if (data.history && Array.isArray(data.history.days)) {
            this.history = data.history;
        }
    }
}
