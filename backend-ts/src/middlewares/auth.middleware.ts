import jwt, { JwtPayload } from 'jsonwebtoken';
import { Request, Response, NextFunction } from 'express';

// Extend Request interface to include user property
declare global {
    namespace Express {
        interface Request {
            user?: any;
        }
    }
}

export const verifyJWT = async (req: Request, res: Response, next: NextFunction) => {
    try {
        // Get the token from cookies or Authorization header
        const token = await req.header('Authorization')?.replace('Bearer ', '');
        console.log('t', token);
        // If no token is provided, return 401 Unauthorized
        if (!token) {
            return res.status(401).json({
                message: 'Authentication token is missing or user is not logged in.',
                success: false,
            });
        }

        // Verify the token
        if (!process.env.TOKEN_SECRET) {
            return res.status(500).json({
                message: 'Server configuration error.',
                success: false,
            });
        }

        const decodedToken = jwt.verify(token, process.env.TOKEN_SECRET) as JwtPayload;
        console.log(decodedToken);
        // Attach decoded user data to the request object
        req.user = decodedToken;
        next(); // Proceed to the next middleware/route handler
    } catch (error: any) {
        console.error('JWT verification error:', error?.message || 'Unknown error');

        // Handle token verification errors
        return res.status(403).json({
            message: 'Invalid or expired token. Please log in again.',
            success: false,
        });
    }
};
