// Data Center Tycoon 3D - Procedural 3D World, Campus Environment, Textures & Lighting

import * as THREE from 'three';
import { FLOOR_ZONES, TILE_SIZE } from './config.js';

export class World {
    constructor(canvasContainer) {
        this.container = canvasContainer;
        this.scene = new THREE.Scene();
        this.viewMode = 'interior'; // 'interior' | 'building'
        this.lightingMode = 'dusk';
        this.thermalOverlayEnabled = false;
        this.cableOverlayEnabled = false;
        this.dynamicDayCycle = false;
        this.showGridAlways = false;
        this.buildGridVisible = false;
        this.buildZoneFilter = null;

        this._roofOpacityTarget = 0.0;
        this._roofOpacityCurrent = 0.0;
        this.roofMeshes = [];
        this.cutawayWallMeshes = [];
        this.solarGroup = null;
        this.facilityGroup = new THREE.Group();
        this.gridOverlayGroup = new THREE.Group();
        this.thermalGroup = new THREE.Group();
        this.cableOverlayGroup = new THREE.Group();
        this.thermalParticles = [];
        this.cablePackets = [];
        this.dataPulses = [];
        this.streetLights = [];
        this.interiorLights = [];
        this.rainLines = null;
        this._rainActive = false;

        this._initRenderer();
        this._initTextures();
        this._initLighting();
        this._initEnvironment();
        this._initRainSystem();
        this.scene.add(this.facilityGroup);
        this.scene.add(this.gridOverlayGroup);
        this.scene.add(this.thermalGroup);
        this.scene.add(this.cableOverlayGroup);
        this.thermalGroup.visible = false;
        this.cableOverlayGroup.visible = false;

        // Initial wing build
        this.rebuildFacility(['main_hall', 'utility_yard'], false);
        this.applyLightingMode('dusk');
    }

    _initRenderer() {
        this.renderer = new THREE.WebGLRenderer({
            antialias: true,
            powerPreference: 'high-performance'
        });
        this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
        this.renderer.setSize(this.container.clientWidth || window.innerWidth, this.container.clientHeight || window.innerHeight);
        this.renderer.shadowMap.enabled = true;
        this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
        this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
        this.renderer.toneMappingExposure = 1.12;
        this.renderer.outputColorSpace = THREE.SRGBColorSpace;

        this.container.innerHTML = '';
        this.container.appendChild(this.renderer.domElement);
    }

    _makeCanvasTexture(size, drawFn, repeatX = 1, repeatY = 1) {
        const canvas = document.createElement('canvas');
        canvas.width = size;
        canvas.height = size;
        const ctx = canvas.getContext('2d');
        drawFn(ctx, size);
        const tex = new THREE.CanvasTexture(canvas);
        tex.colorSpace = THREE.SRGBColorSpace;
        tex.wrapS = THREE.RepeatWrapping;
        tex.wrapT = THREE.RepeatWrapping;
        tex.repeat.set(repeatX, repeatY);
        tex.anisotropy = 4;
        return tex;
    }

    _initTextures() {
        this.textures = {};

        // 1. Raised perforated data center floor tiles
        this.textures.raisedFloor = this._makeCanvasTexture(256, (ctx, s) => {
            ctx.fillStyle = '#1e293b';
            ctx.fillRect(0, 0, s, s);
            // Subtle brushed tile variation
            const half = s / 2;
            const shades = ['#212f44', '#1d2a3d', '#1f2c40', '#233147'];
            for (let y = 0; y < 2; y++) {
                for (let x = 0; x < 2; x++) {
                    ctx.fillStyle = shades[y * 2 + x];
                    ctx.fillRect(x * half + 2, y * half + 2, half - 4, half - 4);
                    // Micro ventilation perforations
                    ctx.fillStyle = 'rgba(10, 16, 28, 0.45)';
                    for (let py = 16; py < half - 12; py += 16) {
                        for (let px = 16; px < half - 12; px += 16) {
                            ctx.fillRect(x * half + px, y * half + py, 3, 3);
                        }
                    }
                }
            }
            // Crisp metallic tile seams
            ctx.strokeStyle = '#0f172a';
            ctx.lineWidth = 3;
            ctx.strokeRect(1.5, 1.5, s - 3, s - 3);
            ctx.beginPath();
            ctx.moveTo(half, 0); ctx.lineTo(half, s);
            ctx.moveTo(0, half); ctx.lineTo(s, half);
            ctx.stroke();

            // Faint technical corner crosshairs
            ctx.fillStyle = 'rgba(56, 189, 248, 0.22)';
            ctx.fillRect(half - 4, half - 1, 8, 2);
            ctx.fillRect(half - 1, half - 4, 2, 8);
        });

        // 2. Industrial concrete utility pad
        this.textures.concretePad = this._makeCanvasTexture(256, (ctx, s) => {
            ctx.fillStyle = '#334155';
            ctx.fillRect(0, 0, s, s);
            for (let i = 0; i < 650; i++) {
                const v = 45 + Math.floor(Math.random() * 24);
                ctx.fillStyle = `rgb(${v}, ${v + 8}, ${v + 18})`;
                ctx.fillRect(Math.random() * s, Math.random() * s, 3, 3);
            }
            ctx.strokeStyle = '#1e293b';
            ctx.lineWidth = 3;
            ctx.strokeRect(1.5, 1.5, s - 3, s - 3);
        });

        // 3. Asphalt road with lane dashes
        this.textures.asphalt = this._makeCanvasTexture(256, (ctx, s) => {
            ctx.fillStyle = '#1a202c';
            ctx.fillRect(0, 0, s, s);
            for (let i = 0; i < 900; i++) {
                const g = 22 + Math.floor(Math.random() * 22);
                ctx.fillStyle = `rgb(${g}, ${g + 4}, ${g + 10})`;
                ctx.fillRect(Math.random() * s, Math.random() * s, 2, 2);
            }
            // Shoulder lines
            ctx.fillStyle = 'rgba(226, 232, 240, 0.55)';
            ctx.fillRect(0, 12, s, 4);
            ctx.fillRect(0, s - 16, s, 4);
            // Dashed center line
            ctx.fillStyle = 'rgba(245, 158, 11, 0.72)';
            ctx.fillRect(24, s / 2 - 3, 88, 6);
            ctx.fillRect(152, s / 2 - 3, 80, 6);
        }, 8, 1);

        // 4. Manicured lawn grass
        this.textures.grass = this._makeCanvasTexture(256, (ctx, s) => {
            ctx.fillStyle = '#1b3828';
            ctx.fillRect(0, 0, s, s);
            for (let i = 0; i < 1100; i++) {
                const r = 22 + Math.floor(Math.random() * 14);
                const g = 50 + Math.floor(Math.random() * 24);
                const b = 34 + Math.floor(Math.random() * 14);
                ctx.fillStyle = `rgb(${r},${g},${b})`;
                ctx.fillRect(Math.random() * s, Math.random() * s, 3, 5);
            }
        }, 20, 20);

        // 5. Modern architectural metal wall cladding
        this.textures.cladding = this._makeCanvasTexture(256, (ctx, s) => {
            ctx.fillStyle = '#1e293b';
            ctx.fillRect(0, 0, s, s);
            for (let y = 0; y < s; y += 32) {
                ctx.fillStyle = y % 64 === 0 ? '#243247' : '#1b2638';
                ctx.fillRect(0, y, s, 30);
                ctx.fillStyle = '#0f172a';
                ctx.fillRect(0, y + 30, s, 2);
            }
            ctx.strokeStyle = 'rgba(148, 163, 184, 0.14)';
            ctx.lineWidth = 2;
            ctx.beginPath();
            ctx.moveTo(s / 2, 0);
            ctx.lineTo(s / 2, s);
            ctx.stroke();
        }, 4, 1);

        // 6. Solar photovoltaic panel grid
        this.textures.solar = this._makeCanvasTexture(256, (ctx, s) => {
            ctx.fillStyle = '#0b1d3a';
            ctx.fillRect(0, 0, s, s);
            ctx.strokeStyle = '#38bdf8';
            ctx.lineWidth = 1.5;
            for (let x = 0; x <= s; x += 32) {
                ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, s); ctx.stroke();
            }
            for (let y = 0; y <= s; y += 64) {
                ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(s, y); ctx.stroke();
            }
            ctx.strokeStyle = '#94a3b8';
            ctx.lineWidth = 4;
            ctx.strokeRect(2, 2, s - 4, s - 4);
        }, 3, 2);

        // 7. Parking lot bays
        this.textures.parking = this._makeCanvasTexture(512, (ctx, s) => {
            ctx.fillStyle = '#1f2937';
            ctx.fillRect(0, 0, s, s);
            for (let i = 0; i < 600; i++) {
                const g = 28 + Math.floor(Math.random() * 16);
                ctx.fillStyle = `rgb(${g}, ${g + 5}, ${g + 12})`;
                ctx.fillRect(Math.random() * s, Math.random() * s, 3, 3);
            }
            // Parking stall lines top and bottom rows
            ctx.fillStyle = 'rgba(226, 232, 240, 0.72)';
            const cols = 6;
            const step = s / cols;
            for (let i = 0; i <= cols; i++) {
                const x = Math.min(s - 4, Math.floor(i * step));
                ctx.fillRect(x, 12, 4, 155);
                ctx.fillRect(x, s - 167, 4, 155);
            }
            ctx.fillRect(0, 12, s, 4);
            ctx.fillRect(0, s - 16, s, 4);
            // EV blue bay accents on two stalls
            ctx.fillStyle = 'rgba(14, 165, 233, 0.35)';
            ctx.fillRect(step * 0 + 10, 22, step - 16, 138);
            ctx.fillRect(step * 1 + 10, 22, step - 16, 138);
        });
    }

    _initLighting() {
        this.hemiLight = new THREE.HemisphereLight(0x88b4e8, 0x1e293b, 0.72);
        this.scene.add(this.hemiLight);

        this.sunLight = new THREE.DirectionalLight(0xeef6ff, 1.55);
        this.sunLight.position.set(36, 48, 34);
        this.sunLight.castShadow = true;
        this.sunLight.shadow.mapSize.width = 2048;
        this.sunLight.shadow.mapSize.height = 2048;
        this.sunLight.shadow.camera.near = 5;
        this.sunLight.shadow.camera.far = 160;
        const d = 46;
        this.sunLight.shadow.camera.left = -d;
        this.sunLight.shadow.camera.right = d;
        this.sunLight.shadow.camera.top = d;
        this.sunLight.shadow.camera.bottom = -d;
        this.sunLight.shadow.bias = -0.0005;
        this.sunLight.shadow.normalBias = 0.04;
        this.scene.add(this.sunLight);

        // Cool cyan/blue fill light for industrial data center shine
        this.rimLight = new THREE.DirectionalLight(0x38bdf8, 0.45);
        this.rimLight.position.set(-34, 24, -28);
        this.scene.add(this.rimLight);

        // Interior overhead soft point lights for crisp data-hall visibility
        const interiorPositions = [
            [-4, 5.4, -2],
            [4, 5.4, 2],
            [16, 5.4, 0],
            [-16, 5.4, 0],
            [0, 5.4, -15]
        ];
        interiorPositions.forEach(([x, y, z]) => {
            const p = new THREE.PointLight(0xe0f2fe, 26, 36, 1.45);
            p.position.set(x, y, z);
            this.scene.add(p);
            this.interiorLights.push(p);
        });
    }

    applyLightingMode(mode) {
        this.lightingMode = mode;
        if (mode === 'day') {
            this.scene.background = new THREE.Color(0x9ec5e8);
            this.scene.fog = new THREE.FogExp2(0x9ec5e8, 0.0042);
            this.hemiLight.color.setHex(0xdbeafe);
            this.hemiLight.groundColor.setHex(0x475569);
            this.hemiLight.intensity = 1.25;
            this.sunLight.color.setHex(0xfffbeb);
            this.sunLight.intensity = 2.05;
            this.sunLight.position.set(34, 54, 28);
            this.rimLight.intensity = 0.45;
            this.renderer.toneMappingExposure = 1.08;
            this.streetLights.forEach(l => { l.intensity = 0; });
            this.interiorLights.forEach(l => { l.intensity = 14; });
        } else if (mode === 'night') {
            this.scene.background = new THREE.Color(0x060b14);
            this.scene.fog = new THREE.FogExp2(0x060b14, 0.0058);
            this.hemiLight.color.setHex(0x335a8a);
            this.hemiLight.groundColor.setHex(0x111a2b);
            this.hemiLight.intensity = 0.65;
            this.sunLight.color.setHex(0x7dd3fc);
            this.sunLight.intensity = 0.85;
            this.sunLight.position.set(-24, 40, 26);
            this.rimLight.intensity = 0.85;
            this.renderer.toneMappingExposure = 1.28;
            this.streetLights.forEach(l => { l.intensity = 18; });
            this.interiorLights.forEach(l => { l.intensity = 32; });
        } else {
            // 'dusk' — signature sleek dark-navy commercial twilight with crisp illuminated halls
            this.scene.background = new THREE.Color(0x101e33);
            this.scene.fog = new THREE.FogExp2(0x101e33, 0.0048);
            this.hemiLight.color.setHex(0x88b8e8);
            this.hemiLight.groundColor.setHex(0x24334b);
            this.hemiLight.intensity = 1.08;
            this.sunLight.color.setHex(0xfef0d5);
            this.sunLight.intensity = 1.65;
            this.sunLight.position.set(40, 38, 34);
            this.rimLight.intensity = 0.72;
            this.renderer.toneMappingExposure = 1.22;
            this.streetLights.forEach(l => { l.intensity = 12; });
            this.interiorLights.forEach(l => { l.intensity = 28; });
        }
    }

    setShadowsEnabled(enabled) {
        this.renderer.shadowMap.enabled = !!enabled;
        this.sunLight.castShadow = !!enabled;
    }

    _initEnvironment() {
        const envGroup = new THREE.Group();

        // Vast campus ground plane
        const grassGeo = new THREE.PlaneGeometry(260, 260);
        const grassMat = new THREE.MeshStandardMaterial({
            map: this.textures.grass,
            roughness: 0.92,
            metalness: 0.02
        });
        const ground = new THREE.Mesh(grassGeo, grassMat);
        ground.rotation.x = -Math.PI / 2;
        ground.position.y = -0.08;
        ground.receiveShadow = true;
        envGroup.add(ground);

        // Campus concrete apron surrounding the main campus footprint
        const apronGeo = new THREE.BoxGeometry(62, 0.14, 56);
        const apronMat = new THREE.MeshStandardMaterial({
            color: 0x263244,
            roughness: 0.85,
            metalness: 0.08
        });
        const apron = new THREE.Mesh(apronGeo, apronMat);
        apron.position.set(0, -0.05, 1);
        apron.receiveShadow = true;
        envGroup.add(apron);

        // Main avenue road along the south side
        const roadGeo = new THREE.PlaneGeometry(260, 10);
        const roadMat = new THREE.MeshStandardMaterial({
            map: this.textures.asphalt,
            roughness: 0.88,
            metalness: 0.06
        });
        const road = new THREE.Mesh(roadGeo, roadMat);
        road.rotation.x = -Math.PI / 2;
        road.position.set(0, -0.01, 33);
        road.receiveShadow = true;
        envGroup.add(road);

        // Campus entrance driveway connecting road to parking lot
        const driveGeo = new THREE.PlaneGeometry(8, 12);
        const driveMat = new THREE.MeshStandardMaterial({ color: 0x1e2633, roughness: 0.86 });
        const drive = new THREE.Mesh(driveGeo, driveMat);
        drive.rotation.x = -Math.PI / 2;
        drive.position.set(12, 0.01, 25);
        drive.receiveShadow = true;
        envGroup.add(drive);

        // Parking lot (south-east of building)
        const parkingGeo = new THREE.PlaneGeometry(22, 11);
        const parkingMat = new THREE.MeshStandardMaterial({
            map: this.textures.parking,
            roughness: 0.84,
            metalness: 0.05
        });
        const parking = new THREE.Mesh(parkingGeo, parkingMat);
        parking.rotation.x = -Math.PI / 2;
        parking.position.set(12, 0.03, 19);
        parking.receiveShadow = true;
        envGroup.add(parking);

        // Outdoor Utility Substation Pad (matches FLOOR_ZONES.utility_yard: x -12..-1, z 7..12 -> world x -24..-2, z 14..24)
        const padW = (FLOOR_ZONES.utility_yard.maxX - FLOOR_ZONES.utility_yard.minX) * TILE_SIZE;
        const padD = (FLOOR_ZONES.utility_yard.maxZ - FLOOR_ZONES.utility_yard.minZ) * TILE_SIZE;
        const padCX = ((FLOOR_ZONES.utility_yard.minX + FLOOR_ZONES.utility_yard.maxX) / 2) * TILE_SIZE;
        const padCZ = ((FLOOR_ZONES.utility_yard.minZ + FLOOR_ZONES.utility_yard.maxZ) / 2) * TILE_SIZE;

        const padTex = this.textures.concretePad.clone();
        padTex.needsUpdate = true;
        padTex.repeat.set(padW / 4, padD / 4);
        const padMesh = new THREE.Mesh(
            new THREE.BoxGeometry(padW + 0.6, 0.16, padD + 0.6),
            new THREE.MeshStandardMaterial({ map: padTex, roughness: 0.85, metalness: 0.1 })
        );
        padMesh.position.set(padCX, 0.0, padCZ);
        padMesh.receiveShadow = true;
        envGroup.add(padMesh);

        // Utility yard yellow/slate industrial safety border + perimeter fence posts
        this._buildUtilityFence(envGroup, padCX, padCZ, padW + 0.8, padD + 0.8);

        // Fiber-optic underground conduit bridge connecting Utility Yard & Street Fiber to Main Hall
        this._buildFiberConduit(envGroup);

        // Front Entrance Plaza & Illuminated Company Monument Sign
        this._buildEntrancePlaza(envGroup);

        // Parked modern cars in parking lot
        const carConfigs = [
            { x: 4.5, z: 15.6, rot: 0, color: 0xe2e8f0 },
            { x: 8.2, z: 15.6, rot: 0, color: 0x3b82f6 },
            { x: 15.6, z: 15.6, rot: 0, color: 0x475569 },
            { x: 19.3, z: 15.6, rot: 0, color: 0x0f172a },
            { x: 8.2, z: 22.4, rot: Math.PI, color: 0x94a3b8 },
            { x: 19.3, z: 22.4, rot: Math.PI, color: 0x0ea5e9 }
        ];
        carConfigs.forEach(cfg => envGroup.add(this._createStylizedCar(cfg.color, cfg.x, cfg.z, cfg.rot)));

        // Streetlights along road & parking
        [-28, -14, 0, 14, 28].forEach(x => {
            envGroup.add(this._createStreetLight(x, 27.6, Math.PI));
        });

        // Landscaping trees around campus perimeter
        const treeCoords = [
            [-33, -24], [-34, -12], [-33, 2], [-33, 18], [-26, 26],
            [33, -24], [34, -10], [33, 6], [32, 22], [26, 26],
            [-18, -28], [-4, -29], [10, -28], [22, -27],
            [-2, 25], [25, 16]
        ];
        treeCoords.forEach(([x, z], i) => {
            envGroup.add(this._createTree(x, z, 0.85 + (i % 4) * 0.18));
        });

        // Surrounding Tech Park & Distant Skyline Silhouette Buildings
        this._buildSurroundingCity(envGroup);

        this.scene.add(envGroup);
    }

    _buildUtilityFence(parent, cx, cz, w, d) {
        const postMat = new THREE.MeshStandardMaterial({ color: 0x64748b, metalness: 0.6, roughness: 0.4 });
        const railMat = new THREE.MeshStandardMaterial({ color: 0x475569, metalness: 0.5, roughness: 0.5 });
        const hazardMat = new THREE.MeshStandardMaterial({ color: 0xf59e0b, roughness: 0.5 });

        // Low curb hazard bars along yard perimeter
        const barH = 0.08;
        const northBar = new THREE.Mesh(new THREE.BoxGeometry(w, barH, 0.14), hazardMat);
        northBar.position.set(cx, 0.09, cz - d / 2);
        parent.add(northBar);

        const southBar = new THREE.Mesh(new THREE.BoxGeometry(w, barH, 0.14), hazardMat);
        southBar.position.set(cx, 0.09, cz + d / 2);
        parent.add(southBar);

        // Perimeter corner & interval steel posts with top rail (leaving north entrance clear for visibility)
        const postHeight = 1.75;
        const corners = [
            [cx - w / 2, cz - d / 2],
            [cx - w / 2, cz + d / 2],
            [cx + w / 2, cz + d / 2],
            [cx + w / 2, cz - d / 2]
        ];
        for (let i = 0; i < 3; i++) {
            const [x1, z1] = corners[i];
            const [x2, z2] = corners[i + 1];
            const dist = Math.hypot(x2 - x1, z2 - z1);
            const steps = Math.max(2, Math.floor(dist / 3.5));
            for (let s = 0; s <= steps; s++) {
                const t = s / steps;
                const px = x1 + (x2 - x1) * t;
                const pz = z1 + (z2 - z1) * t;
                const post = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, postHeight, 6), postMat);
                post.position.set(px, postHeight / 2, pz);
                post.castShadow = true;
                parent.add(post);
            }
            // Horizontal rails
            [0.65, 1.55].forEach(ry => {
                const rail = new THREE.Mesh(new THREE.BoxGeometry(Math.abs(x2 - x1) || 0.05, 0.05, Math.abs(z2 - z1) || 0.05), railMat);
                rail.position.set((x1 + x2) / 2, ry, (z1 + z2) / 2);
                parent.add(rail);
            });
        }
    }

    _buildFiberConduit(parent) {
        // Telecom fiber manhole & glowing cyan underground fiber pipe entering south building wall
        const vault = new THREE.Mesh(
            new THREE.CylinderGeometry(0.85, 0.9, 0.18, 16),
            new THREE.MeshStandardMaterial({ color: 0x334155, metalness: 0.7, roughness: 0.35 })
        );
        vault.position.set(0.5, 0.06, 26.2);
        parent.add(vault);

        const conduitMat = new THREE.MeshStandardMaterial({
            color: 0x06b6d4,
            emissive: 0x0891b2,
            emissiveIntensity: 0.6,
            roughness: 0.3,
            metalness: 0.5
        });
        const line = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.07, 16), conduitMat);
        line.position.set(0.5, 0.05, 18.2);
        parent.add(line);

        // Telecom fiber microwave/5G relay mast near utility yard
        const mastGroup = new THREE.Group();
        const tower = new THREE.Mesh(
            new THREE.CylinderGeometry(0.14, 0.38, 13.5, 8),
            new THREE.MeshStandardMaterial({ color: 0x94a3b8, metalness: 0.7, roughness: 0.3 })
        );
        tower.position.y = 6.75;
        tower.castShadow = true;
        mastGroup.add(tower);

        const dish = new THREE.Mesh(
            new THREE.CylinderGeometry(0.95, 0.25, 0.32, 16),
            new THREE.MeshStandardMaterial({ color: 0xe2e8f0, metalness: 0.4, roughness: 0.3 })
        );
        dish.rotation.x = Math.PI / 2.4;
        dish.position.set(0, 11.2, 0.55);
        mastGroup.add(dish);

        const beacon = new THREE.Mesh(
            new THREE.SphereGeometry(0.18, 10, 10),
            new THREE.MeshStandardMaterial({ color: 0xef4444, emissive: 0xef4444, emissiveIntensity: 2.2 })
        );
        beacon.position.y = 13.6;
        mastGroup.add(beacon);
        this.mastBeacon = beacon;

        mastGroup.position.set(-25.5, 0, 14.5);
        parent.add(mastGroup);
    }

    _buildEntrancePlaza(parent) {
        const plaza = new THREE.Mesh(
            new THREE.BoxGeometry(8, 0.2, 4.2),
            new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.75, metalness: 0.1 })
        );
        plaza.position.set(0, 0.04, 11.9);
        plaza.receiveShadow = true;
        parent.add(plaza);

        // Sleek illuminated monument pylon by entrance
        const pylon = new THREE.Mesh(
            new THREE.BoxGeometry(3.4, 1.5, 0.45),
            new THREE.MeshStandardMaterial({ color: 0x0f172a, metalness: 0.6, roughness: 0.3 })
        );
        pylon.position.set(4.8, 0.85, 25.5);
        pylon.castShadow = true;
        parent.add(pylon);

        const accent = new THREE.Mesh(
            new THREE.BoxGeometry(3.1, 0.14, 0.48),
            new THREE.MeshStandardMaterial({ color: 0x38bdf8, emissive: 0x0ea5e9, emissiveIntensity: 1.5 })
        );
        accent.position.set(4.8, 1.32, 25.5);
        parent.add(accent);
    }

    _createStylizedCar(colorHex, x, z, rotY) {
        const g = new THREE.Group();
        const bodyMat = new THREE.MeshStandardMaterial({ color: colorHex, metalness: 0.55, roughness: 0.3 });
        const glassMat = new THREE.MeshStandardMaterial({ color: 0x0f172a, metalness: 0.85, roughness: 0.12 });
        const wheelMat = new THREE.MeshStandardMaterial({ color: 0x111827, roughness: 0.85 });

        const lower = new THREE.Mesh(new THREE.BoxGeometry(1.75, 0.52, 3.85), bodyMat);
        lower.position.y = 0.48;
        lower.castShadow = true;
        g.add(lower);

        const cabin = new THREE.Mesh(new THREE.BoxGeometry(1.52, 0.48, 1.95), bodyMat);
        cabin.position.set(0, 0.94, -0.15);
        cabin.castShadow = true;
        g.add(cabin);

        const windshield = new THREE.Mesh(new THREE.BoxGeometry(1.55, 0.36, 1.65), glassMat);
        windshield.position.set(0, 0.95, -0.15);
        g.add(windshield);

        const wheelGeo = new THREE.CylinderGeometry(0.28, 0.28, 0.22, 10);
        [[-0.86, 1.15], [0.86, 1.15], [-0.86, -1.15], [0.86, -1.15]].forEach(([wx, wz]) => {
            const w = new THREE.Mesh(wheelGeo, wheelMat);
            w.rotation.z = Math.PI / 2;
            w.position.set(wx, 0.28, wz);
            g.add(w);
        });

        g.position.set(x, 0.04, z);
        g.rotation.y = rotY;
        return g;
    }

    _createStreetLight(x, z, rotY) {
        const g = new THREE.Group();
        const poleMat = new THREE.MeshStandardMaterial({ color: 0x475569, metalness: 0.7, roughness: 0.35 });
        const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.12, 5.5, 8), poleMat);
        pole.position.y = 2.75;
        pole.castShadow = true;
        g.add(pole);

        const arm = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.12, 1.35), poleMat);
        arm.position.set(0, 5.45, -0.6);
        g.add(arm);

        const lamp = new THREE.Mesh(
            new THREE.BoxGeometry(0.45, 0.1, 0.65),
            new THREE.MeshStandardMaterial({ color: 0xe0f2fe, emissive: 0xbae6fd, emissiveIntensity: 1.8 })
        );
        lamp.position.set(0, 5.38, -1.15);
        g.add(lamp);

        const pt = new THREE.PointLight(0xbae6fd, 10, 16, 1.7);
        pt.position.set(0, 5.0, -1.15);
        g.add(pt);
        this.streetLights.push(pt);

        g.position.set(x, 0, z);
        g.rotation.y = rotY;
        return g;
    }

    _createTree(x, z, scale = 1) {
        const g = new THREE.Group();
        const trunk = new THREE.Mesh(
            new THREE.CylinderGeometry(0.16, 0.26, 2.2, 7),
            new THREE.MeshStandardMaterial({ color: 0x4a3728, roughness: 0.9 })
        );
        trunk.position.y = 1.1;
        trunk.castShadow = true;
        g.add(trunk);

        const foliageMat = new THREE.MeshStandardMaterial({ color: 0x1e5638, roughness: 0.82 });
        const foliageMat2 = new THREE.MeshStandardMaterial({ color: 0x276a45, roughness: 0.82 });

        const c1 = new THREE.Mesh(new THREE.ConeGeometry(1.65, 3.0, 7), foliageMat);
        c1.position.y = 3.1;
        c1.castShadow = true;
        g.add(c1);

        const c2 = new THREE.Mesh(new THREE.ConeGeometry(1.25, 2.5, 7), foliageMat2);
        c2.position.y = 4.6;
        c2.castShadow = true;
        g.add(c2);

        g.position.set(x, 0, z);
        g.scale.setScalar(scale);
        return g;
    }

    _buildSurroundingCity(parent) {
        const bldgMat = new THREE.MeshStandardMaterial({ color: 0x151f30, roughness: 0.65, metalness: 0.35 });
        const winMat = new THREE.MeshStandardMaterial({
            color: 0x38bdf8,
            emissive: 0x0284c7,
            emissiveIntensity: 0.45,
            roughness: 0.25
        });

        const structures = [
            // Neighboring tech offices
            { x: -56, z: -20, w: 18, h: 12, d: 16 },
            { x: -58, z: 8, w: 16, h: 9, d: 20 },
            { x: 56, z: -18, w: 20, h: 14, d: 18 },
            { x: 58, z: 12, w: 16, h: 10, d: 16 },
            // Distant horizon towers
            { x: -42, z: -64, w: 16, h: 28, d: 16 },
            { x: -16, z: -72, w: 22, h: 36, d: 18 },
            { x: 18, z: -68, w: 18, h: 32, d: 16 },
            { x: 46, z: -62, w: 20, h: 24, d: 18 },
            { x: -78, z: -48, w: 22, h: 22, d: 22 },
            { x: 76, z: -44, w: 22, h: 26, d: 22 },
            { x: -35, z: 62, w: 20, h: 14, d: 16 },
            { x: 35, z: 62, w: 24, h: 16, d: 18 }
        ];

        structures.forEach(s => {
            const box = new THREE.Mesh(new THREE.BoxGeometry(s.w, s.h, s.d), bldgMat);
            box.position.set(s.x, s.h / 2 - 0.1, s.z);
            box.receiveShadow = true;
            parent.add(box);

            // Subtle architectural illuminated horizontal ribbon bands
            const rows = Math.max(2, Math.floor(s.h / 5));
            for (let r = 1; r < rows; r++) {
                const strip = new THREE.Mesh(
                    new THREE.BoxGeometry(s.w + 0.12, 0.42, s.d + 0.12),
                    winMat
                );
                strip.position.set(s.x, r * 4.5, s.z);
                parent.add(strip);
            }
        });
    }

    // Rebuilds indoor server halls, walls, cutaway roofs, overhead cable trays, solar arrays, and floor grid
    rebuildFacility(unlockedZoneIds, hasSolarResearch = false) {
        // Clear old facility geometry
        while (this.facilityGroup.children.length > 0) {
            const child = this.facilityGroup.children[0];
            this.facilityGroup.remove(child);
        }
        this.roofMeshes = [];
        this.cutawayWallMeshes = [];
        this.dataPulses = [];
        this.solarGroup = new THREE.Group();

        const unlockedIndoor = unlockedZoneIds
            .map(id => FLOOR_ZONES[id])
            .filter(z => z && z.zoneType === 'indoor');

        const wallH = 6.2;
        const wallThick = 0.38;

        const wallMat = new THREE.MeshStandardMaterial({
            map: this.textures.cladding,
            roughness: 0.55,
            metalness: 0.45
        });
        const roofMat = new THREE.MeshStandardMaterial({
            color: 0x1e293b,
            roughness: 0.6,
            metalness: 0.35,
            transparent: true,
            opacity: this._roofOpacityCurrent
        });
        const glassMat = new THREE.MeshPhysicalMaterial({
            color: 0x7dd3fc,
            roughness: 0.12,
            metalness: 0.15,
            transmission: 0.35,
            transparent: true,
            opacity: 0.38
        });
        const accentLedMat = new THREE.MeshStandardMaterial({
            color: 0x38bdf8,
            emissive: 0x0ea5e9,
            emissiveIntensity: 1.5
        });
        const cableTrayMat = new THREE.MeshStandardMaterial({
            color: 0xf97316,
            emissive: 0xea580c,
            emissiveIntensity: 0.25,
            metalness: 0.5,
            roughness: 0.4
        });

        const hasZone = id => unlockedZoneIds.includes(id);

        unlockedIndoor.forEach(zone => {
            const w = (zone.maxX - zone.minX) * TILE_SIZE;
            const d = (zone.maxZ - zone.minZ) * TILE_SIZE;
            const cx = ((zone.minX + zone.maxX) / 2) * TILE_SIZE;
            const cz = ((zone.minZ + zone.maxZ) / 2) * TILE_SIZE;

            // 1. Raised Data Center Floor
            const floorTex = this.textures.raisedFloor.clone();
            floorTex.needsUpdate = true;
            floorTex.repeat.set((zone.maxX - zone.minX) / 2, (zone.maxZ - zone.minZ) / 2);

            const floorMesh = new THREE.Mesh(
                new THREE.BoxGeometry(w, 0.24, d),
                new THREE.MeshStandardMaterial({
                    map: floorTex,
                    roughness: 0.52,
                    metalness: 0.22
                })
            );
            floorMesh.position.set(cx, 0.0, cz);
            floorMesh.receiveShadow = true;
            this.facilityGroup.add(floorMesh);

            // Structural corner columns
            const colGeo = new THREE.BoxGeometry(0.45, wallH, 0.45);
            const colMat = new THREE.MeshStandardMaterial({ color: 0x334155, metalness: 0.65, roughness: 0.35 });
            [
                [cx - w / 2 + 0.22, cz - d / 2 + 0.22],
                [cx + w / 2 - 0.22, cz - d / 2 + 0.22],
                [cx - w / 2 + 0.22, cz + d / 2 - 0.22],
                [cx + w / 2 - 0.22, cz + d / 2 - 0.22]
            ].forEach(([px, pz]) => {
                const col = new THREE.Mesh(colGeo, colMat);
                col.position.set(px, wallH / 2, pz);
                col.castShadow = true;
                this.facilityGroup.add(col);
            });

            // 2. Smart Perimeter Walls (omit shared interior walls when adjacent wing is unlocked!)
            const buildNorthWall = !(zone.id !== 'north_wing' && hasZone('north_wing'));
            const buildSouthWall = !(zone.id === 'north_wing');
            const buildEastWall = !(zone.id === 'main_hall' && hasZone('east_wing')) && !(zone.id === 'west_wing');
            const buildWestWall = !(zone.id === 'main_hall' && hasZone('west_wing')) && !(zone.id === 'east_wing');

            if (buildNorthWall) {
                const nw = new THREE.Mesh(new THREE.BoxGeometry(w, wallH, wallThick), wallMat);
                nw.position.set(cx, wallH / 2, cz - d / 2);
                nw.castShadow = true;
                nw.receiveShadow = true;
                this.facilityGroup.add(nw);
            }

            if (buildWestWall) {
                const ww = new THREE.Mesh(new THREE.BoxGeometry(wallThick, wallH, d), wallMat);
                ww.position.set(cx - w / 2, wallH / 2, cz);
                ww.castShadow = true;
                ww.receiveShadow = true;
                this.facilityGroup.add(ww);
            }

            if (buildEastWall) {
                const ew = new THREE.Mesh(new THREE.BoxGeometry(wallThick, wallH, d), wallMat);
                ew.position.set(cx + w / 2, wallH / 2, cz);
                ew.castShadow = true;
                ew.receiveShadow = true;
                this.facilityGroup.add(ew);
            }

            if (buildSouthWall) {
                // Modern glass curtain front wall (fades cleanly in interior mode so view is unobstructed!)
                const swMat = glassMat.clone();
                const sw = new THREE.Mesh(new THREE.BoxGeometry(w - 0.4, wallH - 1.1, 0.2), swMat);
                sw.position.set(cx, wallH / 2 + 0.15, cz + d / 2);
                this.facilityGroup.add(sw);
                this.cutawayWallMeshes.push(sw);

                // Low architectural base plinth always visible
                const plinth = new THREE.Mesh(new THREE.BoxGeometry(w, 0.55, wallThick), wallMat);
                plinth.position.set(cx, 0.28, cz + d / 2);
                this.facilityGroup.add(plinth);
            }

            // 3. Sleek Overhead Steel Fiber-Optic Ladder Tray, Wall LED Strips & Data Pulses
            const traySteelMat = new THREE.MeshStandardMaterial({ color: 0x64748b, metalness: 0.72, roughness: 0.35 });
            [-0.22, 0.22].forEach(rz => {
                const rail = new THREE.Mesh(new THREE.BoxGeometry(w - 1.4, 0.08, 0.06), traySteelMat);
                rail.position.set(cx, wallH - 0.82, cz + rz);
                this.facilityGroup.add(rail);
            });
            // Thin glowing amber fiber bundle nested inside steel ladder tray
            const fiberBundle = new THREE.Mesh(new THREE.BoxGeometry(w - 1.6, 0.05, 0.14), cableTrayMat);
            fiberBundle.position.set(cx, wallH - 0.80, cz);
            this.facilityGroup.add(fiberBundle);

            // Architectural interior cool-white LED light strips along north wall
            if (buildNorthWall) {
                const ledStrip = new THREE.Mesh(
                    new THREE.BoxGeometry(w - 2.4, 0.08, 0.12),
                    new THREE.MeshBasicMaterial({ color: 0xbae6fd })
                );
                ledStrip.position.set(cx, wallH - 0.55, cz - d / 2 + 0.26);
                this.facilityGroup.add(ledStrip);
            }

            // Animated data pulse particles gliding along fiber tray
            for (let p = 0; p < 3; p++) {
                const orb = new THREE.Mesh(
                    new THREE.BoxGeometry(0.55, 0.07, 0.18),
                    new THREE.MeshBasicMaterial({ color: 0x38bdf8 })
                );
                orb.position.set(cx, wallH - 0.76, cz);
                this.facilityGroup.add(orb);
                this.dataPulses.push({
                    mesh: orb,
                    minX: cx - w / 2 + 1.2,
                    maxX: cx + w / 2 - 1.2,
                    phase: p / 3 + Math.random() * 0.2,
                    speed: 0.22 + Math.random() * 0.12
                });
            }

            // 4. Removable Architectural Roof + Neon Cyan Architectural Trim
            const rMat = roofMat.clone();
            const roof = new THREE.Mesh(new THREE.BoxGeometry(w + 0.7, 0.45, d + 0.7), rMat);
            roof.position.set(cx, wallH + 0.22, cz);
            roof.castShadow = true;
            roof.receiveShadow = true;
            this.facilityGroup.add(roof);
            this.roofMeshes.push(roof);

            const trimMat = accentLedMat.clone();
            trimMat.transparent = true;
            trimMat.opacity = this._roofOpacityCurrent;
            const frontTrim = new THREE.Mesh(new THREE.BoxGeometry(w + 0.78, 0.16, 0.18), trimMat);
            frontTrim.position.set(cx, wallH + 0.18, cz + d / 2 + 0.36);
            this.facilityGroup.add(frontTrim);
            this.roofMeshes.push(frontTrim);

            // Rooftop HVAC vent units (visible in exterior mode)
            const hvacMat = new THREE.MeshStandardMaterial({
                color: 0x64748b,
                roughness: 0.5,
                metalness: 0.4,
                transparent: true,
                opacity: this._roofOpacityCurrent
            });
            const hvac = new THREE.Mesh(new THREE.BoxGeometry(3.2, 1.1, 2.2), hvacMat);
            hvac.position.set(cx - w * 0.24, wallH + 0.95, cz - d * 0.15);
            this.facilityGroup.add(hvac);
            this.roofMeshes.push(hvac);

            // Solar roof arrays (appear once Renewable Energy is researched!)
            if (hasSolarResearch) {
                const solarMat = new THREE.MeshStandardMaterial({
                    map: this.textures.solar,
                    roughness: 0.25,
                    metalness: 0.6,
                    transparent: true,
                    opacity: this._roofOpacityCurrent
                });
                const panelRows = Math.max(1, Math.floor(d / 6));
                for (let r = 0; r < panelRows; r++) {
                    const panel = new THREE.Mesh(new THREE.BoxGeometry(w * 0.56, 0.1, 3.2), solarMat);
                    panel.position.set(cx + w * 0.14, wallH + 0.72, cz - d * 0.22 + r * 4.5);
                    panel.rotation.x = 0.22;
                    this.solarGroup.add(panel);
                    this.roofMeshes.push(panel);
                }
            }
        });

        this.facilityGroup.add(this.solarGroup);
        this._rebuildGridOverlay(unlockedZoneIds);
        this._syncRoofVisibilityImmediate();
    }

    _rebuildGridOverlay(unlockedZoneIds) {
        while (this.gridOverlayGroup.children.length > 0) {
            this.gridOverlayGroup.remove(this.gridOverlayGroup.children[0]);
        }
        this.zoneGridMeshes = { indoor: [], outdoor: [] };

        unlockedZoneIds.forEach(id => {
            const z = FLOOR_ZONES[id];
            if (!z) return;
            const points = [];
            const y = 0.145;
            for (let gx = z.minX; gx <= z.maxX; gx++) {
                points.push(gx * TILE_SIZE, y, z.minZ * TILE_SIZE);
                points.push(gx * TILE_SIZE, y, z.maxZ * TILE_SIZE);
            }
            for (let gz = z.minZ; gz <= z.maxZ; gz++) {
                points.push(z.minX * TILE_SIZE, y, gz * TILE_SIZE);
                points.push(z.maxX * TILE_SIZE, y, gz * TILE_SIZE);
            }
            const geo = new THREE.BufferGeometry();
            geo.setAttribute('position', new THREE.Float32BufferAttribute(points, 3));
            const color = z.zoneType === 'outdoor' ? 0xf59e0b : 0x38bdf8;
            const mat = new THREE.LineBasicMaterial({
                color,
                transparent: true,
                opacity: 0.35
            });
            const lines = new THREE.LineSegments(geo, mat);
            this.gridOverlayGroup.add(lines);
            this.zoneGridMeshes[z.zoneType].push(lines);
        });

        this._updateGridVisibility();
    }

    setBuildGrid(visible, zoneFilter = null) {
        this.buildGridVisible = visible;
        this.buildZoneFilter = zoneFilter;
        this._updateGridVisibility();
    }

    setShowGridAlways(flag) {
        this.showGridAlways = !!flag;
        this._updateGridVisibility();
    }

    _updateGridVisibility() {
        const show = this.buildGridVisible || this.showGridAlways;
        this.gridOverlayGroup.visible = show;
        if (!show || !this.zoneGridMeshes) return;

        ['indoor', 'outdoor'].forEach(type => {
            const match = !this.buildZoneFilter || this.buildZoneFilter === 'any' || this.buildZoneFilter === type;
            this.zoneGridMeshes[type].forEach(line => {
                line.material.opacity = this.buildGridVisible ? (match ? 0.58 : 0.1) : 0.22;
            });
        });
    }

    setViewMode(mode) {
        this.viewMode = mode === 'building' ? 'building' : 'interior';
        this._roofOpacityTarget = this.viewMode === 'building' ? 1.0 : 0.0;
    }

    _syncRoofVisibilityImmediate() {
        this._roofOpacityCurrent = this.viewMode === 'building' ? 1.0 : 0.0;
        const vis = this._roofOpacityCurrent > 0.02;
        this.roofMeshes.forEach(m => {
            m.visible = vis;
            if (m.material) m.material.opacity = this._roofOpacityCurrent;
        });
        this.cutawayWallMeshes.forEach(m => {
            m.visible = vis;
            if (m.material) m.material.opacity = this._roofOpacityCurrent * 0.42;
        });
    }

    _initRainSystem() {
        const dropCount = 320;
        const positions = new Float32Array(dropCount * 6);
        for (let i = 0; i < dropCount; i++) {
            const x = (Math.random() - 0.5) * 90;
            const y = Math.random() * 34;
            const z = (Math.random() - 0.5) * 90;
            positions[i * 6 + 0] = x;
            positions[i * 6 + 1] = y;
            positions[i * 6 + 2] = z;
            positions[i * 6 + 3] = x - 0.12;
            positions[i * 6 + 4] = y - 1.35;
            positions[i * 6 + 5] = z + 0.08;
        }
        const geo = new THREE.BufferGeometry();
        geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
        const mat = new THREE.LineBasicMaterial({ color: 0x93c5fd, transparent: true, opacity: 0.42 });
        this.rainLines = new THREE.LineSegments(geo, mat);
        this.rainLines.visible = false;
        this.scene.add(this.rainLines);
    }

    setDynamicDayCycle(enabled) {
        this.dynamicDayCycle = !!enabled;
        if (!this.dynamicDayCycle) {
            this.applyLightingMode(this.lightingMode);
        }
    }

    setThermalOverlay(enabled) {
        this.thermalOverlayEnabled = !!enabled;
        this.thermalGroup.visible = this.thermalOverlayEnabled;
    }

    setCableOverlay(enabled) {
        this.cableOverlayEnabled = !!enabled;
        this.cableOverlayGroup.visible = this.cableOverlayEnabled;
    }

    updateCableOverlay(buildingList) {
        if (!this.cableOverlayEnabled) return;
        while (this.cableOverlayGroup.children.length > 0) {
            this.cableOverlayGroup.remove(this.cableOverlayGroup.children[0]);
        }
        this.cablePackets = [];

        const netSources = buildingList.filter(b => b.typeId === 'network_switch' || b.typeId === 'edge_router');
        const powerSources = buildingList.filter(b => ['transformer', 'ups_system', 'battery_room', 'generator'].includes(b.typeId));
        const racks = buildingList.filter(b => b.typeId === 'server_rack' || b.typeId === 'storage_array');
        const coolers = buildingList.filter(b => b.typeId === 'cooling_unit' || b.typeId === 'liquid_cooling');

        const addRoutedLine = (fromX, fromZ, toX, toZ, y, colorHex, withPacket) => {
            // Orthogonal Manhattan data-center conduit path
            const pts = [
                new THREE.Vector3(fromX, y, fromZ),
                new THREE.Vector3(fromX, y, toZ),
                new THREE.Vector3(toX, y, toZ)
            ];
            const geo = new THREE.BufferGeometry().setFromPoints(pts);
            const mat = new THREE.LineBasicMaterial({ color: colorHex, transparent: true, opacity: 0.85 });
            this.cableOverlayGroup.add(new THREE.Line(geo, mat));

            if (withPacket) {
                const pkt = new THREE.Mesh(
                    new THREE.BoxGeometry(0.26, 0.12, 0.26),
                    new THREE.MeshBasicMaterial({ color: colorHex })
                );
                pkt.position.copy(pts[0]);
                this.cableOverlayGroup.add(pkt);
                this.cablePackets.push({
                    mesh: pkt,
                    pts,
                    phase: Math.random(),
                    speed: 0.35 + Math.random() * 0.25
                });
            }
        };

        // Cyan Fiber lines: Switches/Routers -> Server Racks & Storage (or campus fiber entry [0.5, 10])
        racks.forEach(rack => {
            let src = null;
            let bestDist = Infinity;
            netSources.forEach(ns => {
                const d = Math.hypot(ns.worldX - rack.worldX, ns.worldZ - rack.worldZ);
                if (d < bestDist) { bestDist = d; src = ns; }
            });
            const fx = src ? src.worldX : 0.5;
            const fz = src ? src.worldZ : 10.0;
            addRoutedLine(fx, fz, rack.worldX, rack.worldZ, 2.85, 0x06b6d4, true);
        });

        // Amber Power bus lines: Transformers/UPS/Generators -> Racks & Coolers
        const powerLoads = [...racks, ...coolers];
        powerLoads.forEach(load => {
            let src = null;
            let bestDist = Infinity;
            powerSources.forEach(ps => {
                const d = Math.hypot(ps.worldX - load.worldX, ps.worldZ - load.worldZ);
                if (d < bestDist) { bestDist = d; src = ps; }
            });
            const fx = src ? src.worldX : -10;
            const fz = src ? src.worldZ : 11;
            addRoutedLine(fx, fz, load.worldX, load.worldZ, 0.26, 0xf59e0b, false);
        });
    }

    updateThermalOverlay(buildingList, avgTempC) {
        if (!this.thermalOverlayEnabled) return;
        while (this.thermalGroup.children.length > 0) {
            this.thermalGroup.remove(this.thermalGroup.children[0]);
        }
        this.thermalParticles = [];

        buildingList.forEach(b => {
            const isCooling = b.typeId === 'cooling_unit' || b.typeId === 'liquid_cooling';
            const isHeat = b.typeId === 'server_rack' || b.typeId === 'storage_array' || b.typeId === 'network_switch' || b.typeId === 'edge_router';
            if (!isCooling && !isHeat) return;

            let color = 0x06b6d4;
            let radius = 3.2;
            if (isHeat) {
                const localT = typeof b.localTempC === 'number' ? b.localTempC : avgTempC;
                color = localT >= 39 ? 0xef4444 : localT >= 31 ? 0xf59e0b : 0x10b981;
                const serverLoad = b.servers ? Math.min(1, b.servers.length / 6) : 0.35;
                radius = 1.55 + serverLoad * 1.45;

                // Subtle rising warm exhaust particles above active heated racks
                if (localT >= 27) {
                    const p = new THREE.Mesh(
                        new THREE.BoxGeometry(0.22, 0.22, 0.22),
                        new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.72 })
                    );
                    p.position.set(b.worldX, 2.8, b.worldZ);
                    this.thermalGroup.add(p);
                    this.thermalParticles.push({
                        mesh: p,
                        kind: 'heat',
                        baseX: b.worldX,
                        baseZ: b.worldZ,
                        phase: Math.random() * 5
                    });
                }

                // Cold-aisle pairing highlight bar if this rack has cold-aisle bonus!
                if (b.inColdAisle) {
                    const badgeRing = new THREE.Mesh(
                        new THREE.RingGeometry(1.02, 1.18, 16),
                        new THREE.MeshBasicMaterial({ color: 0x38bdf8, transparent: true, opacity: 0.85, side: THREE.DoubleSide })
                    );
                    badgeRing.rotation.x = -Math.PI / 2;
                    badgeRing.position.set(b.worldX, 0.19, b.worldZ);
                    this.thermalGroup.add(badgeRing);
                }
            } else {
                color = 0x06b6d4;
                const reachTiles = b.typeId === 'liquid_cooling'
                    ? 6.0
                    : (9.0 + ((b.level || 1) - 1) * 1.2);
                const reachWorld = reachTiles * TILE_SIZE;
                radius = b.typeId === 'liquid_cooling' ? 5.2 : 3.8;

                // Show exact CRAC cooling coverage perimeter ring on the floor!
                if (b.typeId === 'cooling_unit') {
                    const reachRing = new THREE.Mesh(
                        new THREE.RingGeometry(reachWorld - 0.16, reachWorld, 48),
                        new THREE.MeshBasicMaterial({ color: 0x22d3ee, transparent: true, opacity: 0.42, side: THREE.DoubleSide })
                    );
                    reachRing.rotation.x = -Math.PI / 2;
                    reachRing.position.set(b.worldX, 0.18, b.worldZ);
                    this.thermalGroup.add(reachRing);

                    // Draw chilled-air flow lines directly to every Server Rack this CRAC is cooling!
                    buildingList.forEach(rack => {
                        if (rack.typeId !== 'server_rack') return;
                        const dTiles = Math.hypot(rack.worldX - b.worldX, rack.worldZ - b.worldZ) / TILE_SIZE;
                        if (dTiles <= reachTiles) {
                            const pts = [
                                new THREE.Vector3(b.worldX, 0.35, b.worldZ),
                                new THREE.Vector3((b.worldX + rack.worldX) / 2, 0.65, (b.worldZ + rack.worldZ) / 2),
                                new THREE.Vector3(rack.worldX, 0.35, rack.worldZ)
                            ];
                            const lineGeo = new THREE.BufferGeometry().setFromPoints(pts);
                            const lineMat = new THREE.LineBasicMaterial({ color: 0x38bdf8, transparent: true, opacity: 0.65 });
                            this.thermalGroup.add(new THREE.Line(lineGeo, lineMat));
                        }
                    });
                }

                // Animated expanding cold airflow wave ring around CRAC/Chiller
                const wave = new THREE.Mesh(
                    new THREE.RingGeometry(0.8, 1.05, 24),
                    new THREE.MeshBasicMaterial({ color: 0x38bdf8, transparent: true, opacity: 0.55, side: THREE.DoubleSide })
                );
                wave.rotation.x = -Math.PI / 2;
                wave.position.set(b.worldX, 0.22, b.worldZ);
                this.thermalGroup.add(wave);
                this.thermalParticles.push({
                    mesh: wave,
                    kind: 'cool',
                    maxScale: b.typeId === 'liquid_cooling' ? 4.4 : 4.2,
                    phase: Math.random() * 4
                });
            }

            const disc = new THREE.Mesh(
                new THREE.CircleGeometry(radius, 20),
                new THREE.MeshBasicMaterial({
                    color,
                    transparent: true,
                    opacity: 0.30,
                    depthWrite: false
                })
            );
            disc.rotation.x = -Math.PI / 2;
            disc.position.set(b.worldX, 0.16, b.worldZ);
            this.thermalGroup.add(disc);
        });
    }

    applyWeatherVisuals(weather, timeOfDay, elapsed) {
        this._rainActive = Boolean(weather && weather.rainIntensity > 0);
        if (this.rainLines) {
            this.rainLines.visible = this._rainActive;
        }

        if (this.dynamicDayCycle) {
            // Smooth continuous Day/Night sun arc (0.25 dawn, 0.5 noon, 0.75 dusk, 0.0 midnight)
            const angle = (timeOfDay - 0.25) * Math.PI * 2;
            const sunHeight = Math.sin(angle); // -1..1
            const dayFactor = THREE.MathUtils.clamp((sunHeight + 0.25) / 1.15, 0, 1);

            const nightCol = new THREE.Color(0x070e1c);
            const dayCol = new THREE.Color(0x8bbde6);
            const skyCol = nightCol.clone().lerp(dayCol, dayFactor);
            if (weather && weather.id === 'storm') skyCol.multiplyScalar(0.55);
            else if (weather && weather.id === 'heatwave') skyCol.lerp(new THREE.Color(0xd99b66), 0.18);

            this.scene.background = skyCol;
            if (this.scene.fog) this.scene.fog.color.copy(skyCol);

            this.sunLight.position.set(Math.cos(angle) * 46, Math.max(12, sunHeight * 52 + 16), 30);
            this.sunLight.intensity = 0.65 + dayFactor * 1.45;
            this.hemiLight.intensity = 0.62 + dayFactor * 0.65;
            const lampOn = dayFactor < 0.45 ? (1 - dayFactor * 2) * 16 : 0;
            this.streetLights.forEach(l => { l.intensity = lampOn; });
        }

        // Subtle lightning flash during thunderstorm
        if (this._rainActive && Math.sin(elapsed * 2.7) > 0.992 && Math.sin(elapsed * 19.3) > 0.65) {
            this.hemiLight.intensity = 2.6;
        } else if (!this.dynamicDayCycle && this._rainActive) {
            // Restore lighting baseline smoothly
            const targetHemi = this.lightingMode === 'day' ? 1.05 : this.lightingMode === 'night' ? 0.6 : 0.95;
            this.hemiLight.intensity += (targetHemi - this.hemiLight.intensity) * 0.15;
        }
    }

    resize() {
        const w = this.container.clientWidth || window.innerWidth;
        const h = this.container.clientHeight || window.innerHeight;
        this.renderer.setSize(w, h);
        return { width: w, height: h };
    }

    update(dt, elapsed) {
        // Smooth roof cutaway opacity fade
        const diff = this._roofOpacityTarget - this._roofOpacityCurrent;
        if (Math.abs(diff) > 0.005) {
            this._roofOpacityCurrent += diff * Math.min(1, dt * 7.5);
            const vis = this._roofOpacityCurrent > 0.02;
            this.roofMeshes.forEach(m => {
                m.visible = vis;
                if (m.material) m.material.opacity = this._roofOpacityCurrent;
            });
            this.cutawayWallMeshes.forEach(m => {
                m.visible = vis;
                if (m.material) m.material.opacity = this._roofOpacityCurrent * 0.42;
            });
        }

        // Animate overhead fiber-optic data pulses
        for (let i = 0; i < this.dataPulses.length; i++) {
            const p = this.dataPulses[i];
            const t = (elapsed * p.speed + p.phase) % 1;
            p.mesh.position.x = p.minX + (p.maxX - p.minX) * t;
        }

        // Animate 3D cable routing packets
        if (this.cableOverlayEnabled && this.cablePackets.length > 0) {
            for (let i = 0; i < this.cablePackets.length; i++) {
                const pkt = this.cablePackets[i];
                const t = (elapsed * pkt.speed + pkt.phase) % 1;
                if (t < 0.5) {
                    pkt.mesh.position.lerpVectors(pkt.pts[0], pkt.pts[1], t * 2);
                } else {
                    pkt.mesh.position.lerpVectors(pkt.pts[1], pkt.pts[2], (t - 0.5) * 2);
                }
            }
        }

        // Animate thermal airflow waves & rising exhaust particles
        if (this.thermalOverlayEnabled && this.thermalParticles.length > 0) {
            for (let i = 0; i < this.thermalParticles.length; i++) {
                const tp = this.thermalParticles[i];
                if (tp.kind === 'cool') {
                    const t = (elapsed * 0.65 + tp.phase) % 1;
                    const s = 0.6 + t * tp.maxScale;
                    tp.mesh.scale.set(s, s, 1);
                    tp.mesh.material.opacity = (1 - t) * 0.55;
                } else {
                    const t = (elapsed * 0.8 + tp.phase) % 1;
                    tp.mesh.position.y = 2.6 + t * 2.1;
                    tp.mesh.material.opacity = (1 - t) * 0.72;
                }
            }
        }

        // Animate 3D storm rain drops
        if (this._rainActive && this.rainLines) {
            const posAttr = this.rainLines.geometry.attributes.position;
            const arr = posAttr.array;
            const fall = dt * 36;
            for (let i = 0; i < arr.length; i += 6) {
                arr[i + 1] -= fall;
                arr[i + 4] -= fall;
                if (arr[i + 1] < 0) {
                    const y = 26 + Math.random() * 10;
                    arr[i + 1] = y;
                    arr[i + 4] = y - 1.35;
                }
            }
            posAttr.needsUpdate = true;
        }

        // Blink telecom mast safety beacon
        if (this.mastBeacon) {
            const pulse = 0.6 + 1.8 * (0.5 + 0.5 * Math.sin(elapsed * 3.2));
            this.mastBeacon.material.emissiveIntensity = pulse;
        }
    }

    render(camera) {
        this.renderer.render(this.scene, camera);
    }
}

