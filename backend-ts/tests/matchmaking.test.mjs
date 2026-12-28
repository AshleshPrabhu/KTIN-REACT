import assert from 'node:assert/strict';
import http from 'node:http';
import { createRequire } from 'node:module';
import { after, before, describe, it } from 'node:test';

const require = createRequire(import.meta.url);
const jwt = require('jsonwebtoken');
const { Server } = require('socket.io');
const { io: ioClient } = require('socket.io-client');

const { registerSocketHandlers } = require('../dist/socket/registerSocketHandlers.js');
const {
    addToQueue,
    createMatch,
    getActiveRoomBySocketId,
    getEmailBySocketId,
    getMatchByRoom,
    getQueue,
    getSocketIdByEmail,
    removeFromQueueAt,
    removeFromQueueByEmail,
    removeFromQueueBySocketId,
    removeMatchByRoom,
    removeQueueEntryOwnedBy,
    updateQueueUser,
} = require('../dist/services/matchmaking.service.js');
const { cleanupSocketOnDisconnect } = require('../dist/services/socket-cleanup.service.js');

const TEST_SECRET = 'test-secret-for-matchmaking-suite-only';

const USERS = new Map([
    ['mm-a', { id: 'mm-a', name: 'Alice', email: 'mm-alice@example.com' }],
    ['mm-b', { id: 'mm-b', name: 'Bob', email: 'mm-bob@example.com' }],
    ['mm-c', { id: 'mm-c', name: 'Charlie', email: 'mm-charlie@example.com' }],
    ['mm-d', { id: 'mm-d', name: 'Dana', email: 'mm-dana@example.com' }],
]);

function signToken(id) {
    return jwt.sign({ id }, TEST_SECRET, { algorithm: 'HS256', expiresIn: '1h' });
}

function waitForEvent(socket, event, timeoutMs = 2000) {
    return new Promise((resolve, reject) => {
        const timer = setTimeout(() => {
            socket.off(event, onEvent);
            reject(new Error(`Timed out waiting for event "${event}"`));
        }, timeoutMs);

        const onEvent = (payload) => {
            clearTimeout(timer);
            resolve(payload);
        };

        socket.once(event, onEvent);
    });
}

function expectNoEvent(socket, event, waitMs = 200) {
    return new Promise((resolve, reject) => {
        const onEvent = (payload) => {
            clearTimeout(timer);
            reject(new Error(`Unexpected event "${event}" received: ${JSON.stringify(payload)}`));
        };

        const timer = setTimeout(() => {
            socket.off(event, onEvent);
            resolve();
        }, waitMs);

        socket.once(event, onEvent);
    });
}

function collectEvents(socket, event) {
    const events = [];
    const listener = (payload) => events.push(payload);
    socket.on(event, listener);
    return {
        events,
        stop: () => socket.off(event, listener),
    };
}

function delay(ms) {
    return new Promise((resolve) => setTimeout(resolve, ms));
}

describe('Matchmaking correctness', () => {
    let server;
    let io;
    let url;
    let originalSecret;
    const openClients = new Set();

    const connectUser = async (userId) => {
        const socket = ioClient(url, {
            transports: ['websocket'],
            forceNew: true,
            reconnection: false,
            extraHeaders: {
                Cookie: `token=${signToken(userId)}`,
            },
        });
        openClients.add(socket);

        await new Promise((resolve, reject) => {
            const onConnect = () => {
                socket.off('connect_error', onError);
                resolve();
            };
            const onError = (err) => {
                socket.off('connect', onConnect);
                reject(err);
            };
            socket.once('connect', onConnect);
            socket.once('connect_error', onError);
        });

        return socket;
    };

    const queueUser = async (socket, expectedEvent = 'user:added') => {
        const ack = waitForEvent(socket, expectedEvent);
        socket.emit('add:queue', {});
        return ack;
    };

    const joinRoom = async (socket, room) => {
        const ack = waitForEvent(socket, 'room:join:success');
        socket.emit('room:join', { room });
        return ack;
    };

    const closeClients = async () => {
        for (const client of openClients) {
            client.disconnect();
        }
        openClients.clear();
        await delay(100);
    };

    const getRoomSize = (room) => io.sockets.adapter.rooms.get(room)?.size ?? 0;

    before(async () => {
        originalSecret = process.env.TOKEN_SECRET;
        process.env.TOKEN_SECRET = TEST_SECRET;

        server = http.createServer();
        io = new Server(server, {
            cors: { origin: true, credentials: true },
        });
        registerSocketHandlers(io, {
            findUserById: async (id) => USERS.get(id) ?? null,
        });

        await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
        const addr = server.address();
        url = `http://127.0.0.1:${addr.port}`;
    });

    after(async () => {
        await closeClients();
        process.env.TOKEN_SECRET = originalSecret;
        await new Promise((resolve) => io.close(resolve));
        if (server.listening) {
            await new Promise((resolve) => server.close(resolve));
        }
    });

    it('two users create exactly one pair with two distinct sockets', async () => {
        try {
            const a = await connectUser('mm-a');
            const b = await connectUser('mm-b');

            const aPairs = collectEvents(a, 'pair:found');
            const bPairs = collectEvents(b, 'pair:found');

            await queueUser(a);
            await queueUser(b);

            const aFound = waitForEvent(a, 'pair:found');
            const bFound = waitForEvent(b, 'pair:found');
            b.emit('find:pair', {});
            const [pa, pb] = await Promise.all([aFound, bFound]);

            await delay(150);

            assert.equal(aPairs.events.length, 1);
            assert.equal(bPairs.events.length, 1);
            assert.equal(pa.room, pb.room);
            assert.equal(pa.id, b.id);
            assert.equal(pb.id, a.id);
            assert.notEqual(pa.id, pb.id);
            assert.notEqual(pa.num, pb.num);
            assert.equal(getQueue().length, 0);

            const match = getMatchByRoom(pa.room);
            assert.ok(match);
            assert.equal(match.members.size, 2);
            assert.ok(match.members.has(a.id));
            assert.ok(match.members.has(b.id));
            assert.equal(getActiveRoomBySocketId(a.id), pa.room);
            assert.equal(getActiveRoomBySocketId(b.id), pa.room);

            await Promise.all([joinRoom(a, pa.room), joinRoom(b, pa.room)]);
            assert.equal(getRoomSize(pa.room), 2);

            aPairs.stop();
            bPairs.stop();
        } finally {
            await closeClients();
        }
    });

    it('duplicate find:pair does not create another pair', async () => {
        try {
            const a = await connectUser('mm-a');
            const b = await connectUser('mm-b');
            const c = await connectUser('mm-c');

            const aPairs = collectEvents(a, 'pair:found');
            const bPairs = collectEvents(b, 'pair:found');
            const cPairs = collectEvents(c, 'pair:found');

            await queueUser(a);
            await queueUser(b);

            const aFound = waitForEvent(a, 'pair:found');
            const bFound = waitForEvent(b, 'pair:found');
            a.emit('find:pair', {});
            a.emit('find:pair', {});
            const [pa, pb] = await Promise.all([aFound, bFound]);

            await queueUser(c);
            const aErr = waitForEvent(a, 'pair:error');
            const bErr = waitForEvent(b, 'pair:error');
            a.emit('find:pair', {});
            b.emit('find:pair', {});
            await Promise.all([aErr, bErr]);

            await delay(150);

            assert.equal(aPairs.events.length, 1);
            assert.equal(bPairs.events.length, 1);
            assert.equal(cPairs.events.length, 0);
            assert.equal(pa.room, pb.room);
            assert.equal(getActiveRoomBySocketId(a.id), pa.room);
            assert.equal(getActiveRoomBySocketId(b.id), pa.room);
            assert.equal(getActiveRoomBySocketId(c.id), undefined);
            assert.deepEqual(
                getQueue().map((entry) => entry.socketId),
                [c.id]
            );

            aPairs.stop();
            bPairs.stop();
            cPairs.stop();
        } finally {
            await closeClients();
        }
    });

    it('missing user does not remove another queue entry', async () => {
        try {
            const a = await connectUser('mm-a');
            const b = await connectUser('mm-b');

            await queueUser(a);
            assert.equal(getQueue().length, 1);

            const bErr = waitForEvent(b, 'pair:error');
            b.emit('find:pair', {});
            await bErr;

            assert.equal(getQueue().length, 1);
            assert.equal(getQueue()[0].socketId, a.id);

            removeFromQueueAt(-1);
            removeFromQueueAt(999);
            assert.equal(removeFromQueueByEmail('missing@example.com'), false);
            assert.equal(removeFromQueueBySocketId('missing-socket-id'), false);
            assert.equal(removeQueueEntryOwnedBy('mm-alice@example.com', 'wrong-socket-id'), false);
            assert.equal(getQueue().length, 1);
            assert.equal(getQueue()[0].socketId, a.id);

            await queueUser(a, 'user:updated');
            assert.equal(getQueue().length, 1);
            assert.equal(getQueue()[0].socketId, a.id);
        } finally {
            await closeClients();
        }
    });

    it('three users create one pair and one waiting user', async () => {
        try {
            const a = await connectUser('mm-a');
            const b = await connectUser('mm-b');
            const c = await connectUser('mm-c');

            const aPairs = collectEvents(a, 'pair:found');
            const bPairs = collectEvents(b, 'pair:found');
            const cPairs = collectEvents(c, 'pair:found');

            await queueUser(a);
            await queueUser(b);
            await queueUser(c);

            const aFound = waitForEvent(a, 'pair:found');
            const bFound = waitForEvent(b, 'pair:found');
            b.emit('find:pair', {});
            const [pa, pb] = await Promise.all([aFound, bFound]);

            const cWaiting = waitForEvent(c, 'pair:waiting');
            c.emit('find:pair', {});
            const waitingPayload = await cWaiting;

            await delay(150);

            assert.equal(aPairs.events.length, 1);
            assert.equal(bPairs.events.length, 1);
            assert.equal(cPairs.events.length, 0);
            assert.equal(pa.room, pb.room);
            assert.equal(waitingPayload.email, 'mm-charlie@example.com');
            assert.equal(getQueue().length, 1);
            assert.equal(getQueue()[0].socketId, c.id);
            assert.equal(getActiveRoomBySocketId(c.id), undefined);

            aPairs.stop();
            bPairs.stop();
            cPairs.stop();
        } finally {
            await closeClients();
        }
    });

    it('disconnect notifies only the correct peer and cleans room membership', async () => {
        try {
            const a = await connectUser('mm-a');
            const b = await connectUser('mm-b');
            const c = await connectUser('mm-c');
            const d = await connectUser('mm-d');

            await queueUser(a);
            await queueUser(b);
            const abFound = Promise.all([
                waitForEvent(a, 'pair:found'),
                waitForEvent(b, 'pair:found'),
            ]);
            b.emit('find:pair', {});
            const [fa] = await abFound;

            await queueUser(c);
            await queueUser(d);
            const cdFound = Promise.all([
                waitForEvent(c, 'pair:found'),
                waitForEvent(d, 'pair:found'),
            ]);
            d.emit('find:pair', {});
            const [fc] = await cdFound;

            await Promise.all([
                joinRoom(a, fa.room),
                joinRoom(b, fa.room),
                joinRoom(c, fc.room),
                joinRoom(d, fc.room),
            ]);

            const bAutoSkip = waitForEvent(b, 'user:disconnected:auto_skip');
            const cQuiet = expectNoEvent(c, 'user:disconnected:auto_skip', 200);
            const dQuiet = expectNoEvent(d, 'user:disconnected:auto_skip', 200);
            const disconnectedSocketId = a.id;

            a.disconnect();
            const payload = await bAutoSkip;
            await Promise.all([cQuiet, dQuiet]);

            assert.equal(payload.room, fa.room);
            assert.equal(payload.socketId, disconnectedSocketId);
            assert.equal(payload.email, 'mm-alice@example.com');
            assert.equal(getMatchByRoom(fa.room), undefined);
            assert.equal(getActiveRoomBySocketId(disconnectedSocketId), undefined);
            assert.equal(getActiveRoomBySocketId(b.id), undefined);
            assert.equal(getRoomSize(fa.room), 0);

            assert.ok(getMatchByRoom(fc.room));
            assert.equal(getActiveRoomBySocketId(c.id), fc.room);
            assert.equal(getActiveRoomBySocketId(d.id), fc.room);
            assert.equal(getRoomSize(fc.room), 2);
        } finally {
            await closeClients();
        }
    });

    it('disconnect notifies peer even before room:join completes', async () => {
        try {
            const a = await connectUser('mm-a');
            const b = await connectUser('mm-b');

            await queueUser(a);
            await queueUser(b);
            const found = Promise.all([
                waitForEvent(a, 'pair:found'),
                waitForEvent(b, 'pair:found'),
            ]);
            b.emit('find:pair', {});
            const [fa] = await found;

            const bAutoSkip = waitForEvent(b, 'user:disconnected:auto_skip');
            const disconnectedSocketId = a.id;
            a.disconnect();
            const payload = await bAutoSkip;

            assert.equal(payload.room, fa.room);
            assert.equal(payload.socketId, disconnectedSocketId);
            assert.equal(getMatchByRoom(fa.room), undefined);
            assert.equal(getActiveRoomBySocketId(disconnectedSocketId), undefined);
            assert.equal(getActiveRoomBySocketId(b.id), undefined);
        } finally {
            await closeClients();
        }
    });

    it('duplicate disconnect and stale socket disconnect do not corrupt state', async () => {
        try {
            const a1 = await connectUser('mm-a');
            const b = await connectUser('mm-b');
            const serverA1 = io.sockets.sockets.get(a1.id);
            assert.ok(serverA1);

            await queueUser(a1);
            await queueUser(b);

            const found = Promise.all([
                waitForEvent(a1, 'pair:found'),
                waitForEvent(b, 'pair:found'),
            ]);
            b.emit('find:pair', {});
            const [fa] = await found;

            await Promise.all([joinRoom(a1, fa.room), joinRoom(b, fa.room)]);

            const bAutoSkips = collectEvents(b, 'user:disconnected:auto_skip');
            cleanupSocketOnDisconnect(serverA1, 'transport close', io);
            cleanupSocketOnDisconnect(serverA1, 'transport close', io);
            await delay(100);

            assert.equal(bAutoSkips.events.length, 1);
            assert.equal(bAutoSkips.events[0].room, fa.room);
            assert.equal(getRoomSize(fa.room), 0);

            const a2 = await connectUser('mm-a');
            await queueUser(a2);
            await queueUser(b);

            const found2 = Promise.all([
                waitForEvent(a2, 'pair:found'),
                waitForEvent(b, 'pair:found'),
            ]);
            b.emit('find:pair', {});
            const [fa2] = await found2;

            cleanupSocketOnDisconnect(serverA1, 'stale close', io);
            await delay(100);

            assert.equal(bAutoSkips.events.length, 1);
            assert.ok(getMatchByRoom(fa2.room));
            assert.equal(getActiveRoomBySocketId(a2.id), fa2.room);
            assert.equal(getActiveRoomBySocketId(b.id), fa2.room);
            assert.equal(getSocketIdByEmail('mm-alice@example.com'), a2.id);
            assert.equal(getEmailBySocketId(a2.id), 'mm-alice@example.com');

            bAutoSkips.stop();
        } finally {
            await closeClients();
        }
    });

    it('skip does not duplicate cleanup and leaves room for both sockets', async () => {
        try {
            const a = await connectUser('mm-a');
            const b = await connectUser('mm-b');

            await queueUser(a);
            await queueUser(b);

            const found = Promise.all([
                waitForEvent(a, 'pair:found'),
                waitForEvent(b, 'pair:found'),
            ]);
            b.emit('find:pair', {});
            const [fa] = await found;

            await Promise.all([joinRoom(a, fa.room), joinRoom(b, fa.room)]);
            assert.equal(getRoomSize(fa.room), 2);

            const aSkips = collectEvents(a, 'skip');
            const bSkips = collectEvents(b, 'skip');

            const aSkipped = waitForEvent(a, 'skip');
            const bSkipped = waitForEvent(b, 'skip');
            a.emit('skip', { to: b.id, room: fa.room });
            b.emit('skip', { to: a.id, room: fa.room });
            a.emit('skip', { to: b.id, room: fa.room });
            await Promise.all([aSkipped, bSkipped]);
            await delay(150);

            assert.equal(aSkips.events.length, 1);
            assert.equal(bSkips.events.length, 1);
            assert.equal(getMatchByRoom(fa.room), undefined);
            assert.equal(getActiveRoomBySocketId(a.id), undefined);
            assert.equal(getActiveRoomBySocketId(b.id), undefined);
            assert.equal(getRoomSize(fa.room), 0);

            await queueUser(a);
            await queueUser(b);
            const found2 = Promise.all([
                waitForEvent(a, 'pair:found'),
                waitForEvent(b, 'pair:found'),
            ]);
            b.emit('find:pair', {});
            const [fa2] = await found2;
            await Promise.all([joinRoom(a, fa2.room), joinRoom(b, fa2.room)]);

            a.emit('skip', { to: b.id, room: fa.room });
            await delay(150);

            assert.equal(aSkips.events.length, 1);
            assert.equal(bSkips.events.length, 1);
            assert.ok(getMatchByRoom(fa2.room));
            assert.equal(getActiveRoomBySocketId(a.id), fa2.room);
            assert.equal(getActiveRoomBySocketId(b.id), fa2.room);
            assert.equal(getRoomSize(fa2.room), 2);

            aSkips.stop();
            bSkips.stop();
        } finally {
            await closeClients();
        }
    });

    it('enforces queue uniqueness and match invariants directly in matchmaking service', () => {
        const beforeLen = getQueue().length;
        try {
            addToQueue('inv-a@example.com', 'inv-sock-1');
            addToQueue('inv-a@example.com', 'inv-sock-1');
            addToQueue('inv-a@example.com', 'inv-sock-2');
            addToQueue('inv-b@example.com', 'inv-sock-2');

            const matchesForInv = getQueue().filter((entry) =>
                entry.email.startsWith('inv-')
            );
            assert.equal(matchesForInv.length, 1);
            assert.deepEqual(matchesForInv[0], {
                email: 'inv-b@example.com',
                socketId: 'inv-sock-2',
            });

            addToQueue('inv-a@example.com', 'inv-sock-1');
            updateQueueUser(
                getQueue().findIndex((entry) => entry.email === 'inv-b@example.com'),
                'inv-a@example.com',
                'inv-sock-1'
            );
            assert.equal(
                getQueue().filter((entry) => entry.email === 'inv-a@example.com').length,
                1
            );

            // Self-pairing by socketId, userId, or email must fail.
            assert.throws(() =>
                createMatch(
                    'inv-room-self-sock',
                    { socketId: 's1', userId: 'u1', email: 'u1@example.com', num: 0 },
                    { socketId: 's1', userId: 'u2', email: 'u2@example.com', num: 1 }
                )
            );
            assert.throws(() =>
                createMatch(
                    'inv-room-self-user',
                    { socketId: 's1', userId: 'u1', email: 'u1@example.com', num: 0 },
                    { socketId: 's2', userId: 'u1', email: 'u2@example.com', num: 1 }
                )
            );
            assert.throws(() =>
                createMatch(
                    'inv-room-self-email',
                    { socketId: 's1', userId: 'u1', email: 'u1@example.com', num: 0 },
                    { socketId: 's2', userId: 'u2', email: 'u1@example.com', num: 1 }
                )
            );

            // Valid match prevents either socket from receiving a second active match.
            const match = createMatch(
                'inv-room-valid',
                { socketId: 's1', userId: 'u1', email: 'u1@example.com', num: 0 },
                { socketId: 's2', userId: 'u2', email: 'u2@example.com', num: 1 }
            );
            assert.equal(match.members.size, 2);

            assert.throws(() =>
                createMatch(
                    'inv-room-second',
                    { socketId: 's1', userId: 'u1', email: 'u1@example.com', num: 0 },
                    { socketId: 's3', userId: 'u3', email: 'u3@example.com', num: 1 }
                )
            );
            assert.throws(() =>
                createMatch(
                    'inv-room-valid',
                    { socketId: 's3', userId: 'u3', email: 'u3@example.com', num: 0 },
                    { socketId: 's4', userId: 'u4', email: 'u4@example.com', num: 1 }
                )
            );
        } finally {
            removeMatchByRoom('inv-room-valid');
            removeFromQueueByEmail('inv-a@example.com');
            removeFromQueueByEmail('inv-b@example.com');
            assert.equal(getQueue().length, beforeLen);
        }
    });
});
