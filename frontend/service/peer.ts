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
        if (typeof window !== 'undefined') {
            this.initializePeer();
        }
    }

    private initializePeer(): void {
        this.disconnect(); // Ensure previous connection is closed before initializing a new one
        if (this.peer) {
            console.warn('Peer was not null after disconnect! Fixing...');
            this.peer = null; // Force reset
        }
        this.peer = new RTCPeerConnection({
            iceServers: [
                {
                    urls: ['stun:stun.l.google.com:19302', 'stun:global.stun.twilio.com:3478'],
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
                    // console.log("New ICE candidate:", event.candidate);
                } else {
                    console.log('Duplicate ICE candidate ignored.');
                }
            }
        };

        // this.peer.ontrack = (event) => {
        //     console.log("New track received:", event.streams);
        // };

        this.peer.oniceconnectionstatechange = () => {
            console.log('ICE Connection State:', this.peer?.iceConnectionState);
        };
    }
    public init(): void {
        // this.peer = null;
        // console.log("peer111",this.peer)
        // this.initializePeer();
        // console.log("peer11",this.peer)
        console.log('Initializing new peer connection...');

        // Ensure complete cleanup first
        // if (this.peer) {
        this.disconnect();
        // }
        if (window.pendingIceCandidates) {
            window.pendingIceCandidates = [];
        }

        // Small delay to ensure cleanup is complete
        setTimeout(() => {
            this.peer = null;
            this.icecandidates = null;
            console.log('Peer before init:', this.peer);
            this.initializePeer();
            console.log('Peer after init:', this.peer);
        }, 200);
    }

    public disconnect(): void {
        if (!this.peer) return; // Avoid unnecessary operations if already disconnected

        console.log('Disconnecting current WebRTC connection...');

        try {
            // Stop and remove all senders (outgoing media)
            this.peer.getSenders().forEach((sender) => {
                if (sender.track) {
                    sender.track.stop(); // Stop the media track properly
                }
                this.peer?.removeTrack(sender);
            });

            // Stop and remove all receivers (incoming media)
            this.peer.getReceivers().forEach((receiver) => {
                receiver.track?.stop();
            });

            // Stop all transceivers
            this.peer.getTransceivers().forEach((transceiver) => {
                transceiver.receiver.track?.stop(); // Stop receiving tracks
                transceiver.stop(); // Properly stop transceiver
            });
            this.peer.getTransceivers().forEach((transceiver) => {
                if (transceiver.sender.track) {
                    transceiver.sender.track.stop();
                }
            });

            // Clear event listeners to prevent stale references
            this.peer.onicecandidate = null;
            this.peer.ontrack = null;
            this.peer.oniceconnectionstatechange = null;
            this.peer.onconnectionstatechange = null;
            this.peer.onsignalingstatechange = null;
            this.peer.onicegatheringstatechange = null;
            this.peer.onnegotiationneeded = null;

            // Close and reset the connection
            this.peer.close();
            this.peer = null;
            this.icecandidates?.clear(); // Clear stored ICE candidates
            this.icecandidates = null; // Reset completely
        } catch (error) {
            console.error('Error while disconnecting peer:', error);
        } finally {
            console.log('WebRTC connection fully disconnected.');
            // this.init(); // Immediately reinitialize to ensure a fresh start
        }
    }

    async addIceCandidate(candidate: RTCIceCandidateInit): Promise<void> {
        if (this.peer) {
            try {
                console.log('Adding received ICE candidate:', candidate);
                await this.peer.addIceCandidate(new RTCIceCandidate(candidate));
            } catch (error) {
                console.error('Error adding received ICE candidate:', error);
            }
        }
    }

    async getAnswer(
        offer: RTCSessionDescriptionInit
    ): Promise<RTCSessionDescriptionInit | undefined> {
        if (this.peer) {
            try {
                // if (this.peer.signalingState !== "stable") {
                //     console.warn("PeerConnection is not in a stable state. Resetting...");
                //     this.initializePeer();
                // }
                console.log('Setting remote description with offer:', offer);
                await this.peer.setRemoteDescription(new RTCSessionDescription(offer));
                const answer = await this.peer.createAnswer();
                console.log('Answer created:', answer);
                await this.peer.setLocalDescription(answer);
                return this.peer.localDescription ?? undefined;
            } catch (error) {
                console.error('Error creating answer:', error);
            }
        }
    }

    // async setLocalDescription(answer: RTCSessionDescriptionInit): Promise<void> {
    //     if (this.peer) {
    //         try {
    //             console.log("Setting remote description with answer:", answer);
    //             await this.peer.setRemoteDescription(new RTCSessionDescription(answer));
    //         } catch (error) {
    //             console.error("Error setting remote description:", error);
    //         }
    //     }
    // }
    async setLocalDescription(answer: RTCSessionDescriptionInit): Promise<void> {
        if (this.peer) {
            try {
                // Check the current signaling state before setting remote description
                console.log(
                    'Current signaling state before setting remote description:',
                    this.peer.signalingState
                );

                if (this.peer.signalingState === 'have-local-offer') {
                    console.log('Setting remote description with answer:', answer);
                    await this.peer.setRemoteDescription(new RTCSessionDescription(answer));
                    console.log(
                        'Remote description set successfully, new state:',
                        this.peer.signalingState
                    );
                } else {
                    console.warn(
                        `Cannot set remote description. Current state: ${this.peer.signalingState}, expected: have-local-offer`
                    );
                }
            } catch (error) {
                console.error('Error setting remote description:', error);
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
                console.error('Error creating offer:', error);
            }
        }
    }

    getPeer(): RTCPeerConnection | null {
        return this.peer;
    }
}

export default new PeerService();
