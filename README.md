# STRATA — System Design City

> A minimal, futuristic 2.5D isometric System Design City Builder for Beginner-to-Staff architecture mastery.

STRATA turns distributed-systems theory into a live, tactile city on an isometric grid. Instead of drawing static boxes on a whiteboard, you wire real traffic topologies, watch packets and multi-crate freight payloads flow across conduits, survive injected production faults, and tune consistency, latency, and cost in real time.

Grounded in:
- ***Designing Data-Intensive Applications*** (Martin Kleppmann) — reliability, scalability, maintainability, replication, partitioning, storage engines, and stream processing.
- ***System Design Interview — An Insider's Guide, Vol. 1 & 2*** (Alex Xu) — canonical architectures, back-of-the-envelope capacity planning, and Staff-level trade-offs.
- **SQLBolt's hands-on progressive pedagogy** — concise concept briefs, live interactive objectives, steady-state SLO verification, and targeted Staff interview probes before advancing.

---

## Core Features

### 14-Mission Beginner-to-Staff Campaign (+ Sandbox)
Progress from a single web server to multi-region distributed architectures across three structured acts and an unrestricted sandbox:

| Act | Tier | Focus |
| :--- | :--- | :--- |
| **Act I — Foundations** | Beginner | Request lifecycle, DNS & edge routing, caching strategies (`cache-aside`, `write-through`, `read-through`), CDN static offload, and eliminating single points of failure. |
| **Act II — Scale & Resilience** | Mid-Level → Senior | Horizontal load balancing, read replicas & replication lag, database sharding, B-Tree vs. LSM-Tree storage paths, async queues, backpressure, and gateway rate limiting against DDoS waves. |
| **Act III — Big Tech Bosses** | Staff | Full-stack production gauntlets under mixed traffic and automated chaos: **Build YouTube** (freight chunking, transcoding, object storage, CDN), **Build Meta News Feed** (celebrity hot-key spikes & fan-out workers), **Build WhatsApp** (stateful WebSocket gateways & low-latency realtime messaging), **Build Stripe** (strict ACID `CP` payment pipelines with zero dropped txns), and **Build Netflix** (high-availability edge offload & brownout survival). |
| **Sandbox** | Open | Full 18-node catalog unlocked with custom live traffic-mix controls (`read`, `write`, `static`, `freight_truck`, `realtime`, `celebrity`, `payment`, `attack`). |

### Live Multi-Cloud Switcher
Switch the running city on the fly between five architecture dialects without rebuilding your graph:
- **DDIA Core** — vendor-neutral distributed systems primitives
- **AWS** — Amazon Web Services equivalents
- **GCP** — Google Cloud Platform equivalents
- **Azure** — Microsoft Azure equivalents
- **Vercel + Supabase** — modern serverless & Postgres edge stack

Switching providers dynamically remaps service names, hourly cost multipliers, latency bonuses, and Staff-level vendor trade-off notes across every placed building.

### Physical Payload Chunking
Heavy media and file uploads enter the city as **articulated freight trucks** carrying multi-crate payloads (`4 MB+`). Routing raw freight trucks directly into standard compute or storage nodes causes head-of-line blocking and pipeline jams. Placing a **Chunker** node physically breaks each arriving truck into parallel streaming **chunk** packets that fan cleanly into **Transcoders**, **Message Queues**, and **Object Storage**.

### DDIA Triangle & PACELC Telemetry
Every simulation tick evaluates your live topology against production-grade observability metrics:
- **DDIA Pillar Triangle**: Live 0–100 scoring across **Reliability**, **Availability**, and **Scalability** (plus Maintainability and overall `S`–`F` grade).
- **PACELC & Consistency Posture**: Live posture detection (`CP (Strong ACID)`, `AP (Eventual)`, `Hybrid (ACID + Edge)`, or `Degraded`) alongside replication lag, durability %, and Single Point of Failure (SPOF) flagging.
- **SLO & Cost Telemetry**: Real-time `p50` / `p99` latency, availability nines, incoming vs. delivered vs. dropped QPS, throughput (Mbps), cache hit rate, CDN offload %, chunked freight %, and hourly infrastructure spend (`$/hr`).

### Chaos Fault Injection & Auto-Repair
Stress-test topologies with manual or scheduled chaos drills:
- **Fault Scenarios**: `node_crash`, `celebrity_spike`, `ddos_wave`, `freight_surge`, and `region_brownout`.
- **Observability & Auto-Repair**: Deploying **Monitor** nodes detects degraded or crashed instances and drives automated progressive recovery so your city holds SLO through active incidents.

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
| `G` | Toggle isometric grid overlay |
| `Ctrl+Z` | Undo last topology edit |
| `Esc` | Cancel active tool / clear selection |

---

## Tech Stack

- **UI & Rendering:** React 19, TypeScript 5.7, Tailwind CSS v4, Lucide Icons, HTML5 2.5D Isometric Canvas
- **Build & Tooling:** Vite 6
- **Testing:** Vitest 3
