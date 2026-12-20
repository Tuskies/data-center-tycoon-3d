// Data Center Tycoon 3D - Entrypoint Bootstrapper, Animation Loop & Keyboard Controls

import { Game } from './game.js';
import { UIManager } from './ui.js';

function bootstrap() {
    const viewport = document.getElementById('viewport');
    const game = new Game(viewport);
    const ui = new UIManager(game);

    // Expose cleanly for debugging / inspection if needed
    window.__DCT_GAME = game;
    window.__DCT_UI = ui;

    // Handle responsive viewport resizing
    window.addEventListener('resize', () => {
        game.resize();
    });

    // Global keyboard shortcuts (disabled when typing in company name input)
    window.addEventListener('keydown', ev => {
        if (ev.target && (ev.target.tagName === 'INPUT' || ev.target.tagName === 'TEXTAREA' || ev.target.tagName === 'SELECT')) {
            return;
        }
        const key = ev.key.toLowerCase();
        if (key === 'r') {
            game.rotatePlacement();
        } else if (key === 'escape') {
            if (game.buildingMgr.ghostTypeId) {
                game.cancelPlacementMode();
            } else if (game.selectedBuildingId) {
                game.selectBuilding(null);
            }
        } else if (key === 'v') {
            const mode = game.toggleViewMode();
            ui._syncCameraDock(mode, game.cameraCtrl.activePreset);
        } else if (key === 'b') {
            ui.openTab('build');
        } else if (key === ' ') {
            ev.preventDefault();
            game.setSpeed(game.speed === 0 ? 1 : 0);
            ui._syncSpeedButtons();
        } else if (key === '1') {
            game.setCameraPreset('interior');
            ui._syncCameraDock(game.world.viewMode, 'interior');
        } else if (key === '2') {
            game.setCameraPreset('building');
            ui._syncCameraDock(game.world.viewMode, 'building');
        } else if (key === '3') {
            game.setCameraPreset('isometric');
            ui._syncCameraDock(game.world.viewMode, 'isometric');
        } else if (key === '4') {
            game.setCameraPreset('aisle');
            ui._syncCameraDock(game.world.viewMode, 'aisle');
        } else if (key === '5') {
            game.setCameraPreset('utility');
            ui._syncCameraDock(game.world.viewMode, 'utility');
        }
    });

    // Prevent browser context menu on right-click pan/cancel inside the 3D viewport
    viewport.addEventListener('contextmenu', ev => ev.preventDefault());

    // Main smooth requestAnimationFrame loop
    let lastTime = performance.now();
    let elapsed = 0;

    function frame(now) {
        requestAnimationFrame(frame);
        const dt = Math.min(0.05, Math.max(0.001, (now - lastTime) / 1000));
        lastTime = now;
        elapsed += dt;

        game.update(dt, elapsed);
        ui.tickUI(now);
    }

    requestAnimationFrame(frame);
}

if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', bootstrap);
} else {
    bootstrap();
}
