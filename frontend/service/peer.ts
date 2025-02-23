// interface RTCSessionDescriptionInit {
//     type: RTCSdpType;
//     sdp?: string;
// }

// interface RTCSessionDescription extends RTCSessionDescriptionInit {
//     toJSON(): RTCSessionDescriptionInit;
// }

// interface RTCOfferOptions {
//     iceRestart?: boolean;
//     offerToReceiveAudio?: boolean;
//     offerToReceiveVideo?: boolean;
//     voiceActivityDetection?: boolean;
// }

// interface RTCAnswerOptions {
//     voiceActivityDetection?: boolean;
// }

// interface RTCConfiguration {
//     iceServers?: RTCIceServer[];
//     iceTransportPolicy?: RTCIceTransportPolicy;
//     bundlePolicy?: RTCBundlePolicy;
//     rtcpMuxPolicy?: RTCRtcpMuxPolicy;
//     peerIdentity?: string;
//     certificates?: RTCCertificate[];
//     iceCandidatePoolSize?: number;
// }

// interface RTCIceServer {
//     urls: string | string[];
//     username?: string;
//     credential?: string;
//     credentialType?: RTCIceCredentialType;
// }

// import { RTCPeerConnection } from 'wrtc'; // Importing RTCPeerConnection

class PeerService {
    private peer: RTCPeerConnection | null = null;
    private icecandidates: Set<string> | null = null;

    constructor() {
        if (typeof window !== "undefined") {
            this.initializePeer();
        }
    }

    private initializePeer(): void {
        this.disconnect(); // Ensure previous connection is closed before initializing a new one

        this.peer = new RTCPeerConnection({
            iceServers: [
                {
                    urls: [
                        "stun:stun.l.google.com:19302",
                        "stun:global.stun.twilio.com:3478",
                    ],
                },
            ],
        });

        this.icecandidates = new Set(); // Store unique ICE candidates

        this.peer.onicecandidate = (event) => {
            if (event.candidate) {
                const candidateStr = JSON.stringify(event.candidate);

                // Prevent duplicate candidates
                if (this.icecandidates && !this.icecandidates.has(candidateStr)) {
                    this.icecandidates.add(candidateStr);
                    console.log("New ICE candidate:", event.candidate);
                } else {
                    console.log("Duplicate ICE candidate ignored.");
                }
            }
        };

        this.peer.ontrack = (event) => {
            console.log("New track received:", event.streams);
        };

        this.peer.oniceconnectionstatechange = () => {
            console.log("ICE Connection State:", this.peer?.iceConnectionState);
        };
    }

    public disconnect(): void {
        if (this.peer) {
            console.log("Disconnecting current WebRTC connection...");

            this.peer.onicecandidate = null;
            this.peer.ontrack = null;
            this.peer.oniceconnectionstatechange = null;

            this.peer.close();
            this.peer = null;
        }

        if (this.icecandidates) {
            this.icecandidates.clear();
        }
    }

    async addIceCandidate(candidate: RTCIceCandidateInit): Promise<void> {
        if (this.peer) {
            try {
                console.log("Adding received ICE candidate:", candidate);
                await this.peer.addIceCandidate(new RTCIceCandidate(candidate));
            } catch (error) {
                console.error("Error adding received ICE candidate:", error);
            }
        }
    }

    async getAnswer(offer: RTCSessionDescriptionInit): Promise<RTCSessionDescriptionInit | undefined> {
        if (this.peer) {
            try {
                if (this.peer.signalingState !== "stable") {
                    console.warn("PeerConnection is not in a stable state. Resetting...");
                    this.initializePeer();
                }
                console.log("Setting remote description with offer:", offer);
                await this.peer.setRemoteDescription(new RTCSessionDescription(offer));
                const answer = await this.peer.createAnswer();
                console.log("Answer created:", answer);
                await this.peer.setLocalDescription(answer);
                return this.peer.localDescription ?? undefined;
            } catch (error) {
                console.error("Error creating answer:", error);
            }
        }
    }

    async setLocalDescription(answer: RTCSessionDescriptionInit): Promise<void> {
        if (this.peer) {
            try {
                console.log("Setting remote description with answer:", answer);
                await this.peer.setRemoteDescription(new RTCSessionDescription(answer));
            } catch (error) {
                console.error("Error setting remote description:", error);
            }
        }
    }

    async getOffer(): Promise<RTCSessionDescriptionInit | undefined> {
        if (this.peer) {
            try {
                const offer = await this.peer.createOffer();
                await this.peer.setLocalDescription(offer);
                return this.peer.localDescription ?? undefined;
            } catch (error) {
                console.error("Error creating offer:", error);
            }
        }
    }

    getPeer(): RTCPeerConnection | null {
        return this.peer;
    }
}

export default new PeerService();





