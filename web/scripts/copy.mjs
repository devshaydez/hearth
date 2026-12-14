// Copies the static files next to the compiled script into dist/.
import { cpSync, mkdirSync } from 'node:fs';
mkdirSync('dist', { recursive: true });
cpSync('index.html', 'dist/index.html');
cpSync('src/styles.css', 'dist/styles.css');
cpSync('assets', 'dist/assets', { recursive: true });
