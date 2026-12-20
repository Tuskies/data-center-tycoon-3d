// Data Center Tycoon 3D - Certifications (Tier I-IV / SOC2 / LEED), Achievements & Rival Leaderboard

import { ACHIEVEMENTS, CERTIFICATIONS, RIVAL_COMPANIES } from './config.js';

export class ProgressionManager {
    constructor(game) {
        this.game = game;
        this.earnedCertIds = [];
        this.unlockedAchievements = [];
        this.highUptimeStreakDays = 0;
        this.lastKnownRank = RIVAL_COMPANIES.length + 1;
        this._checkAccum = 0;
    }

    hasCert(certId) {
        return this.earnedCertIds.includes(certId);
    }

    hasAchievement(achId) {
        return this.unlockedAchievements.includes(achId);
    }

    // Evaluate live eligibility for each certification
    checkCertEligibility(certId) {
        const infra = this.game.infrastructure;
        const srv = this.game.servers.totals || { rackCount: 0, counts: { total: 0 } };
        const bldgs = this.game.buildingMgr.buildings;
        const staff = this.game.employees.staff;

        const hasUps = bldgs.some(b => b.typeId === 'ups_system' || b.typeId === 'battery_room');
        const hasSecHub = bldgs.some(b => b.typeId === 'security_system');
        const hasSecGuard = staff.some(e => e.roleId === 'security_guard');
        const coolingSurplus = infra.coolingCapKW >= Math.max(6, infra.heatGenKW * 1.2);
        const genCoverage = infra.backupPowerKW >= Math.max(8, infra.powerDemandKW * 0.75);
        const fullBackup = (infra.backupPowerKW + infra.upsBufferKW) >= Math.max(12, infra.powerDemandKW);

        if (certId === 'tier_1') {
            return srv.rackCount >= 1 && srv.counts.total >= 2 && infra.uptimePct >= 96.0;
        }
        if (certId === 'tier_2') {
            return this.hasCert('tier_1') && hasUps && coolingSurplus && infra.uptimePct >= 98.0;
        }
        if (certId === 'tier_3') {
            return this.hasCert('tier_2') && genCoverage && staff.length >= 2 && infra.uptimePct >= 99.0;
        }
        if (certId === 'tier_4') {
            return this.hasCert('tier_3') && fullBackup && infra.securityRating >= 75 && infra.uptimePct >= 99.5;
        }
        if (certId === 'iso_soc2') {
            return infra.securityRating >= 80 && hasSecHub && hasSecGuard;
        }
        if (certId === 'leed_green') {
            return this.game.research.has('renewable_energy') && (infra.aisleEfficiencyBonusPct || 0) >= 10;
        }
        return false;
    }

    claimCertification(certId) {
        if (this.hasCert(certId)) return { ok: false, msg: 'Already certified.' };
        const def = CERTIFICATIONS.find(c => c.id === certId);
        if (!def) return { ok: false, msg: 'Unknown certification.' };
        if (!this.checkCertEligibility(certId)) {
            return { ok: false, msg: `Requirements not met: ${def.reqText}` };
        }
        this.earnedCertIds.push(certId);
        if (def.creditBonus) {
            this.game.economy.adjustCreditScore(def.creditBonus);
        }
        this.game.audio.playResearchComplete();
        this.game.notify(`Certified: ${def.name}! (${def.rewardText})`, 'success');
        return { ok: true, cert: def };
    }

    // Balanced cumulative certification & achievement modifiers (with soft caps!)
    getContractPayoutBonus() {
        let sum = 0;
        CERTIFICATIONS.forEach(c => {
            if (this.hasCert(c.id) && c.payoutBonus) sum += c.payoutBonus;
        });
        sum += this.getAchievementPerk('contractRev');
        return Math.min(0.42, sum);
    }

    getGovEnterpriseBonus() {
        return this.hasCert('iso_soc2') ? 0.12 : 0;
    }

    getElecDiscount() {
        let disc = this.hasCert('leed_green') ? 0.10 : 0;
        disc += this.getAchievementPerk('elecDisc');
        return Math.min(0.16, disc);
    }

    getValuationFlatBonus() {
        let sum = 0;
        CERTIFICATIONS.forEach(c => {
            if (this.hasCert(c.id) && c.valuationBonus) sum += c.valuationBonus;
        });
        return sum;
    }

    getValuationPctBonus() {
        return this.hasCert('leed_green') ? 0.10 : 0;
    }

    getAchievementPerk(key) {
        let sum = 0;
        ACHIEVEMENTS.forEach(a => {
            if (this.hasAchievement(a.id) && a.perkKey === key) sum += a.perkVal;
        });
        return sum;
    }

    // Competitor Leaderboard & Live Market Share
    getLeaderboard() {
        const econ = this.game.economy;
        const srv = this.game.servers.totals || { compute: 0 };
        const globalTotals = this.game.getGlobalRegionTotals();
        const day = Math.max(1, this.game.day);

        // Player composite Cloud Infrastructure Power Score
        const playerScore = Math.max(
            5,
            Math.round(
                srv.compute * 1.45 +
                (econ.companyValuation / 2200) +
                globalTotals.count * 650 +
                this.earnedCertIds.length * 90 +
                this.game.customers.activeContracts.length * 25
            )
        );

        const entries = RIVAL_COMPANIES.map(r => ({
            id: r.id,
            name: r.name,
            hq: r.hq,
            score: Math.round(r.baseScore + day * r.growthPerDay),
            isPlayer: false
        }));

        entries.push({
            id: 'player',
            name: this.game.companyName,
            hq: 'Your Campus HQ',
            score: playerScore,
            isPlayer: true
        });

        entries.sort((a, b) => b.score - a.score);
        const totalScore = entries.reduce((acc, e) => acc + e.score, 0) || 1;
        let playerRank = entries.length;
        let playerSharePct = 0;

        entries.forEach((e, idx) => {
            e.rank = idx + 1;
            e.sharePct = Number(((e.score / totalScore) * 100).toFixed(1));
            if (e.isPlayer) {
                playerRank = e.rank;
                playerSharePct = e.sharePct;
            }
        });

        return { entries, playerRank, playerSharePct, playerScore };
    }

    _unlockAchievement(ach) {
        if (this.hasAchievement(ach.id)) return;
        this.unlockedAchievements.push(ach.id);
        if (ach.rewardCash) {
            this.game.economy.earn(ach.rewardCash, `Achievement: ${ach.name}`);
        }
        if (ach.perkKey === 'creditFlat') {
            this.game.economy.adjustCreditScore(ach.perkVal);
        }
        this.game.audio.playResearchComplete();
        this.game.notify(`Trophy Unlocked: ${ach.name} (${ach.rewardText})`, 'success');
    }

    update(dtDays) {
        const infra = this.game.infrastructure;
        const econ = this.game.economy;
        const srv = this.game.servers.totals || { counts: { total: 0 } };

        // Track consecutive 99.5%+ uptime streak while hosting paying clients
        if (this.game.customers.activeContracts.length > 0 && infra.uptimePct >= 99.5 && !infra.blackout) {
            this.highUptimeStreakDays += dtDays;
        } else if (infra.uptimePct < 99.0) {
            this.highUptimeStreakDays = 0;
        }

        // Throttle full achievement/rank audit cleanly (twice per game day)
        this._checkAccum += dtDays;
        if (this._checkAccum < 0.35) return;
        this._checkAccum = 0;

        // Check leaderboard overtake
        const lb = this.getLeaderboard();
        if (lb.playerRank < this.lastKnownRank) {
            const passed = lb.entries[lb.playerRank]; // entry directly below player now
            if (passed && !passed.isPlayer) {
                this.game.notify(`Market Milestone! You surpassed ${passed.name} to reach Rank #${lb.playerRank} (${lb.playerSharePct}% share)!`, 'success');
                this.game.audio.playUpgrade();
            }
        }
        this.lastKnownRank = lb.playerRank;

        // Check all 12 achievements
        const aiServers = this.game.servers.getAllServers().filter(x => x.server.typeId === 'ai').length;
        const checks = {
            first_boot: srv.counts.total >= 1,
            first_profit: econ.dailyProfit > 10 && this.game.customers.activeContracts.length >= 1,
            thermal_arch: (infra.aisleEfficiencyBonusPct || 0) >= 10,
            credit_star: econ.loansPaidOff >= 1 || econ.creditScore >= 700,
            six_figures: econ.companyValuation >= 100000,
            zero_downtime: this.highUptimeStreakDays >= 10,
            full_team: this.game.employees.staff.length >= 6,
            green_campus: this.game.research.has('renewable_energy') && this.hasCert('leed_green'),
            millionaire: econ.companyValuation >= 1000000,
            tier_four: this.hasCert('tier_4'),
            ai_cluster: aiServers >= 4,
            global_king: lb.playerRank === 1
        };

        ACHIEVEMENTS.forEach(ach => {
            if (!this.hasAchievement(ach.id) && checks[ach.id]) {
                this._unlockAchievement(ach);
            }
        });
    }

    serialize() {
        return {
            earnedCertIds: [...this.earnedCertIds],
            unlockedAchievements: [...this.unlockedAchievements],
            highUptimeStreakDays: Number(this.highUptimeStreakDays.toFixed(2)),
            lastKnownRank: this.lastKnownRank
        };
    }

    deserialize(data) {
        if (!data) return;
        this.earnedCertIds = Array.isArray(data.earnedCertIds) ? [...data.earnedCertIds] : [];
        this.unlockedAchievements = Array.isArray(data.unlockedAchievements) ? [...data.unlockedAchievements] : [];
        this.highUptimeStreakDays = typeof data.highUptimeStreakDays === 'number' ? data.highUptimeStreakDays : 0;
        this.lastKnownRank = typeof data.lastKnownRank === 'number' ? data.lastKnownRank : (RIVAL_COMPANIES.length + 1);
    }
}
