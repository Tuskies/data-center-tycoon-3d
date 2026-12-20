// Data Center Tycoon 3D - Animated Walking 3D Staff, Technicians & Live Rack Repair FX

import * as THREE from 'three';
import { FLOOR_ZONES, TILE_SIZE } from './config.js';

const ROLE_COLORS = {
    it_tech: { vest: 0x06b6d4, helmet: 0x38bdf8 },
    net_eng: { vest: 0x2563eb, helmet: 0x60a5fa },
    elec_eng: { vest: 0xd97706, helmet: 0xfbbf24 },
    cool_spec: { vest: 0x0284c7, helmet: 0x7dd3fc },
    security_guard: { vest: 0x059669, helmet: 0x10b981 },
    facility_mgr: { vest: 0x475569, helmet: 0xe2e8f0 }
};

export class Staff3DManager {
    constructor(scene, game) {
        this.scene = scene;
        this.game = game;
        this.group = new THREE.Group();
        this.scene.add(this.group);

        this.agents = new Map(); // empId -> { mesh, leftLeg, rightLeg, leftArm, rightArm, workHalo, pos, target, state, timer, roleId, targetBuildingId }
        this.maxVisibleAgents = 16;
    }

    _createWorkerMesh(roleId) {
        const colors = ROLE_COLORS[roleId] || ROLE_COLORS.it_tech;
        const root = new THREE.Group();

        const pantsMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.75 });
        const vestMat = new THREE.MeshStandardMaterial({ color: colors.vest, roughness: 0.5, metalness: 0.2 });
        const skinMat = new THREE.MeshStandardMaterial({ color: 0xe2b89b, roughness: 0.65 });
        const helmetMat = new THREE.MeshStandardMaterial({ color: colors.helmet, roughness: 0.32, metalness: 0.35 });

        // Legs (pivoted at hip)
        const legGeo = new THREE.BoxGeometry(0.14, 0.56, 0.14);
        const leftLeg = new THREE.Mesh(legGeo, pantsMat);
        leftLeg.position.set(-0.1, 0.28, 0);
        leftLeg.castShadow = true;
        root.add(leftLeg);

        const rightLeg = new THREE.Mesh(legGeo, pantsMat);
        rightLeg.position.set(0.1, 0.28, 0);
        rightLeg.castShadow = true;
        root.add(rightLeg);

        // Torso with high-vis role jacket
        const torso = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.56, 0.24), vestMat);
        torso.position.y = 0.84;
        torso.castShadow = true;
        root.add(torso);

        // Arms
        const armGeo = new THREE.BoxGeometry(0.12, 0.46, 0.12);
        const leftArm = new THREE.Mesh(armGeo, vestMat);
        leftArm.position.set(-0.28, 0.84, 0);
        root.add(leftArm);

        const rightArm = new THREE.Mesh(armGeo, vestMat);
        rightArm.position.set(0.28, 0.84, 0);
        root.add(rightArm);

        // Head & safety cap/headset
        const head = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.26, 0.26), skinMat);
        head.position.y = 1.28;
        head.castShadow = true;
        root.add(head);

        const cap = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.17, 0.11, 10), helmetMat);
        cap.position.y = 1.43;
        root.add(cap);

        // Glowing tablet + repair/inspection ring shown when servicing equipment
        const workHalo = new THREE.Group();
        const tablet = new THREE.Mesh(
            new THREE.BoxGeometry(0.22, 0.16, 0.03),
            new THREE.MeshBasicMaterial({ color: 0x38bdf8 })
        );
        tablet.position.set(0, 0.96, 0.28);
        tablet.rotation.x = -0.35;
        workHalo.add(tablet);

        const ring = new THREE.Mesh(
            new THREE.RingGeometry(0.32, 0.42, 16),
            new THREE.MeshBasicMaterial({ color: colors.helmet, transparent: true, opacity: 0.7, side: THREE.DoubleSide })
        );
        ring.rotation.x = -Math.PI / 2;
        ring.position.y = 0.05;
        workHalo.add(ring);
        workHalo.visible = false;
        root.add(workHalo);

        return { mesh: root, leftLeg, rightLeg, leftArm, rightArm, workHalo };
    }

    _pickTargetForRole(roleId) {
        const bldgs = this.game.buildingMgr.buildings;

        // 1. IT Technicians prioritize warning/critical/degraded racks!
        if (roleId === 'it_tech') {
            const degradedRack = bldgs.find(b =>
                b.typeId === 'server_rack' &&
                b.servers &&
                b.servers.some(s => s.status === 'critical' || s.status === 'warning' || s.health < 85)
            );
            if (degradedRack) {
                return { x: degradedRack.worldX, z: degradedRack.worldZ + 1.45, buildingId: degradedRack.id, urgent: true };
            }
            const racks = bldgs.filter(b => b.typeId === 'server_rack');
            if (racks.length > 0) {
                const pick = racks[Math.floor(Math.random() * racks.length)];
                return { x: pick.worldX + (Math.random() - 0.5) * 0.6, z: pick.worldZ + 1.4, buildingId: pick.id };
            }
        }

        // 2. Cooling specialists visit CRACs or hottest racks
        if (roleId === 'cool_spec') {
            const targets = bldgs.filter(b => b.typeId === 'cooling_unit' || b.typeId === 'server_rack');
            if (targets.length > 0) {
                const pick = targets[Math.floor(Math.random() * targets.length)];
                return { x: pick.worldX + 1.35, z: pick.worldZ, buildingId: pick.id };
            }
        }

        // 3. Electrical engineers check UPS, Battery Rooms, Transformers, Generators
        if (roleId === 'elec_eng') {
            const targets = bldgs.filter(b => ['ups_system', 'battery_room', 'transformer', 'generator'].includes(b.typeId));
            if (targets.length > 0) {
                const pick = targets[Math.floor(Math.random() * targets.length)];
                return { x: pick.worldX, z: pick.worldZ + 1.65, buildingId: pick.id };
            }
        }

        // 4. Network engineers visit Switches & Edge Routers
        if (roleId === 'net_eng') {
            const targets = bldgs.filter(b => b.typeId === 'network_switch' || b.typeId === 'edge_router' || b.typeId === 'server_rack');
            if (targets.length > 0) {
                const pick = targets[Math.floor(Math.random() * targets.length)];
                return { x: pick.worldX, z: pick.worldZ + 1.35, buildingId: pick.id };
            }
        }

        // 5. Security guards patrol Security Hubs & main hall entrance
        if (roleId === 'security_guard') {
            const hubs = bldgs.filter(b => b.typeId === 'security_system');
            if (hubs.length > 0 && Math.random() < 0.6) {
                const pick = hubs[Math.floor(Math.random() * hubs.length)];
                return { x: pick.worldX, z: pick.worldZ + 1.3, buildingId: pick.id };
            }
            return { x: (Math.random() - 0.5) * 16, z: 7.5 + (Math.random() - 0.5) * 1.5, buildingId: null };
        }

        // 6. Facility managers & fallback: patrol Offices or unlocked indoor floor tiles
        const offices = bldgs.filter(b => b.typeId === 'office');
        if (offices.length > 0 && Math.random() < 0.55) {
            const pick = offices[Math.floor(Math.random() * offices.length)];
            return { x: pick.worldX, z: pick.worldZ + 2.2, buildingId: pick.id };
        }

        const indoorZones = this.game.unlockedZones
            .map(id => FLOOR_ZONES[id])
            .filter(z => z && z.zoneType === 'indoor');
        const zone = indoorZones[Math.floor(Math.random() * indoorZones.length)] || FLOOR_ZONES.main_hall;
        const rx = (zone.minX + 1 + Math.random() * Math.max(1, zone.maxX - zone.minX - 2)) * TILE_SIZE;
        const rz = (zone.minZ + 1 + Math.random() * Math.max(1, zone.maxZ - zone.minZ - 2)) * TILE_SIZE;
        return { x: rx, z: rz, buildingId: null };
    }

    syncWithRoster(staffList) {
        const visibleStaff = staffList.slice(0, this.maxVisibleAgents);
        const keepIds = new Set(visibleStaff.map(e => e.id));

        // Remove dismissed staff meshes
        for (const [id, agent] of this.agents.entries()) {
            if (!keepIds.has(id)) {
                this.group.remove(agent.mesh);
                this.agents.delete(id);
            }
        }

        // Add newly hired staff meshes
        visibleStaff.forEach(emp => {
            if (this.agents.has(emp.id)) return;
            const parts = this._createWorkerMesh(emp.roleId);
            const startX = (Math.random() - 0.5) * 8;
            const startZ = 6.5 + (Math.random() - 0.5) * 2;
            parts.mesh.position.set(startX, 0.12, startZ);
            this.group.add(parts.mesh);

            const target = this._pickTargetForRole(emp.roleId);
            this.agents.set(emp.id, {
                ...parts,
                roleId: emp.roleId,
                pos: new THREE.Vector3(startX, 0.12, startZ),
                target: new THREE.Vector3(target.x, 0.12, target.z),
                targetBuildingId: target.buildingId,
                state: 'walking',
                timer: 0,
                phase: Math.random() * Math.PI * 2
            });
        });
    }

    clearAll() {
        for (const agent of this.agents.values()) {
            this.group.remove(agent.mesh);
        }
        this.agents.clear();
    }

    update(dt, elapsed) {
        const staff = this.game.employees ? this.game.employees.staff : [];
        if (staff.length !== this.agents.size && !(staff.length > this.maxVisibleAgents && this.agents.size === this.maxVisibleAgents)) {
            this.syncWithRoster(staff);
        }

        const speedMult = this.game.speed === 0 ? 0 : Math.min(2.2, 0.6 + this.game.speed * 0.45);
        const moveSpeed = 2.6 * speedMult;

        for (const agent of this.agents.values()) {
            if (this.game.speed === 0) continue;

            if (agent.state === 'walking') {
                agent.workHalo.visible = false;
                const dx = agent.target.x - agent.pos.x;
                const dz = agent.target.z - agent.pos.z;
                const dist = Math.hypot(dx, dz);

                if (dist < 0.25) {
                    agent.state = 'working';
                    agent.timer = 2.6 + Math.random() * 2.4;
                    agent.leftLeg.rotation.x = 0;
                    agent.rightLeg.rotation.x = 0;
                    agent.leftArm.rotation.x = -0.55;
                    agent.rightArm.rotation.x = -0.55;
                } else {
                    const step = Math.min(dist, moveSpeed * dt);
                    agent.pos.x += (dx / dist) * step;
                    agent.pos.z += (dz / dist) * step;
                    agent.mesh.position.set(agent.pos.x, 0.12 + Math.abs(Math.sin(elapsed * 8 + agent.phase)) * 0.04, agent.pos.z);

                    // Smooth turn toward walking direction
                    const desiredYaw = Math.atan2(dx, dz);
                    agent.mesh.rotation.y = desiredYaw;

                    // Limb walk swing
                    const swing = Math.sin(elapsed * 8.5 + agent.phase) * 0.55;
                    agent.leftLeg.rotation.x = swing;
                    agent.rightLeg.rotation.x = -swing;
                    agent.leftArm.rotation.x = -swing * 0.6;
                    agent.rightArm.rotation.x = swing * 0.6;
                }
            } else {
                // Working / inspecting equipment with glowing tablet & halo
                agent.workHalo.visible = true;
                agent.workHalo.children[1].rotation.z = elapsed * 2.5;
                agent.mesh.position.y = 0.12;

                // Subtle local technician repair boost on the target rack!
                if (agent.roleId === 'it_tech' && agent.targetBuildingId) {
                    const b = this.game.buildingMgr.getById(agent.targetBuildingId);
                    if (b && b.servers) {
                        b.servers.forEach(s => {
                            if (s.health < 100) s.health = Math.min(100, s.health + dt * 2.2);
                        });
                    }
                }

                agent.timer -= dt * Math.max(0.5, this.game.speed * 0.6);
                if (agent.timer <= 0) {
                    const next = this._pickTargetForRole(agent.roleId);
                    agent.target.set(next.x, 0.12, next.z);
                    agent.targetBuildingId = next.buildingId;
                    agent.state = 'walking';
                }
            }
        }
    }
}
