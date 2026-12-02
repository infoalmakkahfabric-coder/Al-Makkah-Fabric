/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { ErrorBoundary } from './components/ErrorBoundary';
import { AdminDashboard } from './components/admin/AdminDashboard';
import { CartDrawer } from './components/storefront/CartDrawer';
import { CheckoutPage } from './components/storefront/CheckoutPage';
import { HomePage } from './components/storefront/HomePage';
import { LoginPage } from './components/storefront/LoginPage';
import { OrderTrackingPage } from './components/storefront/OrderTrackingPage';
import { ProductLandingPage } from './components/storefront/ProductLandingPage';
import { StoreFooter } from './components/storefront/StoreFooter';
import { StoreHeader } from './components/storefront/StoreHeader';
import {
  OfflineIndicator,
  PushPermissionBanner,
} from './components/storefront/PWAAndPushControls';
import { WhatsAppWidget } from './components/storefront/WhatsAppWidget';
import { AuthProvider, useAuth } from './context/AuthContext';
import { StoreProvider, useStore } from './context/StoreContext';
import { usePushNotifications } from './hooks/usePushNotifications';
import { updateDocumentMeta } from './utils/formatters';

function getCurrentLocationPath(): string {
  return `${window.location.pathname}${window.location.search}`;
}

function AppShell() {
  const { siteSettings, previewSettings, setPreviewSettings } = useStore();
  const { customerProfile, adminProfile, isAuthorizedAdmin } = useAuth();
  const [locationPath, setLocationPath] = useState<string>(() => getCurrentLocationPath());

  const pushState = usePushNotifications({
    autoPromptOnVisit: siteSettings.notificationsConfig?.webPush?.autoPromptOnVisit ?? true,
    phone: customerProfile?.phone,
    email: adminProfile?.email || customerProfile?.email,
    isAdmin: isAuthorizedAdmin,
  });

  const navigate = useCallback((nextPath: string) => {
    const target = nextPath.startsWith('/') ? nextPath : `/${nextPath}`;
    if (getCurrentLocationPath() !== target) {
      window.history.pushState({}, '', target);
    }
    setLocationPath(target);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }, []);

  useEffect(() => {
    const onPopState = () => {
      setLocationPath(getCurrentLocationPath());
    };
    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
  }, []);

  const parsedRoute = useMemo(() => {
    const url = new URL(locationPath, window.location.origin);
    return {
      pathname: url.pathname,
      searchParams: url.searchParams,
    };
  }, [locationPath]);

  // Synchronize page title and OpenGraph meta for non-product routes
  useEffect(() => {
    const brandName = siteSettings.brand.name || 'Makkah Fabric';
    const tagline = siteSettings.brand.tagline || 'প্রিমিয়াম বাংলাদেশি থ্রি-পিস কালেকশন';

    if (parsedRoute.pathname === '/admin') {
      updateDocumentMeta({
        title: `অ্যাডমিন ড্যাশবোর্ড | ${brandName}`,
        description: `${brandName} — ই-কমার্স ম্যানেজমেন্ট ও অ্যাডমিন প্যানেল`,
      });
    } else if (parsedRoute.pathname === '/login' || parsedRoute.pathname === '/account') {
      updateDocumentMeta({
        title: `লগইন ও অ্যাকাউন্ট | ${brandName}`,
        description: `${brandName} — Google বা মোবাইল নম্বর দিয়ে লগইন করুন অথবা গেস্ট হিসেবে অর্ডার করুন।`,
      });
    } else if (parsedRoute.pathname === '/checkout') {
      updateDocumentMeta({
        title: `অর্ডার ও চেকআউট | ${brandName}`,
        description: `${brandName} থেকে সহজ গেস্ট চেকআউটের মাধ্যমে থ্রি-পিস অর্ডার করুন।`,
      });
    } else if (parsedRoute.pathname === '/track') {
      updateDocumentMeta({
        title: `অর্ডার ট্র্যাকিং | ${brandName}`,
        description: `আপনার অর্ডারের বর্তমান অবস্থা এবং কুরিয়ার আপডেট দেখুন।`,
      });
    } else if (!parsedRoute.pathname.startsWith('/product/')) {
      updateDocumentMeta({
        title: `${brandName} — ${tagline}`,
        description: tagline,
      });
    }
  }, [parsedRoute.pathname, siteSettings.brand.name, siteSettings.brand.tagline]);

  // Inject Facebook Pixel when valid numeric Pixel ID is configured
  useEffect(() => {
    const pixelId = (siteSettings.analytics.facebookPixelId || '').trim();
    if (!/^\d{8,20}$/.test(pixelId)) return;

    const existing = document.getElementById('nm-fb-pixel');
    if (existing?.getAttribute('data-pixel-id') === pixelId) return;
    if (existing) existing.remove();

    type FbqFunction = ((...args: unknown[]) => void) & {
      callMethod?: (...args: unknown[]) => void;
      queue?: unknown[];
      push?: unknown;
      loaded?: boolean;
      version?: string;
    };

    const w = window as unknown as {
      fbq?: FbqFunction;
      _fbq?: FbqFunction;
    };

    if (!w.fbq) {
      const fbqFn: FbqFunction = (...args: unknown[]) => {
        if (fbqFn.callMethod) {
          fbqFn.callMethod(...args);
        } else {
          fbqFn.queue?.push(args);
        }
      };
      fbqFn.push = fbqFn;
      fbqFn.loaded = true;
      fbqFn.version = '2.0';
      fbqFn.queue = [];
      w.fbq = fbqFn;
      w._fbq = fbqFn;
    }

    const script = document.createElement('script');
    script.id = 'nm-fb-pixel';
    script.async = true;
    script.src = 'https://connect.facebook.net/en_US/fbevents.js';
    script.setAttribute('data-pixel-id', pixelId);
    script.onload = () => {
      w.fbq?.('init', pixelId);
      w.fbq?.('track', 'PageView');
    };
    document.head.appendChild(script);
  }, [siteSettings.analytics.facebookPixelId]);

  // Inject Google Analytics GA4 when valid Measurement ID is configured
  useEffect(() => {
    const gaId = (siteSettings.analytics.googleAnalyticsId || '').trim();
    if (!/^G-[A-Z0-9]{6,16}$/i.test(gaId)) return;

    const existing = document.getElementById('nm-ga4-script');
    if (existing?.getAttribute('data-ga-id') === gaId) return;
    if (existing) existing.remove();

    const w = window as unknown as {
      dataLayer?: unknown[];
      gtag?: (...args: unknown[]) => void;
    };
    w.dataLayer = w.dataLayer || [];
    if (!w.gtag) {
      w.gtag = (...args: unknown[]) => {
        w.dataLayer?.push(args);
      };
    }

    const script = document.createElement('script');
    script.id = 'nm-ga4-script';
    script.async = true;
    script.src = `https://www.googletagmanager.com/gtag/js?id=${encodeURIComponent(gaId)}`;
    script.setAttribute('data-ga-id', gaId);
    script.onload = () => {
      w.gtag?.('js', new Date());
      w.gtag?.('config', gaId);
    };
    document.head.appendChild(script);
  }, [siteSettings.analytics.googleAnalyticsId]);

  if (parsedRoute.pathname === '/admin') {
    return <AdminDashboard onNavigateStorefront={navigate} />;
  }

  const renderStorefrontPage = () => {
    if (parsedRoute.pathname.startsWith('/product/')) {
      const slug = decodeURIComponent(parsedRoute.pathname.slice('/product/'.length)).replace(/\/+$/, '');
      return (
        <ProductLandingPage
          slug={slug}
          onNavigate={navigate}
          onOpenProduct={(nextSlug) => navigate(`/product/${nextSlug}`)}
        />
      );
    }
    if (parsedRoute.pathname === '/login' || parsedRoute.pathname === '/account') {
      return <LoginPage onNavigate={navigate} />;
    }
    if (parsedRoute.pathname === '/checkout') {
      return <CheckoutPage onNavigate={navigate} />;
    }
    if (parsedRoute.pathname === '/track') {
      const orderCode = parsedRoute.searchParams.get('order') || '';
      return <OrderTrackingPage initialOrderCode={orderCode} />;
    }
    return (
      <HomePage
        onNavigate={navigate}
        onOpenProduct={(slug) => navigate(`/product/${slug}`)}
      />
    );
  };

  return (
    <div
      style={{
        backgroundColor: 'var(--brand-bg)',
        color: 'var(--brand-text)',
        fontFamily: 'var(--font-body)',
      }}
      className="min-h-screen flex flex-col transition-colors duration-200"
    >
      {previewSettings && (
        <div className="no-print bg-neutral-900 text-white text-xs px-4 py-2 flex flex-wrap items-center justify-between gap-2">
          <span>লাইভ কাস্টমাইজার প্রিভিউ মোড চালু আছে (এখনো পাবলিশ করা হয়নি)</span>
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => navigate('/admin')}
              className="underline font-medium hover:text-rose-300"
            >
              অ্যাডমিনে ফিরুন
            </button>
            <button
              type="button"
              onClick={() => setPreviewSettings(null)}
              className="px-2.5 py-1 rounded bg-white/15 hover:bg-white/25"
            >
              প্রিভিউ বন্ধ করুন
            </button>
          </div>
        </div>
      )}

      <StoreHeader
        currentPath={parsedRoute.pathname}
        onNavigate={navigate}
        pushPermission={pushState.permission}
        pushSubscribed={pushState.isSubscribed}
        onEnablePush={pushState.requestAndSubscribe}
      />

      <div className="flex-1">{renderStorefrontPage()}</div>

      <StoreFooter onNavigate={navigate} />

      <CartDrawer onCheckout={() => navigate('/checkout')} />
      <PushPermissionBanner
        visible={pushState.shouldShowPrompt}
        busy={pushState.busy}
        onEnable={() => void pushState.requestAndSubscribe()}
        onDismiss={pushState.dismissPrompt}
      />
      <OfflineIndicator />
      <WhatsAppWidget />
    </div>
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      <AuthProvider>
        <StoreProvider>
          <AppShell />
        </StoreProvider>
      </AuthProvider>
    </ErrorBoundary>
  );
}
