import React, { useState } from 'react';
import { Bell, BellRing, Menu, ShieldCheck, ShoppingBag, User, X } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { useStore } from '../../context/StoreContext';
import { PWAInstallButton } from './PWAAndPushControls';

interface StoreHeaderProps {
  currentPath: string;
  onNavigate: (path: string) => void;
  pushPermission?: NotificationPermission;
  pushSubscribed?: boolean;
  onEnablePush?: () => Promise<boolean>;
}

export function StoreHeader({
  currentPath,
  onNavigate,
  pushPermission = 'default',
  pushSubscribed = false,
  onEnablePush,
}: StoreHeaderProps) {
  const { siteSettings, cart, setIsCartOpen } = useStore();
  const { isAuthorizedAdmin, customerProfile } = useAuth();
  const [promoDismissed, setPromoDismissed] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [pushFeedback, setPushFeedback] = useState<string | null>(null);

  const totalItems = cart.reduce((sum, item) => sum + item.quantity, 0);
  const headerStyle = siteSettings.theme.headerStyle || 'classic';

  const navItems = [
    { label: 'হোম', path: '/' },
    { label: 'কালেকশন', path: '/#collections' },
    { label: 'অফার', path: '/#offers' },
    { label: 'অর্ডার ট্র্যাক', path: '/track' },
  ];

  const handleNavClick = (path: string) => {
    setMobileMenuOpen(false);
    if (path.startsWith('/#')) {
      const hash = path.slice(2);
      if (currentPath !== '/') {
        onNavigate('/');
        setTimeout(() => {
          document.getElementById(hash)?.scrollIntoView({ behavior: 'smooth' });
        }, 120);
      } else {
        document.getElementById(hash)?.scrollIntoView({ behavior: 'smooth' });
      }
      return;
    }
    onNavigate(path);
  };

  return (
    <div className="sticky top-0 z-40 no-print">
      {siteSettings.brand.promoTopBarEnabled && !promoDismissed && (
        <div
          style={{ backgroundColor: 'var(--brand-primary)' }}
          className="h-9 px-4 text-white text-xs flex items-center justify-center relative"
        >
          <p className="truncate max-w-3xl text-center font-medium">
            {siteSettings.brand.promoTopBarText}
          </p>
          <button
            type="button"
            aria-label="প্রোমো বার বন্ধ করুন"
            onClick={() => setPromoDismissed(true)}
            className="absolute right-3 p-1 text-white/80 hover:text-white"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      <header className="bg-white/95 dark:bg-[#140c10]/95 backdrop-blur-md border-b border-neutral-200/80 dark:border-neutral-800">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-4 sm:gap-8">
          {/* Zone 1: Brand Logo & Name */}
          <div className="flex items-center gap-2.5 shrink-0">
            <button
              type="button"
              aria-label="মেনু খুলুন"
              onClick={() => setMobileMenuOpen(!mobileMenuOpen)}
              className="md:hidden p-2 -ml-2 text-neutral-700 dark:text-neutral-200"
            >
              {mobileMenuOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
            </button>
            <button
              type="button"
              onClick={() => onNavigate('/')}
              className="text-left whitespace-nowrap shrink-0 flex items-center gap-2.5"
            >
              {siteSettings.brand.logoUrl && (
                <img
                  src={siteSettings.brand.logoUrl}
                  alt={siteSettings.brand.name}
                  referrerPolicy="no-referrer"
                  className="h-9 w-9 rounded-lg object-cover border border-[#c69749]/40 shrink-0"
                />
              )}
              <span className="font-display text-xl sm:text-2xl font-bold tracking-tight text-neutral-900 dark:text-neutral-50">
                {siteSettings.brand.name}
              </span>
            </button>
          </div>

          {/* Zone 2: Clean 4 single-line nav links */}
          <nav
            className={`hidden md:flex items-center gap-7 text-sm font-medium text-neutral-600 dark:text-neutral-300 ${
              headerStyle === 'centered' ? 'mx-auto' : ''
            }`}
          >
            {navItems.map((item) => (
              <button
                key={item.path}
                type="button"
                onClick={() => handleNavClick(item.path)}
                className={`whitespace-nowrap shrink-0 py-1 border-b-2 transition-colors ${
                  currentPath === item.path
                    ? 'border-[var(--brand-primary)] text-neutral-900 dark:text-white'
                    : 'border-transparent hover:text-neutral-900 dark:hover:text-white'
                }`}
              >
                {item.label}
              </button>
            ))}
          </nav>

          {/* Zone 3: PWA Install, Push Bell, Account/Login + Bag Action */}
          <div className="shrink-0 flex items-center gap-2">
            <div className="hidden lg:block">
              <PWAInstallButton compact />
            </div>

            {onEnablePush && (
              <button
                type="button"
                onClick={async () => {
                  if (pushPermission === 'denied') {
                    setPushFeedback('ব্রাউজারের সেটিংস থেকে Notification Allow করুন।');
                    setTimeout(() => setPushFeedback(null), 4000);
                    return;
                  }
                  const ok = await onEnablePush();
                  if (ok) {
                    setPushFeedback('নোটিফিকেশন চালু আছে!');
                    setTimeout(() => setPushFeedback(null), 2500);
                  }
                }}
                aria-label="নোটিফিকেশন সেটিং"
                title={
                  pushSubscribed || pushPermission === 'granted'
                    ? 'অফার ও অর্ডার নোটিফিকেশন চালু আছে'
                    : 'অফার ও অর্ডার নোটিফিকেশন চালু করুন'
                }
                className={`relative p-2 rounded-lg border transition ${
                  pushSubscribed || pushPermission === 'granted'
                    ? 'border-emerald-300 dark:border-emerald-800 text-emerald-700 dark:text-emerald-300 bg-emerald-50/70 dark:bg-emerald-950/30'
                    : 'border-neutral-300 dark:border-neutral-700 text-neutral-700 dark:text-neutral-200 hover:bg-neutral-100 dark:hover:bg-neutral-800'
                }`}
              >
                {pushSubscribed || pushPermission === 'granted' ? (
                  <BellRing className="w-4 h-4" />
                ) : (
                  <>
                    <Bell className="w-4 h-4" />
                    <span className="absolute -top-0.5 -right-0.5 w-2 h-2 rounded-full bg-[#8e1344]" />
                  </>
                )}
              </button>
            )}

            {isAuthorizedAdmin ? (
              <button
                type="button"
                onClick={() => onNavigate('/admin')}
                className="hidden sm:inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-neutral-300 dark:border-neutral-700 text-xs font-medium text-neutral-800 dark:text-neutral-100 hover:bg-neutral-100 dark:hover:bg-neutral-800 whitespace-nowrap"
              >
                <ShieldCheck className="w-3.5 h-3.5 text-emerald-600" />
                <span>ড্যাশবোর্ড</span>
              </button>
            ) : (
              <button
                type="button"
                onClick={() => onNavigate('/login')}
                className="hidden sm:inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-neutral-300 dark:border-neutral-700 text-xs font-medium text-neutral-800 dark:text-neutral-100 hover:bg-neutral-100 dark:hover:bg-neutral-800 whitespace-nowrap"
              >
                <User className="w-3.5 h-3.5" />
                <span>
                  {customerProfile ? customerProfile.name.split(' ')[0] : 'লগইন'}
                </span>
              </button>
            )}

            <button
              type="button"
              onClick={() => setIsCartOpen(true)}
              style={{
                backgroundColor: 'var(--brand-button)',
                color: 'var(--brand-button-text)',
                borderRadius: 'calc(var(--brand-radius) * 0.75)',
              }}
              className="px-4 py-2 text-sm font-medium inline-flex items-center gap-2 whitespace-nowrap shrink-0 transition-opacity hover:opacity-90 tabular-nums"
            >
              <ShoppingBag className="w-4 h-4" />
              <span>ব্যাগ ({totalItems})</span>
            </button>
          </div>
        </div>

        {pushFeedback && (
          <div className="bg-neutral-900 text-white text-[11px] text-center py-1 px-4">
            {pushFeedback}
          </div>
        )}

        {/* Mobile Nav Drawer */}
        {mobileMenuOpen && (
          <div className="md:hidden border-t border-neutral-200 dark:border-neutral-800 bg-white dark:bg-[#120e10] px-4 py-3 space-y-1">
            {navItems.map((item) => (
              <button
                key={item.path}
                type="button"
                onClick={() => handleNavClick(item.path)}
                className="block w-full text-left px-3 py-2.5 text-sm font-medium text-neutral-800 dark:text-neutral-200 rounded-lg hover:bg-neutral-100 dark:hover:bg-neutral-800"
              >
                {item.label}
              </button>
            ))}
            <button
              type="button"
              onClick={() => handleNavClick(isAuthorizedAdmin ? '/admin' : '/login')}
              className="block w-full text-left px-3 py-2.5 text-sm font-medium text-rose-700 dark:text-rose-300 rounded-lg hover:bg-neutral-100 dark:hover:bg-neutral-800"
            >
              {isAuthorizedAdmin
                ? 'অ্যাডমিন প্যানেল'
                : customerProfile
                  ? `আমার অ্যাকাউন্ট (${customerProfile.name.split(' ')[0]})`
                  : 'লগইন / অ্যাকাউন্ট'}
            </button>
            <div className="px-3 pt-2">
              <PWAInstallButton />
            </div>
          </div>
        )}
      </header>
    </div>
  );
}
