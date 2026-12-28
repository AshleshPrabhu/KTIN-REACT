import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import http from 'node:http';
import { createRequire } from 'node:module';
import { after, before, beforeEach, describe, it } from 'node:test';

const require = createRequire(import.meta.url);
const express = require('express');
const cookieParser = require('cookie-parser');
const jwt = require('jsonwebtoken');

const { createUserControllers } = require('../dist/controllers/user.controller.js');
const { createUserRouter } = require('../dist/routes/user.route.js');

const TEST_SECRET = 'test-secret-for-auth-security-suite-only';

function createFakePrisma() {
    const users = new Map();
    let shouldThrowOnCreate = null;

    const applySelect = (record, select) => {
        if (!select) return { ...record };
        const result = {};
        for (const [key, enabled] of Object.entries(select)) {
            if (enabled) result[key] = record[key];
        }
        return result;
    };

    const client = {
        user: {
            findUnique: async ({ where, select }) => {
                for (const user of users.values()) {
                    if (
                        (where.email !== undefined && user.email === where.email) ||
                        (where.id !== undefined && user.id === where.id)
                    ) {
                        return applySelect(user, select);
                    }
                }
                return null;
            },
            create: async ({ data, select }) => {
                if (shouldThrowOnCreate) {
                    const err = shouldThrowOnCreate;
                    shouldThrowOnCreate = null;
                    throw err;
                }
                for (const existing of users.values()) {
                    if (existing.email === data.email) {
                        const err = new Error('Unique constraint failed on the fields: (`email`)');
                        err.code = 'P2002';
                        throw err;
                    }
                }
                const record = {
                    id: crypto.randomUUID(),
                    name: data.name,
                    email: data.email,
                    password: data.password,
                    createdAt: new Date(),
                    updatedAt: new Date(),
                };
                users.set(record.id, record);
                return applySelect(record, select);
            },
        },
        reset: () => {
            users.clear();
            shouldThrowOnCreate = null;
        },
        setNextCreateError: (error) => {
            shouldThrowOnCreate = error;
        },
    };

    return client;
}

function extractTokenCookie(setCookieHeaders) {
    const cookies = Array.isArray(setCookieHeaders)
        ? setCookieHeaders
        : setCookieHeaders
          ? [setCookieHeaders]
          : [];
    const tokenCookie = cookies.find((c) => c.startsWith('token='));
    return tokenCookie || null;
}

function getCookiePair(setCookieHeader) {
    return setCookieHeader.split(';')[0];
}

describe('Authentication security', () => {
    const fakePrisma = createFakePrisma();
    let server;
    let baseUrl;
    let originalSecret;
    let originalNodeEnv;

    before(async () => {
        originalSecret = process.env.TOKEN_SECRET;
        originalNodeEnv = process.env.NODE_ENV;
        process.env.TOKEN_SECRET = TEST_SECRET;
        process.env.NODE_ENV = 'test';

        const app = express();
        app.use(express.json());
        app.use(cookieParser());

        const controllers = createUserControllers(fakePrisma);
        const noopLimiter = (_req, _res, next) => next();
        app.use('/api/v1/users', createUserRouter(controllers, { rateLimiter: noopLimiter }));

        server = http.createServer(app);
        await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
        const addr = server.address();
        baseUrl = `http://127.0.0.1:${addr.port}`;
    });

    after(async () => {
        process.env.TOKEN_SECRET = originalSecret;
        process.env.NODE_ENV = originalNodeEnv;
        await new Promise((resolve, reject) =>
            server.close((err) => (err ? reject(err) : resolve()))
        );
    });

    beforeEach(() => {
        fakePrisma.reset();
        process.env.NODE_ENV = 'test';
        process.env.TOKEN_SECRET = TEST_SECRET;
    });

    it('signup response does not contain password and normalizes email', async () => {
        const loggedArgs = [];
        const origLog = console.log;
        console.log = (...args) => loggedArgs.push(args);

        let res;
        let body;
        try {
            res = await fetch(`${baseUrl}/api/v1/users/signup`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    name: '  Alice Example  ',
                    email: '  Alice@Example.COM  ',
                    password: 'SuperSecretPassword!123',
                }),
            });
            body = await res.json();
        } finally {
            console.log = origLog;
        }

        assert.equal(res.status, 201);
        assert.equal(body.success, true);
        assert.equal(body.user.name, 'Alice Example');
        assert.equal(body.user.email, 'alice@example.com');
        assert.deepEqual(Object.keys(body.user).sort(), ['email', 'id', 'name']);
        assert.equal('password' in body.user, false);
        assert.equal('newUser' in body, false);
        assert.equal(JSON.stringify(body).includes('SuperSecretPassword!123'), false);
        assert.equal(JSON.stringify(body).includes('$2'), false);
        assert.equal(loggedArgs.length, 0);
    });

    it('signup rejects duplicate email with 409 regardless of casing', async () => {
        const first = await fetch(`${baseUrl}/api/v1/users/signup`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
                name: 'Alice',
                email: 'alice@example.com',
                password: 'Password123!',
            }),
        });
        assert.equal(first.status, 201);

        const duplicate = await fetch(`${baseUrl}/api/v1/users/signup`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
                name: 'Alice 2',
                email: '  ALICE@EXAMPLE.COM ',
                password: 'OtherPassword123!',
            }),
        });
        const dupBody = await duplicate.json();
        assert.equal(duplicate.status, 409);
        assert.equal(dupBody.success, false);
    });

    it('signup does not return raw internal exception messages', async () => {
        const origError = console.error;
        console.error = () => {};
        fakePrisma.setNextCreateError(
            new Error('FATAL: password authentication failed for user "prisma_internal"')
        );

        let res;
        let body;
        try {
            res = await fetch(`${baseUrl}/api/v1/users/signup`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    name: 'Bob',
                    email: 'bob@example.com',
                    password: 'Password123!',
                }),
            });
            body = await res.json();
        } finally {
            console.error = origError;
        }

        assert.equal(res.status, 500);
        assert.equal(body.success, false);
        assert.equal('error' in body, false);
        assert.equal(JSON.stringify(body).includes('prisma_internal'), false);
        assert.equal(JSON.stringify(body).includes('FATAL'), false);
    });

    it('invalid login returns an identical generic response for unknown email and wrong password', async () => {
        await fetch(`${baseUrl}/api/v1/users/signup`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
                name: 'Alice',
                email: 'alice@example.com',
                password: 'CorrectPassword!1',
            }),
        });

        const unknownRes = await fetch(`${baseUrl}/api/v1/users/login`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
                email: 'nobody@example.com',
                password: 'CorrectPassword!1',
            }),
        });
        const unknownBody = await unknownRes.json();

        const wrongPwRes = await fetch(`${baseUrl}/api/v1/users/login`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
                email: '  ALICE@example.com ',
                password: 'WrongPassword!1',
            }),
        });
        const wrongPwBody = await wrongPwRes.json();

        assert.equal(unknownRes.status, 401);
        assert.equal(wrongPwRes.status, 401);
        assert.deepEqual(unknownBody, wrongPwBody);
        assert.equal(unknownBody.message, 'Invalid email or password.');
        assert.equal(unknownBody.success, false);
    });

    it('missing token is rejected', async () => {
        const getRes = await fetch(`${baseUrl}/api/v1/users/get`);
        const getBody = await getRes.json();
        assert.equal(getRes.status, 401);
        assert.equal(getBody.success, false);

        const logoutRes = await fetch(`${baseUrl}/api/v1/users/logout`, {
            method: 'POST',
        });
        const logoutBody = await logoutRes.json();
        assert.equal(logoutRes.status, 401);
        assert.equal(logoutBody.success, false);
    });

    it('authorization bearer header without cookie is rejected', async () => {
        const token = jwt.sign({ id: 'some-id' }, TEST_SECRET, {
            algorithm: 'HS256',
            expiresIn: '1h',
        });

        const res = await fetch(`${baseUrl}/api/v1/users/get`, {
            headers: {
                Authorization: `Bearer ${token}`,
            },
        });
        const body = await res.json();
        assert.equal(res.status, 401);
        assert.equal(body.success, false);
    });

    it('invalid token is rejected without logging the token', async () => {
        const logged = [];
        const origLog = console.log;
        const origError = console.error;
        console.log = (...args) => logged.push(args.join(' '));
        console.error = (...args) => logged.push(args.join(' '));

        const badToken = 'not-a-valid-jwt-secret-value';
        let res;
        let body;
        try {
            res = await fetch(`${baseUrl}/api/v1/users/get`, {
                headers: {
                    Cookie: `token=${badToken}`,
                },
            });
            body = await res.json();
        } finally {
            console.log = origLog;
            console.error = origError;
        }

        assert.equal(res.status, 401);
        assert.equal(body.success, false);
        assert.equal(logged.some((line) => line.includes(badToken)), false);
    });

    it('valid login accesses the current-user route via HttpOnly cookie and logout uses POST', async () => {
        const signupRes = await fetch(`${baseUrl}/api/v1/users/signup`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
                name: 'Carol',
                email: '  Carol@Example.COM ',
                password: 'StrongPassword!9',
            }),
        });
        assert.equal(signupRes.status, 201);

        const loginRes = await fetch(`${baseUrl}/api/v1/users/login`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
                email: ' carol@example.com ',
                password: 'StrongPassword!9',
            }),
        });
        const loginBody = await loginRes.json();

        assert.equal(loginRes.status, 200);
        assert.equal(loginBody.success, true);
        assert.equal('token' in loginBody, false);
        assert.equal('password' in loginBody.user, false);
        assert.deepEqual(Object.keys(loginBody.user).sort(), ['email', 'id', 'name']);
        assert.equal(loginBody.user.email, 'carol@example.com');

        const setCookie = extractTokenCookie(loginRes.headers.getSetCookie());
        assert.ok(setCookie, 'Expected Set-Cookie header for token');
        assert.match(setCookie, /HttpOnly/i);
        assert.match(setCookie, /SameSite=Lax/i);

        const cookiePair = getCookiePair(setCookie);

        const meRes = await fetch(`${baseUrl}/api/v1/users/get`, {
            headers: { Cookie: cookiePair },
        });
        const meBody = await meRes.json();

        assert.equal(meRes.status, 200);
        assert.equal(meBody.success, true);
        assert.deepEqual(meBody.user, loginBody.user);
        assert.equal('password' in meBody.user, false);

        const getLogoutRes = await fetch(`${baseUrl}/api/v1/users/logout`, {
            method: 'GET',
            headers: { Cookie: cookiePair },
        });
        assert.equal(getLogoutRes.status, 404);

        const postLogoutRes = await fetch(`${baseUrl}/api/v1/users/logout`, {
            method: 'POST',
            headers: { Cookie: cookiePair },
        });
        const postLogoutBody = await postLogoutRes.json();
        assert.equal(postLogoutRes.status, 200);
        assert.equal(postLogoutBody.success, true);
        const clearedCookie = extractTokenCookie(postLogoutRes.headers.getSetCookie());
        assert.ok(clearedCookie, 'Expected Set-Cookie clearing token');
        assert.match(clearedCookie, /token=;/);
    });

    it('uses Secure and SameSite=None cookies in production', async () => {
        process.env.NODE_ENV = 'production';

        await fetch(`${baseUrl}/api/v1/users/signup`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
                name: 'Prod User',
                email: 'prod@example.com',
                password: 'ProdPassword!1',
            }),
        });

        const loginRes = await fetch(`${baseUrl}/api/v1/users/login`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
                email: 'prod@example.com',
                password: 'ProdPassword!1',
            }),
        });

        assert.equal(loginRes.status, 200);
        const setCookie = extractTokenCookie(loginRes.headers.getSetCookie());
        assert.ok(setCookie, 'Expected Set-Cookie header in production');
        assert.match(setCookie, /HttpOnly/i);
        assert.match(setCookie, /Secure/i);
        assert.match(setCookie, /SameSite=None/i);
    });
});
