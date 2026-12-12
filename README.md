# System Design

Interactive browser app for reviewing system design concepts by wiring real architectures, watching live traffic bottlenecks, and tuning component trade-offs.

- **Live app:** https://flowysystemdesigngame.vercel.app
- **Free & open source:** No account, no cookies, no cloud credentials required. Clone it, fork it, and do whatever you want with it.

![System Design live demo](docs/media/system-design-demo.gif)

**[Watch Full HD Demo (MP4)](docs/media/system-design-demo-full.mp4)**

---

## What's Inside

- **14 guided lab lessons + 1M-user Sandbox:** Start with a basic web app and scale through load balancers, caching, CDNs, read replicas, async video pipelines, rate limiting, sharding, crash recovery, and full architectures (**YouTube**, **Meta News Feed**, **WhatsApp**, **Stripe**, **Netflix**).
- **Lab procedure & config trade-offs:** Each lesson gives a short lab recipe and real Inspector knobs to test live — **B-Tree vs. LSM-Tree**, **Async vs. Sync replication**, **L7 vs. L4 load balancing**, **Cache-Aside vs. Write-Through**, **Token Bucket vs. Sliding Window**, **Consistent Hashing vs. Key-Range**, **Containers vs. Serverless**, and upgrade levels.
- **Live map-style traffic routes:** Connections shift green → orange → red → dark red as bottlenecks form, with anchored hover definitions for key terms and both **Dark** and **Light** modes.
- **Multi-cloud & live IaC viewer:** Switch on the fly between **Standard**, **AWS**, **GCP**, **Azure**, and **Vercel + Supabase**, then open **IaC** to inspect syntax-highlighted **Terraform**, **Pulumi**, **Cloud-Native** (AWS CDK / GCP Config Connector / Azure Bicep / Vercel + Supabase / Docker Compose), or **Kubernetes** code generated from your board.
- **Local-only storage:** Progress and saved builds live purely in your browser's `localStorage` (no cookies or backend). Clear everything anytime via **Lessons → Reset App State**.

---

## Screenshots

### Guided Lesson, Live Traffic & Database Tuning (Dark Mode)
![Lesson and Database Inspector](docs/screenshots/01-lesson-and-db-inspector.png)

### Build YouTube — 880 req/s Multi-Lane Traffic (Light Mode)
![Build YouTube in Light Mode](docs/screenshots/02-youtube-light-mode.png)

### Live Multi-Cloud Infrastructure as Code (IaC)
![Multi-Cloud Infrastructure as Code Viewer](docs/screenshots/03-multi-cloud-iac.png)

---

## Run Locally

Requires Node.js and npm:

```sh
git clone https://github.com/eugeniosp3/flowy_system_design_game.git
cd flowy_system_design_game
npm ci
npm run dev
```

Open `http://localhost:5173`.

### Checks

```sh
npm run typecheck
npm test
npm run build
```

Grounded in *Designing Data-Intensive Applications* (Martin Kleppmann) and *System Design Interview* (Alex Xu). All capacity numbers and hourly costs are simplified educational models. See [docs/learning-review.md](docs/learning-review.md) for the self-assessment checklist.
