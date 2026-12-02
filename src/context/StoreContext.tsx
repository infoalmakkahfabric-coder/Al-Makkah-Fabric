import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import {
  collection,
  doc,
  getDocs,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import { DEFAULT_SITE_SETTINGS } from '../data/defaultSettings';
import { SEED_CATEGORIES, SEED_PRODUCTS, SEED_PROMOTIONS, SEED_REVIEWS } from '../data/seedCatalog';
import { db } from '../lib/firebase';
import {
  CartItem,
  Category,
  Product,
  Promotion,
  Review,
  SiteSettings,
} from '../types/ecommerce';
import { OperationType, handleFirestoreError } from '../utils/firestoreErrors';
import { useAuth } from './AuthContext';

interface StoreContextValue {
  products: Product[];
  categories: Category[];
  promotions: Promotion[];
  reviews: Review[];
  siteSettings: SiteSettings;
  draftSettings: SiteSettings | null;
  previewSettings: SiteSettings | null;
  setPreviewSettings: (s: SiteSettings | null) => void;
  loadingCatalog: boolean;
  usingFallbackSeed: boolean;
  darkMode: boolean;
  toggleDarkMode: () => void;
  cart: CartItem[];
  isCartOpen: boolean;
  setIsCartOpen: (open: boolean) => void;
  addToCart: (item: CartItem, openDrawer?: boolean) => void;
  updateCartQty: (productId: string, variationId: string | undefined, qty: number) => void;
  removeFromCart: (productId: string, variationId?: string) => void;
  clearCart: () => void;
  wishlistIds: string[];
  toggleWishlist: (productId: string) => void;
  recentlyViewedIds: string[];
  markProductViewed: (productId: string) => void;
  seedDatabaseIfEmpty: () => Promise<void>;
  forceReseedDemoCatalog: () => Promise<void>;
  trackMarketingEvent: (eventName: string, payload?: Record<string, unknown>) => void;
}

const StoreContext = createContext<StoreContextValue | null>(null);

const CART_STORAGE_KEY = 'noormahal_cart_v1';
const WISHLIST_STORAGE_KEY = 'noormahal_wishlist_v1';
const RECENT_STORAGE_KEY = 'noormahal_recent_v1';
const THEME_STORAGE_KEY = 'noormahal_theme_v1';

export function StoreProvider({ children }: { children: React.ReactNode }) {
  const { user, adminProfile } = useAuth();
  const isFirebaseAdmin = Boolean(user && adminProfile && adminProfile.isActive);

  const [products, setProducts] = useState<Product[]>(SEED_PRODUCTS as Product[]);
  const [categories, setCategories] = useState<Category[]>(SEED_CATEGORIES as Category[]);
  const [promotions, setPromotions] = useState<Promotion[]>(SEED_PROMOTIONS as Promotion[]);
  const [reviews, setReviews] = useState<Review[]>(SEED_REVIEWS as Review[]);
  const [siteSettings, setSiteSettings] = useState<SiteSettings>(DEFAULT_SITE_SETTINGS);
  const [draftSettings, setDraftSettings] = useState<SiteSettings | null>(null);
  const [previewSettings, setPreviewSettings] = useState<SiteSettings | null>(null);
  const [loadingCatalog, setLoadingCatalog] = useState(true);
  const [usingFallbackSeed, setUsingFallbackSeed] = useState(true);

  const [darkMode, setDarkMode] = useState<boolean>(() => {
    try {
      const saved = localStorage.getItem(THEME_STORAGE_KEY);
      if (saved === 'dark') return true;
      if (saved === 'light') return false;
    } catch {
      // ignore
    }
    return false;
  });

  const [cart, setCart] = useState<CartItem[]>(() => {
    try {
      const raw = localStorage.getItem(CART_STORAGE_KEY);
      return raw ? (JSON.parse(raw) as CartItem[]) : [];
    } catch {
      return [];
    }
  });
  const [isCartOpen, setIsCartOpen] = useState(false);

  const [wishlistIds, setWishlistIds] = useState<string[]>(() => {
    try {
      const raw = localStorage.getItem(WISHLIST_STORAGE_KEY);
      return raw ? (JSON.parse(raw) as string[]) : [];
    } catch {
      return [];
    }
  });

  const [recentlyViewedIds, setRecentlyViewedIds] = useState<string[]>(() => {
    try {
      const raw = localStorage.getItem(RECENT_STORAGE_KEY);
      return raw ? (JSON.parse(raw) as string[]) : [];
    } catch {
      return [];
    }
  });

  // Subscribe to published site_settings
  useEffect(() => {
    const unsub = onSnapshot(
      doc(db, 'site_settings', 'published'),
      (snap) => {
        if (snap.exists()) {
          const data = snap.data() as SiteSettings;
          const isLegacyBrand = data.brand?.name === 'নূরমহল বুটিক' && !data.brand?.logoUrl;
          const isLegacyTheme =
            data.theme?.primaryColor === '#be185d' && data.theme?.secondaryColor === '#f9a8d4';
          const normalized: SiteSettings = {
            ...data,
            brand: isLegacyBrand
              ? {
                  ...data.brand,
                  name: DEFAULT_SITE_SETTINGS.brand.name,
                  logoUrl: DEFAULT_SITE_SETTINGS.brand.logoUrl,
                  faviconUrl: DEFAULT_SITE_SETTINGS.brand.faviconUrl,
                  copyrightText: DEFAULT_SITE_SETTINGS.brand.copyrightText,
                }
              : data.brand,
            theme: isLegacyTheme ? DEFAULT_SITE_SETTINGS.theme : data.theme,
          };
          setSiteSettings(normalized);
          if (!localStorage.getItem(THEME_STORAGE_KEY)) {
            setDarkMode(normalized.theme?.defaultMode === 'dark');
          }
        }
      },
      (err) => {
        console.warn('site_settings/published read notice:', err.message);
      }
    );
    return () => unsub();
  }, []);

  // Subscribe to draft site_settings for admins
  useEffect(() => {
    if (!isFirebaseAdmin) {
      setDraftSettings(null);
      return;
    }
    const unsub = onSnapshot(
      doc(db, 'site_settings', 'draft'),
      (snap) => {
        if (snap.exists()) {
          setDraftSettings(snap.data() as SiteSettings);
        }
      },
      (err) => {
        handleFirestoreError(err, OperationType.GET, 'site_settings/draft');
      }
    );
    return () => unsub();
  }, [isFirebaseAdmin]);

  // Subscribe to products
  useEffect(() => {
    const q = isFirebaseAdmin
      ? collection(db, 'products')
      : query(collection(db, 'products'), where('isAvailable', '==', true));

    const unsub = onSnapshot(
      q,
      (snap) => {
        if (!snap.empty) {
          const list = snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<Product, 'id'>) }));
          setProducts(list);
          setUsingFallbackSeed(false);
        } else {
          setProducts(SEED_PRODUCTS as Product[]);
          setUsingFallbackSeed(true);
        }
        setLoadingCatalog(false);
      },
      (err) => {
        console.warn('products listener fallback:', err.message);
        setLoadingCatalog(false);
      }
    );
    return () => unsub();
  }, [isFirebaseAdmin]);

  // Subscribe to categories
  useEffect(() => {
    const q = isFirebaseAdmin
      ? collection(db, 'categories')
      : query(collection(db, 'categories'), where('isActive', '==', true));

    const unsub = onSnapshot(
      q,
      (snap) => {
        if (!snap.empty) {
          const list = snap.docs
            .map((d) => ({ id: d.id, ...(d.data() as Omit<Category, 'id'>) }))
            .sort((a, b) => (a.sortOrder || 0) - (b.sortOrder || 0));
          setCategories(list);
        }
      },
      (err) => {
        console.warn('categories listener fallback:', err.message);
      }
    );
    return () => unsub();
  }, [isFirebaseAdmin]);

  // Subscribe to promotions
  useEffect(() => {
    const q = isFirebaseAdmin
      ? collection(db, 'promotions')
      : query(collection(db, 'promotions'), where('isActive', '==', true));

    const unsub = onSnapshot(
      q,
      (snap) => {
        if (!snap.empty) {
          setPromotions(snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<Promotion, 'id'>) })));
        }
      },
      (err) => {
        console.warn('promotions listener fallback:', err.message);
      }
    );
    return () => unsub();
  }, [isFirebaseAdmin]);

  // Subscribe to reviews
  useEffect(() => {
    const q = isFirebaseAdmin
      ? collection(db, 'reviews')
      : query(collection(db, 'reviews'), where('isApproved', '==', true));

    const unsub = onSnapshot(
      q,
      (snap) => {
        if (!snap.empty) {
          setReviews(snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<Review, 'id'>) })));
        }
      },
      (err) => {
        console.warn('reviews listener fallback:', err.message);
      }
    );
    return () => unsub();
  }, [isFirebaseAdmin]);

  // Apply live theme CSS variables and dark mode class
  const activeSettings = previewSettings || siteSettings;
  useEffect(() => {
    const root = document.documentElement;
    if (darkMode) {
      root.classList.add('dark');
    } else {
      root.classList.remove('dark');
    }

    const t = activeSettings.theme;
    root.style.setProperty('--brand-primary', t.primaryColor);
    root.style.setProperty('--brand-secondary', t.secondaryColor);
    root.style.setProperty('--brand-button', t.buttonColor);
    root.style.setProperty('--brand-button-text', t.buttonTextColor);
    root.style.setProperty('--brand-radius', `${t.borderRadius}px`);
    const fontStack =
      t.fontFamily === 'System Default'
        ? `system-ui, -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Arial, sans-serif`
        : `'Noto Sans Bengali', system-ui, -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Arial, sans-serif`;
    root.style.setProperty('--font-body', fontStack);
    root.style.setProperty('--font-display', fontStack);
    if (!darkMode) {
      root.style.setProperty('--brand-bg', t.backgroundColor);
      root.style.setProperty('--brand-surface', t.surfaceColor);
      root.style.setProperty('--brand-text', t.textColor);
    } else {
      root.style.setProperty('--brand-bg', '#140c10');
      root.style.setProperty('--brand-surface', '#1e1318');
      root.style.setProperty('--brand-text', '#faf5f7');
    }

    if (activeSettings.brand.faviconUrl) {
      let link = document.querySelector<HTMLLinkElement>("link[rel~='icon']");
      if (!link) {
        link = document.createElement('link');
        link.rel = 'icon';
        document.head.appendChild(link);
      }
      link.href = activeSettings.brand.faviconUrl;
    }
  }, [darkMode, activeSettings]);

  // Persist cart & wishlist
  useEffect(() => {
    try {
      localStorage.setItem(CART_STORAGE_KEY, JSON.stringify(cart));
    } catch {
      // ignore
    }
  }, [cart]);

  useEffect(() => {
    try {
      localStorage.setItem(WISHLIST_STORAGE_KEY, JSON.stringify(wishlistIds));
    } catch {
      // ignore
    }
  }, [wishlistIds]);

  const toggleDarkMode = useCallback(() => {
    setDarkMode((prev) => {
      const next = !prev;
      try {
        localStorage.setItem(THEME_STORAGE_KEY, next ? 'dark' : 'light');
      } catch {
        // ignore
      }
      return next;
    });
  }, []);

  const trackMarketingEvent = useCallback(
    (eventName: string, payload?: Record<string, unknown>) => {
      try {
        const w = window as unknown as {
          fbq?: (...args: unknown[]) => void;
          gtag?: (...args: unknown[]) => void;
        };
        if (siteSettings.analytics.facebookPixelId && typeof w.fbq === 'function') {
          w.fbq('track', eventName, payload || {});
        }
        if (siteSettings.analytics.googleAnalyticsId && typeof w.gtag === 'function') {
          w.gtag('event', eventName, payload || {});
        }
      } catch {
        // ignore tracking errors
      }
    },
    [siteSettings.analytics]
  );

  const addToCart = useCallback(
    (item: CartItem, openDrawer = true) => {
      setCart((prev) => {
        const existingIndex = prev.findIndex(
          (i) => i.productId === item.productId && i.variationId === item.variationId
        );
        if (existingIndex >= 0) {
          const next = [...prev];
          const updatedQty = Math.min(next[existingIndex].quantity + item.quantity, item.maxStock || 99);
          next[existingIndex] = { ...next[existingIndex], quantity: updatedQty };
          return next;
        }
        return [...prev, item];
      });
      if (openDrawer) setIsCartOpen(true);
      trackMarketingEvent('AddToCart', {
        content_name: item.name,
        content_ids: [item.sku],
        value: item.price * item.quantity,
        currency: 'BDT',
      });
    },
    [trackMarketingEvent]
  );

  const updateCartQty = useCallback(
    (productId: string, variationId: string | undefined, qty: number) => {
      if (qty <= 0) {
        setCart((prev) =>
          prev.filter((i) => !(i.productId === productId && i.variationId === variationId))
        );
        return;
      }
      setCart((prev) =>
        prev.map((i) =>
          i.productId === productId && i.variationId === variationId
            ? { ...i, quantity: Math.min(qty, i.maxStock || 99) }
            : i
        )
      );
    },
    []
  );

  const removeFromCart = useCallback((productId: string, variationId?: string) => {
    setCart((prev) =>
      prev.filter((i) => !(i.productId === productId && i.variationId === variationId))
    );
  }, []);

  const clearCart = useCallback(() => setCart([]), []);

  const toggleWishlist = useCallback((productId: string) => {
    setWishlistIds((prev) =>
      prev.includes(productId) ? prev.filter((id) => id !== productId) : [...prev, productId]
    );
  }, []);

  const markProductViewed = useCallback((productId: string) => {
    setRecentlyViewedIds((prev) => {
      const next = [productId, ...prev.filter((id) => id !== productId)].slice(0, 8);
      try {
        localStorage.setItem(RECENT_STORAGE_KEY, JSON.stringify(next));
      } catch {
        // ignore
      }
      return next;
    });
  }, []);

  const writeSeedData = useCallback(async () => {
    const batch = writeBatch(db);
    for (const cat of SEED_CATEGORIES) {
      batch.set(doc(db, 'categories', cat.id), {
        ...cat,
        createdAt: serverTimestamp(),
      });
    }
    for (const prod of SEED_PRODUCTS) {
      batch.set(doc(db, 'products', prod.id), {
        ...prod,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
    for (const rev of SEED_REVIEWS) {
      batch.set(doc(db, 'reviews', rev.id), {
        ...rev,
        createdAt: serverTimestamp(),
      });
    }
    for (const promo of SEED_PROMOTIONS) {
      batch.set(doc(db, 'promotions', promo.id), {
        ...promo,
        createdAt: serverTimestamp(),
      });
    }
    batch.set(doc(db, 'site_settings', 'published'), {
      ...DEFAULT_SITE_SETTINGS,
      updatedAt: serverTimestamp(),
    });
    batch.set(doc(db, 'site_settings', 'draft'), {
      ...DEFAULT_SITE_SETTINGS,
      updatedAt: serverTimestamp(),
    });
    await batch.commit();
  }, []);

  const seedDatabaseIfEmpty = useCallback(async () => {
    if (!isFirebaseAdmin) return;
    try {
      const existingProducts = await getDocs(collection(db, 'products'));
      if (existingProducts.empty) {
        await writeSeedData();
      }
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, 'seed_catalog');
    }
  }, [isFirebaseAdmin, writeSeedData]);

  const forceReseedDemoCatalog = useCallback(async () => {
    if (!isFirebaseAdmin) return;
    try {
      await setDoc(doc(db, 'site_settings', 'published'), {
        ...DEFAULT_SITE_SETTINGS,
        updatedAt: serverTimestamp(),
      });
      await writeSeedData();
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, 'force_reseed_catalog');
    }
  }, [isFirebaseAdmin, writeSeedData]);

  useEffect(() => {
    if (isFirebaseAdmin && usingFallbackSeed) {
      void seedDatabaseIfEmpty();
    }
  }, [isFirebaseAdmin, usingFallbackSeed, seedDatabaseIfEmpty]);

  return (
    <StoreContext.Provider
      value={{
        products,
        categories,
        promotions,
        reviews,
        siteSettings: activeSettings,
        draftSettings,
        previewSettings,
        setPreviewSettings,
        loadingCatalog,
        usingFallbackSeed,
        darkMode,
        toggleDarkMode,
        cart,
        isCartOpen,
        setIsCartOpen,
        addToCart,
        updateCartQty,
        removeFromCart,
        clearCart,
        wishlistIds,
        toggleWishlist,
        recentlyViewedIds,
        markProductViewed,
        seedDatabaseIfEmpty,
        forceReseedDemoCatalog,
        trackMarketingEvent,
      }}
    >
      {children}
    </StoreContext.Provider>
  );
}

export function useStore() {
  const ctx = useContext(StoreContext);
  if (!ctx) throw new Error('useStore must be used inside StoreProvider');
  return ctx;
}
