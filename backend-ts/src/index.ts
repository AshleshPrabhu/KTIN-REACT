import http from 'http';
import { Server } from 'socket.io';
import { env } from './config/env';
import { app } from './app';
import { registerSocketHandlers } from './socket/registerSocketHandlers';

const server = http.createServer(app);
const io = new Server(server, {
    cors: {
        origin: env.ALLOWED_ORIGINS,
        credentials: true,
        methods: ['GET', 'POST'],
    },
    maxHttpBufferSize: 256 * 1024,
});

registerSocketHandlers(io);

console.log('Express trust proxy setting:', app.get('trust proxy'));

server.listen(env.PORT || 3000, () => {
    console.log(`Server is running at port ${env.PORT || 8000}`);
});
