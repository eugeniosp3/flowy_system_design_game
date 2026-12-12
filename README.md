# System Design

Learn system design by designing systems, tracing requests and fixing what breaks. The lessons are free and run in your browser. No account or cloud credentials needed. Your builds and progress stay in this browser.

**Run it locally:** Download the ZIP from GitHub and unzip it, or clone the repository. With Node.js and npm installed, open a terminal in the project folder and run:

```sh
npm ci
npm run dev
```

Open `http://localhost:5173` in your browser.

## Start a lesson

Pick any lesson from **Lessons**. Follow one step at a time, or choose **Show solution** immediately. The example runs in a separate, editable diagram. Read **Why it works**, change a connection, then choose **Try it yourself** to resume your own build. Example edits are temporary and never count toward course completion. On phones, **Explore the diagram** switches from the explanation to the diagram.

Start with **Your First Web App**. Place an app server and a database, wire them to the Internet, and watch 75 requests a second move through your design. Use the **Traffic** info button to learn what the numbers mean.

Practice nine components, then tackle five product challenges. Finish with **Sandbox → Stress Test**: turn one million daily users into a peak workload, try a failure and explain your trade-offs. The game models decisions, not real cloud capacity or prices. See the [learning review and graduation exercise](docs/learning-review.md).

![System Design gameplay](docs/media/flowy-demo.gif)

**[Watch Full HD Demo Video (MP4)](docs/media/flowy-linkedin-hd.mp4)**

---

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

### 3. Processing large video uploads
> Split video uploads into smaller parts, queue them and encode them in parallel.

![Act II Scale — Video upload pipeline](docs/screenshots/03-act2-freight-chunker.png)

### 4. Act III (Staff Boss) — Build YouTube on AWS
> **Act III Staff Boss:** Build YouTube on AWS + Live DDIA Reliability/Availability/Scalability Triangle Radar.

![Act III Staff Boss — Build YouTube on AWS](docs/screenshots/04-act3-boss-youtube-aws.png)

### 5. Act III (Staff Boss) — Build Meta / Facebook News Feed on GCP
> **Act III Staff Boss:** Build Meta / Facebook News Feed on GCP + Celebrity Hot-Key Shield & Staff Q&A Interview Probes.

![Act III Staff Boss — Build Meta News Feed on GCP](docs/screenshots/05-act3-boss-meta-gcp.png)

---

## Core Features

### Reading the traffic diagram
Follow the arrows to see where requests go. If only the end changes color, the receiving component is under more load than the connection.

- **Green** — flowing freely
- **Orange** — busy (65% or more)
- **Red** — congested (90% or more) or degraded
- **Dark red** — at capacity
- **Gray** — idle; **dashed red** — connection down

### 14-Mission Beginner-to-Staff Campaign (+ Sandbox)
Progress from a single web server to multi-region distributed architectures across three structured acts and an unrestricted sandbox:

| Act | Tier | Focus |
| :--- | :--- | :--- |
| **Act I — Foundations** | Beginner → Mid-Level | Request lifecycle, DNS & edge routing, inline **L4 Network vs. L7 Application Load Balancing**, caching strategies (`cache-aside`, `write-through`, `read-through`), CDN static offload, read-heavy scaling with real-world replica guardrails (max 8 read replicas), and eliminating single points of failure. |
| **Act II — Scale & Resilience** | Mid-Level → Senior | Horizontal load balancing, read replicas & replication lag, database sharding, B-Tree vs. LSM-Tree storage paths, splitting large uploads, async queues, backpressure, and gateway rate limiting against DDoS waves. |
| **Act III — Big Tech Bosses** | Staff | Full-stack production gauntlets under mixed traffic, automated chaos, and **Staff Q&A Interview Probes**: **Build YouTube** (upload chunking, transcoding, object storage, CDN), **Build Meta News Feed** (celebrity hot-key shields & fan-out workers), **Build WhatsApp** (stateful WebSocket gateways & low-latency realtime messaging), **Build Stripe** (strict ACID `CP` payment pipelines with zero dropped txns), and **Build Netflix** (high-availability edge offload & brownout survival). |
| **Sandbox** | Open | Full 18-node catalog unlocked with custom live traffic-mix controls (`read`, `write`, `static`, `freight_truck`, `realtime`, `celebrity`, `payment`, `attack`). |

### Large uploads
A **File Splitter** divides each large upload into four parts in the simulation. A **Message Queue** holds the work until **Video Encoders** are ready. **Object Storage** keeps the files.

### DDIA Triangle & PACELC Telemetry
Every simulation tick evaluates your live topology against production-grade observability metrics:
- **DDIA Pillar Triangle Radar**: Live 0–100 scoring across **Reliability**, **Availability**, and **Scalability** (plus Maintainability and overall `S`–`F` grade).
- **PACELC & Consistency Posture**: Live posture detection (`CP (Strong ACID)`, `AP (Eventual)`, `Hybrid (ACID + Edge)`, or `Degraded`) alongside replication lag, durability %, and Single Point of Failure (SPOF) flagging.
- **SLO & Cost Telemetry**: Real-time `p50` / `p99` latency, availability nines, incoming vs. delivered vs. dropped QPS, throughput (Mbps), cache hit rate, CDN offload %, % of uploads split into parts, and hourly infrastructure spend (`$/hr`).

### Chaos Fault Injection & Auto-Repair
Stress-test topologies with manual or scheduled chaos drills:
- **Fault Scenarios**: `node_crash`, `celebrity_spike`, `ddos_wave`, `freight_surge`, and `region_brownout`.
- **Observability & Auto-Repair**: Deploying **Monitor** nodes detects degraded or crashed instances and drives automated progressive recovery so your system holds SLO through active incidents.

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

Switching providers dynamically remaps service names, hourly cost multipliers, latency profiles, and Staff-level vendor trade-off notes across every placed component.

---

## Tests and builds

```bash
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

## Editing the board

- Pick a component, then tap an empty square. After placing, you can immediately drag or inspect it.
- Drag a component to another empty square. Its wires move with it. Drag empty space to pan.
- Tap a component to inspect it. Right-click for shortcuts, or right-click a wire to remove it.
- Choose **Wire** and tap two components in order. After connecting or deleting, you return to Select.
- When placing a SQL or sharded database, compare **B-tree** and **LSM-tree** under **Modes**. Switch at any time to try the same traffic with a different storage engine.

## Keyboard Shortcuts

| Key | Action |
| :--- | :--- |
| `Space` | Play / Pause simulation |
| `V` | Select & inspect tool |
| `W` | Wire / connect connection tool |
| `X` | Delete node or connection tool |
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
