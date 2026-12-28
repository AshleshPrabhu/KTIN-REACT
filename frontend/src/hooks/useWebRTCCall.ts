import { useCallback, useEffect, useRef } from 'react';
import type { Dispatch, MutableRefObject, SetStateAction } from 'react';
import type { Socket } from 'socket.io-client';
import { toast } from 'sonner';
import { stopStreamTracksOnce } from '../../service/callSession';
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
    resetCallStorage: () => void;
}

interface AttachedListener {
    pc: RTCPeerConnection;
    eventName: string;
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
    resetCallStorage,
}: UseWebRTCCallOptions) {
    const isNegotiatingRef = useRef(false);
    const iceListenerRef = useRef<AttachedListener | null>(null);
    const negotiationListenerRef = useRef<AttachedListener | null>(null);
    const connectionListenersRef = useRef<AttachedListener[]>([]);
    const remoteUserRef = useRef<RemoteUser | null>(remoteUser);
    const hadSocketConnectionRef = useRef(false);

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
        [iceListenerRef, negotiationListenerRef].forEach((listenerRef) => {
            const attached = listenerRef.current;
            if (attached) {
                attached.pc.removeEventListener(attached.eventName, attached.handler);
                listenerRef.current = null;
            }
        });
        connectionListenersRef.current.forEach(({ pc, eventName, handler }) => {
            pc.removeEventListener(eventName, handler);
        });
        connectionListenersRef.current = [];
    }, []);

    const attachIceCandidateListener = useCallback(
        (peerConnection: RTCPeerConnection, targetId: string, sessionId: string) => {
            if (iceListenerRef.current) {
                iceListenerRef.current.pc.removeEventListener(
                    iceListenerRef.current.eventName,
                    iceListenerRef.current.handler
                );
                iceListenerRef.current = null;
            }

            const handler = (event: Event) => {
                if (
                    peer.getPeer(sessionId) !== peerConnection ||
                    !peer.isSessionActive(sessionId)
                ) {
                    return;
                }
                const iceEvent = event as RTCPeerConnectionIceEvent;
                if (iceEvent.candidate) {
                    socket?.emit('ice-candidate', {
                        candidate: iceEvent.candidate,
                        to: targetId,
                        sessionId,
                    });
                }
            };

            peerConnection.addEventListener('icecandidate', handler);
            iceListenerRef.current = { pc: peerConnection, eventName: 'icecandidate', handler };
        },
        [socket]
    );

    const cleanupActiveCall = useCallback(() => {
        detachPeerListeners();
        stopMediaTracks(true);
        setMyStream(null);
        setRemoteStream(null);
        setRemoteUser(null);
        setIsStart(false);
        setIsWaitingForPair(false);
        setIspeer(true);
        clearVideoElements({ clearLocal: true, reloadRemote: true });
        resetCallStorage();
        resetMessages();
        peer.disconnect();
    }, [
        detachPeerListeners,
        stopMediaTracks,
        setMyStream,
        setRemoteStream,
        setRemoteUser,
        setIsStart,
        setIsWaitingForPair,
        setIspeer,
        clearVideoElements,
        resetCallStorage,
        resetMessages,
    ]);

    const attachConnectionStateListeners = useCallback(
        (peerConnection: RTCPeerConnection, sessionId: string) => {
            const handleStateChange = () => {
                if (
                    peer.getPeer(sessionId) !== peerConnection ||
                    !peer.isSessionActive(sessionId)
                ) {
                    return;
                }
                const connectionFailed = peerConnection.connectionState === 'failed';
                const iceFailed = peerConnection.iceConnectionState === 'failed';
                if (connectionFailed || iceFailed) {
                    console.error('WebRTC connection failed; cleaning up the active call.');
                    cleanupActiveCall();
                }
            };
            ['connectionstatechange', 'iceconnectionstatechange'].forEach((eventName) => {
                peerConnection.addEventListener(eventName, handleStateChange);
                connectionListenersRef.current.push({
                    pc: peerConnection,
                    eventName,
                    handler: handleStateChange,
                });
            });
        },
        [cleanupActiveCall]
    );

    const handleMediaPermissionDenied = useCallback((sessionId: string) => {
        if (!peer.isSessionActive(sessionId)) return;
        console.log('Media permission denied by user');

        const room = localStorage.getItem('room');
        const currentRemoteUser = remoteUserRef.current;
        if (currentRemoteUser && room) {
            socket?.emit('media:permission:denied', {
                to: currentRemoteUser.id,
                room,
                sessionId,
            });
        }

        cleanupActiveCall();

        toast.error('Camera/microphone access denied. Call ended.');
    }, [
        socket,
        cleanupActiveCall,
    ]);

    const handleRemoteMediaPermissionDenied = useCallback(
        ({ room, sessionId }: MediaPermissionDeniedRemotePayload) => {
            if (sessionId && !peer.isSessionActive(sessionId)) return;
            console.log('Remote user denied media permissions');

            if (!peer.getSessionId()) return;
            cleanupActiveCall();

            toast.error('Other user denied camera/microphone access. Call ended.');

            if (room) {
                socket?.emit('leave:room', { room });
            }
        },
        [
            socket,
            cleanupActiveCall,
        ]
    );

    const handleCallUser = useCallback(
        async (num: number, targetRemoteUser: RemoteUser | null) => {
            if (num !== 1 || !targetRemoteUser) return;

            let sessionId: string | null = null;
            try {
                if (!peer.getPeer()) {
                    await peer.init();
                }
                const callSessionId = peer.beginSession();
                sessionId = callSessionId;
                const stream = await navigator.mediaDevices.getUserMedia({
                    audio: true,
                    video: true,
                });

                if (!peer.isSessionActive(callSessionId)) {
                    stopStreamTracksOnce(stream);
                    return;
                }

                const peerConnection = peer.getPeer(callSessionId);
                if (!peerConnection) {
                    console.warn('PeerConnection is not available.');
                    stopStreamTracksOnce(stream);
                    return;
                }

                peerConnection.ontrack = (event) => {
                    if (
                        peer.getPeer(callSessionId) !== peerConnection ||
                        !peer.isSessionActive(callSessionId)
                    ) {
                        return;
                    }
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
                    peerConnection.addTrack(track, stream);
                });

                attachIceCandidateListener(peerConnection, targetRemoteUser.id, callSessionId);
                attachConnectionStateListeners(peerConnection, callSessionId);

                const offer = await peer.getOffer(callSessionId);
                if (!offer || !peer.isSessionActive(callSessionId)) {
                    stopStreamTracksOnce(stream);
                    return;
                }
                setMyStream(stream);
                clearMessages();
                socket?.emit('user:call', {
                    to: targetRemoteUser.id,
                    offer,
                    sessionId: callSessionId,
                });
                setIspeer(false);
            } catch (error: unknown) {
                console.error('Error accessing media devices:', error);
                showMediaErrorToast(error);
                if (sessionId) {
                    handleMediaPermissionDenied(sessionId);
                }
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
            attachConnectionStateListeners,
            handleMediaPermissionDenied,
        ]
    );

    const handleIncomingCall = useCallback(
        async ({ id, offer, email, sessionId: incomingSessionId }: IncomingCallPayload) => {
            const sessionId =
                incomingSessionId ?? peer.getSessionId() ?? peer.beginSession();
            if (!peer.adoptSession(sessionId)) return;
            setRemoteUser({ id, email });
            try {
                const localStream = await navigator.mediaDevices.getUserMedia({
                    audio: true,
                    video: true,
                });

                if (!peer.isSessionActive(sessionId)) {
                    stopStreamTracksOnce(localStream);
                    return;
                }

                const peerConnection = peer.getPeer(sessionId);
                if (!peerConnection) {
                    stopStreamTracksOnce(localStream);
                    return;
                }

                peerConnection.ontrack = (event) => {
                    if (
                        peer.getPeer(sessionId) !== peerConnection ||
                        !peer.isSessionActive(sessionId)
                    ) {
                        return;
                    }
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

                const ans = await peer.getAnswer(offer, sessionId);
                if (!ans) {
                    throw new Error('Failed to create answer');
                }

                if (!peer.isSessionActive(sessionId)) {
                    stopStreamTracksOnce(localStream);
                    return;
                }
                attachIceCandidateListener(peerConnection, id, sessionId);
                attachConnectionStateListeners(peerConnection, sessionId);

                setMyStream(localStream);
                setIsStart(true);
                clearMessages();
                socket?.emit('call:accepted', { to: id, ans, sessionId });
                setIspeer(false);
            } catch (error: unknown) {
                console.error('Error handling incoming call:', error);
                showMediaErrorToast(error);
                handleMediaPermissionDenied(sessionId);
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
            attachIceCandidateListener,
            attachConnectionStateListeners,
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
            const sessionId = peer.getSessionId();
            if (!sessionId || !peer.isSessionActive(sessionId)) return;
            const offer = await peer.getOffer(sessionId);
            if (offer && peer.isSessionActive(sessionId)) {
                socket?.emit('peer:negotiation:needed', {
                    offer,
                    to: remoteUserRef.current?.id,
                    sessionId,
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
            if (peer.getPeer() !== peerConnection) return;
            handleNegoNeeded();
        };

        peerConnection.addEventListener('negotiationneeded', handler);
        negotiationListenerRef.current = {
            pc: peerConnection,
            eventName: 'negotiationneeded',
            handler,
        };
    }, [handleNegoNeeded]);

    useEffect(() => {
        attachNegotiationListener();
        return () => {
            if (negotiationListenerRef.current) {
                negotiationListenerRef.current.pc.removeEventListener(
                    negotiationListenerRef.current.eventName,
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

    useEffect(() => {
        if (!socket) return;
        hadSocketConnectionRef.current = socket.connected;

        const handleConnect = () => {
            hadSocketConnectionRef.current = true;
        };
        const handleDisconnect = () => {
            if (!hadSocketConnectionRef.current) return;
            hadSocketConnectionRef.current = false;
            cleanupActiveCall();
        };

        socket.on('connect', handleConnect);
        socket.on('disconnect', handleDisconnect);
        return () => {
            socket.off('connect', handleConnect);
            socket.off('disconnect', handleDisconnect);
        };
    }, [socket, cleanupActiveCall]);

    const handleCallAccepted = useCallback(
        async ({ ans, sessionId: acceptedSessionId }: CallAcceptedPayload) => {
            try {
                const sessionId = acceptedSessionId ?? peer.getSessionId();
                if (!sessionId || !peer.isSessionActive(sessionId)) return;
                const peerConnection = peer.getPeer(sessionId);
                if (!peerConnection) {
                    console.error('PeerConnection not available');
                    return;
                }

                const signalingState = peerConnection.signalingState;

                if (signalingState === 'have-local-offer') {
                    await peer.setLocalDescription(ans, sessionId);
                    if (!peer.isSessionActive(sessionId)) return;
                    setIsStart(true);
                    setIspeer(false);
                    attachNegotiationListener();
                } else {
                    console.warn(
                        `Cannot accept call. Current signaling state: ${signalingState}, expected: have-local-offer`
                    );
                    if (signalingState === 'stable') {
                        const offer = await peer.getOffer(sessionId);
                        if (offer && remoteUserRef.current && peer.isSessionActive(sessionId)) {
                            socket?.emit('user:call', {
                                to: remoteUserRef.current.id,
                                offer,
                                sessionId,
                            });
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
        async ({ id, offer, sessionId: negotiationSessionId }: NegotiationNeededPayload) => {
            const sessionId = negotiationSessionId ?? peer.getSessionId();
            if (!sessionId || !peer.isSessionActive(sessionId)) return;
            try {
                const ans = await peer.getAnswer(offer, sessionId);
                if (ans && peer.isSessionActive(sessionId)) {
                    socket?.emit('peer:negotiation:done', { to: id, ans, sessionId });
                }
            } catch (error) {
                console.error('Error handling peer renegotiation:', error);
                if (peer.isSessionActive(sessionId)) {
                    socket?.emit('error:call', { to: id });
                }
            }
        },
        [socket]
    );

    const handleNegoNeedFinal = useCallback(
        async ({ ans, sessionId: negotiationSessionId }: NegotiationFinalPayload) => {
            const sessionId = negotiationSessionId ?? peer.getSessionId();
            if (!sessionId || !peer.isSessionActive(sessionId)) return;
            await peer.setLocalDescription(ans, sessionId);
            if (peer.isSessionActive(sessionId)) {
                socket?.emit('peer:negotiation:final:done', {
                    to: remoteUserRef.current?.id,
                    sessionId,
                });
            }
        },
        [socket]
    );

    const getTracks = useCallback(() => {
        const sessionId = peer.getSessionId();
        if (!sessionId) return;
        const peerConnection = peer.getPeer(sessionId);
        if (!peerConnection) {
            console.warn('PeerConnection not available.');
            return;
        }

        peerConnection.ontrack = (ev: RTCTrackEvent) => {
            if (
                peer.getPeer(sessionId) !== peerConnection ||
                !peer.isSessionActive(sessionId)
            ) {
                return;
            }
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

    const handleNegoFinalDone = useCallback((payload?: { sessionId?: string }) => {
        if (payload?.sessionId && !peer.isSessionActive(payload.sessionId)) return;
        getTracks();
    }, [getTracks]);

    const handleIceCandidate = useCallback(
        ({ candidate, sessionId: candidateSessionId }: IceCandidateEventPayload) => {
            const sessionId = candidateSessionId ?? peer.getSessionId();
            if (!sessionId) return;
            void peer
                .addIceCandidate(candidate, sessionId)
                .catch((error) => console.error('Error adding ICE candidate:', error));
        },
        []
    );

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
