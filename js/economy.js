// Data Center Tycoon 3D - Tycoon Financial Ledger, Bank Loans, Credit Rating & Chart History

import {
    BASE_ELECTRICITY_COST_PER_KWH_DAY,
    BUILDINGS,
    GAME_DAY_SECONDS,
    LOAN_PRODUCTS,
    SERVER_TYPES,
    STARTING_CASH
} from './config.js';

export class EconomyManager {
    constructor(game) {
        this.game = game;
        this.cash = STARTING_CASH;
        this.totalRevenueEarned = 0;
        this.totalExpensesPaid = 0;

        // Corporate Credit & Debt Lines
        this.creditScore = 590; // 300..850
        this.activeLoans = [];  // { id, productId, name, principal, interestPct, remainingTotal, remainingPrincipal, dailyPayment, daysRemaining }
        this.loansPaidOff = 0;
        this.nextLoanId = 1;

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
        this.dailyLoanPayment = 0;
        this.dailyExpenses = 0;
        this.dailyProfit = 0;
        this.monthlyProfit = 0;
        this.companyValuation = STARTING_CASH;

        // Rolling history snapshots (1 point per in-game day, max 45 points)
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

    adjustCreditScore(delta) {
        this.creditScore = Math.max(300, Math.min(850, Math.round(this.creditScore + delta)));
    }

    getCreditGrade() {
        if (this.creditScore >= 780) return { grade: 'AAA', tone: 'good' };
        if (this.creditScore >= 710) return { grade: 'AA', tone: 'good' };
        if (this.creditScore >= 640) return { grade: 'A', tone: 'info' };
        if (this.creditScore >= 570) return { grade: 'BBB', tone: 'warn' };
        return { grade: 'B', tone: 'crit' };
    }

    getTotalDebtRemaining() {
        return Math.round(this.activeLoans.reduce((acc, l) => acc + l.remainingTotal, 0));
    }

    canTakeLoan(productId) {
        const prod = LOAN_PRODUCTS.find(p => p.id === productId);
        if (!prod) return { ok: false, reason: 'Unknown credit product.' };
        if (this.activeLoans.length >= 2) return { ok: false, reason: 'Max 2 active loans at once.' };
        if (this.game.stage < prod.minStage) return { ok: false, reason: `Requires Stage ${prod.minStage}.` };
        if (this.creditScore < prod.minCreditScore) return { ok: false, reason: `Requires Credit Score ${prod.minCreditScore}+.` };
        return { ok: true, product: prod };
    }

    takeLoan(productId) {
        const check = this.canTakeLoan(productId);
        if (!check.ok) return { ok: false, msg: check.reason };
        const p = check.product;

        // Higher credit rating earns up to 25% lower interest!
        const rateDisc = this.creditScore >= 720 ? 0.78 : this.creditScore >= 650 ? 0.88 : 1.0;
        const effectiveInterestPct = Number((p.interestPct * rateDisc).toFixed(1));
        const totalRepay = Math.round(p.principal * (1 + effectiveInterestPct / 100));
        const dailyPayment = Math.round(totalRepay / p.termDays);

        const loan = {
            id: `loan_${this.nextLoanId++}`,
            productId: p.id,
            name: p.name,
            principal: p.principal,
            interestPct: effectiveInterestPct,
            remainingPrincipal: p.principal,
            remainingTotal: totalRepay,
            dailyPayment,
            daysRemaining: p.termDays
        };

        this.activeLoans.push(loan);
        this.cash += p.principal;
        this.adjustCreditScore(-10);
        this.game.audio.playPurchase();
        this.game.notify(`Approved ${p.name}: +$${p.principal.toLocaleString()} credited ($${dailyPayment.toLocaleString()}/day for ${p.termDays}d).`, 'info');
        return { ok: true, loan };
    }

    payOffLoanEarly(loanId) {
        const idx = this.activeLoans.findIndex(l => l.id === loanId);
        if (idx === -1) return { ok: false, msg: 'Loan not found.' };
        const loan = this.activeLoans[idx];
        const payoffCost = Math.max(100, Math.round(loan.remainingPrincipal));
        if (!this.canAfford(payoffCost)) {
            return { ok: false, msg: `Need $${payoffCost.toLocaleString()} to pay off principal early.` };
        }
        this.spend(payoffCost, 'Early Loan Payoff');
        this.activeLoans.splice(idx, 1);
        this.loansPaidOff += 1;
        this.adjustCreditScore(25);
        this.game.audio.playUpgrade();
        this.game.notify(`Paid off ${loan.name} early! Saved remaining interest & +25 Credit Score.`, 'success');
        return { ok: true };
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
        const contractRev = custSummary.dailyRevenue;
        const demandBoost = this.game.events.getModifier('spotDemandMult', 1.0);
        const spareComputeRatio = Math.max(0, 1 - custSummary.utilizationRatio);
        const spotRev = srvTotals.revenuePotential * (0.28 + 0.32 * spareComputeRatio) * demandBoost * (infra.blackout ? 0 : 1);
        const globalRev = globalTotals.dailyRevenue;

        this.dailyContractRevenue = contractRev;
        this.dailySpotRevenue = spotRev;
        this.dailyGlobalRevenue = globalRev;
        this.dailyRevenue = contractRev + spotRev + globalRev;

        // 2. Active Loan Repayment Servicing
        let dailyDebtSvc = 0;
        for (let i = this.activeLoans.length - 1; i >= 0; i--) {
            const loan = this.activeLoans[i];
            dailyDebtSvc += loan.dailyPayment;
            const paidThisTick = loan.dailyPayment * dtDays;
            const principalShare = loan.remainingTotal > 0 ? (loan.remainingPrincipal / loan.remainingTotal) : 1;
            loan.remainingTotal = Math.max(0, loan.remainingTotal - paidThisTick);
            loan.remainingPrincipal = Math.max(0, loan.remainingPrincipal - paidThisTick * principalShare);
            loan.daysRemaining = Math.max(0, loan.daysRemaining - dtDays);

            if (loan.remainingTotal <= 1 || loan.daysRemaining <= 0.01) {
                this.activeLoans.splice(i, 1);
                this.loansPaidOff += 1;
                this.adjustCreditScore(20);
                this.game.notify(`Loan Repaid in Full: ${loan.name}! +20 Credit Score.`, 'success');
                this.game.audio.playUpgrade();
            }
        }
        this.dailyLoanPayment = dailyDebtSvc;

        // 3. Expense Streams
        const tariffMult = this.game.events.getModifier('electricityPriceMult', 1.0);
        const elecDiscount = infra.getElectricityDiscount();
        this.dailyElectricityCost = infra.powerDemandKW * BASE_ELECTRICITY_COST_PER_KWH_DAY * tariffMult * (1 - elecDiscount);

        const maintDisc = infra.getMaintenanceDiscount();
        this.dailyMaintenanceCost = ((infra.buildingMaintenanceDaily || 0) + (srvTotals.maintenance || 0)) * (1 - maintDisc);

        this.dailySalariesCost = this.game.employees.getDailyPayroll();
        this.dailyGridLeaseCost = infra.getCurrentGridTier().dailyLease;
        this.dailyGlobalExpense = globalTotals.dailyExpense;

        this.dailyExpenses = this.dailyElectricityCost + this.dailyMaintenanceCost + this.dailySalariesCost + this.dailyGridLeaseCost + this.dailyGlobalExpense + this.dailyLoanPayment;

        this.dailyProfit = this.dailyRevenue - this.dailyExpenses;
        this.monthlyProfit = this.dailyProfit * 30;
        this.revenuePerSec = (this.dailyRevenue / GAME_DAY_SECONDS) * this.game.speed;

        // Apply continuous cash flow for this tick
        const netDelta = this.dailyProfit * dtDays;
        this.cash += netDelta;
        if (this.dailyRevenue > 0) this.totalRevenueEarned += this.dailyRevenue * dtDays;
        if (this.dailyExpenses > 0) this.totalExpensesPaid += this.dailyExpenses * dtDays;

        // Gradual credit score drift based on solvency & SLA reliability
        if (this.cash < 0) {
            this.creditScore = Math.max(300, this.creditScore - 4.0 * dtDays);
        } else if (this.dailyProfit > 0 && infra.uptimePct >= 98.5) {
            this.creditScore = Math.min(850, this.creditScore + 1.1 * dtDays);
        }

        // Company Valuation: Net Equity + Infrastructure + Earnings Multiple + Stage & Certification Brand Value
        const assetVal = this.computeAssetValue();
        const annualEarnings = Math.max(0, (this.dailyProfit + this.dailyLoanPayment) * 365);
        const stageBonus = (this.game.stage - 1) * 25000;
        const certFlat = this.game.progression ? this.game.progression.getValuationFlatBonus() : 0;
        const certPct = this.game.progression ? this.game.progression.getValuationPctBonus() : 0;
        const debtOffset = this.getTotalDebtRemaining() * 0.5;
        const rawVal = Math.max(0, this.cash) + assetVal + annualEarnings * 0.45 + stageBonus + certFlat - debtOffset;
        this.companyValuation = Math.max(1000, Math.round(rawVal * (1 + certPct)));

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
            creditScore: Math.round(this.creditScore),
            activeLoans: this.activeLoans,
            loansPaidOff: this.loansPaidOff,
            nextLoanId: this.nextLoanId,
            lastRecordedDay: this._lastRecordedDay,
            history: this.history
        };
    }

    deserialize(data) {
        if (!data) return;
        this.cash = typeof data.cash === 'number' ? data.cash : STARTING_CASH;
        this.totalRevenueEarned = data.totalRevenueEarned || 0;
        this.totalExpensesPaid = data.totalExpensesPaid || 0;
        this.creditScore = typeof data.creditScore === 'number' ? data.creditScore : 590;
        this.activeLoans = Array.isArray(data.activeLoans) ? data.activeLoans : [];
        this.loansPaidOff = data.loansPaidOff || 0;
        this.nextLoanId = data.nextLoanId || 1;
        this._lastRecordedDay = data.lastRecordedDay || 0;
        if (data.history && Array.isArray(data.history.days)) {
            this.history = data.history;
        }
    }
}

