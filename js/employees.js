// Data Center Tycoon 3D - Employees, Hiring Pool, Training & Productivity Bonuses

import { EMPLOYEE_ROLES, FIRST_NAMES, LAST_NAMES } from './config.js';

export class EmployeeManager {
    constructor(game) {
        this.game = game;
        this.staff = [];
        this.candidates = [];
        this.nextEmpId = 1;
        this._refreshTimer = 0;
        this.refreshCandidates();
    }

    _randomName() {
        const f = FIRST_NAMES[Math.floor(Math.random() * FIRST_NAMES.length)];
        const l = LAST_NAMES[Math.floor(Math.random() * LAST_NAMES.length)];
        return `${f} ${l}`;
    }

    refreshCandidates() {
        const roles = Object.keys(EMPLOYEE_ROLES);
        this.candidates = roles.map(roleId => {
            const def = EMPLOYEE_ROLES[roleId];
            const variance = 0.88 + Math.random() * 0.28; // 88% to 116%
            const prod = Math.min(99, Math.round(def.baseProductivity * variance));
            const salary = Math.round(def.dailySalary * (0.9 + (prod - 75) * 0.008));
            const hireCost = Math.round(def.hireCost * (0.92 + Math.random() * 0.16));
            return {
                id: `cand_${Date.now()}_${Math.floor(Math.random() * 99999)}`,
                name: this._randomName(),
                roleId,
                level: 1,
                productivity: prod,
                dailySalary: salary,
                hireCost
            };
        });
    }

    hireCandidate(candidateId) {
        const idx = this.candidates.findIndex(c => c.id === candidateId);
        if (idx === -1) return { ok: false, msg: 'Candidate no longer available.' };
        const cand = this.candidates[idx];

        const maxStaff = this.game.infrastructure.staffCapacity;
        if (this.staff.length >= maxStaff) {
            return { ok: false, msg: `Office desk capacity reached (${this.staff.length}/${maxStaff}). Build an Operations Office first!` };
        }

        if (!this.game.economy.canAfford(cand.hireCost)) {
            return { ok: false, msg: `Need $${cand.hireCost.toLocaleString()} hiring bonus.` };
        }

        this.game.economy.spend(cand.hireCost, 'Staff Recruitment');
        const emp = {
            id: `emp_${this.nextEmpId++}`,
            name: cand.name,
            roleId: cand.roleId,
            level: 1,
            productivity: cand.productivity,
            dailySalary: cand.dailySalary,
            hiredDay: Math.floor(this.game.day)
        };
        this.staff.push(emp);

        // Immediately replace hired candidate slot with a fresh applicant of that role
        const def = EMPLOYEE_ROLES[cand.roleId];
        const prod = Math.min(99, Math.round(def.baseProductivity * (0.9 + Math.random() * 0.24)));
        this.candidates[idx] = {
            id: `cand_${Date.now()}_${Math.floor(Math.random() * 99999)}`,
            name: this._randomName(),
            roleId: cand.roleId,
            level: 1,
            productivity: prod,
            dailySalary: Math.round(def.dailySalary * (0.9 + (prod - 75) * 0.008)),
            hireCost: Math.round(def.hireCost * (0.92 + Math.random() * 0.16))
        };

        this.game.audio.playPurchase();
        return { ok: true, employee: emp };
    }

    getTrainCost(emp) {
        const def = EMPLOYEE_ROLES[emp.roleId] || EMPLOYEE_ROLES.it_tech;
        return Math.round(def.hireCost * 0.85 * emp.level);
    }

    trainEmployee(empId) {
        const emp = this.staff.find(e => e.id === empId);
        if (!emp) return { ok: false, msg: 'Employee not found.' };
        if (emp.level >= 5) return { ok: false, msg: 'Already at Senior Principal level (Lv 5).' };

        const cost = this.getTrainCost(emp);
        if (!this.game.economy.canAfford(cost)) {
            return { ok: false, msg: `Need $${cost.toLocaleString()} for certification training.` };
        }

        this.game.economy.spend(cost, 'Employee Training');
        emp.level += 1;
        emp.productivity = Math.min(135, emp.productivity + 11);
        emp.dailySalary = Math.round(emp.dailySalary * 1.15);
        this.game.audio.playUpgrade();
        return { ok: true, employee: emp };
    }

    fireEmployee(empId) {
        const idx = this.staff.findIndex(e => e.id === empId);
        if (idx === -1) return false;
        this.staff.splice(idx, 1);
        this.game.audio.playClick();
        return true;
    }

    getDailyPayroll() {
        let sum = 0;
        for (let i = 0; i < this.staff.length; i++) {
            sum += this.staff[i].dailySalary;
        }
        return sum;
    }

    // Aggregate facility bonuses scaled by each employee's productivity, level, Facility Managers, and Office boost
    getSummaryBonuses() {
        let mgrCount = 0;
        for (let i = 0; i < this.staff.length; i++) {
            if (this.staff[i].roleId === 'facility_mgr') {
                mgrCount += (this.staff[i].productivity / 100) * (1 + (this.staff[i].level - 1) * 0.25);
            }
        }
        const officeProd = this.game.infrastructure ? this.game.infrastructure.officeProductivityBonus : 0;
        const globalTeamBoost = 1 + Math.min(0.45, mgrCount * 0.08 + officeProd);

        const bonuses = {
            autoRepair: 0,       // health pts/day restored on servers
            serverPerf: 0,       // fraction
            networkBoost: 0,     // fraction
            uptimeBonus: 0,      // pct
            powerSave: 0,        // fraction
            gridEff: 0,          // fraction
            coolingBoost: 0,     // fraction
            securityBonus: 0,    // flat rating
            maintDiscount: 0,    // fraction
            teamProductivityPct: Math.round(globalTeamBoost * 100)
        };

        for (let i = 0; i < this.staff.length; i++) {
            const e = this.staff[i];
            const weight = (e.productivity / 100) * (1 + (e.level - 1) * 0.22) * globalTeamBoost;

            if (e.roleId === 'it_tech') {
                bonuses.autoRepair += 2.8 * weight;
                bonuses.serverPerf += 0.04 * weight;
            } else if (e.roleId === 'net_eng') {
                bonuses.networkBoost += 0.12 * weight;
                bonuses.uptimeBonus += 0.35 * weight;
            } else if (e.roleId === 'elec_eng') {
                bonuses.powerSave += 0.05 * weight;
                bonuses.gridEff += 0.08 * weight;
            } else if (e.roleId === 'cool_spec') {
                bonuses.coolingBoost += 0.14 * weight;
            } else if (e.roleId === 'security_guard') {
                bonuses.securityBonus += 18 * weight;
            } else if (e.roleId === 'facility_mgr') {
                bonuses.maintDiscount += 0.07 * weight;
            }
        }

        // Clamp soft caps so economy remains balanced
        bonuses.serverPerf = Math.min(0.45, bonuses.serverPerf);
        bonuses.powerSave = Math.min(0.32, bonuses.powerSave);
        bonuses.gridEff = Math.min(0.50, bonuses.gridEff);
        bonuses.coolingBoost = Math.min(0.85, bonuses.coolingBoost);
        bonuses.maintDiscount = Math.min(0.32, bonuses.maintDiscount);
        return bonuses;
    }

    getBonus(key) {
        const b = this.getSummaryBonuses();
        return b[key] || 0;
    }

    update(dtDays) {
        this._refreshTimer += dtDays;
        if (this._refreshTimer >= 6) {
            this._refreshTimer = 0;
            this.refreshCandidates();
        }
    }

    serialize() {
        return {
            nextEmpId: this.nextEmpId,
            staff: this.staff,
            candidates: this.candidates
        };
    }

    deserialize(data) {
        if (!data) return;
        this.nextEmpId = data.nextEmpId || 1;
        this.staff = Array.isArray(data.staff) ? data.staff : [];
        if (Array.isArray(data.candidates) && data.candidates.length > 0) {
            this.candidates = data.candidates;
        } else {
            this.refreshCandidates();
        }
    }
}
