// Data Center Tycoon 3D - Customer Contracts, SLA Monitoring & Demand Marketplace

import { CONTRACT_TERM_OPTIONS, CUSTOMER_CATEGORIES, SLA_TIERS } from './config.js';

function randInt(min, max) {
    return Math.floor(min + Math.random() * (max - min + 1));
}

export class CustomerManager {
    constructor(game) {
        this.game = game;
        this.activeContracts = [];
        this.availableOffers = [];
        this.nextContractId = 1;
        this._offerTimer = 0;
    }

    generateOffer(categoryId = null, isVip = false) {
        const eligibleCats = Object.values(CUSTOMER_CATEGORIES).filter(c => {
            if (c.id === 'ai_corp' && !this.game.research.has('ai_infra') && this.game.stage < 3) return false;
            return c.minStage <= this.game.stage;
        });
        const cat = categoryId
            ? CUSTOMER_CATEGORIES[categoryId]
            : eligibleCats[Math.floor(Math.random() * eligibleCats.length)] || CUSTOMER_CATEGORIES.small_biz;

        const name = cat.names[Math.floor(Math.random() * cat.names.length)];
        const suffix = isVip ? ' (VIP SLA)' : '';
        const scale = isVip ? 1.35 : (0.85 + Math.random() * 0.35);

        const reqCompute = Math.round(randInt(cat.computeRange[0], cat.computeRange[1]) * scale);
        const reqRam = Math.round((randInt(cat.ramRange[0], cat.ramRange[1]) * scale) / 16) * 16;
        const reqStorage = Math.round(randInt(cat.storageRange[0], cat.storageRange[1]) * scale);
        const reqBandwidth = Math.round(randInt(cat.bandwidthRange[0], cat.bandwidthRange[1]) * scale);
        const durationDays = randInt(cat.durationDays[0], cat.durationDays[1]);

        // Fair lucrative daily payout based on resources demanded & category margin
        const resourceValue = reqCompute * 18.5 + reqRam * 1.15 + reqStorage * 3.4 + reqBandwidth * 7.2;
        const dailyPayment = Math.round(resourceValue * cat.payMultiplier * (isVip ? 1.32 : 1.0));
        const signingBonus = Math.round(cat.signingBonus * (isVip ? 1.75 : 1.0));

        return {
            id: `offer_${this.nextContractId++}`,
            companyName: `${name}${suffix}`,
            categoryId: cat.id,
            categoryName: cat.name,
            reqCompute,
            reqRam,
            reqStorage,
            reqBandwidth,
            minUptime: cat.minUptime,
            minSecurity: cat.minSecurity,
            dailyPayment,
            signingBonus,
            durationDays,
            daysRemaining: durationDays,
            satisfaction: 92,
            slaMet: true,
            isVip
        };
    }

    seedStarterState() {
        this.activeContracts = [];
        this.availableOffers = [];

        // Entry-level contracts sized for a brand-new 1-rack startup (1–2 Basic Servers)
        this.availableOffers.push(
            {
                id: `offer_${this.nextContractId++}`,
                companyName: 'Local Cafe POS Hosting',
                categoryId: 'small_biz',
                categoryName: 'Small Business',
                reqCompute: 10,
                reqRam: 32,
                reqStorage: 4,
                reqBandwidth: 4,
                minUptime: 95.0,
                minSecurity: 0,
                dailyPayment: 390,
                signingBonus: 950,
                durationDays: 22,
                daysRemaining: 22,
                satisfaction: 92,
                slaMet: true,
                isVip: false
            },
            {
                id: `offer_${this.nextContractId++}`,
                companyName: 'Northstar Retail Web',
                categoryId: 'small_biz',
                categoryName: 'Small Business',
                reqCompute: 22,
                reqRam: 64,
                reqStorage: 8,
                reqBandwidth: 8,
                minUptime: 95.5,
                minSecurity: 0,
                dailyPayment: 720,
                signingBonus: 1500,
                durationDays: 28,
                daysRemaining: 28,
                satisfaction: 92,
                slaMet: true,
                isVip: false
            }
        );
        this.refreshOffers(false);
    }

    refreshOffers(forceFull = false) {
        const targetCount = Math.min(8, 4 + this.game.stage);
        if (forceFull) {
            this.availableOffers = [];
        }
        while (this.availableOffers.length < targetCount) {
            // Ensure early players always see approachable Small Business + stretch Enterprise offers
            let forcedCat = null;
            if (this.availableOffers.length === 0) forcedCat = 'small_biz';
            else if (this.availableOffers.length === 1 && this.game.stage === 1) forcedCat = 'enterprise';
            this.availableOffers.push(this.generateOffer(forcedCat, false));
        }
    }

    getAllocatedResources() {
        let compute = 0, ram = 0, storage = 0, bandwidth = 0;
        for (let i = 0; i < this.activeContracts.length; i++) {
            const c = this.activeContracts[i];
            compute += c.reqCompute;
            ram += c.reqRam;
            storage += c.reqStorage;
            bandwidth += c.reqBandwidth;
        }
        return { compute, ram, storage, bandwidth };
    }

    checkOfferEligibility(offer) {
        const srv = this.game.servers.totals || { compute: 0, ram: 0, storage: 0 };
        const infra = this.game.infrastructure;
        const alloc = this.getAllocatedResources();

        const freeCompute = Math.max(0, srv.compute - alloc.compute);
        const freeRam = Math.max(0, srv.ram - alloc.ram);
        const freeStorage = Math.max(0, srv.storage - alloc.storage);
        const freeBw = Math.max(0, infra.networkGbps - alloc.bandwidth);

        const missing = [];
        if (freeCompute < offer.reqCompute * 0.85) missing.push(`Compute (${Math.round(freeCompute)}/${offer.reqCompute})`);
        if (freeRam < offer.reqRam * 0.85) missing.push(`RAM (${Math.round(freeRam)}/${offer.reqRam} GB)`);
        if (freeStorage < offer.reqStorage * 0.85) missing.push(`Storage (${Math.round(freeStorage)}/${offer.reqStorage} TB)`);
        if (freeBw < offer.reqBandwidth * 0.85) missing.push(`Network (${Math.round(freeBw)}/${offer.reqBandwidth} Gbps)`);
        if (infra.securityRating < offer.minSecurity) missing.push(`Security (${infra.securityRating}/${offer.minSecurity})`);

        return {
            canSign: missing.length === 0,
            missing,
            freeCompute,
            freeRam,
            freeStorage,
            freeBw
        };
    }

    previewNegotiatedTerms(offer, slaTierId = 'standard', termOptId = 'standard') {
        const sla = SLA_TIERS[slaTierId] || SLA_TIERS.standard;
        const term = CONTRACT_TERM_OPTIONS[termOptId] || CONTRACT_TERM_OPTIONS.standard;
        const minUptime = Math.min(99.65, Number((offer.minUptime + sla.uptimeAdd).toFixed(2)));
        const dailyPayment = Math.round(offer.dailyPayment * sla.payMult * term.payMult);
        const durationDays = Math.max(10, Math.round(offer.durationDays * term.durationMult));
        return {
            slaTierId: sla.id,
            slaLabel: sla.label,
            termOptId: term.id,
            termLabel: term.label,
            minUptime,
            dailyPayment,
            durationDays,
            breachPenaltyMult: sla.breachPenaltyMult,
            cancelFeeMult: term.cancelFeeMult
        };
    }

    signContract(offerId, slaTierId = 'standard', termOptId = 'standard') {
        const idx = this.availableOffers.findIndex(o => o.id === offerId);
        if (idx === -1) return { ok: false, msg: 'Contract offer expired.' };
        const offer = this.availableOffers[idx];

        const check = this.checkOfferEligibility(offer);
        if (!check.canSign) {
            return { ok: false, msg: `Insufficient free capacity: ${check.missing.join(', ')}` };
        }

        const terms = this.previewNegotiatedTerms(offer, slaTierId, termOptId);

        this.availableOffers.splice(idx, 1);
        const active = {
            ...offer,
            slaTierId: terms.slaTierId,
            slaLabel: terms.slaLabel,
            termOptId: terms.termOptId,
            minUptime: terms.minUptime,
            dailyPayment: terms.dailyPayment,
            durationDays: terms.durationDays,
            daysRemaining: terms.durationDays,
            breachPenaltyMult: terms.breachPenaltyMult,
            cancelFeeMult: terms.cancelFeeMult,
            satisfaction: 94,
            slaMet: true
        };
        this.activeContracts.push(active);
        this.game.economy.earn(active.signingBonus, 'Contract Signing Bonus');
        this.game.audio.playPurchase();
        this.game.notify(`Signed ${active.companyName} (${terms.slaLabel})! +$${active.signingBonus.toLocaleString()} bonus.`, 'success');

        // Refill marketplace slot
        this.availableOffers.push(this.generateOffer(null, false));
        return { ok: true, contract: active };
    }

    cancelContract(contractId) {
        const idx = this.activeContracts.findIndex(c => c.id === contractId);
        if (idx === -1) return false;
        const [removed] = this.activeContracts.splice(idx, 1);
        const feeMult = removed.cancelFeeMult || 2.0;
        const penalty = Math.round(removed.dailyPayment * feeMult);
        this.game.economy.spend(Math.min(this.game.economy.cash, penalty), 'Early Contract Termination');
        this.game.audio.playClick();
        this.game.notify(`Terminated ${removed.companyName} contract (-$${penalty.toLocaleString()} fee).`, 'warning');
        return true;
    }

    getFinancialSummary() {
        const srv = this.game.servers.totals || { compute: 1 };
        const alloc = this.getAllocatedResources();
        const certBonus = this.game.progression ? this.game.progression.getContractPayoutBonus() : 0;
        const soc2Bonus = this.game.progression ? this.game.progression.getGovEnterpriseBonus() : 0;

        let dailyRevenue = 0;
        let avgSat = 100;

        for (let i = 0; i < this.activeContracts.length; i++) {
            const c = this.activeContracts[i];
            const slaFactor = c.slaMet ? (0.85 + 0.15 * (c.satisfaction / 100)) : Math.max(0.25, (c.satisfaction / 100) * 0.65);
            const isHighSec = ['enterprise', 'government', 'ai_corp'].includes(c.categoryId);
            const prestigeMult = 1 + certBonus + (isHighSec ? soc2Bonus : 0);
            dailyRevenue += c.dailyPayment * slaFactor * prestigeMult;
        }
        if (this.activeContracts.length > 0) {
            avgSat = this.activeContracts.reduce((acc, c) => acc + c.satisfaction, 0) / this.activeContracts.length;
        }

        const utilRatio = srv.compute > 0 ? Math.min(1.25, alloc.compute / srv.compute) : 0;
        return {
            dailyRevenue,
            avgSatisfaction: Math.round(avgSat),
            utilizationRatio: Math.min(1, utilRatio),
            utilizationPct: Math.min(100, Math.round(utilRatio * 100)),
            allocated: alloc
        };
    }

    update(dtDays) {
        const srv = this.game.servers.totals || { compute: 0, ram: 0, storage: 0 };
        const infra = this.game.infrastructure;
        const alloc = this.getAllocatedResources();

        const computeOk = srv.compute >= alloc.compute * 0.92;
        const ramOk = srv.ram >= alloc.ram * 0.92;
        const storageOk = srv.storage >= alloc.storage * 0.92;
        const bwOk = infra.networkGbps >= alloc.bandwidth * 0.92;
        const thermalOk = !infra.isCriticalTemp;
        const powerOk = !infra.blackout && !infra.isPowerOverloaded;

        const expired = [];
        for (let i = this.activeContracts.length - 1; i >= 0; i--) {
            const c = this.activeContracts[i];
            c.daysRemaining -= dtDays;

            const uptimeOk = infra.uptimePct >= c.minUptime - 0.6;
            const secOk = infra.securityRating >= c.minSecurity;
            c.slaMet = computeOk && ramOk && storageOk && bwOk && uptimeOk && secOk && thermalOk && powerOk;

            if (c.slaMet) {
                c.satisfaction = Math.min(100, c.satisfaction + 4.2 * dtDays);
            } else {
                const breachMult = c.breachPenaltyMult || 1.0;
                const drop = (infra.blackout ? 18 : 7.5) * breachMult * dtDays;
                c.satisfaction = Math.max(0, c.satisfaction - drop);
            }

            if (c.satisfaction <= 12) {
                this.activeContracts.splice(i, 1);
                this.game.economy.adjustCreditScore(-8);
                this.game.notify(`${c.companyName} cancelled their contract due to repeated SLA breaches!`, 'danger');
                this.game.audio.playAlert();
                continue;
            }

            if (c.daysRemaining <= 0) {
                if (c.satisfaction >= 72) {
                    // Auto-renew with loyalty bonus!
                    const bonus = Math.round(c.dailyPayment * 2.5);
                    c.daysRemaining = c.durationDays;
                    this.game.economy.earn(bonus, 'Contract Renewal Bonus');
                    this.game.notify(`${c.companyName} renewed their contract! +$${bonus.toLocaleString()} loyalty bonus.`, 'success');
                } else {
                    expired.push(c.companyName);
                    this.activeContracts.splice(i, 1);
                }
            }
        }

        if (expired.length > 0) {
            this.game.notify(`Contracts completed without renewal: ${expired.join(', ')}.`, 'warning');
        }

        // Refresh marketplace pool periodically
        this._offerTimer += dtDays;
        if (this._offerTimer >= 7) {
            this._offerTimer = 0;
            if (this.availableOffers.length > 2) this.availableOffers.shift();
            this.refreshOffers(false);
        }
    }

    serialize() {
        return {
            nextContractId: this.nextContractId,
            activeContracts: this.activeContracts,
            availableOffers: this.availableOffers
        };
    }

    deserialize(data) {
        if (!data) return;
        this.nextContractId = data.nextContractId || 1;
        this.activeContracts = Array.isArray(data.activeContracts) ? data.activeContracts : [];
        this.availableOffers = Array.isArray(data.availableOffers) ? data.availableOffers : [];
        if (this.availableOffers.length === 0) this.refreshOffers(true);
    }
}
