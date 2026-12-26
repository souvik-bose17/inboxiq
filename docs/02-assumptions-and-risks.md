# 2. Assumptions and risks

## Assumptions

| Assumption | Sure? | How to test it |
|---|---|---|
| Marketers struggle to choose what to fix, not to find the numbers | Not tested | Ask five marketers to talk through their last campaign report |
| "Your usual" is more useful than an industry average | Not tested | Show both and ask which one they would act on |
| People will export a CSV file | Not tested | Count files loaded, and how many people load a second one |
| A step 20% below usual is worth flagging | A judgement | Compare the flags with what experienced marketers would flag |
| 3% bounces and 0.5% unsubscribes are useful warning lines | Rules of thumb | Replace them with the marketer's own history |

## Risks

| Risk | What was done |
|---|---|
| Sample numbers look like real results | Labelled at the top of the page, in the data file and in the documents |
| Open rates mislead | The product says they are a rough signal, and works without them |
| A small campaign looks bad by chance | Flagged when there are fewer than 1,000 delivered emails or 50 clicks |
| Different audiences are compared as if they were the same | The advice says the audience may be the cause. Comparing by audience type is still missing |
| The AI invents a discount or a number | Subject lines and preview text with numbers missing from the brief are rejected |
| The AI is down or over its daily limit | A second model is tried, then a labelled example or template appears |
| Personal data reaches the AI | Email addresses and phone numbers are removed in the browser and again on the server. Names can't be detected reliably, so the form asks people to leave them out |
| Someone floods the AI | Daily limits per visitor and for the whole site. The free plan stops instead of charging |
| The model is withdrawn | Two models are listed in one line of `worker/worker.js` |
