# FLOWY (STRATA) — System Design City Builder

> A Factorio-inspired, ARC Raiders–styled interactive system design game to prepare from Beginner to Staff-level engineering interviews.

![Flowy Live Gameplay Demo](docs/media/flowy-demo.gif)

**[Watch Full HD Demo Video (MP4)](docs/media/flowy-linkedin-hd.mp4)**

---

**FLOWY (STRATA)** turns distributed-systems theory into a live, tactile topology on a top-down 2D orthogonal X/Y industrial blueprint grid. Styled with matte composite plating and crisp retro-industrial telemetry instead of static whiteboard boxes, it lets you wire live traffic graphs, spot congestion instantly via Green/Yellow/Red bottleneck conveyor arrows, watch packets and multi-crate freight payloads flow across conduits, survive injected production faults, and tune consistency, latency, and cost in real time.

Grounded in:
- ***Designing Data-Intensive Applications*** (Martin Kleppmann) — reliability, scalability, maintainability, replication, partitioning, storage engines, and stream processing.
- ***System Design Interview — An Insider's Guide, Vol. 1 & 2*** (Alex Xu) — canonical architectures, back-of-the-envelope capacity planning, and Staff-level trade-offs.
- **SQLBolt's hands-on progressive pedagogy** — concise concept briefs, live interactive objectives, steady-state SLO verification, and targeted Staff interview probes before advancing.

---

## Campaign Showcase

### 1. Act I (Beginner) — Load Balancing & Bottleneck Conveyors
> **Act I Beginner:** 2D Factorio X/Y grid with Red/Yellow/Green bottleneck arrows & inline L4 Network vs. L7 Application Load Balancer dropdown.

![Act I Beginner — L4 vs L7 Load Balancer](docs/screenshots/01-act1-load-balancer-l4-vs-l7.png)

### 2. Act I (Mid-Level) — Read-Heavy Scale & Engineering Guardrails
> **Act I Mid-Level:** Read-Heavy Scale on Vercel + Supabase & Real-World Engineering Cap Guardrail (Max 8 Read Replicas).

![Act I Mid-Level — Read Replicas Engineering Cap](docs/screenshots/02-act1-read-replicas-cap.png)

### 3. Act II (Scale) — Articulated 4K Freight Chunking Pipeline
> **Act II Scale:** Articulated 4K Freight Trucks splitting into `4x CHUNK` parallel streams through Chunker → Queue → Transcoder.

![Act II Scale — Freight Truck Chunker Pipeline](docs/screenshots/03-act2-freight-chunker.png)

### 4. Act III (Staff Boss) — Build YouTube on AWS
> **Act III Staff Boss:** Build YouTube on AWS + Live DDIA Reliability/Availability/Scalability Triangle Radar.

![Act III Staff Boss — Build YouTube on AWS](docs/screenshots/04-act3-boss-youtube-aws.png)

### 5. Act III (Staff Boss) — Build Meta / Facebook News Feed on GCP
> **Act III Staff Boss:** Build Meta / Facebook News Feed on GCP + Celebrity Hot-Key Shield & Staff Q&A Interview Probes.

![Act III Staff Boss — Build Meta News Feed on GCP](docs/screenshots/05-act3-boss-meta-gcp.png)

---

## Core Features

### Orthogonal Blueprint Grid & Bottleneck Conveyors
Built on a flat, top-down **2D orthogonal X/Y Factorio-style industrial blueprint grid** with an **ARC Raiders matte cassette-futurism aesthetic**—high-contrast matte surfaces, stencil markings, and crisp industrial instrumentation without neon glare. Conduits render as directional **conveyor arrows** that shift color with live link saturation:
- **Green** — healthy flow with headroom
- **Yellow** — elevated load and emerging queue pressure
- **Red** — saturated bottleneck, backpressure, or dropped traffic

### 14-Mission Beginner-to-Staff Campaign (+ Sandbox)
Progress from a single web server to multi-region distributed architectures across three structured acts and an unrestricted sandbox:

| Act | Tier | Focus |
| :--- | :--- | :--- |
| **Act I — Foundations** | Beginner → Mid-Level | Request lifecycle, DNS & edge routing, inline **L4 Network vs. L7 Application Load Balancing**, caching strategies (`cache-aside`, `write-through`, `read-through`), CDN static offload, read-heavy scaling with real-world replica guardrails (max 8 read replicas), and eliminating single points of failure. |
| **Act II — Scale & Resilience** | Mid-Level → Senior | Horizontal load balancing, read replicas & replication lag, database sharding, B-Tree vs. LSM-Tree storage paths, physical freight chunking, async queues, backpressure, and gateway rate limiting against DDoS waves. |
| **Act III — Big Tech Bosses** | Staff | Full-stack production gauntlets under mixed traffic, automated chaos, and **Staff Q&A Interview Probes**: **Build YouTube** (freight chunking, transcoding, object storage, CDN), **Build Meta News Feed** (celebrity hot-key shields & fan-out workers), **Build WhatsApp** (stateful WebSocket gateways & low-latency realtime messaging), **Build Stripe** (strict ACID `CP` payment pipelines with zero dropped txns), and **Build Netflix** (high-availability edge offload & brownout survival). |
| **Sandbox** | Open | Full 18-node catalog unlocked with custom live traffic-mix controls (`read`, `write`, `static`, `freight_truck`, `realtime`, `celebrity`, `payment`, `attack`). |

### Physical Payload Chunking
Heavy media and 4K video uploads enter the city as **articulated freight trucks** carrying multi-crate payloads (`4 MB+`). Routing raw freight trucks directly into standard compute or storage nodes causes head-of-line blocking and pipeline jams. Placing a **Chunker** node physically breaks each arriving truck into `4x CHUNK` parallel streaming packets that fan cleanly through **Message Queues**, **Transcoders**, and **Object Storage**.

### DDIA Triangle & PACELC Telemetry
Every simulation tick evaluates your live topology against production-grade observability metrics:
- **DDIA Pillar Triangle Radar**: Live 0–100 scoring across **Reliability**, **Availability**, and **Scalability** (plus Maintainability and overall `S`–`F` grade).
- **PACELC & Consistency Posture**: Live posture detection (`CP (Strong ACID)`, `AP (Eventual)`, `Hybrid (ACID + Edge)`, or `Degraded`) alongside replication lag, durability %, and Single Point of Failure (SPOF) flagging.
- **SLO & Cost Telemetry**: Real-time `p50` / `p99` latency, availability nines, incoming vs. delivered vs. dropped QPS, throughput (Mbps), cache hit rate, CDN offload %, chunked freight %, and hourly infrastructure spend (`$/hr`).

### Chaos Fault Injection & Auto-Repair
Stress-test topologies with manual or scheduled chaos drills:
- **Fault Scenarios**: `node_crash`, `celebrity_spike`, `ddos_wave`, `freight_surge`, and `region_brownout`.
- **Observability & Auto-Repair**: Deploying **Monitor** nodes detects degraded or crashed instances and drives automated progressive recovery so your city holds SLO through active incidents.

---

## Cloud Stacks (Live Multi-Cloud Switcher)

Switch your running architecture on the fly between five cloud dialects without rebuilding your graph:

| Cloud Stack | Description |
| :--- | :--- |
| **DDIA Core** | Vendor-neutral distributed systems primitives grounded in DDIA |
| **AWS** | Amazon Web Services equivalents (ALB/NLB, CloudFront, SQS, S3, Aurora, DynamoDB, etc.) |
| **GCP** | Google Cloud Platform equivalents (Cloud Load Balancing, Cloud CDN, Pub/Sub, Spanner, Memorystore, etc.) |
| **Azure** | Microsoft Azure equivalents (Front Door, Service Bus, Cosmos DB, Blob Storage, etc.) |
| **Vercel + Supabase** | Modern serverless edge & managed Postgres stack |

Switching providers dynamically remaps service names, hourly cost multipliers, latency profiles, and Staff-level vendor trade-off notes across every placed building.

---

## Quick Start

**Prerequisites:** Node.js 18+ and npm.

```bash
# 1. Install dependencies
npm install

# 2. Start the local dev server (http://localhost:5173)
npm run dev

# 3. Run the test suite (Vitest)
npm test

# 4. Type-check and create a production build
npm run build
```

Additional npm scripts:
- `npm run typecheck` — run TypeScript compiler checks (`tsc --noEmit`)
- `npm run test:watch` — run Vitest in interactive watch mode
- `npm run preview` — preview the built `dist/` bundle locally on port `4173`

---

## Keyboard Shortcuts

| Key | Action |
| :--- | :--- |
| `Space` | Play / Pause simulation |
| `V` | Select & inspect tool |
| `W` | Wire / connect conduit tool |
| `X` | Delete node or conduit tool |
| `G` | Toggle ghost blueprint overlay |
| `Ctrl+Z` | Undo last topology edit |
| `Esc` | Cancel active tool / clear selection |

---

## Tech Stack

- **UI & Rendering:** React 19, TypeScript 5.7, Tailwind CSS v4, Lucide Icons, HTML5 2D Top-Down Orthogonal Canvas
- **Build & Tooling:** Vite 6
- **Testing:** Vitest 3

---

## Open-Source Audio Credits

Tactile UI and simulation sound effects located in [`public/sfx/`](public/sfx/) (`place.wav`, `connect.wav`, `delete.wav`, `toggle.wav`, `split.wav`, `fault.wav`, `repair.wav`, and `complete.wav`) are sourced from **[Kenney.nl — Interface Sounds](https://kenney.nl/assets/interface-sounds)** and dedicated to the public domain under **CC0 1.0 Universal (Public Domain)** — see [`public/sfx/LICENSE-CC0.txt`](public/sfx/LICENSE-CC0.txt) for full attribution details.
