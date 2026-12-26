# 10. Case study and lessons

## Context

Email tools give a small marketing team plenty of numbers and little help deciding what to do. The original idea for InboxIQ covered analytics, AI content, deliverability, subscriber intelligence and growth advice. That was too much for one short build, so it was cut to a single question: **which email should you fix first?**

## Decisions

| Decision | Why | What it costs |
|---|---|---|
| Rules find the problem, AI helps write | A diagnosis must be repeatable and easy to check | The rules can't see anything outside the numbers |
| Compare with your own usual | Industry averages mix very different lists | Needs at least four sent campaigns |
| Rank by missed orders | One unit makes different problems comparable | It can be mistaken for a forecast, so the page says it isn't |
| CSV file instead of an account connection | Works with any tool, and nobody gives a prototype a key | An extra step for the visitor |
| Cloudflare's own AI instead of a paid API | No key to leak and no bill | Smaller open models, and a daily limit |
| "Can't tell" for DKIM | Keys can have any name, so "not found" proves nothing | Less satisfying than a score |
| Show real usage | Made-up numbers would hide whether the idea works | The page may look quiet |

## How it is built

- **Website:** plain HTML, CSS and JavaScript on GitHub Pages. No build step.
- **Helper:** one Cloudflare Worker for AI, usage counts and feedback.
- **AI:** open models on Cloudflare Workers AI. If the first gives an unusable answer, a second is tried.
- **Checks on AI output:** the right shape, enough suggestions, no numbers that weren't in the brief, no guarantees.
- **Tests:** calculations, CSV reading, DNS verdicts and the helper's limits and checks.

## What was learned

- **The competitor scan changed the pitch.** Email tools already write subject lines and give advice inside reports. The unusual part is choosing between campaigns.
- **A fallback can mislead.** An early version built subject lines by cutting up the brief, and the results read badly. It was replaced with saved examples for the samples and fill-in templates for everything else, both labelled.
- **"Working" AI output still needed a product decision.** The first live answers were valid but bland: "the art of cold brew tea" for an email meant to sell bottles. Asking for a line about the goal made them more useful.
- **Missing data needs a design.** A campaign without open tracking would have shown a 0% open rate. It now says "Not tracked" and uses clicks.

## Known limits

- No user has tested it, and no result has been measured.
- All campaigns are compared together, whatever their type or audience.
- Loaded files disappear when the page is refreshed.
- AI suggestions can be bland or wrong. They need a person to check them.

## Next three bets

1. **Connect one email tool, read-only**, if people who load a file come back to load another.
2. **Save fixes and compare the next send**, to see whether a change helped.
3. **Follow domain records over time**, with a warning when one breaks.

## How it was made

Souvik Bose set the direction, scope and product rules. An AI assistant helped write the code, sample data and documents.
