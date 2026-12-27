import { Socket } from 'socket.io';
import {
    findQueueIndexBySocketId,
    getEmailBySocketId,
    removeFromQueueAt,
    removeFromQueueBySocketId,
    removeMappingBySocketId,
} from './matchmaking.service';

export function cleanupSocketOnError(socketId: string): void {
    removeMappingBySocketId(socketId);
    removeFromQueueAt(findQueueIndexBySocketId(socketId));
}

export function cleanupSocketOnDisconnect(socket: Socket, reason: string): void {
    const email = getEmailBySocketId(socket.id);

    if (email) {
        const rooms = [...socket.rooms];
        const room = rooms.find((r) => r !== socket.id);

        if (room) {
            console.log(
                `User ${email} disconnected from room ${room}, triggering auto-skip for other user`
            );
            socket.to(room).emit('user:disconnected:auto_skip', {
                email,
                socketId: socket.id,
                reason: reason || 'disconnect',
                room,
            });
        }

        removeMappingBySocketId(socket.id);

        if (removeFromQueueBySocketId(socket.id)) {
            console.log(`Removed ${email} from queue due to disconnect`);
        }
    }
}
