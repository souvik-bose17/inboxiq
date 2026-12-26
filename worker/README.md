# InboxIQ helper

A small Cloudflare Worker that asks the AI model for suggestions, counts usage and stores feedback. **It needs no API keys.** The AI and the database are connected as bindings, so there is nothing secret to leak.

| Address | What it does |
|---|---|
| `POST /recommendations` | Checks the brief, asks the model, checks the answer |
| `POST /events` | Saves usage events from a fixed list |
| `POST /feedback` | Saves feedback |
| `GET /stats` | Returns totals for the last 30 days |

**Daily limits:** 12 AI requests per visitor and 150 in total. A visitor's address is kept only as a hash that is mixed with a random value and deleted the next day.

## Set up

1. In Cloudflare, create a D1 database called `inboxiq`.
2. Create a Worker called `inboxiq-api` and paste in `worker.js`.
3. Under **Settings > Bindings**, add **Workers AI** as `AI` and the **D1 database** as `DB`.
4. If your website has a different address, change `SITE` at the top of `worker.js`.
5. Put the Worker's address in `app/config.js`.

The tables are created the first time the Worker is used.

## Read the feedback

In Cloudflare, open **D1 > inboxiq > Console** and run:

```sql
SELECT at, worked, message FROM feedback ORDER BY id DESC LIMIT 50;
```
