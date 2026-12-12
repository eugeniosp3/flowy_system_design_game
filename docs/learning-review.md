# From first request to one million daily users

Review of `0a8b29d` / December 12, 2026. A learner should explain a design, predict where it will fail and test a change without copying a diagram. A green simulation is not proof of production capacity.

## Keep the practice loop

The editable diagram, reversible experiments, live feedback, Guide / Challenge / Solution tabs and cloud naming are strong foundations. Nine foundations lead into five product problems. Preserve free navigation and both themes. Teach one decision at a time.

## Findings and acceptance criteria

1. **First minute (P0).** At 390 x 844 a fresh browser showed 0/3, DNS, APP and SQL but no explanation or first action. At 1280 x 800 the build button followed the guide and duplicate definitions. Show an immediate action on both, use plain labels and keep guidance available after closing the drawer. No shortcuts required.
2. **Feedback (P0).** Matching a sample diagram is not explaining a decision. Offer one short prediction per challenge with specific feedback for each answer, retry and no gate. Tell learners what to try, not just whether a threshold passed.
3. **Scale (P0).** Product scenarios mention millions but start from preset rates. Make the sandbox a discoverable final lab: convert daily users to average and peak requests/second, reads and writes. Apply the estimate, inspect results and stress a failure. Distinguish users, concurrency and traffic. Never claim real benchmarks.
4. **Continuity (P1).** App stores lesson IDs but recreates the system on switch. Restore designs across switches and reloads, guard bad saves and keep reset intentional. Recommend the next unfinished challenge; separate free practice from course completion.
5. **Accuracy (P1).** The first guide generalizes to every app. Tips present game caps as physical limits (two DNS servers). Distinguish the model from reality, especially DNS, latency, request success, replication and payment guarantees.
6. **Transfer (P1).** Include interview practice for requirements, APIs, data models, storage estimates, retries, privacy, monitoring and recovery. Start from a product action and ask for a trade-off before revealing a sample answer.
7. **Verification (P1).** Tests cover simulation and camera math, not the learner journey. Add checks for curriculum, estimates and save recovery. Walk desktop and phone through entry, feedback, return and final lab. Check themes, keyboard, typecheck, tests and production build.

## Graduation exercise

Design a photo feed for 1,000,000 daily users. Assume 20 requests per user per day, 90% reads and a peak five times average. That is 20 million requests/day, about 231.48 requests/s average and 1,158 at peak rounded up. Explain assumptions before sizing. Images and metadata have different costs; not every request is an upload.

Build the simplest path. Record peak success, slow response time and cost. Lose a server, observe changes and try a fix. Explain stale reads, duplicate uploads, one alert and what to defer. Repeat with twice the demand without a sample. Pass by defending decisions, not naming products.

## Follow-up evaluation

Measure time to first connection, unaided completion and ability to redo the estimate with different assumptions the next day against the original build. Browser checks cannot establish learning speed or production readiness.

## Implementation and verification

- The learning path counts 14 challenges. The sandbox is optional. Each challenge has a short introduction, a first action, a prediction with feedback and a worked interview prompt in the report. Component choices and sandbox traffic save locally per lesson. Reset clears the current design. Failure state does not persist.
- Desktop browser: checked the lesson entry and both wrong and correct prediction feedback. At 390 x 844: checked a fresh start, placed both components, reloaded, wired without DNS and reached 75/75. Confirmed 1/14 progress, the next recommendation, light mode, keyboard opening of metric help, peak lab traffic and a recorded comparison surviving panel close/reopen. These are viewport tests, not physical-device trials.
- The photo-feed lab assumes 60% of reads fetch images and 10% of writes upload files. At peak this gives 625 image requests, 417 ordinary reads, 104 ordinary writes and 12 uploads per second. In the Standard simulation, adding Gateway → File Splitter → Object Storage and CDN → Object Storage to the starter served all 1,158/s. The API-only version instead routes 1,042 reads and 116 writes through the app; it needs a different fix. Both examples are exercised in `src/data/learningPath.test.ts` with fresh designs and 15 simulated seconds. Neither establishes failure tolerance.
- Typecheck, 176 tests and the production build passed. Vite warned about a roughly 1 MB minified JavaScript chunk (282 KB gzip). Measure first interaction on a slower phone and split optional reports and labs if startup is a bottleneck.
- Remaining limits: the game does not deploy infrastructure, verify a learner's spoken reasoning or simulate every database guarantee. Review a learner's independent design and outage plan before treating course completion as interview readiness.
