import React, { useState } from 'react';
import { Bell, BellRing, Download, Smartphone, WifiOff, X } from 'lucide-react';
import { useOnlineStatus, usePWAInstall } from '../../hooks/usePWAInstall';

export function PWAInstallButton({ compact = false }: { compact?: boolean }) {
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();
  const [showIOSGuide, setShowIOSGuide] = useState(false);

  if (isInstalled) return null;

  if (isInstallable) {
    return (
      <button
        type="button"
        onClick={install}
        className={`inline-flex items-center gap-1.5 rounded-lg border border-[#c69749]/50 text-xs font-medium text-neutral-800 dark:text-neutral-100 hover:bg-[var(--brand-surface)] dark:hover:bg-neutral-800 transition whitespace-nowrap ${
          compact ? 'px-2.5 py-1.5' : 'px-3 py-2'
        }`}
        title="ফোনে অ্যাপ ইনস্টল করুন"
      >
        <Download className="w-3.5 h-3.5 text-[var(--brand-primary)] dark:text-[#e3b56c]" />
        <span>অ্যাপ ইনস্টল</span>
      </button>
    );
  }

  if (isIOS) {
    return (
      <>
        <button
          type="button"
          onClick={() => setShowIOSGuide(true)}
          className={`inline-flex items-center gap-1.5 rounded-lg border border-[#c69749]/50 text-xs font-medium text-neutral-800 dark:text-neutral-100 hover:bg-[var(--brand-surface)] dark:hover:bg-neutral-800 transition whitespace-nowrap ${
            compact ? 'px-2.5 py-1.5' : 'px-3 py-2'
          }`}
        >
          <Smartphone className="w-3.5 h-3.5 text-[var(--brand-primary)] dark:text-[#e3b56c]" />
          <span>হোম স্ক্রিনে রাখুন</span>
        </button>

        {showIOSGuide && (
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 no-print">
            <div className="w-full max-w-sm rounded-2xl bg-white dark:bg-[#1e1318] border border-neutral-200 dark:border-neutral-800 p-6 shadow-xl space-y-3">
              <div className="flex items-center justify-between">
                <h3 className="text-base font-bold text-neutral-900 dark:text-white">
                  iPhone / iPad-এ ইনস্টল করুন
                </h3>
                <button
                  type="button"
                  onClick={() => setShowIOSGuide(false)}
                  className="p-1 text-neutral-500"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
              <p className="text-xs text-neutral-600 dark:text-neutral-300 leading-relaxed">
                ১. Safari ব্রাউজারের নিচে বা উপরে থাকা <strong>Share</strong> বাটনে ট্যাপ করুন।
                <br />
                ২. নিচে স্ক্রল করে <strong>Add to Home Screen</strong> নির্বাচন করুন — তাহলে ওয়েবসাইট ওপেন না থাকলেও পুশ নোটিফিকেশন পাবেন।
              </p>
              <button
                type="button"
                onClick={() => setShowIOSGuide(false)}
                style={{
                  backgroundColor: 'var(--brand-button)',
                  color: 'var(--brand-button-text)',
                }}
                className="w-full py-2.5 rounded-xl text-xs font-semibold"
              >
                বুঝেছি
              </button>
            </div>
          </div>
        )}
      </>
    );
  }

  return null;
}

export function OfflineIndicator() {
  const isOnline = useOnlineStatus();
  if (isOnline) return null;

  return (
    <div className="fixed bottom-4 left-4 z-50 flex items-center gap-2 rounded-xl bg-amber-600 px-3.5 py-2 text-xs font-medium text-white shadow-lg no-print">
      <WifiOff className="w-3.5 h-3.5 shrink-0" />
      <span>অফলাইন মোড — সংরক্ষিত ক্যাটালগ দেখানো হচ্ছে</span>
    </div>
  );
}

interface PushPermissionBannerProps {
  visible: boolean;
  busy: boolean;
  onEnable: () => void;
  onDismiss: () => void;
}

export function PushPermissionBanner({
  visible,
  busy,
  onEnable,
  onDismiss,
}: PushPermissionBannerProps) {
  if (!visible) return null;

  return (
    <div className="fixed bottom-4 left-4 right-4 sm:right-auto sm:max-w-sm z-40 no-print">
      <div className="rounded-2xl bg-white dark:bg-[#1e1318] border border-[#c69749]/40 shadow-2xl p-4 flex items-start gap-3">
        <div className="w-10 h-10 rounded-xl bg-[var(--brand-surface)] dark:bg-[#2a1721] flex items-center justify-center shrink-0">
          <BellRing className="w-5 h-5 text-[var(--brand-primary)] dark:text-[#e3b56c]" />
        </div>
        <div className="flex-1 min-w-0 space-y-2">
          <div className="flex items-start justify-between gap-2">
            <p className="text-xs font-bold text-neutral-900 dark:text-neutral-50 leading-snug">
              অফার, অর্ডার কনফার্মেশন ও সব আপডেট ফোনে/ডেস্কটপে পান
            </p>
            <button
              type="button"
              aria-label="বন্ধ করুন"
              onClick={onDismiss}
              className="text-neutral-400 hover:text-neutral-700 dark:hover:text-neutral-200 p-0.5 shrink-0"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
          <p className="text-[11px] text-neutral-600 dark:text-neutral-400 leading-relaxed">
            অনুমতি দিলে ওয়েবসাইট লগইন বা ওপেন না থাকলেও সরাসরি নোটিফিকেশন বারে আপডেট চলে যাবে।
          </p>
          <div className="flex items-center gap-2 pt-0.5">
            <button
              type="button"
              disabled={busy}
              onClick={onEnable}
              style={{
                backgroundColor: 'var(--brand-button)',
                color: 'var(--brand-button-text)',
              }}
              className="px-3.5 py-2 rounded-lg text-xs font-semibold inline-flex items-center gap-1.5 disabled:opacity-60"
            >
              <Bell className="w-3.5 h-3.5" />
              <span>{busy ? 'চালু হচ্ছে...' : 'অটো নোটিফিকেশন চালু করুন'}</span>
            </button>
            <button
              type="button"
              onClick={onDismiss}
              className="px-2.5 py-2 rounded-lg text-xs text-neutral-500 hover:bg-neutral-100 dark:hover:bg-neutral-800"
            >
              পরে
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
