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
    title: 'First Light',
    subtitle: 'DNS, Stateless Compute & Relational Storage',
    gridCols: 12,
    gridRows: 8,
    budgetPerHour: 60,
    sustainSeconds: 8,
    conceptTitle: 'Separating Stateless Compute from Durable State',
    conceptBrief:
      'Every scalable web architecture begins by decoupling stateless application logic from durable disk state. Route incoming Global Internet traffic through DNS (or directly) into an App Server, then persist reads and writes on a B-Tree Primary SQL DB so each tier can evolve and scale independently.',
    ddiaReference: 'DDIA Ch. 1 & Ch. 3 (B-Tree Storage) · Xu Vol. 1 Ch. 1',
    interviewRule:
      'Always draw a clean boundary between stateless compute and stateful storage on minute one—stateless tiers scale out trivially, while state requires replication or partitioning.',
    sqlBoltChecklistTip:
      'Place an App Server and a Primary SQL DB (optionally fronted by Anycast DNS), then press W to wire Global Internet -> App Server -> Primary SQL DB.',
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
          label: 'Anycast DNS',
        },
        {
          id: 'l1-app',
          kind: 'app_server',
          gridX: 6,
          gridY: 3,
          tier: 1,
          label: 'Stateless App Server',
        },
        {
          id: 'l1-db',
          kind: 'sql_db',
          gridX: 9,
          gridY: 3,
          tier: 1,
          label: 'Primary SQL DB',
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
        label: 'Wire Stateless Compute & Primary DB',
        detail:
          'Connect Global Internet -> App Server -> Primary SQL DB (optionally via DNS) so reads and writes complete end-to-end.',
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
              ? 'Full path wired'
              : internetToApp
                ? 'App -> DB missing'
                : 'Ingress -> App missing',
            targetText: 'Internet -> App -> SQL',
          };
        },
      },
      {
        id: 'l1-avail',
        label: 'Sustain Baseline Availability',
        detail: 'Deliver at least 98.0% of all 75 QPS read and write traffic without drops.',
        evaluate: ({ telemetry }) => ({
          passed: telemetry.availabilityPct >= 98 && telemetry.totalCompleted > 0,
          currentText: fmtPct(telemetry.availabilityPct),
          targetText: '>= 98.0%',
        }),
      },
      {
        id: 'l1-p99',
        label: 'Keep p99 Latency Crisp',
        detail: 'Maintain p99 response latency at or below 160ms across the request lifecycle.',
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
        label: 'Startup FinOps Budget',
        detail: 'Keep hourly infrastructure cost within $60/hr.',
        evaluate: ({ telemetry }) => ({
          passed: telemetry.costPerHour > 0 && telemetry.costPerHour <= 60,
          currentText: `$${Math.round(telemetry.costPerHour)}/hr`,
          targetText: '<= $60/hr',
        }),
      },
    ],
    hints: [
      'Your city starts with a locked Global Internet ingress at (1, 3) emitting 55 read QPS and 20 write QPS (75 QPS total)—well within one App Server (140 QPS) and one Primary SQL DB (130 QPS).',
      'Select App Server and Primary SQL DB from the bottom Build Dock to place them on the grid, then press W (Wire) to connect nodes left-to-right.',
      'Reference wiring: Global Internet (1, 3) -> Anycast DNS (3, 3) -> App Server (6, 3) -> Primary SQL DB (9, 3). Total burn is ~$32/hr.',
    ],
    staffProbes: [
      {
        question:
          'Why does separating the web/API tier from the database tier matter even when traffic is only 75 QPS and both could fit on one VM?',
        staffAnswer:
          'Compute and storage have opposite scaling and failure profiles: stateless API servers are CPU/network-bound, cheap to replace, and deploy multiple times a day, whereas a relational DB is RAM/IOPS-bound and holds irreplaceable WAL state. Decoupling them lets you independently upgrade disk IOPS, isolate security zones, and later add load balancers or replicas without re-architecting application code.',
        ddiaTag: 'DDIA Ch. 1 · Maintainability & Evolvability',
      },
      {
        question:
          'How does a Primary SQL DB’s B-Tree storage engine guarantee both fast point lookups and crash durability for those 20 write QPS?',
        staffAnswer:
          'A B-Tree organizes fixed-size 4–16 KB pages on disk so any key lookup finishes in O(log_B N) (~3–4 page hops even at hundreds of millions of rows). To prevent half-written page corruption during power loss, every mutation is first appended sequentially to a Write-Ahead Log (WAL) with fsync before in-place B-Tree pages are modified—allowing exact replay on restart.',
        ddiaTag: 'DDIA Ch. 3 · B-Trees & Write-Ahead Logging',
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
    title: 'Horizontal Surge',
    subtitle: 'Load Balancing & Stateless Web Tier Scaling',
    gridCols: 12,
    gridRows: 8,
    budgetPerHour: 135,
    sustainSeconds: 10,
    conceptTitle: 'Horizontal Scale-Out Behind an L7 Load Balancer',
    conceptBrief:
      'Traffic has surged to 220 QPS (170 reads, 50 writes), overwhelming your single App Server (140 QPS ceiling) and causing severe packet drops. Insert a Load Balancer in front of a pool of stateless App Servers so requests fan out evenly across multiple compute instances.',
    ddiaReference: 'DDIA Ch. 1 (Describing Load & Scaling Out) · Xu Vol. 1 Ch. 1',
    interviewRule:
      'Vertical scaling hits hard hardware ceilings and preserves a Single Point of Failure; prefer horizontal scale-out behind a health-checked Load Balancer for stateless compute.',
    sqlBoltChecklistTip:
      'Watch the single App Server turn red under 220 QPS. Replace the direct DNS -> App edge with DNS -> Load Balancer -> 2 to 3 App Servers -> Primary DB.',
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
        label: 'Anycast DNS',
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
        label: 'Primary DB (High-IOPS)',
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
          label: 'Anycast DNS',
        },
        {
          id: 'l2-lb',
          kind: 'load_balancer',
          gridX: 5,
          gridY: 3,
          tier: 1,
          label: 'L7 Load Balancer',
        },
        {
          id: 'l2-app1',
          kind: 'app_server',
          gridX: 7,
          gridY: 1,
          tier: 1,
          label: 'Stateless App A',
        },
        {
          id: 'l2-app2',
          kind: 'app_server',
          gridX: 7,
          gridY: 3,
          tier: 1,
          label: 'Stateless App B',
        },
        {
          id: 'l2-app3',
          kind: 'app_server',
          gridX: 7,
          gridY: 5,
          tier: 1,
          label: 'Stateless App C',
        },
        {
          id: 'l2-db',
          kind: 'sql_db',
          gridX: 10,
          gridY: 3,
          tier: 3,
          label: 'Primary DB (High-IOPS)',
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
        label: 'Load-Balanced Stateless Pool',
        detail:
          'Deploy a Load Balancer actively routing traffic across at least 2 distinct App Servers.',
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
        label: 'Eliminate Compute Drops',
        detail: 'Sustain >= 98.0% availability across all 220 QPS.',
        evaluate: ({ telemetry }) => ({
          passed: telemetry.availabilityPct >= 98 && telemetry.totalCompleted > 0,
          currentText: fmtPct(telemetry.availabilityPct),
          targetText: '>= 98.0%',
        }),
      },
      {
        id: 'l2-p99',
        label: 'Control Tail Latency',
        detail: 'Keep p99 latency at or below 165ms by preventing compute queue buildup.',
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
        label: 'Compute FinOps Cap',
        detail: 'Stay within the $135/hr infrastructure budget.',
        evaluate: ({ telemetry }) => ({
          passed: telemetry.costPerHour > 0 && telemetry.costPerHour <= 135,
          currentText: `$${Math.round(telemetry.costPerHour)}/hr`,
          targetText: '<= $135/hr',
        }),
      },
    ],
    hints: [
      'A single App Server caps out at 140 QPS, so 220 QPS forces over a third of requests to queue and drop. Notice the High-IOPS Primary DB already has enough capacity—only compute is choking.',
      'Delete the DNS -> App edge (press X), drop a Load Balancer at (5, 3), and add 2 more App Servers above and below the existing one.',
      'Wire DNS -> Load Balancer -> 3 App Servers (at (7, 1), (7, 3), (7, 5)) -> Primary DB. Each App Server handles ~73 QPS (~52% utilization) for smooth tail latency.',
    ],
    staffProbes: [
      {
        question:
          'Why do stateless App Servers break if developers store login sessions in local server memory, and how do you fix it?',
        staffAnswer:
          'When a Load Balancer routes request #1 to App A and request #2 to App B, in-memory sessions vanish—forcing sticky sessions that defeat even load distribution and drop users whenever an instance restarts. Externalize session state into a shared low-latency store (Redis/Valkey) or issue cryptographically signed, short-lived stateless JWTs with refresh tokens.',
        ddiaTag: 'DDIA Ch. 1 · Shared-Nothing Stateless Architecture',
      },
      {
        question:
          'Round-robin load balancing is simple, so why do Staff engineers prefer Least-Outstanding-Requests (LOR) or Power-of-Two-Choices in production?',
        staffAnswer:
          'Real requests have heterogeneous execution costs and occasional GC pauses. Round-robin blindly keeps sending traffic into a slow instance, amplifying p99 tail latency. Power-of-Two-Choices samples two random healthy backends and sends the request to the one with fewer in-flight requests—achieving near-optimal load balance in O(1) without global lock contention.',
        ddiaTag: 'DDIA Ch. 1 · Percentiles & Tail Latency Amplification',
      },
      {
        question:
          'What is the difference between an L4 (TCP/UDP) and an L7 (HTTP/gRPC) Load Balancer, and when would you layer both?',
        staffAnswer:
          'An L4 balancer (e.g., AWS NLB / Maglev) inspects only IP/port tuples and forwards millions of packets/sec with sub-millisecond overhead, whereas an L7 balancer (e.g., Envoy / ALB) terminates TLS and parses HTTP headers/paths for smart routing and gRPC stream multiplexing. Hyperscale edges put L4 Anycast/ECMP in front of a fleet of L7 proxies so neither layer becomes a bottleneck.',
        ddiaTag: 'Xu Vol. 1 Ch. 1 · L4 vs. L7 Load Balancing',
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
    title: 'Hot Path Acceleration',
    subtitle: 'In-Memory Cache-Aside & Database Shielding',
    gridCols: 12,
    gridRows: 8,
    budgetPerHour: 120,
    sustainSeconds: 10,
    conceptTitle: 'Cache-Aside Pattern for Read-Heavy Workloads',
    conceptBrief:
      'Your stateless web tier handles 360 QPS effortlessly, yet 320 read QPS plus 40 write QPS is crushing the Primary SQL DB (130 QPS ceiling). Place an In-Memory Cache between your App Servers and SQL DB so repetitive reads return in ~4ms from RAM while only cache misses and writes touch disk.',
    ddiaReference: 'DDIA Ch. 3 & Ch. 5 (Caching & Freshness) · Xu Vol. 1 Ch. 1',
    interviewRule:
      'When read-to-write ratios exceed 5:1, add a Cache-Aside layer before touching database sharding—RAM delivers ~10x the throughput at ~1/8th the latency of disk-backed SQL.',
    sqlBoltChecklistTip:
      'Place an In-Memory Cache in the open gap between App Servers and Primary SQL DB. Wire App Servers -> Cache -> SQL DB (keep App Servers -> SQL DB for writes).',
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
        label: 'L7 Load Balancer',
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
        label: 'Primary SQL DB',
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
          label: 'L7 Load Balancer',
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
          label: 'Redis Cache-Aside (T2)',
          config: { cacheStrategy: 'cache-aside' },
        },
        {
          id: 'l3-db',
          kind: 'sql_db',
          gridX: 10,
          gridY: 3,
          tier: 1,
          label: 'Primary SQL DB',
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
        label: 'Place Cache Between Compute & DB',
        detail:
          'Deploy an In-Memory Cache wired from App Servers and falling back to Primary SQL DB on misses.',
        evaluate: ({ nodes, edges }) => {
          const appToCache = hasEdgeBetweenKinds(nodes, edges, 'app_server', 'cache');
          const cacheToDb = hasEdgeBetweenKinds(nodes, edges, 'cache', 'sql_db');
          const passed = hasKind(nodes, 'cache') && appToCache && cacheToDb;
          return {
            passed,
            currentText: passed
              ? 'Cache-Aside wired'
              : !hasKind(nodes, 'cache')
                ? 'No Cache placed'
                : !appToCache
                  ? 'Wire App -> Cache'
                  : 'Wire Cache -> SQL',
            targetText: 'App -> Cache -> SQL',
          };
        },
      },
      {
        id: 'l3-hit-rate',
        label: 'Cache Hit Rate',
        detail: 'Absorb at least 55.0% of read traffic directly from RAM.',
        evaluate: ({ telemetry }) => ({
          passed: telemetry.cacheHitRatePct >= 55 && telemetry.totalCompleted > 0,
          currentText: fmtPct(telemetry.cacheHitRatePct),
          targetText: '>= 55.0%',
        }),
      },
      {
        id: 'l3-p99',
        label: 'Sub-110ms Hot Path Latency',
        detail: 'Slash p99 latency strictly below 110ms by serving hot reads from cache.',
        evaluate: ({ telemetry }) => ({
          passed:
            telemetry.totalCompleted > 0 &&
            telemetry.p99LatencyMs > 0 &&
            telemetry.p99LatencyMs < 110,
          currentText: telemetry.totalCompleted > 0 ? fmtMs(telemetry.p99LatencyMs) : 'Waiting...',
          targetText: '< 110ms',
        }),
      },
      {
        id: 'l3-avail',
        label: 'Protect Database Availability',
        detail: 'Sustain >= 98.0% availability once the database is shielded from read floods.',
        evaluate: ({ telemetry }) => ({
          passed: telemetry.availabilityPct >= 98 && telemetry.totalCompleted > 0,
          currentText: fmtPct(telemetry.availabilityPct),
          targetText: '>= 98.0%',
        }),
      },
      {
        id: 'l3-budget',
        label: 'Hourly Cost Ceiling',
        detail: 'Keep total hourly spend at or below $120/hr.',
        evaluate: ({ telemetry }) => ({
          passed: telemetry.costPerHour > 0 && telemetry.costPerHour <= 120,
          currentText: `$${Math.round(telemetry.costPerHour)}/hr`,
          targetText: '<= $120/hr',
        }),
      },
    ],
    hints: [
      'Your 4 App Servers already have 560 QPS of compute capacity, so they stay cool—only the Primary SQL DB (130 QPS) is melting under 360 QPS.',
      'Place an In-Memory Cache (750 QPS, 4ms latency) at (8, 3) and connect every App Server to the Cache, plus connect the Cache to the Primary SQL DB.',
      'Select your Cache and upgrade it to Tier 2 (~81% hit rate) so DB load drops below 80% and p99 latency plunges under 90ms (well below the 110ms goal)!',
    ],
    staffProbes: [
      {
        question:
          'A hot cache key expires at the exact second 10,000 users request the homepage, triggering a thundering-herd cache stampede on PostgreSQL. How do you stop it?',
        staffAnswer:
          'Layer three defenses: (1) Request coalescing (singleflight / Memcached leases) so only one concurrent request queries the DB while the other 9,999 wait on the in-flight promise; (2) Randomized TTL jitter (±15%) to prevent synchronized expiry waves; and (3) Probabilistic early recomputation or stale-while-revalidate for top keys.',
        ddiaTag: 'DDIA Ch. 1 · Cache Stampede & Tail Latency',
      },
      {
        question:
          'In Cache-Aside, why can updating the database and then updating (rather than deleting) the cache silently leave stale data forever?',
        staffAnswer:
          'Two concurrent writers (W1 writes V1, W2 writes V2) can commit to the DB as V1 -> V2, yet race into Redis as V2 -> V1—leaving V1 stuck until TTL expiry. Deleting (invalidating) the cache key after the DB commit reduces the race window drastically, and pairing short TTLs or CDC-driven invalidation (Debezium tailing the DB WAL) guarantees eventual convergence.',
        ddiaTag: 'DDIA Ch. 5 & Ch. 11 · Cache Invalidation via CDC',
      },
      {
        question:
          'How do you defend against cache penetration, where attackers query millions of non-existent user IDs that miss Redis every time and slam SQL?',
        staffAnswer:
          'Cache negative results (short-TTL null tombstones like 30–60s) for missing keys, and place a compact Bloom Filter in front of the cache lookup path to reject guaranteed-nonexistent IDs in O(k) RAM operations with zero database round trips.',
        ddiaTag: 'Xu Vol. 1 Ch. 1 · Cache Penetration & Bloom Filters',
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
    title: 'Edge Velocity',
    subtitle: 'Global CDN & Static Media Offload',
    gridCols: 12,
    gridRows: 8,
    budgetPerHour: 115,
    sustainSeconds: 10,
    conceptTitle: 'Edge Static Offloading via Global CDN & Object Storage',
    conceptBrief:
      'Your site now serves 260 QPS of static assets (images, JS bundles, CSS) alongside 210 QPS of dynamic API traffic—470 QPS total, flooding your 2-server origin pool (280 QPS). Split static packets at Anycast DNS directly into an Edge CDN backed by Object Storage so the origin only handles dynamic compute.',
    ddiaReference: 'DDIA Ch. 1 (Edge Caching & Latency) · Xu Vol. 1 Ch. 1 (CDN)',
    interviewRule:
      'Never burn expensive stateless API compute or origin bandwidth serving static bytes—offload immutable assets to an Edge CDN backed by Object Storage as close to users as possible.',
    sqlBoltChecklistTip:
      'Place an Edge CDN and Object Storage along the open top lane (y = 1), then wire Anycast DNS -> Edge CDN -> Object Storage to siphon all 260 static QPS off your origin.',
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
        label: 'Anycast Geo-DNS',
      },
      {
        id: 'l4-lb',
        kind: 'load_balancer',
        gridX: 5,
        gridY: 4,
        tier: 1,
        label: 'Origin L7 LB',
      },
      {
        id: 'l4-app1',
        kind: 'app_server',
        gridX: 7,
        gridY: 3,
        tier: 1,
        label: 'Origin API A',
      },
      {
        id: 'l4-app2',
        kind: 'app_server',
        gridX: 7,
        gridY: 5,
        tier: 1,
        label: 'Origin API B',
      },
      {
        id: 'l4-cache',
        kind: 'cache',
        gridX: 9,
        gridY: 3,
        tier: 1,
        label: 'Redis Cache',
        config: { cacheStrategy: 'cache-aside' },
      },
      {
        id: 'l4-db',
        kind: 'sql_db',
        gridX: 11,
        gridY: 4,
        tier: 1,
        label: 'Primary SQL DB',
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
          label: 'Anycast Geo-DNS',
        },
        {
          id: 'l4-cdn',
          kind: 'cdn',
          gridX: 5,
          gridY: 1,
          tier: 1,
          label: 'Global Edge CDN',
        },
        {
          id: 'l4-obj',
          kind: 'object_storage',
          gridX: 9,
          gridY: 1,
          tier: 1,
          label: 'Static Blob Origin',
        },
        {
          id: 'l4-lb',
          kind: 'load_balancer',
          gridX: 5,
          gridY: 4,
          tier: 1,
          label: 'Origin L7 LB',
        },
        {
          id: 'l4-app1',
          kind: 'app_server',
          gridX: 7,
          gridY: 3,
          tier: 1,
          label: 'Origin API A',
        },
        {
          id: 'l4-app2',
          kind: 'app_server',
          gridX: 7,
          gridY: 5,
          tier: 1,
          label: 'Origin API B',
        },
        {
          id: 'l4-cache',
          kind: 'cache',
          gridX: 9,
          gridY: 3,
          tier: 1,
          label: 'Redis Cache',
          config: { cacheStrategy: 'cache-aside' },
        },
        {
          id: 'l4-db',
          kind: 'sql_db',
          gridX: 11,
          gridY: 4,
          tier: 1,
          label: 'Primary SQL DB',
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
        label: 'Edge CDN Static Route',
        detail: 'Wire an Edge CDN directly from Anycast DNS or Global Internet.',
        evaluate: ({ nodes, edges }) => {
          const wired =
            hasEdgeBetweenKinds(nodes, edges, 'dns', 'cdn') ||
            hasEdgeBetweenKinds(nodes, edges, 'internet', 'cdn');
          const passed = hasKind(nodes, 'cdn') && wired;
          return {
            passed,
            currentText: passed
              ? 'Edge CDN active'
              : hasKind(nodes, 'cdn')
                ? 'Wire DNS/Internet -> CDN'
                : 'No CDN placed',
            targetText: 'DNS/Internet -> CDN',
          };
        },
      },
      {
        id: 'l4-offload',
        label: 'CDN Static Offload',
        detail: 'Serve at least 65.0% of static assets directly from Edge CDN PoPs.',
        evaluate: ({ telemetry }) => ({
          passed: telemetry.cdnOffloadPct >= 65 && telemetry.totalCompleted > 0,
          currentText: fmtPct(telemetry.cdnOffloadPct),
          targetText: '>= 65.0%',
        }),
      },
      {
        id: 'l4-avail',
        label: 'Keep Origin Cool & Available',
        detail: 'Sustain >= 98.0% availability across all 470 QPS of mixed traffic.',
        evaluate: ({ telemetry }) => ({
          passed: telemetry.availabilityPct >= 98 && telemetry.totalCompleted > 0,
          currentText: fmtPct(telemetry.availabilityPct),
          targetText: '>= 98.0%',
        }),
      },
      {
        id: 'l4-p99',
        label: 'Edge-Accelerated Latency',
        detail: 'Hold p99 latency at or below 125ms globally.',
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
        label: 'Edge FinOps Budget',
        detail: 'Stay within the $115/hr hourly budget.',
        evaluate: ({ telemetry }) => ({
          passed: telemetry.costPerHour > 0 && telemetry.costPerHour <= 115,
          currentText: `$${Math.round(telemetry.costPerHour)}/hr`,
          targetText: '<= $115/hr',
        }),
      },
    ],
    hints: [
      'Watch the square cyan static packets (260 QPS) flooding your Load Balancer and App Servers! Those two App Servers only have 280 QPS total, which is plenty for the 210 dynamic QPS once static traffic is offloaded.',
      'Place an Edge CDN at (5, 1) and an Object Storage bucket at (9, 1) to serve static cache misses cheaply.',
      'Wire Anycast Geo-DNS (3, 3) -> Global Edge CDN (5, 1) -> Object Storage (9, 1). Static traffic splits cleanly to the edge (~$75/hr total!).',
    ],
    staffProbes: [
      {
        question:
          'When should you choose a Pull CDN versus a Push CDN, and how do content-hashed filenames eliminate painful cache invalidations?',
        staffAnswer:
          'Pull CDNs lazily fetch from origin on first miss and suit high-churn web apps with long-tail catalogs, whereas Push CDNs pre-populate PoPs proactively for massive known releases (e.g., Netflix Open Connect overnight fills or OS updates). Naming assets with content hashes (app.8f3a1c.js) lets you set Cache-Control: public, max-age=31536000, immutable—eliminating global purge storms completely.',
        ddiaTag: 'Xu Vol. 1 Ch. 1 · Pull vs. Push CDN & Immutable Caching',
      },
      {
        question:
          'Your global CDN has 300 edge PoPs. A newly published 50 MB product image goes viral and all 300 PoPs experience a cold cache miss simultaneously—how do you prevent an origin meltdown?',
        staffAnswer:
          'Enable an Origin Shield (mid-tier regional caching layer) combined with request collapsing at both edge and shield tiers. Instead of 300 edge PoPs issuing 300 concurrent pulls to S3/origin, misses funnel into 1–2 shield PoPs that coalesce concurrent fetches into a single origin request.',
        ddiaTag: 'DDIA Ch. 1 · Origin Shielding & Request Coalescing',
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
    title: 'Read-Heavy Scale',
    subtitle: 'Primary-Replica Topology & Replication Lag',
    gridCols: 12,
    gridRows: 8,
    budgetPerHour: 170,
    sustainSeconds: 12,
    conceptTitle: 'Leader-Follower Replication for Read-Heavy Databases',
    conceptBrief:
      'Traffic has surged to 420 read QPS, 65 write QPS, and 80 static QPS. Even behind a Redis cache, cache-miss reads (~105 QPS) plus 65 writes exceed a single Primary SQL DB (130 QPS). Add async Read Replicas so the leader focuses on writes and streams WAL updates to followers that absorb read-miss load.',
    ddiaReference: 'DDIA Ch. 5 (Leader-Follower Replication & Lag) · Xu Vol. 1 Ch. 1',
    interviewRule:
      'Use Leader-Follower Read Replicas to scale read-heavy databases horizontally—and always call out replication lag plus Read-Your-Writes consistency in interviews.',
    sqlBoltChecklistTip:
      'Keep writes landing on Primary SQL DB, then deploy 2 Read Replicas wired from Cache and replicated from Primary SQL DB to drain the read-miss overload.',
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
        label: 'Anycast DNS',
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
        label: 'Static Origin',
      },
      {
        id: 'l5-lb',
        kind: 'load_balancer',
        gridX: 4,
        gridY: 4,
        tier: 1,
        label: 'L7 Load Balancer',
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
        label: 'Redis Cache',
        config: { cacheStrategy: 'cache-aside' },
      },
      {
        id: 'l5-db',
        kind: 'sql_db',
        gridX: 10,
        gridY: 4,
        tier: 1,
        label: 'Primary SQL DB',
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
          label: 'Anycast DNS',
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
          label: 'Static Origin',
        },
        {
          id: 'l5-lb',
          kind: 'load_balancer',
          gridX: 4,
          gridY: 4,
          tier: 1,
          label: 'L7 Load Balancer',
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
          label: 'Redis Cache',
          config: { cacheStrategy: 'cache-aside' },
        },
        {
          id: 'l5-db',
          kind: 'sql_db',
          gridX: 10,
          gridY: 4,
          tier: 1,
          label: 'Primary SQL DB',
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
        label: 'Deploy Connected Read Replicas',
        detail:
          'Add at least 2 Read Replicas wired downstream from Cache, App Servers, or Primary SQL DB.',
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
        label: 'Eliminate Read-Miss Drops',
        detail: 'Sustain >= 98.0% availability across all 565 QPS.',
        evaluate: ({ telemetry }) => ({
          passed: telemetry.availabilityPct >= 98 && telemetry.totalCompleted > 0,
          currentText: fmtPct(telemetry.availabilityPct),
          targetText: '>= 98.0%',
        }),
      },
      {
        id: 'l5-p99',
        label: 'Fast Read-Replica Latency',
        detail: 'Keep p99 latency at or below 135ms across cached and replica reads.',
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
        label: 'Replication FinOps Cap',
        detail: 'Stay within the $170/hr infrastructure budget.',
        evaluate: ({ telemetry }) => ({
          passed: telemetry.costPerHour > 0 && telemetry.costPerHour <= 170,
          currentText: `$${Math.round(telemetry.costPerHour)}/hr`,
          targetText: '<= $170/hr',
        }),
      },
    ],
    hints: [
      'Your Primary SQL DB (130 QPS) is handling both 65 write QPS and ~105 cache-miss reads. Read Replicas carry 260 QPS each at just 18ms latency!',
      'Place two Read Replicas near the right edge—e.g. at (11, 2) and (11, 6)—to offload cache-miss reads from the primary.',
      'Wire Redis Cache -> Read Replica A & B (to route read misses) AND Primary SQL DB -> Read Replica A & B (representing the async WAL replication stream).',
    ],
    staffProbes: [
      {
        question:
          'A user updates their bio on the Primary SQL DB, refreshes 50ms later, and sees their old bio from an async Read Replica. How do you guarantee Read-Your-Writes consistency (DDIA Ch. 5)?',
        staffAnswer:
          'Route reads of user-editable entities to the leader (or pin the user’s session to the leader for a short window, e.g., 5–10s after a write). At higher scale, return the leader’s commit WAL Log Sequence Number (LSN) in a cookie/header and ensure any replica serving that user’s next read has replayed up to that LSN—falling back to the leader if the replica lags behind.',
        ddiaTag: 'DDIA Ch. 5 · Read-After-Write Consistency',
      },
      {
        question:
          'Why do most internet systems run semi-synchronous or asynchronous replication rather than fully synchronous replication across all Read Replicas?',
        staffAnswer:
          'With fully synchronous replication to every follower, a single slow disk, GC pause, or network blip on ANY replica blocks all writes on the primary—turning horizontal read scaling into an availability liability. Semi-sync (1 synchronous standby for zero-RPO durability + N async read replicas) preserves write availability while still protecting committed transactions.',
        ddiaTag: 'DDIA Ch. 5 · Synchronous vs. Asynchronous Replication',
      },
      {
        question:
          'If a user refreshes twice and hits Replica A (5ms lag) then Replica B (800ms lag), comments appear to jump backward in time. What is this anomaly called and how do you prevent it?',
        staffAnswer:
          'That is a violation of Monotonic Reads (DDIA Ch. 5). Fix it by consistently hashing each user_id to the same Read Replica (sticky replica routing) while that replica stays healthy, or tracking a per-session logical timestamp/LSN watermark so replicas behind the user’s last-seen position are skipped.',
        ddiaTag: 'DDIA Ch. 5 · Monotonic Reads',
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
    title: 'Break the Freight',
    subtitle: 'Multipart Payload Chunking & Async Processing Queues',
    gridCols: 12,
    gridRows: 8,
    budgetPerHour: 175,
    sustainSeconds: 12,
    conceptTitle: 'Multipart Upload Chunking & Decoupled Async Worker Pipelines',
    conceptBrief:
      'Creators are uploading multi-GB videos that enter your city as heavy articulated Freight Trucks (45 QPS) alongside 140 read QPS and 90 static QPS. Routing raw Freight Trucks straight into stateless App Servers jams their worker threads! Divert trucks into an Upload Chunker to split them into parallel streaming chunks, buffer them through a Message Queue, and encode asynchronously via a Media Transcoder into Object Storage & CDN.',
    ddiaReference: 'DDIA Ch. 11 (Stream Processing & Queues) · Xu Vol. 1 Ch. 14 (YouTube)',
    interviewRule:
      'Never proxy giant binary/video uploads synchronously through API servers—split them into resumable multipart chunks, decouple with a durable queue, and process asynchronously in worker pools.',
    sqlBoltChecklistTip:
      'Watch Freight Trucks jam your App Servers! Build the bottom async lane: Load Balancer -> Upload Chunker -> Message Queue -> Media Transcoder -> Object Storage & CDN.',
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
        label: 'Anycast DNS',
      },
      {
        id: 'l6-cdn',
        kind: 'cdn',
        gridX: 4,
        gridY: 1,
        tier: 1,
        label: 'Media Edge CDN',
      },
      {
        id: 'l6-lb',
        kind: 'load_balancer',
        gridX: 4,
        gridY: 3,
        tier: 1,
        label: 'Ingress L7 LB',
      },
      {
        id: 'l6-app1',
        kind: 'app_server',
        gridX: 6,
        gridY: 2,
        tier: 1,
        label: 'Metadata API A',
      },
      {
        id: 'l6-app2',
        kind: 'app_server',
        gridX: 6,
        gridY: 4,
        tier: 1,
        label: 'Metadata API B',
      },
      {
        id: 'l6-cache',
        kind: 'cache',
        gridX: 8,
        gridY: 3,
        tier: 1,
        label: 'Metadata Cache',
        config: { cacheStrategy: 'cache-aside' },
      },
      {
        id: 'l6-db',
        kind: 'sql_db',
        gridX: 10,
        gridY: 3,
        tier: 1,
        label: 'Metadata SQL DB',
        config: { storageEngine: 'b-tree' },
      },
    ],
    starterEdges: [
      { from: 'l6-net', to: 'l6-dns' },
      { from: 'l6-dns', to: 'l6-cdn' },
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
          label: 'Anycast DNS',
        },
        {
          id: 'l6-cdn',
          kind: 'cdn',
          gridX: 4,
          gridY: 1,
          tier: 1,
          label: 'Media Edge CDN',
        },
        {
          id: 'l6-obj',
          kind: 'object_storage',
          gridX: 10,
          gridY: 1,
          tier: 1,
          label: 'Static Media Origin',
        },
        {
          id: 'l6-lb',
          kind: 'load_balancer',
          gridX: 4,
          gridY: 3,
          tier: 1,
          label: 'Ingress L7 LB',
        },
        {
          id: 'l6-app1',
          kind: 'app_server',
          gridX: 6,
          gridY: 2,
          tier: 1,
          label: 'Metadata API A',
        },
        {
          id: 'l6-app2',
          kind: 'app_server',
          gridX: 6,
          gridY: 4,
          tier: 1,
          label: 'Metadata API B',
        },
        {
          id: 'l6-cache',
          kind: 'cache',
          gridX: 8,
          gridY: 3,
          tier: 1,
          label: 'Metadata Cache',
          config: { cacheStrategy: 'cache-aside' },
        },
        {
          id: 'l6-db',
          kind: 'sql_db',
          gridX: 10,
          gridY: 3,
          tier: 1,
          label: 'Metadata SQL DB',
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
          label: 'Transcode Queue',
        },
        {
          id: 'l6-trans',
          kind: 'transcoder',
          gridX: 9,
          gridY: 6,
          tier: 1,
          label: 'Media Transcoder',
        },
        {
          id: 'l6-blob',
          kind: 'object_storage',
          gridX: 11,
          gridY: 6,
          tier: 1,
          label: 'Encoded Media Vault',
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
        label: 'Async Chunking & Queue Pipeline',
        detail:
          'Wire Upload Chunker -> Message Queue -> Media Transcoder (or Object Storage) to decouple heavy uploads.',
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
              ? 'Async pipeline wired'
              : !hasKind(nodes, 'chunker')
                ? 'No Upload Chunker'
                : !chunkToQueue
                  ? 'Wire Chunker -> Queue'
                  : 'Wire Queue -> Transcoder/Blob',
            targetText: 'Chunker -> Queue -> Worker',
          };
        },
      },
      {
        id: 'l6-chunked-pct',
        label: 'Freight Trucks Chunked',
        detail: 'Successfully split at least 80.0% of arriving Freight Trucks into parallel chunks.',
        evaluate: ({ telemetry }) => ({
          passed: telemetry.chunkedFreightPct >= 80 && telemetry.totalCompleted > 0,
          currentText: fmtPct(telemetry.chunkedFreightPct),
          targetText: '>= 80.0%',
        }),
      },
      {
        id: 'l6-avail',
        label: 'Zero Upload & Read Jams',
        detail: 'Sustain >= 97.5% overall availability once Freight Trucks bypass App Servers.',
        evaluate: ({ telemetry }) => ({
          passed: telemetry.availabilityPct >= 97.5 && telemetry.totalCompleted > 0,
          currentText: fmtPct(telemetry.availabilityPct),
          targetText: '>= 97.5%',
        }),
      },
      {
        id: 'l6-p99',
        label: 'Keep End-to-End p99 Bounded',
        detail: 'Maintain p99 latency at or below 190ms across metadata reads and chunk ingestion.',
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
        label: 'Media Pipeline FinOps Cap',
        detail: 'Stay within the $175/hr infrastructure budget.',
        evaluate: ({ telemetry }) => ({
          passed: telemetry.costPerHour > 0 && telemetry.costPerHour <= 175,
          currentText: `$${Math.round(telemetry.costPerHour)}/hr`,
          targetText: '<= $175/hr',
        }),
      },
    ],
    hints: [
      'App Servers cannot handle giant articulated Freight Trucks—they jam immediately. Notice how Load Balancer can route reads to App Servers while diverting Freight Trucks to an Upload Chunker!',
      'Along the bottom row (y = 6), place an Upload Chunker (5, 6), a Message Queue (7, 6), a Media Transcoder (9, 6), and an Object Storage vault (11, 6).',
      'Wire Ingress L7 LB -> Upload Chunker -> Message Queue -> Media Transcoder -> Object Storage (and optionally Media Transcoder -> Edge CDN for warm playback).',
    ],
    staffProbes: [
      {
        question:
          'Why do production upload pipelines issue direct-to-Object-Storage presigned URLs for multipart chunks instead of uploading bytes through the API Gateway?',
        staffAnswer:
          'Proxying 4 GB videos through API Gateways and App Servers doubles network bandwidth charges, pins socket memory for minutes, and hits strict gateway payload limits (e.g., AWS API Gateway’s 10 MB cap). With presigned multipart URLs, clients upload 16–64 MB chunks directly to S3/GCS in parallel with per-part MD5/SHA-256 checksums and resume only failed chunks on mobile drops.',
        ddiaTag: 'Xu Vol. 1 Ch. 14 · Presigned Resumable Multipart Uploads',
      },
      {
        question:
          'What happens if a Media Transcoder worker crashes after encoding 80% of a chunk message pulled from the queue, and how do you guarantee idempotent processing?',
        staffAnswer:
          'Message queues provide at-least-once delivery via visibility timeouts (SQS) or consumer-group offsets (Kafka): if the worker dies before acknowledging, another worker re-receives the chunk. Make transcoding idempotent by writing encoded outputs to content-addressed deterministic blob keys (e.g., s3://bucket/{videoId}/{chunkIdx}_{profile}.ts) and recording completion in an idempotent state table.',
        ddiaTag: 'DDIA Ch. 11 · At-Least-Once Delivery & Idempotency',
      },
      {
        question:
          'How does a Message Queue act as a load-leveling shock absorber when a creator festival triggers a 10x burst in video uploads?',
        staffAnswer:
          'Encoding is CPU/GPU-intensive and slow to autoscale compared to ingress bandwidth. A durable partitioned queue decouples ingestion rate from transcode rate: uploads return HTTP 202 Accepted immediately while backlog depth smoothly drives KEDA/ASG worker scaling without dropping creator bytes or starving live metadata APIs.',
        ddiaTag: 'DDIA Ch. 11 · Decoupling Producers & Consumers',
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
    title: 'Shield the Perimeter',
    subtitle: 'API Gateway, Token-Bucket Rate Limiting & WAF',
    gridCols: 12,
    gridRows: 8,
    budgetPerHour: 155,
    sustainSeconds: 12,
    conceptTitle: 'Edge Rate Limiting, WAF Filtering & Blast-Radius Isolation',
    conceptBrief:
      'A crimson 160 QPS DDoS attack wave is hammering your exposed Load Balancer alongside 220 read QPS, 60 write QPS, and 100 static QPS—saturating your compute tier and leaking malicious requests into backend services. Deploy an API Gateway & WAF at the ingress perimeter to terminate abusive traffic before it ever reaches your Load Balancer or App Servers.',
    ddiaReference: 'DDIA Ch. 1 & Ch. 8 (Backpressure & Overload) · Xu Vol. 1 Ch. 4 (Rate Limiter)',
    interviewRule:
      'Shed abusive and over-quota traffic as close to the network edge as possible—every malicious packet dropped at the API Gateway saves CPU, connection pool slots, and DB IOPS downstream.',
    sqlBoltChecklistTip:
      'Break the exposed DNS -> Load Balancer edge (press X), drop an API Gateway & WAF in front of the Load Balancer, and wire DNS -> Gateway -> Load Balancer.',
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
        label: 'Global Internet + Botnet',
      },
      {
        id: 'l7-dns',
        kind: 'dns',
        gridX: 2,
        gridY: 4,
        tier: 1,
        label: 'Anycast DNS',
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
        label: 'Static Origin',
      },
      {
        id: 'l7-lb',
        kind: 'load_balancer',
        gridX: 6,
        gridY: 4,
        tier: 1,
        label: 'Exposed L7 LB',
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
        label: 'Redis Cache',
        config: { cacheStrategy: 'cache-aside' },
      },
      {
        id: 'l7-db',
        kind: 'sql_db',
        gridX: 11,
        gridY: 5,
        tier: 1,
        label: 'Primary SQL DB',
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
          label: 'Global Internet + Botnet',
        },
        {
          id: 'l7-dns',
          kind: 'dns',
          gridX: 2,
          gridY: 4,
          tier: 1,
          label: 'Anycast DNS',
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
          label: 'Static Origin',
        },
        {
          id: 'l7-gw',
          kind: 'gateway',
          gridX: 4,
          gridY: 4,
          tier: 1,
          label: 'API Gateway & WAF',
          config: { rateLimitRps: 750 },
        },
        {
          id: 'l7-lb',
          kind: 'load_balancer',
          gridX: 6,
          gridY: 4,
          tier: 1,
          label: 'Protected L7 LB',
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
          label: 'Redis Cache',
          config: { cacheStrategy: 'cache-aside' },
        },
        {
          id: 'l7-db',
          kind: 'sql_db',
          gridX: 11,
          gridY: 5,
          tier: 1,
          label: 'Primary SQL DB',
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
        label: 'Perimeter API Gateway & WAF',
        detail:
          'Place an API Gateway & WAF upstream of your Load Balancer or App Servers so attacks hit the shield first.',
        evaluate: ({ nodes, edges }) => {
          const upstream =
            hasEdgeBetweenKinds(nodes, edges, 'gateway', 'load_balancer') ||
            hasEdgeBetweenKinds(nodes, edges, 'gateway', 'app_server');
          const passed = hasKind(nodes, 'gateway') && upstream;
          return {
            passed,
            currentText: passed
              ? 'WAF perimeter active'
              : hasKind(nodes, 'gateway')
                ? 'Wire Gateway -> LB/App'
                : 'No API Gateway',
            targetText: 'Gateway -> LB/App',
          };
        },
      },
      {
        id: 'l7-block-rate',
        label: 'Block DDoS Attack Flood',
        detail: 'Intercept and drop at least 85.0% of crimson attack traffic at the edge.',
        evaluate: ({ nodes, telemetry }) => {
          const totalBlocked = nodes.reduce((sum, node) => sum + node.blockedCount, 0);
          const leaked = telemetry.totalAttacksLeaked;
          const blockPct =
            totalBlocked + leaked > 0
              ? (totalBlocked / (totalBlocked + leaked)) * 100
              : Math.min(100, (telemetry.blockedAttackQps / 160) * 100);
          const hasActivity = totalBlocked > 0 || telemetry.blockedAttackQps > 0;
          return {
            passed: hasActivity && blockPct >= 85,
            currentText: hasActivity ? fmtPct(blockPct) : '0.0% blocked',
            targetText: '>= 85.0% blocked',
          };
        },
      },
      {
        id: 'l7-avail',
        label: 'Protect Legitimate Availability',
        detail: 'Sustain >= 98.0% availability for legitimate user traffic during the attack.',
        evaluate: ({ telemetry }) => ({
          passed: telemetry.availabilityPct >= 98 && telemetry.totalCompleted > 0,
          currentText: fmtPct(telemetry.availabilityPct),
          targetText: '>= 98.0%',
        }),
      },
      {
        id: 'l7-p99',
        label: 'Keep Legitimate Latency Clean',
        detail: 'Hold p99 latency at or below 145ms despite the active flood.',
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
        label: 'Security FinOps Budget',
        detail: 'Keep total infrastructure spend within $155/hr.',
        evaluate: ({ telemetry }) => ({
          passed: telemetry.costPerHour > 0 && telemetry.costPerHour <= 155,
          currentText: `$${Math.round(telemetry.costPerHour)}/hr`,
          targetText: '<= $155/hr',
        }),
      },
    ],
    hints: [
      'Your 3 App Servers (420 QPS total) easily handle the 280 legitimate dynamic QPS, but the 160 QPS crimson attack flood pushes load past capacity and leaks directly into compute.',
      'Press X to delete the direct Anycast DNS -> Exposed L7 LB edge so attacks cannot bypass your perimeter shield.',
      'Place an API Gateway & WAF at (4, 4) (900 QPS capacity, just $8/hr!) and wire Anycast DNS -> API Gateway & WAF -> Protected L7 LB.',
    ],
    staffProbes: [
      {
        question:
          'Compare Token Bucket, Leaky Bucket, and Sliding Window Counter rate-limiting algorithms. Which should you pick for a public REST API?',
        staffAnswer:
          'Token Bucket permits short legitimate traffic bursts (up to bucket capacity) while enforcing a long-term average refill rate, using just two numbers (tokens, last_refill_ts) per key—making it the industry default (AWS, Stripe, Envoy). Leaky Bucket smooths egress to a strict constant drip (great for protecting fragile downstream sinks), while Sliding Window Counter approximates rolling windows cheaply without storing per-request timestamps.',
        ddiaTag: 'Xu Vol. 1 Ch. 4 · Rate Limiter Algorithms',
      },
      {
        question:
          'In a distributed fleet of 50 API Gateway nodes sharing a Redis-backed rate limiter, how do you prevent race conditions and keep Redis from becoming a single latency bottleneck?',
        staffAnswer:
          'Execute read-check-decrement atomically inside Redis via a single Lua script (avoiding GET/SET TOCTOU races). To eliminate per-request Redis RTT at massive scale, allocate local micro-quotas to each gateway node (e.g., sync batches of 50 tokens every 200ms) or use sticky consistent-hashed gateway routing—trading tiny burst overshoot for sub-millisecond edge checks and fail-open resilience.',
        ddiaTag: 'DDIA Ch. 8 & Xu Vol. 1 Ch. 4 · Distributed Rate Limiting',
      },
      {
        question:
          'How do you distinguish volumetric L3/L4 SYN floods from stealthy L7 application-layer DDoS attacks that mimic real HTTP requests?',
        staffAnswer:
          'L3/L4 floods are absorbed at the network edge via BGP Anycast scrubbing centers and SYN cookies before TCP handshakes reach your VPC. L7 floods require an edge WAF + API Gateway inspecting TLS/JA3 fingerprints, per-IP/ASN token buckets, behavioral bot scores, and adaptive concurrency load-shedding returning fast HTTP 429 + Retry-After headers before compute or DB pools exhaust.',
        ddiaTag: 'DDIA Ch. 8 · Defense-in-Depth & Load Shedding',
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
    title: 'Shard the Monolith',
    subtitle: 'Consistent Hashing & Horizontal Database Partitioning',
    gridCols: 12,
    gridRows: 8,
    budgetPerHour: 195,
    sustainSeconds: 12,
    conceptTitle: 'Horizontal Write Partitioning via Consistent Hashing & LSM-Trees',
    conceptBrief:
      'Write traffic has exploded to 260 write QPS alongside 260 read QPS and 60 static QPS. Neither Redis nor Read Replicas can rescue a single Primary SQL DB (130 QPS ceiling) when every write must still hit one leader! Partition your dataset across a horizontally Sharded NoSQL DB using consistent hashing and LSM-tree storage to absorb massive concurrent write throughput.',
    ddiaReference: 'DDIA Ch. 6 (Partitioning) & Ch. 3 (LSM-Trees) · Xu Vol. 1 Ch. 5',
    interviewRule:
      'Caching and Read Replicas scale reads, never writes. Once write QPS breaches a single primary’s IOPS ceiling, horizontally shard by a high-cardinality partition key using consistent hashing.',
    sqlBoltChecklistTip:
      'Watch the Primary SQL DB melt under 260 write QPS while the Read Replica sits idle! Replace the monolithic SQL tier with Sharded NoSQL DB wired behind your App Servers and Cache.',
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
        label: 'Write-Heavy Global Traffic',
      },
      {
        id: 'l8-dns',
        kind: 'dns',
        gridX: 2,
        gridY: 4,
        tier: 1,
        label: 'Anycast DNS',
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
        label: 'Static Origin',
      },
      {
        id: 'l8-lb',
        kind: 'load_balancer',
        gridX: 4,
        gridY: 4,
        tier: 1,
        label: 'L7 Load Balancer',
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
        label: 'Redis Cache',
        config: { cacheStrategy: 'cache-aside' },
      },
      {
        id: 'l8-db',
        kind: 'sql_db',
        gridX: 11,
        gridY: 3,
        tier: 1,
        label: 'Saturated Monolith DB',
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
          label: 'Write-Heavy Global Traffic',
        },
        {
          id: 'l8-dns',
          kind: 'dns',
          gridX: 2,
          gridY: 4,
          tier: 1,
          label: 'Anycast DNS',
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
          label: 'Static Origin',
        },
        {
          id: 'l8-lb',
          kind: 'load_balancer',
          gridX: 4,
          gridY: 4,
          tier: 1,
          label: 'L7 Load Balancer',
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
          label: 'Redis Cache',
          config: { cacheStrategy: 'cache-aside' },
        },
        {
          id: 'l8-shard1',
          kind: 'sharded_db',
          gridX: 11,
          gridY: 2,
          tier: 1,
          label: 'Shard Ring A (Hash 0–50%)',
          config: { shardCount: 4, storageEngine: 'lsm-tree' },
        },
        {
          id: 'l8-shard2',
          kind: 'sharded_db',
          gridX: 11,
          gridY: 6,
          tier: 1,
          label: 'Shard Ring B (Hash 50–100%)',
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
        label: 'Deploy Horizontally Sharded Storage',
        detail:
          'Wire at least 1 Sharded NoSQL DB downstream of your App Servers and Cache to absorb the write storm.',
        evaluate: ({ nodes, edges }) => {
          const wired =
            hasEdgeBetweenKinds(nodes, edges, 'app_server', 'sharded_db') ||
            hasEdgeBetweenKinds(nodes, edges, 'cache', 'sharded_db');
          const passed = hasKind(nodes, 'sharded_db') && wired;
          return {
            passed,
            currentText: passed
              ? `${countKind(nodes, 'sharded_db')} shard ring(s) live`
              : hasKind(nodes, 'sharded_db')
                ? 'Wire App/Cache -> Sharded DB'
                : 'No Sharded DB',
            targetText: 'App/Cache -> Sharded DB',
          };
        },
      },
      {
        id: 'l8-cache-active',
        label: 'Keep Read Cache Active',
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
        label: 'Absorb the 260 Write QPS Storm',
        detail: 'Sustain >= 98.0% availability across all 580 QPS.',
        evaluate: ({ telemetry }) => ({
          passed: telemetry.availabilityPct >= 98 && telemetry.totalCompleted > 0,
          currentText: fmtPct(telemetry.availabilityPct),
          targetText: '>= 98.0%',
        }),
      },
      {
        id: 'l8-p99',
        label: 'Low-Latency Partitioned Writes',
        detail: 'Hold p99 latency at or below 140ms across cached reads and sharded writes.',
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
        label: 'Sharded Storage FinOps Cap',
        detail: 'Stay within the $195/hr budget.',
        evaluate: ({ telemetry }) => ({
          passed: telemetry.costPerHour > 0 && telemetry.costPerHour <= 195,
          currentText: `$${Math.round(telemetry.costPerHour)}/hr`,
          targetText: '<= $195/hr',
        }),
      },
    ],
    hints: [
      '260 write QPS is 2x the maximum capacity of a single Primary SQL DB (130 QPS), and Read Replicas cannot process writes at all.',
      'Delete the saturated Primary SQL DB and idle Read Replica (press X), then place one or two Sharded NoSQL DB nodes (650 QPS capacity each!) at (11, 2) and (11, 6).',
      'Wire your App Servers to BOTH Redis Cache (for reads) and your Sharded NoSQL DBs (for writes), and wire Redis Cache -> Sharded NoSQL DBs for cache misses.',
    ],
    staffProbes: [
      {
        question:
          'Why does naive modulo sharding (hash(key) % N) cause catastrophic data storms when scaling from N to N+1 nodes, and how does Consistent Hashing with Virtual Nodes fix it?',
        staffAnswer:
          'With hash(key) % N, changing N remaps nearly 100% of keys simultaneously—triggering massive cross-network migration and cold-cache avalanches. Consistent hashing maps nodes and keys onto a 0..2^32-1 ring so adding a node moves only ~K/N keys from its immediate clockwise neighbor; assigning 100–200 virtual nodes (vnodes) per physical server eliminates skewed ring gaps and lets heterogeneous hardware take proportional slices.',
        ddiaTag: 'DDIA Ch. 6 & Xu Vol. 1 Ch. 5 · Consistent Hashing & Vnodes',
      },
      {
        question:
          'Why do write-heavy sharded stores (Cassandra, RocksDB, DynamoDB) favor LSM-Trees over B-Trees, and what is the trade-off?',
        staffAnswer:
          'B-Trees incur random in-place disk seeks and write amplification from full-page rewrites during heavy random inserts. LSM-Trees append mutations sequentially into an in-memory MemTable (+ WAL) and flush sorted immutable SSTables to disk—turning random writes into sequential I/O. The trade-off is higher read amplification (mitigated via Bloom filters) and background compaction I/O spikes that can bump p99 tail latency.',
        ddiaTag: 'DDIA Ch. 3 · LSM-Trees vs. B-Trees',
      },
      {
        question:
          'You shard an e-commerce orders table by user_id, and now Product wants to query all orders by merchant_id across shards. How do you design secondary indexes at scale?',
        staffAnswer:
          'Choose between local secondary indexes (document-partitioned—fast local writes, but merchant queries require scatter-gather across all shards, amplifying p99 tail latency) or global secondary indexes (term-partitioned—fast single-shard reads, but updated asynchronously to avoid slow cross-shard 2PC locks). Most Staff architectures maintain an async CDC-projected global read table partitioned by merchant_id.',
        ddiaTag: 'DDIA Ch. 6 · Partitioning & Secondary Indexes',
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
    title: 'Chaos & Self-Healing',
    subtitle: 'Active-Active Failover, Auto-Repair & Zero SPOF',
    gridCols: 12,
    gridRows: 8,
    budgetPerHour: 255,
    sustainSeconds: 12,
    conceptTitle: 'N+1 Redundancy, Zero-SPOF Topology & Automated Self-Healing',
    conceptBrief:
      'Welcome to live Chaos Engineering! Every 18 seconds, Chaos Monkey injects a Node Crash or Region Brownout while 240 read, 90 write, 120 static, and 50 attack QPS pound your city. Eliminate every Single Point of Failure with N+1 redundancy across DNS, WAF, CDN, Load Balancers, Compute, Cache, and Replicated Storage—and deploy an Observability & Auto-Healer Monitor so crashed nodes self-repair automatically.',
    ddiaReference: 'DDIA Ch. 1 (Reliability & Faults) & Ch. 8 (Distributed Troubles)',
    interviewRule:
      'Hardware and regions WILL fail in production; design every critical tier for N+1 active failover with zero SPOFs and automate detection + recovery to drive MTTR toward seconds.',
    sqlBoltChecklistTip:
      'First deploy an Observability & Auto-Healer Monitor, then double up every single-instance tier (DNS, Gateway, CDN, Object Storage, LB, Cache, DB, Replica) and add a 4th App Server so no single crash drops traffic.',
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
      intervalSec: 18,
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
        label: 'Anycast DNS A',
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
        label: 'Static Origin A',
      },
      {
        id: 'l9-gw1',
        kind: 'gateway',
        gridX: 4,
        gridY: 2,
        tier: 1,
        label: 'WAF Gateway A',
        config: { rateLimitRps: 700 },
      },
      {
        id: 'l9-lb1',
        kind: 'load_balancer',
        gridX: 6,
        gridY: 2,
        tier: 1,
        label: 'L7 LB A',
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
        label: 'Redis Cache A',
        config: { cacheStrategy: 'cache-aside' },
      },
      {
        id: 'l9-db1',
        kind: 'sql_db',
        gridX: 11,
        gridY: 3,
        tier: 1,
        label: 'Primary SQL A',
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
          label: 'SRE Telemetry & Auto-Healer',
        },
        {
          id: 'l9-dns1',
          kind: 'dns',
          gridX: 2,
          gridY: 2,
          tier: 1,
          label: 'Anycast DNS A',
        },
        {
          id: 'l9-dns2',
          kind: 'dns',
          gridX: 2,
          gridY: 6,
          tier: 1,
          label: 'Anycast DNS B',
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
          label: 'Static Origin A',
        },
        {
          id: 'l9-obj2',
          kind: 'object_storage',
          gridX: 10,
          gridY: 0,
          tier: 1,
          label: 'Static Origin B',
        },
        {
          id: 'l9-gw1',
          kind: 'gateway',
          gridX: 4,
          gridY: 2,
          tier: 1,
          label: 'WAF Gateway A',
          config: { rateLimitRps: 700 },
        },
        {
          id: 'l9-gw2',
          kind: 'gateway',
          gridX: 4,
          gridY: 6,
          tier: 1,
          label: 'WAF Gateway B',
          config: { rateLimitRps: 700 },
        },
        {
          id: 'l9-lb1',
          kind: 'load_balancer',
          gridX: 6,
          gridY: 2,
          tier: 1,
          label: 'L7 LB A',
        },
        {
          id: 'l9-lb2',
          kind: 'load_balancer',
          gridX: 6,
          gridY: 6,
          tier: 1,
          label: 'L7 LB B',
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
          label: 'Redis Cache A',
          config: { cacheStrategy: 'cache-aside' },
        },
        {
          id: 'l9-cache2',
          kind: 'cache',
          gridX: 10,
          gridY: 6,
          tier: 1,
          label: 'Redis Cache B',
          config: { cacheStrategy: 'cache-aside' },
        },
        {
          id: 'l9-db1',
          kind: 'sql_db',
          gridX: 11,
          gridY: 3,
          tier: 1,
          label: 'Primary SQL A',
          config: { storageEngine: 'b-tree', replicationMode: 'sync' },
        },
        {
          id: 'l9-db2',
          kind: 'sql_db',
          gridX: 11,
          gridY: 5,
          tier: 1,
          label: 'Standby Failover SQL B',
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
        label: 'Deploy Auto-Healer & Observability',
        detail:
          'Place an Observability & Repair Monitor to detect node crashes and self-heal degraded infrastructure.',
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
        label: 'Zero-SPOF Redundant Architecture',
        detail:
          'Build redundant DNS, Load Balancers, >= 3 App Servers, and Read Replicas with 0 Single Points of Failure.',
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
              ? 'Missing redundant tier'
              : spofs === 0
                ? '0 SPOFs'
                : `${spofs} SPOF(s)`,
            targetText: '0 SPOFs + N+1 tiers',
          };
        },
      },
      {
        id: 'l9-chaos',
        label: 'Weather Live Chaos Monkey',
        detail: 'Survive at least 1 active Chaos Monkey Node Crash or Region Brownout.',
        evaluate: ({ nodes, chaosSurvivedCount }) => ({
          passed: hasKind(nodes, 'monitor') && chaosSurvivedCount >= 1,
          currentText: `${chaosSurvivedCount} survived`,
          targetText: '>= 1 chaos event',
        }),
      },
      {
        id: 'l9-avail',
        label: 'High Availability Through Chaos',
        detail: 'Sustain >= 98.5% availability even while Chaos Monkey terminates nodes.',
        evaluate: ({ telemetry }) => ({
          passed: telemetry.availabilityPct >= 98.5 && telemetry.totalCompleted > 0,
          currentText: fmtPct(telemetry.availabilityPct),
          targetText: '>= 98.5%',
        }),
      },
      {
        id: 'l9-budget',
        label: 'Resilience FinOps Cap',
        detail: 'Keep total active-active infrastructure spend within $255/hr.',
        evaluate: ({ telemetry }) => ({
          passed: telemetry.costPerHour > 0 && telemetry.costPerHour <= 255,
          currentText: `$${Math.round(telemetry.costPerHour)}/hr`,
          targetText: '<= $255/hr',
        }),
      },
    ],
    hints: [
      'Check the amber SPOF indicator in the top Telemetry Bar! Any single-instance tier along your traffic path will halt traffic when Chaos Monkey triggers a Node Crash.',
      'First place an Observability & Repair Monitor at (1, 0) so crashed nodes automatically begin self-healing. Then add a 4th App Server so 3 survivors (420 QPS) still cover all 330 dynamic QPS.',
      'Mirror the lower half of the map (y = 5..7) with a second DNS, WAF Gateway, Load Balancer, Redis Cache, Failover SQL DB, and Read Replica—and cross-wire adjacent tiers (N+1) so traffic seamlessly routes around any crash!',
    ],
    staffProbes: [
      {
        question:
          'When a Primary SQL DB crashes and you automatically promote a Read Replica to become the new leader, how do you avoid a catastrophic Split-Brain where two leaders accept conflicting writes?',
        staffAnswer:
          'Never rely solely on heartbeat timeouts—a long GC pause or asymmetric network partition can make a live leader appear dead. Use consensus-backed leader leases (Raft/Paxos via etcd/ZooKeeper) paired with fencing tokens (monotonically increasing epoch numbers checked by the storage layer) or STONITH power/network fencing so an old leader’s stale writes are unconditionally rejected.',
        ddiaTag: 'DDIA Ch. 8 & Ch. 9 · Fencing Tokens & Split-Brain Prevention',
      },
      {
        question:
          'During a partial region brownout, why can naive client retries turn a minor 10% degradation into a 100% cascading outage?',
        staffAnswer:
          'Retries amplify load multiplicatively across microservice hops (3 retries across 3 tiers = 27x request amplification), keeping an already-overloaded tier pinned in a retry death spiral. Prevent metastable failures with exponential backoff + full jitter, strict per-client retry budgets (e.g., cap retries at <= 10% of active requests), and circuit breakers that fail fast.',
        ddiaTag: 'DDIA Ch. 8 · Retry Storms & Circuit Breakers',
      },
      {
        question:
          'Availability is defined as MTBF / (MTBF + MTTR). Why do modern SRE teams invest more heavily in slashing MTTR via observability and auto-remediation than trying to make individual servers never fail?',
        staffAnswer:
          'Commodity cloud VMs, disks, and fiber links fail continuously at scale—pushing hardware MTBF from 99.9% to 99.999% costs exponentially more and still cannot stop bad deploys. Automated health probes, fast canary rollbacks, N+1 failover, and self-healing controllers drop MTTR from 45 minutes to seconds, unlocking four-to-five nines availability out of fallible components.',
        ddiaTag: 'DDIA Ch. 1 · Reliability, Fault Tolerance & MTTR',
      },
    ],
  },
];
