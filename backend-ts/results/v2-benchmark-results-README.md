# KTIN-REACT Benchmark Results

## Scope

These benchmarks measure the local Express + Socket.IO signaling and messaging backend. They do **not** measure browser-level WebRTC media quality, camera performance, microphone performance, TURN-server behavior, or real internet latency.

The benchmark target was:

```text
http://localhost:3000
```

The results were generated on:

```text
CPU:       4 x 11th Gen Intel(R) Core(TM) i3-1115G4 @ 3.00 GHz
Memory:    7.7 GB RAM
Platform:  Windows x64
Node:      v24.24.0
```

## V1 baseline

The original V1 run used unauthenticated Socket.IO clients and was completed on 2026-12-27.

| Test | Result |
|---|---:|
| Connect p50 / p95 | 2.30 ms / 4.01 ms |
| Sequential matchmaking p50 / p95 | 0.95 ms / 2.86 ms |
| Concurrent matchmaking | 299 / 500 paired |
| Load at 200 users | 15,600 / 15,600 delivered |
| Load at 500 users | 39,001 / 39,001 delivered |
| Load at 1,000 users | 78,242 / 78,242 delivered |
| Load at 2,000 users | 161,507 / 161,507 delivered |
| Disconnect auto-skip | Failed in the original harness |

The original V1 results are preserved in the JSON and Markdown files committed alongside this document.

## V2 benchmark

The official V2 result is:

```text
v2-authenticated-2026-12-28T07-40-15-998Z
```

This run used the updated benchmark harness with local benchmark-mode synthetic identities. It exercised authenticated Socket.IO connections and current validated event payloads without using production credentials or production database data.

Configuration:

```json
{
  "runs": 100,
  "signalingRuns": 200,
  "concurrentUsers": 500,
  "loadLevels": [100, 250, 500, 1000],
  "loadSeconds": 10,
  "messageIntervalMs": 50,
  "benchmarkMode": true,
  "databaseRouteTested": false
}
```

### Connection and matchmaking

| Test | Result |
|---|---:|
| Connect p50 / p95 / p99 | 3.02 / 3.83 / 7.06 ms |
| Sequential matchmaking p50 / p95 / p99 | 0.43 / 0.78 / 0.87 ms |
| Concurrent matchmaking | 500 / 500 paired |
| Concurrent matchmaking p50 / p95 / p99 | 139.32 / 238.30 / 248.70 ms |
| Disconnect auto-skip | Passed; 0.22 ms notification time |

### Signaling and realtime events

| Event | p50 | p95 | p99 |
|---|---:|---:|---:|
| Offer | 0.15 ms | 0.31 ms | 0.40 ms |
| Answer | 0.13 ms | 0.26 ms | 1.07 ms |
| ICE | 0.14 ms | 0.24 ms | 0.38 ms |
| Chat | 0.28 ms | 0.44 ms | 0.61 ms |
| Typing | 0.13 ms | 0.19 ms | 0.31 ms |
| Skip | 0.25 ms | 0.45 ms | 1.62 ms |

### Load ramp

The load ramp generated 20 messages per second per pair for 10 seconds at each level.

| Connected users | Delivered | Delivery rate | Mean latency | p95 | p99 |
|---:|---:|---:|---:|---:|---:|
| 200 | 18,180 / 18,180 | 100% | 20.67 ms | 69.89 ms | 303.41 ms |
| 500 | 47,501 / 47,501 | 100% | 243.78 ms | 661.13 ms | 841.00 ms |
| 1,000 | 97,429 / 97,429 | 100% | 247.95 ms | 527.21 ms | 639.92 ms |
| 2,000 | 120,344 / 182,036 | 66.1% | 2,682.88 ms | 6,995.41 ms | 8,233.65 ms |

## Interpretation

The V2 backend handled the authenticated local workload successfully through the 1,000-user level in this test environment. At 2,000 connected users, the server reached a clear saturation point:

- Only 66.1% of generated messages were delivered during the test window.
- Mean message latency increased to approximately 2.68 seconds.
- p95 latency increased to approximately 7.0 seconds.
- p99 latency increased to approximately 8.23 seconds.

This should be reported as a measured local capacity boundary, not as a production capacity guarantee. The result is affected by the single-machine load generator, the local Node.js process, the in-memory matchmaking state, and the benchmark-mode identity setup.

## V2 improvements represented by this benchmark

Compared with the V1 harness, the V2 benchmark and backend now cover:

- Authenticated Socket.IO connections.
- Verified socket identity instead of client-supplied identity.
- Validated signaling, chat, typing, skip, and room payloads.
- Authorized peer and room targeting.
- Correct concurrent pairing in the final 500-client test.
- Successful disconnect auto-skip in the final run.
- Collision-safe timestamped result files.

## Development runs not used as the official result

Several earlier V2 files contain small development runs. Some failed during harness adjustment, including a signaling timeout and a load test that recorded zero delivered messages. They are retained for traceability but should not be used as the official V2 performance result.

The official V2 comparison should use:

```text
v2-authenticated-2026-12-28T07-40-15-998Z.json
v2-authenticated-2026-12-28T07-40-15-998Z.md
```

## Known limitations

- This is a localhost backend benchmark, not a production or internet benchmark.
- Browser-level WebRTC automation was not performed.
- Media quality, ICE server behavior, TURN relay performance, and peer connection stability were not measured.
- The matchmaking queue and active room state remain in memory.
- The benchmark used local synthetic identities rather than a production database user pool.
- The load generator and backend ran on the same four-core, 7.7 GB machine.
- The 2,000-user run exceeded the practical capacity of this environment.
- Database route performance was not tested.

## Redis decision

Redis is intentionally deferred.

The current results already provide a useful V2 baseline and identify the next optimization boundary. Redis should be introduced later when the project needs one or more of the following:

- Multiple backend instances.
- Shared matchmaking state across processes.
- Shared Socket.IO adapter state.
- Queue durability across restarts.
- Horizontal scaling behind a load balancer.

Adding Redis before measuring and profiling the current single-instance implementation would increase deployment complexity without yet solving a demonstrated V2 requirement.

## Resume-safe summary

A defensible resume description is:

> Benchmarked an authenticated Express/Socket.IO realtime backend on a 4-core local machine, achieving 100% message delivery through 1,000 concurrent connected users; identified a saturation boundary at 2,000 users where delivery fell to 66.1% and p95 latency rose to 7.0 seconds.

This wording is accurate because it states the environment, the workload, the measured boundary, and the limitation without claiming production-scale capacity.
