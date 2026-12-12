import type {
  CityEdge,
  CityNode,
  MissionDefinition,
  NodeKind,
} from '../types/game';

function countKind(nodes: CityNode[], kind: NodeKind): number {
  return nodes.filter((node) => node.kind === kind).length;
}

function hasKind(nodes: CityNode[], kind: NodeKind): boolean {
  return nodes.some((node) => node.kind === kind);
}

function hasEdgeBetweenKinds(
  nodes: CityNode[],
  edges: CityEdge[],
  fromKind: NodeKind,
  toKind: NodeKind,
): boolean {
  const kindById = new Map<string, NodeKind>();
  for (const node of nodes) {
    kindById.set(node.id, node.kind);
  }
  return edges.some(
    (edge) => kindById.get(edge.from) === fromKind && kindById.get(edge.to) === toKind,
  );
}

function hasDirectedPathBetweenKinds(
  nodes: CityNode[],
  edges: CityEdge[],
  startKind: NodeKind,
  targetKind: NodeKind,
): boolean {
  const kindById = new Map<string, NodeKind>();
  const adjacency = new Map<string, string[]>();

  for (const node of nodes) {
    kindById.set(node.id, node.kind);
    adjacency.set(node.id, []);
  }
  for (const edge of edges) {
    const list = adjacency.get(edge.from);
    if (list) {
      list.push(edge.to);
    }
  }

  const queue: string[] = nodes
    .filter((node) => node.kind === startKind)
    .map((node) => node.id);
  const visited = new Set<string>(queue);

  while (queue.length > 0) {
    const current = queue.shift();
    if (!current) {
      continue;
    }
    const neighbors = adjacency.get(current) ?? [];
    for (const nextId of neighbors) {
      if (kindById.get(nextId) === targetKind) {
        return true;
      }
      if (!visited.has(nextId)) {
        visited.add(nextId);
        queue.push(nextId);
      }
    }
  }

  return false;
}

function countDownstreamKindFromKind(
  nodes: CityNode[],
  edges: CityEdge[],
  fromKind: NodeKind,
  toKind: NodeKind,
): number {
  const kindById = new Map<string, NodeKind>();
  for (const node of nodes) {
    kindById.set(node.id, node.kind);
  }
  const matchedTargets = new Set<string>();
  for (const edge of edges) {
    if (kindById.get(edge.from) === fromKind && kindById.get(edge.to) === toKind) {
      matchedTargets.add(edge.to);
    }
  }
  return matchedTargets.size;
}

function countConnectedTargetsFromAnyKind(
  nodes: CityNode[],
  edges: CityEdge[],
  fromKinds: readonly NodeKind[],
  toKind: NodeKind,
): number {
  const allowedSources = new Set<NodeKind>(fromKinds);
  const kindById = new Map<string, NodeKind>();
  for (const node of nodes) {
    kindById.set(node.id, node.kind);
  }
  const matchedTargets = new Set<string>();
  for (const edge of edges) {
    const srcKind = kindById.get(edge.from);
    const dstKind = kindById.get(edge.to);
    if (srcKind && allowedSources.has(srcKind) && dstKind === toKind) {
      matchedTargets.add(edge.to);
    }
  }
  return matchedTargets.size;
}

function fmtPct(value: number): string {
  return `${value.toFixed(1)}%`;
}

function fmtMs(value: number): string {
  return `${Math.round(value)}ms`;
}

export const FOUNDATION_MISSIONS: MissionDefinition[] = [
  // =========================================================================
  // L1 — FIRST LIGHT (Act I · Foundations · Beginner)
  // =========================================================================
  {
    id: 'L1',
    code: '01',
    act: 'foundations',
    order: 1,
    tier: 'Beginner',
    title: 'Your First Web App',
    subtitle: 'Connect Users to an App Server & Database',
    gridCols: 12,
    gridRows: 8,
    budgetPerHour: 60,
    sustainSeconds: 2.5,
    conceptTitle: 'Keep Your App Code Separate from Your Database',
    conceptBrief:
      'Every web app starts with two core parts: an App Server that runs your code and a Database that safely saves your data on disk. Send incoming traffic from the Internet into an App Server (optionally through a DNS address book first), then connect the App Server to a SQL Database so reads and writes work end-to-end.',
    ddiaReference: 'DDIA Ch. 1 & Ch. 3 · Basics of App Servers & Databases',
    interviewRule:
      'Keep your App Server separate from your Database right from day one. App servers are easy to multiply later, while databases need special care to keep data safe.',
    sqlBoltChecklistTip:
      'Place an App Server and a SQL Database (plus optional DNS), then press W to wire Global Internet -> App Server -> SQL Database.',
    unlockedKinds: ['dns', 'app_server', 'sql_db'],
    traffic: {
      read: 55,
      write: 20,
      static: 0,
      freight_truck: 0,
      realtime: 0,
      celebrity: 0,
      payment: 0,
      attack: 0,
    },
    starterNodes: [
      {
        id: 'l1-net',
        kind: 'internet',
        gridX: 1,
        gridY: 3,
        locked: true,
        label: 'Global Internet',
      },
    ],
    starterEdges: [],
    referenceBlueprint: {
      nodes: [
        {
          id: 'l1-net',
          kind: 'internet',
          gridX: 1,
          gridY: 3,
          locked: true,
          label: 'Global Internet',
        },
        {
          id: 'l1-dns',
          kind: 'dns',
          gridX: 3,
          gridY: 3,
          tier: 1,
          label: 'DNS Router',
        },
        {
          id: 'l1-app',
          kind: 'app_server',
          gridX: 6,
          gridY: 3,
          tier: 1,
          label: 'App Server',
        },
        {
          id: 'l1-db',
          kind: 'sql_db',
          gridX: 9,
          gridY: 3,
          tier: 1,
          label: 'Main SQL Database',
          config: { storageEngine: 'b-tree' },
        },
      ],
      edges: [
        { from: 'l1-net', to: 'l1-dns' },
        { from: 'l1-dns', to: 'l1-app' },
        { from: 'l1-app', to: 'l1-db' },
      ],
    },
    objectives: [
      {
        id: 'l1-topology',
        label: 'Connect App Server & Database',
        detail:
          'Wire Global Internet -> App Server -> SQL Database (optionally via DNS) so user reads and writes work end-to-end.',
        evaluate: ({ nodes, edges }) => {
          const internetToApp = hasDirectedPathBetweenKinds(
            nodes,
            edges,
            'internet',
            'app_server',
          );
          const appToDb = hasDirectedPathBetweenKinds(
            nodes,
            edges,
            'app_server',
            'sql_db',
          );
          const passed = internetToApp && appToDb;
          return {
            passed,
            currentText: passed
              ? 'Full path connected'
              : internetToApp
                ? 'Connect App -> Database'
                : 'Connect Internet -> App',
            targetText: 'Internet -> App -> Database',
          };
        },
      },
      {
        id: 'l1-avail',
        label: 'Keep Your App Online',
        detail: 'Answer at least 98.0% of all 75 requests/sec (55 reads + 20 writes) without dropping users.',
        evaluate: ({ telemetry }) => ({
          passed: telemetry.availabilityPct >= 98 && telemetry.totalCompleted > 0,
          currentText: fmtPct(telemetry.availabilityPct),
          targetText: '>= 98.0%',
        }),
      },
      {
        id: 'l1-p99',
        label: 'Keep Responses Fast',
        detail: 'Keep your slowest responses at or below 160ms from start to finish.',
        evaluate: ({ telemetry }) => ({
          passed:
            telemetry.totalCompleted > 0 &&
            telemetry.p99LatencyMs > 0 &&
            telemetry.p99LatencyMs <= 160,
          currentText: telemetry.totalCompleted > 0 ? fmtMs(telemetry.p99LatencyMs) : 'Waiting...',
          targetText: '<= 160ms',
        }),
      },
      {
        id: 'l1-budget',
        label: 'Stay Under Budget',
        detail: 'Keep your hourly budget at or below $60/hr.',
        evaluate: ({ telemetry }) => ({
          passed: telemetry.costPerHour > 0 && telemetry.costPerHour <= 60,
          currentText: `$${Math.round(telemetry.costPerHour)}/hr`,
          targetText: '<= $60/hr',
        }),
      },
    ],
    hints: [
      'Your map starts with a locked Global Internet entry at (1, 3) sending 55 reads/sec and 20 writes/sec (75 requests/sec total). One App Server (140 req/s) and one SQL Database (130 req/s) handle this easily.',
      'Select App Server and SQL Database from the bottom Build Dock to place them on the grid, then press W (Wire) to connect nodes left-to-right.',
      'Example layout: Global Internet (1, 3) -> DNS (3, 3) -> App Server (6, 3) -> SQL Database (9, 3). Total cost is about $32/hr.',
    ],
    staffProbes: [
      {
        question:
          'Why should you put your app code and your database on separate servers even when traffic is only 75 requests/sec and both could fit on one machine?',
        staffAnswer:
          'Think of your app server as a replaceable waiter and your database as the kitchen vault—they grow and fail in completely different ways. App servers do not keep permanent user records, so you can restart, redeploy, or multiply them all day long. Databases hold irreplaceable data on disk and depend heavily on memory and fast storage, so separating them lets you upgrade disk speed, tighten security, and later add load balancers or database copies without rewriting your app.',
        ddiaTag: 'DDIA Ch. 1 · Clean Separation & Maintainability',
      },
      {
        question:
          'How does a SQL database find records so quickly while also protecting those 20 writes/sec if the power suddenly cuts out?',
        staffAnswer:
          'A SQL database stores data like an organized multi-level book index (called a B-Tree) and jots every change into a crash-proof diary before editing the main file. Because a B-Tree groups data into tidy 4–16 KB disk pages, looking up any record takes just 3–4 jumps even across hundreds of millions of rows. Before changing a page in place, the database first appends the update to a sequential write-ahead log on disk, so if power fails mid-write, it replays the log on restart without corrupting data.',
        ddiaTag: 'DDIA Ch. 3 · B-Trees & Crash-Safe Logging',
      },
    ],
  },

  // =========================================================================
  // L2 — HORIZONTAL SURGE (Act I · Foundations · Beginner)
  // =========================================================================
  {
    id: 'L2',
    code: '02',
    act: 'foundations',
    order: 2,
    tier: 'Beginner',
    title: 'Handling More Users',
    subtitle: 'Split Traffic Across Servers with a Load Balancer',
    gridCols: 12,
    gridRows: 8,
    budgetPerHour: 135,
    sustainSeconds: 3,
    conceptTitle: 'Share the Workload Across Multiple App Servers',
    conceptBrief:
      'Traffic has surged to 220 requests/sec (170 reads and 50 writes), overwhelming your single App Server (140 req/s limit) and dropping users. Put a Load Balancer in front of a team of App Servers so incoming requests spread evenly across multiple machines.',
    ddiaReference: 'DDIA Ch. 1 · Scaling Out & Load Balancing',
    interviewRule:
      'Buying one giant server hits a hardware ceiling and still leaves you vulnerable if it crashes. Instead, add more app servers behind a Load Balancer so traffic spreads out smoothly.',
    sqlBoltChecklistTip:
      'Watch your single App Server turn red under 220 requests/sec. Replace the direct DNS -> App wire with DNS -> Load Balancer -> 2 or 3 App Servers -> Main Database.',
    unlockedKinds: ['dns', 'load_balancer', 'app_server', 'sql_db'],
    traffic: {
      read: 170,
      write: 50,
      static: 0,
      freight_truck: 0,
      realtime: 0,
      celebrity: 0,
      payment: 0,
      attack: 0,
    },
    starterNodes: [
      {
        id: 'l2-net',
        kind: 'internet',
        gridX: 1,
        gridY: 3,
        locked: true,
        label: 'Global Internet',
      },
      {
        id: 'l2-dns',
        kind: 'dns',
        gridX: 3,
        gridY: 3,
        tier: 1,
        label: 'DNS Router',
      },
      {
        id: 'l2-app1',
        kind: 'app_server',
        gridX: 7,
        gridY: 3,
        tier: 1,
        label: 'Overloaded App Server',
      },
      {
        id: 'l2-db',
        kind: 'sql_db',
        gridX: 10,
        gridY: 3,
        tier: 3,
        label: 'Main Database (Fast Disk)',
        config: { storageEngine: 'b-tree' },
      },
    ],
    starterEdges: [
      { from: 'l2-net', to: 'l2-dns' },
      { from: 'l2-dns', to: 'l2-app1' },
      { from: 'l2-app1', to: 'l2-db' },
    ],
    referenceBlueprint: {
      nodes: [
        {
          id: 'l2-net',
          kind: 'internet',
          gridX: 1,
          gridY: 3,
          locked: true,
          label: 'Global Internet',
        },
        {
          id: 'l2-dns',
          kind: 'dns',
          gridX: 3,
          gridY: 3,
          tier: 1,
          label: 'DNS Router',
        },
        {
          id: 'l2-lb',
          kind: 'load_balancer',
          gridX: 5,
          gridY: 3,
          tier: 1,
          label: 'Load Balancer',
        },
        {
          id: 'l2-app1',
          kind: 'app_server',
          gridX: 7,
          gridY: 1,
          tier: 1,
          label: 'App Server A',
        },
        {
          id: 'l2-app2',
          kind: 'app_server',
          gridX: 7,
          gridY: 3,
          tier: 1,
          label: 'App Server B',
        },
        {
          id: 'l2-app3',
          kind: 'app_server',
          gridX: 7,
          gridY: 5,
          tier: 1,
          label: 'App Server C',
        },
        {
          id: 'l2-db',
          kind: 'sql_db',
          gridX: 10,
          gridY: 3,
          tier: 3,
          label: 'Main Database (Fast Disk)',
          config: { storageEngine: 'b-tree' },
        },
      ],
      edges: [
        { from: 'l2-net', to: 'l2-dns' },
        { from: 'l2-dns', to: 'l2-lb' },
        { from: 'l2-lb', to: 'l2-app1' },
        { from: 'l2-lb', to: 'l2-app2' },
        { from: 'l2-lb', to: 'l2-app3' },
        { from: 'l2-app1', to: 'l2-db' },
        { from: 'l2-app2', to: 'l2-db' },
        { from: 'l2-app3', to: 'l2-db' },
      ],
    },
    objectives: [
      {
        id: 'l2-lb-pool',
        label: 'Spread Traffic Across App Servers',
        detail:
          'Place a Load Balancer and wire it to at least 2 separate App Servers.',
        evaluate: ({ nodes, edges }) => {
          const hasLb = hasKind(nodes, 'load_balancer');
          const backedApps = countDownstreamKindFromKind(
            nodes,
            edges,
            'load_balancer',
            'app_server',
          );
          const passed = hasLb && backedApps >= 2;
          return {
            passed,
            currentText: hasLb ? `LB -> ${backedApps} App(s)` : 'No Load Balancer',
            targetText: 'LB -> >= 2 Apps',
          };
        },
      },
      {
        id: 'l2-avail',
        label: 'Keep Your App Online',
        detail: 'Keep uptime at or above 98.0% across all 220 requests/sec.',
        evaluate: ({ telemetry }) => ({
          passed: telemetry.availabilityPct >= 98 && telemetry.totalCompleted > 0,
          currentText: fmtPct(telemetry.availabilityPct),
          targetText: '>= 98.0%',
        }),
      },
      {
        id: 'l2-p99',
        label: 'Keep Responses Fast',
        detail: 'Keep your slowest responses at or below 165ms so requests never pile up in line.',
        evaluate: ({ telemetry }) => ({
          passed:
            telemetry.totalCompleted > 0 &&
            telemetry.p99LatencyMs > 0 &&
            telemetry.p99LatencyMs <= 165,
          currentText: telemetry.totalCompleted > 0 ? fmtMs(telemetry.p99LatencyMs) : 'Waiting...',
          targetText: '<= 165ms',
        }),
      },
      {
        id: 'l2-budget',
        label: 'Stay Under Budget',
        detail: 'Keep your hourly budget at or below $135/hr.',
        evaluate: ({ telemetry }) => ({
          passed: telemetry.costPerHour > 0 && telemetry.costPerHour <= 135,
          currentText: `$${Math.round(telemetry.costPerHour)}/hr`,
          targetText: '<= $135/hr',
        }),
      },
    ],
    hints: [
      'A single App Server caps out at 140 requests/sec, so 220 requests/sec forces over a third of requests to wait and drop. Your fast-disk Main Database already has enough room—only your app server is overloaded.',
      'Press X to delete the wire from DNS to the App Server, drop a Load Balancer at (5, 3), and add 2 more App Servers above and below the first one.',
      'Wire DNS -> Load Balancer -> 3 App Servers at (7, 1), (7, 3), and (7, 5) -> Main Database. Each server now handles ~73 requests/sec (~52% busy) for fast response speed.',
    ],
    staffProbes: [
      {
        question:
          'Why do user logins break if you store session data in an App Server’s local memory after adding a Load Balancer, and how do you fix it?',
        staffAnswer:
          'If a Load Balancer sends a user’s first click to Server A and their next click to Server B, Server B will have no idea who they are and will log them out. Pinning users to one server ("sticky sessions") creates uneven load and still drops logins whenever a server restarts. Instead, store login sessions in a shared fast memory store (like Redis) or issue signed login tokens (JWTs) that any app server can verify.',
        ddiaTag: 'DDIA Ch. 1 · Shared-Nothing App Servers',
      },
      {
        question:
          'Taking turns (round-robin) is simple, so why do experienced engineers prefer smarter Load Balancer routing like "Least Busy" in production?',
        staffAnswer:
          'Not every request takes the same amount of work, so blindly taking turns can dump fresh traffic onto a server that is already bogged down. Even one sluggish server can drag down the slowest 1% of user responses. Smarter routing like Least-Outstanding-Requests or Power-of-Two-Choices (checking two random healthy servers and picking the less busy one) keeps response speeds steady without slowing down the balancer.',
        ddiaTag: 'DDIA Ch. 1 · Load Distribution & Slow Responses',
      },
      {
        question:
          'What is the difference between a fast network-level Load Balancer (L4) and a smart web-aware Load Balancer (L7), and why do large sites use both?',
        staffAnswer:
          'Think of an L4 balancer as a high-speed highway exit sign that only checks the address, while an L7 balancer opens each envelope to inspect the exact web page or API path inside. L4 balancers (like AWS NLB) forward millions of raw connections per second with tiny delay, whereas L7 balancers (like Envoy or AWS ALB) decrypt HTTPS and read URLs and headers for smart routing. Giant sites place L4 balancers in front of a fleet of L7 balancers so neither layer becomes a bottleneck.',
        ddiaTag: 'Xu Vol. 1 Ch. 1 · Network (L4) vs. Web (L7) Load Balancers',
      },
    ],
  },

  // =========================================================================
  // L3 — HOT PATH ACCELERATION (Act I · Foundations · Beginner)
  // =========================================================================
  {
    id: 'L3',
    code: '03',
    act: 'foundations',
    order: 3,
    tier: 'Beginner',
    title: 'Faster Reads with a Cache',
    subtitle: 'Keep Popular Data in Fast Memory',
    gridCols: 12,
    gridRows: 8,
    budgetPerHour: 120,
    sustainSeconds: 3,
    conceptTitle: 'Save Popular Reads in Fast Memory (Cache-Aside)',
    conceptBrief:
      'Your 4 App Servers handle 360 requests/sec easily, yet 320 reads/sec plus 40 writes/sec is crushing your single Main SQL Database (130 req/s limit). Place an In-Memory Cache between your App Servers and Database so repeat reads return from fast memory in ~4ms, while only uncached reads and writes touch the disk.',
    ddiaReference: 'DDIA Ch. 3 & Ch. 5 · In-Memory Caching & Freshness',
    interviewRule:
      'When users read data far more often than they change it, put a fast Memory Cache in front of your database. Memory delivers ~10x the speed and takes huge pressure off your database disk.',
    sqlBoltChecklistTip:
      'Place an In-Memory Cache in the open gap between your App Servers and Main SQL Database. Wire App Servers -> Cache -> Database (and keep App Servers -> Database for writes).',
    unlockedKinds: ['dns', 'load_balancer', 'app_server', 'cache', 'sql_db'],
    traffic: {
      read: 320,
      write: 40,
      static: 0,
      freight_truck: 0,
      realtime: 0,
      celebrity: 0,
      payment: 0,
      attack: 0,
    },
    starterNodes: [
      {
        id: 'l3-net',
        kind: 'internet',
        gridX: 1,
        gridY: 3,
        locked: true,
        label: 'Global Internet',
      },
      {
        id: 'l3-lb',
        kind: 'load_balancer',
        gridX: 3,
        gridY: 3,
        tier: 1,
        label: 'Load Balancer',
      },
      {
        id: 'l3-app1',
        kind: 'app_server',
        gridX: 5,
        gridY: 0,
        tier: 1,
        label: 'App Server A',
      },
      {
        id: 'l3-app2',
        kind: 'app_server',
        gridX: 5,
        gridY: 2,
        tier: 1,
        label: 'App Server B',
      },
      {
        id: 'l3-app3',
        kind: 'app_server',
        gridX: 5,
        gridY: 4,
        tier: 1,
        label: 'App Server C',
      },
      {
        id: 'l3-app4',
        kind: 'app_server',
        gridX: 5,
        gridY: 6,
        tier: 1,
        label: 'App Server D',
      },
      {
        id: 'l3-db',
        kind: 'sql_db',
        gridX: 10,
        gridY: 3,
        tier: 1,
        label: 'Main SQL Database',
        config: { storageEngine: 'b-tree' },
      },
    ],
    starterEdges: [
      { from: 'l3-net', to: 'l3-lb' },
      { from: 'l3-lb', to: 'l3-app1' },
      { from: 'l3-lb', to: 'l3-app2' },
      { from: 'l3-lb', to: 'l3-app3' },
      { from: 'l3-lb', to: 'l3-app4' },
      { from: 'l3-app1', to: 'l3-db' },
      { from: 'l3-app2', to: 'l3-db' },
      { from: 'l3-app3', to: 'l3-db' },
      { from: 'l3-app4', to: 'l3-db' },
    ],
    referenceBlueprint: {
      nodes: [
        {
          id: 'l3-net',
          kind: 'internet',
          gridX: 1,
          gridY: 3,
          locked: true,
          label: 'Global Internet',
        },
        {
          id: 'l3-lb',
          kind: 'load_balancer',
          gridX: 3,
          gridY: 3,
          tier: 1,
          label: 'Load Balancer',
        },
        {
          id: 'l3-app1',
          kind: 'app_server',
          gridX: 5,
          gridY: 0,
          tier: 1,
          label: 'App Server A',
        },
        {
          id: 'l3-app2',
          kind: 'app_server',
          gridX: 5,
          gridY: 2,
          tier: 1,
          label: 'App Server B',
        },
        {
          id: 'l3-app3',
          kind: 'app_server',
          gridX: 5,
          gridY: 4,
          tier: 1,
          label: 'App Server C',
        },
        {
          id: 'l3-app4',
          kind: 'app_server',
          gridX: 5,
          gridY: 6,
          tier: 1,
          label: 'App Server D',
        },
        {
          id: 'l3-cache',
          kind: 'cache',
          gridX: 8,
          gridY: 3,
          tier: 2,
          label: 'Memory Cache (Tier 2)',
          config: { cacheStrategy: 'cache-aside' },
        },
        {
          id: 'l3-db',
          kind: 'sql_db',
          gridX: 10,
          gridY: 3,
          tier: 1,
          label: 'Main SQL Database',
          config: { storageEngine: 'b-tree' },
        },
      ],
      edges: [
        { from: 'l3-net', to: 'l3-lb' },
        { from: 'l3-lb', to: 'l3-app1' },
        { from: 'l3-lb', to: 'l3-app2' },
        { from: 'l3-lb', to: 'l3-app3' },
        { from: 'l3-lb', to: 'l3-app4' },
        { from: 'l3-app1', to: 'l3-cache' },
        { from: 'l3-app2', to: 'l3-cache' },
        { from: 'l3-app3', to: 'l3-cache' },
        { from: 'l3-app4', to: 'l3-cache' },
        { from: 'l3-app1', to: 'l3-db' },
        { from: 'l3-app2', to: 'l3-db' },
        { from: 'l3-app3', to: 'l3-db' },
        { from: 'l3-app4', to: 'l3-db' },
        { from: 'l3-cache', to: 'l3-db' },
      ],
    },
    objectives: [
      {
        id: 'l3-cache-path',
        label: 'Add a Cache Before the Database',
        detail:
          'Place an In-Memory Cache wired from your App Servers and falling back to the Main SQL Database for uncached reads.',
        evaluate: ({ nodes, edges }) => {
          const appToCache = hasEdgeBetweenKinds(nodes, edges, 'app_server', 'cache');
          const cacheToDb = hasEdgeBetweenKinds(nodes, edges, 'cache', 'sql_db');
          const passed = hasKind(nodes, 'cache') && appToCache && cacheToDb;
          return {
            passed,
            currentText: passed
              ? 'Cache connected'
              : !hasKind(nodes, 'cache')
                ? 'No Cache placed'
                : !appToCache
                  ? 'Wire App -> Cache'
                  : 'Wire Cache -> Database',
            targetText: 'App -> Cache -> Database',
          };
        },
      },
      {
        id: 'l3-hit-rate',
        label: 'Serve Popular Reads from Memory',
        detail: 'Answer at least 55.0% of read requests directly from fast memory.',
        evaluate: ({ telemetry }) => ({
          passed: telemetry.cacheHitRatePct >= 55 && telemetry.totalCompleted > 0,
          currentText: fmtPct(telemetry.cacheHitRatePct),
          targetText: '>= 55.0%',
        }),
      },
      {
        id: 'l3-p99',
        label: 'Keep Responses Fast',
        detail: 'Bring your slowest responses down to 125ms or faster by serving popular reads from cache.',
        evaluate: ({ telemetry }) => ({
          passed:
            telemetry.totalCompleted > 0 &&
            telemetry.p99LatencyMs > 0 &&
            telemetry.p99LatencyMs <= 125,
          currentText: telemetry.totalCompleted > 0 ? fmtMs(telemetry.p99LatencyMs) : 'Waiting...',
          targetText: '<= 125ms',
        }),
      },
      {
        id: 'l3-avail',
        label: 'Keep Your App Online',
        detail: 'Keep uptime at or above 98.0% once the cache shields your database from read floods.',
        evaluate: ({ telemetry }) => ({
          passed: telemetry.availabilityPct >= 98 && telemetry.totalCompleted > 0,
          currentText: fmtPct(telemetry.availabilityPct),
          targetText: '>= 98.0%',
        }),
      },
      {
        id: 'l3-budget',
        label: 'Stay Under Budget',
        detail: 'Keep your hourly budget at or below $120/hr.',
        evaluate: ({ telemetry }) => ({
          passed: telemetry.costPerHour > 0 && telemetry.costPerHour <= 120,
          currentText: `$${Math.round(telemetry.costPerHour)}/hr`,
          targetText: '<= $120/hr',
        }),
      },
    ],
    hints: [
      'Your 4 App Servers can handle 560 requests/sec combined, so they stay cool—only the Main SQL Database (130 req/s limit) is melting under 360 requests/sec.',
      'Place an In-Memory Cache (750 req/s, 4ms response speed) at (8, 3). Connect every App Server to the Cache, and connect the Cache to the Main SQL Database.',
      'A Tier 1 Cache already clears the 125ms speed goal; upgrading it to Tier 2 (~81% hit rate) drops database load below 80% and speeds up responses under 90ms!',
    ],
    staffProbes: [
      {
        question:
          'A popular cached homepage item expires at the exact second 10,000 users visit, sending a "cache stampede" straight to your database. How do you stop it?',
        staffAnswer:
          'Instead of letting 10,000 users all rush into the database at once, appoint one request to fetch the fresh answer while everyone else briefly waits to share it. Layer three defenses: (1) request coalescing (singleflight) so only one database query runs per missing key; (2) random expiration offsets (TTL jitter of ±15%) so popular items do not all expire on the same second; and (3) refreshing top items slightly early before they expire.',
        ddiaTag: 'DDIA Ch. 1 · Stopping Cache Stampedes',
      },
      {
        question:
          'When data changes, why is it safer to delete the old item from the cache instead of trying to overwrite it with the new value?',
        staffAnswer:
          'If two updates happen at nearly the same time, they can finish in one order in the database and the opposite order in the cache—leaving old data stuck in memory. Deleting (invalidating) the cached entry right after the database saves the update shrinks that race window dramatically. Pairing cache deletion with short expiration timers or automatic database change streams (CDC) ensures the cache always stays accurate.',
        ddiaTag: 'DDIA Ch. 5 & Ch. 11 · Keeping Caches Fresh',
      },
      {
        question:
          'How do you protect your database when attackers query millions of fake user IDs that are never in the cache?',
        staffAnswer:
          'Remember "not found" answers briefly, and use a fast checklist in memory to reject obviously fake IDs before they ever touch your database. Caching short-lived "does not exist" placeholders (for 30–60 seconds) blocks repeat hits for the same fake ID, while a compact memory filter called a Bloom Filter rejects guaranteed-nonexistent keys in microseconds with zero database round trips.',
        ddiaTag: 'Xu Vol. 1 Ch. 1 · Blocking Fake Lookups & Bloom Filters',
      },
    ],
  },

  // =========================================================================
  // L4 — EDGE VELOCITY (Act I · Foundations · Mid-Level)
  // =========================================================================
  {
    id: 'L4',
    code: '04',
    act: 'foundations',
    order: 4,
    tier: 'Mid-Level',
    title: 'Fast Images Worldwide',
    subtitle: 'Serve Photos & Files Close to Users with a CDN',
    gridCols: 12,
    gridRows: 8,
    budgetPerHour: 115,
    sustainSeconds: 3,
    conceptTitle: 'Move Photos & Static Files to a Worldwide CDN',
    conceptBrief:
      'Your site now serves 260 requests/sec of static files (images, scripts, styles) alongside 210 requests/sec of live app data—470 requests/sec total, flooding your 2 App Servers (280 req/s limit). Send static files from DNS straight to a CDN backed by Object Storage so your App Servers only handle live app logic.',
    ddiaReference: 'DDIA Ch. 1 · Edge Caching & Worldwide Delivery',
    interviewRule:
      'Never waste expensive App Servers serving photos, videos, or static files. Deliver them from nearby CDN servers backed by cheap file storage so users worldwide get fast downloads.',
    sqlBoltChecklistTip:
      'Place an Edge CDN and Object Storage along the open top lane (y = 1), then wire DNS -> CDN -> Object Storage to pull all 260 static file requests/sec off your App Servers.',
    unlockedKinds: [
      'dns',
      'cdn',
      'load_balancer',
      'app_server',
      'cache',
      'sql_db',
      'object_storage',
    ],
    traffic: {
      read: 180,
      write: 30,
      static: 260,
      freight_truck: 0,
      realtime: 0,
      celebrity: 0,
      payment: 0,
      attack: 0,
    },
    starterNodes: [
      {
        id: 'l4-net',
        kind: 'internet',
        gridX: 1,
        gridY: 3,
        locked: true,
        label: 'Global Internet',
      },
      {
        id: 'l4-dns',
        kind: 'dns',
        gridX: 3,
        gridY: 3,
        tier: 1,
        label: 'Global DNS',
      },
      {
        id: 'l4-lb',
        kind: 'load_balancer',
        gridX: 5,
        gridY: 4,
        tier: 1,
        label: 'Load Balancer',
      },
      {
        id: 'l4-app1',
        kind: 'app_server',
        gridX: 7,
        gridY: 3,
        tier: 1,
        label: 'App Server A',
      },
      {
        id: 'l4-app2',
        kind: 'app_server',
        gridX: 7,
        gridY: 5,
        tier: 1,
        label: 'App Server B',
      },
      {
        id: 'l4-cache',
        kind: 'cache',
        gridX: 9,
        gridY: 3,
        tier: 1,
        label: 'Memory Cache',
        config: { cacheStrategy: 'cache-aside' },
      },
      {
        id: 'l4-db',
        kind: 'sql_db',
        gridX: 11,
        gridY: 4,
        tier: 1,
        label: 'Main SQL Database',
        config: { storageEngine: 'b-tree' },
      },
    ],
    starterEdges: [
      { from: 'l4-net', to: 'l4-dns' },
      { from: 'l4-dns', to: 'l4-lb' },
      { from: 'l4-lb', to: 'l4-app1' },
      { from: 'l4-lb', to: 'l4-app2' },
      { from: 'l4-app1', to: 'l4-cache' },
      { from: 'l4-app2', to: 'l4-cache' },
      { from: 'l4-app1', to: 'l4-db' },
      { from: 'l4-app2', to: 'l4-db' },
      { from: 'l4-cache', to: 'l4-db' },
    ],
    referenceBlueprint: {
      nodes: [
        {
          id: 'l4-net',
          kind: 'internet',
          gridX: 1,
          gridY: 3,
          locked: true,
          label: 'Global Internet',
        },
        {
          id: 'l4-dns',
          kind: 'dns',
          gridX: 3,
          gridY: 3,
          tier: 1,
          label: 'Global DNS',
        },
        {
          id: 'l4-cdn',
          kind: 'cdn',
          gridX: 5,
          gridY: 1,
          tier: 1,
          label: 'Global CDN',
        },
        {
          id: 'l4-obj',
          kind: 'object_storage',
          gridX: 9,
          gridY: 1,
          tier: 1,
          label: 'Image & File Storage',
        },
        {
          id: 'l4-lb',
          kind: 'load_balancer',
          gridX: 5,
          gridY: 4,
          tier: 1,
          label: 'Load Balancer',
        },
        {
          id: 'l4-app1',
          kind: 'app_server',
          gridX: 7,
          gridY: 3,
          tier: 1,
          label: 'App Server A',
        },
        {
          id: 'l4-app2',
          kind: 'app_server',
          gridX: 7,
          gridY: 5,
          tier: 1,
          label: 'App Server B',
        },
        {
          id: 'l4-cache',
          kind: 'cache',
          gridX: 9,
          gridY: 3,
          tier: 1,
          label: 'Memory Cache',
          config: { cacheStrategy: 'cache-aside' },
        },
        {
          id: 'l4-db',
          kind: 'sql_db',
          gridX: 11,
          gridY: 4,
          tier: 1,
          label: 'Main SQL Database',
          config: { storageEngine: 'b-tree' },
        },
      ],
      edges: [
        { from: 'l4-net', to: 'l4-dns' },
        { from: 'l4-dns', to: 'l4-cdn' },
        { from: 'l4-cdn', to: 'l4-obj' },
        { from: 'l4-dns', to: 'l4-lb' },
        { from: 'l4-lb', to: 'l4-app1' },
        { from: 'l4-lb', to: 'l4-app2' },
        { from: 'l4-app1', to: 'l4-cache' },
        { from: 'l4-app2', to: 'l4-cache' },
        { from: 'l4-app1', to: 'l4-db' },
        { from: 'l4-app2', to: 'l4-db' },
        { from: 'l4-cache', to: 'l4-db' },
      ],
    },
    objectives: [
      {
        id: 'l4-cdn-edge',
        label: 'Connect a CDN for Static Files',
        detail: 'Wire an Edge CDN directly from Global DNS or Global Internet.',
        evaluate: ({ nodes, edges }) => {
          const wired =
            hasEdgeBetweenKinds(nodes, edges, 'dns', 'cdn') ||
            hasEdgeBetweenKinds(nodes, edges, 'internet', 'cdn');
          const passed = hasKind(nodes, 'cdn') && wired;
          return {
            passed,
            currentText: passed
              ? 'CDN connected'
              : hasKind(nodes, 'cdn')
                ? 'Wire DNS/Internet -> CDN'
                : 'No CDN placed',
            targetText: 'DNS/Internet -> CDN',
          };
        },
      },
      {
        id: 'l4-offload',
        label: 'Serve Photos & Files from the CDN',
        detail: 'Deliver at least 65.0% of static files directly from nearby CDN servers.',
        evaluate: ({ telemetry }) => ({
          passed: telemetry.cdnOffloadPct >= 65 && telemetry.totalCompleted > 0,
          currentText: fmtPct(telemetry.cdnOffloadPct),
          targetText: '>= 65.0%',
        }),
      },
      {
        id: 'l4-avail',
        label: 'Keep Your App Online',
        detail: 'Keep uptime at or above 98.0% across all 470 requests/sec of mixed traffic.',
        evaluate: ({ telemetry }) => ({
          passed: telemetry.availabilityPct >= 98 && telemetry.totalCompleted > 0,
          currentText: fmtPct(telemetry.availabilityPct),
          targetText: '>= 98.0%',
        }),
      },
      {
        id: 'l4-p99',
        label: 'Keep Responses Fast Worldwide',
        detail: 'Keep your slowest responses at or below 125ms globally.',
        evaluate: ({ telemetry }) => ({
          passed:
            telemetry.totalCompleted > 0 &&
            telemetry.p99LatencyMs > 0 &&
            telemetry.p99LatencyMs <= 125,
          currentText: telemetry.totalCompleted > 0 ? fmtMs(telemetry.p99LatencyMs) : 'Waiting...',
          targetText: '<= 125ms',
        }),
      },
      {
        id: 'l4-budget',
        label: 'Stay Under Budget',
        detail: 'Keep your hourly budget at or below $115/hr.',
        evaluate: ({ telemetry }) => ({
          passed: telemetry.costPerHour > 0 && telemetry.costPerHour <= 115,
          currentText: `$${Math.round(telemetry.costPerHour)}/hr`,
          targetText: '<= $115/hr',
        }),
      },
    ],
    hints: [
      'Watch the square cyan static file packets (260 req/s) flooding your Load Balancer and App Servers! Those two App Servers have 280 req/s of capacity—plenty for the 210 live requests/sec once static files move to a CDN.',
      'Place an Edge CDN at (5, 1) and an Object Storage file vault at (9, 1) to serve uncached images and files cheaply.',
      'Wire Global DNS (3, 3) -> Global CDN (5, 1) -> Image & File Storage (9, 1). Static traffic splits cleanly to nearby CDN servers (~$75/hr total!).',
    ],
    staffProbes: [
      {
        question:
          'When should a CDN fetch files automatically on first request ("Pull") versus having you upload them ahead of time ("Push"), and how do versioned filenames make updates painless?',
        staffAnswer:
          'Let a CDN fetch files automatically when you have lots of changing web assets, and pre-load files ahead of time only for huge planned launches like a major software update or blockbuster show. Adding a unique content fingerprint to each filename (like app.8f3a1c.js) lets nearby CDN servers cache it safely for a full year (Cache-Control: public, max-age=31536000, immutable). Whenever you ship new code, the filename changes—so you never have to scramble to wipe old copies worldwide.',
        ddiaTag: 'Xu Vol. 1 Ch. 1 · Pull vs. Push CDN & Versioned Files',
      },
      {
        question:
          'Your worldwide CDN has 300 nearby servers. A new 50 MB product photo goes viral before it is cached anywhere—how do you stop all 300 servers from hammering your file storage at once?',
        staffAnswer:
          'Put a middle-layer cache (called an Origin Shield) in front of your file storage so all 300 nearby CDN servers ask one regional hub instead of calling your storage directly. Pairing an Origin Shield with request collapsing merges hundreds of simultaneous downloads into a single fetch from S3 or file storage, protecting your backend from sudden spikes.',
        ddiaTag: 'DDIA Ch. 1 · Origin Shielding & Request Merging',
      },
    ],
  },

  // =========================================================================
  // L5 — READ-HEAVY SCALE (Act I · Foundations · Mid-Level)
  // =========================================================================
  {
    id: 'L5',
    code: '05',
    act: 'foundations',
    order: 5,
    tier: 'Mid-Level',
    title: 'Copies for Heavy Reading',
    subtitle: 'Add Read-Only Database Copies (Replicas)',
    gridCols: 12,
    gridRows: 8,
    budgetPerHour: 170,
    sustainSeconds: 3,
    conceptTitle: 'Scale Heavy Reads with Read-Only Database Copies',
    conceptBrief:
      'Traffic has surged to 420 reads/sec, 65 writes/sec, and 80 static files/sec. Even behind a Memory Cache, uncached reads (~105 req/s) plus 65 writes/sec exceed your single Main SQL Database (130 req/s limit). Add Read-Only Copies (Read Replicas) so the main database focuses on writes and streams updates to copies that handle the extra read load.',
    ddiaReference: 'DDIA Ch. 5 · Main-Copy Replication & Sync Delay',
    interviewRule:
      'When caching alone is not enough for heavy reading, add read-only database copies (Read Replicas). Keep writes on the main database, send reads to the copies, and remember there can be a tiny copy delay.',
    sqlBoltChecklistTip:
      'Keep writes landing on the Main SQL Database, then place 2 Read Replicas wired from your Cache and from the Main SQL Database to clear the read overload.',
    unlockedKinds: [
      'dns',
      'cdn',
      'load_balancer',
      'app_server',
      'cache',
      'sql_db',
      'read_replica',
      'object_storage',
    ],
    traffic: {
      read: 420,
      write: 65,
      static: 80,
      freight_truck: 0,
      realtime: 0,
      celebrity: 0,
      payment: 0,
      attack: 0,
    },
    starterNodes: [
      {
        id: 'l5-net',
        kind: 'internet',
        gridX: 0,
        gridY: 4,
        locked: true,
        label: 'Global Internet',
      },
      {
        id: 'l5-dns',
        kind: 'dns',
        gridX: 2,
        gridY: 4,
        tier: 1,
        label: 'DNS Router',
      },
      {
        id: 'l5-cdn',
        kind: 'cdn',
        gridX: 4,
        gridY: 0,
        tier: 1,
        label: 'Edge CDN',
      },
      {
        id: 'l5-obj',
        kind: 'object_storage',
        gridX: 8,
        gridY: 0,
        tier: 1,
        label: 'File Storage',
      },
      {
        id: 'l5-lb',
        kind: 'load_balancer',
        gridX: 4,
        gridY: 4,
        tier: 1,
        label: 'Load Balancer',
      },
      {
        id: 'l5-app1',
        kind: 'app_server',
        gridX: 6,
        gridY: 1,
        tier: 1,
        label: 'App Server A',
      },
      {
        id: 'l5-app2',
        kind: 'app_server',
        gridX: 6,
        gridY: 3,
        tier: 1,
        label: 'App Server B',
      },
      {
        id: 'l5-app3',
        kind: 'app_server',
        gridX: 6,
        gridY: 5,
        tier: 1,
        label: 'App Server C',
      },
      {
        id: 'l5-app4',
        kind: 'app_server',
        gridX: 6,
        gridY: 7,
        tier: 1,
        label: 'App Server D',
      },
      {
        id: 'l5-cache',
        kind: 'cache',
        gridX: 8,
        gridY: 3,
        tier: 1,
        label: 'Memory Cache',
        config: { cacheStrategy: 'cache-aside' },
      },
      {
        id: 'l5-db',
        kind: 'sql_db',
        gridX: 10,
        gridY: 4,
        tier: 1,
        label: 'Main SQL Database',
        config: { storageEngine: 'b-tree', replicationMode: 'async' },
      },
    ],
    starterEdges: [
      { from: 'l5-net', to: 'l5-dns' },
      { from: 'l5-dns', to: 'l5-cdn' },
      { from: 'l5-cdn', to: 'l5-obj' },
      { from: 'l5-dns', to: 'l5-lb' },
      { from: 'l5-lb', to: 'l5-app1' },
      { from: 'l5-lb', to: 'l5-app2' },
      { from: 'l5-lb', to: 'l5-app3' },
      { from: 'l5-lb', to: 'l5-app4' },
      { from: 'l5-app1', to: 'l5-cache' },
      { from: 'l5-app2', to: 'l5-cache' },
      { from: 'l5-app3', to: 'l5-cache' },
      { from: 'l5-app4', to: 'l5-cache' },
      { from: 'l5-app1', to: 'l5-db' },
      { from: 'l5-app2', to: 'l5-db' },
      { from: 'l5-app3', to: 'l5-db' },
      { from: 'l5-app4', to: 'l5-db' },
      { from: 'l5-cache', to: 'l5-db' },
    ],
    referenceBlueprint: {
      nodes: [
        {
          id: 'l5-net',
          kind: 'internet',
          gridX: 0,
          gridY: 4,
          locked: true,
          label: 'Global Internet',
        },
        {
          id: 'l5-dns',
          kind: 'dns',
          gridX: 2,
          gridY: 4,
          tier: 1,
          label: 'DNS Router',
        },
        {
          id: 'l5-cdn',
          kind: 'cdn',
          gridX: 4,
          gridY: 0,
          tier: 1,
          label: 'Edge CDN',
        },
        {
          id: 'l5-obj',
          kind: 'object_storage',
          gridX: 8,
          gridY: 0,
          tier: 1,
          label: 'File Storage',
        },
        {
          id: 'l5-lb',
          kind: 'load_balancer',
          gridX: 4,
          gridY: 4,
          tier: 1,
          label: 'Load Balancer',
        },
        {
          id: 'l5-app1',
          kind: 'app_server',
          gridX: 6,
          gridY: 1,
          tier: 1,
          label: 'App Server A',
        },
        {
          id: 'l5-app2',
          kind: 'app_server',
          gridX: 6,
          gridY: 3,
          tier: 1,
          label: 'App Server B',
        },
        {
          id: 'l5-app3',
          kind: 'app_server',
          gridX: 6,
          gridY: 5,
          tier: 1,
          label: 'App Server C',
        },
        {
          id: 'l5-app4',
          kind: 'app_server',
          gridX: 6,
          gridY: 7,
          tier: 1,
          label: 'App Server D',
        },
        {
          id: 'l5-cache',
          kind: 'cache',
          gridX: 8,
          gridY: 3,
          tier: 1,
          label: 'Memory Cache',
          config: { cacheStrategy: 'cache-aside' },
        },
        {
          id: 'l5-db',
          kind: 'sql_db',
          gridX: 10,
          gridY: 4,
          tier: 1,
          label: 'Main SQL Database',
          config: { storageEngine: 'b-tree', replicationMode: 'async' },
        },
        {
          id: 'l5-rep1',
          kind: 'read_replica',
          gridX: 11,
          gridY: 2,
          tier: 1,
          label: 'Read Replica A',
          config: { replicationMode: 'async' },
        },
        {
          id: 'l5-rep2',
          kind: 'read_replica',
          gridX: 11,
          gridY: 6,
          tier: 1,
          label: 'Read Replica B',
          config: { replicationMode: 'async' },
        },
      ],
      edges: [
        { from: 'l5-net', to: 'l5-dns' },
        { from: 'l5-dns', to: 'l5-cdn' },
        { from: 'l5-cdn', to: 'l5-obj' },
        { from: 'l5-dns', to: 'l5-lb' },
        { from: 'l5-lb', to: 'l5-app1' },
        { from: 'l5-lb', to: 'l5-app2' },
        { from: 'l5-lb', to: 'l5-app3' },
        { from: 'l5-lb', to: 'l5-app4' },
        { from: 'l5-app1', to: 'l5-cache' },
        { from: 'l5-app2', to: 'l5-cache' },
        { from: 'l5-app3', to: 'l5-cache' },
        { from: 'l5-app4', to: 'l5-cache' },
        { from: 'l5-app1', to: 'l5-db' },
        { from: 'l5-app2', to: 'l5-db' },
        { from: 'l5-app3', to: 'l5-db' },
        { from: 'l5-app4', to: 'l5-db' },
        { from: 'l5-cache', to: 'l5-db' },
        { from: 'l5-cache', to: 'l5-rep1' },
        { from: 'l5-cache', to: 'l5-rep2' },
        { from: 'l5-db', to: 'l5-rep1' },
        { from: 'l5-db', to: 'l5-rep2' },
      ],
    },
    objectives: [
      {
        id: 'l5-replicas',
        label: 'Connect 2 Read-Only Copies',
        detail:
          'Add at least 2 Read Replicas wired from your Cache, App Servers, or Main SQL Database.',
        evaluate: ({ nodes, edges }) => {
          const connectedReplicas = countConnectedTargetsFromAnyKind(
            nodes,
            edges,
            ['cache', 'app_server', 'sql_db'],
            'read_replica',
          );
          const passed = connectedReplicas >= 2;
          return {
            passed,
            currentText: `${connectedReplicas} connected`,
            targetText: '>= 2 Read Replicas',
          };
        },
      },
      {
        id: 'l5-avail',
        label: 'Keep Your App Online',
        detail: 'Keep uptime at or above 98.0% across all 565 requests/sec.',
        evaluate: ({ telemetry }) => ({
          passed: telemetry.availabilityPct >= 98 && telemetry.totalCompleted > 0,
          currentText: fmtPct(telemetry.availabilityPct),
          targetText: '>= 98.0%',
        }),
      },
      {
        id: 'l5-p99',
        label: 'Keep Responses Fast',
        detail: 'Keep your slowest responses at or below 135ms across cached and copy reads.',
        evaluate: ({ telemetry }) => ({
          passed:
            telemetry.totalCompleted > 0 &&
            telemetry.p99LatencyMs > 0 &&
            telemetry.p99LatencyMs <= 135,
          currentText: telemetry.totalCompleted > 0 ? fmtMs(telemetry.p99LatencyMs) : 'Waiting...',
          targetText: '<= 135ms',
        }),
      },
      {
        id: 'l5-budget',
        label: 'Stay Under Budget',
        detail: 'Keep your hourly budget at or below $170/hr.',
        evaluate: ({ telemetry }) => ({
          passed: telemetry.costPerHour > 0 && telemetry.costPerHour <= 170,
          currentText: `$${Math.round(telemetry.costPerHour)}/hr`,
          targetText: '<= $170/hr',
        }),
      },
    ],
    hints: [
      'Your Main SQL Database (130 req/s limit) is stuck handling both 65 writes/sec and ~105 uncached reads/sec. Each Read Replica handles 260 reads/sec at just 18ms!',
      'Place two Read Replicas near the right edge—for example at (11, 2) and (11, 6)—to take read traffic off your main database.',
      'Wire Memory Cache -> Read Replica A & B (so uncached reads go to the copies) AND Main SQL Database -> Read Replica A & B (so new writes copy over in the background).',
    ],
    staffProbes: [
      {
        question:
          'A user updates their bio on the Main Database, refreshes 50ms later, and sees their old bio from a read-only copy. How do you guarantee users see their own edits right away?',
        staffAnswer:
          'Right after someone saves a change, send their own reads back to the main database briefly instead of a slightly delayed copy. This guarantee is called Read-Your-Writes consistency (DDIA Ch. 5). For smaller apps, pin a user’s reads to the leader for 5–10 seconds after they write; at larger scale, return the latest database log position (LSN) in their session and only read from a replica that has already caught up to that point.',
        ddiaTag: 'DDIA Ch. 5 · Seeing Your Own Edits (Read-Your-Writes)',
      },
      {
        question:
          'Why do most apps copy data to Read Replicas in the background (asynchronously) instead of making every user write wait for all copies to finish?',
        staffAnswer:
          'If every write had to wait for every single copy to confirm, one slow or offline copy would freeze writes for the entire app. That would turn read scaling into a giant reliability risk. Instead, most teams run asynchronous replication—or semi-synchronous replication (waiting for just 1 standby copy for zero data loss while updating the rest in the background).',
        ddiaTag: 'DDIA Ch. 5 · Background vs. Waiting Replication',
      },
      {
        question:
          'If a user refreshes twice and hits Copy A (5ms behind) then Copy B (800ms behind), new comments appear to jump backward in time. What is this bug called and how do you prevent it?',
        staffAnswer:
          'Seeing time jump backward happens when a user bounces between database copies that are caught up to different moments. In distributed systems this breaks Monotonic Reads (DDIA Ch. 5). Fix it by consistently routing each user ID to the same healthy read-only copy (sticky routing), or tracking the newest change timestamp they have seen so lagging copies are skipped.',
        ddiaTag: 'DDIA Ch. 5 · Never Jumping Backward (Monotonic Reads)',
      },
    ],
  },

  // =========================================================================
  // L6 — BREAK THE FREIGHT (Act II · Data-Intensive Scale · Mid-Level)
  // =========================================================================
  {
    id: 'L6',
    code: '06',
    act: 'scale',
    order: 6,
    tier: 'Mid-Level',
    title: 'Big Video Uploads',
    subtitle: 'Split Huge Files & Process Them in the Background',
    gridCols: 12,
    gridRows: 8,
    budgetPerHour: 175,
    sustainSeconds: 4,
    conceptTitle: 'Upload Chunking & Background Job Queues',
    conceptBrief:
      'Creators are uploading multi-GB videos—shown as heavy Freight Trucks (45 req/s)—alongside 140 reads/sec and 90 static files/sec. Sending giant files straight into regular App Servers clogs them up immediately! Route uploads to an Upload Chunker (splits huge files into small pieces), buffer them in a Message Queue (a waiting line for background jobs), and convert them with a Media Transcoder into Object Storage and your CDN.',
    ddiaReference: 'DDIA Ch. 11 · Background Queues & Stream Processing',
    interviewRule:
      'Never force regular App Servers to handle giant video uploads while users wait. Split big files into resumable pieces (Chunking), drop them in a Message Queue, and process them in the background.',
    sqlBoltChecklistTip:
      'Watch Freight Trucks jam your App Servers! Build a background lane along the bottom: Load Balancer -> Upload Chunker -> Message Queue -> Media Transcoder -> Object Storage & CDN.',
    unlockedKinds: [
      'dns',
      'cdn',
      'load_balancer',
      'app_server',
      'chunker',
      'queue',
      'transcoder',
      'cache',
      'sql_db',
      'read_replica',
      'object_storage',
    ],
    traffic: {
      read: 140,
      write: 0,
      static: 90,
      freight_truck: 45,
      realtime: 0,
      celebrity: 0,
      payment: 0,
      attack: 0,
    },
    starterNodes: [
      {
        id: 'l6-net',
        kind: 'internet',
        gridX: 0,
        gridY: 3,
        locked: true,
        label: 'Viewers & Creators',
      },
      {
        id: 'l6-dns',
        kind: 'dns',
        gridX: 2,
        gridY: 3,
        tier: 1,
        label: 'DNS Router',
      },
      {
        id: 'l6-cdn',
        kind: 'cdn',
        gridX: 4,
        gridY: 1,
        tier: 1,
        label: 'Media CDN',
      },
      {
        id: 'l6-obj',
        kind: 'object_storage',
        gridX: 10,
        gridY: 1,
        tier: 1,
        label: 'Static Media Storage',
      },
      {
        id: 'l6-lb',
        kind: 'load_balancer',
        gridX: 4,
        gridY: 3,
        tier: 1,
        label: 'Front Load Balancer',
      },
      {
        id: 'l6-app1',
        kind: 'app_server',
        gridX: 6,
        gridY: 2,
        tier: 1,
        label: 'App Server A',
      },
      {
        id: 'l6-app2',
        kind: 'app_server',
        gridX: 6,
        gridY: 4,
        tier: 1,
        label: 'App Server B',
      },
      {
        id: 'l6-cache',
        kind: 'cache',
        gridX: 8,
        gridY: 3,
        tier: 1,
        label: 'Info Cache',
        config: { cacheStrategy: 'cache-aside' },
      },
      {
        id: 'l6-db',
        kind: 'sql_db',
        gridX: 10,
        gridY: 3,
        tier: 1,
        label: 'Video Info Database',
        config: { storageEngine: 'b-tree' },
      },
    ],
    starterEdges: [
      { from: 'l6-net', to: 'l6-dns' },
      { from: 'l6-dns', to: 'l6-cdn' },
      { from: 'l6-cdn', to: 'l6-obj' },
      { from: 'l6-dns', to: 'l6-lb' },
      { from: 'l6-lb', to: 'l6-app1' },
      { from: 'l6-lb', to: 'l6-app2' },
      { from: 'l6-app1', to: 'l6-cache' },
      { from: 'l6-app2', to: 'l6-cache' },
      { from: 'l6-cache', to: 'l6-db' },
    ],
    referenceBlueprint: {
      nodes: [
        {
          id: 'l6-net',
          kind: 'internet',
          gridX: 0,
          gridY: 3,
          locked: true,
          label: 'Viewers & Creators',
        },
        {
          id: 'l6-dns',
          kind: 'dns',
          gridX: 2,
          gridY: 3,
          tier: 1,
          label: 'DNS Router',
        },
        {
          id: 'l6-cdn',
          kind: 'cdn',
          gridX: 4,
          gridY: 1,
          tier: 1,
          label: 'Media CDN',
        },
        {
          id: 'l6-obj',
          kind: 'object_storage',
          gridX: 10,
          gridY: 1,
          tier: 1,
          label: 'Static Media Storage',
        },
        {
          id: 'l6-lb',
          kind: 'load_balancer',
          gridX: 4,
          gridY: 3,
          tier: 1,
          label: 'Front Load Balancer',
        },
        {
          id: 'l6-app1',
          kind: 'app_server',
          gridX: 6,
          gridY: 2,
          tier: 1,
          label: 'App Server A',
        },
        {
          id: 'l6-app2',
          kind: 'app_server',
          gridX: 6,
          gridY: 4,
          tier: 1,
          label: 'App Server B',
        },
        {
          id: 'l6-cache',
          kind: 'cache',
          gridX: 8,
          gridY: 3,
          tier: 1,
          label: 'Info Cache',
          config: { cacheStrategy: 'cache-aside' },
        },
        {
          id: 'l6-db',
          kind: 'sql_db',
          gridX: 10,
          gridY: 3,
          tier: 1,
          label: 'Video Info Database',
          config: { storageEngine: 'b-tree' },
        },
        {
          id: 'l6-chunk',
          kind: 'chunker',
          gridX: 5,
          gridY: 6,
          tier: 1,
          label: 'Upload Chunker',
          config: { chunkFactor: 4 },
        },
        {
          id: 'l6-q',
          kind: 'queue',
          gridX: 7,
          gridY: 6,
          tier: 1,
          label: 'Background Job Queue',
        },
        {
          id: 'l6-trans',
          kind: 'transcoder',
          gridX: 9,
          gridY: 6,
          tier: 1,
          label: 'Video Transcoder',
        },
        {
          id: 'l6-blob',
          kind: 'object_storage',
          gridX: 11,
          gridY: 6,
          tier: 1,
          label: 'Encoded Video Storage',
        },
      ],
      edges: [
        { from: 'l6-net', to: 'l6-dns' },
        { from: 'l6-dns', to: 'l6-cdn' },
        { from: 'l6-cdn', to: 'l6-obj' },
        { from: 'l6-dns', to: 'l6-lb' },
        { from: 'l6-lb', to: 'l6-app1' },
        { from: 'l6-lb', to: 'l6-app2' },
        { from: 'l6-app1', to: 'l6-cache' },
        { from: 'l6-app2', to: 'l6-cache' },
        { from: 'l6-cache', to: 'l6-db' },
        { from: 'l6-lb', to: 'l6-chunk' },
        { from: 'l6-chunk', to: 'l6-q' },
        { from: 'l6-q', to: 'l6-trans' },
        { from: 'l6-trans', to: 'l6-blob' },
        { from: 'l6-trans', to: 'l6-cdn' },
      ],
    },
    objectives: [
      {
        id: 'l6-pipeline',
        label: 'Build a Background Upload Pipeline',
        detail:
          'Wire Upload Chunker -> Message Queue -> Media Transcoder (or Object Storage) to handle big files in the background.',
        evaluate: ({ nodes, edges }) => {
          const chunkToQueue = hasEdgeBetweenKinds(nodes, edges, 'chunker', 'queue');
          const queueToSink =
            hasEdgeBetweenKinds(nodes, edges, 'queue', 'transcoder') ||
            hasEdgeBetweenKinds(nodes, edges, 'queue', 'object_storage');
          const passed =
            hasKind(nodes, 'chunker') &&
            hasKind(nodes, 'queue') &&
            chunkToQueue &&
            queueToSink;
          return {
            passed,
            currentText: passed
              ? 'Background pipeline wired'
              : !hasKind(nodes, 'chunker')
                ? 'No Upload Chunker'
                : !chunkToQueue
                  ? 'Wire Chunker -> Queue'
                  : 'Wire Queue -> Transcoder/Storage',
            targetText: 'Chunker -> Queue -> Worker',
          };
        },
      },
      {
        id: 'l6-chunked-pct',
        label: 'Split Huge Uploads into Chunks',
        detail: 'Split at least 80.0% of incoming Freight Truck uploads into parallel chunks.',
        evaluate: ({ telemetry }) => ({
          passed: telemetry.chunkedFreightPct >= 80 && telemetry.totalCompleted > 0,
          currentText: fmtPct(telemetry.chunkedFreightPct),
          targetText: '>= 80.0%',
        }),
      },
      {
        id: 'l6-avail',
        label: 'Keep Uploads & Reads Online',
        detail: 'Keep uptime at or above 97.5% once big uploads stop jamming your App Servers.',
        evaluate: ({ telemetry }) => ({
          passed: telemetry.availabilityPct >= 97.5 && telemetry.totalCompleted > 0,
          currentText: fmtPct(telemetry.availabilityPct),
          targetText: '>= 97.5%',
        }),
      },
      {
        id: 'l6-p99',
        label: 'Keep Responses Fast',
        detail: 'Keep slowest responses (p99) at or below 190ms across reads and uploads.',
        evaluate: ({ telemetry }) => ({
          passed:
            telemetry.totalCompleted > 0 &&
            telemetry.p99LatencyMs > 0 &&
            telemetry.p99LatencyMs <= 190,
          currentText: telemetry.totalCompleted > 0 ? fmtMs(telemetry.p99LatencyMs) : 'Waiting...',
          targetText: '<= 190ms',
        }),
      },
      {
        id: 'l6-budget',
        label: 'Stay Under Budget',
        detail: 'Keep your hourly budget at or below $175/hr.',
        evaluate: ({ telemetry }) => ({
          passed: telemetry.costPerHour > 0 && telemetry.costPerHour <= 175,
          currentText: `$${Math.round(telemetry.costPerHour)}/hr`,
          targetText: '<= $175/hr',
        }),
      },
    ],
    hints: [
      'Regular App Servers jam immediately when hit by giant Freight Truck uploads. Your Load Balancer can send normal reads to App Servers while routing Freight Trucks to an Upload Chunker!',
      'Along the bottom row (y = 6), place an Upload Chunker (5, 6), a Message Queue (7, 6), a Media Transcoder (9, 6), and Object Storage (11, 6).',
      'Wire Front Load Balancer -> Upload Chunker -> Message Queue -> Media Transcoder -> Object Storage (and optionally Media Transcoder -> Media CDN for fast playback).',
    ],
    staffProbes: [
      {
        question:
          'Why do real video platforms let users upload file chunks straight to Object Storage using temporary upload links instead of passing gigabytes through their API servers?',
        staffAnswer:
          'Passing a 4 GB video through your App Servers is like making a front-desk receptionist hand-carry every moving box instead of pointing the truck straight to the warehouse dock. Proxying huge bytes doubles bandwidth bills, pins server connections for minutes, and hits gateway size caps (like AWS API Gateway’s 10 MB limit). With presigned multipart URLs, browsers upload 16–64 MB chunks directly to S3/GCS in parallel with checksums and retry only failed pieces if Wi-Fi drops.',
        ddiaTag: 'Xu Vol. 1 Ch. 14 · Direct Chunked Uploads (Presigned URLs)',
      },
      {
        question:
          'What happens if a Media Transcoder crashes after encoding 80% of a video chunk pulled from the queue, and how do you keep retries safe (Idempotent)?',
        staffAnswer:
          'A reliable queue assumes workers can crash, so it holds onto the job and hands it to another worker if nobody checks in on time. That at-least-once delivery (via SQS visibility timeouts or Kafka offsets) means a chunk may run twice. Make encoding Idempotent (safe to repeat without duplicating results) by writing outputs to deterministic keys like s3://bucket/{videoId}/{chunkIdx}_{quality}.ts and updating one completion record.',
        ddiaTag: 'DDIA Ch. 11 · Safe Retries & Idempotency',
      },
      {
        question:
          'How does a Message Queue act as a shock absorber when a creator festival triggers a 10x burst in video uploads?',
        staffAnswer:
          'Instead of crashing when too many videos arrive at once, a queue lets uploads wait neatly in line while workers catch up at a steady pace. Video encoding is heavy on CPUs/GPUs and slow to autoscale compared to upload bandwidth. By decoupling upload reception from encoding, your app replies "Upload accepted!" (HTTP 202) immediately, queue depth triggers smooth worker scaling, and live browsing never slows down.',
        ddiaTag: 'DDIA Ch. 11 · Buffering Bursts with Queues',
      },
    ],
  },

  // =========================================================================
  // L7 — SHIELD THE PERIMETER (Act II · Data-Intensive Scale · Senior)
  // =========================================================================
  {
    id: 'L7',
    code: '07',
    act: 'scale',
    order: 7,
    tier: 'Senior',
    title: 'Blocking Bot Attacks',
    subtitle: 'Protect Your Front Door with a Firewall & Rate Limits',
    gridCols: 12,
    gridRows: 8,
    budgetPerHour: 155,
    sustainSeconds: 4,
    conceptTitle: 'Edge Firewall (WAF) & Rate Limiting at Your Front Door',
    conceptBrief:
      'A red wave of 160 req/s of malicious bot traffic (a DDoS flood) is hitting your exposed Load Balancer alongside 220 reads/sec, 60 writes/sec, and 100 static files/sec. Without a shield, bad traffic saturates your App Servers and slows down real users. Place an API Gateway & Firewall (WAF — Web Application Firewall) with Rate Limiting (capping abusive speeds) right at your front door to drop attacks before they reach your servers.',
    ddiaReference: 'DDIA Ch. 1 & Ch. 8 · Overload Protection & Rate Limiting',
    interviewRule:
      'Stop bot floods and over-limit requests at your front door. Every malicious packet dropped by your Firewall (WAF) and Rate Limiter saves server power and database capacity for real users.',
    sqlBoltChecklistTip:
      'Break the exposed DNS -> Load Balancer wire (press X), drop an API Gateway & WAF in front of the Load Balancer, and wire DNS -> Gateway -> Load Balancer.',
    unlockedKinds: [
      'dns',
      'cdn',
      'gateway',
      'load_balancer',
      'app_server',
      'chunker',
      'queue',
      'transcoder',
      'cache',
      'sql_db',
      'read_replica',
      'object_storage',
    ],
    traffic: {
      read: 220,
      write: 60,
      static: 100,
      freight_truck: 0,
      realtime: 0,
      celebrity: 0,
      payment: 0,
      attack: 160,
    },
    starterNodes: [
      {
        id: 'l7-net',
        kind: 'internet',
        gridX: 0,
        gridY: 4,
        locked: true,
        label: 'Users + Bot Attack',
      },
      {
        id: 'l7-dns',
        kind: 'dns',
        gridX: 2,
        gridY: 4,
        tier: 1,
        label: 'DNS Router',
      },
      {
        id: 'l7-cdn',
        kind: 'cdn',
        gridX: 4,
        gridY: 1,
        tier: 1,
        label: 'Edge CDN',
      },
      {
        id: 'l7-obj',
        kind: 'object_storage',
        gridX: 8,
        gridY: 1,
        tier: 1,
        label: 'File Storage',
      },
      {
        id: 'l7-lb',
        kind: 'load_balancer',
        gridX: 6,
        gridY: 4,
        tier: 1,
        label: 'Exposed Load Balancer',
      },
      {
        id: 'l7-app1',
        kind: 'app_server',
        gridX: 8,
        gridY: 2,
        tier: 1,
        label: 'App Server A',
      },
      {
        id: 'l7-app2',
        kind: 'app_server',
        gridX: 8,
        gridY: 4,
        tier: 1,
        label: 'App Server B',
      },
      {
        id: 'l7-app3',
        kind: 'app_server',
        gridX: 8,
        gridY: 6,
        tier: 1,
        label: 'App Server C',
      },
      {
        id: 'l7-cache',
        kind: 'cache',
        gridX: 10,
        gridY: 3,
        tier: 1,
        label: 'Memory Cache',
        config: { cacheStrategy: 'cache-aside' },
      },
      {
        id: 'l7-db',
        kind: 'sql_db',
        gridX: 11,
        gridY: 5,
        tier: 1,
        label: 'Main SQL Database',
        config: { storageEngine: 'b-tree' },
      },
      {
        id: 'l7-rep',
        kind: 'read_replica',
        gridX: 11,
        gridY: 2,
        tier: 1,
        label: 'Read Replica',
        config: { replicationMode: 'async' },
      },
    ],
    starterEdges: [
      { from: 'l7-net', to: 'l7-dns' },
      { from: 'l7-dns', to: 'l7-cdn' },
      { from: 'l7-cdn', to: 'l7-obj' },
      { from: 'l7-dns', to: 'l7-lb' },
      { from: 'l7-lb', to: 'l7-app1' },
      { from: 'l7-lb', to: 'l7-app2' },
      { from: 'l7-lb', to: 'l7-app3' },
      { from: 'l7-app1', to: 'l7-cache' },
      { from: 'l7-app2', to: 'l7-cache' },
      { from: 'l7-app3', to: 'l7-cache' },
      { from: 'l7-app1', to: 'l7-db' },
      { from: 'l7-app2', to: 'l7-db' },
      { from: 'l7-app3', to: 'l7-db' },
      { from: 'l7-cache', to: 'l7-db' },
      { from: 'l7-cache', to: 'l7-rep' },
      { from: 'l7-db', to: 'l7-rep' },
    ],
    referenceBlueprint: {
      nodes: [
        {
          id: 'l7-net',
          kind: 'internet',
          gridX: 0,
          gridY: 4,
          locked: true,
          label: 'Users + Bot Attack',
        },
        {
          id: 'l7-dns',
          kind: 'dns',
          gridX: 2,
          gridY: 4,
          tier: 1,
          label: 'DNS Router',
        },
        {
          id: 'l7-cdn',
          kind: 'cdn',
          gridX: 4,
          gridY: 1,
          tier: 1,
          label: 'Edge CDN',
        },
        {
          id: 'l7-obj',
          kind: 'object_storage',
          gridX: 8,
          gridY: 1,
          tier: 1,
          label: 'File Storage',
        },
        {
          id: 'l7-gw',
          kind: 'gateway',
          gridX: 4,
          gridY: 4,
          tier: 1,
          label: 'Firewall & Rate Limiter (WAF)',
          config: { rateLimitRps: 750 },
        },
        {
          id: 'l7-lb',
          kind: 'load_balancer',
          gridX: 6,
          gridY: 4,
          tier: 1,
          label: 'Protected Load Balancer',
        },
        {
          id: 'l7-app1',
          kind: 'app_server',
          gridX: 8,
          gridY: 2,
          tier: 1,
          label: 'App Server A',
        },
        {
          id: 'l7-app2',
          kind: 'app_server',
          gridX: 8,
          gridY: 4,
          tier: 1,
          label: 'App Server B',
        },
        {
          id: 'l7-app3',
          kind: 'app_server',
          gridX: 8,
          gridY: 6,
          tier: 1,
          label: 'App Server C',
        },
        {
          id: 'l7-cache',
          kind: 'cache',
          gridX: 10,
          gridY: 3,
          tier: 1,
          label: 'Memory Cache',
          config: { cacheStrategy: 'cache-aside' },
        },
        {
          id: 'l7-db',
          kind: 'sql_db',
          gridX: 11,
          gridY: 5,
          tier: 1,
          label: 'Main SQL Database',
          config: { storageEngine: 'b-tree' },
        },
        {
          id: 'l7-rep',
          kind: 'read_replica',
          gridX: 11,
          gridY: 2,
          tier: 1,
          label: 'Read Replica',
          config: { replicationMode: 'async' },
        },
      ],
      edges: [
        { from: 'l7-net', to: 'l7-dns' },
        { from: 'l7-dns', to: 'l7-cdn' },
        { from: 'l7-cdn', to: 'l7-obj' },
        { from: 'l7-dns', to: 'l7-gw' },
        { from: 'l7-gw', to: 'l7-lb' },
        { from: 'l7-lb', to: 'l7-app1' },
        { from: 'l7-lb', to: 'l7-app2' },
        { from: 'l7-lb', to: 'l7-app3' },
        { from: 'l7-app1', to: 'l7-cache' },
        { from: 'l7-app2', to: 'l7-cache' },
        { from: 'l7-app3', to: 'l7-cache' },
        { from: 'l7-app1', to: 'l7-db' },
        { from: 'l7-app2', to: 'l7-db' },
        { from: 'l7-app3', to: 'l7-db' },
        { from: 'l7-cache', to: 'l7-db' },
        { from: 'l7-cache', to: 'l7-rep' },
        { from: 'l7-db', to: 'l7-rep' },
      ],
    },
    objectives: [
      {
        id: 'l7-gw-edge',
        label: 'Place a Firewall at the Front Door',
        detail:
          'Put an API Gateway & WAF in front of your Load Balancer or App Servers so attacks hit the shield first.',
        evaluate: ({ nodes, edges }) => {
          const upstream =
            hasEdgeBetweenKinds(nodes, edges, 'gateway', 'load_balancer') ||
            hasEdgeBetweenKinds(nodes, edges, 'gateway', 'app_server');
          const passed = hasKind(nodes, 'gateway') && upstream;
          return {
            passed,
            currentText: passed
              ? 'Firewall active'
              : hasKind(nodes, 'gateway')
                ? 'Wire Gateway -> LB/App'
                : 'No API Gateway',
            targetText: 'Gateway -> LB/App',
          };
        },
      },
      {
        id: 'l7-block-rate',
        label: 'Block Bot Attacks at the Front Door',
        detail: 'Catch and drop at least 85% of live red bot-attack traffic before it leaks inside.',
        evaluate: ({ telemetry }) => {
          const totalAttackQps =
            telemetry.blockedAttackQps + telemetry.leakedAttackQps;
          const blockPct =
            totalAttackQps > 0
              ? (telemetry.blockedAttackQps / totalAttackQps) * 100
              : 0;
          return {
            passed: telemetry.blockedAttackQps > 0 && blockPct >= 85,
            currentText: `${Math.round(blockPct)}%`,
            targetText: '>= 85%',
          };
        },
      },
      {
        id: 'l7-avail',
        label: 'Keep Real Users Online',
        detail: 'Maintain >= 98.0% uptime for legitimate users during the attack.',
        evaluate: ({ telemetry }) => ({
          passed: telemetry.availabilityPct >= 98 && telemetry.totalCompleted > 0,
          currentText: fmtPct(telemetry.availabilityPct),
          targetText: '>= 98.0%',
        }),
      },
      {
        id: 'l7-p99',
        label: 'Keep Real Responses Fast',
        detail: 'Keep slowest responses (p99) at or below 145ms despite the attack flood.',
        evaluate: ({ telemetry }) => ({
          passed:
            telemetry.totalCompleted > 0 &&
            telemetry.p99LatencyMs > 0 &&
            telemetry.p99LatencyMs <= 145,
          currentText: telemetry.totalCompleted > 0 ? fmtMs(telemetry.p99LatencyMs) : 'Waiting...',
          targetText: '<= 145ms',
        }),
      },
      {
        id: 'l7-budget',
        label: 'Stay Under Budget',
        detail: 'Keep your hourly budget at or below $155/hr.',
        evaluate: ({ telemetry }) => ({
          passed: telemetry.costPerHour > 0 && telemetry.costPerHour <= 155,
          currentText: `$${Math.round(telemetry.costPerHour)}/hr`,
          targetText: '<= $155/hr',
        }),
      },
    ],
    hints: [
      'Your 3 App Servers (420 req/s total) easily handle the 280 real requests/sec, but the 160 req/s red bot flood pushes them over capacity.',
      'Press X to delete the direct wire from DNS Router to Exposed Load Balancer so attacks cannot sneak around your shield.',
      'Place an API Gateway & WAF at (4, 4) (900 req/s capacity, just $8/hr!) and wire DNS Router -> API Gateway & WAF -> Protected Load Balancer.',
    ],
    staffProbes: [
      {
        question:
          'Compare Token Bucket, Leaky Bucket, and Sliding Window Counter Rate Limiting. Which one fits a public API best?',
        staffAnswer:
          'Think of a Token Bucket like an arcade card that refills steadily over time—you can spend a few tokens in a quick burst as long as your long-term pace stays within the limit. Token Bucket is the industry favorite (used by AWS, Stripe, and Envoy) because it allows brief real-user bursts while storing just two numbers (tokens left and last refill time). Leaky Bucket forces a strict steady drip to protect fragile backends, while Sliding Window Counter estimates rolling request counts cheaply without saving every timestamp.',
        ddiaTag: 'Xu Vol. 1 Ch. 4 · Rate Limiting Algorithms',
      },
      {
        question:
          'When 50 API Gateway servers share one Redis-backed rate limiter, how do you prevent counting bugs and keep Redis from slowing down every request?',
        staffAnswer:
          'If two gateways check and update the same counter separately they can miscount, and calling Redis on every single click adds delay at massive scale. Execute the read-check-decrement atomically inside Redis via one Lua script to eliminate race conditions. At huge traffic volumes, grant each gateway a small local batch of tokens (syncing every ~200ms) or route each user to the same gateway—trading tiny burst overshoot for sub-millisecond checks.',
        ddiaTag: 'DDIA Ch. 8 & Xu Vol. 1 Ch. 4 · Distributed Rate Limiting',
      },
      {
        question:
          'How do you defend differently against massive raw network floods versus sneaky bot attacks that mimic real web requests?',
        staffAnswer:
          'Raw network floods try to clog your internet pipe, while web-layer bots try to exhaust your app servers by pretending to browse or log in. Network-level (L3/L4) SYN floods are absorbed far upstream by Anycast scrubbing centers and SYN cookies before reaching your cloud. Application-level (L7) floods require an edge Firewall (WAF) and API Gateway checking bot scores, per-IP rate limits, and returning fast HTTP 429 "Too Many Requests" responses before servers or databases exhaust.',
        ddiaTag: 'DDIA Ch. 8 · Layered Defense & Load Shedding',
      },
    ],
  },

  // =========================================================================
  // L8 — SHARD THE MONOLITH (Act II · Data-Intensive Scale · Senior)
  // =========================================================================
  {
    id: 'L8',
    code: '08',
    act: 'scale',
    order: 8,
    tier: 'Senior',
    title: 'Splitting a Giant Database',
    subtitle: 'Spread Heavy Writes Across Sharded Databases',
    gridCols: 12,
    gridRows: 8,
    budgetPerHour: 195,
    sustainSeconds: 4,
    conceptTitle: 'Horizontal Sharding (Splitting Data Across Multiple Databases)',
    conceptBrief:
      'Write traffic has exploded to 260 writes/sec alongside 260 reads/sec and 60 static files/sec. Caches and Read Replicas only scale reads—every write still hits your single Main SQL Database (130 req/s limit)! Fix this with Sharding (splitting data into slices across multiple databases) using Consistent Hashing (an even key-to-shard map) and append-fast LSM-tree storage so many databases accept writes at once.',
    ddiaReference: 'DDIA Ch. 6 (Sharding/Partitioning) & Ch. 3 (LSM-Trees)',
    interviewRule:
      'Caches and Read Replicas scale reads, never writes. Once writes outgrow one main database, split data across Sharded Databases using a well-chosen partition key.',
    sqlBoltChecklistTip:
      'Watch the Main SQL Database melt under 260 writes/sec while the Read Replica sits idle! Replace the single SQL tier with Sharded NoSQL DB nodes wired behind your App Servers and Cache.',
    unlockedKinds: [
      'dns',
      'cdn',
      'gateway',
      'load_balancer',
      'app_server',
      'chunker',
      'queue',
      'transcoder',
      'cache',
      'sql_db',
      'read_replica',
      'sharded_db',
      'object_storage',
    ],
    traffic: {
      read: 260,
      write: 260,
      static: 60,
      freight_truck: 0,
      realtime: 0,
      celebrity: 0,
      payment: 0,
      attack: 0,
    },
    starterNodes: [
      {
        id: 'l8-net',
        kind: 'internet',
        gridX: 0,
        gridY: 4,
        locked: true,
        label: 'Heavy-Write Users',
      },
      {
        id: 'l8-dns',
        kind: 'dns',
        gridX: 2,
        gridY: 4,
        tier: 1,
        label: 'DNS Router',
      },
      {
        id: 'l8-cdn',
        kind: 'cdn',
        gridX: 4,
        gridY: 0,
        tier: 1,
        label: 'Edge CDN',
      },
      {
        id: 'l8-obj',
        kind: 'object_storage',
        gridX: 8,
        gridY: 0,
        tier: 1,
        label: 'File Storage',
      },
      {
        id: 'l8-lb',
        kind: 'load_balancer',
        gridX: 4,
        gridY: 4,
        tier: 1,
        label: 'Load Balancer',
      },
      {
        id: 'l8-app1',
        kind: 'app_server',
        gridX: 5,
        gridY: 2,
        tier: 1,
        label: 'App Server A',
      },
      {
        id: 'l8-app2',
        kind: 'app_server',
        gridX: 5,
        gridY: 6,
        tier: 1,
        label: 'App Server B',
      },
      {
        id: 'l8-app3',
        kind: 'app_server',
        gridX: 7,
        gridY: 2,
        tier: 1,
        label: 'App Server C',
      },
      {
        id: 'l8-app4',
        kind: 'app_server',
        gridX: 7,
        gridY: 4,
        tier: 1,
        label: 'App Server D',
      },
      {
        id: 'l8-app5',
        kind: 'app_server',
        gridX: 7,
        gridY: 6,
        tier: 1,
        label: 'App Server E',
      },
      {
        id: 'l8-cache',
        kind: 'cache',
        gridX: 9,
        gridY: 4,
        tier: 1,
        label: 'Memory Cache',
        config: { cacheStrategy: 'cache-aside' },
      },
      {
        id: 'l8-db',
        kind: 'sql_db',
        gridX: 11,
        gridY: 3,
        tier: 1,
        label: 'Overloaded Main Database',
        config: { storageEngine: 'b-tree' },
      },
      {
        id: 'l8-rep',
        kind: 'read_replica',
        gridX: 11,
        gridY: 6,
        tier: 1,
        label: 'Idle Read Replica',
        config: { replicationMode: 'async' },
      },
    ],
    starterEdges: [
      { from: 'l8-net', to: 'l8-dns' },
      { from: 'l8-dns', to: 'l8-cdn' },
      { from: 'l8-cdn', to: 'l8-obj' },
      { from: 'l8-dns', to: 'l8-lb' },
      { from: 'l8-lb', to: 'l8-app1' },
      { from: 'l8-lb', to: 'l8-app2' },
      { from: 'l8-lb', to: 'l8-app3' },
      { from: 'l8-lb', to: 'l8-app4' },
      { from: 'l8-lb', to: 'l8-app5' },
      { from: 'l8-app1', to: 'l8-cache' },
      { from: 'l8-app2', to: 'l8-cache' },
      { from: 'l8-app3', to: 'l8-cache' },
      { from: 'l8-app4', to: 'l8-cache' },
      { from: 'l8-app5', to: 'l8-cache' },
      { from: 'l8-app1', to: 'l8-db' },
      { from: 'l8-app2', to: 'l8-db' },
      { from: 'l8-app3', to: 'l8-db' },
      { from: 'l8-app4', to: 'l8-db' },
      { from: 'l8-app5', to: 'l8-db' },
      { from: 'l8-cache', to: 'l8-db' },
      { from: 'l8-cache', to: 'l8-rep' },
      { from: 'l8-db', to: 'l8-rep' },
    ],
    referenceBlueprint: {
      nodes: [
        {
          id: 'l8-net',
          kind: 'internet',
          gridX: 0,
          gridY: 4,
          locked: true,
          label: 'Heavy-Write Users',
        },
        {
          id: 'l8-dns',
          kind: 'dns',
          gridX: 2,
          gridY: 4,
          tier: 1,
          label: 'DNS Router',
        },
        {
          id: 'l8-cdn',
          kind: 'cdn',
          gridX: 4,
          gridY: 0,
          tier: 1,
          label: 'Edge CDN',
        },
        {
          id: 'l8-obj',
          kind: 'object_storage',
          gridX: 8,
          gridY: 0,
          tier: 1,
          label: 'File Storage',
        },
        {
          id: 'l8-lb',
          kind: 'load_balancer',
          gridX: 4,
          gridY: 4,
          tier: 1,
          label: 'Load Balancer',
        },
        {
          id: 'l8-app1',
          kind: 'app_server',
          gridX: 5,
          gridY: 2,
          tier: 1,
          label: 'App Server A',
        },
        {
          id: 'l8-app2',
          kind: 'app_server',
          gridX: 5,
          gridY: 6,
          tier: 1,
          label: 'App Server B',
        },
        {
          id: 'l8-app3',
          kind: 'app_server',
          gridX: 7,
          gridY: 2,
          tier: 1,
          label: 'App Server C',
        },
        {
          id: 'l8-app4',
          kind: 'app_server',
          gridX: 7,
          gridY: 4,
          tier: 1,
          label: 'App Server D',
        },
        {
          id: 'l8-app5',
          kind: 'app_server',
          gridX: 7,
          gridY: 6,
          tier: 1,
          label: 'App Server E',
        },
        {
          id: 'l8-cache',
          kind: 'cache',
          gridX: 9,
          gridY: 4,
          tier: 1,
          label: 'Memory Cache',
          config: { cacheStrategy: 'cache-aside' },
        },
        {
          id: 'l8-shard1',
          kind: 'sharded_db',
          gridX: 11,
          gridY: 2,
          tier: 1,
          label: 'Shard Group A (Keys 0–50%)',
          config: { shardCount: 4, storageEngine: 'lsm-tree' },
        },
        {
          id: 'l8-shard2',
          kind: 'sharded_db',
          gridX: 11,
          gridY: 6,
          tier: 1,
          label: 'Shard Group B (Keys 50–100%)',
          config: { shardCount: 4, storageEngine: 'lsm-tree' },
        },
      ],
      edges: [
        { from: 'l8-net', to: 'l8-dns' },
        { from: 'l8-dns', to: 'l8-cdn' },
        { from: 'l8-cdn', to: 'l8-obj' },
        { from: 'l8-dns', to: 'l8-lb' },
        { from: 'l8-lb', to: 'l8-app1' },
        { from: 'l8-lb', to: 'l8-app2' },
        { from: 'l8-lb', to: 'l8-app3' },
        { from: 'l8-lb', to: 'l8-app4' },
        { from: 'l8-lb', to: 'l8-app5' },
        { from: 'l8-app1', to: 'l8-cache' },
        { from: 'l8-app2', to: 'l8-cache' },
        { from: 'l8-app3', to: 'l8-cache' },
        { from: 'l8-app4', to: 'l8-cache' },
        { from: 'l8-app5', to: 'l8-cache' },
        { from: 'l8-app1', to: 'l8-shard1' },
        { from: 'l8-app2', to: 'l8-shard1' },
        { from: 'l8-app3', to: 'l8-shard1' },
        { from: 'l8-app4', to: 'l8-shard2' },
        { from: 'l8-app5', to: 'l8-shard2' },
        { from: 'l8-cache', to: 'l8-shard1' },
        { from: 'l8-cache', to: 'l8-shard2' },
      ],
    },
    objectives: [
      {
        id: 'l8-sharded-db',
        label: 'Switch to Sharded Databases',
        detail:
          'Wire at least 1 Sharded NoSQL DB behind your App Servers and Cache to absorb the write surge.',
        evaluate: ({ nodes, edges }) => {
          const wired =
            hasEdgeBetweenKinds(nodes, edges, 'app_server', 'sharded_db') ||
            hasEdgeBetweenKinds(nodes, edges, 'cache', 'sharded_db');
          const passed = hasKind(nodes, 'sharded_db') && wired;
          return {
            passed,
            currentText: passed
              ? `${countKind(nodes, 'sharded_db')} shard group(s) live`
              : hasKind(nodes, 'sharded_db')
                ? 'Wire App/Cache -> Sharded DB'
                : 'No Sharded DB',
            targetText: 'App/Cache -> Sharded DB',
          };
        },
      },
      {
        id: 'l8-cache-active',
        label: 'Keep Your Read Cache Active',
        detail: 'Maintain >= 45.0% cache hit rate on reads while shards handle writes.',
        evaluate: ({ nodes, telemetry }) => ({
          passed:
            hasKind(nodes, 'cache') &&
            telemetry.cacheHitRatePct >= 45 &&
            telemetry.totalCompleted > 0,
          currentText: fmtPct(telemetry.cacheHitRatePct),
          targetText: '>= 45.0%',
        }),
      },
      {
        id: 'l8-avail',
        label: 'Handle All 260 Writes/Sec',
        detail: 'Keep uptime at or above 98.0% across all 580 requests/sec.',
        evaluate: ({ telemetry }) => ({
          passed: telemetry.availabilityPct >= 98 && telemetry.totalCompleted > 0,
          currentText: fmtPct(telemetry.availabilityPct),
          targetText: '>= 98.0%',
        }),
      },
      {
        id: 'l8-p99',
        label: 'Keep Sharded Responses Fast',
        detail: 'Keep slowest responses (p99) at or below 140ms across cached reads and sharded writes.',
        evaluate: ({ telemetry }) => ({
          passed:
            telemetry.totalCompleted > 0 &&
            telemetry.p99LatencyMs > 0 &&
            telemetry.p99LatencyMs <= 140,
          currentText: telemetry.totalCompleted > 0 ? fmtMs(telemetry.p99LatencyMs) : 'Waiting...',
          targetText: '<= 140ms',
        }),
      },
      {
        id: 'l8-budget',
        label: 'Stay Under Budget',
        detail: 'Keep your hourly budget at or below $195/hr.',
        evaluate: ({ telemetry }) => ({
          passed: telemetry.costPerHour > 0 && telemetry.costPerHour <= 195,
          currentText: `$${Math.round(telemetry.costPerHour)}/hr`,
          targetText: '<= $195/hr',
        }),
      },
    ],
    hints: [
      '260 writes/sec is double what one Main SQL Database (130 req/s) can handle, and Read Replicas cannot process writes at all.',
      'Delete the overloaded Main Database and idle Read Replica (press X), then place one or two Sharded NoSQL DB nodes (650 req/s each!) at (11, 2) and (11, 6).',
      'Wire your App Servers to BOTH Memory Cache (for reads) and your Sharded NoSQL DBs (for writes), and wire Memory Cache -> Sharded NoSQL DBs for uncached reads.',
    ],
    staffProbes: [
      {
        question:
          'Why does simple remainder splitting (hash(key) % N) cause massive chaos when you add one new database server, and how does Consistent Hashing fix it?',
        staffAnswer:
          'If you split users across N servers with remainder math and add one more server (N+1), almost every single user suddenly gets assigned to a different server—forcing nearly 100% of your data to move at once. Consistent Hashing places both servers and keys onto a 0..2^32-1 ring so adding a node moves only ~1/N of keys from one neighbor; assigning 100–200 virtual nodes (vnodes) per physical server keeps ring slices balanced even across mixed hardware.',
        ddiaTag: 'DDIA Ch. 6 & Xu Vol. 1 Ch. 5 · Consistent Hashing & Vnodes',
      },
      {
        question:
          'Why do write-heavy sharded databases (like Cassandra, RocksDB, or DynamoDB) favor LSM-Trees over B-Trees, and what is the trade-off?',
        staffAnswer:
          'Appending new changes in a straight line at the end of a file is much faster than hunting around a disk to overwrite scattered spots in place. LSM-Trees collect writes in fast memory (a MemTable + crash log) and flush sorted immutable chunks (SSTables) sequentially to disk—turning random writes into fast sequential I/O. The trade-off is extra read checks across chunks (helped by Bloom filters) and background cleanup ("compaction") that can briefly bump p99 response speed.',
        ddiaTag: 'DDIA Ch. 3 · LSM-Trees vs. B-Trees',
      },
      {
        question:
          'You shard an e-commerce orders table by user_id, and now Product wants to query all orders for a given store (merchant_id). How do you handle cross-shard lookups at scale?',
        staffAnswer:
          'Once data is split by user, one store’s orders are scattered across every shard—so you must choose between querying every shard or maintaining a second lookup table. Local secondary indexes keep writes fast but require scatter-gather reads across all shards (hurting p99 response speed). Global secondary indexes give fast single-shard lookups, and most senior teams keep them updated asynchronously via a database change stream (CDC) to avoid slow cross-shard locks.',
        ddiaTag: 'DDIA Ch. 6 · Cross-Shard Lookups & Secondary Indexes',
      },
    ],
  },

  // =========================================================================
  // L9 — CHAOS & SELF-HEALING (Act II · Data-Intensive Scale · Senior Finale)
  // =========================================================================
  {
    id: 'L9',
    code: '09',
    act: 'scale',
    order: 9,
    tier: 'Senior',
    title: 'Surviving Crashes',
    subtitle: 'Remove Single Failure Points & Auto-Heal Servers',
    gridCols: 12,
    gridRows: 8,
    budgetPerHour: 255,
    sustainSeconds: 4,
    conceptTitle: 'Zero Single Points of Failure (SPOF) & Auto-Healing',
    conceptBrief:
      'Welcome to live Chaos Testing! Every 9 seconds, Chaos Monkey (an automated crash drill) knocks out a server or slows down a region while 240 reads/sec, 90 writes/sec, 120 static files/sec, and 50 attacks/sec hit your app. Eliminate every Single Point of Failure (SPOF — any solo server whose crash breaks the app) by adding backups to every critical tier, and place an Auto-Healer Monitor so crashed servers fix themselves automatically.',
    ddiaReference: 'DDIA Ch. 1 (Reliability) & Ch. 8 (Handling Partial Failures)',
    interviewRule:
      'Servers and cloud regions WILL fail in production. Give every critical layer a live backup (Zero SPOF) and automate detection and repair so outages heal in seconds.',
    sqlBoltChecklistTip:
      'First deploy an Observability & Repair Monitor, then double up every solo tier (DNS, Gateway, CDN, Object Storage, Load Balancer, Cache, Main DB, Read Replica) and add a 4th App Server so no single crash drops users.',
    unlockedKinds: [
      'dns',
      'cdn',
      'gateway',
      'load_balancer',
      'app_server',
      'chunker',
      'queue',
      'transcoder',
      'cache',
      'sql_db',
      'read_replica',
      'sharded_db',
      'object_storage',
      'monitor',
    ],
    traffic: {
      read: 240,
      write: 90,
      static: 120,
      freight_truck: 0,
      realtime: 0,
      celebrity: 0,
      payment: 0,
      attack: 50,
    },
    autoChaos: {
      intervalSec: 9,
      types: ['node_crash', 'region_brownout'],
    },
    starterNodes: [
      {
        id: 'l9-net',
        kind: 'internet',
        gridX: 0,
        gridY: 4,
        locked: true,
        label: 'Global Internet',
      },
      {
        id: 'l9-dns1',
        kind: 'dns',
        gridX: 2,
        gridY: 2,
        tier: 1,
        label: 'DNS Router A',
      },
      {
        id: 'l9-cdn1',
        kind: 'cdn',
        gridX: 4,
        gridY: 0,
        tier: 1,
        label: 'Edge CDN A',
      },
      {
        id: 'l9-obj1',
        kind: 'object_storage',
        gridX: 8,
        gridY: 0,
        tier: 1,
        label: 'File Storage A',
      },
      {
        id: 'l9-gw1',
        kind: 'gateway',
        gridX: 4,
        gridY: 2,
        tier: 1,
        label: 'Firewall Gateway A',
        config: { rateLimitRps: 700 },
      },
      {
        id: 'l9-lb1',
        kind: 'load_balancer',
        gridX: 6,
        gridY: 2,
        tier: 1,
        label: 'Load Balancer A',
      },
      {
        id: 'l9-app1',
        kind: 'app_server',
        gridX: 8,
        gridY: 1,
        tier: 1,
        label: 'App Server A',
      },
      {
        id: 'l9-app2',
        kind: 'app_server',
        gridX: 8,
        gridY: 3,
        tier: 1,
        label: 'App Server B',
      },
      {
        id: 'l9-app3',
        kind: 'app_server',
        gridX: 8,
        gridY: 5,
        tier: 1,
        label: 'App Server C',
      },
      {
        id: 'l9-cache1',
        kind: 'cache',
        gridX: 10,
        gridY: 2,
        tier: 1,
        label: 'Memory Cache A',
        config: { cacheStrategy: 'cache-aside' },
      },
      {
        id: 'l9-db1',
        kind: 'sql_db',
        gridX: 11,
        gridY: 3,
        tier: 1,
        label: 'Main SQL Database A',
        config: { storageEngine: 'b-tree', replicationMode: 'sync' },
      },
      {
        id: 'l9-rep1',
        kind: 'read_replica',
        gridX: 11,
        gridY: 1,
        tier: 1,
        label: 'Read Replica A',
        config: { replicationMode: 'async' },
      },
    ],
    starterEdges: [
      { from: 'l9-net', to: 'l9-dns1' },
      { from: 'l9-dns1', to: 'l9-cdn1' },
      { from: 'l9-cdn1', to: 'l9-obj1' },
      { from: 'l9-dns1', to: 'l9-gw1' },
      { from: 'l9-gw1', to: 'l9-lb1' },
      { from: 'l9-lb1', to: 'l9-app1' },
      { from: 'l9-lb1', to: 'l9-app2' },
      { from: 'l9-lb1', to: 'l9-app3' },
      { from: 'l9-app1', to: 'l9-cache1' },
      { from: 'l9-app2', to: 'l9-cache1' },
      { from: 'l9-app3', to: 'l9-cache1' },
      { from: 'l9-app1', to: 'l9-db1' },
      { from: 'l9-app2', to: 'l9-db1' },
      { from: 'l9-app3', to: 'l9-db1' },
      { from: 'l9-cache1', to: 'l9-db1' },
      { from: 'l9-cache1', to: 'l9-rep1' },
      { from: 'l9-db1', to: 'l9-rep1' },
    ],
    referenceBlueprint: {
      nodes: [
        {
          id: 'l9-net',
          kind: 'internet',
          gridX: 0,
          gridY: 4,
          locked: true,
          label: 'Global Internet',
        },
        {
          id: 'l9-mon',
          kind: 'monitor',
          gridX: 1,
          gridY: 0,
          tier: 1,
          label: 'Auto-Healer Monitor',
        },
        {
          id: 'l9-dns1',
          kind: 'dns',
          gridX: 2,
          gridY: 2,
          tier: 1,
          label: 'DNS Router A',
        },
        {
          id: 'l9-dns2',
          kind: 'dns',
          gridX: 2,
          gridY: 6,
          tier: 1,
          label: 'DNS Router B',
        },
        {
          id: 'l9-cdn1',
          kind: 'cdn',
          gridX: 4,
          gridY: 0,
          tier: 1,
          label: 'Edge CDN A',
        },
        {
          id: 'l9-cdn2',
          kind: 'cdn',
          gridX: 6,
          gridY: 0,
          tier: 1,
          label: 'Edge CDN B',
        },
        {
          id: 'l9-obj1',
          kind: 'object_storage',
          gridX: 8,
          gridY: 0,
          tier: 1,
          label: 'File Storage A',
        },
        {
          id: 'l9-obj2',
          kind: 'object_storage',
          gridX: 10,
          gridY: 0,
          tier: 1,
          label: 'File Storage B',
        },
        {
          id: 'l9-gw1',
          kind: 'gateway',
          gridX: 4,
          gridY: 2,
          tier: 1,
          label: 'Firewall Gateway A',
          config: { rateLimitRps: 700 },
        },
        {
          id: 'l9-gw2',
          kind: 'gateway',
          gridX: 4,
          gridY: 6,
          tier: 1,
          label: 'Firewall Gateway B',
          config: { rateLimitRps: 700 },
        },
        {
          id: 'l9-lb1',
          kind: 'load_balancer',
          gridX: 6,
          gridY: 2,
          tier: 1,
          label: 'Load Balancer A',
        },
        {
          id: 'l9-lb2',
          kind: 'load_balancer',
          gridX: 6,
          gridY: 6,
          tier: 1,
          label: 'Load Balancer B',
        },
        {
          id: 'l9-app1',
          kind: 'app_server',
          gridX: 8,
          gridY: 1,
          tier: 1,
          label: 'App Server A',
        },
        {
          id: 'l9-app2',
          kind: 'app_server',
          gridX: 8,
          gridY: 3,
          tier: 1,
          label: 'App Server B',
        },
        {
          id: 'l9-app3',
          kind: 'app_server',
          gridX: 8,
          gridY: 5,
          tier: 1,
          label: 'App Server C',
        },
        {
          id: 'l9-app4',
          kind: 'app_server',
          gridX: 8,
          gridY: 7,
          tier: 1,
          label: 'App Server D',
        },
        {
          id: 'l9-cache1',
          kind: 'cache',
          gridX: 10,
          gridY: 2,
          tier: 1,
          label: 'Memory Cache A',
          config: { cacheStrategy: 'cache-aside' },
        },
        {
          id: 'l9-cache2',
          kind: 'cache',
          gridX: 10,
          gridY: 6,
          tier: 1,
          label: 'Memory Cache B',
          config: { cacheStrategy: 'cache-aside' },
        },
        {
          id: 'l9-db1',
          kind: 'sql_db',
          gridX: 11,
          gridY: 3,
          tier: 1,
          label: 'Main SQL Database A',
          config: { storageEngine: 'b-tree', replicationMode: 'sync' },
        },
        {
          id: 'l9-db2',
          kind: 'sql_db',
          gridX: 11,
          gridY: 5,
          tier: 1,
          label: 'Backup SQL Database B',
          config: { storageEngine: 'b-tree', replicationMode: 'sync' },
        },
        {
          id: 'l9-rep1',
          kind: 'read_replica',
          gridX: 11,
          gridY: 1,
          tier: 1,
          label: 'Read Replica A',
          config: { replicationMode: 'async' },
        },
        {
          id: 'l9-rep2',
          kind: 'read_replica',
          gridX: 11,
          gridY: 7,
          tier: 1,
          label: 'Read Replica B',
          config: { replicationMode: 'async' },
        },
      ],
      edges: [
        { from: 'l9-net', to: 'l9-dns1' },
        { from: 'l9-net', to: 'l9-dns2' },
        { from: 'l9-dns1', to: 'l9-cdn1' },
        { from: 'l9-dns1', to: 'l9-cdn2' },
        { from: 'l9-dns2', to: 'l9-cdn1' },
        { from: 'l9-dns2', to: 'l9-cdn2' },
        { from: 'l9-cdn1', to: 'l9-obj1' },
        { from: 'l9-cdn1', to: 'l9-obj2' },
        { from: 'l9-cdn2', to: 'l9-obj1' },
        { from: 'l9-cdn2', to: 'l9-obj2' },
        { from: 'l9-dns1', to: 'l9-gw1' },
        { from: 'l9-dns1', to: 'l9-gw2' },
        { from: 'l9-dns2', to: 'l9-gw1' },
        { from: 'l9-dns2', to: 'l9-gw2' },
        { from: 'l9-gw1', to: 'l9-lb1' },
        { from: 'l9-gw1', to: 'l9-lb2' },
        { from: 'l9-gw2', to: 'l9-lb1' },
        { from: 'l9-gw2', to: 'l9-lb2' },
        { from: 'l9-lb1', to: 'l9-app1' },
        { from: 'l9-lb1', to: 'l9-app2' },
        { from: 'l9-lb1', to: 'l9-app3' },
        { from: 'l9-lb1', to: 'l9-app4' },
        { from: 'l9-lb2', to: 'l9-app1' },
        { from: 'l9-lb2', to: 'l9-app2' },
        { from: 'l9-lb2', to: 'l9-app3' },
        { from: 'l9-lb2', to: 'l9-app4' },
        { from: 'l9-app1', to: 'l9-cache1' },
        { from: 'l9-app1', to: 'l9-cache2' },
        { from: 'l9-app2', to: 'l9-cache1' },
        { from: 'l9-app2', to: 'l9-cache2' },
        { from: 'l9-app3', to: 'l9-cache1' },
        { from: 'l9-app3', to: 'l9-cache2' },
        { from: 'l9-app4', to: 'l9-cache1' },
        { from: 'l9-app4', to: 'l9-cache2' },
        { from: 'l9-app1', to: 'l9-db1' },
        { from: 'l9-app1', to: 'l9-db2' },
        { from: 'l9-app2', to: 'l9-db1' },
        { from: 'l9-app2', to: 'l9-db2' },
        { from: 'l9-app3', to: 'l9-db1' },
        { from: 'l9-app3', to: 'l9-db2' },
        { from: 'l9-app4', to: 'l9-db1' },
        { from: 'l9-app4', to: 'l9-db2' },
        { from: 'l9-cache1', to: 'l9-db1' },
        { from: 'l9-cache1', to: 'l9-db2' },
        { from: 'l9-cache1', to: 'l9-rep1' },
        { from: 'l9-cache1', to: 'l9-rep2' },
        { from: 'l9-cache2', to: 'l9-db1' },
        { from: 'l9-cache2', to: 'l9-db2' },
        { from: 'l9-cache2', to: 'l9-rep1' },
        { from: 'l9-cache2', to: 'l9-rep2' },
        { from: 'l9-db1', to: 'l9-rep1' },
        { from: 'l9-db2', to: 'l9-rep2' },
      ],
    },
    objectives: [
      {
        id: 'l9-monitor',
        label: 'Add an Auto-Healer Monitor',
        detail:
          'Place an Observability & Repair Monitor so crashed servers detect faults and heal themselves automatically.',
        evaluate: ({ nodes, telemetry }) => ({
          passed: hasKind(nodes, 'monitor'),
          currentText: hasKind(nodes, 'monitor')
            ? `Active (${telemetry.repairedCount} repaired)`
            : 'No Monitor',
          targetText: '>= 1 Monitor',
        }),
      },
      {
        id: 'l9-zero-spof',
        label: 'Remove Every Single Point of Failure',
        detail:
          'Add backups for DNS, Load Balancers (>= 2), App Servers (>= 3), and Read Replicas so you have 0 Single Points of Failure (SPOFs).',
        evaluate: ({ nodes, telemetry }) => {
          const coreOk =
            hasKind(nodes, 'dns') &&
            countKind(nodes, 'load_balancer') >= 2 &&
            countKind(nodes, 'app_server') >= 3 &&
            hasKind(nodes, 'read_replica');
          const spofs = telemetry.spofNodes.length;
          const passed = coreOk && spofs === 0;
          return {
            passed,
            currentText: !coreOk
              ? 'Missing backup tier'
              : spofs === 0
                ? '0 SPOFs'
                : `${spofs} SPOF(s)`,
            targetText: '0 SPOFs + Backups',
          };
        },
      },
      {
        id: 'l9-chaos',
        label: 'Survive a Live Chaos Crash',
        detail: 'Weather at least 1 active Chaos Monkey server crash or region slowdown.',
        evaluate: ({ nodes, chaosSurvivedCount }) => ({
          passed: hasKind(nodes, 'monitor') && chaosSurvivedCount >= 1,
          currentText: `${chaosSurvivedCount} survived`,
          targetText: '>= 1 chaos event',
        }),
      },
      {
        id: 'l9-avail',
        label: 'Stay Online During Crashes',
        detail: 'Keep uptime at or above 98.5% even while Chaos Monkey knocks out servers.',
        evaluate: ({ telemetry }) => ({
          passed: telemetry.availabilityPct >= 98.5 && telemetry.totalCompleted > 0,
          currentText: fmtPct(telemetry.availabilityPct),
          targetText: '>= 98.5%',
        }),
      },
      {
        id: 'l9-budget',
        label: 'Stay Under Budget',
        detail: 'Keep your hourly budget at or below $255/hr.',
        evaluate: ({ telemetry }) => ({
          passed: telemetry.costPerHour > 0 && telemetry.costPerHour <= 255,
          currentText: `$${Math.round(telemetry.costPerHour)}/hr`,
          targetText: '<= $255/hr',
        }),
      },
    ],
    hints: [
      'Check the amber SPOF badge in the top bar! Any solo server along your traffic path will cut off users when Chaos Monkey triggers a crash.',
      'First place an Observability & Repair Monitor at (1, 0) so crashed servers begin healing automatically. Then add a 4th App Server so 3 healthy survivors (420 req/s) still cover all 330 dynamic requests/sec.',
      'Mirror the lower half of the map (y = 5..7) with a second DNS, Firewall Gateway, Load Balancer, Memory Cache, Backup SQL Database, and Read Replica—and cross-wire adjacent layers so traffic routes around any crash!',
    ],
    staffProbes: [
      {
        question:
          'When a Main SQL Database crashes and you auto-promote a backup copy to be the new leader, how do you prevent "Split-Brain" where two leaders accept conflicting writes?',
        staffAnswer:
          'A sluggish server can briefly look dead over a glitchy network, so trusting heartbeat timeouts alone can accidentally leave two competing leaders overwriting each other. Prevent Split-Brain by coordinating leadership via consensus (Raft/Paxos in etcd or ZooKeeper) paired with fencing tokens (ever-increasing epoch numbers verified by storage) or hard network fencing so any woke-up old leader’s stale writes are immediately rejected.',
        ddiaTag: 'DDIA Ch. 8 & Ch. 9 · Preventing Split-Brain with Fencing Tokens',
      },
      {
        question:
          'During a minor 10% region slowdown, why can naive automatic retries turn a small blip into a 100% outage?',
        staffAnswer:
          'When every user and service immediately clicks "try again" on an already struggling server, traffic multiplies and buries it completely. Across 3 service hops, 3 retries per hop turn 1 request into 27x load! Stop retry death spirals using exponential backoff with full random jitter, strict per-client retry budgets (capping retries at <= 10% of active traffic), and circuit breakers that fail fast.',
        ddiaTag: 'DDIA Ch. 8 · Avoiding Retry Storms & Circuit Breakers',
      },
      {
        question:
          'Why do modern SRE teams invest more heavily in fixing crashes in seconds (slashing recovery time) than trying to buy "unbreakable" servers?',
        staffAnswer:
          'At cloud scale, disks, power supplies, and bad code updates fail nonstop—so bouncing back automatically in seconds beats trying to build hardware that never breaks. Pushing individual hardware uptime from 99.9% to 99.999% costs exponentially more and still cannot stop software bugs. Automated health probes, live N+1 failover, fast rollbacks, and self-healing monitors shrink Mean Time to Recovery (MTTR) from 45 minutes to seconds.',
        ddiaTag: 'DDIA Ch. 1 · Fast Recovery (MTTR) & Fault Tolerance',
      },
    ],
  },
];
