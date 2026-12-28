import { PrismaClient } from '@prisma/client';
import bcryptjs from 'bcryptjs';
import { CookieOptions, Request, Response } from 'express';
import jwt from 'jsonwebtoken';
import {
    AuthTokenPayload,
    PUBLIC_USER_SELECT,
    PublicUserDTO,
    normalizeEmail,
    toPublicUser,
} from '../types/auth.types';

const INVALID_CREDENTIALS_MESSAGE = 'Invalid email or password.';
const ONE_DAY_MS = 24 * 60 * 60 * 1000;

interface AuthUserRecord extends PublicUserDTO {
    password: string;
}

export interface UserPrismaClient {
    user: {
        findUnique: (args: {
            where: { email: string } | { id: string };
            select:
                | typeof PUBLIC_USER_SELECT
                | { id: true; name: true; email: true; password: true };
        }) => Promise<PublicUserDTO | AuthUserRecord | null>;
        create: (args: {
            data: { name: string; email: string; password: string };
            select: typeof PUBLIC_USER_SELECT;
        }) => Promise<PublicUserDTO>;
    };
}

function getBaseCookieOptions(): CookieOptions {
    const isProduction = process.env.NODE_ENV === 'production';
    return {
        httpOnly: true,
        secure: isProduction,
        sameSite: isProduction ? 'none' : 'lax',
        path: '/',
    };
}

function getErrorMessage(error: unknown): string {
    return error instanceof Error ? error.message : 'Unknown error';
}

function isUniqueConstraintError(error: unknown): boolean {
    return (
        typeof error === 'object' &&
        error !== null &&
        'code' in error &&
        (error as { code?: unknown }).code === 'P2002'
    );
}

export function createUserControllers(prismaClient: UserPrismaClient) {
    const userSignUp = async (req: Request, res: Response): Promise<void> => {
        try {
            const { name, password, email } = req.body ?? {};
            if (
                typeof name !== 'string' ||
                typeof email !== 'string' ||
                typeof password !== 'string'
            ) {
                res.status(400).json({
                    message: 'Please fill all the fields',
                    success: false,
                });
                return;
            }

            const trimmedName = name.trim();
            const normalizedEmail = normalizeEmail(email);

            if (!trimmedName || !normalizedEmail || password.trim() === '') {
                res.status(400).json({
                    message: 'Please fill all the fields',
                    success: false,
                });
                return;
            }

            const existingUser = await prismaClient.user.findUnique({
                where: { email: normalizedEmail },
                select: PUBLIC_USER_SELECT,
            });
            if (existingUser) {
                res.status(409).json({
                    message: 'User with the given email already exists',
                    success: false,
                });
                return;
            }

            const salt = await bcryptjs.genSalt(10);
            const hashedPassword = await bcryptjs.hash(password, salt);

            const newUser = await prismaClient.user.create({
                data: {
                    name: trimmedName,
                    email: normalizedEmail,
                    password: hashedPassword,
                },
                select: PUBLIC_USER_SELECT,
            });

            res.status(201).json({
                message: 'User created successfully',
                success: true,
                user: toPublicUser(newUser),
            });
        } catch (error: unknown) {
            if (isUniqueConstraintError(error)) {
                res.status(409).json({
                    message: 'User with the given email already exists',
                    success: false,
                });
                return;
            }

            console.error('User signup error:', getErrorMessage(error));
            res.status(500).json({
                message: 'An error occurred while signing up. Please try again later.',
                success: false,
            });
        }
    };

    const userLogin = async (req: Request, res: Response): Promise<void> => {
        try {
            const { email, password } = req.body ?? {};

            if (typeof email !== 'string' || typeof password !== 'string') {
                res.status(400).json({
                    message: 'Email and password are required.',
                    success: false,
                });
                return;
            }

            const normalizedEmail = normalizeEmail(email);

            if (!normalizedEmail || !password) {
                res.status(400).json({
                    message: 'Email and password are required.',
                    success: false,
                });
                return;
            }

            const user = (await prismaClient.user.findUnique({
                where: { email: normalizedEmail },
                select: {
                    id: true,
                    name: true,
                    email: true,
                    password: true,
                },
            })) as AuthUserRecord | null;

            if (!user) {
                res.status(401).json({
                    message: INVALID_CREDENTIALS_MESSAGE,
                    success: false,
                });
                return;
            }

            const validPassword = await bcryptjs.compare(password, user.password);
            if (!validPassword) {
                res.status(401).json({
                    message: INVALID_CREDENTIALS_MESSAGE,
                    success: false,
                });
                return;
            }

            const tokenSecret = process.env.TOKEN_SECRET;
            if (!tokenSecret) {
                res.status(500).json({
                    message: 'Server configuration error.',
                    success: false,
                });
                return;
            }

            const tokenPayload: AuthTokenPayload = { id: user.id };
            const token = jwt.sign(tokenPayload, tokenSecret, {
                algorithm: 'HS256',
                expiresIn: '1d',
            });

            res.status(200)
                .cookie('token', token, {
                    ...getBaseCookieOptions(),
                    maxAge: ONE_DAY_MS,
                })
                .json({
                    user: toPublicUser(user),
                    message: 'User logged in successfully.',
                    success: true,
                });
        } catch (error: unknown) {
            console.error('User login error:', getErrorMessage(error));
            res.status(500).json({
                message: 'An error occurred while logging in. Please try again later.',
                success: false,
            });
        }
    };

    const userLogout = async (_req: Request, res: Response): Promise<void> => {
        try {
            res.status(200).clearCookie('token', getBaseCookieOptions()).json({
                message: 'User logged out successfully.',
                success: true,
            });
        } catch (error: unknown) {
            console.error('User logout error:', getErrorMessage(error));
            res.status(500).json({
                message: 'Failed to log out user.',
                success: false,
            });
        }
    };

    const getCurrentUser = async (req: Request, res: Response): Promise<void> => {
        try {
            const userId = req.userId;
            if (!userId) {
                res.status(401).json({
                    message: 'Authentication required.',
                    success: false,
                });
                return;
            }

            const user = await prismaClient.user.findUnique({
                where: { id: userId },
                select: PUBLIC_USER_SELECT,
            });

            if (!user) {
                res.status(401).json({
                    message: 'Authentication required.',
                    success: false,
                });
                return;
            }

            res.status(200).json({
                user: toPublicUser(user),
                success: true,
            });
        } catch (error: unknown) {
            console.error('Get current user error:', getErrorMessage(error));
            res.status(500).json({
                message: 'Internal server error.',
                success: false,
            });
        }
    };

    return { userSignUp, userLogin, userLogout, getCurrentUser };
}

const prisma = new PrismaClient();
const { userSignUp, userLogin, userLogout, getCurrentUser } = createUserControllers(
    prisma as unknown as UserPrismaClient
);

export { userSignUp, userLogin, userLogout, getCurrentUser };
