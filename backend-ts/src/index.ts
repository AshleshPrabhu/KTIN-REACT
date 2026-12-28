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

const benchmarkMode = process.env.BENCHMARK_MODE === 'true';
if (benchmarkMode && process.env.NODE_ENV === 'production') {
    throw new Error('BENCHMARK_MODE cannot be enabled in production.');
}
if (benchmarkMode) {
    console.warn('BENCHMARK_MODE enabled: local synthetic identities only');
}

const onListening = () => {
    console.log(`Server is running at port ${env.PORT || 8000}`);
};
if (benchmarkMode) {
    server.listen(Number(env.PORT || 3000), '127.0.0.1', onListening);
} else {
    server.listen(env.PORT || 3000, onListening);
}
