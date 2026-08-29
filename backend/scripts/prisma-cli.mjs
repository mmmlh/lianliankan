import { spawnSync } from 'node:child_process';
import { config } from 'dotenv';

config({ path: '../.env' });

const command = process.platform === 'win32' ? 'prisma.cmd' : 'prisma';
const result = spawnSync(command, process.argv.slice(2), {
  env: process.env,
  shell: process.platform === 'win32',
  stdio: 'inherit',
});

process.exit(result.status ?? 1);
