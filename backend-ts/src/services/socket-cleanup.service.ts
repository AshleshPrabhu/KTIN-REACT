import { Socket } from 'socket.io';
import {
    getEmailBySocketId,
    removeFromQueueBySocketId,
    removeMappingBySocketId,
    removeMatchBySocketId,
} from './matchmaking.service';

export function cleanupSocketOnError(socketId: string): void {
    removeMappingBySocketId(socketId);
    removeFromQueueBySocketId(socketId);
    removeMatchBySocketId(socketId);
}

export function cleanupSocketOnDisconnect(socket: Socket, reason: string): void {
    const email = getEmailBySocketId(socket.id) ?? (socket.data as { email?: string })?.email;
    const removedMatch = removeMatchBySocketId(socket.id);

    if (removedMatch?.peer) {
        console.log(
            `User ${email ?? socket.id} disconnected from room ${removedMatch.match.room}, triggering auto-skip for other user`
        );
        socket.to(removedMatch.match.room).emit('user:disconnected:auto_skip', {
            email: email ?? '',
            socketId: socket.id,
            reason: reason || 'disconnect',
            room: removedMatch.match.room,
        });
    }

    removeMappingBySocketId(socket.id);

    if (removeFromQueueBySocketId(socket.id)) {
        console.log(`Removed ${email ?? socket.id} from queue due to disconnect`);
    }
}
