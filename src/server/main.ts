// Process entry: reads PORT/HOST from env, starts the server, shuts down gracefully on SIGTERM/SIGINT.
import { randomBytes } from 'node:crypto';
import { ROOM_CODE_ALPHABET, ROOM_CODE_LENGTH } from '@numerouno/protocol';
import { createServer } from './index';
import { RoomManager } from './rooms';

const port = Number(process.env.PORT ?? 8080);
if (!Number.isInteger(port) || port < 0 || port > 65535) throw new Error(`bad PORT: ${process.env.PORT}`);

// Where `/r/{code}` sends a browser: the client app, which reads `?room=CODE` and joins.
const clientUrl = process.env.CLIENT_URL ?? 'http://localhost:5173/';
const rooms = new RoomManager({ randomBytes: (n) => randomBytes(n), ...(process.env.BOT_DELAY_MS ? { botDelayMs: Number(process.env.BOT_DELAY_MS) } : {}) }); // BOT_DELAY_MS: fast bots for e2e
const codeRe = new RegExp(`^[${ROOM_CODE_ALPHABET}]{${ROOM_CODE_LENGTH}}$`);
const server = await createServer({
  port, host: process.env.HOST,
  onMessage: rooms.handle,
  onClose: rooms.disconnect,
  inviteRedirect: (code) => {
    if (!codeRe.test(code) || !rooms.get(code)) return null;
    const url = new URL(clientUrl);
    url.searchParams.set('room', code);
    return url.href;
  },
});
console.log(`numerouno server listening on ${server.address.address}:${server.address.port}`);

for (const sig of ['SIGTERM', 'SIGINT'] as const) {
  process.once(sig, () => {
    console.log(`${sig}: closing`);
    void server.close().then(() => process.exit(0));
  });
}
