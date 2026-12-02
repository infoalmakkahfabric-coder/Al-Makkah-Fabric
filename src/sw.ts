import { cleanupOutdatedCaches, precacheAndRoute } from 'workbox-precaching';

interface PushPayload {
  title?: string;
  body?: string;
  icon?: string;
  badge?: string;
  image?: string;
  url?: string;
  tag?: string;
  requireInteraction?: boolean;
}

interface SwNotificationAction {
  action: string;
  title: string;
}

interface SwWindowClient {
  url: string;
  focus: () => Promise<SwWindowClient>;
  navigate?: (url: string) => Promise<SwWindowClient | null>;
}

interface SwScope {
  __WB_MANIFEST?: Array<{ url: string; revision: string | null }>;
  skipWaiting: () => Promise<void>;
  clients: {
    claim: () => Promise<void>;
    matchAll: (options?: { type?: string; includeUncontrolled?: boolean }) => Promise<SwWindowClient[]>;
    openWindow: (url: string) => Promise<SwWindowClient | null>;
  };
  registration: {
    showNotification: (
      title: string,
      options: {
        body: string;
        icon?: string;
        badge?: string;
        image?: string;
        tag?: string;
        renotify?: boolean;
        requireInteraction?: boolean;
        vibrate?: number[];
        data?: { url?: string };
        actions?: SwNotificationAction[];
      }
    ) => Promise<void>;
  };
  location: { origin: string };
  addEventListener: (type: string, listener: (event: unknown) => void) => void;
}

const swSelf = self as unknown as SwScope;

// Activate new service worker immediately
swSelf.addEventListener('install', () => {
  void swSelf.skipWaiting();
});

swSelf.addEventListener('activate', (event: unknown) => {
  const ev = event as { waitUntil?: (p: Promise<unknown>) => void };
  ev.waitUntil?.(swSelf.clients.claim());
});

// Precache Vite build assets in production; safe empty list in dev
cleanupOutdatedCaches();
const wbManifest = (self as unknown as SwScope).__WB_MANIFEST || [];
if (wbManifest.length > 0) {
  precacheAndRoute(wbManifest);
}

// Handle incoming background Web Push notifications (even when website & browser are closed)
swSelf.addEventListener('push', (event: unknown) => {
  const pushEvent = event as {
    data?: { json?: () => PushPayload; text?: () => string };
    waitUntil: (p: Promise<unknown>) => void;
  };

  let payload: PushPayload = {};
  const rawText = pushEvent.data?.text?.() || '';
  if (rawText.trim()) {
    try {
      const parsed = JSON.parse(rawText);
      if (parsed && typeof parsed === 'object') {
        payload = parsed as PushPayload;
      }
    } catch {
      payload = {
        title: 'Makkah Fabric',
        body: rawText,
      };
    }
  }

  const title = payload.title || 'Makkah Fabric';
  const options = {
    body: payload.body || 'আমাদের স্টোরে নতুন আপডেট এসেছে — দেখতে ক্লিক করুন।',
    icon: payload.icon || '/pwa-192x192.png',
    badge: payload.badge || '/pwa-192x192.png',
    ...(payload.image ? { image: payload.image } : {}),
    tag: payload.tag || `makkah-fabric-${Date.now()}`,
    renotify: true,
    requireInteraction: Boolean(payload.requireInteraction),
    vibrate: [150, 75, 150],
    data: {
      url: payload.url || '/',
    },
    actions: [
      { action: 'open', title: 'এখনই দেখুন' },
    ],
  };

  pushEvent.waitUntil(swSelf.registration.showNotification(title, options));
});

// Handle notification click: focus open tab or open target page in fresh tab
swSelf.addEventListener('notificationclick', (event: unknown) => {
  const clickEvent = event as {
    notification: { close: () => void; data?: { url?: string } };
    waitUntil: (p: Promise<unknown>) => void;
  };
  clickEvent.notification.close();

  const rawUrl = clickEvent.notification.data?.url || '/';
  const targetUrl = rawUrl.startsWith('http') ? rawUrl : `${swSelf.location.origin}${rawUrl}`;

  clickEvent.waitUntil(
    swSelf.clients.matchAll({ type: 'window', includeUncontrolled: true }).then(async (clientsList) => {
      for (const client of clientsList) {
        if ('focus' in client) {
          try {
            if (client.navigate && client.url !== targetUrl) {
              await client.navigate(targetUrl);
            }
            return client.focus();
          } catch {
            // fallback to openWindow below
          }
        }
      }
      return swSelf.clients.openWindow(targetUrl);
    })
  );
});
