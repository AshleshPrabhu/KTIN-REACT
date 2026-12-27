# Benchmark results

- Date: 2026-12-27T11:43:17.849Z
- Target: http://localhost:3000
- Load generator: 4 x 11th Gen Intel(R) Core(TM) i3-1115G4 @ 3.00GHz, 7.7 GB RAM, Node v24.24.0
- Configuration: {"runs":100,"signalingRuns":200,"concurrentUsers":500,"loadLevels":[100,250,500,1000],"loadSeconds":10,"messageIntervalMs":50,"databaseRouteTested":false}

```text
connect: n=100 min=1.70 mean=3.33 p50=2.30 p95=4.01 p99=6.36 max=85.48 (ms)
matchmaking (sequential): n=100 min=0.54 mean=1.64 p50=0.95 p95=2.86 p99=12.88 max=36.77 (ms)
signaling + events: 
  offer: n=200 min=0.08 mean=0.19 p50=0.13 p95=0.46 p99=0.71 max=1.48 (ms)
  answer: n=200 min=0.07 mean=0.13 p50=0.12 p95=0.21 p99=0.35 max=0.81 (ms)
  ice: n=200 min=0.07 mean=0.09 p50=0.08 p95=0.16 p99=0.20 max=0.54 (ms)
  chat: n=200 min=0.07 mean=0.09 p50=0.08 p95=0.13 p99=0.22 max=0.34 (ms)
  typing: n=200 min=0.07 mean=0.10 p50=0.08 p95=0.14 p99=0.21 max=0.41 (ms)
  skip: n=200 min=0.25 mean=0.38 p50=0.34 p95=0.65 p99=0.91 max=1.07 (ms)
disconnect auto-skip: FAILED (timeout: user:disconnected:auto_skip)
concurrent matchmaking: paired 299/500, n=500 min=35.52 mean=569.18 p50=518.24 p95=931.55 p99=937.14 max=939.26 (ms)
load ramp (20 msg/s per pair, 10s each):
  200 users: delivered 15600/15600, 1560 msg/s, n=15600 min=0.28 mean=4.51 p50=3.91 p95=8.31 p99=16.28 max=31.52 (ms)
  500 users: delivered 39001/39001, 3900 msg/s, n=39001 min=0.19 mean=7.77 p50=7.16 p95=14.54 p99=17.36 max=43.57 (ms)
  1000 users: delivered 78242/78242, 7824 msg/s, n=78242 min=0.23 mean=9.98 p50=8.86 p95=20.73 p99=24.92 max=35.18 (ms)
  2000 users: delivered 161507/161507, 16151 msg/s, n=161507 min=0.11 mean=15.09 p50=14.68 p95=26.64 p99=35.38 max=77.36 (ms)
```

The JSON file beside this report contains structured results for V2 comparison.