// Data Center Tycoon 3D - Smooth Orbit Camera & Perspective Presets Controller

import * as THREE from 'three';
import { OrbitControls } from 'three/addons/OrbitControls.js';

export const CAMERA_PRESETS = {
    interior: {
        label: 'Interior Ops',
        pos: [12, 16.5, 20.5],
        target: [-3.5, 0.8, 0.5],
        viewMode: 'interior'
    },
    building: {
        label: 'Exterior Campus',
        pos: [27, 22, 36],
        target: [-4.5, 2.0, 5.5],
        viewMode: 'building'
    },
    isometric: {
        label: 'Tactical Overview',
        pos: [24, 31, 29],
        target: [-5.5, 0.5, 4.0],
        viewMode: 'interior'
    },
    aisle: {
        label: 'Server Aisle',
        pos: [7.5, 3.8, 9.2],
        target: [-2.8, 1.5, -1.2],
        viewMode: 'interior'
    },
    utility: {
        label: 'Utility Yard',
        pos: [-8, 13.5, 33],
        target: [-15.5, 1.2, 18.5],
        viewMode: 'building'
    }
};

export class CameraController {
    constructor(domElement, width, height) {
        this.camera = new THREE.PerspectiveCamera(44, width / Math.max(1, height), 0.3, 360);
        this.controls = new OrbitControls(this.camera, domElement);

        this.controls.enableDamping = true;
        this.controls.dampingFactor = 0.085;
        this.controls.rotateSpeed = 0.72;
        this.controls.zoomSpeed = 1.05;
        this.controls.panSpeed = 0.9;
        this.controls.screenSpacePanning = false;
        this.controls.minDistance = 6;
        this.controls.maxDistance = 88;
        this.controls.maxPolarAngle = Math.PI / 2 - 0.06;
        this.controls.minPolarAngle = 0.14;

        // Smooth animation state
        this._anim = null;
        this.activePreset = 'interior';

        // Cancel smooth transition immediately if the user manually interacts
        this.controls.addEventListener('start', () => {
            this._anim = null;
        });

        this.setPreset('interior', true);
    }

    setPreset(presetName, immediate = false) {
        const p = CAMERA_PRESETS[presetName] || CAMERA_PRESETS.interior;
        this.activePreset = presetName;
        if (immediate) {
            this.camera.position.set(...p.pos);
            this.controls.target.set(...p.target);
            this.controls.update();
            this._anim = null;
        } else {
            this.flyTo(new THREE.Vector3(...p.pos), new THREE.Vector3(...p.target), 0.75);
        }
        return p.viewMode;
    }

    reset() {
        return this.setPreset('interior', false);
    }

    focusPosition(x, y, z, distance = 11.5) {
        const target = new THREE.Vector3(x, Math.max(0.8, y), z);
        const dir = new THREE.Vector3().subVectors(this.camera.position, this.controls.target);
        if (dir.lengthSq() < 0.01) dir.set(1, 0.9, 1);
        dir.normalize();
        const dest = target.clone().addScaledVector(dir, distance);
        dest.y = Math.max(4.5, Math.min(26, dest.y));
        this.flyTo(dest, target, 0.6);
    }

    flyTo(destPos, destTarget, duration = 0.7) {
        this._anim = {
            startPos: this.camera.position.clone(),
            startTarget: this.controls.target.clone(),
            destPos: destPos.clone(),
            destTarget: destTarget.clone(),
            elapsed: 0,
            duration
        };
    }

    resize(width, height) {
        this.camera.aspect = width / Math.max(1, height);
        this.camera.updateProjectionMatrix();
    }

    update(dt) {
        if (this._anim) {
            this._anim.elapsed += dt;
            const rawT = Math.min(1, this._anim.elapsed / this._anim.duration);
            // Smooth cubic ease-out
            const t = 1 - Math.pow(1 - rawT, 3);
            this.camera.position.lerpVectors(this._anim.startPos, this._anim.destPos, t);
            this.controls.target.lerpVectors(this._anim.startTarget, this._anim.destTarget, t);
            if (rawT >= 1) {
                this._anim = null;
            }
        }

        // Clamp target within campus bounds so user never gets lost
        this.controls.target.x = THREE.MathUtils.clamp(this.controls.target.x, -42, 42);
        this.controls.target.z = THREE.MathUtils.clamp(this.controls.target.z, -38, 38);
        this.controls.target.y = THREE.MathUtils.clamp(this.controls.target.y, 0, 12);

        this.controls.update();
    }
}
