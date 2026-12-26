# 5. PRD: InboxIQ

First version live. Last updated 26 December 2026.

## Problem and goal

Email reports show what happened but not what to do. **Goal:** a marketer can name the one campaign to fix, the weak step and the next action within a minute.

## Requirements

| ID | Requirement | Priority | Status |
|---|---|---|---|
| R1 | Show delivered, open rate, click rate, orders and revenue, added up from the campaign rows | Must | Done |
| R2 | Rank campaigns by the size of their gap to usual | Must | Done |
| R3 | Show each step of a campaign against the usual rate | Must | Done |
| R4 | Give a reason, next steps and the limits of the evidence | Must | Done |
| R5 | Suggest 3 to 5 subject lines, preview text, 2 to 3 changes, one test and a reason | Must | Done |
| R6 | Copy one subject line or everything | Must | Done |
| R7 | Show a labelled replacement when the AI fails | Must | Done |
| R8 | Label sample data wherever it appears | Must | Done |
| R9 | Load campaigns from a CSV file without uploading it | Could | Done |
| R10 | Check SPF, DKIM, DMARC and MX for a domain | Could | Done |
| R11 | Count usage without identifying anyone, and let people opt out | Should | Done |
| R12 | Take feedback | Must | Done |

## How each rate is worked out

| Rate | Formula |
|---|---|
| Delivery rate | delivered ÷ sent |
| Open rate | opens ÷ delivered |
| Click rate | clicks ÷ delivered |
| Clicks per open | clicks ÷ opens |
| Orders per click | orders ÷ clicks |
| Order rate | orders ÷ delivered |
| Revenue per delivered email | revenue ÷ delivered |
| Unsubscribe rate | unsubscribes ÷ delivered |

A missing or zero denominator gives "–", never 0%. The total open rate leaves out campaigns that didn't track opens.

**Usual** is the middle value (median) of the other sent campaigns. One very good or bad campaign doesn't move it much.

**A step is weak** below 80% of usual. For the list, it's more than 3% bounces or 0.5% unsubscribes.

**The gap** is how many more orders the campaign would have had if that one step had matched usual, with every other step unchanged. Without order data, it uses clicks. It is for ranking and is not a forecast.

## Rules it must never break

- Never say or suggest that an email will perform better.
- Never infer inbox or spam placement from opens or DNS records.
- Never show AI output that hasn't been checked, or a template as if it were AI.
- Never send a campaign file off the visitor's device.
- Never show sample data without a label.

## Interface with the AI

`POST /recommendations`

```json
{
  "goal": "Increase demo bookings",
  "audience": "Trial users who haven't started",
  "currentSubject": "Your weekly product update",
  "emailBrief": "Explain the new reporting feature and invite users to try it",
  "tone": "Helpful and concise",
  "focus": "opens"
}
```

The reply has `subjectLines`, `previewText`, `contentSuggestions`, `experiment`, `rationale` and `model`. An error has `ok: false`, a `code` and a `message` written for the visitor.

## Not included

Email tool connections, sending, inbox placement tests, subscriber-level predictions, accounts, billing and team permissions.

## Open questions

1. Should campaigns be compared only with others of the same kind, such as sales or newsletters?
2. Is "more orders" the right unit for a team that sends newsletters?
3. Would this work better inside an email tool than beside it?
