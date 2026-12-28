export interface CandidatePeerConnection {
    remoteDescription: RTCSessionDescription | null;
    addIceCandidate(candidate: RTCIceCandidateInit): Promise<void>;
}

const stoppedTracks = new WeakSet<MediaStreamTrack>();

export class CallSession {
    private activeSessionId: string | null = null;
    private pendingCandidates = new Map<string, RTCIceCandidateInit[]>();
    private retiredSessionIds = new Set<string>();

    begin(): string {
        this.retireActiveSession();
        let sessionId = createSessionId();
        while (this.retiredSessionIds.has(sessionId)) {
            sessionId = createSessionId();
        }
        this.activeSessionId = sessionId;
        this.pendingCandidates.clear();
        return this.activeSessionId;
    }

    adopt(sessionId: string): boolean {
        if (this.retiredSessionIds.has(sessionId)) {
            return false;
        }
        if (this.activeSessionId && this.activeSessionId !== sessionId) {
            return false;
        }

        this.activeSessionId = sessionId;
        for (const candidateSessionId of this.pendingCandidates.keys()) {
            if (candidateSessionId !== sessionId) {
                this.pendingCandidates.delete(candidateSessionId);
            }
        }
        return true;
    }

    get currentId(): string | null {
        return this.activeSessionId;
    }

    isActive(sessionId: string): boolean {
        return this.activeSessionId === sessionId;
    }

    async receiveCandidate(
        sessionId: string,
        candidate: RTCIceCandidateInit,
        peerConnection: CandidatePeerConnection | null
    ): Promise<boolean> {
        if (this.retiredSessionIds.has(sessionId)) {
            return false;
        }
        if (this.activeSessionId && this.activeSessionId !== sessionId) {
            return false;
        }

        if (!this.activeSessionId) {
            this.bufferCandidate(sessionId, candidate);
            return true;
        }

        if (!peerConnection?.remoteDescription) {
            this.bufferCandidate(sessionId, candidate);
            return true;
        }

        await peerConnection.addIceCandidate(candidate);
        return true;
    }

    async flushCandidates(
        sessionId: string,
        peerConnection: CandidatePeerConnection
    ): Promise<void> {
        if (!this.isActive(sessionId) || !peerConnection.remoteDescription) {
            return;
        }

        const candidates = this.pendingCandidates.get(sessionId) ?? [];
        while (candidates.length > 0) {
            if (!this.isActive(sessionId)) {
                return;
            }
            await peerConnection.addIceCandidate(candidates[0]);
            candidates.shift();
        }
        this.pendingCandidates.delete(sessionId);
    }

    reset(): void {
        this.retireActiveSession();
        this.activeSessionId = null;
        this.pendingCandidates.clear();
    }

    private retireActiveSession(): void {
        if (!this.activeSessionId) return;
        this.retiredSessionIds.add(this.activeSessionId);
    }

    private bufferCandidate(sessionId: string, candidate: RTCIceCandidateInit): void {
        const candidates = this.pendingCandidates.get(sessionId) ?? [];
        candidates.push(candidate);
        this.pendingCandidates.set(sessionId, candidates);
    }
}

export function createSessionId(): string {
    if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
        return crypto.randomUUID();
    }
    return `${Date.now()}-${Math.random().toString(36).slice(2)}`;
}

export async function initializePeerBeforeQueue(
    initializePeer: () => Promise<RTCPeerConnection>,
    enqueue: () => void
): Promise<void> {
    await initializePeer();
    enqueue();
}

export function stopTrackOnce(track: MediaStreamTrack | null): void {
    if (!track || stoppedTracks.has(track)) return;
    stoppedTracks.add(track);
    try {
        track.stop();
    } catch (error) {
        stoppedTracks.delete(track);
        console.error('Error stopping track:', error);
    }
}

export function stopStreamTracksOnce(stream: MediaStream | null): void {
    if (!stream) return;
    stream.getTracks().forEach(stopTrackOnce);
}
