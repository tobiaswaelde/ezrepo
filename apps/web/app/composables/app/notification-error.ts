import { parseNotificationError } from '~/util/notification-error';

/** Translate the reason of a failed notification delivery. */
export function useNotificationError() {
  const { t } = useI18n();

  /** Return the localized reason, or the message itself when it has no translation. */
  function formatNotificationError(message: string): string {
    const error = parseNotificationError(message);
    if (!error) return message;
    const text = t(`notifications.deliveryErrors.${error.kind}`);
    return error.status ? `${text} (${error.status})` : text;
  }

  return { formatNotificationError };
}
