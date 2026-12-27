# Arabic lead desk

Customers write to a company in Arabic through its website, WhatsApp or email. This program reads each message, works out what the customer wants, scores how strong the lead is and drafts a reply. An employee reviews the draft and approves it. Nothing is sent without that approval.

[النسخة العربية](README.ar.md)

![One enquiry: its score, the customer's words, the facts found in them and a reply waiting for approval](docs/lead.png)

The company and the customers in the pictures are made up.

## What happens to a message

1. A website form, n8n, Make or any other tool sends it to `POST /api/enquiries`. A message that arrives twice is saved once.
2. Phone numbers and email addresses are taken out of the text. The AI then fills in a fixed list of facts: service, city, district, area, budget and start date.
3. Plain code turns the facts into a score out of 100, and the page shows the points behind it.
4. The AI drafts a reply that asks only for what is missing. A second AI call checks the draft, and rules in code look for prices, discounts, free offers, deadlines, guarantees and links. A draft with a problem is rewritten once, and anything still wrong is shown to the employee.
5. The employee edits, approves or rejects the reply, or asks for a new draft.
6. The approved text goes to a webhook you choose, which sends it by WhatsApp, SMS or email.

Complaints and messages that are not enquiries go straight to a person. So does anything the AI could not read.

## Try it

You need Node.js 24 or newer. The database is a single file, so there is nothing else to install.

```bash
npm install
npm run setup    # creates .env with random secrets
npm start        # http://localhost:3000
```

Then, in a second terminal:

```bash
npm run demo     # sends ten made-up enquiries
```

Log in with the `ADMIN_PASSWORD` line from `.env`.

This is demo mode: fixed rules stand in for the AI, so it needs no key and costs nothing. The rules handle the sample messages and little else.

![The list of enquiries, strongest first](docs/list.png)

## Use a real AI model

Set `AI_MODE=live` in `.env`, then give the program access to the Anthropic API:

```bash
ant auth login   # or set ANTHROPIC_API_KEY, ant CLI: https://github.com/anthropics/anthropic-cli
```

Each enquiry makes three calls (read, write, check), or five when the draft is rewritten. The default model needs an API account with the standard 30-day data retention. `AI_MODEL` changes the model.

## Connect it

**Messages in.** Send `POST /api/enquiries` with the header `X-Webhook-Key` set to your `WEBHOOK_KEY`. In n8n or Make this is one HTTP request step.

| Field | Required | Notes |
| --- | --- | --- |
| `source` | yes | Where it came from, such as `whatsapp` |
| `message` | yes | 3 to 4,000 characters |
| `name`, `phone` | no | A reply can only be approved when there is a valid phone number |
| `externalId` | no | The sender's own ID, used to recognise repeats |

**Approved replies out.** Set `OUTBOUND_URL` to a webhook that sends the message. It receives:

```json
{
  "event": "reply.approved",
  "leadId": 2,
  "source": "واتساب",
  "name": "نورة",
  "phone": "+966500000002",
  "text": "..."
}
```

To check that a request is genuine, compute the HMAC-SHA256 of `<X-Timestamp>.<raw body>` with your `OUTBOUND_SECRET` and compare it with the `X-Signature` header (`sha256=<hex>`). A repeated request carries the same `Idempotency-Key`.

**Daily report.** `GET /api/report?day=2026-12-27`, with the same key, returns the numbers for one day and a short Arabic text that a scheduled step can post to the team. `npm run report` prints the same text for today, and `npm run report -- 2026-12-27` for another day.

## Score

| Fact | Points |
| --- | --- |
| The service is one the company offers | 30 |
| The city is one it works in | 20 |
| Area: 150 m² or more, 80 or more, smaller | 20, 12, 6 |
| Budget: 50,000 SAR or more, smaller | 15, 8 |
| Start: within a month, within three months, later | 15, 10, 3 |

Services, cities and the limits for strong and medium leads are in `config/company.json`. A service with `"askArea": false`, such as plumbing, is not asked about its area. The points are in `src/scoring.js`.

## Safety

- Two people who approve the same reply at the same moment send it once.
- The AI never receives the name field, a phone number or an email address. A name the customer writes inside the message can still reach it.
- AI answers must match a fixed shape. An answer that is refused, cut off or malformed is thrown away, and the message goes to a person.
- The customer's text is passed to the AI as data, and the AI has no tools. A hidden instruction can at worst spoil a draft, and a person reads every draft.
- The pages need a password, limit login attempts and refuse forms sent from other websites.
- `npm run cleanup` removes names, phone numbers and messages from leads older than `RETENTION_DAYS`. Run it once a day.

## Tests

```bash
npm test
```

The tests start the real server and database in memory and cover the points above. The code that talks to the AI runs with the official SDK against a local stand-in server. It has not been run against the paid API yet.

## Limits

- There is one shared password, without separate employee accounts.
- Sessions are kept in memory, so a restart logs everyone out.
- By default only the same computer can open it. To put it online, set `HOST=0.0.0.0`, run it behind HTTPS and set `SECURE_COOKIE=1`. Behind a proxy, the request limits count all visitors as one.

Fonts: Alexandria and IBM Plex Sans Arabic, both under the SIL Open Font License (`public/fonts`).
