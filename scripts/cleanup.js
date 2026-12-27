import { loadConfig } from '../src/config.js';
import { openStore } from '../src/store.js';

const config = loadConfig();
const store = openStore({ path: config.dbPath, timeZone: config.timeZone });
const limit = new Date(Date.now() - config.retentionDays * 86_400_000);
console.log(`Personal data removed from ${store.forgetPeopleBefore(limit)} leads older than ${config.retentionDays} days.`);
store.close();
