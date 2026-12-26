# 7. Test plan and results

Last run: 26 December 2026.

| Set | What it covers | Result |
|---|---|---|
| Automatic tests (`npm test`) | Rates, totals, diagnosis, CSV reading, DNS verdicts, AI output checks, limits, usage counts | 32 of 32 passed |
| Visitor checks in a real browser, before release | Every screen, the tour, the chat, file import and failures, at 1366 and 390 pixels wide | 78 of 78 passed |

## On the public site, 26 December 2026

| Check | Result |
|---|---|
| AI suggestions | 9 requests, 9 usable answers, in about 3 to 8 seconds |
| Usage counts | The events from one visit appeared with the right totals |
| Feedback | Sent and counted. The text isn't shown publicly |
| Domain check | Read all four record types for github.com |

The visitor checks ran on a local copy with simulated AI and DNS replies. Checks on the public site are in the [launch checklist](09-launch-checklist.md).

## Acceptance checks

| Check | How | Result |
|---|---|---|
| Totals match the sample rows | Automatic | Pass |
| Zero and missing values don't break a rate | Automatic | Pass |
| Choosing a campaign updates the detail | Browser | Pass |
| Empty search, too few campaigns and untracked opens are explained | Browser and automatic | Pass |
| AI failure and daily limit show a labelled replacement | Browser | Pass |
| Typed text is kept after an error | Browser | Pass |
| Copy puts the right text on the clipboard | Browser | Pass |
| Email addresses and phone numbers aren't sent to the AI | Browser and automatic | Pass |
| A loaded campaign file isn't sent anywhere | Browser | Pass |
| Script code inside a file or name isn't run | Browser | Pass |
| No sideways scrolling at 390 pixels | Browser | Pass |
| Other websites can't use the helper from a browser | Automatic | Pass |
| No keys in the code | There are none to leak | Pass |

## Problems found and fixed

| Problem | Fix |
|---|---|
| Menu items overlapped on phones | Items keep their width and the menu scrolls |
| Chart text shrank until it couldn't be read on phones | The chart is drawn at the screen's size |
| AI subject lines came back in lower case and ignored the goal | Clearer instructions, and the first letter is corrected by the helper |
| Fallback subject lines were nonsense | Saved examples and fill-in templates, both labelled |

## Not tested

- Screen readers, beyond labels and keyboard use
- Real export files from each email tool. Column names are guessed, and visitors can correct them
- Heavy traffic
- Real users: see [usability feedback](08-usability-feedback.md)
