import { PrismaClient } from '@prisma/client';
import { Socket } from 'socket.io';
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

export function createSocketAuthMiddleware(findUserById: FindUserById = defaultFindUserById) {
    return async (socket: Socket, next: (err?: Error) => void): Promise<void> => {
        try {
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
