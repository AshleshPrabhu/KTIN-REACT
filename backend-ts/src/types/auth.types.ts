export interface PublicUserDTO {
    id: string;
    name: string;
    email: string;
}

export interface AuthTokenPayload {
    id: string;
}

export const PUBLIC_USER_SELECT = {
    id: true,
    name: true,
    email: true,
} as const;

export function toPublicUser(user: PublicUserDTO): PublicUserDTO {
    return {
        id: user.id,
        name: user.name,
        email: user.email,
    };
}

export function normalizeEmail(email: string): string {
    return email.trim().toLowerCase();
}

declare global {
    namespace Express {
        interface Request {
            userId?: string;
        }
    }
}
