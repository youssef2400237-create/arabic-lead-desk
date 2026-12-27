import { readFileSync } from 'node:fs';
import { loadConfig } from '../src/config.js';

const config = loadConfig();
const samples = JSON.parse(readFileSync(new URL('../samples/enquiries.json', import.meta.url), 'utf8'));

for (const sample of samples) {
  let response;
  try {
    response = await fetch(`http://localhost:${config.port}/api/enquiries`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'X-Webhook-Key': config.webhookKey },
      body: JSON.stringify(sample),
    });
  } catch {
    console.error('The lead desk is not running. Start it with: npm start');
    process.exit(1);
  }
  const { id, duplicate, error } = await response.json();
  console.log(error ?? `${sample.name}: ${duplicate ? 'already there' : 'received'}, lead ${id}`);
}
