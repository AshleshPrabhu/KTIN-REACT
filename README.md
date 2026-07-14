<div align="center">

</div>

# KTIN - Random Video Chat Platform

**A real-time random-pairing video chat platform built with WebRTC and WebSockets, where users are matched with a stranger from a live queue and connected through a direct peer-to-peer audio/video call with in-call text chat.**

[![React](https://img.shields.io/badge/React-18.3-61DAFB?style=for-the-badge&logo=react&logoColor=black)](https://react.dev/)
[![TypeScript](https://img.shields.io/badge/TypeScript-5.x-3178C6?style=for-the-badge&logo=typescript&logoColor=white)](https://www.typescriptlang.org/)
[![Socket.IO](https://img.shields.io/badge/Socket.IO-4.8-010101?style=for-the-badge&logo=socketdotio&logoColor=white)](https://socket.io/)
[![WebRTC](https://img.shields.io/badge/WebRTC-P2P-333333?style=for-the-badge&logo=webrtc&logoColor=white)](https://webrtc.org/)

---

## Table of Contents

- [Overview](#overview)
  - [Problem Statement](#problem-statement)
  - [Solution](#solution)
- [Key Features](#key-features)
- [Architecture](#architecture)
  - [Tech Stack](#tech-stack)
  - [System Design](#system-design)
  - [WebRTC Signaling Pipeline](#webrtc-signaling-pipeline)
- [How It Works](#how-it-works)
- [Project Structure](#project-structure)
- [Setup Instructions](#setup-instructions)
  - [Prerequisites](#prerequisites)
  - [Installation](#installation)
  - [Environment Configuration](#environment-configuration)
  - [Local Development](#local-development)
  - [Deployment](#deployment)
- [API Documentation](#api-documentation)
- [Security & Privacy](#security--privacy)
- [Limitations & Future Work](#limitations--future-work)

---

## Overview

### Problem Statement

Most "random video chat" tools that exist today are either outdated, poorly moderated, or route all media through a central server:

- **High server load** from relaying live video/audio for every active call
- **No auth or accountability** for who is on the platform
- **Fragile connections** that break the moment a peer refreshes, closes the tab, or denies camera access, with no recovery
- **No fallback** when a match can't be found, leaving users stuck waiting indefinitely

### Solution

KTIN solves this with a lightweight signaling server and direct peer-to-peer media:

**Peer-to-Peer Media**: Once two users are matched, video and audio travel directly between their browsers over WebRTC. The server is never in the media path, so it stays cheap to run regardless of call volume.

**WebSocket Signaling**: Socket.IO handles only the lightweight parts — queueing, pairing, exchanging WebRTC offers/answers/ICE candidates, chat messages, and typing indicators.

**Authenticated Access**: Signup/login is required before joining the queue, backed by JWT + hashed passwords in PostgreSQL.

**Resilient Session Handling**: Browser refreshes, tab closes, denied camera/mic permissions, and unexpected disconnects are all detected and automatically trigger a clean skip for the other peer instead of a frozen call.

---

## Key Features

### Authentication & User Management

- Email/password signup and login
- Passwords hashed with `bcryptjs`
- JWT issued on login, stored in an httpOnly cookie and usable as a Bearer token
- Rate-limited auth routes to slow down brute-force attempts

### Matchmaking & Queueing

- Join a live in-memory waiting queue on demand
- Automatic pairing with the next available user in the queue
- Randomly assigned caller/callee roles per pair
- Ability to leave the queue at any time before being matched

### Video & Audio Calling (WebRTC)

- Direct peer-to-peer media stream using `RTCPeerConnection`
- STUN-based NAT traversal (Google and Twilio public STUN servers)
- Full offer/answer/ICE-candidate exchange relayed over Socket.IO
- Mid-call renegotiation support for connection recovery
- ICE candidate buffering for candidates that arrive before the remote description is ready

### In-Call Chat

- Real-time text messaging alongside the video call
- Typing/not-typing indicators

### Reliability & Edge Case Handling

- Camera/microphone permission denial ends the call cleanly and notifies the other peer
- Skip/next re-queues both the current user and, where applicable, their peer
- Automatic skip when a peer's browser closes, reloads, or disconnects unexpectedly
- Collapsible video panel and responsive layout for smaller screens

---

## Architecture

### Tech Stack

#### Frontend

```md
React 18 + TypeScript
├── Vite - Build tool and dev server
├── React Router v7 - Client-side routing
├── Tailwind CSS - Utility-first styling
├── shadcn/ui (Radix primitives) - UI components
├── Socket.IO Client - Realtime signaling connection
├── Axios - REST API calls
└── Sonner - Toast notifications
```

#### Backend (`backend-ts`)

```md
Node.js + Express 5 + TypeScript
├── Socket.IO - WebSocket signaling server
├── Prisma - ORM for PostgreSQL
├── jsonwebtoken - JWT issuing and verification
├── bcryptjs - Password hashing
└── express-rate-limit - Auth route rate limiting
```

#### Realtime & Media

```md
WebRTC
├── RTCPeerConnection - Peer-to-peer media transport
├── STUN (Google, Twilio) - NAT traversal
└── Socket.IO - Signaling channel (offer/answer/ICE relay)
```

#### Database

```md
PostgreSQL
└── Prisma schema - User model (id, name, email, password, timestamps)
```

#### Deployment

```md
Vercel - Frontend hosting
Render - Backend (Express + Socket.IO) hosting
```

> The repository also contains a `backend/` folder — this is an earlier plain-JavaScript version of the server and is not the active backend. All current server logic lives in `backend-ts/`.

### System Design

- **Frontend**: React SPA served statically, communicating with the backend over REST (auth) and a persistent Socket.IO connection (signaling)
- **Backend**: A single Express + Socket.IO process handles both HTTP auth routes and all realtime signaling events
- **Queue**: An in-memory array on the server tracks waiting users and their socket IDs; no external queue/broker is used
- **Media**: Once a room is established, video/audio flows directly between browsers; the server has no visibility into call content
- **Database**: PostgreSQL stores only user accounts — no call metadata, chat history, or media is persisted

### WebRTC Signaling Pipeline

#### Step 1: Join the Queue

```ts
socket.emit('add:queue', { email });
// Server stores { email, socketId } in an in-memory queue
```

#### Step 2: Request Pairing

```ts
socket.emit('find:pair', { email });
// Server matches with the next queued user, generates a room ID,
// and emits 'pair:found' to both sockets with assigned roles
```

#### Step 3: Offer / Answer Exchange

```ts
// Caller creates and sends an offer
const offer = await peer.getOffer();
socket.emit('user:call', { to: remoteSocketId, offer });

// Callee creates and sends an answer
const ans = await peer.getAnswer(offer);
socket.emit('call:accepted', { to: callerSocketId, ans });
```

#### Step 4: ICE Candidate Exchange

```ts
peerConnection.onicecandidate = (event) => {
  if (event.candidate) {
    socket.emit('ice-candidate', { candidate: event.candidate, to: remoteSocketId });
  }
};
// Candidates received before the remote description is set
// are buffered in window.pendingIceCandidates and applied afterward
```

#### Step 5: Direct P2P Stream

```ts
// Once ICE negotiation completes, media flows directly
// between the two browsers — the server is no longer involved
```

#### Step 6: Teardown / Skip

```ts
socket.emit('skip', { to: remoteSocketId, room });
// or, on disconnect/reload/close:
socket.emit('disconnect:call', { user, remote, room, isReload, isStop });
// Server notifies the other peer via 'user:disconnected:auto_skip'
```

---

## How It Works

### Starting a Call

1. Sign up or log in
2. Land on the call room and click start
3. Client emits `add:queue`, then `find:pair`
4. If no one is available, the user sees a "waiting for pair" state until someone else joins
5. Once matched, both clients receive `pair:found` and join a shared room

### During a Call

1. Both peers exchange WebRTC offer/answer and ICE candidates through the signaling server
2. Video and audio begin streaming directly, peer-to-peer
3. Either user can send chat messages or see typing indicators
4. If a peer denies camera/mic access, the call ends and the other side is notified

### Ending / Skipping a Call

1. A user can hit skip to leave the current call and automatically rejoin the queue for a new pair
2. If a peer closes their tab, refreshes, or loses connection, the other user is notified automatically and can start a new match
3. A user can also stop waiting entirely, removing themselves from the queue

---

## Project Structure

```md
KTIN-REACT/
├── backend-ts/                  # Active backend (Express + Socket.IO + TypeScript)
│   ├── prisma/
│   │   ├── schema.prisma        # User model (PostgreSQL)
│   │   └── migrations/
│   └── src/
│       ├── app.ts               # Express app, CORS, middleware, route mounting
│       ├── index.ts             # HTTP + Socket.IO server, all signaling/queue logic
│       ├── controllers/
│       │   └── user.controller.ts   # signup / login / logout / getCurrentUser
│       ├── middlewares/
│       │   ├── auth.middleware.ts       # JWT verification
│       │   └── rateLimit.middleware.ts  # Auth route rate limiting
│       └── routes/
│           └── user.route.ts    # /api/v1/users routes
│
├── backend/                     # Legacy plain-JS backend (superseded by backend-ts)
│
└── frontend/                    # React + Vite client
    ├── context/
    │   └── SocketProvider.tsx   # Socket.IO client context/provider
    ├── service/
    │   └── peer.ts              # RTCPeerConnection wrapper (offer/answer/ICE)
    ├── components/ui/           # shadcn/ui components
    └── src/pages/
        ├── Home.tsx             # Landing page
        ├── Login.tsx
        ├── SignUp.tsx
        └── Room.tsx             # Core call room: queue, chat, WebRTC, UI state
```

---

## Setup Instructions

### Prerequisites

- Node.js 18 or higher
- npm
- A PostgreSQL database (local, or hosted via Neon, Supabase, Railway, etc.)

### Installation

1.Clone the repository

```bash
git clone https://github.com/AshleshPrabhu/KTIN-REACT.git
cd KTIN-REACT
```

2.Install backend dependencies

```bash
cd backend-ts
npm install
```

3.Install frontend dependencies

```bash
cd ../frontend
npm install
```

### Environment Configuration

Create a `.env` file inside `backend-ts/`:

```env
DATABASE_URL="postgresql://user:password@host:5432/dbname"
TOKEN_SECRET="your-jwt-secret"
PORT=8000
NODE_ENV=development
```

Then generate the Prisma client and apply migrations:

```bash
cd backend-ts
npm run db:generate
npm run db:migrate:dev
```

The frontend currently points directly at the deployed backend URL (`https://ktin-react.onrender.com`) inside `SocketProvider.tsx`, `Home.tsx`, `Login.tsx`, and `SignUp.tsx`. To run fully against a local backend, update those URLs to `http://localhost:8000` (or wire them up to a `VITE_*` environment variable).

### Local Development

1.Start the backend

```bash
cd backend-ts
npm run dev
```

2.Start the frontend

```bash
cd frontend
npm run dev
```

The app will be available at `http://localhost:5173`, with the backend running at `http://localhost:8000`.

### Deployment

1.Build the backend

```bash
cd backend-ts
npm run build
npm run start:prod
```

2.Build the frontend

```bash
cd frontend
npm run build
```

Currently deployed with the frontend on Vercel and the backend (Express + Socket.IO) on Render.

---

## API Documentation

### REST Endpoints

Base URL: `/api/v1/users`

#### `POST /signup`

**Auth required**: No

**Input**:

```ts
{
  name: string,
  email: string,
  password: string
}
```

**Output**: Created user object on success, or a 400 with an error message if the email is already registered.

#### `POST /login`

**Auth required**: No

**Input**:

```ts
{
  email: string,
  password: string
}
```

**Output**: Sets an httpOnly `token` cookie and returns the JWT plus the user object (password excluded).

#### `GET /logout`

**Auth required**: Yes

**Output**: Clears the auth cookie.

#### `GET /get`

**Auth required**: Yes

**Output**: Returns the currently authenticated user, decoded from the JWT.

### Socket.IO Events

#### Client → Server

| Event | Purpose |
|---|---|
| `add:queue` | Join the matchmaking queue |
| `find:pair` | Request pairing with another queued user |
| `stop:waiting` | Leave the queue before being matched |
| `room:join` | Join the shared room after a match is found |
| `user:call` | Send a WebRTC offer to the matched peer |
| `call:accepted` | Send a WebRTC answer back to the caller |
| `peer:negotiation:needed` / `peer:negotiation:done` | Mid-call renegotiation |
| `ice-candidate` | Send an ICE candidate to the peer |
| `message:send` | Send a chat message |
| `typing` / `notTyping` | Typing indicator state |
| `skip` | Skip the current peer and return to the queue |
| `media:permission:denied` | Notify the peer that camera/mic access was denied |
| `disconnect:call` | Notify the server of a graceful call teardown |
| `browser:closing` | Notify the server that the tab is closing |
| `leave:room` | Leave the current Socket.IO room |

#### Server → Client

| Event | Purpose |
|---|---|
| `pair:found` | A match was found; includes room ID and assigned role |
| `pair:waiting` | No match available yet, still in queue |
| `user:added` / `user:updated` | Queue join confirmation |
| `room:join:success` / `user:joined` | Room join confirmation |
| `incomming:call` | Incoming WebRTC offer from the matched peer |
| `call:accepted` | WebRTC answer received from the peer |
| `peer:negotiation:needed` / `peer:negotiation:final` / `peer:negotiation:final:done` | Renegotiation relay |
| `ice-candidate` | Incoming ICE candidate from the peer |
| `message:receive` | Incoming chat message |
| `skip` | Peer skipped the call |
| `media:permission:denied:remote` | Peer denied camera/mic access |
| `user:disconnected:auto_skip` | Peer disconnected, reloaded, or closed their tab |
| `error:call` | Signaling error occurred |
| `waiting:stopped` | Confirmation that the user left the queue |

---

## Security & Privacy

### Authentication

- JWT-based sessions, signed with a server-side secret
- Tokens delivered via httpOnly cookies to reduce exposure to XSS
- CORS restricted to an explicit allow-list of frontend origins

### Data Protection

- Passwords hashed with `bcryptjs` before storage — plaintext passwords are never persisted
- No call content (video, audio, or chat messages) is stored on the server; media is peer-to-peer and chat is relayed, not persisted
- Rate limiting on auth routes to reduce brute-force risk

### Access Control

- All non-auth REST routes require a valid JWT
- Socket-level state (queue, email-to-socket maps) is cleaned up on disconnect, error, or explicit logout from the queue

---

## Limitations & Future Work

### Current Limitations

Technical

- Matchmaking queue is in-memory, so it does not survive a server restart and does not scale across multiple backend instances
- Only STUN servers are configured — no TURN server, so calls between peers on restrictive/symmetric NATs may fail to connect
- No persistent chat history — messages exist only for the duration of the call

Features

- No in-call mute or camera-toggle controls
- No screen sharing
- No reporting/moderation tools for abusive users
- No interest-based or filtered matching — pairing is fully random

### Future Improvements

1: Call Quality & Scale

- Add a TURN server for reliable connectivity behind restrictive NATs
- Move the matchmaking queue to Redis for multi-instance scaling
- Add connection quality indicators and automatic reconnect handling

2: User Experience

- In-call mute, camera toggle, and screen share
- Interest-based or tag-based matching
- Persisted chat history per session

3: Trust & Safety

- Reporting and blocking tools
- Admin moderation dashboard
- Optional identity verification for closed communities (for example, campus email domains)

---



**KTIN** - NITK's first video calling website

</div>
