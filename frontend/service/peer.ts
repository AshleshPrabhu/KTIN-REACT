class PeerService {
    private peer: RTCPeerConnection | null = null;
    private icecandidates: Set<string> | null = null;

    constructor() {
        if (typeof window !== 'undefined') {
            this.initializePeer();
        }
    }

    private initializePeer(): void {
        this.disconnect(); 
        if (this.peer) {
            console.warn('Peer was not null after disconnect! Fixing...');
            this.peer = null; 
        }
        this.peer = new RTCPeerConnection({
            iceServers: [
                {
                    urls: ['stun:stun.l.google.com:19302', 'stun:global.stun.twilio.com:3478'],
                },
            ],
        });

        this.icecandidates = new Set(); 

        this.peer.onicecandidate = (event) => {
            if (event.candidate) {
                const candidateStr = JSON.stringify(event.candidate);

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


        // if (this.peer) {
        this.disconnect();
        // }
        if (window.pendingIceCandidates) {
            window.pendingIceCandidates = [];
        }

        setTimeout(() => {
            this.peer = null;
            this.icecandidates = null;
            console.log('Peer before init:', this.peer);
            this.initializePeer();
            console.log('Peer after init:', this.peer);
        }, 200);
    }

    public disconnect(): void {
        if (!this.peer) return; 

        console.log('Disconnecting current WebRTC connection...');

        try {
            this.peer.getSenders().forEach((sender) => {
                if (sender.track) {
                    sender.track.stop(); 
                }
                this.peer?.removeTrack(sender);
            });

            this.peer.getReceivers().forEach((receiver) => {
                receiver.track?.stop();
            });

            this.peer.getTransceivers().forEach((transceiver) => {
                transceiver.receiver.track?.stop(); 
                transceiver.stop(); 
            });
            this.peer.getTransceivers().forEach((transceiver) => {
                if (transceiver.sender.track) {
                    transceiver.sender.track.stop();
                }
            });

            this.peer.onicecandidate = null;
            this.peer.ontrack = null;
            this.peer.oniceconnectionstatechange = null;
            this.peer.onconnectionstatechange = null;
            this.peer.onsignalingstatechange = null;
            this.peer.onicegatheringstatechange = null;
            this.peer.onnegotiationneeded = null;

            this.peer.close();
            this.peer = null;
            this.icecandidates?.clear(); 
            this.icecandidates = null; 
        } catch (error) {
            console.error('Error while disconnecting peer:', error);
        } finally {
            console.log('WebRTC connection fully disconnected.');
            // this.init(); 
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
