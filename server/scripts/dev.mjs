import { spawn } from 'node:child_process';

const env = {
  ...process.env,
  NODE_ENV: process.env.NODE_ENV || 'development',
};

const child = spawn(
  process.platform === 'win32' ? 'npx.cmd' : 'npx',
  ['tsx', 'watch', 'src/index.ts'],
  {
    stdio: 'inherit',
    env,
    shell: process.platform === 'win32',
  }
);

child.on('exit', (code) => {
  process.exit(code ?? 0);
});
