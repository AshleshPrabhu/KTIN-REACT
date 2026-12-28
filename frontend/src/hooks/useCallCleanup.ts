import { useCallback, useEffect, useRef } from 'react';
import type { MutableRefObject } from 'react';
import type { Socket } from 'socket.io-client';
import peer from '../../service/peer';
import type { RemoteUser, User } from '../types/room';

interface UseCallCleanupOptions {
    socket: Socket | null;
    user: User | null;
    remoteUser: RemoteUser | null;
    myStream: MediaStream | null;
    remoteStream: MediaStream | null;
    videoRef: MutableRefObject<HTMLVideoElement | null>;
    myVideoRef: MutableRefObject<HTMLVideoElement | null>;
}

function stopStreamTracks(stream: MediaStream | null) {
    if (!stream) return;
    stream.getTracks().forEach((track) => {
        try {
            track.stop();
        } catch (error) {
            console.error('Error stopping track:', error);
        }
    });
}

export function useCallCleanup({
    socket,
    user,
    remoteUser,
    myStream,
    remoteStream,
    videoRef,
    myVideoRef,
}: UseCallCleanupOptions) {
    const socketRef = useRef<Socket | null>(socket);
    const userRef = useRef<User | null>(user);
    const remoteUserRef = useRef<RemoteUser | null>(remoteUser);
    const myStreamRef = useRef<MediaStream | null>(myStream);
    const remoteStreamRef = useRef<MediaStream | null>(remoteStream);
    const timersRef = useRef<Set<ReturnType<typeof setTimeout>>>(new Set());

    useEffect(() => {
        socketRef.current = socket;
    }, [socket]);

    useEffect(() => {
        userRef.current = user;
    }, [user]);

    useEffect(() => {
        remoteUserRef.current = remoteUser;
    }, [remoteUser]);

    useEffect(() => {
        myStreamRef.current = myStream;
    }, [myStream]);

    useEffect(() => {
        remoteStreamRef.current = remoteStream;
    }, [remoteStream]);

    const scheduleTimeout = useCallback((callback: () => void, delayMs: number) => {
        const timerId = setTimeout(() => {
            timersRef.current.delete(timerId);
            callback();
        }, delayMs);
        timersRef.current.add(timerId);
        return timerId;
    }, []);

    const clearScheduledTimeouts = useCallback(() => {
        timersRef.current.forEach((timerId) => clearTimeout(timerId));
        timersRef.current.clear();
    }, []);

    const stopMediaTracks = useCallback((includeRemote = true) => {
        stopStreamTracks(myStreamRef.current);
        if (includeRemote) {
            stopStreamTracks(remoteStreamRef.current);
        }
    }, []);

    const clearVideoElements = useCallback(
        (options?: { clearLocal?: boolean; reloadRemote?: boolean }) => {
            if (videoRef.current) {
                videoRef.current.srcObject = null;
                if (options?.reloadRemote) {
                    videoRef.current.load();
                }
            }
            if (options?.clearLocal && myVideoRef.current) {
                myVideoRef.current.srcObject = null;
            }
        },
        [videoRef, myVideoRef]
    );

    const disconnectPeerSafely = useCallback(() => {
        try {
            peer.disconnect();
        } catch (error) {
            console.error('Error disconnecting peer:', error);
        }
    }, []);

    const resetCallStorage = useCallback(() => {
        localStorage.removeItem('room');
        localStorage.removeItem('num');
        localStorage.setItem('skip', 'false');
        localStorage.setItem('stop', 'false');
    }, []);

    const cleanupOnExit = useCallback(() => {
        const room = localStorage.getItem('room');
        const currentRemoteUser = remoteUserRef.current;
        const currentUser = userRef.current;
        const currentSocket = socketRef.current;

        clearScheduledTimeouts();
        resetCallStorage();
        stopMediaTracks(true);
        clearVideoElements({ clearLocal: true });
        disconnectPeerSafely();
        window.pendingIceCandidates = [];

        if (currentRemoteUser && room && currentSocket?.connected) {
            try {
                currentSocket.emit('browser:closing', {
                    user: currentUser?.email,
                    remote: currentRemoteUser.id,
                    room,
                });

                currentSocket.emit('disconnect:call', {
                    user: currentUser?.email,
                    remote: currentRemoteUser.id,
                    room,
                    isReload: true,
                });

                currentSocket.emit('leave:room', { room });
            } catch (error) {
                console.error('Error notifying backend:', error);
            }
        }
    }, [
        clearScheduledTimeouts,
        resetCallStorage,
        stopMediaTracks,
        clearVideoElements,
        disconnectPeerSafely,
    ]);

    useEffect(() => {
        window.addEventListener('beforeunload', cleanupOnExit);
        window.addEventListener('unload', cleanupOnExit);

        return () => {
            window.removeEventListener('beforeunload', cleanupOnExit);
            window.removeEventListener('unload', cleanupOnExit);
        };
    }, [cleanupOnExit]);

    useEffect(() => {
        return () => {
            cleanupOnExit();
        };
    }, [cleanupOnExit]);

    return {
        scheduleTimeout,
        clearScheduledTimeouts,
        stopMediaTracks,
        clearVideoElements,
        disconnectPeerSafely,
        resetCallStorage,
    };
}
