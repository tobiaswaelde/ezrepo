# Research: Hint That the Operating System Can Block Browser Push

## R1: How the application learns about expired subscriptions

- **Finding**: The API stores "All browser push subscriptions of the recipients have expired." only as error of the attempt. The final error of each failed browser push is "The notification channel failed.", and the message about a failed test shows no reason for browser push.
- **Decision**: The final error contains the specific message if expired subscriptions are the only reason. All other failures keep the general one.
- **Rationale**: The message about a failed test gets its reason from the final error, as for the other channels. No new field is necessary.
- **Alternatives considered**: Read the attempts of the delivery in the web application: would search for a text in a list. A separate error code: a schema change for one hint.

## R2: Translation

- **Decision**: `parseNotificationError` gets the kind `subscriptionsExpired`. The text contains the reason and the hint.
- **Rationale**: The details and the history already translate errors with this function. The test message shows the reason for browser push if the function knows it.
- **Consequence**: Attempts of older deliveries also show the new text, because it is translated when it is shown.

## R3: Hint next to the button

- **Decision**: One muted line below the description of the card, only in the state `READY`.
- **Alternatives considered**: A warning after a subscription disappeared: the browser does not report why, and the page cannot tell this from a new device.

## R4: Settings in the documentation

- **Decision**: macOS: **System Settings > Notifications**, then the browser, and Focus. Windows 11: **Settings > System > Notifications**, then the browser, and **Do not disturb**. Windows 10 calls the page **Notifications & actions** and the feature **Focus assist**.
- **Limit**: The labels come from general knowledge of these systems and were not checked on a device.
