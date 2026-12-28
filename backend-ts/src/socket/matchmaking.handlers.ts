import { Server, Socket } from 'socket.io';
import {
    addToQueue,
    createMatch,
    findQueueIndexByEmail,
    getActiveRoomBySocketId,
    getMatchByRoom,
    getPeerMember,
    getQueue,
    getSocketIdByEmail,
    getVerifiedPeerSocket,
    leaveMatchRoom,
    markSocketJoinedRoom,
    removeFromQueueBySocketId,
    removeMappingByEmail,
    removeMappingIfOwnedBy,
    removeMatchBySocketId,
    removeQueueEntryOwnedBy,
    setSocketMapping,
    updateQueueUser,
    verifyMatchMembership,
} from '../services/matchmaking.service';
import { generateRoomId } from '../utils/generateRoomId';
import { getAuthenticatedUser } from './socketAuth.middleware';
import {
    emitSocketError,
    validateOptionalEmailPayload,
    validateRoomJoinPayload,
} from './socketValidation';

export function registerMatchmakingHandlers(io: Server, socket: Socket): void {
    socket.on('add:queue', (data: unknown) => {
        try {
            const authUser = getAuthenticatedUser(socket);
            if (!authUser) {
                emitSocketError(socket, 'add:queue', 'UNAUTHORIZED', 'Authentication required.');
                return;
            }

            const validation = validateOptionalEmailPayload(data);
            if (!validation.ok) {
                emitSocketError(socket, 'add:queue', 'INVALID_PAYLOAD', validation.message);
                return;
            }

            const { email } = authUser;

            const previousMatch = removeMatchBySocketId(socket.id);
            if (previousMatch) {
                leaveMatchRoom(io, previousMatch.match);
                const previousPeerSocket = getVerifiedPeerSocket(io, previousMatch.peer);
                if (previousPeerSocket && previousPeerSocket.id !== socket.id) {
                    io.to(previousPeerSocket.id).emit('user:disconnected:auto_skip', {
                        email,
                        socketId: socket.id,
                        reason: 'disconnect',
                        room: previousMatch.match.room,
                    });
                }
            }

            const existingSocketId = getSocketIdByEmail(email);
            if (existingSocketId && existingSocketId !== socket.id) {
                removeMappingByEmail(email);
                removeFromQueueBySocketId(existingSocketId);
                const existingMatch = removeMatchBySocketId(existingSocketId);
                if (existingMatch) {
                    leaveMatchRoom(io, existingMatch.match);
                    const existingPeerSocket = getVerifiedPeerSocket(io, existingMatch.peer);
                    if (existingPeerSocket && existingPeerSocket.id !== existingSocketId) {
                        io.to(existingPeerSocket.id).emit('user:disconnected:auto_skip', {
                            email,
                            socketId: existingSocketId,
                            reason: 'disconnect',
                            room: existingMatch.match.room,
                        });
                    }
                }
                io.to(existingSocketId).emit('user:removed', { email });
            }

            const existingJobIndex = findQueueIndexByEmail(email);

            if (existingJobIndex !== -1) {
                updateQueueUser(existingJobIndex, email, socket.id);
                setSocketMapping(email, socket.id);
                socket.emit('user:updated', { email, socketId: socket.id });
            } else {
                setSocketMapping(email, socket.id);
                addToQueue(email, socket.id);
                socket.emit('user:added', { email, socketId: socket.id });
            }
        } catch (error) {
            console.log('add queue error in backend', error);
            emitSocketError(socket, 'add:queue', 'INVALID_PAYLOAD', 'Failed to join queue.');
        }
    });

    socket.on('stop:waiting', (data: unknown) => {
        try {
            const authUser = getAuthenticatedUser(socket);
            if (!authUser) {
                emitSocketError(socket, 'stop:waiting', 'UNAUTHORIZED', 'Authentication required.');
                return;
            }

            const validation = validateOptionalEmailPayload(data);
            if (!validation.ok) {
                emitSocketError(socket, 'stop:waiting', 'INVALID_PAYLOAD', validation.message);
                return;
            }

            const { email } = authUser;
            console.log('Stop waiting request received for:', email);

            if (removeQueueEntryOwnedBy(email, socket.id)) {
                console.log(`Removed ${email} from queue - user stopped waiting`);
            }

            removeMappingIfOwnedBy(email, socket.id);

            socket.emit('waiting:stopped', {
                message: 'Successfully stopped waiting for pair',
                email,
            });
        } catch (error) {
            console.error('Error in stop:waiting event:', error);
            socket.emit('error:stop', { error: 'Failed to stop waiting' });
        }
    });

    socket.on('find:pair', (data: unknown) => {
        try {
            const authUser = getAuthenticatedUser(socket);
            if (!authUser) {
                emitSocketError(socket, 'find:pair', 'UNAUTHORIZED', 'Authentication required.');
                return;
            }

            const validation = validateOptionalEmailPayload(data);
            if (!validation.ok) {
                emitSocketError(socket, 'find:pair', 'INVALID_PAYLOAD', validation.message);
                return;
            }

            const { email, userId } = authUser;
            console.log('Find pair request received for:', email);

            const queue = getQueue();
            const currentUserIndex = findQueueIndexByEmail(email);
            const mappedCallerSocketId = getSocketIdByEmail(email);
            if (
                currentUserIndex === -1 ||
                queue[currentUserIndex]?.socketId !== socket.id ||
                (mappedCallerSocketId !== undefined && mappedCallerSocketId !== socket.id)
            ) {
                console.log(`${email} is already paired or not in the queue.`);
                socket.emit('pair:error', { error: 'User is not queued.' });
                return;
            }

            if (getActiveRoomBySocketId(socket.id)) {
                removeQueueEntryOwnedBy(email, socket.id);
                console.log(`${email} already has an active pair.`);
                socket.emit('pair:error', { error: 'User is already paired.' });
                return;
            }

            let pairEntry: { email: string; socketId: string; userId: string } | null = null;
            const staleSocketIds: string[] = [];

            for (const candidate of queue) {
                if (candidate.email === email || candidate.socketId === socket.id) {
                    continue;
                }

                const candidateSocket = io.sockets.sockets.get(candidate.socketId);
                const candidateUser = candidateSocket
                    ? getAuthenticatedUser(candidateSocket)
                    : null;
                const mappedCandidateSocketId = getSocketIdByEmail(candidate.email);

                if (
                    !candidateSocket ||
                    candidateSocket.connected === false ||
                    !candidateUser ||
                    candidateUser.email !== candidate.email ||
                    (mappedCandidateSocketId !== undefined &&
                        mappedCandidateSocketId !== candidate.socketId) ||
                    getActiveRoomBySocketId(candidate.socketId) !== undefined
                ) {
                    staleSocketIds.push(candidate.socketId);
                    continue;
                }

                if (candidateUser.userId === userId || candidateUser.email === email) {
                    continue;
                }

                pairEntry = {
                    email: candidateUser.email,
                    socketId: candidateSocket.id,
                    userId: candidateUser.userId,
                };
                break;
            }

            for (const staleId of staleSocketIds) {
                removeFromQueueBySocketId(staleId);
            }

            if (
                pairEntry &&
                pairEntry.socketId !== socket.id &&
                pairEntry.userId !== userId &&
                pairEntry.email !== email
            ) {
                const removedCaller = removeQueueEntryOwnedBy(email, socket.id);
                if (!removedCaller) {
                    socket.emit('pair:error', { error: 'User is not queued.' });
                    return;
                }

                const removedPair = removeQueueEntryOwnedBy(pairEntry.email, pairEntry.socketId);
                if (!removedPair) {
                    addToQueue(email, socket.id);
                    socket.emit('pair:waiting', {
                        message: 'Waiting for a pair...',
                        email,
                    });
                    return;
                }

                let room = generateRoomId();
                while (getMatchByRoom(room)) {
                    room = generateRoomId();
                }

                const randomPick: 0 | 1 = Math.random() < 0.5 ? 0 : 1;
                const pairPick: 0 | 1 = randomPick === 1 ? 0 : 1;

                createMatch(
                    room,
                    { socketId: socket.id, userId, email, num: randomPick },
                    {
                        socketId: pairEntry.socketId,
                        userId: pairEntry.userId,
                        email: pairEntry.email,
                        num: pairPick,
                    }
                );

                io.to(pairEntry.socketId).emit('pair:found', {
                    email,
                    id: socket.id,
                    room,
                    num: pairPick,
                });

                io.to(socket.id).emit('pair:found', {
                    email: pairEntry.email,
                    id: pairEntry.socketId,
                    room,
                    num: randomPick,
                });

                console.log(`Paired ${email} with ${pairEntry.email}`);
            } else {
                console.log(`No pair found for ${email}, keeping in queue.`);
                socket.emit('pair:waiting', {
                    message: 'Waiting for a pair...',
                    email,
                });
            }
        } catch (error) {
            console.error('Error in find:pair event:', error);
            socket.emit('pair:error', { error: 'Internal server error.' });
        }
    });

    socket.on('room:join', (data: unknown) => {
        try {
            const authUser = getAuthenticatedUser(socket);
            if (!authUser) {
                emitSocketError(socket, 'room:join', 'UNAUTHORIZED', 'Authentication required.');
                return;
            }

            const validation = validateRoomJoinPayload(data);
            if (!validation.ok) {
                emitSocketError(socket, 'room:join', 'INVALID_PAYLOAD', validation.message);
                return;
            }

            const { room } = validation.value;
            const membership = verifyMatchMembership(io, socket, room);
            if (!membership || !membership.peer) {
                emitSocketError(
                    socket,
                    'room:join',
                    'FORBIDDEN',
                    'You are not authorized to join this room.'
                );
                return;
            }

            const match = getMatchByRoom(room);
            const peer = getPeerMember(room, socket.id);
            if (!match || !peer) {
                emitSocketError(
                    socket,
                    'room:join',
                    'FORBIDDEN',
                    'You are not authorized to join this room.'
                );
                return;
            }

            socket.join(room);
            markSocketJoinedRoom(room, socket.id);

            const verifiedEmail = authUser.email;
            const verifiedPeerEmail = peer.email;
            const verifiedNum = membership.caller.num;
            const verifiedRemoteUser = {
                id: peer.socketId,
                email: peer.email,
            };

            const payload = {
                message: `${verifiedEmail} and ${verifiedPeerEmail} have joined room ${room}`,
                participants: [verifiedEmail, verifiedPeerEmail],
                num: verifiedNum,
                remoteUser: verifiedRemoteUser,
                room,
            };

            socket.emit('room:join:success', payload);
            io.to(room).emit('user:joined', payload);
        } catch (error) {
            console.log('room join error', error);
            emitSocketError(socket, 'room:join', 'INVALID_PAYLOAD', 'Failed to join room.');
        }
    });
}
