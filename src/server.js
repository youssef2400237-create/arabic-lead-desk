import { createAi } from './ai/index.js';
import { createApp } from './app.js';
import { loadCompany, loadConfig } from './config.js';
import { createDelivery } from './delivery.js';
import { createPipeline } from './pipeline.js';
import { openStore } from './store.js';

let config;
try {
  config = loadConfig();
} catch (error) {
  console.error(error.message);
  process.exit(1);
}

const company = loadCompany();
const store = openStore({ path: config.dbPath, timeZone: config.timeZone });
const ai = createAi({ config, company });
const pipeline = createPipeline({ store, ai, company });
const delivery = createDelivery({ url: config.outboundUrl, secret: config.outboundSecret });
const app = createApp({ config, company, store, pipeline, delivery, ai });

const server = app.listen(config.port, config.host, (error) => {
  if (error) {
    console.error(error.code === 'EADDRINUSE'
      ? `Port ${config.port} is already in use. Change PORT in .env or stop the other program.`
      : error.message);
    process.exit(1);
  }
  console.log(`Lead desk: http://localhost:${config.port}`);
  console.log(`AI: ${ai.mode === 'live' ? config.aiModel : 'demo rules, no AI'}`);
  console.log(`Sending: ${delivery.active ? 'on' : 'off, approved replies are only saved'}`);
  pipeline.resume();
});

if (ai.check) {
  const problem = await ai.check();
  if (problem) console.error(`The AI is not working: ${problem}. New enquiries will wait for a person.`);
}

for (const signal of ['SIGINT', 'SIGTERM']) {
  process.on(signal, () => {
    server.close(async () => {
      await pipeline.idle();
      store.close();
      process.exit(0);
    });
  });
}
