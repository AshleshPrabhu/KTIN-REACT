import jwt, { JwtPayload } from 'jsonwebtoken';
import { Request, Response, NextFunction } from 'express';
import '../types/auth.types';

export const verifyJWT = (req: Request, res: Response, next: NextFunction): void => {
    try {
        const token = req.cookies?.token;

        if (typeof token !== 'string' || !token.trim()) {
            res.status(401).json({
                message: 'Authentication token is missing or user is not logged in.',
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

        const decoded = jwt.verify(token, tokenSecret, { algorithms: ['HS256'] });
        if (
            typeof decoded !== 'object' ||
            decoded === null ||
            typeof (decoded as JwtPayload).id !== 'string' ||
            !(decoded as JwtPayload).id.trim()
        ) {
            res.status(401).json({
                message: 'Invalid or expired token. Please log in again.',
                success: false,
            });
            return;
        }

        req.userId = (decoded as JwtPayload).id;
        next();
    } catch (error: unknown) {
        console.error('JWT verification error:', error instanceof Error ? error.message : 'Unknown error');

        res.status(401).json({
            message: 'Invalid or expired token. Please log in again.',
            success: false,
        });
    }
};
