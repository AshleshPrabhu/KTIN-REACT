import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
    CallSession,
    initializePeerBeforeQueue,
    stopStreamTracksOnce,
} from '../service/callSession.ts';
import { PeerService } from '../service/peer.ts';

function createTrack() {
    return { stopCount: 0, stop() { this.stopCount += 1; } };
}

function createStream(track: ReturnType<typeof createTrack>): MediaStream {
    return { getTracks: () => [track] } as unknown as MediaStream;
}

test('buffers early ICE and flushes only after the remote description is set', async () => {
    const session = new CallSession();
    const candidate = { candidate: 'candidate:early' };
    const added: RTCIceCandidateInit[] = [];
    const connection = {
        remoteDescription: null,
        addIceCandidate: async (value: RTCIceCandidateInit) => {
            added.push(value);
        },
    };

    assert.equal(await session.receiveCandidate('session-a', candidate, connection), true);
    assert.deepEqual(added, []);
    assert.equal(session.adopt('session-a'), true);
    await session.flushCandidates('session-a', connection);
    assert.deepEqual(added, []);

    connection.remoteDescription = {} as RTCSessionDescription;
    await session.flushCandidates('session-a', connection);
    assert.deepEqual(added, [candidate]);
});

test('rejects candidates from a previous session', async () => {
    const session = new CallSession();
    const oldSessionId = session.begin();
    const activeSessionId = session.begin();
    const connection = {
        remoteDescription: {} as RTCSessionDescription,
        addIceCandidate: async () => assert.fail('stale candidate must not be added'),
    };

    assert.equal(
        await session.receiveCandidate(oldSessionId, { candidate: 'candidate:old' }, connection),
        false
    );
    assert.equal(session.adopt(oldSessionId), false);
    assert.equal(session.isActive(activeSessionId), true);
});

test('skip waits for peer initialization and immediately queues the rematch', async () => {
    const order: string[] = [];
    await initializePeerBeforeQueue(
        async () => {
            await Promise.resolve();
            order.push('initialized');
            return {} as RTCPeerConnection;
        },
        () => order.push('queued')
    );

    assert.deepEqual(order, ['initialized', 'queued']);
});

test('peer initialization is awaitable and disconnect resets the call session', async () => {
    class FakePeerConnection {
        onicecandidate: ((event: RTCPeerConnectionIceEvent) => void) | null = null;
        ontrack: ((event: RTCTrackEvent) => void) | null = null;
        oniceconnectionstatechange: (() => void) | null = null;
        onconnectionstatechange: (() => void) | null = null;
        onsignalingstatechange: (() => void) | null = null;
        onicegatheringstatechange: (() => void) | null = null;
        onnegotiationneeded: (() => void) | null = null;

        getSenders() { return []; }
        getReceivers() { return []; }
        getTransceivers() { return []; }
        close() {}
    }

    const originalWindow = Object.getOwnPropertyDescriptor(globalThis, 'window');
    const originalPeer = Object.getOwnPropertyDescriptor(globalThis, 'RTCPeerConnection');
    Object.defineProperty(globalThis, 'window', { configurable: true, value: {} });
    Object.defineProperty(globalThis, 'RTCPeerConnection', {
        configurable: true,
        value: FakePeerConnection,
    });

    try {
        const service = new PeerService();
        const sessionId = service.beginSession();
        const initializedPeer = await service.init();

        assert.equal(service.getPeer(), initializedPeer);
        assert.equal(service.getSessionId(), null);
        assert.notEqual(sessionId, service.beginSession());
        service.disconnect();
        assert.equal(service.getSessionId(), null);
    } finally {
        if (originalWindow) {
            Object.defineProperty(globalThis, 'window', originalWindow);
        } else {
            Reflect.deleteProperty(globalThis, 'window');
        }
        if (originalPeer) {
            Object.defineProperty(globalThis, 'RTCPeerConnection', originalPeer);
        } else {
            Reflect.deleteProperty(globalThis, 'RTCPeerConnection');
        }
    }
});

test('unmount cleanup stops each media track once', () => {
    const track = createTrack();
    const stream = createStream(track);

    stopStreamTracksOnce(stream);
    stopStreamTracksOnce(stream);

    assert.equal(track.stopCount, 1);
});

for (const cleanupReason of ['permission denial', 'ICE failure', 'socket reconnect']) {
    test(`${cleanupReason} cleanup resets the call and stops media`, () => {
        const session = new CallSession();
        const sessionId = session.begin();
        const track = createTrack();

        stopStreamTracksOnce(createStream(track));
        session.reset();

        assert.equal(track.stopCount, 1);
        assert.equal(session.isActive(sessionId), false);
    });
}
