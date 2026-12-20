// Data Center Tycoon 3D - Master Game Configuration & Balance Definitions

export const GAME_VERSION = 'v2.1.0';
export const GAME_BUILD_LABEL = 'Thermal & Rack Fan Upgrade';
export const TILE_SIZE = 2.0; // World meters per grid cell
export const GAME_DAY_SECONDS = 16; // Real seconds per in-game day at 1x speed
export const MAX_UPGRADE_LEVEL = 5;
export const BASE_ELECTRICITY_COST_PER_KWH_DAY = 3.2; // $/kW-day baseline tariff
export const AMBIENT_TEMP_C = 20.0;
export const STARTING_CASH = 10000;
export const SAVE_STORAGE_KEY = 'dct3d_save_v2';
export const SETTINGS_STORAGE_KEY = 'dct3d_settings_v1';

// Buildable zones in grid coordinates (inclusive min, exclusive max)
export const FLOOR_ZONES = {
    main_hall: {
        id: 'main_hall',
        name: 'Main Server Hall',
        zoneType: 'indoor',
        minX: -6, maxX: 6,   // 12 tiles wide (24m)
        minZ: -5, maxZ: 5,   // 10 tiles deep (20m)
        unlockedByDefault: true,
        cost: 0,
        maintenance: 50,
        description: 'Primary raised-floor data center hall.'
    },
    east_wing: {
        id: 'east_wing',
        name: 'East Server Hall',
        zoneType: 'indoor',
        minX: 6, maxX: 12,   // 6 tiles wide
        minZ: -5, maxZ: 5,   // 10 tiles deep
        unlockedByDefault: false,
        cost: 35000,
        maintenance: 240,
        minStage: 1,
        description: 'Adds 60 high-density indoor floor tiles with cold-aisle containment.'
    },
    west_wing: {
        id: 'west_wing',
        name: 'West Operations Wing',
        zoneType: 'indoor',
        minX: -12, maxX: -6, // 6 tiles wide
        minZ: -5, maxZ: 5,   // 10 tiles deep
        unlockedByDefault: false,
        cost: 42000,
        maintenance: 260,
        minStage: 2,
        description: 'Adds 60 indoor floor tiles ideal for offices, network cores, and enterprise racks.'
    },
    north_wing: {
        id: 'north_wing',
        name: 'North Hyperscale Hall',
        zoneType: 'indoor',
        minX: -12, maxX: 12, // 24 tiles wide
        minZ: -11, maxZ: -5, // 6 tiles deep (144 tiles!)
        unlockedByDefault: false,
        cost: 125000,
        maintenance: 650,
        minStage: 3,
        description: 'Massive 144-tile hyperscale expansion hall built for GPU & AI clusters.'
    },
    utility_yard: {
        id: 'utility_yard',
        name: 'Outdoor Utility Substation Yard',
        zoneType: 'outdoor',
        minX: -12, maxX: -1, // 11 tiles wide
        minZ: 7, maxZ: 12,   // 5 tiles deep (55 outdoor tiles)
        unlockedByDefault: true,
        cost: 0,
        maintenance: 0,
        description: 'Reinforced outdoor concrete pad for transformers, generators, chillers, and warehouses.'
    }
};

export const BUILDING_CATEGORIES = [
    { id: 'all', label: 'All' },
    { id: 'compute', label: 'Compute & Network' },
    { id: 'power', label: 'Power & Backup' },
    { id: 'cooling', label: 'Cooling' },
    { id: 'facility', label: 'Facility & Rooms' }
];

// All 13+ construction / building catalog items
export const BUILDINGS = {
    server_rack: {
        id: 'server_rack',
        name: 'Server Rack (42U)',
        category: 'compute',
        zone: 'indoor',
        size: [1, 1],
        cost: 2800,
        maintenance: 45,
        powerDraw: 0.6,
        heatGen: 0.4,
        baseSlots: 8,
        capacityLabel: '8 Server Slots (12 w/ High-Density)',
        description: 'Modular 42U steel server cabinet with live status LEDs and dual PDUs. Houses individual servers.',
        accentColor: '#06b6d4'
    },
    storage_array: {
        id: 'storage_array',
        name: 'Storage System (SAN)',
        category: 'compute',
        zone: 'indoor',
        size: [1, 1],
        cost: 7500,
        maintenance: 95,
        powerDraw: 2.2,
        heatGen: 2.0,
        storageTB: 280,
        capacityLabel: '+280 TB Enterprise Storage',
        description: 'High-availability NVMe/SAS storage array supplying redundant block storage to client contracts.',
        accentColor: '#3b82f6'
    },
    network_switch: {
        id: 'network_switch',
        name: 'Core Network Switch',
        category: 'compute',
        zone: 'indoor',
        size: [1, 1],
        cost: 4200,
        maintenance: 60,
        powerDraw: 1.4,
        heatGen: 1.2,
        bandwidthGbps: 40,
        capacityLabel: '+40 Gbps Internal Fabric',
        description: 'Low-latency spine-leaf optical switch connecting server racks across the data hall.',
        accentColor: '#0ea5e9'
    },
    edge_router: {
        id: 'edge_router',
        name: 'Fiber Edge Router',
        category: 'compute',
        zone: 'indoor',
        size: [1, 1],
        cost: 8800,
        maintenance: 110,
        powerDraw: 2.0,
        heatGen: 1.8,
        bandwidthGbps: 100,
        capacityLabel: '+100 Gbps External Uplink',
        description: 'Tier-1 BGP fiber-optic border router delivering high-speed internet peering for enterprise & gaming clients.',
        accentColor: '#38bdf8'
    },
    cooling_unit: {
        id: 'cooling_unit',
        name: 'Industrial CRAC Unit',
        category: 'cooling',
        zone: 'indoor',
        size: [1, 2],
        cost: 5500,
        maintenance: 85,
        powerDraw: 3.2,
        heatGen: 0,
        coolingKW: 32,
        coolingRadiusTiles: 9.0,
        capacityLabel: '32 kW Chilled Air · 9-Tile Reach',
        description: 'Active refrigeration CRAC unit chilling hall air and pushing cold underfloor airflow across a 9-tile radius (+1.2 tiles/Lv).',
        accentColor: '#22d3ee'
    },
    liquid_cooling: {
        id: 'liquid_cooling',
        name: 'Liquid Chiller Plant',
        category: 'cooling',
        zone: 'outdoor',
        size: [2, 2],
        cost: 24000,
        maintenance: 260,
        powerDraw: 8.5,
        heatGen: 0,
        coolingKW: 120,
        coolingRadiusTiles: 99,
        researchReq: 'liquid_cooling',
        capacityLabel: '120 kW Campus-Wide Liquid Loop',
        description: 'Industrial outdoor chilled coolant loop cooling every hall and high-density GPU/AI rack across the campus.',
        accentColor: '#06b6d4'
    },
    transformer: {
        id: 'transformer',
        name: 'HV Transformer',
        category: 'power',
        zone: 'outdoor',
        size: [2, 2],
        cost: 14000,
        maintenance: 140,
        powerDraw: 0,
        heatGen: 0,
        powerCapacityKW: 120,
        capacityLabel: '+120 kW Grid Capacity',
        description: 'High-voltage utility step-down transformer expanding total electrical feed into the campus.',
        accentColor: '#f59e0b'
    },
    generator: {
        id: 'generator',
        name: 'Backup Diesel Generator',
        category: 'power',
        zone: 'outdoor',
        size: [2, 2],
        cost: 16500,
        maintenance: 170,
        powerDraw: 0.2,
        heatGen: 0,
        backupPowerKW: 110,
        capacityLabel: '110 kW Emergency Power',
        description: 'Automatically fires up during grid outages to keep mission-critical servers online and protect SLAs.',
        accentColor: '#eab308'
    },
    ups_system: {
        id: 'ups_system',
        name: 'UPS Power Unit',
        category: 'power',
        zone: 'indoor',
        size: [1, 1],
        cost: 6200,
        maintenance: 70,
        powerDraw: 0.5,
        heatGen: 0.5,
        upsBufferKW: 45,
        uptimeBonus: 0.4,
        capacityLabel: '45 kW Instant Failover',
        description: 'Uninterruptible power supply bridging power transitions cleanly and boosting facility uptime.',
        accentColor: '#10b981'
    },
    battery_room: {
        id: 'battery_room',
        name: 'Battery Storage Bank',
        category: 'power',
        zone: 'any',
        size: [2, 2],
        cost: 19500,
        maintenance: 160,
        powerDraw: 0.4,
        heatGen: 0.6,
        upsBufferKW: 140,
        peakShavingPct: 0.06,
        capacityLabel: '140 kW Storage & -6% Tariff',
        description: 'Grid-scale lithium battery bank providing extended backup endurance and shaving peak electricity tariffs.',
        accentColor: '#34d399'
    },
    security_system: {
        id: 'security_system',
        name: 'Security Operations Hub',
        category: 'facility',
        zone: 'indoor',
        size: [1, 1],
        cost: 6800,
        maintenance: 90,
        powerDraw: 0.9,
        heatGen: 0.4,
        securityScore: 25,
        capacityLabel: '+25 Security Rating',
        description: 'Biometric airlock control, surveillance matrix, and physical/cyber intrusion defense node.',
        accentColor: '#60a5fa'
    },
    office: {
        id: 'office',
        name: 'Operations Office',
        category: 'facility',
        zone: 'indoor',
        size: [2, 2],
        cost: 9500,
        maintenance: 120,
        powerDraw: 1.5,
        heatGen: 0.8,
        staffCapacity: 5,
        productivityBonus: 0.05,
        capacityLabel: '+5 Staff Desks & +5% Efficiency',
        description: 'Glass-walled NOC & engineering workspace supporting additional hired employees.',
        accentColor: '#94a3b8'
    },
    warehouse: {
        id: 'warehouse',
        name: 'Hardware Warehouse',
        category: 'facility',
        zone: 'outdoor',
        size: [3, 2],
        cost: 15000,
        maintenance: 110,
        powerDraw: 1.0,
        heatGen: 0,
        maintenanceDiscount: 0.08,
        hardwareDiscount: 0.06,
        capacityLabel: '-8% Maint. & -6% Hardware Cost',
        description: 'On-site spare-parts logistics depot cutting equipment procurement and maintenance expenses.',
        accentColor: '#cbd5e1'
    }
};

// All 7 server types (Section 4)
export const SERVER_TYPES = {
    basic: {
        id: 'basic',
        name: 'Basic 1U Server',
        shortName: 'Basic',
        price: 1200,
        compute: 12,       // Compute units
        ram: 32,           // GB
        storage: 4,        // TB
        power: 0.8,        // kW
        heat: 0.75,        // kW heat
        performance: 68,
        baseRevenue: 195,  // $/day potential when utilized
        maintenance: 14,
        color: '#38bdf8',
        tier: 1,
        description: 'Reliable entry-level rack server for web hosting and small business workloads.'
    },
    enterprise: {
        id: 'enterprise',
        name: 'Enterprise 2U Server',
        shortName: 'Enterprise',
        price: 3800,
        compute: 38,
        ram: 128,
        storage: 16,
        power: 1.8,
        heat: 1.7,
        performance: 84,
        baseRevenue: 560,
        maintenance: 36,
        color: '#3b82f6',
        tier: 1,
        description: 'Dual-socket enterprise compute node built for mission-critical business databases.'
    },
    storage: {
        id: 'storage',
        name: 'Storage Blade Server',
        shortName: 'Storage',
        price: 4400,
        compute: 16,
        ram: 64,
        storage: 120,
        power: 1.4,
        heat: 1.3,
        performance: 80,
        baseRevenue: 530,
        maintenance: 34,
        color: '#2dd4bf',
        tier: 1,
        description: 'High-capacity NVMe vault server designed for backup, archiving, and media distribution.'
    },
    cloud: {
        id: 'cloud',
        name: 'Cloud Virtualization Node',
        shortName: 'Cloud',
        price: 6800,
        compute: 68,
        ram: 256,
        storage: 36,
        power: 2.6,
        heat: 2.5,
        performance: 92,
        baseRevenue: 960,
        maintenance: 58,
        color: '#06b6d4',
        tier: 2,
        description: 'Elastic multi-tenant virtualization host delivering dense cloud compute and memory.'
    },
    hpc: {
        id: 'hpc',
        name: 'HPC Supercompute Blade',
        shortName: 'HPC',
        price: 12500,
        compute: 130,
        ram: 512,
        storage: 32,
        power: 4.2,
        heat: 4.1,
        performance: 99,
        baseRevenue: 1720,
        maintenance: 95,
        color: '#0284c7',
        tier: 2,
        minStage: 2,
        description: 'Scientific simulation and quantitative high-performance computing node.'
    },
    gpu: {
        id: 'gpu',
        name: 'GPU Compute Server',
        shortName: 'GPU',
        price: 17500,
        compute: 190,
        ram: 512,
        storage: 48,
        power: 5.8,
        heat: 5.8,
        performance: 108,
        baseRevenue: 2450,
        maintenance: 135,
        color: '#10b981',
        tier: 3,
        minStage: 2,
        description: 'Multi-GPU accelerator node powering rendering farms, cloud gaming, and ML training.'
    },
    ai: {
        id: 'ai',
        name: 'AI Tensor Cluster Server',
        shortName: 'AI Cluster',
        price: 32000,
        compute: 360,
        ram: 1024,
        storage: 96,
        power: 8.4,
        heat: 8.6,
        performance: 125,
        baseRevenue: 4650,
        maintenance: 220,
        color: '#f59e0b',
        tier: 4,
        researchReq: 'ai_infra',
        description: 'Flagship liquid-ready AI tensor supernode with unprecedented throughput and revenue.'
    }
};

// Installable In-Rack Cooling Fan Kits (0 -> 3 per Server Rack)
export const RACK_FAN_TIERS = [
    {
        tier: 1,
        name: 'Top Exhaust Fan Tray',
        cost: 650,
        coolingKW: 4.5,
        localTempDropC: 3.5,
        powerKW: 0.15,
        maintenance: 8,
        desc: '1× High-CFM top exhaust fan pulling hot air out of the cabinet (-3.5°C local).'
    },
    {
        tier: 2,
        name: 'Dual Push-Pull Fan Array',
        cost: 950,
        coolingKW: 9.5,
        localTempDropC: 7.0,
        powerKW: 0.30,
        maintenance: 15,
        desc: '2× Active dual exhaust fans doubling cabinet airflow (-7.0°C local).'
    },
    {
        tier: 3,
        name: 'Triple High-Static Fan Chimney',
        cost: 1450,
        coolingKW: 16.0,
        localTempDropC: 11.0,
        powerKW: 0.45,
        maintenance: 24,
        desc: '3× Industrial high-static fans engineered for dense GPU & AI racks (-11.0°C local).'
    }
];

// Grid Utility Power Capacity Tiers (purchasable in Power & Cooling)
export const GRID_POWER_TIERS = [
    { level: 1, capacityKW: 60, upgradeCost: 0, dailyLease: 40, label: 'Commercial Feed (60 kW)' },
    { level: 2, capacityKW: 140, upgradeCost: 8500, dailyLease: 180, label: 'Industrial Feed (140 kW)' },
    { level: 3, capacityKW: 300, upgradeCost: 22000, dailyLease: 360, label: 'Dedicated Substation (300 kW)' },
    { level: 4, capacityKW: 650, upgradeCost: 52000, dailyLease: 720, label: 'Dual-Redundant 11kV (650 kW)' },
    { level: 5, capacityKW: 1400, upgradeCost: 115000, dailyLease: 1450, label: 'Hyperscale Grid Tie (1.4 MW)' },
    { level: 6, capacityKW: 3200, upgradeCost: 260000, dailyLease: 2900, label: 'High-Voltage Direct Feed (3.2 MW)' },
    { level: 7, capacityKW: 7500, upgradeCost: 580000, dailyLease: 5800, label: 'Regional Utility Tap (7.5 MW)' }
];

// All 6 Employee Categories (Section 7)
export const EMPLOYEE_ROLES = {
    it_tech: {
        id: 'it_tech',
        name: 'IT Technician',
        hireCost: 2200,
        dailySalary: 260,
        baseProductivity: 80,
        effectLabel: 'Auto-repairs servers & +4% server perf',
        description: 'Monitors hardware health, swaps failed drives, and automatically repairs degraded servers.'
    },
    net_eng: {
        id: 'net_eng',
        name: 'Network Engineer',
        hireCost: 3400,
        dailySalary: 380,
        baseProductivity: 82,
        effectLabel: '+12% Network Gbps & +0.6% Uptime',
        description: 'Optimizes BGP routing, switches, and fiber uplinks for minimal packet loss.'
    },
    elec_eng: {
        id: 'elec_eng',
        name: 'Electrical Engineer',
        hireCost: 3600,
        dailySalary: 410,
        baseProductivity: 84,
        effectLabel: '-5% Power Draw & +8% Grid Efficiency',
        description: 'Balances phase loads, tunes PDUs, and maximizes transformer and generator reliability.'
    },
    cool_spec: {
        id: 'cool_spec',
        name: 'Cooling Specialist',
        hireCost: 3200,
        dailySalary: 360,
        baseProductivity: 83,
        effectLabel: '+14% Cooling Capacity & lower heat wear',
        description: 'Calibrates airflow containment, chilled loops, and CRAC compressors.'
    },
    security_guard: {
        id: 'security_guard',
        name: 'Security Specialist',
        hireCost: 2500,
        dailySalary: 290,
        baseProductivity: 80,
        effectLabel: '+18 Security Rating & stops incidents',
        description: 'Enforces facility perimeter security and mitigates cyber/physical intrusion risks.'
    },
    facility_mgr: {
        id: 'facility_mgr',
        name: 'Facility Manager',
        hireCost: 4800,
        dailySalary: 520,
        baseProductivity: 88,
        effectLabel: '-7% Maintenance & +8% All Staff Boost',
        description: 'Streamlines campus operations, boosts team productivity, and lowers operating costs.'
    }
};

// All 6 Customer Categories (Section 6)
export const CUSTOMER_CATEGORIES = {
    small_biz: {
        id: 'small_biz',
        name: 'Small Business',
        minStage: 1,
        computeRange: [15, 55],
        ramRange: [32, 160],
        storageRange: [6, 30],
        bandwidthRange: [5, 20],
        minUptime: 96.0,
        minSecurity: 0,
        payMultiplier: 1.0,
        signingBonus: 1800,
        durationDays: [18, 32],
        names: ['Northstar Retail', 'Harbor Logistics', 'Brightleaf Media', 'Apex Dental Group', 'Cinder Coffee Roasters', 'Beacon Accounting']
    },
    enterprise: {
        id: 'enterprise',
        name: 'Enterprise Company',
        minStage: 1,
        computeRange: [70, 220],
        ramRange: [192, 640],
        storageRange: [40, 180],
        bandwidthRange: [25, 85],
        minUptime: 98.5,
        minSecurity: 20,
        payMultiplier: 1.25,
        signingBonus: 6500,
        durationDays: [28, 50],
        names: ['Vanguard Financial', 'Helios Pharma Corp', 'Meridian Airlines', 'Atlas Global Freight', 'Solstice Energy', 'Kestrel Manufacturing']
    },
    gaming: {
        id: 'gaming',
        name: 'Gaming Company',
        minStage: 2,
        computeRange: [120, 380],
        ramRange: [256, 1024],
        storageRange: [60, 240],
        bandwidthRange: [65, 200],
        minUptime: 98.0,
        minSecurity: 25,
        payMultiplier: 1.32,
        signingBonus: 9500,
        durationDays: [24, 45],
        names: ['NovaStrike Studios', 'Hyperion Esports', 'PixelForge Interactive', 'Riftwalker Online', 'Starlight MMO', 'Cobalt Arena']
    },
    ai_corp: {
        id: 'ai_corp',
        name: 'AI Research Company',
        minStage: 3,
        computeRange: [320, 1100],
        ramRange: [1024, 4096],
        storageRange: [150, 700],
        bandwidthRange: [90, 300],
        minUptime: 99.0,
        minSecurity: 45,
        payMultiplier: 1.55,
        signingBonus: 24000,
        durationDays: [35, 60],
        names: ['SynthMind Labs', 'NeuralFoundry AI', 'DeepVector Robotics', 'CognitionX', 'OmniModel Research', 'Aether Intelligence']
    },
    cloud_provider: {
        id: 'cloud_provider',
        name: 'Cloud Service Provider',
        minStage: 3,
        computeRange: [400, 1400],
        ramRange: [1280, 4600],
        storageRange: [300, 1400],
        bandwidthRange: [150, 500],
        minUptime: 99.3,
        minSecurity: 50,
        payMultiplier: 1.48,
        signingBonus: 32000,
        durationDays: [40, 75],
        names: ['Stratos Cloud Mesh', 'Nimbus Infrastructure', 'Skyline Edge CDN', 'OrbitHost Global', 'Cumulus Elastic', 'Aurelia Cloud']
    },
    government: {
        id: 'government',
        name: 'Government Agency',
        minStage: 3,
        computeRange: [220, 780],
        ramRange: [640, 2400],
        storageRange: [200, 950],
        bandwidthRange: [60, 220],
        minUptime: 99.5,
        minSecurity: 75,
        payMultiplier: 1.65,
        signingBonus: 38000,
        durationDays: [45, 90],
        names: ['National Weather Grid', 'Civic Health Registry', 'Federal Transit Cloud', 'Dept. of Energy Labs', 'Metropolitan Defense Net', 'National Science Archive']
    }
};

// All 10 Research Technologies (Section 8)
export const RESEARCH_TREE = [
    {
        id: 'efficient_servers',
        name: 'High-Efficiency Silicon',
        category: 'Hardware',
        cost: 12000,
        durationDays: 6,
        prereqs: [],
        effectText: '-18% Server power draw & heat output across all racks.',
        description: 'Next-gen low-voltage server architecture dramatically cuts PUE overhead.'
    },
    {
        id: 'advanced_cooling',
        name: 'Advanced Airflow & CRAC',
        category: 'Thermal',
        cost: 15000,
        durationDays: 7,
        prereqs: [],
        effectText: '+35% Cooling output on all CRAC units.',
        description: 'Hot-aisle/cold-aisle containment sensors and variable-speed EC fans.'
    },
    {
        id: 'faster_network',
        name: '400G Optical Fiber Mesh',
        category: 'Network',
        cost: 16000,
        durationDays: 7,
        prereqs: [],
        effectText: '+50% Network Switch & Edge Router bandwidth capacity.',
        description: 'Coherent silicon photonics transceivers supercharging data center peering.'
    },
    {
        id: 'better_batteries',
        name: 'Solid-State Battery Storage',
        category: 'Power',
        cost: 22000,
        durationDays: 8,
        prereqs: ['efficient_servers'],
        effectText: '+60% UPS & Battery Room backup capacity and +4% peak tariff savings.',
        description: 'Ultra-dense solid-state storage arrays that ride through grid outages effortlessly.'
    },
    {
        id: 'adv_cybersecurity',
        name: 'Zero-Trust Cybersecurity',
        category: 'Security',
        cost: 24000,
        durationDays: 8,
        prereqs: ['faster_network'],
        effectText: '+40 Baseline Security, -60% cyber incident risk, unlocks top Gov SLAs.',
        description: 'Hardware-enforced encryption, automated DDoS scrubbing, and biometric telemetry.'
    },
    {
        id: 'liquid_cooling',
        name: 'Direct-to-Chip Liquid Cooling',
        category: 'Thermal',
        cost: 36000,
        durationDays: 10,
        prereqs: ['advanced_cooling'],
        effectText: 'Unlocks Outdoor Liquid Chiller Plant & reduces rack heat buildup by 20%.',
        description: 'Closed-loop chilled dielectric liquid manifolds built for hyperscale heat loads.'
    },
    {
        id: 'renewable_energy',
        name: 'Campus Solar & Renewables',
        category: 'Power',
        cost: 42000,
        durationDays: 10,
        prereqs: ['better_batteries'],
        effectText: '-28% Electricity expenses & installs live 3D Solar Arrays on campus roofs!',
        description: 'Photovoltaic roof arrays and green power purchase agreements cut energy bills.'
    },
    {
        id: 'high_density',
        name: 'High-Density Rack Architecture',
        category: 'Hardware',
        cost: 48000,
        durationDays: 11,
        prereqs: ['efficient_servers', 'advanced_cooling'],
        effectText: 'Expands every Server Rack from 8 to 12 server slots (+50% density!).',
        description: 'Modular high-amp busways and dense blade chassis maximize revenue per square meter.'
    },
    {
        id: 'auto_management',
        name: 'Autonomous AIOps Control',
        category: 'Automation',
        cost: 65000,
        durationDays: 12,
        prereqs: ['adv_cybersecurity', 'high_density'],
        effectText: 'Automatically repairs hardware wear, +15% global server performance, +1% uptime.',
        description: 'Predictive telemetry automatically rebalances loads and resolves faults before downtime.'
    },
    {
        id: 'ai_infra',
        name: 'Hyperscale AI Infrastructure',
        category: 'Compute',
        cost: 85000,
        durationDays: 14,
        prereqs: ['liquid_cooling', 'high_density'],
        effectText: 'Unlocks AI Tensor Cluster Servers & high-margin AI Research contracts.',
        description: 'InfiniBand fabric and high-amperage busbars engineered for frontier AI models.'
    }
];

// 5 Game Progression Stages (Section 11)
export const GAME_STAGES = [
    {
        stage: 1,
        title: 'Small Server Room',
        subtitle: 'Bootstrap your first racks and sign initial local clients.',
        requirements: null
    },
    {
        stage: 2,
        title: 'Small Data Center',
        subtitle: 'Scale compute capacity, hire engineers, and balance cooling & power.',
        requirements: {
            racks: 3,
            servers: 8,
            customers: 2,
            cashOrValuation: 80000
        },
        rewardCash: 15000,
        unlocksText: 'Unlocks West Wing expansion, HPC & GPU servers, and Gaming contracts.'
    },
    {
        stage: 3,
        title: 'Enterprise Data Center',
        subtitle: 'Construct multi-room infrastructure, research advanced tech, and win Enterprise SLAs.',
        requirements: {
            racks: 8,
            servers: 24,
            employees: 4,
            researchCount: 2,
            cashOrValuation: 280000
        },
        rewardCash: 45000,
        unlocksText: 'Unlocks North Hyperscale Hall, AI/Cloud/Gov contracts.'
    },
    {
        stage: 4,
        title: 'Hyperscale Data Center',
        subtitle: 'Command massive server halls with liquid cooling, automation, and AI infrastructure.',
        requirements: {
            racks: 16,
            servers: 55,
            employees: 9,
            researchCount: 6,
            cashOrValuation: 950000
        },
        rewardCash: 120000,
        unlocksText: 'Unlocks International Regional Data Center Expansion!'
    },
    {
        stage: 5,
        title: 'Global Data Center Company',
        subtitle: 'Operate international cloud regions and dominate global digital infrastructure.',
        requirements: {
            racks: 24,
            servers: 90,
            globalRegions: 2,
            researchCount: 9,
            cashOrValuation: 3000000
        },
        rewardCash: 350000,
        unlocksText: 'Global Cloud Titan status achieved! Continue expanding worldwide.'
    }
];

// Stage 4/5 International Regional Data Centers (with normalized equirectangular world map coordinates)
export const GLOBAL_REGIONS = [
    {
        id: 'us_east',
        name: 'US-East (Ashburn)',
        shortName: 'Ashburn',
        region: 'North America',
        mapX: 0.27,
        mapY: 0.38,
        buildCost: 180000,
        upgradeBaseCost: 110000,
        dailyRevenueBase: 14500,
        dailyExpenseBase: 4800,
        computeBonus: 450,
        storageBonus: 600,
        bandwidthBonus: 250
    },
    {
        id: 'eu_central',
        name: 'EU-Central (Frankfurt)',
        shortName: 'Frankfurt',
        region: 'Europe',
        mapX: 0.52,
        mapY: 0.30,
        buildCost: 220000,
        upgradeBaseCost: 135000,
        dailyRevenueBase: 18200,
        dailyExpenseBase: 6100,
        computeBonus: 550,
        storageBonus: 750,
        bandwidthBonus: 300
    },
    {
        id: 'ap_tokyo',
        name: 'AP-Northeast (Tokyo)',
        shortName: 'Tokyo',
        region: 'Asia-Pacific',
        mapX: 0.85,
        mapY: 0.39,
        buildCost: 260000,
        upgradeBaseCost: 160000,
        dailyRevenueBase: 22400,
        dailyExpenseBase: 7400,
        computeBonus: 700,
        storageBonus: 900,
        bandwidthBonus: 400
    },
    {
        id: 'sa_east',
        name: 'SA-East (São Paulo)',
        shortName: 'São Paulo',
        region: 'South America',
        mapX: 0.35,
        mapY: 0.72,
        buildCost: 165000,
        upgradeBaseCost: 95000,
        dailyRevenueBase: 12800,
        dailyExpenseBase: 4200,
        computeBonus: 380,
        storageBonus: 500,
        bandwidthBonus: 210
    },
    {
        id: 'me_dubai',
        name: 'ME-Central (Dubai)',
        shortName: 'Dubai',
        region: 'Middle East',
        mapX: 0.64,
        mapY: 0.46,
        buildCost: 240000,
        upgradeBaseCost: 145000,
        dailyRevenueBase: 20500,
        dailyExpenseBase: 6700,
        computeBonus: 620,
        storageBonus: 820,
        bandwidthBonus: 340
    }
];

// Dynamic Weather System (rotates every 3-6 days)
export const WEATHER_TYPES = {
    sunny: {
        id: 'sunny',
        name: 'Clear & Sunny',
        ambientOffsetC: 0.0,
        solarMult: 1.25,
        outageRiskMult: 0.7,
        rainIntensity: 0,
        tone: 'good',
        effectText: 'Optimal conditions · +25% Solar Roof savings'
    },
    cool_breeze: {
        id: 'cool_breeze',
        name: 'Cool Overcast',
        ambientOffsetC: -2.8,
        solarMult: 0.85,
        outageRiskMult: 0.9,
        rainIntensity: 0,
        tone: 'info',
        effectText: '-2.8°C ambient cooling relief · -15% Solar'
    },
    heatwave: {
        id: 'heatwave',
        name: 'Summer Heatwave',
        ambientOffsetC: 5.5,
        solarMult: 1.35,
        outageRiskMult: 1.3,
        rainIntensity: 0,
        tone: 'warn',
        effectText: '+5.5°C ambient heat load · +35% Solar output'
    },
    storm: {
        id: 'storm',
        name: 'Thunderstorm',
        ambientOffsetC: -1.5,
        solarMult: 0.45,
        outageRiskMult: 2.5,
        rainIntensity: 1.0,
        tone: 'crit',
        effectText: 'Rain & lightning · 2.5× grid outage risk'
    }
};

// Bank Loans & Credit Lines (max 2 active simultaneously for tight balance)
export const LOAN_PRODUCTS = [
    {
        id: 'seed_loan',
        name: 'Seed Equipment Credit',
        principal: 15000,
        interestPct: 6,
        termDays: 20,
        minStage: 1,
        minCreditScore: 550,
        description: 'Low-interest starter financing to jump-start your first racks and servers.'
    },
    {
        id: 'growth_loan',
        name: 'Facility Expansion Loan',
        principal: 65000,
        interestPct: 9,
        termDays: 30,
        minStage: 2,
        minCreditScore: 630,
        description: 'Mid-size capital for server room wings, cooling plants, and GPU fleets.'
    },
    {
        id: 'hyperscale_bond',
        name: 'Hyperscale Corporate Bond',
        principal: 250000,
        interestPct: 11,
        termDays: 40,
        minStage: 3,
        minCreditScore: 710,
        description: 'Institutional credit line built for AI clusters and international cloud hubs.'
    }
];

// Dynamic Contract Negotiation Modifiers
export const SLA_TIERS = {
    standard: {
        id: 'standard',
        label: 'Standard SLA',
        payMult: 1.0,
        uptimeAdd: 0.0,
        breachPenaltyMult: 1.0,
        desc: 'Baseline uptime & payout.'
    },
    strict: {
        id: 'strict',
        label: 'Strict SLA (+22% Pay)',
        payMult: 1.22,
        uptimeAdd: 0.7,
        breachPenaltyMult: 1.5,
        desc: '+0.7% tighter uptime & 1.5× faster breach churn.'
    },
    mission_critical: {
        id: 'mission_critical',
        label: 'Mission Critical (+42% Pay)',
        payMult: 1.42,
        uptimeAdd: 1.4,
        breachPenaltyMult: 2.0,
        desc: 'Up to 99.6% uptime required & 2× breach penalty.'
    }
};

export const CONTRACT_TERM_OPTIONS = {
    short: {
        id: 'short',
        label: 'Short Term (-8% Pay)',
        durationMult: 0.7,
        payMult: 0.92,
        cancelFeeMult: 1.2
    },
    standard: {
        id: 'standard',
        label: 'Standard Term',
        durationMult: 1.0,
        payMult: 1.0,
        cancelFeeMult: 2.0
    },
    long: {
        id: 'long',
        label: 'Long Lock-In (+12% Pay)',
        durationMult: 1.5,
        payMult: 1.12,
        cancelFeeMult: 3.5
    }
};

// Official Industry Certifications (Uptime Tier I–IV, SOC2/ISO, LEED Green)
export const CERTIFICATIONS = [
    {
        id: 'tier_1',
        name: 'Uptime Tier I',
        badge: 'TIER I',
        rewardText: '+5% Contract Payouts',
        reqText: '≥ 1 Rack, ≥ 2 Servers, ≥ 96% Uptime',
        payoutBonus: 0.05,
        valuationBonus: 15000
    },
    {
        id: 'tier_2',
        name: 'Uptime Tier II',
        badge: 'TIER II',
        rewardText: '+7% Contract Payouts · +20 Credit',
        reqText: 'UPS installed, ≥ 20% Cooling surplus, ≥ 98% Uptime',
        payoutBonus: 0.07,
        creditBonus: 20,
        valuationBonus: 40000
    },
    {
        id: 'tier_3',
        name: 'Uptime Tier III',
        badge: 'TIER III',
        rewardText: '+10% Contract Payouts · +30 Credit',
        reqText: 'Generators ≥ 75% load, ≥ 2 Staff, ≥ 99% Uptime',
        payoutBonus: 0.10,
        creditBonus: 30,
        valuationBonus: 95000
    },
    {
        id: 'tier_4',
        name: 'Uptime Tier IV Fault-Tolerant',
        badge: 'TIER IV',
        rewardText: '+14% Contract Payouts · +$150k Valuation',
        reqText: 'Backup ≥ 100% load, Security ≥ 75, ≥ 99.5% Uptime',
        payoutBonus: 0.14,
        creditBonus: 40,
        valuationBonus: 150000
    },
    {
        id: 'iso_soc2',
        name: 'ISO 27001 / SOC2 Type II',
        badge: 'SOC2',
        rewardText: '+12% Enterprise/Gov Pay · -30% Cyber Risk',
        reqText: 'Security Rating ≥ 80 & Security Hub + Specialist',
        govEnterpriseBonus: 0.12,
        cyberRiskReduction: 0.30,
        valuationBonus: 70000
    },
    {
        id: 'leed_green',
        name: 'LEED Green Data Center',
        badge: 'GREEN',
        rewardText: '-10% Electricity Bills · +10% Valuation',
        reqText: 'Renewable Energy researched & Cold-Aisle Efficiency ≥ 10%',
        elecDiscount: 0.10,
        valuationPct: 0.10
    }
];

// Global Cloud Competitors for Market Share Leaderboard
export const RIVAL_COMPANIES = [
    { id: 'r1', name: 'MetroColo Local', baseScore: 65, growthPerDay: 0.5, hq: 'Chicago' },
    { id: 'r2', name: 'SkyRack Hosting', baseScore: 220, growthPerDay: 1.4, hq: 'Dallas' },
    { id: 'r3', name: 'Vortex Cloud Systems', baseScore: 720, growthPerDay: 3.2, hq: 'London' },
    { id: 'r4', name: 'TitanGrid Infrastructure', baseScore: 2100, growthPerDay: 7.5, hq: 'Frankfurt' },
    { id: 'r5', name: 'HyperNova Cloud', baseScore: 5400, growthPerDay: 14.0, hq: 'Tokyo' },
    { id: 'r6', name: 'OmniScale Global', baseScore: 12500, growthPerDay: 24.0, hq: 'Ashburn' }
];

// Unlockable Achievements & Milestone Trophies (balanced capped permanent perks)
export const ACHIEVEMENTS = [
    { id: 'first_boot', name: 'First Boot', desc: 'Install your very first server inside a rack.', rewardText: '+$500 Grant', rewardCash: 500 },
    { id: 'first_profit', name: 'In the Black', desc: 'Reach positive daily net profit.', rewardText: '+2% Contract Rev', perkKey: 'contractRev', perkVal: 0.02 },
    { id: 'thermal_arch', name: 'Thermal Architect', desc: 'Build a Cold-Aisle rack layout for ≥ 10% cooling efficiency.', rewardText: '+4% Cooling Output', perkKey: 'coolingBonus', perkVal: 0.04 },
    { id: 'credit_star', name: 'Creditworthy', desc: 'Pay off a corporate loan in full or reach 700+ Credit Score.', rewardText: '+25 Credit Score', perkKey: 'creditFlat', perkVal: 25 },
    { id: 'six_figures', name: 'Six-Figure Operator', desc: 'Reach $100,000 in Company Valuation.', rewardText: '-2% Maintenance', perkKey: 'maintDisc', perkVal: 0.02 },
    { id: 'zero_downtime', name: 'Five Nines Discipline', desc: 'Maintain ≥ 99.5% uptime for 10 consecutive days with active clients.', rewardText: '+3% Contract Rev', perkKey: 'contractRev', perkVal: 0.03 },
    { id: 'full_team', name: 'Full Engineering Squad', desc: 'Employ at least 6 staff specialists simultaneously.', rewardText: '+3% Server Perf', perkKey: 'serverPerf', perkVal: 0.03 },
    { id: 'green_campus', name: 'Green Energy Pioneer', desc: 'Unlock Campus Solar & Renewables and earn LEED certification.', rewardText: '-4% Electricity', perkKey: 'elecDisc', perkVal: 0.04 },
    { id: 'millionaire', name: 'Million-Dollar Cloud', desc: 'Surpass $1,000,000 Company Valuation.', rewardText: '+3% Contract Rev', perkKey: 'contractRev', perkVal: 0.03 },
    { id: 'tier_four', name: 'Fault-Tolerant Fortress', desc: 'Earn official Uptime Tier IV certification.', rewardText: '+3% Server Perf', perkKey: 'serverPerf', perkVal: 0.03 },
    { id: 'ai_cluster', name: 'AI Supercluster', desc: 'Deploy 4 or more AI Tensor Cluster servers.', rewardText: '-3% Power Draw', perkKey: 'powerSave', perkVal: 0.03 },
    { id: 'global_king', name: '#1 Global Cloud Empire', desc: 'Claim the #1 rank on the Global Cloud Leaderboard!', rewardText: '+5% Global Prestige', perkKey: 'contractRev', perkVal: 0.05 }
];

export const FIRST_NAMES = [
    'Elena', 'Marcus', 'Priya', 'Liam', 'Hana', 'Devon', 'Sofia', 'Kenji',
    'Amara', 'Lucas', 'Nadia', 'Owen', 'Mei', 'Carlos', 'Tessa', 'Viktor',
    'Aisha', 'Noah', 'Chloe', 'Mateo', 'Yuki', 'Rachel', 'Tariq', 'Grace'
];

export const LAST_NAMES = [
    'Vance', 'Kowalski', 'Patel', 'Chen', 'Okafor', 'Lindqvist', 'Ramirez', 'Sato',
    'Alvarez', 'Mercer', 'Bhatia', 'Novak', 'Kim', 'Sterling', 'Hassan', 'Brooks',
    'Moreau', 'Nakamura', 'Silva', 'Keller', 'Singh', 'Diaz', 'Cho', 'Bennett'
];

