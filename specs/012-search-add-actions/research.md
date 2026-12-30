# Research: Find Add Actions by the Name of Their Button

## R1: Same name or further search terms

- **Finding**: The names also differ for the other add actions: the buttons are called "Add channel" and "Add provider", the actions "Add notification channel" and "Add provider account". "Add channel" finds nothing in English. In all languages except Italian, the repository names differ as well.
- **Decision**: Do both: the repository action uses the text of the button, and all three actions get the names of the button and the dialog as search terms.
- **Rationale**: The names come from the existing texts, so they stay correct in every language and need no new translations.
- **Alternatives considered**: Only rename the action: "Add repositories", the title of the dialog, would then find nothing. Compare single words: finds more, but changes the results of all searches.
