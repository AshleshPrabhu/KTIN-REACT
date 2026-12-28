# KTIN — Real-Time Random Video Chat

KTIN is a real-time random video chat platform built from scratch with React, TypeScript, Express, Socket.IO, WebRTC, Prisma, and PostgreSQL.

Users authenticate, enter a matchmaking queue, get paired with another available user, and establish a direct peer-to-peer audio/video call. Socket.IO is used for matchmaking, WebRTC signaling, chat, typing indicators, and call lifecycle events; the backend is not in the media path.

[![React](https://img.shields.io/badge/React-18.3-61DAFB?style=for-the-badge&logo=react&logoColor=black)](https://react.dev/)
[![TypeScript](https://img.shields.io/badge/TypeScript-5.x-3178C6?style=for-the-badge&logo=typescript&logoColor=white)](https://www.typescriptlang.org/)
[![Socket.IO](https://img.shields.io/badge/Socket.IO-4.8-010101?style=for-the-badge&logo=socketdotio&logoColor=white)](https://socket.io/)
[![WebRTC](https://img.shields.io/badge/WebRTC-P2P-333333?style=for-the-badge&logo=webrtc&logoColor=white)](https://webrtc.org/)

## Highlights

- JWT authentication with password hashing and httpOnly cookies.
- Rate-limited signup and login routes.
- Authenticated Socket.IO connections with verified server-side socket identity.
- In-memory random matchmaking queue with duplicate and stale-entry protection.
- WebRTC offer/answer, ICE candidate, and renegotiation signaling.
- Peer-to-peer audio/video so media does not pass through the backend.
- Real-time chat and typing indicators.
- Session-aware WebRTC lifecycle handling and cleanup.
- Graceful handling of skip, disconnect, browser close, reload, and media-permission failures.
- Responsive dark UI built with Tailwind CSS and shadcn/Radix components.
- Repeatable backend benchmark harness with structured JSON and Markdown results.

## Architecture

```text
React + TypeScript + Vite frontend
        │
        ├── REST + httpOnly cookie authentication
        └── Socket.IO realtime connection
                    │
                    ▼
Express 5 + TypeScript + Socket.IO backend
        │
        ├── Authenticated matchmaking and room lifecycle
        ├── Validated WebRTC signaling
        ├── Relayed chat and typing events
        └── Prisma → PostgreSQL user data

After signaling, audio/video flows directly between browsers through WebRTC.
```

### Technology stack

| Area | Technologies |
|---|---|
| Frontend | React 18, TypeScript, Vite, React Router, Tailwind CSS, shadcn/ui, Radix UI |
| Backend | Node.js, Express 5, TypeScript, Socket.IO |
| Authentication | JWT, bcryptjs, httpOnly cookies, express-rate-limit |
| Database | PostgreSQL with Prisma ORM |
| Realtime media | WebRTC `RTCPeerConnection`, STUN, Socket.IO signaling |
| Deployment | Vercel frontend, Render backend |

## How a call works

1. The user signs up or logs in.
2. The backend issues an httpOnly authentication cookie.
3. The authenticated Socket.IO connection is established.
4. The user joins the matchmaking queue.
5. The server pairs two available users and creates a room.
6. The clients exchange WebRTC offers, answers, and ICE candidates through Socket.IO.
7. Audio and video flow peer-to-peer between the browsers.
8. Chat and typing indicators continue through Socket.IO.
9. Skip, disconnect, browser close, reload, or permission failure triggers lifecycle cleanup and peer notification.

## Project structure

```text
KTIN-REACT/
├── backend-ts/                  # Active Express + Socket.IO + TypeScript backend
│   ├── bench.mjs                # Repeatable realtime benchmark harness
│   ├── results/                 # V1 and V2 benchmark reports
│   ├── prisma/                  # Prisma schema and migrations
│   ├── src/
│   │   ├── app.ts               # Express app, CORS, middleware, routes
│   │   ├── index.ts             # HTTP and Socket.IO server startup
│   │   ├── config/              # Environment configuration
│   │   ├── controllers/         # Authentication controllers
│   │   ├── middlewares/         # JWT and rate-limit middleware
│   │   ├── routes/              # REST routes
│   │   ├── services/            # Matchmaking and cleanup services
│   │   └── socket/              # Authenticated Socket.IO handlers
│   └── tests/                   # Authentication, security, and matchmaking tests
├── frontend/                    # React + Vite frontend
│   ├── context/                 # Socket provider
│   ├── service/                 # WebRTC peer helpers
│   ├── src/components/          # UI components
│   ├── src/hooks/               # Auth, matchmaking, chat, and call hooks
│   ├── src/pages/               # Home, login, signup, and room pages
│   └── tests/                   # Frontend lifecycle tests
└── README.md
```

`backend-ts/` is the only active backend. The previous plain-JavaScript `backend/` directory has been removed.

## Getting started

### Prerequisites

- Node.js 18 or newer
- npm
- PostgreSQL database

### Install dependencies

```bash
git clone https://github.com/AshleshPrabhu/KTIN-REACT.git
cd KTIN-REACT

cd backend-ts
npm install

cd ../frontend
npm install
```

### Configure the backend

Create `backend-ts/.env`:

```env
DATABASE_URL="postgresql://user:password@host:5432/database"
TOKEN_SECRET="use-a-long-random-secret"
PORT=8000
NODE_ENV=development
```

Generate Prisma Client and apply migrations:

```bash
cd backend-ts
npm run db:generate
npm run db:migrate:dev
```

### Run the application

Start the backend:

```bash
cd backend-ts
npm run dev
```

Start the frontend in a second terminal:

```bash
cd frontend
npm run dev
```

The default URLs are:

```text
Frontend: http://localhost:5173
Backend:  http://localhost:8000
```

The frontend currently contains the deployed backend URL in several files. For a run against the development backend, configure those URLs to use the development backend or replace them with a `VITE_*` environment variable.

### Build and production-style start

```bash
cd backend-ts
npm run build
npm run start:prod
```

Build the frontend:

```bash
cd frontend
npm run build
```

For the Render deployment, the backend uses a production runtime configuration so cross-site authentication cookies are issued with secure settings. Development and production credentials must remain separate.

## API overview

Base path:

```text
/api/v1/users
```

| Method | Route | Authentication | Purpose |
|---|---|---:|---|
| `POST` | `/signup` | No | Create a user account |
| `POST` | `/login` | No | Authenticate and issue the httpOnly token cookie |
| `POST` | `/logout` | Yes | Clear the authentication cookie |
| `GET` | `/get` | Yes | Return the current authenticated user |

Socket.IO events cover queue management, pairing, room membership, WebRTC signaling, chat, typing, skip, permission failure, and disconnect cleanup.

## Benchmark results

The benchmark measures the backend's REST-adjacent Socket.IO signaling and messaging behavior. It does not measure browser-level WebRTC media quality or real-world internet performance.

Command:

```bash
cd backend-ts
node bench.mjs
```

### Environment

```text
CPU:       4 x 11th Gen Intel(R) Core(TM) i3-1115G4 @ 3.00 GHz
Memory:    7.7 GB RAM
Node:      v24.24.0
```

### V1 versus V2 comparison

| Measurement | V1 baseline | V2 authenticated run |
|---|---:|---:|
| Connect p50 | 2.30 ms | 3.02 ms |
| Connect p95 | 4.01 ms | 3.83 ms |
| Sequential matchmaking p50 | 0.95 ms | 0.43 ms |
| Sequential matchmaking p95 | 2.86 ms | 0.78 ms |
| Concurrent matchmaking | 299 / 500 paired | 500 / 500 paired |
| 200-user message delivery | 15,600 / 15,600 | 18,180 / 18,180 |
| 500-user message delivery | 39,001 / 39,001 | 47,501 / 47,501 |
| 1,000-user message delivery | 78,242 / 78,242 | 97,429 / 97,429 |
| 2,000-user message delivery | 161,507 / 161,507 | 120,344 / 182,036 |
| Disconnect auto-skip | Failed in original harness | Passed; 0.22 ms |

The V1 and V2 runs used the same general load shape, but V2 also exercised authenticated sockets, current payload validation, and peer authorization. The results should therefore be treated as engineering baselines rather than a controlled microbenchmark of one isolated code change.

### V2 authenticated benchmark

The official V2 report is stored in:

```text
backend-ts/results/v2-authenticated-2026-12-28T07-40-15-998Z.json
backend-ts/results/v2-authenticated-2026-12-28T07-40-15-998Z.md
```

The run used authenticated benchmark-mode identities and the same load shape as the V1 baseline.

| Measurement | Result |
|---|---:|
| Connect p50 / p95 / p99 | 3.02 / 3.83 / 7.06 ms |
| Sequential matchmaking p50 / p95 / p99 | 0.43 / 0.78 / 0.87 ms |
| Concurrent matchmaking | 500 / 500 paired |
| Concurrent matchmaking p50 / p95 / p99 | 139.32 / 238.30 / 248.70 ms |
| 200 users | 18,180 / 18,180 delivered; p95 69.89 ms |
| 500 users | 47,501 / 47,501 delivered; p95 661.13 ms |
| 1,000 users | 97,429 / 97,429 delivered; p95 527.21 ms |
| 2,000 users | 120,344 / 182,036 delivered; p95 6,995.41 ms |

### Interpretation

The single-instance backend delivered 100% of measured messages through the 1,000-user load level. At 2,000 users, the test environment reached a clear saturation boundary: delivery fell to 66.1%, mean latency increased to 2.68 seconds, and p95 latency increased to approximately 7.0 seconds.

These are benchmark results, not a claim of production capacity. The benchmark machine and process scheduling, in-memory state, and benchmark-mode identity setup affect the result.

The original V1 baseline and detailed V2 reports are available under `backend-ts/results/`.

## Security and privacy

- Passwords are hashed before storage; plaintext passwords are not persisted.
- JWTs are issued in httpOnly cookies to reduce exposure to frontend JavaScript.
- Socket.IO connections require authentication.
- Socket identity is derived from the verified token, not trusted from arbitrary client email fields.
- Socket payloads are validated before signaling, chat, or lifecycle operations.
- Peer and room authorization is checked before forwarding sensitive realtime events.
- CORS is restricted to configured frontend origins.
- Authentication routes are rate limited.
- Video, audio, and chat messages are not persisted by the backend.

## Current limitations

- Matchmaking and active room state are in memory and do not yet scale across multiple backend instances.
- There is no Redis Socket.IO adapter or shared matchmaking store.
- Only STUN is configured; some restrictive NAT environments may require TURN.
- Browser-level WebRTC automation and real-world media-quality benchmarking are not yet included.
- Chat history is not persisted.
- There are no reporting, blocking, or moderation workflows yet.
- Matching is random and does not currently support interests or filters.

## Roadmap

### Completed V2 work

- Backend and frontend modularization.
- Authentication and sensitive-data hardening.
- Authenticated Socket.IO connections.
- Payload validation and peer authorization.
- Matchmaking correctness improvements.
- WebRTC session and cleanup improvements.
- UI refresh and responsive-state improvements.
- Repeatable V1/V2 benchmark reporting.

### Next improvements

1. Profile benchmark and optimize the single-instance bottleneck identified at 2,000 users.
2. Add TURN support and browser-level WebRTC test coverage when resources allow.
3. Add connection-quality indicators and reconnect UX.
4. Add mute, camera toggle, and screen sharing.
5. Add reporting, blocking, and moderation tools.
6. Introduce Redis only when multi-instance deployment or shared realtime state becomes a demonstrated requirement.

## License

This project is for educational and portfolio purposes.
