import { useCallback, useEffect, useRef } from 'react';
import type { Dispatch, MouseEvent, SetStateAction } from 'react';
import type { Socket } from 'socket.io-client';
import { toast } from 'sonner';
import { initializePeerBeforeQueue } from '../../service/callSession';
import peer from '../../service/peer';
import type {
    AutoSkipPayload,
    PairFoundPayload,
    PairWaitingPayload,
    RemoteUser,
    RoomJoinSuccessPayload,
    SkipEventPayload,
    User,
    UserAddedPayload,
} from '../types/room';

interface UseMatchmakingOptions {
    socket: Socket | null;
    user: User | null;
    remoteUser: RemoteUser | null;
    isStart: boolean;
    isWaitingForPair: boolean;
    ispeer: boolean;
    setRemoteUser: Dispatch<SetStateAction<RemoteUser | null>>;
    setMyStream: Dispatch<SetStateAction<MediaStream | null>>;
    setRemoteStream: Dispatch<SetStateAction<MediaStream | null>>;
    setIsStart: Dispatch<SetStateAction<boolean>>;
    setIsWaitingForPair: Dispatch<SetStateAction<boolean>>;
    setIspeer: Dispatch<SetStateAction<boolean>>;
    resetMessages: () => void;
    clearMessages: () => void;
    handleCallUser: (num: number, remoteUser: RemoteUser | null) => Promise<void>;
    detachPeerListeners: () => void;
    stopMediaTracks: (includeRemote?: boolean) => void;
    clearVideoElements: (options?: { clearLocal?: boolean; reloadRemote?: boolean }) => void;
    disconnectPeerSafely: () => void;
    scheduleTimeout: (callback: () => void, delayMs: number) => ReturnType<typeof setTimeout>;
}

export function useMatchmaking({
    socket,
    user,
    remoteUser,
    isStart,
    isWaitingForPair,
    ispeer,
    setRemoteUser,
    setMyStream,
    setRemoteStream,
    setIsStart,
    setIsWaitingForPair,
    setIspeer,
    resetMessages,
    clearMessages,
    handleCallUser,
    detachPeerListeners,
    stopMediaTracks,
    clearVideoElements,
    disconnectPeerSafely,
    scheduleTimeout,
}: UseMatchmakingOptions) {
    const userRef = useRef<User | null>(user);

    useEffect(() => {
        userRef.current = user;
    }, [user]);

    const handleStopWaiting = useCallback(() => {
        if (user && socket) {
            console.log('User stopped waiting for pair');
            socket.emit('stop:waiting', { email: user.email });
            setIsWaitingForPair(false);
            setIsStart(false);
            setIspeer(true);

            localStorage.setItem('skip', 'false');
            localStorage.setItem('stop', 'false');
            localStorage.removeItem('num');
            localStorage.removeItem('room');

            toast.info('Stopped waiting for pair');
        }
    }, [user, socket, setIsWaitingForPair, setIsStart, setIspeer]);

    const handleWaitingStopped = useCallback(() => {
        console.log('Waiting stopped successfully');
        setIsWaitingForPair(false);
        setIsStart(false);
        setIspeer(true);
        resetMessages();
    }, [setIsWaitingForPair, setIsStart, setIspeer, resetMessages]);

    const handleStartStop = useCallback(
        async (e: MouseEvent<HTMLButtonElement>) => {
            try {
                e.preventDefault();

                if (!user) {
                    console.error('User is undefined. Cannot proceed with start/stop action.');
                    return;
                }
                if (isWaitingForPair) {
                    handleStopWaiting();
                    return;
                }

                if (isStart) {
                    setIsWaitingForPair(false);
                    toast.success('stopping calls ...');
                    localStorage.setItem('skip', 'true');
                    localStorage.setItem('stop', 'true');

                    stopMediaTracks(true);
                    setMyStream(null);
                    setRemoteStream(null);
                    clearVideoElements({ reloadRemote: true });
                    detachPeerListeners();
                    peer.disconnect();

                    const room = localStorage.getItem('room');
                    const currentRemoteUser = remoteUser;

                    setIsStart(false);
                    setIspeer(true);
                    setRemoteUser(null);
                    resetMessages();

                    localStorage.removeItem('num');
                    localStorage.removeItem('room');

                    socket?.emit('disconnect:call', {
                        user: user.email,
                        remote: currentRemoteUser?.id,
                        room,
                        isStop: true,
                    });

                    scheduleTimeout(() => {
                        localStorage.setItem('skip', 'false');
                        localStorage.setItem('stop', 'false');
                    }, 500);
                } else {
                    toast.info('started call , finding pair ...');
                    localStorage.setItem('skip', 'false');
                    localStorage.setItem('stop', 'false');
                    localStorage.removeItem('num');
                    localStorage.removeItem('room');

                    clearMessages();

                    if (!socket) return;
                    await initializePeerBeforeQueue(
                        () => {
                            const existingPeer = peer.getPeer();
                            return existingPeer ? Promise.resolve(existingPeer) : peer.init();
                        },
                        () => socket.emit('add:queue', user)
                    );
                }
            } catch (error) {
                console.error('Error in handleStartStop:', error);
                toast.error('Something went wrong, please try again');
                setIsWaitingForPair(false);
                localStorage.setItem('skip', 'false');
                localStorage.setItem('stop', 'false');
                setIsStart(false);
                setIspeer(true);
            }
        },
        [
            user,
            isWaitingForPair,
            handleStopWaiting,
            isStart,
            remoteUser,
            socket,
            setIsWaitingForPair,
            stopMediaTracks,
            setMyStream,
            setRemoteStream,
            clearVideoElements,
            detachPeerListeners,
            setIsStart,
            setIspeer,
            setRemoteUser,
            resetMessages,
            clearMessages,
            scheduleTimeout,
        ]
    );

    const handleSkip = useCallback(
        (e: MouseEvent<HTMLButtonElement>) => {
            e.preventDefault();
            toast.success('skipping to next....');
            const currentSkipStatus = localStorage.getItem('skip');

            if (currentSkipStatus !== 'true') {
                const room = localStorage.getItem('room');
                socket?.emit('skip', {
                    to: remoteUser?.id,
                    room,
                    sessionId: peer.getSessionId() ?? undefined,
                });
            }
        },
        [remoteUser, socket]
    );

    const handleSkipFn = useCallback(
        ({ room, sessionId }: SkipEventPayload) => {
            if (sessionId && !peer.isSessionActive(sessionId)) return;
            localStorage.removeItem('num');
            const skip = localStorage.getItem('skip');

            if (skip === 'false' || skip === null) {
                localStorage.setItem('skip', 'true');

                clearVideoElements();
                stopMediaTracks(true);
                detachPeerListeners();
                peer.disconnect();

                socket?.emit('leave:room', { room });
                localStorage.removeItem('room');

                setMyStream(null);
                setRemoteStream(null);
                setRemoteUser(null);
                setIsStart(false);
                setIspeer(true);
                resetMessages();

                void initializePeerBeforeQueue(
                    () => peer.init(),
                    () => {
                        localStorage.setItem('skip', 'false');
                        const currentUser = userRef.current;
                        if (currentUser) {
                            socket?.emit('add:queue', { ...currentUser });
                        }
                    }
                ).catch((error) => {
                    console.error('Failed to initialize peer after skip:', error);
                    toast.error('Unable to restart the call. Please try again.');
                });
            }
        },
        [
            socket,
            clearVideoElements,
            stopMediaTracks,
            detachPeerListeners,
            setMyStream,
            setRemoteStream,
            setRemoteUser,
            setIsStart,
            setIspeer,
            resetMessages,
        ]
    );

    const handleNewPair = useCallback(
        ({ id, email, room, num }: PairFoundPayload) => {
            toast.success('pair found');
            setIsWaitingForPair(false);
            const existingNum = localStorage.getItem('num');
            if (!existingNum) {
                localStorage.setItem('num', num.toString());
            }
            const newRemoteUser: RemoteUser = { id, email };
            setRemoteUser(newRemoteUser);
            socket?.emit('room:join', {
                room,
                remoteUser: newRemoteUser,
                email: user?.email,
                peerEmail: email,
                num: existingNum ? parseInt(existingNum, 10) : num,
            });
        },
        [socket, user, setIsWaitingForPair, setRemoteUser]
    );

    const handlePairWaiting = useCallback(
        ({ email }: PairWaitingPayload) => {
            if (ispeer) {
                setIsWaitingForPair(true);
                scheduleTimeout(() => {
                    if (ispeer && isWaitingForPair) {
                        socket?.emit('find:pair', { email });
                    }
                }, 3000);
            }
        },
        [ispeer, isWaitingForPair, socket, setIsWaitingForPair, scheduleTimeout]
    );

    const handleAddUser = useCallback(
        ({ email }: UserAddedPayload) => {
            socket?.emit('find:pair', { email });
        },
        [socket]
    );

    const handleRoomJoin = useCallback(() => {
    }, []);

    const handleUserJoin = useCallback(
        ({ num, remoteUser: joinedRemoteUser, room }: RoomJoinSuccessPayload) => {
            try {
                localStorage.setItem('room', room);
                void handleCallUser(num, joinedRemoteUser);
            } catch {
                socket?.emit('error:call');
            }
        },
        [handleCallUser, socket]
    );

    const handleError = useCallback(() => {
        stopMediaTracks(true);
        clearVideoElements({ clearLocal: true, reloadRemote: true });
        detachPeerListeners();
        disconnectPeerSafely();
        localStorage.removeItem('num');
        setMyStream(null);
        setRemoteStream(null);
        setRemoteUser(null);
        setIsStart(false);
        setIspeer(true);
        resetMessages();
        socket?.emit('find:pair', { email: user?.email });
    }, [
        socket,
        user,
        stopMediaTracks,
        clearVideoElements,
        detachPeerListeners,
        disconnectPeerSafely,
        setMyStream,
        setRemoteStream,
        setRemoteUser,
        setIsStart,
        setIspeer,
        resetMessages,
    ]);

    const handleDisconnect = useCallback(() => {
        const stop = localStorage.getItem('stop');

        if (stop === 'false' || stop === null) {
            localStorage.setItem('stop', 'true');

            stopMediaTracks(true);
            setMyStream(null);
            setRemoteStream(null);
            clearVideoElements({ reloadRemote: true });
            detachPeerListeners();
            peer.disconnect();

            const room = localStorage.getItem('room');
            if (room) {
                socket?.emit('leave:room', { room });
            }
            localStorage.removeItem('num');
            localStorage.removeItem('room');

            setRemoteUser(null);
            setIsStart(false);
            setIspeer(true);
            resetMessages();

            scheduleTimeout(() => {
                localStorage.setItem('skip', 'false');
                localStorage.setItem('stop', 'false');
            }, 500);

            toast.info('Other user disconnected');
        }
    }, [
        socket,
        stopMediaTracks,
        setMyStream,
        setRemoteStream,
        clearVideoElements,
        detachPeerListeners,
        setRemoteUser,
        setIsStart,
        setIspeer,
        resetMessages,
        scheduleTimeout,
    ]);

    const handleUserDisconnectedAutoSkip = useCallback(
        ({ room, reason }: AutoSkipPayload) => {
            switch (reason) {
                case 'reload':
                    toast.info('Other user refreshed their page. Finding new partner...');
                    break;
                case 'stop':
                    toast.info('Other user stopped the call. Finding new partner...');
                    break;
                case 'browser_close':
                    toast.info('Other user closed their browser. Finding new partner...');
                    break;
                case 'disconnect':
                default:
                    toast.info('Other user disconnected. Finding new partner...');
                    break;
            }

            scheduleTimeout(() => {
                handleSkipFn({ room });
            }, 1000);
        },
        [handleSkipFn, scheduleTimeout]
    );

    useEffect(() => {
        if (!socket) return;

        socket.on('pair:found', handleNewPair);
        socket.on('pair:waiting', handlePairWaiting);
        socket.on('user:added', handleAddUser);
        socket.on('room:join:success', handleUserJoin);
        socket.on('user:joined', handleRoomJoin);
        socket.on('user:disconnected:auto_skip', handleUserDisconnectedAutoSkip);
        socket.on('skip', handleSkipFn);
        socket.on('error:call', handleError);
        socket.on('disconnect:call', handleDisconnect);
        socket.on('waiting:stopped', handleWaitingStopped);

        return () => {
            socket.off('pair:found', handleNewPair);
            socket.off('pair:waiting', handlePairWaiting);
            socket.off('user:added', handleAddUser);
            socket.off('room:join:success', handleUserJoin);
            socket.off('user:joined', handleRoomJoin);
            socket.off('user:disconnected:auto_skip', handleUserDisconnectedAutoSkip);
            socket.off('skip', handleSkipFn);
            socket.off('error:call', handleError);
            socket.off('disconnect:call', handleDisconnect);
            socket.off('waiting:stopped', handleWaitingStopped);
        };
    }, [
        socket,
        handleNewPair,
        handlePairWaiting,
        handleAddUser,
        handleUserJoin,
        handleRoomJoin,
        handleUserDisconnectedAutoSkip,
        handleSkipFn,
        handleError,
        handleDisconnect,
        handleWaitingStopped,
    ]);

    return {
        handleStartStop,
        handleSkip,
    };
}
