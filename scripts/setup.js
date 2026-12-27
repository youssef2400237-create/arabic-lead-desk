import { randomBytes } from 'node:crypto';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';

if (existsSync('.env')) {
  console.log('.env already exists, nothing changed.');
} else {
  const secret = () => randomBytes(18).toString('base64url');
  const text = readFileSync('.env.example', 'utf8')
    .replace(/^WEBHOOK_KEY=$/m, `WEBHOOK_KEY=${secret()}`)
    .replace(/^ADMIN_PASSWORD=$/m, `ADMIN_PASSWORD=${secret()}`)
    .replace(/^OUTBOUND_SECRET=$/m, `OUTBOUND_SECRET=${secret()}`);
  writeFileSync('.env', text, { mode: 0o600 });
  console.log('Created .env. The login password is the ADMIN_PASSWORD line in that file.');
}
