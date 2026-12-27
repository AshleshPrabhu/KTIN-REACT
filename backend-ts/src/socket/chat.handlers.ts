import { Server, Socket } from 'socket.io';
import { MessageSendPayload, TargetSocketPayload } from '../types/socket.types';

export function registerChatHandlers(io: Server, socket: Socket): void {
    socket.on('typing', ({ to }: TargetSocketPayload) => {
        if (to) {
            io.to(to).emit('typing');
        }
    });

    socket.on('notTyping', ({ to }: TargetSocketPayload) => {
        if (to) {
            io.to(to).emit('notTyping');
        }
    });

    socket.on('message:send', ({ to, message }: MessageSendPayload) => {
        try {
            io.to(to).emit('message:receive', {
                message,
            });
        } catch (error) {
            console.log('send message error in backend', error);
        }
    });
}
