import { PrismaClient } from '@prisma/client';
import { Socket } from 'socket.io';
import { isIP } from 'net';
import { verifyTokenPayload } from '../middlewares/auth.middleware';
import { normalizeEmail, PUBLIC_USER_SELECT, PublicUserDTO } from '../types/auth.types';
import { AuthenticatedSocketData } from '../types/socket.types';

export type FindUserById = (id: string) => Promise<PublicUserDTO | null>;

let prismaInstance: PrismaClient | null = null;

export async function defaultFindUserById(id: string): Promise<PublicUserDTO | null> {
    if (!prismaInstance) {
        prismaInstance = new PrismaClient();
    }
    return prismaInstance.user.findUnique({
        where: { id },
        select: PUBLIC_USER_SELECT,
    });
}

export function extractTokenFromCookieHeader(cookieHeader: string | undefined): string | null {
    if (typeof cookieHeader !== 'string' || !cookieHeader.trim()) {
        return null;
    }

    const cookies = cookieHeader.split(';');
    for (const part of cookies) {
        const separatorIndex = part.indexOf('=');
        if (separatorIndex === -1) continue;

        const name = part.slice(0, separatorIndex).trim();
        if (name !== 'token') continue;

        const rawValue = part.slice(separatorIndex + 1).trim();
        if (!rawValue) return null;

        try {
            const decoded = decodeURIComponent(rawValue).trim();
            return decoded || null;
        } catch {
            return null;
        }
    }

    return null;
}

export function getAuthenticatedUser(socket: Socket): AuthenticatedSocketData | null {
    const data = socket.data as Partial<AuthenticatedSocketData> | undefined;
    if (
        !data ||
        typeof data.userId !== 'string' ||
        !data.userId.trim() ||
        typeof data.email !== 'string' ||
        !data.email.trim() ||
        typeof data.name !== 'string'
    ) {
        return null;
    }

    return {
        userId: data.userId,
        email: data.email,
        name: data.name,
    };
}

function isLoopbackAddress(address: string | undefined): boolean {
    if (!address) return false;
    const normalized = address.toLowerCase().split('%')[0];
    const ipv4 = normalized.startsWith('::ffff:') ? normalized.slice(7) : normalized;
    return normalized === '::1' || (isIP(ipv4) === 4 && ipv4.startsWith('127.'));
}

function isLoopbackHost(hostHeader: string | undefined): boolean {
    if (!hostHeader) return false;
    try {
        const hostname = new URL(`http://${hostHeader}`).hostname.toLowerCase();
        return hostname === 'localhost' || isLoopbackAddress(hostname);
    } catch {
        return false;
    }
}

function authenticateBenchmarkSocket(socket: Socket, next: (err?: Error) => void): boolean {
    if (process.env.BENCHMARK_MODE !== 'true') return false;
    if (process.env.NODE_ENV === 'production') {
        next(new Error('Benchmark mode is disabled in production.'));
        return true;
    }
    if (
        !isLoopbackAddress(socket.conn.remoteAddress) ||
        !isLoopbackHost(socket.handshake.headers.host)
    ) {
        next(new Error('Benchmark mode accepts local loopback connections only.'));
        return true;
    }

    const userId = socket.handshake.headers['x-benchmark-user-id'];
    if (typeof userId !== 'string' || !/^benchmark-user-\d{4}$/.test(userId)) {
        next(new Error('Invalid benchmark user ID.'));
        return true;
    }

    const socketData = socket.data as Partial<AuthenticatedSocketData>;
    socketData.userId = userId;
    socketData.email = `${userId}@benchmark.local`;
    socketData.name = 'Benchmark User';
    next();
    return true;
}

export function createSocketAuthMiddleware(findUserById: FindUserById = defaultFindUserById) {
    return async (socket: Socket, next: (err?: Error) => void): Promise<void> => {
        try {
            if (authenticateBenchmarkSocket(socket, next)) return;

            const tokenSecret = process.env.TOKEN_SECRET;
            if (!tokenSecret) {
                next(new Error('Server configuration error.'));
                return;
            }

            const cookieHeader = socket.handshake.headers.cookie;
            const token = extractTokenFromCookieHeader(cookieHeader);
            if (!token) {
                next(new Error('Authentication required.'));
                return;
            }

            const userId = verifyTokenPayload(token, tokenSecret);
            if (!userId) {
                next(new Error('Unauthorized'));
                return;
            }

            const user = await findUserById(userId);
            if (!user || typeof user.id !== 'string' || typeof user.email !== 'string') {
                next(new Error('Unauthorized'));
                return;
            }

            const normalizedEmail = normalizeEmail(user.email);
            if (!normalizedEmail) {
                next(new Error('Unauthorized'));
                return;
            }

            const socketData = socket.data as Partial<AuthenticatedSocketData>;
            socketData.userId = user.id;
            socketData.email = normalizedEmail;
            socketData.name = typeof user.name === 'string' ? user.name : '';

            next();
        } catch (error: unknown) {
            console.error(
                'Socket authentication error:',
                error instanceof Error ? error.message : 'Unknown error'
            );
            next(new Error('Unauthorized'));
        }
    };
}
