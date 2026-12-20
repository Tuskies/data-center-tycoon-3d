# Data Center Tycoon 3D

A complete browser-based 3D business simulation and infrastructure tycoon game built with **HTML5**, **CSS3**, **ES6+ JavaScript**, **Three.js / WebGL**, procedural **Web Audio**, and **LocalStorage** persistence.

## Features

- **3D Data Center World:** Expandable server halls with cutaway interior/exterior building views, raised perforated floor tiles, outdoor utility substation yard, parking lot, roads, landscaping, Day/Dusk/Night lighting modes, 3D Thermal Heatmap overlay, and 3D rooftop solar arrays.
- **Interactive Construction & Grid Placement:** Place, rotate, move, upgrade, and sell 13 infrastructure types (42U Server Racks, Storage Arrays, Core Switches, Fiber Edge Routers, Industrial CRAC Units, Liquid Chiller Plants, HV Transformers, Backup Diesel Generators, UPS Units, Battery Storage Banks, Security Hubs, Operations Offices, and Warehouses).
- **Server Management:** Install and upgrade 7 server tiers (Basic, Enterprise, Storage, Cloud, HPC, GPU, AI Tensor Cluster) with live Green / Yellow / Red / Gray 3D rack status LEDs.
- **Electricity & Cooling Simulation:** Manage grid capacity tiers, power overload alerts, automatic generator & UPS failover during grid outages, thermal inertia, and cooling capacity.
- **Tycoon Economy, Staff, Contracts & R&D:** Hire and train 6 specialist roles, sign SLA contracts across 6 customer tiers, unlock 10 R&D technologies, respond to 9 dynamic random events, and progress through 5 stages up to operating international regional data centers.
- **Offline-Ready & Auto-Save:** Three.js is bundled locally under `js/vendor/`, and game progress auto-saves to browser `localStorage` with manual save/load and JSON export.

## How to Run Locally

Because the game uses JavaScript ES modules, serve the folder with any lightweight local HTTP server:

### Using Python
```bash
python3 -m http.server 8080
```
*(On Windows: `python -m http.server 8080`)*

### Using Node.js
```bash
npx serve .
```

### Using VS Code
Open the folder in VS Code and click **Go Live** with the **Live Server** extension.

Then open the local URL printed in your terminal (for example `http://localhost:8080`) in any modern browser.

## Controls

- **Left-Click Drag:** Rotate camera
- **Right-Click Drag:** Pan camera
- **Scroll Wheel:** Zoom in / out
- **`R`:** Rotate building while placing
- **`Esc`:** Cancel build mode / deselect
- **`V`:** Toggle Interior / Building Exterior view
- **`B`:** Open Build menu
- **`Space`:** Pause / Resume simulation
- **`1`–`5`:** Switch camera presets
