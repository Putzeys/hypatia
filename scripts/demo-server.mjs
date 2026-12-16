// Starts an isolated offline workspace; never reads or writes real connection settings.
import { mkdtemp, writeFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createLocalServer } from '../server.mjs';
import { createDemoGitHub } from '../lib/demo-github.mjs';

const fixture = createDemoGitHub(), directory = await mkdtemp(join(tmpdir(), 'hypatia-demo-'));
const configPath = join(directory, 'config.json');
await writeFile(configPath, JSON.stringify({ auth: { type: 'pat', token: 'fictional-offline-token' }, repos: fixture.repos }), { mode: 0o600 });
const port = Number(process.env.DEMO_PORT || 4174);
if (!Number.isInteger(port) || port < 1 || port > 65535) { await rm(directory, { recursive: true, force: true }); throw new Error('DEMO_PORT must be between 1 and 65535.'); }
const server = createLocalServer({ configPath, fetchImpl: fixture.fetchImpl, demo: true });
let stopping = false;
async function stop() {
  if (stopping) return; stopping = true;
  server.closeAllConnections(); server.close(); await rm(directory, { recursive: true, force: true });
}
server.on('error', async (error) => { console.error(error.code === 'EADDRINUSE' ? `Demo port ${port} is in use. Set DEMO_PORT to another port.` : 'Could not start the offline demo.'); await stop(); process.exitCode = 1; });
process.once('SIGINT', stop); process.once('SIGTERM', stop);
server.listen(port, '127.0.0.1', () => console.log(`Hypatia offline PR laboratory: http://127.0.0.1:${port}\nFictional data only. No GitHub or model-provider connection. Press Ctrl+C to stop.`));
