// `npm start` and the Mac app: bring a stale checkout up to date (npm install, npm run build), then serve.
// DEKKI_AUTO_BUILD=0 turns the check off.
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { main } from './index.js';
import { refreshCheckout } from './refresh.js';
import { watchParent } from './parent-watch.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

refreshCheckout(ROOT);
watchParent();
await main();
