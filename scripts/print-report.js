import { loadCompany, loadConfig } from '../src/config.js';
import { dailyReport, reportText } from '../src/report.js';
import { openStore } from '../src/store.js';

const config = loadConfig();
const store = openStore({ path: config.dbPath, timeZone: config.timeZone });
console.log(reportText(dailyReport({ store, company: loadCompany(), day: process.argv[2] })));
store.close();
