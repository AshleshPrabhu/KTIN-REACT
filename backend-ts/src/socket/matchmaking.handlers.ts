import { Server, Socket } from 'socket.io';
import {
    AddQueuePayload,
    FindPairPayload,
    RoomJoinPayload,
    StopWaitingPayload,
} from '../types/matchmaking.types';
import {
    addToQueue,
    findPairIndex,
    findQueueIndexByEmail,
    getQueue,
    getQueueUserAt,
    hasEmailMapping,
    removeFromQueueAt,
    removeFromQueueByEmail,
    removeMappingByEmail,
    setSocketMapping,
    updateQueueUser,
} from '../services/matchmaking.service';
import { generateRoomId } from '../utils/generateRoomId';

export function registerMatchmakingHandlers(io: Server, socket: Socket): void {
    socket.on('add:queue', async (data: AddQueuePayload) => {
        try {
            const { email } = data;

            if (hasEmailMapping(email)) {
                const existingSocketId = removeMappingByEmail(email);

                if (existingSocketId) {
                    io.to(existingSocketId).emit('user:removed', { email });
                }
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
        }
    });

    socket.on('stop:waiting', async (data: StopWaitingPayload) => {
        try {
            const { email } = data;
            console.log('Stop waiting request received for:', email);

            if (removeFromQueueByEmail(email)) {
                console.log(`Removed ${email} from queue - user stopped waiting`);
            }

            removeMappingByEmail(email);

            socket.emit('waiting:stopped', {
                message: 'Successfully stopped waiting for pair',
                email,
            });
        } catch (error) {
            console.error('Error in stop:waiting event:', error);
            socket.emit('error:stop', { error: 'Failed to stop waiting' });
        }
    });

    socket.on('find:pair', async (data: FindPairPayload) => {
        try {
            const { email } = data;
            console.log('Find pair request received for:', email);
            console.log('Current Queue:', getQueue());

            const currentUserIndex = findQueueIndexByEmail(email);
            if (currentUserIndex === -1) {
                console.log(`${email} is already paired or not in the queue.`);
            }

            const pairIndex = findPairIndex(email);

            if (pairIndex !== -1) {
                const pair = getQueueUserAt(pairIndex);
                const room = generateRoomId();
                const randomPick = Math.random() < 0.5 ? 0 : 1;

                // Preserves existing splice behavior from index.ts.
                removeFromQueueAt(currentUserIndex);
                removeFromQueueAt(pairIndex > currentUserIndex ? pairIndex - 1 : pairIndex);

                io.to(pair.socketId).emit('pair:found', {
                    email,
                    id: socket.id,
                    room,
                    num: randomPick === 1 ? 0 : 1,
                });

                io.to(socket.id).emit('pair:found', {
                    email: pair.email,
                    id: pair.socketId,
                    room,
                    num: randomPick,
                });

                console.log(`Paired ${email} with ${pair.email}`);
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

    socket.on('room:join', (data: RoomJoinPayload) => {
        try {
            const { room, email, peerEmail, num, remoteUser } = data;
            socket.join(room);
            socket.emit('room:join:success', {
                message: `${email} and ${peerEmail} have joined room ${room}`,
                participants: [email, peerEmail],
                num,
                remoteUser,
                room,
            });
            io.to(room).emit('user:joined', {
                message: `${email} and ${peerEmail} have joined room ${room}`,
                participants: [email, peerEmail],
                num,
                remoteUser,
                room,
            });
        } catch (error) {
            console.log('room join error', error);
        }
    });
}
