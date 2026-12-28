import { RequestHandler, Router } from 'express';
import { verifyJWT } from '../middlewares/auth.middleware.js';
import { postRate } from '../middlewares/rateLimit.middleware.js';
import {
    userSignUp,
    userLogin,
    userLogout,
    getCurrentUser,
} from '../controllers/user.controller.js';

interface UserRouterHandlers {
    userSignUp: RequestHandler;
    userLogin: RequestHandler;
    userLogout: RequestHandler;
    getCurrentUser: RequestHandler;
}

interface UserRouterOptions {
    authMiddleware?: RequestHandler;
    rateLimiter?: RequestHandler;
}

export function createUserRouter(
    handlers: UserRouterHandlers,
    options: UserRouterOptions = {}
) {
    const router = Router();
    const authMiddleware = options.authMiddleware ?? verifyJWT;
    const rateLimiter = options.rateLimiter ?? postRate;

    router.route('/signup').post(rateLimiter, handlers.userSignUp);
    router.route('/login').post(rateLimiter, handlers.userLogin);
    router.route('/logout').post(rateLimiter, authMiddleware, handlers.userLogout);
    router.route('/get').get(authMiddleware, handlers.getCurrentUser);

    return router;
}

const router = createUserRouter({
    userSignUp,
    userLogin,
    userLogout,
    getCurrentUser,
});

export default router;
