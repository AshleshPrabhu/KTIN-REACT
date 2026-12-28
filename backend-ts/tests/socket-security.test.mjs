import assert from 'node:assert/strict';
import http from 'node:http';
import { createRequire } from 'node:module';
import { after, before, describe, it } from 'node:test';

const require = createRequire(import.meta.url);
const jwt = require('jsonwebtoken');
const { Server } = require('socket.io');
const { io: ioClient } = require('socket.io-client');

const { registerSocketHandlers } = require('../dist/socket/registerSocketHandlers.js');
const { MAX_CHAT_MESSAGE_LENGTH } = require('../dist/socket/socketValidation.js');

const TEST_SECRET = 'test-secret-for-socket-security-suite-only';

const USERS = new Map([
    [
        'user-a',
        { id: 'user-a', name: 'Alice', email: 'alice@example.com' },
    ],
    [
        'user-b',
        { id: 'user-b', name: 'Bob', email: 'bob@example.com' },
    ],
    [
        'user-c',
        { id: 'user-c', name: 'Charlie', email: 'charlie@example.com' },
    ],
]);

function signToken(id, secret = TEST_SECRET) {
    return jwt.sign({ id }, secret, { algorithm: 'HS256', expiresIn: '1h' });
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

describe('Socket.IO security', () => {
    let server;
    let io;
    let url;
    let originalSecret;
    const openClients = new Set();

    const connectClient = async ({ cookie, extraHeaders = {}, auth } = {}) => {
        const headers = { ...extraHeaders };
        if (cookie !== undefined) {
            headers.Cookie = cookie;
        }

        const socket = ioClient(url, {
            transports: ['websocket'],
            forceNew: true,
            reconnection: false,
            extraHeaders: headers,
            ...(auth ? { auth } : {}),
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

    const connectUser = async (userId) => {
        const token = signToken(userId);
        return connectClient({ cookie: `token=${token}` });
    };

    const closeClients = async () => {
        for (const client of openClients) {
            client.disconnect();
        }
        openClients.clear();
        await new Promise((resolve) => setTimeout(resolve, 100));
    };

    const pairAndJoinTwoUsers = async () => {
        const a = await connectUser('user-a');
        const b = await connectUser('user-b');

        const aAdded = waitForEvent(a, 'user:added');
        const bAdded = waitForEvent(b, 'user:added');
        a.emit('add:queue', {});
        b.emit('add:queue', {});
        await Promise.all([aAdded, bAdded]);

        const aFoundPromise = waitForEvent(a, 'pair:found');
        const bFoundPromise = waitForEvent(b, 'pair:found');
        b.emit('find:pair', {});
        const [aFound, bFound] = await Promise.all([aFoundPromise, bFoundPromise]);

        assert.equal(aFound.room, bFound.room);
        const room = aFound.room;

        const aJoinOk = waitForEvent(a, 'room:join:success');
        const bJoinOk = waitForEvent(b, 'room:join:success');
        a.emit('room:join', { room });
        b.emit('room:join', { room });
        const [aJoined, bJoined] = await Promise.all([aJoinOk, bJoinOk]);

        const caller = aJoined.num === 1 ? a : b;
        const callee = aJoined.num === 1 ? b : a;
        const callerEmail = aJoined.num === 1 ? 'alice@example.com' : 'bob@example.com';
        const calleeEmail = aJoined.num === 1 ? 'bob@example.com' : 'alice@example.com';

        return { a, b, caller, callee, callerEmail, calleeEmail, room };
    };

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

    it('rejects unauthenticated socket connections', async () => {
        const origError = console.error;
        console.error = () => {};
        const invalidToken = 'totally-invalid-jwt-value';

        try {
            await assert.rejects(() => connectClient(), /Authentication required|Unauthorized/);
            await assert.rejects(
                () => connectClient({ cookie: 'token=' }),
                /Authentication required|Unauthorized/
            );
            await assert.rejects(
                () => connectClient({ cookie: `token=${invalidToken}` }),
                /Unauthorized/
            );
            await assert.rejects(
                () => connectClient({ cookie: `token=${signToken('user-a', 'wrong-secret')}` }),
                /Unauthorized/
            );
            await assert.rejects(
                () => connectClient({ cookie: `token=${signToken('non-existent-user')}` }),
                /Unauthorized/
            );
            await assert.rejects(
                () =>
                    connectClient({
                        extraHeaders: { Authorization: `Bearer ${signToken('user-a')}` },
                    }),
                /Authentication required|Unauthorized/
            );
            await assert.rejects(
                () => connectClient({ auth: { token: signToken('user-a') } }),
                /Authentication required|Unauthorized/
            );
        } finally {
            console.error = origError;
            await closeClients();
        }
    });

    it('ignores spoofed client-provided email values and uses verified socket identity', async () => {
        try {
            const a = await connectUser('user-a');
            const b = await connectUser('user-b');

            const bAddedPromise = waitForEvent(b, 'user:added');
            b.emit('add:queue', { email: 'alice@example.com' });
            const bAdded = await bAddedPromise;
            assert.equal(bAdded.email, 'bob@example.com');
            assert.equal(bAdded.socketId, b.id);

            const aAddedPromise = waitForEvent(a, 'user:added');
            a.emit('add:queue', { email: 'bob@example.com' });
            const aAdded = await aAddedPromise;
            assert.equal(aAdded.email, 'alice@example.com');
            assert.equal(aAdded.socketId, a.id);

            const aStoppedPromise = waitForEvent(a, 'waiting:stopped');
            a.emit('stop:waiting', { email: 'bob@example.com' });
            const aStopped = await aStoppedPromise;
            assert.equal(aStopped.email, 'alice@example.com');

            const aReadded = waitForEvent(a, 'user:added');
            a.emit('add:queue', { email: 'spoof@example.com' });
            const readdedPayload = await aReadded;
            assert.equal(readdedPayload.email, 'alice@example.com');

            const aFoundPromise = waitForEvent(a, 'pair:found');
            const bFoundPromise = waitForEvent(b, 'pair:found');
            b.emit('find:pair', { email: 'alice@example.com' });
            const [aFound, bFound] = await Promise.all([aFoundPromise, bFoundPromise]);

            assert.equal(aFound.email, 'bob@example.com');
            assert.equal(bFound.email, 'alice@example.com');
            assert.equal(aFound.room, bFound.room);

            const aJoinPromise = waitForEvent(a, 'room:join:success');
            a.emit('room:join', {
                room: aFound.room,
                email: 'hacker@example.com',
                peerEmail: 'victim@example.com',
            });
            const aJoined = await aJoinPromise;
            assert.deepEqual(aJoined.participants, ['alice@example.com', 'bob@example.com']);
            assert.equal(aJoined.remoteUser.email, 'bob@example.com');
        } finally {
            await closeClients();
        }
    });

    it('rejects invalid chat payloads', async () => {
        try {
            const { a, b } = await pairAndJoinTwoUsers();

            const invalidPayloads = [
                null,
                'hello',
                { to: b.id, message: 'plain string not allowed' },
                { to: b.id, message: { text: '' } },
                { to: b.id, message: { text: '    ' } },
                { to: b.id, message: { text: 123 } },
                { to: b.id, message: null },
                { to: '', message: { text: 'hi' } },
                { to: a.id, message: { text: 'self message' } },
            ];

            for (const payload of invalidPayloads) {
                const errPromise = waitForEvent(a, 'socket:error');
                const noMsgPromise = expectNoEvent(b, 'message:receive', 80);
                a.emit('message:send', payload);
                const err = await errPromise;
                assert.equal(err.event, 'message:send');
                assert.ok(err.code === 'INVALID_PAYLOAD' || err.code === 'FORBIDDEN');
                await noMsgPromise;
            }
        } finally {
            await closeClients();
        }
    });

    it('rejects oversized chat messages and accepts messages at the limit', async () => {
        try {
            const { a, b } = await pairAndJoinTwoUsers();

            const oversizedText = 'x'.repeat(MAX_CHAT_MESSAGE_LENGTH + 1);
            const errPromise = waitForEvent(a, 'socket:error');
            const noMsgPromise = expectNoEvent(b, 'message:receive', 150);
            a.emit('message:send', {
                to: b.id,
                message: { text: oversizedText, time: '10:00 AM' },
            });
            const err = await errPromise;
            assert.equal(err.event, 'message:send');
            assert.equal(err.code, 'INVALID_PAYLOAD');
            await noMsgPromise;

            const exactLimitText = 'y'.repeat(MAX_CHAT_MESSAGE_LENGTH);
            const msgPromise = waitForEvent(b, 'message:receive');
            a.emit('message:send', {
                to: b.id,
                message: { text: exactLimitText, time: '10:01 AM' },
            });
            const received = await msgPromise;
            assert.equal(received.message.text, exactLimitText);
            assert.equal(received.message.sender, 'remote');
        } finally {
            await closeClients();
        }
    });

    it('rejects unauthorized room joins', async () => {
        try {
            const { room } = await pairAndJoinTwoUsers();
            const c = await connectUser('user-c');

            const errExisting = waitForEvent(c, 'socket:error');
            const noJoinedExisting = expectNoEvent(c, 'room:join:success', 150);
            c.emit('room:join', { room });
            const err1 = await errExisting;
            assert.equal(err1.event, 'room:join');
            assert.equal(err1.code, 'FORBIDDEN');
            await noJoinedExisting;

            const errForged = waitForEvent(c, 'socket:error');
            const noJoinedForged = expectNoEvent(c, 'room:join:success', 150);
            c.emit('room:join', { room: 'forged-room-id' });
            const err2 = await errForged;
            assert.equal(err2.event, 'room:join');
            assert.equal(err2.code, 'FORBIDDEN');
            await noJoinedForged;
        } finally {
            await closeClients();
        }
    });

    it('rejects signaling, chat, typing, skip, and disconnect from unrelated sockets', async () => {
        try {
            const { a, b, room } = await pairAndJoinTwoUsers();
            const c = await connectUser('user-c');

            const checks = [
                ['user:call', { to: b.id, offer: { type: 'offer', sdp: 'v=0' } }, b, 'incomming:call'],
                ['call:accepted', { to: a.id, ans: { type: 'answer', sdp: 'v=0' } }, a, 'call:accepted'],
                ['ice-candidate', { to: b.id, candidate: { candidate: 'candidate:1 1 udp 1 127.0.0.1 9 typ host' } }, b, 'ice-candidate'],
                ['message:send', { to: b.id, message: { text: 'intruder!' } }, b, 'message:receive'],
                ['typing', { to: b.id }, b, 'typing'],
                ['skip', { to: b.id, room }, b, 'skip'],
                ['disconnect:call', { room, remote: b.id, isStop: true }, b, 'user:disconnected:auto_skip'],
            ];

            for (const [event, payload, victim, victimEvent] of checks) {
                const errPromise = waitForEvent(c, 'socket:error');
                const victimQuiet = expectNoEvent(victim, victimEvent, 80);
                c.emit(event, payload);
                const err = await errPromise;
                assert.equal(err.event, event);
                assert.equal(err.code, 'FORBIDDEN');
                await victimQuiet;
            }
        } finally {
            await closeClients();
        }
    });

    it('rejects malformed payloads on validated events', async () => {
        try {
            const { a, b, room } = await pairAndJoinTwoUsers();

            const cases = [
                ['add:queue', 'not-an-object'],
                ['find:pair', [1, 2, 3]],
                ['room:join', { room: '   ' }],
                ['user:call', { to: b.id, offer: { type: 'answer', sdp: 'v=0' } }],
                ['call:accepted', { to: b.id, ans: { type: 'offer', sdp: 'v=0' } }],
                ['ice-candidate', { to: b.id, candidate: { candidate: 'c', sdpMLineIndex: -1 } }],
                ['typing', { to: null }],
                ['skip', { room: '' }],
                ['disconnect:call', { room, isStop: 'yes' }],
            ];

            for (const [event, payload] of cases) {
                const errPromise = waitForEvent(a, 'socket:error');
                a.emit(event, payload);
                const err = await errPromise;
                assert.equal(err.event, event);
                assert.equal(err.code, 'INVALID_PAYLOAD');
            }
        } finally {
            await closeClients();
        }
    });

    it('preserves valid two-user signaling, chat, skip, and disconnect flows', async () => {
        try {
            const { caller, callee, callerEmail, calleeEmail, room } = await pairAndJoinTwoUsers();

            const offerReceived = waitForEvent(callee, 'incomming:call');
            caller.emit('user:call', {
                to: callee.id,
                offer: { type: 'offer', sdp: 'v=0\r\n' },
            });
            const incoming = await offerReceived;
            assert.equal(incoming.id, caller.id);
            assert.equal(incoming.email, callerEmail);
            assert.deepEqual(incoming.offer, { type: 'offer', sdp: 'v=0\r\n' });

            const answerReceived = waitForEvent(caller, 'call:accepted');
            const answerAck = waitForEvent(callee, 'call:accepted:urs');
            callee.emit('call:accepted', {
                to: caller.id,
                ans: { type: 'answer', sdp: 'v=0\r\n' },
            });
            const [accepted, ack] = await Promise.all([answerReceived, answerAck]);
            assert.equal(accepted.id, callee.id);
            assert.equal(accepted.email, calleeEmail);
            assert.deepEqual(accepted.ans, { type: 'answer', sdp: 'v=0\r\n' });
            assert.equal(ack.id, callee.id);

            const iceReceived = waitForEvent(callee, 'ice-candidate');
            caller.emit('ice-candidate', {
                to: callee.id,
                candidate: {
                    candidate: 'candidate:1 1 udp 2122260223 192.0.2.1 54321 typ host',
                    sdpMid: '0',
                    sdpMLineIndex: 0,
                },
            });
            const ice = await iceReceived;
            assert.equal(ice.candidate.sdpMid, '0');
            assert.equal(ice.candidate.sdpMLineIndex, 0);

            const typingReceived = waitForEvent(callee, 'typing');
            caller.emit('typing', { to: callee.id });
            await typingReceived;

            const chatReceived = waitForEvent(callee, 'message:receive');
            caller.emit('message:send', {
                to: callee.id,
                message: { text: 'Hello!', time: '12:00 PM', sender: 'user' },
            });
            const chat = await chatReceived;
            assert.deepEqual(chat.message, {
                text: 'Hello!',
                time: '12:00 PM',
                sender: 'remote',
            });

            const callerSkip = waitForEvent(caller, 'skip');
            const calleeSkip = waitForEvent(callee, 'skip');
            caller.emit('skip', { to: callee.id, room });
            const [cs, es] = await Promise.all([callerSkip, calleeSkip]);
            assert.equal(cs.room, room);
            assert.equal(es.room, room);

            const afterSkipErr = waitForEvent(caller, 'socket:error');
            const calleeQuiet = expectNoEvent(callee, 'message:receive', 150);
            caller.emit('message:send', {
                to: callee.id,
                message: { text: 'after skip' },
            });
            const skipErr = await afterSkipErr;
            assert.equal(skipErr.code, 'FORBIDDEN');
            await calleeQuiet;

            const pair2 = await pairAndJoinTwoUsers();
            const peerAutoSkip = waitForEvent(pair2.callee, 'user:disconnected:auto_skip');
            const callerDisconnectAck = waitForEvent(pair2.caller, 'disconnect:call');
            pair2.caller.emit('disconnect:call', {
                user: 'spoof@example.com',
                remote: pair2.callee.id,
                room: pair2.room,
                isStop: true,
            });
            const [autoSkip] = await Promise.all([peerAutoSkip, callerDisconnectAck]);
            assert.equal(autoSkip.room, pair2.room);
            assert.equal(autoSkip.reason, 'stop');
        } finally {
            await closeClients();
        }
    });
});
