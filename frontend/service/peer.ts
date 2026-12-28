import { CallSession, stopTrackOnce } from './callSession.ts';

export class PeerService {
    private peer: RTCPeerConnection | null = null;
    private icecandidates = new Set<string>();
    private readonly session = new CallSession();

    constructor() {
        if (typeof window !== 'undefined') {
            this.initializePeer();
        }
    }

    private initializePeer(): RTCPeerConnection {
        const peerConnection = new RTCPeerConnection({
            iceServers: [
                {
                    urls: ['stun:stun.l.google.com:19302', 'stun:global.stun.twilio.com:3478'],
                },
            ],
        });
        this.peer = peerConnection;
        this.icecandidates.clear();

        peerConnection.onicecandidate = (event) => {
            if (this.peer !== peerConnection || !event.candidate) return;
            const candidate = JSON.stringify(event.candidate);
            if (this.icecandidates.has(candidate)) {
                console.log('Duplicate ICE candidate ignored.');
                return;
            }
            this.icecandidates.add(candidate);
        };

        peerConnection.oniceconnectionstatechange = () => {
            if (this.peer === peerConnection) {
                console.log('ICE Connection State:', peerConnection.iceConnectionState);
            }
        };

        return peerConnection;
    }

    public async init(): Promise<RTCPeerConnection> {
        this.disconnect();
        return this.initializePeer();
    }

    public beginSession(): string {
        return this.session.begin();
    }

    public adoptSession(sessionId: string): boolean {
        return this.session.adopt(sessionId);
    }

    public getSessionId(): string | null {
        return this.session.currentId;
    }

    public isSessionActive(sessionId: string): boolean {
        return this.session.isActive(sessionId);
    }

    public disconnect(): void {
        const peerConnection = this.peer;
        this.session.reset();
        this.icecandidates.clear();
        if (!peerConnection) return;

        this.peer = null;
        peerConnection.onicecandidate = null;
        peerConnection.ontrack = null;
        peerConnection.oniceconnectionstatechange = null;
        peerConnection.onconnectionstatechange = null;
        peerConnection.onsignalingstatechange = null;
        peerConnection.onicegatheringstatechange = null;
        peerConnection.onnegotiationneeded = null;

        try {
            peerConnection.getSenders().forEach((sender) => stopTrackOnce(sender.track));
            peerConnection.getReceivers().forEach((receiver) => stopTrackOnce(receiver.track));
            peerConnection.getTransceivers().forEach((transceiver) => transceiver.stop());
        } catch (error) {
            console.error('Error stopping peer media:', error);
        }
        try {
            peerConnection.close();
        } catch (error) {
            console.error('Error closing peer connection:', error);
        }
    }

    async addIceCandidate(
        candidate: RTCIceCandidateInit,
        sessionId: string
    ): Promise<boolean> {
        const peerConnection = this.getPeer(sessionId);
        return this.session.receiveCandidate(sessionId, candidate, peerConnection);
    }

    private async flushCandidates(
        peerConnection: RTCPeerConnection,
        sessionId: string
    ): Promise<void> {
        await this.session.flushCandidates(sessionId, peerConnection);
    }

    async getAnswer(
        offer: RTCSessionDescriptionInit,
        sessionId: string
    ): Promise<RTCSessionDescriptionInit | undefined> {
        const peerConnection = this.getPeer(sessionId);
        if (!peerConnection) return undefined;

        try {
            await peerConnection.setRemoteDescription(new RTCSessionDescription(offer));
            if (this.peer !== peerConnection || !this.session.isActive(sessionId)) return undefined;
            await this.flushCandidates(peerConnection, sessionId);
            const answer = await peerConnection.createAnswer();
            if (this.peer !== peerConnection || !this.session.isActive(sessionId)) return undefined;
            await peerConnection.setLocalDescription(answer);
            return this.peer === peerConnection ? peerConnection.localDescription ?? undefined : undefined;
        } catch (error) {
            console.error('Error creating answer:', error);
            throw error;
        }
    }

    async setLocalDescription(
        answer: RTCSessionDescriptionInit,
        sessionId: string
    ): Promise<void> {
        const peerConnection = this.getPeer(sessionId);
        if (!peerConnection || peerConnection.signalingState !== 'have-local-offer') return;

        try {
            await peerConnection.setRemoteDescription(new RTCSessionDescription(answer));
            if (this.peer !== peerConnection || !this.session.isActive(sessionId)) return;
            await this.flushCandidates(peerConnection, sessionId);
        } catch (error) {
            console.error('Error setting remote description:', error);
            throw error;
        }
    }

    async getOffer(sessionId: string): Promise<RTCSessionDescriptionInit | undefined> {
        const peerConnection = this.getPeer(sessionId);
        if (!peerConnection) return undefined;

        try {
            const offer = await peerConnection.createOffer();
            if (this.peer !== peerConnection || !this.session.isActive(sessionId)) return undefined;
            await peerConnection.setLocalDescription(offer);
            return this.peer === peerConnection ? peerConnection.localDescription ?? undefined : undefined;
        } catch (error) {
            console.error('Error creating offer:', error);
            throw error;
        }
    }

    getPeer(sessionId?: string): RTCPeerConnection | null {
        if (sessionId && !this.session.isActive(sessionId)) return null;
        return this.peer;
    }
}

export default new PeerService();
