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
"use client";

class PeerService {
    private peer: RTCPeerConnection | null = null;

    constructor() {
        if (typeof window !== "undefined") {
            this.initializePeer();
        }
    }

    private initializePeer(): void {
        if (!this.peer) {
            this.peer = new RTCPeerConnection({
                iceServers: [
                    {
                        urls: ["stun:stun.l.google.com:19302"], // Public STUN server
                    },
                ],
            });
        }
    }

    async getAnswer(offer: RTCSessionDescriptionInit): Promise<RTCSessionDescriptionInit | undefined> {
        if (this.peer) {
            try {
                await this.peer.setRemoteDescription(offer);
                const answer = await this.peer.createAnswer();
                await this.peer.setLocalDescription(answer);
                return answer;
            } catch (error) {
                console.error("Error creating answer:", error);
            }
        }
    }

    async setLocalDescription(answer: RTCSessionDescriptionInit): Promise<void> {
        if (this.peer) {
            try {
                await this.peer.setRemoteDescription(answer);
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
                return offer;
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
