import { useCallback, useEffect, useRef, useState } from 'react';
import { registerSW } from 'virtual:pwa-register';
import { safeFetchJson } from '../utils/safeFetchJson';

const DEVICE_ID_KEY = 'makkah_push_device_id';
const PROMPT_DISMISSED_KEY = 'makkah_push_dismissed_at';
const WELCOME_SHOWN_KEY = 'makkah_push_welcome_shown';

export function getOrCreatePushDeviceId(): string {
  try {
    const existing = localStorage.getItem(DEVICE_ID_KEY);
    if (existing && existing.length >= 8) return existing;
    const generated = `dev_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 10)}`;
    localStorage.setItem(DEVICE_ID_KEY, generated);
    return generated;
  } catch {
    return `dev_${Date.now().toString(36)}`;
  }
}

function urlBase64ToUint8Array(base64String: string): Uint8Array {
  const padding = '='.repeat((4 - (base64String.length % 4)) % 4);
  const base64 = (base64String + padding).replace(/-/g, '+').replace(/_/g, '/');
  const rawData = window.atob(base64);
  const outputArray = new Uint8Array(rawData.length);
  for (let i = 0; i < rawData.length; ++i) {
    outputArray[i] = rawData.charCodeAt(i);
  }
  return outputArray;
}

function detectPlatform(): 'mobile' | 'desktop' {
  const ua = (navigator.userAgent || '').toLowerCase();
  return /android|iphone|ipad|ipod|mobile|tablet/.test(ua) ? 'mobile' : 'desktop';
}

export async function linkOrderToPushDevice(params: {
  orderNumber: string;
  phone: string;
  customerName?: string;
  totalAmount?: number;
  sendConfirmation?: boolean;
}): Promise<void> {
  try {
    const deviceId = getOrCreatePushDeviceId();
    let endpoint: string | undefined;
    if ('serviceWorker' in navigator) {
      const reg = await navigator.serviceWorker.getRegistration();
      const sub = await reg?.pushManager?.getSubscription();
      endpoint = sub?.endpoint;
    }
    await safeFetchJson<{ ok?: boolean }>('/api/push/link-order', {
      method: 'POST',
      body: JSON.stringify({
        deviceId,
        ...(endpoint ? { endpoint } : {}),
        orderNumber: params.orderNumber,
        phone: params.phone,
        customerName: params.customerName,
        totalAmount: params.totalAmount,
        sendConfirmation: params.sendConfirmation ?? true,
      }),
    });
  } catch (err) {
    console.warn('Push link-order notice:', err instanceof Error ? err.message : err);
  }
}

let swRegisteredOnce = false;

export function usePushNotifications(options: {
  autoPromptOnVisit?: boolean;
  phone?: string;
  email?: string;
  isAdmin?: boolean;
}) {
  const { autoPromptOnVisit = true, phone, email, isAdmin } = options;

  const isSupported =
    typeof window !== 'undefined' &&
    'Notification' in window &&
    'serviceWorker' in navigator &&
    'PushManager' in window;

  const [permission, setPermission] = useState<NotificationPermission>(
    typeof window !== 'undefined' && 'Notification' in window ? Notification.permission : 'default'
  );
  const [isSubscribed, setIsSubscribed] = useState(false);
  const [busy, setBusy] = useState(false);
  const [dismissedPrompt, setDismissedPrompt] = useState<boolean>(() => {
    try {
      const ts = Number(sessionStorage.getItem(PROMPT_DISMISSED_KEY) || '0');
      return Date.now() - ts < 6 * 60 * 60 * 1000;
    } catch {
      return false;
    }
  });
  const autoAttemptedRef = useRef(false);

  // Register PWA Service Worker once on load
  useEffect(() => {
    if (!isSupported || swRegisteredOnce) return;
    swRegisteredOnce = true;
    try {
      registerSW({
        immediate: true,
        onRegisterError(err) {
          console.warn('Service worker registration note:', err);
        },
      });
    } catch {
      // ignore fallback
    }
  }, [isSupported]);

  const syncSubscriptionToServer = useCallback(
    async (showWelcomeIfFirst = false) => {
      if (!isSupported || Notification.permission !== 'granted') return false;
      try {
        const registration = await navigator.serviceWorker.ready;
        const { publicKey } = await safeFetchJson<{ publicKey?: string }>('/api/push/public-key');
        if (!publicKey) return false;

        let subscription = await registration.pushManager.getSubscription();
        if (!subscription) {
          const applicationServerKey = urlBase64ToUint8Array(publicKey);
          subscription = await registration.pushManager.subscribe({
            userVisibleOnly: true,
            applicationServerKey: applicationServerKey.buffer as ArrayBuffer,
          });
        }

        const deviceId = getOrCreatePushDeviceId();
        const jsonSub = subscription.toJSON();
        if (!jsonSub.endpoint || !jsonSub.keys?.p256dh || !jsonSub.keys?.auth) {
          return false;
        }

        const subscribeResult = await safeFetchJson<{ ok?: boolean }>('/api/push/subscribe', {
          method: 'POST',
          body: JSON.stringify({
            deviceId,
            platform: detectPlatform(),
            ...(phone ? { phone } : {}),
            ...(email ? { email } : {}),
            ...(isAdmin !== undefined ? { isAdmin } : {}),
            subscription: {
              endpoint: jsonSub.endpoint,
              expirationTime: jsonSub.expirationTime ?? null,
              keys: {
                p256dh: jsonSub.keys.p256dh,
                auth: jsonSub.keys.auth,
              },
            },
          }),
        });

        if (subscribeResult.ok) {
          setIsSubscribed(true);
          if (showWelcomeIfFirst && !localStorage.getItem(WELCOME_SHOWN_KEY)) {
            localStorage.setItem(WELCOME_SHOWN_KEY, '1');
            await registration.showNotification('Makkah Fabric — নোটিফিকেশন চালু হয়েছে', {
              body: 'এখন থেকে নতুন অফার, ডিসকাউন্ট ও আপনার অর্ডারের সব আপডেট সরাসরি ফোনে/ডেস্কটপে পৌঁছে যাবে।',
              icon: '/pwa-192x192.png',
              badge: '/pwa-192x192.png',
              tag: 'makkah-welcome-push',
            });
          }
          return true;
        }
      } catch (err) {
        console.warn('Web push subscribe warning:', err);
      }
      return false;
    },
    [isSupported, phone, email, isAdmin]
  );

  // Sync automatically whenever already granted OR user details (phone/email/admin) update
  useEffect(() => {
    if (isSupported && permission === 'granted') {
      void syncSubscriptionToServer(false);
    }
  }, [isSupported, permission, syncSubscriptionToServer]);

  const requestAndSubscribe = useCallback(async () => {
    if (!isSupported) return false;
    setBusy(true);
    try {
      const result = await Notification.requestPermission();
      setPermission(result);
      if (result === 'granted') {
        const ok = await syncSubscriptionToServer(true);
        setDismissedPrompt(true);
        return ok;
      }
      return false;
    } catch {
      return false;
    } finally {
      setBusy(false);
    }
  }, [isSupported, syncSubscriptionToServer]);

  // Automatic first-interaction permission trigger when autoPromptOnVisit is ON
  useEffect(() => {
    if (!isSupported || !autoPromptOnVisit || permission !== 'default' || autoAttemptedRef.current) {
      return;
    }
    const onFirstInteraction = () => {
      if (autoAttemptedRef.current) return;
      autoAttemptedRef.current = true;
      void requestAndSubscribe();
    };
    window.addEventListener('click', onFirstInteraction, { capture: true, once: true });
    return () => {
      window.removeEventListener('click', onFirstInteraction, { capture: true });
    };
  }, [isSupported, autoPromptOnVisit, permission, requestAndSubscribe]);

  const dismissPrompt = useCallback(() => {
    setDismissedPrompt(true);
    try {
      sessionStorage.setItem(PROMPT_DISMISSED_KEY, String(Date.now()));
    } catch {
      // ignore
    }
  }, []);

  return {
    isSupported,
    permission,
    isSubscribed,
    busy,
    shouldShowPrompt: isSupported && autoPromptOnVisit && permission === 'default' && !dismissedPrompt,
    requestAndSubscribe,
    dismissPrompt,
  };
}
