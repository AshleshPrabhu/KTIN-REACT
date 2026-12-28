import { io } from 'socket.io-client';
import { mkdirSync, readFileSync, writeFileSync } from 'fs';
import os from 'os';
import { dirname, join, resolve } from 'path';
import { fileURLToPath } from 'url';

const URL = process.env.URL || 'http://localhost:3000';
const benchTokenInput = process.env.BENCH_TOKEN?.trim();
if (!benchTokenInput) {
    console.error('BENCH_TOKEN is required to authenticate benchmark Socket.IO clients.');
    process.exit(1);
}
let BENCH_TOKENS;
try {
    const tokenSource = benchTokenInput.startsWith('@')
        ? readFileSync(resolve(benchTokenInput.slice(1)), 'utf8')
        : benchTokenInput;
    BENCH_TOKENS = [...new Set(tokenSource.split(/[,\r\n]+/).map((token) => token.trim()).filter(Boolean))];
} catch (error) {
    console.error(
        `Unable to read BENCH_TOKEN token list: ${error instanceof Error ? error.message : error}`
    );
    process.exit(1);
}
if (!BENCH_TOKENS.length) {
    console.error('BENCH_TOKEN must contain at least one JWT.');
    process.exit(1);
}

const now = () => performance.now();
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const all = new Set();
const lines = [];
const records = [];
const log = (line) => { console.log(line); lines.push(line); };
let nextTokenIndex = 0;

const RUNS = Number(process.env.RUNS || 100);
const SIGNALING_RUNS = Number(process.env.SIGNALING_RUNS || 200);
const CONCURRENT_USERS = Number(process.env.CONCURRENT_USERS || 500);
const LOAD_LEVELS = (process.env.LOAD_LEVELS || '100,250,500,1000')
    .split(',')
    .map(Number)
    .filter((n) => Number.isFinite(n) && n > 0);
const LOAD_SECONDS = Number(process.env.LOAD_SECONDS || 10);
const MESSAGE_INTERVAL_MS = Number(process.env.MESSAGE_INTERVAL_MS || 50);
const requiredTokenCount = Math.max(
    RUNS * 2,
    CONCURRENT_USERS,
    ...LOAD_LEVELS.map((n) => n * 2),
    2
);
if (BENCH_TOKENS.length < requiredTokenCount) {
    console.error(
        `BENCH_TOKEN provides ${BENCH_TOKENS.length} distinct JWTs; this configuration needs at least ${requiredTokenCount} for separate authenticated users.`
    );
    process.exit(1);
}

const wait = (s, ev, ms = 5000) => new Promise((res, rej) => {
    const h = (d) => { clearTimeout(t); res(d ?? true); };
    const t = setTimeout(() => { s.off(ev, h); rej(new Error(`timeout: ${ev}`)); }, ms);
    s.once(ev, h);
});
const connect = async () => {
    const token = BENCH_TOKENS[nextTokenIndex++ % BENCH_TOKENS.length];
    const s = io(URL, {
        transports: ['websocket'],
        forceNew: true,
        extraHeaders: { Cookie: `token=${token}` },
    });
    all.add(s);
    await wait(s, 'connect');
    return s;
};
const closeAll = async () => {
    all.forEach((s) => s.close());
    all.clear();
    await sleep(1000);
};
const user = async () => {
    const s = await connect();
    const added = wait(s, 'user:added');
    s.emit('add:queue', {});
    await added;
    return s;
};
const pair = async () => {
    const a = await user(), b = await user();
    const found = Promise.all([wait(a, 'pair:found'), wait(b, 'pair:found')]);
    b.emit('find:pair', {});
    const [fa] = await found;
    return { a, b, room: fa.room };
};
const joinPairRoom = async ({ a, b, room }) => {
    const joined = [wait(a, 'room:join:success'), wait(b, 'room:join:success')];
    a.emit('room:join', { room });
    b.emit('room:join', { room });
    await Promise.all(joined);
};
const stats = (x) => {
    if (!x.length) return 'no samples';
    const values = [...x].sort((m, n) => m - n);
    const p = (q) => values[Math.max(0, Math.ceil(q * values.length) - 1)];
    const mean = values.reduce((sum, value) => sum + value, 0) / values.length;
    return `n=${values.length} min=${values[0].toFixed(2)} mean=${mean.toFixed(2)} p50=${p(0.5).toFixed(2)} p95=${p(0.95).toFixed(2)} p99=${p(0.99).toFixed(2)} max=${p(1).toFixed(2)} (ms)`;
};
const statsObject = (x) => {
    if (!x.length) return { count: 0 };
    const values = [...x].sort((m, n) => m - n);
    const percentile = (q) => values[Math.max(0, Math.ceil(q * values.length) - 1)];
    const mean = values.reduce((sum, value) => sum + value, 0) / values.length;
    return {
        count: values.length,
        minMs: Number(values[0].toFixed(2)),
        meanMs: Number(mean.toFixed(2)),
        p50Ms: Number(percentile(0.5).toFixed(2)),
        p95Ms: Number(percentile(0.95).toFixed(2)),
        p99Ms: Number(percentile(0.99).toFixed(2)),
        maxMs: Number(percentile(1).toFixed(2)),
    };
};
const timed = async (from, out, payload, to, inEv) => {
    const got = wait(to, inEv), t = now();
    from.emit(out, payload);
    await got;
    return now() - t;
};
const test = async (name, fn) => {
    const startedAt = new Date().toISOString();
    const started = now();
    try {
        const result = await fn();
        log(`${name}: ${result}`);
        records.push({ name, status: 'PASS', startedAt, durationMs: Number((now() - started).toFixed(2)), result });
    } catch (e) {
        log(`${name}: FAILED (${e.message})`);
        records.push({ name, status: 'FAIL', startedAt, durationMs: Number((now() - started).toFixed(2)), error: e.message });
    }
    await closeAll();
};

await test('connect', async () => {
    const x = [];
    for (let i = 0; i < RUNS; i++) { const t = now(); await connect(); x.push(now() - t); }
    return stats(x);
});

await test('matchmaking (sequential)', async () => {
    const x = [];
    for (let i = 0; i < RUNS; i++) {
        const a = await user(), b = await user();
        const found = Promise.all([wait(a, 'pair:found'), wait(b, 'pair:found')]);
        const t = now();
        b.emit('find:pair', { email: b.email });
        await found;
        x.push(now() - t);
    }
    return stats(x);
});

await test('signaling + events', async () => {
    const match = await pair();
    const { a, b, room } = match;
    await joinPairRoom(match);
    const cases = {
        offer: ['user:call', { to: b.id, offer: { type: 'offer' } }, 'incomming:call'],
        answer: ['call:accepted', { to: b.id, ans: { type: 'answer' } }, 'call:accepted'],
        ice: [
            'ice-candidate',
            { to: b.id, candidate: { candidate: 'candidate:benchmark' } },
            'ice-candidate',
        ],
        chat: ['message:send', { to: b.id, message: { text: 'hi' } }, 'message:receive'],
        typing: ['typing', { to: b.id }, 'typing'],
        skip: ['skip', { to: b.id, room }, 'skip'],
    };
    let out = '';
    for (const [name, [ev, payload, inEv]] of Object.entries(cases)) {
        const x = [];
        for (let i = 0; i < SIGNALING_RUNS; i++) x.push(await timed(a, ev, payload, b, inEv));
        out += `\n  ${name}: ${stats(x)}`;
    }
    return out;
});

await test('disconnect auto-skip', async () => {
    const match = await pair();
    const { a, b } = match;
    await joinPairRoom(match);
    const got = wait(b, 'user:disconnected:auto_skip', 2000), t = now();
    a.close();
    await got;
    return `notified in ${(now() - t).toFixed(2)}ms`;
});

await test('concurrent matchmaking', async () => {
    const N = CONCURRENT_USERS, x = [], paired = new Set();
    const socks = await Promise.all(Array.from({ length: N }, connect));
    socks.forEach((s, i) => {
        const t = now();
        s.on('pair:found', () => { x.push(now() - t); paired.add(i); });
        s.emit('add:queue', {});
        s.emit('find:pair', {});
    });
    await sleep(5000);
    return `paired ${paired.size}/${N}, ${stats(x)}`;
});

log(`load ramp (${1000 / MESSAGE_INTERVAL_MS} msg/s per pair, ${LOAD_SECONDS}s each):`);
for (const n of LOAD_LEVELS) {
    await test(`  ${n * 2} users`, async () => {
        const pairs = [], x = [];
        let sent = 0;
        for (let i = 0; i < n; i++) pairs.push(await pair());
        pairs.forEach(({ b }) => b.on('message:receive', ({ message }) => {
            const sentAt = Number(message?.text);
            if (Number.isFinite(sentAt)) x.push(now() - sentAt);
        }));
        const timers = pairs.map(({ a, b }) => setInterval(() => {
            sent++;
            a.emit('message:send', { to: b.id, message: { text: String(now()) } });
        }, MESSAGE_INTERVAL_MS));
        await sleep(LOAD_SECONDS * 1000);
        timers.forEach(clearInterval);
        await sleep(2000);
        return `delivered ${x.length}/${sent}, ${(x.length / LOAD_SECONDS).toFixed(0)} msg/s, ${stats(x)}`;
    });
}

if (process.env.TOKEN) {
    await test('GET /users/get (DB)', async () => {
        const x = [], codes = {};
        const end = now() + 10000;
        await Promise.all(Array.from({ length: 20 }, async () => {
            while (now() < end) {
                const t = now();
                const r = await fetch(`${URL}/api/v1/users/get`, { headers: { Authorization: `Bearer ${process.env.TOKEN}` } });
                await r.text();
                codes[r.status] = (codes[r.status] || 0) + 1;
                x.push(now() - t);
            }
        }));
        return `${(x.length / 10).toFixed(0)} req/s, status ${JSON.stringify(codes)}, ${stats(x)}`;
    });
}

const scriptDir = dirname(fileURLToPath(import.meta.url));
const dir = resolve(join(scriptDir, 'results'));
mkdirSync(dir, { recursive: true });

const metadata = {
    date: new Date().toISOString(),
    target: URL,
    node: process.version,
    platform: process.platform,
    architecture: process.arch,
    cpuCount: os.cpus().length,
    cpuModel: os.cpus()[0]?.model || 'unknown',
    memoryGb: Number((os.totalmem() / 2 ** 30).toFixed(2)),
    configuration: {
        runs: RUNS,
        signalingRuns: SIGNALING_RUNS,
        concurrentUsers: CONCURRENT_USERS,
        loadLevels: LOAD_LEVELS,
        loadSeconds: LOAD_SECONDS,
        messageIntervalMs: MESSAGE_INTERVAL_MS,
        benchmarkTokenCount: BENCH_TOKENS.length,
        databaseRouteTested: Boolean(process.env.TOKEN),
    },
};

const outputBase = `v2-authenticated-${metadata.date.replace(/[:.]/g, '-')}`;
const reportPath = join(dir, `${outputBase}.md`);
const jsonPath = join(dir, `${outputBase}.json`);

writeFileSync(reportPath, [
    '# Benchmark results',
    '',
    `- Date: ${metadata.date}`,
    `- Target: ${metadata.target}`,
    `- Load generator: ${metadata.cpuCount} x ${metadata.cpuModel}, ${metadata.memoryGb} GB RAM, Node ${metadata.node}`,
    `- Configuration: ${JSON.stringify(metadata.configuration)}`,
    '',
    '```text',
    ...lines,
    '```',
    '',
    'The JSON file beside this report contains structured results for V2 comparison.',
].join('\n'), { flag: 'wx' });

writeFileSync(jsonPath, JSON.stringify({ metadata, records, rawOutput: lines }, null, 2), {
    flag: 'wx',
});
console.log(`saved to ${reportPath}`);
console.log(`saved to ${jsonPath}`);
process.exit(0);
