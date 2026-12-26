# 4. User flow

```mermaid
flowchart TD
  A[Open InboxIQ] --> B{Whose data?}
  B -->|Sample| C[See what to fix first]
  B -->|My CSV file| D[Check the columns] --> C
  C --> E[Open the campaign]
  E --> F[See the weak step, the reason and next steps]
  F --> G[Improve this email]
  G --> H{AI available?}
  H -->|Yes| I[AI suggestions]
  H -->|No| J[Labelled example or template]
  I --> K[Copy]
  J --> K
  K --> L[Mark as done]
  L --> C
```

The domain check, usage page and case study are separate pages. None of them is needed for the main flow.

| Moment | What the visitor sees |
|---|---|
| No campaign matches a filter | How to clear it |
| Fewer than four sent campaigns | Why there's no verdict yet |
| Opens weren't tracked | "Not tracked", and a diagnosis based on clicks |
| A CSV row can't be used | The row number and the reason, before anything loads |
| The AI fails | The reason, and a labelled replacement |
| Feedback can't be sent | The reason. The text stays in the box |
