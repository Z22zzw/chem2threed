import { cpSync } from 'node:fs';

// Bundle the same studio as the static Makers entry, with Hono's transport.
cpSync('public', 'dist/web', { recursive: true });
cpSync('index.html', 'dist/web/index.html');
cpSync('src/web/app.js', 'dist/web/app.js');
cpSync('src/templates', 'dist/templates', { recursive: true });
