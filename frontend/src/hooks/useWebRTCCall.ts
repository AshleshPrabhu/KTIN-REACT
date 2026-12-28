import { useCallback, useEffect, useRef } from 'react';
import type { Dispatch, MutableRefObject, SetStateAction } from 'react';
import type { Socket } from 'socket.io-client';
import { toast } from 'sonner';
import peer from '../../service/peer';
import type {
    CallAcceptedPayload,
    IceCandidateEventPayload,
    IncomingCallPayload,
    MediaPermissionDeniedRemotePayload,
    NegotiationFinalPayload,
    NegotiationNeededPayload,
    RemoteUser,
} from '../types/room';

interface UseWebRTCCallOptions {
    socket: Socket | null;
    remoteUser: RemoteUser | null;
    videoRef: MutableRefObject<HTMLVideoElement | null>;
    myVideoRef: MutableRefObject<HTMLVideoElement | null>;
    myStream: MediaStream | null;
    setMyStream: Dispatch<SetStateAction<MediaStream | null>>;
    setRemoteStream: Dispatch<SetStateAction<MediaStream | null>>;
    setRemoteUser: Dispatch<SetStateAction<RemoteUser | null>>;
    setIsStart: Dispatch<SetStateAction<boolean>>;
    setIsWaitingForPair: Dispatch<SetStateAction<boolean>>;
    setIspeer: Dispatch<SetStateAction<boolean>>;
    resetMessages: () => void;
    clearMessages: () => void;
    stopMediaTracks: (includeRemote?: boolean) => void;
    clearVideoElements: (options?: { clearLocal?: boolean; reloadRemote?: boolean }) => void;
    disconnectPeerSafely: () => void;
    resetCallStorage: () => void;
}

interface AttachedListener {
    pc: RTCPeerConnection;
    handler: EventListener;
}

function getMediaErrorName(error: unknown): string | undefined {
    if (error instanceof DOMException || error instanceof Error) {
        return error.name;
    }
    if (typeof error === 'object' && error !== null && 'name' in error) {
        const name = (error as { name: unknown }).name;
        return typeof name === 'string' ? name : undefined;
    }
    return undefined;
}

function showMediaErrorToast(error: unknown): void {
    const errorName = getMediaErrorName(error);
    if (errorName === 'NotAllowedError' || errorName === 'PermissionDeniedError') {
        console.log('User denied camera/microphone permission');
    } else if (errorName === 'NotReadableError') {
        toast.error(
            'Camera is being used by another application. Please close other apps and try again.'
        );
    } else if (errorName === 'NotFoundError') {
        toast.error(
            'No camera or microphone found. Please connect a camera/microphone and try again.'
        );
    } else {
        toast.error(
            'Failed to access camera/microphone. Please check your permissions and try again.'
        );
    }
}

export function useWebRTCCall({
    socket,
    remoteUser,
    videoRef,
    myVideoRef,
    myStream,
    setMyStream,
    setRemoteStream,
    setRemoteUser,
    setIsStart,
    setIsWaitingForPair,
    setIspeer,
    resetMessages,
    clearMessages,
    stopMediaTracks,
    clearVideoElements,
    disconnectPeerSafely,
    resetCallStorage,
}: UseWebRTCCallOptions) {
    const isNegotiatingRef = useRef(false);
    const iceListenerRef = useRef<AttachedListener | null>(null);
    const negotiationListenerRef = useRef<AttachedListener | null>(null);
    const remoteUserRef = useRef<RemoteUser | null>(remoteUser);

    useEffect(() => {
        remoteUserRef.current = remoteUser;
    }, [remoteUser]);

    useEffect(() => {
        if (myVideoRef.current && myStream) {
            myVideoRef.current.srcObject = myStream;
            myVideoRef.current.play().catch((err) => console.error('Error playing my video:', err));
        } else if (myVideoRef.current && !myStream) {
            myVideoRef.current.srcObject = null;
        }
    }, [myStream, myVideoRef]);

    const detachPeerListeners = useCallback(() => {
        if (iceListenerRef.current) {
            iceListenerRef.current.pc.removeEventListener(
                'icecandidate',
                iceListenerRef.current.handler
            );
            iceListenerRef.current = null;
        }
        if (negotiationListenerRef.current) {
            negotiationListenerRef.current.pc.removeEventListener(
                'negotiationneeded',
                negotiationListenerRef.current.handler
            );
            negotiationListenerRef.current = null;
        }
    }, []);

    const attachIceCandidateListener = useCallback(
        (peerConnection: RTCPeerConnection, targetId: string) => {
            if (iceListenerRef.current) {
                iceListenerRef.current.pc.removeEventListener(
                    'icecandidate',
                    iceListenerRef.current.handler
                );
                iceListenerRef.current = null;
            }

            const handler = (event: Event) => {
                const iceEvent = event as RTCPeerConnectionIceEvent;
                if (iceEvent.candidate) {
                    socket?.emit('ice-candidate', {
                        candidate: iceEvent.candidate,
                        to: targetId,
                    });
                }
            };

            peerConnection.addEventListener('icecandidate', handler);
            iceListenerRef.current = { pc: peerConnection, handler };
        },
        [socket]
    );

    const processPendingIceCandidates = useCallback(() => {
        const peerConnection = peer.getPeer();
        if (peerConnection && peerConnection.remoteDescription && window.pendingIceCandidates) {
            console.log('Processing pending ICE candidates...');
            window.pendingIceCandidates.forEach((candidate: RTCIceCandidateInit) => {
                peerConnection
                    .addIceCandidate(new RTCIceCandidate(candidate))
                    .then(() => console.log('Pending ICE candidate added successfully.'))
                    .catch((err) => console.error('Error adding pending ICE candidate:', err));
            });
            window.pendingIceCandidates = [];
        }
    }, []);

    const handleMediaPermissionDenied = useCallback(() => {
        console.log('Media permission denied by user');

        const room = localStorage.getItem('room');
        const currentRemoteUser = remoteUserRef.current;
        if (currentRemoteUser && room) {
            socket?.emit('media:permission:denied', {
                to: currentRemoteUser.id,
                room,
            });
        }

        setIsStart(false);
        setIsWaitingForPair(false);
        setIspeer(true);
        setRemoteUser(null);
        setMyStream(null);
        setRemoteStream(null);

        clearVideoElements({ clearLocal: true });
        resetCallStorage();
        detachPeerListeners();
        disconnectPeerSafely();
        resetMessages();

        toast.error('Camera/microphone access denied. Call ended.');
    }, [
        socket,
        setIsStart,
        setIsWaitingForPair,
        setIspeer,
        setRemoteUser,
        setMyStream,
        setRemoteStream,
        clearVideoElements,
        resetCallStorage,
        detachPeerListeners,
        disconnectPeerSafely,
        resetMessages,
    ]);

    const handleRemoteMediaPermissionDenied = useCallback(
        ({ room }: MediaPermissionDeniedRemotePayload) => {
            console.log('Remote user denied media permissions');

            setIsStart(false);
            setIsWaitingForPair(false);
            setIspeer(true);
            setRemoteUser(null);
            setMyStream(null);
            setRemoteStream(null);

            stopMediaTracks(false);
            clearVideoElements({ clearLocal: true });
            resetCallStorage();
            detachPeerListeners();
            disconnectPeerSafely();
            resetMessages();

            toast.error('Other user denied camera/microphone access. Call ended.');

            if (room) {
                socket?.emit('leave:room', { room });
            }
        },
        [
            socket,
            setIsStart,
            setIsWaitingForPair,
            setIspeer,
            setRemoteUser,
            setMyStream,
            setRemoteStream,
            stopMediaTracks,
            clearVideoElements,
            resetCallStorage,
            detachPeerListeners,
            disconnectPeerSafely,
            resetMessages,
        ]
    );

    const handleCallUser = useCallback(
        async (num: number, targetRemoteUser: RemoteUser | null) => {
            if (num !== 1 || !targetRemoteUser) return;

            try {
                const stream = await navigator.mediaDevices.getUserMedia({
                    audio: true,
                    video: true,
                });

                const peerConnection = peer.getPeer();
                if (!peerConnection) {
                    console.warn('PeerConnection is not available.');
                    return;
                }

                peerConnection.ontrack = (event) => {
                    const [incomingStream] = event.streams;
                    if (incomingStream) {
                        setRemoteStream(incomingStream);
                        setIsStart(true);

                        if (videoRef.current) {
                            videoRef.current.srcObject = incomingStream;
                            videoRef.current
                                .play()
                                .catch((err) => console.error('Error playing remote video:', err));
                        }
                    }
                };

                stream.getTracks().forEach((track) => {
                    console.log(track);
                    peerConnection.addTrack(track, stream);
                });

                attachIceCandidateListener(peerConnection, targetRemoteUser.id);

                const offer = await peer.getOffer();
                setMyStream(stream);
                clearMessages();
                socket?.emit('user:call', { to: targetRemoteUser.id, offer });
                setIspeer(false);
            } catch (error: unknown) {
                console.error('Error accessing media devices:', error);
                showMediaErrorToast(error);
                handleMediaPermissionDenied();
            }
        },
        [
            socket,
            videoRef,
            setRemoteStream,
            setIsStart,
            setMyStream,
            clearMessages,
            setIspeer,
            attachIceCandidateListener,
            handleMediaPermissionDenied,
        ]
    );

    const handleIncomingCall = useCallback(
        async ({ id, offer, email }: IncomingCallPayload) => {
            setRemoteUser({ id, email });
            try {
                const localStream = await navigator.mediaDevices.getUserMedia({
                    audio: true,
                    video: true,
                });

                const peerConnection = peer.getPeer();
                if (!peerConnection) {
                    return;
                }

                peerConnection.ontrack = (event) => {
                    const [incomingStream] = event.streams;
                    if (incomingStream) {
                        setRemoteStream(incomingStream);

                        if (videoRef.current) {
                            videoRef.current.srcObject = incomingStream;
                            videoRef.current
                                .play()
                                .catch((err) => console.error('Error playing remote video:', err));
                        }
                    }
                };

                localStream.getTracks().forEach((track) => {
                    peerConnection.addTrack(track, localStream);
                });

                const ans = await peer.getAnswer(offer);
                if (!ans) {
                    throw new Error('Failed to create answer');
                }

                processPendingIceCandidates();
                attachIceCandidateListener(peerConnection, id);

                setMyStream(localStream);
                setIsStart(true);
                clearMessages();
                socket?.emit('call:accepted', { to: id, ans });
                setIspeer(false);
            } catch (error: unknown) {
                console.error('Error handling incoming call:', error);
                showMediaErrorToast(error);
                handleMediaPermissionDenied();
            }
        },
        [
            socket,
            videoRef,
            setRemoteUser,
            setRemoteStream,
            setMyStream,
            setIsStart,
            clearMessages,
            setIspeer,
            processPendingIceCandidates,
            attachIceCandidateListener,
            handleMediaPermissionDenied,
        ]
    );

    const handleNegoNeeded = useCallback(async () => {
        if (isNegotiatingRef.current) {
            return;
        }
        isNegotiatingRef.current = true;

        const peerConnection = peer.getPeer();
        if (!peerConnection || !peerConnection.localDescription) {
            isNegotiatingRef.current = false;
            return;
        }

        try {
            const offer = await peer.getOffer();
            if (offer) {
                socket?.emit('peer:negotiation:needed', {
                    offer,
                    to: remoteUserRef.current?.id,
                });
            } else {
                console.error('Offer is undefined');
            }
        } catch (error) {
            console.error('Error creating offer:', error);
        } finally {
            isNegotiatingRef.current = false;
        }
    }, [socket]);

    const attachNegotiationListener = useCallback(() => {
        const peerConnection = peer.getPeer();
        if (!peerConnection) return;

        if (negotiationListenerRef.current?.pc === peerConnection) {
            return;
        }

        if (negotiationListenerRef.current) {
            negotiationListenerRef.current.pc.removeEventListener(
                'negotiationneeded',
                negotiationListenerRef.current.handler
            );
            negotiationListenerRef.current = null;
        }

        const handler = () => {
            handleNegoNeeded();
        };

        peerConnection.addEventListener('negotiationneeded', handler);
        negotiationListenerRef.current = { pc: peerConnection, handler };
    }, [handleNegoNeeded]);

    useEffect(() => {
        attachNegotiationListener();
        return () => {
            if (negotiationListenerRef.current) {
                negotiationListenerRef.current.pc.removeEventListener(
                    'negotiationneeded',
                    negotiationListenerRef.current.handler
                );
                negotiationListenerRef.current = null;
            }
        };
    }, [attachNegotiationListener]);

    useEffect(() => {
        return () => {
            detachPeerListeners();
        };
    }, [detachPeerListeners]);

    const handleCallAccepted = useCallback(
        async ({ ans }: CallAcceptedPayload) => {
            try {
                const peerConnection = peer.getPeer();
                if (!peerConnection) {
                    console.error('PeerConnection not available');
                    return;
                }

                const signalingState = peerConnection.signalingState;

                if (signalingState === 'have-local-offer') {
                    await peer.setLocalDescription(ans);
                    setIsStart(true);
                    setIspeer(false);
                    attachNegotiationListener();
                } else {
                    console.warn(
                        `Cannot accept call. Current signaling state: ${signalingState}, expected: have-local-offer`
                    );
                    if (signalingState === 'stable') {
                        const offer = await peer.getOffer();
                        if (offer && remoteUserRef.current) {
                            socket?.emit('user:call', { to: remoteUserRef.current.id, offer });
                        }
                    }
                }
            } catch (error) {
                console.error('Error handling call accepted:', error);
                socket?.emit('error:call');
            }
        },
        [socket, setIsStart, setIspeer, attachNegotiationListener]
    );

    const handleNegoNeedIncoming = useCallback(
        async ({ id, offer }: NegotiationNeededPayload) => {
            const ans = await peer.getAnswer(offer);
            socket?.emit('peer:negotiation:done', { to: id, ans });
        },
        [socket]
    );

    const handleNegoNeedFinal = useCallback(
        async ({ ans }: NegotiationFinalPayload) => {
            await peer.setLocalDescription(ans);
            socket?.emit('peer:negotiation:final:done', { to: remoteUserRef.current?.id });
        },
        [socket]
    );

    const getTracks = useCallback(() => {
        const peerConnection = peer.getPeer();
        if (!peerConnection) {
            console.warn('PeerConnection not available.');
            return;
        }

        peerConnection.ontrack = (ev: RTCTrackEvent) => {
            const [incomingStream] = ev.streams;

            if (incomingStream) {
                setIsStart(true);
                incomingStream.getTracks().forEach((track) => {
                    if (track.kind === 'video') {
                        track.enabled = true;
                    }
                });

                if (videoRef.current) {
                    videoRef.current.srcObject = incomingStream;
                    videoRef.current
                        .play()
                        .catch((err) => console.error('Error playing remote video:', err));
                }

                setRemoteStream((prevStream) => {
                    if (prevStream !== incomingStream) {
                        return incomingStream;
                    }
                    return prevStream;
                });
            }
        };
    }, [videoRef, setIsStart, setRemoteStream]);

    const handleNegoFinalDone = useCallback(() => {
        getTracks();
    }, [getTracks]);

    const handleIceCandidate = useCallback(({ candidate }: IceCandidateEventPayload) => {
        const peerConnection = peer.getPeer();
        if (!peerConnection) {
            console.warn('PeerConnection is not available.');
            return;
        }

        if (peerConnection.remoteDescription) {
            peerConnection
                .addIceCandidate(new RTCIceCandidate(candidate))
                .then(() => console.log('ICE candidate added successfully.'))
                .catch((err) => console.error('Error adding ICE candidate:', err));
        } else {
            console.warn('Remote description not set yet. Storing ICE candidate for later.');
            if (!window.pendingIceCandidates) {
                window.pendingIceCandidates = [];
            }
            window.pendingIceCandidates.push(candidate);
        }
    }, []);

    useEffect(() => {
        if (!socket) return;

        socket.on('incomming:call', handleIncomingCall);
        socket.on('call:accepted', handleCallAccepted);
        socket.on('peer:negotiation:needed', handleNegoNeedIncoming);
        socket.on('peer:negotiation:final', handleNegoNeedFinal);
        socket.on('peer:negotiation:final:done', handleNegoFinalDone);
        socket.on('ice:candidate', handleIceCandidate);
        socket.on('ice-candidate', handleIceCandidate);
        socket.on('media:permission:denied:remote', handleRemoteMediaPermissionDenied);

        return () => {
            socket.off('incomming:call', handleIncomingCall);
            socket.off('call:accepted', handleCallAccepted);
            socket.off('peer:negotiation:needed', handleNegoNeedIncoming);
            socket.off('peer:negotiation:final', handleNegoNeedFinal);
            socket.off('peer:negotiation:final:done', handleNegoFinalDone);
            socket.off('ice:candidate', handleIceCandidate);
            socket.off('ice-candidate', handleIceCandidate);
            socket.off('media:permission:denied:remote', handleRemoteMediaPermissionDenied);
        };
    }, [
        socket,
        handleIncomingCall,
        handleCallAccepted,
        handleNegoNeedIncoming,
        handleNegoNeedFinal,
        handleNegoFinalDone,
        handleIceCandidate,
        handleRemoteMediaPermissionDenied,
    ]);

    return {
        handleCallUser,
        detachPeerListeners,
    };
}
