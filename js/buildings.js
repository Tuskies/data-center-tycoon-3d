// Data Center Tycoon 3D - Procedural 3D Building Models, Grid Placement, Collision & Animations

import * as THREE from 'three';
import { BUILDINGS, FLOOR_ZONES, SERVER_TYPES, TILE_SIZE } from './config.js';

const STATUS_COLORS = {
    operational: 0x10b981,
    warning: 0xf59e0b,
    critical: 0xef4444,
    offline: 0x64748b
};

export class BuildingManager {
    constructor(scene) {
        this.scene = scene;
        this.group = new THREE.Group();
        this.scene.add(this.group);

        this.buildings = []; // State objects with attached .mesh, .animatedFans, .leds, etc.
        this.nextId = 1;

        // Interactive placement / move ghost
        this.ghostGroup = null;
        this.ghostTypeId = null;
        this.ghostRotation = 0; // 0, 1, 2, 3 (* 90 deg)
        this.ghostGridPos = { gx: 0, gz: 0 };
        this.ghostValid = false;
        this.movingBuildingId = null;

        // Selection & hover visual indicators
        this.selectionRing = this._createHighlightRing(0x38bdf8, 0.95);
        this.selectionRing.visible = false;
        this.scene.add(this.selectionRing);

        this.hoverRing = this._createHighlightRing(0x94a3b8, 0.5);
        this.hoverRing.visible = false;
        this.scene.add(this.hoverRing);

        this._sharedMaterials = this._initMaterials();
    }

    _initMaterials() {
        return {
            darkSteel: new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.36, metalness: 0.62 }),
            charcoal: new THREE.MeshStandardMaterial({ color: 0x2d3c52, roughness: 0.44, metalness: 0.48 }),
            slateLight: new THREE.MeshStandardMaterial({ color: 0xa8b8cc, roughness: 0.36, metalness: 0.55 }),
            whiteMetal: new THREE.MeshStandardMaterial({ color: 0xe2eaf4, roughness: 0.4, metalness: 0.28 }),
            industrialYellow: new THREE.MeshStandardMaterial({ color: 0xeab308, roughness: 0.42, metalness: 0.32 }),
            copper: new THREE.MeshStandardMaterial({ color: 0xd97706, roughness: 0.32, metalness: 0.8 }),
            cyanGlow: new THREE.MeshStandardMaterial({ color: 0x06b6d4, emissive: 0x06b6d4, emissiveIntensity: 1.55 }),
            blueGlow: new THREE.MeshStandardMaterial({ color: 0x3b82f6, emissive: 0x2563eb, emissiveIntensity: 1.4 }),
            greenGlow: new THREE.MeshStandardMaterial({ color: 0x10b981, emissive: 0x059669, emissiveIntensity: 1.4 }),
            amberGlow: new THREE.MeshStandardMaterial({ color: 0xf59e0b, emissive: 0xd97706, emissiveIntensity: 1.5 }),
            glass: new THREE.MeshPhysicalMaterial({ color: 0x7dd3fc, roughness: 0.1, metalness: 0.1, transparent: true, opacity: 0.42 }),
            deskWood: new THREE.MeshStandardMaterial({ color: 0x526580, roughness: 0.58, metalness: 0.15 }),
            cardboard: new THREE.MeshStandardMaterial({ color: 0xa78762, roughness: 0.84, metalness: 0.05 })
        };
    }

    _createHighlightRing(colorHex, opacity) {
        const g = new THREE.Group();
        const mat = new THREE.MeshBasicMaterial({ color: colorHex, transparent: true, opacity, side: THREE.DoubleSide });
        const ring = new THREE.Mesh(new THREE.RingGeometry(0.95, 1.12, 4), mat);
        ring.rotation.x = -Math.PI / 2;
        ring.rotation.z = Math.PI / 4;
        g.add(ring);
        return g;
    }

    getFootprint(typeId, rotation = 0) {
        const def = BUILDINGS[typeId];
        if (!def) return [1, 1];
        const [w, d] = def.size;
        return rotation % 2 === 1 ? [d, w] : [w, d];
    }

    gridToWorldCenter(gx, gz, w, d) {
        return {
            x: (gx + w / 2) * TILE_SIZE,
            z: (gz + d / 2) * TILE_SIZE
        };
    }

    worldToGrid(wx, wz, w, d) {
        return {
            gx: Math.round(wx / TILE_SIZE - w / 2),
            gz: Math.round(wz / TILE_SIZE - d / 2)
        };
    }

    isTileInUnlockedZone(gx, gz, requiredZone, unlockedZoneIds) {
        for (let i = 0; i < unlockedZoneIds.length; i++) {
            const z = FLOOR_ZONES[unlockedZoneIds[i]];
            if (!z) continue;
            if (requiredZone !== 'any' && z.zoneType !== requiredZone) continue;
            if (gx >= z.minX && gx < z.maxX && gz >= z.minZ && gz < z.maxZ) {
                return true;
            }
        }
        return false;
    }

    canPlace(typeId, gx, gz, rotation, unlockedZoneIds, ignoreId = null) {
        const def = BUILDINGS[typeId];
        if (!def) return false;
        const [w, d] = this.getFootprint(typeId, rotation);

        // 1. Check all footprint tiles lie inside unlocked matching zone
        for (let dx = 0; dx < w; dx++) {
            for (let dz = 0; dz < d; dz++) {
                if (!this.isTileInUnlockedZone(gx + dx, gz + dz, def.zone, unlockedZoneIds)) {
                    return false;
                }
            }
        }

        // 2. Check collision against existing buildings
        for (let i = 0; i < this.buildings.length; i++) {
            const b = this.buildings[i];
            if (b.id === ignoreId) continue;
            const [bw, bd] = this.getFootprint(b.typeId, b.rotation);
            const overlapX = gx < b.gx + bw && gx + w > b.gx;
            const overlapZ = gz < b.gz + bd && gz + d > b.gz;
            if (overlapX && overlapZ) return false;
        }
        return true;
    }

    // Build detailed 3D procedural model for each building type
    createBuildingMesh(typeId, buildingState = null) {
        const def = BUILDINGS[typeId];
        const m = this._sharedMaterials;
        const root = new THREE.Group();
        const anim = { fans: [], leds: [], rotatingCameras: [], alertIcon: null, generatorBeacon: null, rackBayGroup: null };
        const [wTiles, dTiles] = def.size;
        const bw = wTiles * TILE_SIZE;
        const bd = dTiles * TILE_SIZE;

        if (typeId === 'server_rack') {
            // 42U Enterprise Server Rack Cabinet
            const frameW = 1.32, frameH = 2.65, frameD = 1.42;
            const base = new THREE.Mesh(new THREE.BoxGeometry(frameW + 0.08, 0.14, frameD + 0.08), m.charcoal);
            base.position.y = 0.07;
            base.castShadow = true;
            root.add(base);

            const body = new THREE.Mesh(new THREE.BoxGeometry(frameW, frameH, frameD), m.darkSteel);
            body.position.y = frameH / 2 + 0.14;
            body.castShadow = true;
            body.receiveShadow = true;
            root.add(body);

            // Top exhaust hood & cyan trim accent
            const cap = new THREE.Mesh(new THREE.BoxGeometry(frameW + 0.04, 0.1, frameD + 0.04), m.charcoal);
            cap.position.y = frameH + 0.18;
            root.add(cap);

            const topAccent = new THREE.Mesh(new THREE.BoxGeometry(frameW - 0.1, 0.04, 0.06), m.cyanGlow);
            topAccent.position.set(0, frameH + 0.14, frameD / 2 + 0.02);
            root.add(topAccent);

            // Side vertical rails
            [-frameW / 2 + 0.05, frameW / 2 - 0.05].forEach(rx => {
                const rail = new THREE.Mesh(new THREE.BoxGeometry(0.08, frameH - 0.1, 0.06), m.slateLight);
                rail.position.set(rx, frameH / 2 + 0.14, frameD / 2 + 0.01);
                root.add(rail);
            });

            // Container for dynamically populated server blades & blinking LEDs
            const bayGroup = new THREE.Group();
            root.add(bayGroup);
            anim.rackBayGroup = bayGroup;

            // Container for dynamically installed spinning in-rack cooling fan kits (0..3)
            const fanMountGroup = new THREE.Group();
            root.add(fanMountGroup);
            anim.rackFanGroup = fanMountGroup;
            anim.rackFans = [];
        } else if (typeId === 'storage_array') {
            // Enterprise SAN Storage Cabinet
            const body = new THREE.Mesh(new THREE.BoxGeometry(1.42, 2.45, 1.45), m.charcoal);
            body.position.y = 1.28;
            body.castShadow = true;
            root.add(body);

            // 6 Horizontal NVMe disk enclosures with drive sled bays & glowing activity LEDs
            for (let i = 0; i < 6; i++) {
                const y = 0.38 + i * 0.36;
                const bay = new THREE.Mesh(new THREE.BoxGeometry(1.24, 0.27, 0.08), m.darkSteel);
                bay.position.set(0, y, 0.72);
                root.add(bay);

                for (let d = -2; d <= 2; d++) {
                    const ledMat = new THREE.MeshBasicMaterial({ color: d % 2 === 0 ? 0x38bdf8 : 0x10b981 });
                    const led = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.04, 0.03), ledMat);
                    led.position.set(d * 0.21, y, 0.77);
                    root.add(led);
                    anim.leds.push({ mesh: led, mat: ledMat, phase: Math.random() * 10, baseColor: d % 2 === 0 ? 0x38bdf8 : 0x10b981 });
                }
            }
        } else if (typeId === 'network_switch') {
            // Core Optical Spine-Leaf Switch Cabinet
            const body = new THREE.Mesh(new THREE.BoxGeometry(1.28, 2.2, 1.28), m.darkSteel);
            body.position.y = 1.15;
            body.castShadow = true;
            root.add(body);

            // Patch panels + bright cyan/amber optical fiber ports
            for (let row = 0; row < 5; row++) {
                const y = 0.45 + row * 0.35;
                const plate = new THREE.Mesh(new THREE.BoxGeometry(1.12, 0.24, 0.08), m.slateLight);
                plate.position.set(0, y, 0.64);
                root.add(plate);
                for (let p = 0; p < 6; p++) {
                    const ledMat = new THREE.MeshBasicMaterial({ color: 0x06b6d4 });
                    const port = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.06, 0.04), ledMat);
                    port.position.set(-0.4 + p * 0.16, y, 0.69);
                    root.add(port);
                    anim.leds.push({ mesh: port, mat: ledMat, phase: Math.random() * 8, baseColor: 0x06b6d4 });
                }
            }
            // Top orange fiber chimney riser
            const riser = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.14, 1.4, 8), m.amberGlow);
            riser.position.set(0, 2.9, -0.2);
            root.add(riser);
        } else if (typeId === 'edge_router') {
            // Tier-1 Fiber Edge Router
            const body = new THREE.Mesh(new THREE.BoxGeometry(1.36, 2.35, 1.36), m.charcoal);
            body.position.y = 1.22;
            body.castShadow = true;
            root.add(body);

            const visor = new THREE.Mesh(new THREE.BoxGeometry(1.18, 0.35, 0.12), m.blueGlow);
            visor.position.set(0, 2.0, 0.66);
            root.add(visor);

            // Fiber line cards
            for (let i = 0; i < 4; i++) {
                const card = new THREE.Mesh(new THREE.BoxGeometry(1.18, 0.25, 0.08), m.darkSteel);
                card.position.set(0, 0.5 + i * 0.34, 0.67);
                root.add(card);
                const ledMat = new THREE.MeshBasicMaterial({ color: 0x38bdf8 });
                const led = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.05, 0.04), ledMat);
                led.position.set(-0.35, 0.5 + i * 0.34, 0.72);
                root.add(led);
                anim.leds.push({ mesh: led, mat: ledMat, phase: i * 1.7, baseColor: 0x38bdf8 });
            }
            // Dual high-bandwidth antennas / fiber feeds on top
            [-0.35, 0.35].forEach(ox => {
                const pipe = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.08, 1.2, 8), m.cyanGlow);
                pipe.position.set(ox, 2.95, 0);
                root.add(pipe);
            });
        } else if (typeId === 'cooling_unit') {
            // Industrial CRAC Unit (1x2 footprint) with 2 animated spinning fans
            const body = new THREE.Mesh(new THREE.BoxGeometry(1.55, 2.45, 3.35), m.whiteMetal);
            body.position.y = 1.28;
            body.castShadow = true;
            body.receiveShadow = true;
            root.add(body);

            // Top blue cold-air plenum trim
            const plenum = new THREE.Mesh(new THREE.BoxGeometry(1.62, 0.22, 3.42), m.charcoal);
            plenum.position.y = 2.55;
            root.add(plenum);

            const coldGlow = new THREE.Mesh(new THREE.BoxGeometry(1.42, 0.1, 3.2), m.cyanGlow);
            coldGlow.position.set(0, 0.2, 0);
            root.add(coldGlow);

            // Two recessed top spinning fans
            [-0.85, 0.85].forEach(fz => {
                const shroud = new THREE.Mesh(new THREE.CylinderGeometry(0.58, 0.58, 0.16, 16), m.darkSteel);
                shroud.position.set(0, 2.7, fz);
                root.add(shroud);

                const fanGroup = new THREE.Group();
                fanGroup.position.set(0, 2.76, fz);
                const hub = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.12, 0.08, 8), m.slateLight);
                fanGroup.add(hub);
                for (let b = 0; b < 4; b++) {
                    const blade = new THREE.Mesh(new THREE.BoxGeometry(0.92, 0.03, 0.16), m.slateLight);
                    blade.rotation.y = (b * Math.PI) / 4;
                    fanGroup.add(blade);
                }
                root.add(fanGroup);
                anim.fans.push({ group: fanGroup, axis: 'y', speed: 7.5 });
            });

            // Front intake louvers
            const grille = new THREE.Mesh(new THREE.BoxGeometry(0.08, 1.5, 2.7), m.charcoal);
            grille.position.set(0.79, 1.35, 0);
            root.add(grille);
        } else if (typeId === 'liquid_cooling') {
            // Outdoor Chilled Liquid Cooling Plant (2x2 footprint)
            const base = new THREE.Mesh(new THREE.BoxGeometry(3.6, 0.28, 3.6), m.charcoal);
            base.position.y = 0.14;
            root.add(base);

            const chiller = new THREE.Mesh(new THREE.BoxGeometry(3.1, 2.2, 2.9), m.whiteMetal);
            chiller.position.set(0, 1.38, -0.1);
            chiller.castShadow = true;
            root.add(chiller);

            // Cyan insulated coolant manifold pipes
            [-1.1, 1.1].forEach(px => {
                const pipe = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.18, 2.1, 12), m.cyanGlow);
                pipe.position.set(px, 1.3, 1.48);
                root.add(pipe);
            });
            const headerPipe = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.2, 2.5, 12), m.cyanGlow);
            headerPipe.rotation.z = Math.PI / 2;
            headerPipe.position.set(0, 2.1, 1.48);
            root.add(headerPipe);

            // Dual massive top exhaust fans
            [-0.85, 0.85].forEach(fx => {
                const shroud = new THREE.Mesh(new THREE.CylinderGeometry(0.72, 0.72, 0.35, 16), m.darkSteel);
                shroud.position.set(fx, 2.62, -0.1);
                root.add(shroud);

                const fanGroup = new THREE.Group();
                fanGroup.position.set(fx, 2.76, -0.1);
                for (let b = 0; b < 5; b++) {
                    const blade = new THREE.Mesh(new THREE.BoxGeometry(1.22, 0.04, 0.18), m.slateLight);
                    blade.rotation.y = (b * Math.PI * 2) / 5;
                    fanGroup.add(blade);
                }
                root.add(fanGroup);
                anim.fans.push({ group: fanGroup, axis: 'y', speed: 6.2 });
            });
        } else if (typeId === 'transformer') {
            // High-Voltage Substation Transformer (2x2)
            const plinth = new THREE.Mesh(new THREE.BoxGeometry(3.4, 0.3, 3.4), m.charcoal);
            plinth.position.y = 0.15;
            root.add(plinth);

            const tank = new THREE.Mesh(new THREE.BoxGeometry(2.1, 2.15, 2.4), new THREE.MeshStandardMaterial({ color: 0x3b4d63, metalness: 0.6, roughness: 0.4 }));
            tank.position.y = 1.35;
            tank.castShadow = true;
            root.add(tank);

            // Side cooling radiator fins
            for (let i = -3; i <= 3; i++) {
                const fin = new THREE.Mesh(new THREE.BoxGeometry(2.75, 1.7, 0.09), m.slateLight);
                fin.position.set(0, 1.3, i * 0.28);
                root.add(fin);
            }

            // 3 High-voltage ribbed ceramic bushings + copper conductors
            [-0.65, 0, 0.65].forEach(bx => {
                const bush = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.18, 1.15, 10), m.whiteMetal);
                bush.position.set(bx, 2.95, 0);
                bush.castShadow = true;
                root.add(bush);
                const cap = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.14, 0.15, 8), m.copper);
                cap.position.set(bx, 3.55, 0);
                root.add(cap);
            });

            // Safety voltage warning stripe
            const sign = new THREE.Mesh(new THREE.BoxGeometry(0.85, 0.55, 0.08), m.industrialYellow);
            sign.position.set(0, 1.35, 1.24);
            root.add(sign);
        } else if (typeId === 'generator') {
            // Industrial Backup Diesel Generator (2x2)
            const base = new THREE.Mesh(new THREE.BoxGeometry(3.5, 0.32, 2.7), m.darkSteel);
            base.position.y = 0.16;
            root.add(base);

            const housing = new THREE.Mesh(new THREE.BoxGeometry(3.2, 1.95, 2.2), m.industrialYellow);
            housing.position.y = 1.3;
            housing.castShadow = true;
            root.add(housing);

            // Side dark acoustic vents
            const vent = new THREE.Mesh(new THREE.BoxGeometry(2.4, 0.9, 2.26), m.charcoal);
            vent.position.y = 1.35;
            root.add(vent);

            // Exhaust muffler & vertical chimney stack
            const stack = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.18, 1.65, 10), m.slateLight);
            stack.position.set(-1.1, 2.95, 0);
            stack.castShadow = true;
            root.add(stack);

            // Emergency status beacon on roof (glows brightly during outage)
            const beaconMat = new THREE.MeshStandardMaterial({ color: 0xf59e0b, emissive: 0xf59e0b, emissiveIntensity: 0.35 });
            const beacon = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.22, 0.32, 12), beaconMat);
            beacon.position.set(1.2, 2.42, 0);
            root.add(beacon);
            anim.generatorBeacon = beaconMat;
        } else if (typeId === 'ups_system') {
            // Modular UPS Cabinet (1x1)
            const body = new THREE.Mesh(new THREE.BoxGeometry(1.36, 2.25, 1.36), m.darkSteel);
            body.position.y = 1.16;
            body.castShadow = true;
            root.add(body);

            // Illuminated green charge bar
            const bar = new THREE.Mesh(new THREE.BoxGeometry(0.18, 1.55, 0.08), m.greenGlow);
            bar.position.set(-0.36, 1.2, 0.68);
            root.add(bar);

            const screen = new THREE.Mesh(new THREE.BoxGeometry(0.52, 0.35, 0.06), m.cyanGlow);
            screen.position.set(0.22, 1.65, 0.68);
            root.add(screen);
        } else if (typeId === 'battery_room') {
            // Megapack Lithium Battery Bank (2x2)
            const plinth = new THREE.Mesh(new THREE.BoxGeometry(3.6, 0.22, 3.6), m.charcoal);
            plinth.position.y = 0.11;
            root.add(plinth);

            [-0.85, 0.85].forEach(bz => {
                const pack = new THREE.Mesh(new THREE.BoxGeometry(3.25, 2.15, 1.38), m.whiteMetal);
                pack.position.set(0, 1.28, bz);
                pack.castShadow = true;
                root.add(pack);

                const stripe = new THREE.Mesh(new THREE.BoxGeometry(2.8, 0.14, 1.44), m.greenGlow);
                stripe.position.set(0, 2.02, bz);
                root.add(stripe);
            });
        } else if (typeId === 'security_system') {
            // Biometric Security Operations Hub (1x1)
            const kiosk = new THREE.Mesh(new THREE.BoxGeometry(1.3, 1.2, 1.1), m.charcoal);
            kiosk.position.y = 0.6;
            kiosk.castShadow = true;
            root.add(kiosk);

            const screen = new THREE.Mesh(new THREE.BoxGeometry(0.95, 0.55, 0.08), m.blueGlow);
            screen.position.set(0, 1.55, -0.1);
            screen.rotation.x = -0.18;
            root.add(screen);

            // Overhead surveillance pillar + rotating dome camera
            const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.08, 2.8, 8), m.slateLight);
            pole.position.set(0.55, 1.4, -0.45);
            root.add(pole);

            const camGroup = new THREE.Group();
            camGroup.position.set(0.55, 2.82, -0.45);
            const camBody = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.2, 0.42), m.whiteMetal);
            camBody.position.z = 0.15;
            camGroup.add(camBody);
            const camLens = new THREE.Mesh(new THREE.SphereGeometry(0.08, 8, 8), m.cyanGlow);
            camLens.position.z = 0.36;
            camGroup.add(camLens);
            root.add(camGroup);
            anim.rotatingCameras.push(camGroup);
        } else if (typeId === 'office') {
            // Glass-walled NOC / Engineering Operations Office (2x2)
            const carpet = new THREE.Mesh(
                new THREE.BoxGeometry(3.75, 0.08, 3.75),
                new THREE.MeshStandardMaterial({ color: 0x1e3a5f, roughness: 0.9 })
            );
            carpet.position.y = 0.08;
            root.add(carpet);

            // Partial modern glass partition walls
            const backGlass = new THREE.Mesh(new THREE.BoxGeometry(3.7, 2.35, 0.1), m.glass);
            backGlass.position.set(0, 1.25, -1.8);
            root.add(backGlass);
            const sideGlass = new THREE.Mesh(new THREE.BoxGeometry(0.1, 2.35, 3.6), m.glass);
            sideGlass.position.set(-1.8, 1.25, 0);
            root.add(sideGlass);

            // 2 Engineering Workstations with glowing dual monitors
            [-0.85, 0.85].forEach(dx => {
                const desk = new THREE.Mesh(new THREE.BoxGeometry(1.35, 0.1, 0.85), m.deskWood);
                desk.position.set(dx, 0.82, -0.45);
                desk.castShadow = true;
                root.add(desk);

                // Legs
                [-0.58, 0.58].forEach(lx => {
                    const leg = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.8, 0.72), m.charcoal);
                    leg.position.set(dx + lx, 0.42, -0.45);
                    root.add(leg);
                });

                // Dual monitors
                [-0.28, 0.28].forEach(mx => {
                    const mon = new THREE.Mesh(new THREE.BoxGeometry(0.48, 0.32, 0.05), m.cyanGlow);
                    mon.position.set(dx + mx, 1.12, -0.68);
                    root.add(mon);
                });

                // Ergonomic chair
                const seat = new THREE.Mesh(new THREE.BoxGeometry(0.55, 0.1, 0.55), m.darkSteel);
                seat.position.set(dx, 0.52, 0.35);
                root.add(seat);
                const back = new THREE.Mesh(new THREE.BoxGeometry(0.52, 0.65, 0.1), m.darkSteel);
                back.position.set(dx, 0.88, 0.6);
                root.add(back);
            });
        } else if (typeId === 'warehouse') {
            // Outdoor Hardware Logistics Warehouse (3x2)
            const shell = new THREE.Mesh(new THREE.BoxGeometry(5.6, 3.1, 3.6), m.charcoal);
            shell.position.y = 1.58;
            shell.castShadow = true;
            shell.receiveShadow = true;
            root.add(shell);

            const roof = new THREE.Mesh(new THREE.BoxGeometry(5.8, 0.22, 3.8), m.slateLight);
            roof.position.y = 3.2;
            root.add(roof);

            // Roll-up bay door
            const bayDoor = new THREE.Mesh(new THREE.BoxGeometry(2.4, 2.2, 0.14), m.whiteMetal);
            bayDoor.position.set(-0.9, 1.12, 1.8);
            root.add(bayDoor);

            // Stacked hardware shipping crates outside bay
            const crate1 = new THREE.Mesh(new THREE.BoxGeometry(0.95, 0.85, 0.85), m.cardboard);
            crate1.position.set(1.5, 0.46, 1.65);
            crate1.castShadow = true;
            root.add(crate1);

            const crate2 = new THREE.Mesh(new THREE.BoxGeometry(0.75, 0.72, 0.72), m.cardboard);
            crate2.position.set(1.5, 1.24, 1.65);
            crate2.rotation.y = 0.25;
            root.add(crate2);
        }

        // Subtle floating alert diamond (hidden unless building is degraded/critical)
        const alertMat = new THREE.MeshBasicMaterial({ color: 0xef4444 });
        const alertIcon = new THREE.Mesh(new THREE.OctahedronGeometry(0.32, 0), alertMat);
        alertIcon.position.y = 3.75;
        alertIcon.visible = false;
        root.add(alertIcon);
        anim.alertIcon = alertIcon;

        // Upgrade level golden/cyan pips along top corner
        const levelGroup = new THREE.Group();
        levelGroup.position.set(0, 0.18, bd / 2 - 0.12);
        root.add(levelGroup);
        anim.levelGroup = levelGroup;

        root.userData.anim = anim;
        root.userData.typeId = typeId;
        root.userData.footprintWorld = { bw, bd };

        if (buildingState) {
            this.syncRackVisuals(root, buildingState);
            this.syncRackFans(root, buildingState.fanCount || 0);
            this.syncUpgradePips(root, buildingState.level || 1);
        }
        return root;
    }

    // Populates individual server blades & live colored blinking LEDs inside a Server Rack 3D mesh!
    syncRackVisuals(mesh, building) {
        if (building.typeId !== 'server_rack') return;
        const anim = mesh.userData.anim;
        if (!anim || !anim.rackBayGroup) return;

        const bayGroup = anim.rackBayGroup;
        while (bayGroup.children.length > 0) {
            bayGroup.remove(bayGroup.children[0]);
        }
        anim.leds = [];

        const servers = building.servers || [];
        const maxVisualSlots = Math.max(8, servers.length);
        const slotHeight = Math.min(0.24, 2.25 / maxVisualSlots);

        servers.forEach((srv, idx) => {
            const def = SERVER_TYPES[srv.typeId] || SERVER_TYPES.basic;
            const y = 0.34 + idx * (slotHeight + 0.035);

            // Server blade faceplate
            const bladeMat = new THREE.MeshStandardMaterial({
                color: 0x243144,
                roughness: 0.45,
                metalness: 0.65
            });
            const blade = new THREE.Mesh(new THREE.BoxGeometry(1.12, slotHeight * 0.85, 0.12), bladeMat);
            blade.position.set(0, y, 0.69);
            bayGroup.add(blade);

            // Colored hardware tier stripe on left bezel
            const stripe = new THREE.Mesh(
                new THREE.BoxGeometry(0.14, slotHeight * 0.62, 0.04),
                new THREE.MeshBasicMaterial({ color: new THREE.Color(def.color) })
            );
            stripe.position.set(-0.46, y, 0.75);
            bayGroup.add(stripe);

            // Live status LED (Green operational / Yellow warning / Red critical / Gray offline)
            const statusColor = STATUS_COLORS[srv.status] || STATUS_COLORS.operational;
            const ledMat = new THREE.MeshBasicMaterial({ color: statusColor });
            const statusLed = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.055, 0.04), ledMat);
            statusLed.position.set(0.42, y, 0.76);
            bayGroup.add(statusLed);

            // Secondary blinking activity LED
            const actMat = new THREE.MeshBasicMaterial({ color: srv.status === 'offline' ? 0x334155 : 0x38bdf8 });
            const actLed = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.045, 0.04), actMat);
            actLed.position.set(0.26, y, 0.76);
            bayGroup.add(actLed);

            anim.leds.push({
                mesh: statusLed,
                mat: ledMat,
                phase: idx * 1.1 + Math.random() * 5,
                baseColor: statusColor,
                isStatus: true,
                status: srv.status
            });
            anim.leds.push({
                mesh: actLed,
                mat: actMat,
                phase: idx * 2.3 + Math.random() * 9,
                baseColor: srv.status === 'offline' ? 0x334155 : 0x38bdf8,
                isActivity: true,
                offline: srv.status === 'offline'
            });
        });
    }

    // Mounts 1 to 3 spinning 3D active cooling fan units right onto a Server Rack!
    syncRackFans(mesh, fanCount = 0) {
        const anim = mesh.userData.anim;
        if (!anim || !anim.rackFanGroup) return;
        const m = this._sharedMaterials;

        while (anim.rackFanGroup.children.length > 0) {
            anim.rackFanGroup.remove(anim.rackFanGroup.children[0]);
        }
        anim.rackFans = [];
        if (fanCount <= 0) return;

        const addFanUnit = (x, y, z, radius, speed) => {
            const shroud = new THREE.Mesh(new THREE.CylinderGeometry(radius, radius, 0.14, 16), m.darkSteel);
            shroud.position.set(x, y, z);
            anim.rackFanGroup.add(shroud);

            const collar = new THREE.Mesh(
                new THREE.TorusGeometry(radius * 0.96, 0.025, 8, 20),
                m.cyanGlow
            );
            collar.rotation.x = Math.PI / 2;
            collar.position.set(x, y + 0.07, z);
            anim.rackFanGroup.add(collar);

            const rotor = new THREE.Group();
            rotor.position.set(x, y + 0.05, z);
            const hub = new THREE.Mesh(new THREE.CylinderGeometry(radius * 0.24, radius * 0.24, 0.06, 8), m.slateLight);
            rotor.add(hub);
            for (let b = 0; b < 5; b++) {
                const blade = new THREE.Mesh(new THREE.BoxGeometry(radius * 1.65, 0.025, radius * 0.28), m.slateLight);
                blade.rotation.y = (b * Math.PI * 2) / 5;
                rotor.add(blade);
            }
            anim.rackFanGroup.add(rotor);
            anim.rackFans.push({ group: rotor, speed });
        };

        const topY = 2.91;
        if (fanCount === 1) {
            addFanUnit(0, topY, 0, 0.34, 10.5);
        } else if (fanCount === 2) {
            addFanUnit(-0.33, topY, 0, 0.29, 11.5);
            addFanUnit(0.33, topY, 0, 0.29, -11.5);
        } else {
            // Tier 3: Triple high-static exhaust chimney array
            const chimney = new THREE.Mesh(new THREE.BoxGeometry(1.26, 0.18, 1.24), m.charcoal);
            chimney.position.set(0, 2.94, 0);
            anim.rackFanGroup.add(chimney);
            addFanUnit(-0.35, 3.06, -0.22, 0.26, 13.0);
            addFanUnit(0.35, 3.06, -0.22, 0.26, -13.0);
            addFanUnit(0, 3.06, 0.30, 0.28, 14.0);
        }
    }

    syncUpgradePips(mesh, level) {
        const anim = mesh.userData.anim;
        if (!anim || !anim.levelGroup) return;
        while (anim.levelGroup.children.length > 0) {
            anim.levelGroup.remove(anim.levelGroup.children[0]);
        }
        if (level <= 1) return;
        const pipMat = new THREE.MeshBasicMaterial({ color: 0x38bdf8 });
        for (let i = 0; i < level - 1; i++) {
            const pip = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.06, 0.08), pipMat);
            pip.position.set((i - (level - 2) / 2) * 0.24, 0, 0);
            anim.levelGroup.add(pip);
        }
    }

    addBuilding(buildingData, animate = true) {
        const [w, d] = this.getFootprint(buildingData.typeId, buildingData.rotation);
        const pos = this.gridToWorldCenter(buildingData.gx, buildingData.gz, w, d);

        const building = {
            id: buildingData.id || `b_${this.nextId++}`,
            typeId: buildingData.typeId,
            gx: buildingData.gx,
            gz: buildingData.gz,
            rotation: buildingData.rotation || 0,
            level: buildingData.level || 1,
            fanCount: buildingData.fanCount || 0,
            health: typeof buildingData.health === 'number' ? buildingData.health : 100,
            servers: buildingData.servers ? [...buildingData.servers] : [],
            worldX: pos.x,
            worldZ: pos.z,
            spawnAnim: animate ? 0.01 : 1.0
        };

        const mesh = this.createBuildingMesh(building.typeId, building);
        mesh.position.set(pos.x, 0.12, pos.z);
        mesh.rotation.y = -(building.rotation * Math.PI) / 2;
        if (animate) {
            mesh.scale.set(0.15, 0.05, 0.15);
        }
        mesh.userData.buildingId = building.id;
        mesh.traverse(obj => {
            obj.userData.buildingId = building.id;
        });

        building.mesh = mesh;
        this.group.add(mesh);
        this.buildings.push(building);
        return building;
    }

    moveBuilding(buildingId, newGx, newGz, newRotation) {
        const b = this.getById(buildingId);
        if (!b) return false;
        b.gx = newGx;
        b.gz = newGz;
        b.rotation = newRotation;
        const [w, d] = this.getFootprint(b.typeId, b.rotation);
        const pos = this.gridToWorldCenter(b.gx, b.gz, w, d);
        b.worldX = pos.x;
        b.worldZ = pos.z;
        b.mesh.position.set(pos.x, 0.12, pos.z);
        b.mesh.rotation.y = -(b.rotation * Math.PI) / 2;
        b.mesh.visible = true;
        b.spawnAnim = 0.25;
        return true;
    }

    removeBuilding(buildingId) {
        const idx = this.buildings.findIndex(b => b.id === buildingId);
        if (idx === -1) return null;
        const [removed] = this.buildings.splice(idx, 1);
        this.group.remove(removed.mesh);
        return removed;
    }

    clearAll() {
        this.buildings.forEach(b => this.group.remove(b.mesh));
        this.buildings = [];
        this.nextId = 1;
        this.cancelPlacement();
        this.setSelectedBuilding(null);
    }

    getById(id) {
        return this.buildings.find(b => b.id === id) || null;
    }

    // Placement & Move Ghost controls
    startPlacement(typeId, movingBuildingId = null) {
        this.cancelPlacement();
        this.ghostTypeId = typeId;
        this.movingBuildingId = movingBuildingId;
        this.ghostRotation = 0;

        if (movingBuildingId) {
            const orig = this.getById(movingBuildingId);
            if (orig) {
                this.ghostRotation = orig.rotation;
                orig.mesh.visible = false;
            }
        }

        const ghost = this.createBuildingMesh(typeId);
        ghost.traverse(obj => {
            if (obj.isMesh) {
                obj.castShadow = false;
                obj.receiveShadow = false;
                obj.material = new THREE.MeshStandardMaterial({
                    color: 0x10b981,
                    emissive: 0x059669,
                    emissiveIntensity: 0.45,
                    transparent: true,
                    opacity: 0.58,
                    roughness: 0.3
                });
            }
        });

        // Ground footprint guide plane
        const [wTiles, dTiles] = BUILDINGS[typeId].size;
        const pad = new THREE.Mesh(
            new THREE.PlaneGeometry(wTiles * TILE_SIZE - 0.1, dTiles * TILE_SIZE - 0.1),
            new THREE.MeshBasicMaterial({ color: 0x10b981, transparent: true, opacity: 0.35, side: THREE.DoubleSide })
        );
        pad.rotation.x = -Math.PI / 2;
        pad.position.y = 0.06;
        ghost.add(pad);

        // When placing a CRAC Cooling Unit, show its exact 9-tile cooling reach ring so players see every rack it cools!
        if (typeId === 'cooling_unit') {
            const reachWorld = (BUILDINGS.cooling_unit.coolingRadiusTiles || 9.0) * TILE_SIZE;
            const reachDisc = new THREE.Mesh(
                new THREE.CircleGeometry(reachWorld, 48),
                new THREE.MeshBasicMaterial({ color: 0x06b6d4, transparent: true, opacity: 0.08, side: THREE.DoubleSide, depthWrite: false })
            );
            reachDisc.rotation.x = -Math.PI / 2;
            reachDisc.position.y = 0.04;
            reachDisc.userData.keepColor = true;
            ghost.add(reachDisc);

            const reachRing = new THREE.Mesh(
                new THREE.RingGeometry(reachWorld - 0.16, reachWorld, 48),
                new THREE.MeshBasicMaterial({ color: 0x22d3ee, transparent: true, opacity: 0.65, side: THREE.DoubleSide, depthWrite: false })
            );
            reachRing.rotation.x = -Math.PI / 2;
            reachRing.position.y = 0.05;
            reachRing.userData.keepColor = true;
            ghost.add(reachRing);
        }

        this.ghostGroup = ghost;
        this.scene.add(this.ghostGroup);
    }

    rotateGhost() {
        if (!this.ghostGroup) return;
        this.ghostRotation = (this.ghostRotation + 1) % 4;
        this.ghostGroup.rotation.y = -(this.ghostRotation * Math.PI) / 2;
    }

    updateGhostFromWorldPoint(wx, wz, unlockedZoneIds) {
        if (!this.ghostGroup || !this.ghostTypeId) return false;
        const [w, d] = this.getFootprint(this.ghostTypeId, this.ghostRotation);
        const { gx, gz } = this.worldToGrid(wx, wz, w, d);
        this.ghostGridPos = { gx, gz };

        const pos = this.gridToWorldCenter(gx, gz, w, d);
        this.ghostGroup.position.set(pos.x, 0.14, pos.z);
        this.ghostGroup.rotation.y = -(this.ghostRotation * Math.PI) / 2;

        const valid = this.canPlace(this.ghostTypeId, gx, gz, this.ghostRotation, unlockedZoneIds, this.movingBuildingId);
        this.ghostValid = valid;

        const tint = valid ? 0x10b981 : 0xef4444;
        const emissive = valid ? 0x059669 : 0x991b1b;
        this.ghostGroup.traverse(obj => {
            if (obj.isMesh && obj.material && !obj.userData.keepColor) {
                obj.material.color.setHex(tint);
                if (obj.material.emissive) obj.material.emissive.setHex(emissive);
            }
        });
        return valid;
    }

    cancelPlacement() {
        if (this.movingBuildingId) {
            const orig = this.getById(this.movingBuildingId);
            if (orig) orig.mesh.visible = true;
        }
        if (this.ghostGroup) {
            this.scene.remove(this.ghostGroup);
            this.ghostGroup = null;
        }
        this.ghostTypeId = null;
        this.movingBuildingId = null;
        this.ghostValid = false;
    }

    setSelectedBuilding(buildingId) {
        const b = buildingId ? this.getById(buildingId) : null;
        if (!b) {
            this.selectionRing.visible = false;
            return;
        }
        const [w, d] = this.getFootprint(b.typeId, b.rotation);
        this.selectionRing.position.set(b.worldX, 0.16, b.worldZ);
        this.selectionRing.scale.set(w * 1.05, 1, d * 1.05);
        this.selectionRing.visible = true;
    }

    setHoveredBuilding(buildingId) {
        const b = buildingId ? this.getById(buildingId) : null;
        if (!b) {
            this.hoverRing.visible = false;
            return;
        }
        const [w, d] = this.getFootprint(b.typeId, b.rotation);
        this.hoverRing.position.set(b.worldX, 0.155, b.worldZ);
        this.hoverRing.scale.set(w * 1.02, 1, d * 1.02);
        this.hoverRing.visible = true;
    }

    updateAnimations(dt, elapsed, simContext = {}) {
        const coolingSpeedMult = simContext.isOverheating ? 1.85 : 1.0;
        const outageActive = Boolean(simContext.gridOutage);

        for (let i = 0; i < this.buildings.length; i++) {
            const b = this.buildings[i];
            const mesh = b.mesh;
            const anim = mesh.userData.anim;

            // Smooth springy construction animation
            if (b.spawnAnim < 1.0) {
                b.spawnAnim = Math.min(1.0, b.spawnAnim + dt * 4.5);
                const s = 1 - Math.pow(1 - b.spawnAnim, 3);
                mesh.scale.set(0.2 + 0.8 * s, 0.05 + 0.95 * s, 0.2 + 0.8 * s);
            }

            if (!anim) continue;

            // Spinning CRAC / Liquid cooling fans
            for (let f = 0; f < anim.fans.length; f++) {
                const fan = anim.fans[f];
                fan.group.rotation[fan.axis] += dt * fan.speed * coolingSpeedMult;
            }

            // Spinning installed In-Rack Cooling Fans (accelerate when rack is warm!)
            if (anim.rackFans && anim.rackFans.length > 0) {
                const rackTempMult = (b.localTempC || 22) > 30 ? 1.65 : 1.0;
                for (let rf = 0; rf < anim.rackFans.length; rf++) {
                    anim.rackFans[rf].group.rotation.y += dt * anim.rackFans[rf].speed * rackTempMult;
                }
            }

            // Rotating security cameras
            for (let c = 0; c < anim.rotatingCameras.length; c++) {
                anim.rotatingCameras[c].rotation.y = Math.sin(elapsed * 0.9 + i) * 1.1;
            }

            // Blinking server & switch LEDs
            for (let l = 0; l < anim.leds.length; l++) {
                const led = anim.leds[l];
                if (led.isStatus) {
                    if (led.status === 'critical') {
                        const on = Math.sin(elapsed * 10 + led.phase) > 0;
                        led.mat.color.setHex(on ? 0xef4444 : 0x450a0a);
                    } else if (led.status === 'warning') {
                        const on = Math.sin(elapsed * 4.5 + led.phase) > -0.3;
                        led.mat.color.setHex(on ? 0xf59e0b : 0x451a03);
                    } else {
                        led.mat.color.setHex(led.baseColor);
                    }
                } else if (led.isActivity) {
                    if (led.offline) {
                        led.mat.color.setHex(0x1e293b);
                    } else {
                        const blink = Math.sin(elapsed * 14 + led.phase * 3.1) > 0.15;
                        led.mat.color.setHex(blink ? 0x38bdf8 : 0x0c4a6e);
                    }
                } else {
                    const blink = Math.sin(elapsed * 7 + led.phase) > -0.2;
                    led.mat.color.setHex(blink ? led.baseColor : 0x1e293b);
                }
            }

            // Backup generator active beacon & subtle vibration during power outage
            if (anim.generatorBeacon) {
                if (outageActive) {
                    anim.generatorBeacon.emissiveIntensity = 1.0 + Math.abs(Math.sin(elapsed * 9)) * 2.5;
                    mesh.position.x = b.worldX + Math.sin(elapsed * 45) * 0.015;
                } else {
                    anim.generatorBeacon.emissiveIntensity = 0.25;
                    mesh.position.x = b.worldX;
                }
            }

            // Floating warning beacon for low health or critical racks
            if (anim.alertIcon) {
                const hasCritServer = b.servers && b.servers.some(s => s.status === 'critical');
                const needsAttention = b.health < 55 || hasCritServer;
                anim.alertIcon.visible = needsAttention;
                if (needsAttention) {
                    anim.alertIcon.position.y = 3.6 + Math.sin(elapsed * 4.5 + i) * 0.25;
                    anim.alertIcon.rotation.y = elapsed * 2.4;
                }
            }
        }

        // Gentle pulse on selection ring
        if (this.selectionRing.visible) {
            const p = 1 + Math.sin(elapsed * 4.5) * 0.03;
            this.selectionRing.children[0].scale.set(p, p, 1);
        }
    }

    serialize() {
        return {
            nextId: this.nextId,
            buildings: this.buildings.map(b => ({
                id: b.id,
                typeId: b.typeId,
                gx: b.gx,
                gz: b.gz,
                rotation: b.rotation,
                level: b.level,
                fanCount: b.fanCount || 0,
                health: Number(b.health.toFixed(1)),
                servers: b.servers.map(s => ({ ...s }))
            }))
        };
    }
}
