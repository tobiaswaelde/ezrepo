import { computed, ref } from 'vue';

import { useEzRepoApi } from '~/composables/api/ezrepo-api';

/** Reason why browser push cannot be used, or `READY`. */
export type BrowserPushState =
  'INSECURE_CONNECTION' | 'LOADING' | 'LOAD_ERROR' | 'NOT_CONFIGURED' | 'READY' | 'UNSUPPORTED_BROWSER';

/** Reason why the device could not be changed. */
export type BrowserPushError = 'BLOCKED' | 'FAILED';

const serviceWorkerTimeoutMs = 10_000;

/** Manage the authenticated user's PushSubscription for the current browser. */
export function useBrowserPush() {
  const api = useEzRepoApi();
  const loadError = ref(false);
  const loaded = ref(false);
  const available = ref(false);
  const subscriptionCount = ref(0);
  const supported = computed(
    () => import.meta.client && 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window,
  );
  /** Browsers hide the service worker on insecure pages, so the connection is checked before the support. */
  const state = computed<BrowserPushState>(() => {
    if (loadError.value) return 'LOAD_ERROR';
    if (!loaded.value) return 'LOADING';
    if (!available.value) return 'NOT_CONFIGURED';
    if (!window.isSecureContext) return 'INSECURE_CONNECTION';
    return supported.value ? 'READY' : 'UNSUPPORTED_BROWSER';
  });
  const currentDeviceEnabled = ref(false);
  const error = ref<BrowserPushError | null>(null);
  const loading = ref(false);
  const publicKey = ref<string | null>(null);

  /** Get the subscription of the browser, which can be unknown to the server or belong to another user or key. */
  async function findSubscription(): Promise<PushSubscription | null> {
    return (await navigator.serviceWorker.getRegistration('/'))?.pushManager.getSubscription() ?? null;
  }

  /** Check that the server knows the subscription for the current user and signs messages with its key. */
  async function reachesDevice(endpointHashes: string[]): Promise<boolean> {
    if (state.value !== 'READY' || !publicKey.value) return false;
    const subscription = await findSubscription().catch(() => null);
    if (!subscription || !endpointHashes.includes(await hashEndpoint(subscription.endpoint))) return false;
    const key = subscription.options.applicationServerKey;
    // Some browsers do not report the key. The server still knows the subscription.
    return !key || encodeBase64Url(new Uint8Array(key)) === publicKey.value.replace(/=+$/, '');
  }

  /** Refresh server availability and whether messages for the current user reach this browser. */
  async function refresh(): Promise<void> {
    let endpointHashes: string[];
    try {
      const { data } = await api.browserPush.status();
      available.value = data.available;
      publicKey.value = data.publicKey;
      subscriptionCount.value = data.subscriptionCount;
      endpointHashes = data.endpointHashes;
      loaded.value = true;
      loadError.value = false;
    } catch {
      loadError.value = true;
      return;
    }
    currentDeviceEnabled.value = await reachesDevice(endpointHashes);
  }

  /** Run a change with the loading state of the button and keep the reason of a failure. */
  async function change(action: () => Promise<void>): Promise<void> {
    if (state.value !== 'READY' || loading.value) return;
    loading.value = true;
    error.value = null;
    try {
      await action();
      await refresh();
    } catch {
      error.value = 'FAILED';
    } finally {
      loading.value = false;
    }
  }

  /** Remove the subscription of the browser and its record, if the record belongs to the current user. */
  async function removeSubscription(): Promise<void> {
    const subscription = await findSubscription();
    if (!subscription) return;
    await api.browserPush.remove(subscription.endpoint);
    await subscription.unsubscribe();
  }

  /** Request permission and register the current browser under the current user. */
  async function enable(): Promise<void> {
    await change(async () => {
      const permission = await Notification.requestPermission();
      if (permission === 'denied') error.value = 'BLOCKED';
      if (permission !== 'granted') return;
      const worker = await activeServiceWorker();
      // An existing subscription belongs to another user or key, or the server lost it. Browsers reject a second one.
      await removeSubscription();
      const subscription = await worker.pushManager.subscribe({
        applicationServerKey: decodeBase64Url(publicKey.value!),
        userVisibleOnly: true,
      });
      await api.browserPush.register(subscription.toJSON());
    });
  }

  /** Remove and unsubscribe the current browser without affecting the user's other devices. */
  async function disable(): Promise<void> {
    await change(removeSubscription);
  }

  return {
    available,
    currentDeviceEnabled,
    disable,
    enable,
    error,
    loadError,
    loading,
    refresh,
    state,
    subscriptionCount,
  };
}

/** Wait for an active service worker, which subscribing needs. The browser never reports a failed installation. */
async function activeServiceWorker(): Promise<ServiceWorkerRegistration> {
  if (!(await navigator.serviceWorker.getRegistration('/')))
    await navigator.serviceWorker.register('/sw.js', { scope: '/' });
  return Promise.race([
    navigator.serviceWorker.ready,
    new Promise<never>((_resolve, reject) => {
      window.setTimeout(() => reject(new Error('The service worker is not active.')), serviceWorkerTimeoutMs);
    }),
  ]);
}

/** Hash an endpoint like the API does to identify the subscription without sending the endpoint. */
async function hashEndpoint(endpoint: string): Promise<string> {
  const hash = await window.crypto.subtle.digest('SHA-256', new TextEncoder().encode(endpoint));
  return Array.from(new Uint8Array(hash), (byte) => byte.toString(16).padStart(2, '0')).join('');
}

function encodeBase64Url(value: Uint8Array): string {
  return window
    .btoa(String.fromCharCode(...value))
    .replace(/\+/g, '-')
    .replace(/\//g, '_')
    .replace(/=+$/, '');
}

function decodeBase64Url(value: string): Uint8Array<ArrayBuffer> {
  const padded = `${value}${'='.repeat((4 - (value.length % 4)) % 4)}`.replace(/-/g, '+').replace(/_/g, '/');
  const binary = window.atob(padded);
  return Uint8Array.from(binary, (character) => character.charCodeAt(0));
}
