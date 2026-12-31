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

The dialog groups the events by area. Select the name of an area to turn all of its events on or off. The filters of its
events stay.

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

### Problems with a destination

A failed test shows the reason. **Delivery history** and the log of the API contain the same reason. If the service
returned a status code, it follows in parentheses.

| Reason                                    | Solution                                                                          |
| ----------------------------------------- | --------------------------------------------------------------------------------- |
| The service rejected the credentials      | Replace the token or password                                                     |
| The service did not find the recipient    | Check the chat ID, topic, or address. A Telegram user must write to the bot first |
| The service does not allow this message   | Give the token or bot the permission to send, or add the bot to the chat          |
| The service received too many messages    | Try again later or use a digest                                                   |
| The service is not reachable              | Check the server address, DNS, and firewall of the API                            |
| The service did not respond in time       | Check the service and try again                                                   |
| The destination of the channel is invalid | Select **Replace destination configuration** and enter it again                   |

ezRepo never stores or logs the output of Apprise, because it can contain tokens.

## Browser push

Browser push shows notifications of ezRepo in the browser, even when no page of ezRepo is open. It is a native transport
and does not use Apprise.

### Set up browser push

1. Generate a VAPID key pair:

   ```bash
   npx web-push generate-vapid-keys
   ```

2. Add all three variables to `.env`. The subject must be a `mailto:` or `https:` URI. The API does not start with only
   some of them.

   ```dotenv
   WEB_PUSH_VAPID_PUBLIC_KEY=...
   WEB_PUSH_VAPID_PRIVATE_KEY=...
   WEB_PUSH_VAPID_SUBJECT=mailto:admin@example.com
   ```

3. Recreate the API container. A restart does not read the changed `.env`.

   ```bash
   docker compose up --detach --wait
   ```

4. Open ezRepo with its HTTPS address. Browsers allow push only over a secure connection, except on `localhost`.
5. Select **Enable on this device** on the **Notifications** page and allow notifications in the browser. The operating
   system must also [allow notifications from the browser](#notifications-blocked-by-the-operating-system).
6. Add a channel of the type **Browser push**, select its recipients, and send a test from the channel list.

The API sends the messages through the push service of each browser vendor, so it needs outgoing HTTPS connections.

### Recipients and devices

A browser push channel sends to the recipients that are selected in the channel, on every device that they have enabled.
Each user enables push for each browser separately. On an iPhone or iPad, add ezRepo to the Home Screen first.

A delivery counts as delivered only when at least one device was reached and no device failed. ezRepo removes a
subscription when the push service reports it as expired.

Endpoints and keys of the devices are encrypted. ezRepo identifies a device by a hash of its endpoint.

### Problems with browser push

| Message                                                       | Solution                                                                                  |
| ------------------------------------------------------------- | ----------------------------------------------------------------------------------------- |
| The API has no keys                                           | Set the three variables and recreate the API container                                    |
| Browser notifications need a secure connection                | Open ezRepo with its HTTPS address                                                        |
| Your browser blocks notifications                             | Allow notifications for ezRepo in the site settings of the browser                        |
| No browser push subscriptions are registered                  | At least one recipient has no enabled device                                              |
| All browser push subscriptions of the recipients have expired | Every recipient enables the device again. If it expires again, check the operating system |
| Browser push delivery failed with status 401 or 403           | The keys have changed. Enable each device again                                           |

**Delivery history** shows the result of each attempt. The log of the API contains the status code of the push service, but
no endpoints or keys.

If a test is delivered but no notification appears, check the operating system as well.

After a change of the VAPID keys, select **Enable on this device** again on each device. The page replaces the old
subscription.

### Notifications blocked by the operating system

The operating system can block notifications from the browser even if the browser allows them for ezRepo. The browser does
not report this to ezRepo. It may hide the notifications, or its subscriptions may expire soon after you enable the
device.

- **macOS**: Open **System Settings** > **Notifications**, select the browser, and turn on **Allow notifications**. Check
  that no **Focus** is active.
- **Windows 11**: Open **Settings** > **System** > **Notifications**. Turn on notifications in general and for the browser,
  and turn off **Do not disturb**. Windows 10 calls the page **Notifications & actions** and the mode **Focus assist**.

Then select **Enable on this device** again and send a test.

## Existing channels

Existing Apprise channels are assigned a stable type from their stored URL scheme. Unknown schemes remain available
as **Custom Apprise URL**. Existing encrypted URLs and delivery records are not
rewritten or exposed.
