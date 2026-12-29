---
title: Notification management
description: Configure channels, event subscriptions, delivery history, and optional browser push.
---

# Notification management

The **Notifications** area contains two pages:

- **Channels** configures global destinations: Email, Gotify, ntfy, Discord, Telegram, browser push, or a
  custom Apprise URL. Select **Add channel** to create one.
- **Delivery history** shows event and test deliveries, the digest that contains an event, retry state, and safe channel/device attempt details.

System administrators manage channels and see the delivery history. Other users see a channel's name, type, and events.
Every user can turn on [browser push](#browser-push) for the own devices.

## Event subscriptions

Each channel subscribes to at least one event:

- workflow runs that succeed, fail, or recover after a failure
- pull requests and issues that are opened, closed, or reopened, and merged pull requests
- dependency, code scanning, and secret scanning alerts that are opened or resolved
- new package versions reported by the update runner
- approved package updates that need your decision or are completed, with a link to the update in ezRepo
- issues and pull requests that need your decision, or whose status changed automatically, with a link to the
  [inbox](./guide/inbox)

Every event can be limited to selected repositories. Workflow events also accept workflow patterns such as `deploy-*`.
Without filters, the subscription applies to every tracked repository and workflow. **Preview matching runs** shows
recent workflow runs that match the draft.

The first synchronization of a repository does not send notifications. Each channel receives an event at most once.
A package version is announced once per repository, even when several manifests declare the package. Many versions can
appear at the same time, so use a digest for this event.

## Delivery and digests

**Delivery** controls when a channel sends its events:

- **Immediately** sends one message per event. This is the default, also for existing channels.
- **Hourly digest** collects events and sends one message at the next full hour.
- **Daily digest** collects events and sends one message at 8:00 AM server time.

A digest starts with the number of new and completed issues, pull requests, alerts, and package updates among its
events. It also shows how many entries of the [inbox](./guide/inbox) wait for a decision in the repositories of the channel.
Counts of zero are left out.

A digest groups its events by repository and links each of them. ezRepo sends no message without new events. Long
digests are shortened to fit every transport and link to ezRepo for the remaining events. If a digest fails, ezRepo
retries the whole message and does not send it again after a successful delivery.

Opened security alerts can skip the digest. **Send immediately from severity** sets the lowest severity that is sent
right away. The default is **High or above**; **Never** keeps all alerts in the digest. Exposed secrets for which the
provider reports no severity count as high.

Changing the delivery mode affects new events. Events that already wait for a digest are still sent with it.

The time zone of the API server determines the daily digest. The Docker image uses UTC. Set `TZ` in `.env` to change
it, for example `TZ=Europe/Berlin`.

## Telegram

1. Create a bot with [@BotFather](https://t.me/BotFather) in Telegram and copy its token.
2. Send the bot a message, or add it to the group or channel that receives the notifications.
3. Add a channel of the type **Telegram** in ezRepo. Enter the bot token and the chat ID, or the `@name` of a public
   channel. IDs of groups and channels are negative numbers.
4. Send a test notification from the channel list.

The numeric chat ID is part of the response of `https://api.telegram.org/bot<token>/getUpdates` after step 2.

## Destination credentials

Email, Gotify, ntfy, Discord, and Telegram forms are translated into canonical
[Apprise service URLs](https://appriseit.com/services/) by the API. A separate Apprise server is not required;
ezRepo invokes its bundled Apprise CLI for these transports.

The complete destination configuration is encrypted with ezRepo's `TOKEN_ENCRYPTION_KEY` before it is stored. It
is write-only in the API and never returned to the web application, logs, delivery history, or error messages.
Editing a channel preserves its existing destination unless **Replace destination configuration** is selected.
Changing a channel type requires deleting and recreating the channel.

## Browser push

Browser push is a native ezRepo transport and does not use Apprise. Configure all three variables to enable it:

```dotenv
WEB_PUSH_VAPID_PUBLIC_KEY=...
WEB_PUSH_VAPID_PRIVATE_KEY=...
WEB_PUSH_VAPID_SUBJECT=mailto:admin@example.com
```

Generate the VAPID key pair with `npx web-push generate-vapid-keys`. The subject must be a `mailto:` or `https:`
URI. If the variables are omitted, browser push is shown as unavailable.

Each user explicitly enables push per browser with **Enable on this device** on the **Notifications** page. Subscription endpoints and keys are
encrypted and deduplicated by a non-secret fingerprint. A browser-push channel belongs to its creator and sends to
all browsers that creator has enabled. Expired subscriptions reported with HTTP 404 or 410 are removed.

## Existing channels

Existing Apprise channels are assigned a stable type from their stored URL scheme. Unknown schemes remain available
as **Custom Apprise URL**. Existing encrypted URLs and delivery records are not
rewritten or exposed.
