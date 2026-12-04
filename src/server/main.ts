// Process entry: reads PORT/HOST from env, starts the server, shuts down gracefully on SIGTERM/SIGINT.
import { createServer } from './index';

const port = Number(process.env.PORT ?? 8080);
if (!Number.isInteger(port) || port < 0 || port > 65535) throw new Error(`bad PORT: ${process.env.PORT}`);

const server = await createServer({ port, host: process.env.HOST });
console.log(`numerouno server listening on ${server.address.address}:${server.address.port}`);

for (const sig of ['SIGTERM', 'SIGINT'] as const) {
  process.once(sig, () => {
    console.log(`${sig}: closing`);
    void server.close().then(() => process.exit(0));
  });
}
