// Vercel build: copy the browser files into dist/ at the same paths server/start.js serves.
import { cpSync, rmSync } from 'node:fs';
rmSync('dist', {
  recursive: true,
  force: true
});
cpSync('public', 'dist', {
  recursive: true
});
cpSync('portable/index.html', 'dist/index.html');
for (const dir of ['client', 'engine']) cpSync(dir, 'dist/' + dir, {
  recursive: true
});
console.log('Built dist/');
