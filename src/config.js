import { readFileSync } from 'node:fs';

export function loadConfig(env = process.env) {
  const config = {
    port: Number(env.PORT || 3000),
    host: env.HOST || '127.0.0.1',
    dbPath: env.DB_PATH || 'data/leads.db',
    webhookKey: env.WEBHOOK_KEY || '',
    adminPassword: env.ADMIN_PASSWORD || '',
    aiMode: env.AI_MODE || 'demo',
    aiModel: env.AI_MODEL || 'claude-opus-5-6',
    outboundUrl: env.OUTBOUND_URL || '',
    outboundSecret: env.OUTBOUND_SECRET || '',
    timeZone: env.TIME_ZONE || 'Asia/Riyadh',
    retentionDays: Number(env.RETENTION_DAYS || 180),
    secureCookie: env.SECURE_COOKIE === '1',
  };

  const problems = [];
  if (!(Number.isInteger(config.port) && config.port > 0 && config.port < 65_536)) problems.push('PORT must be a number up to 65535');
  if (config.webhookKey.length < 16) problems.push('WEBHOOK_KEY needs 16 characters or more');
  if (config.adminPassword.length < 12) problems.push('ADMIN_PASSWORD needs 12 characters or more');
  if (!['demo', 'live'].includes(config.aiMode)) problems.push('AI_MODE must be demo or live');
  if (config.outboundUrl && config.outboundSecret.length < 16) {
    problems.push('OUTBOUND_SECRET needs 16 characters or more when OUTBOUND_URL is set');
  }
  if (!(config.retentionDays >= 1)) problems.push('RETENTION_DAYS must be 1 or more');
  try {
    new Intl.DateTimeFormat('en', { timeZone: config.timeZone });
  } catch {
    problems.push(`TIME_ZONE ${config.timeZone} is not known, use a name like Asia/Riyadh`);
  }
  if (problems.length) {
    throw new Error(`Check your .env file (npm run setup creates one):\n- ${problems.join('\n- ')}`);
  }
  return config;
}

export function loadCompany(path = new URL('../config/company.json', import.meta.url)) {
  return JSON.parse(readFileSync(path, 'utf8'));
}
