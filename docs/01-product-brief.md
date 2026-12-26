# 1. Product brief

**InboxIQ shows an email marketer which campaign to fix first and why, then helps rewrite it.**

## Problem

Email tools report opens, clicks and orders for each campaign. The marketer still has to decide which campaign is worth fixing, which step failed and what to change.

This comes from desk research and experience of email work. No customer interviews have been done.

## Who it is for

Someone who runs email at a small company, sends a few campaigns a month and has little time for analysis.

## What it offers

One ranked list of weak campaigns, each with a reason, the next steps and what the numbers can't show.

## Hypothesis

If marketers see one ranked problem with a reason, they will act on it more often than if they see another dashboard.

**It would be wrong if** people open a campaign, read the advice and leave without changing anything, or say they already knew.

## Scope of the first version

| Priority | Feature | Decision |
|---|---|---|
| Must | Campaign list, detail, diagnosis and next steps | Built |
| Must | Sample data, labelled as made up | Built |
| Must | AI suggestions, with a labelled fallback | Built |
| Must | Phone layout, error and empty states, public site | Built |
| Should | Filters, sorting and copy buttons | Built |
| Could | Load your own campaign numbers from a CSV file | Built. It makes the site useful with real data |
| Could | SPF, DKIM, DMARC and MX check | Built. Public records only |
| Could | Direct connection to an email tool | Deferred |
| Could | Accounts and saved history | Deferred |
| Won't | Sending email, inbox placement scores, revenue promises | Out of scope |

The CSV import and domain check were "defer" in the original 48-hour plan. They were added because neither needs an account, a key or stored customer data.
