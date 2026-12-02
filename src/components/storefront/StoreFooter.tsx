import React from 'react';
import { Facebook, Instagram, MapPin, Phone, Youtube } from 'lucide-react';
import { useStore } from '../../context/StoreContext';

interface StoreFooterProps {
  onNavigate: (path: string) => void;
}

export function StoreFooter({ onNavigate }: StoreFooterProps) {
  const { siteSettings } = useStore();
  const activeSocials = (siteSettings.socialLinks || []).filter((s) => s.enabled && s.url);

  const renderIcon = (platform: string) => {
    if (platform === 'facebook') return <Facebook className="w-4 h-4" />;
    if (platform === 'instagram') return <Instagram className="w-4 h-4" />;
    if (platform === 'youtube') return <Youtube className="w-4 h-4" />;
    return <span className="text-xs font-semibold uppercase">{platform.slice(0, 2)}</span>;
  };

  return (
    <footer className="no-print border-t border-neutral-200 dark:border-neutral-800 bg-[var(--brand-surface)] dark:bg-[#1e1318] text-neutral-700 dark:text-neutral-300 mt-16">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 py-12 grid grid-cols-1 md:grid-cols-3 gap-10">
        <div className="space-y-3">
          <div className="flex items-center gap-2.5">
            {siteSettings.brand.logoUrl && (
              <img
                src={siteSettings.brand.logoUrl}
                alt={siteSettings.brand.name}
                referrerPolicy="no-referrer"
                className="h-9 w-9 rounded-lg object-cover border border-[#c69749]/40"
              />
            )}
            <h3 className="font-display text-2xl font-bold text-neutral-900 dark:text-neutral-50">
              {siteSettings.brand.name}
            </h3>
          </div>
          <p className="text-sm text-neutral-600 dark:text-neutral-400 leading-relaxed max-w-sm">
            {siteSettings.brand.tagline}
          </p>
          <div className="flex items-center gap-2 pt-2">
            {activeSocials.map((s) => (
              <a
                key={s.id}
                href={s.url}
                target="_blank"
                rel="noopener noreferrer"
                aria-label={s.label}
                className="w-9 h-9 rounded-full border border-neutral-300 dark:border-neutral-700 flex items-center justify-center hover:border-[var(--brand-primary)] hover:text-[var(--brand-primary)] dark:hover:text-[#e9a3bd] transition-colors"
              >
                {renderIcon(s.platform)}
              </a>
            ))}
          </div>
        </div>

        <div className="space-y-3">
          <h4 className="text-sm font-semibold text-neutral-900 dark:text-neutral-100">
            প্রয়োজনীয় লিংক
          </h4>
          <ul className="space-y-2 text-sm">
            <li>
              <button
                type="button"
                onClick={() => onNavigate('/')}
                className="hover:text-[var(--brand-primary)] dark:hover:text-[#e9a3bd] transition-colors"
              >
                সকল থ্রি-পিস কালেকশন
              </button>
            </li>
            <li>
              <button
                type="button"
                onClick={() => onNavigate('/track')}
                className="hover:text-[var(--brand-primary)] dark:hover:text-[#e9a3bd] transition-colors"
              >
                অর্ডার ট্র্যাক করুন
              </button>
            </li>
            <li>
              <button
                type="button"
                onClick={() => onNavigate('/checkout')}
                className="hover:text-[var(--brand-primary)] dark:hover:text-[#e9a3bd] transition-colors"
              >
                চেকআউট ও ডেলিভারি তথ্য
              </button>
            </li>
            <li>
              <button
                type="button"
                onClick={() => onNavigate('/login')}
                className="hover:text-[var(--brand-primary)] dark:hover:text-[#e9a3bd] transition-colors"
              >
                লগইন ও আমার অ্যাকাউন্ট
              </button>
            </li>
          </ul>
        </div>

        <div className="space-y-3">
          <h4 className="text-sm font-semibold text-neutral-900 dark:text-neutral-100">
            যোগাযোগ ও শোরুম
          </h4>
          <div className="space-y-2 text-sm text-neutral-600 dark:text-neutral-400">
            <p className="flex items-start gap-2">
              <MapPin className="w-4 h-4 mt-0.5 shrink-0 text-[var(--brand-primary)] dark:text-[#e9a3bd]" />
              <span>{siteSettings.brand.address}</span>
            </p>
            <p className="flex items-center gap-2 tabular-nums">
              <Phone className="w-4 h-4 shrink-0 text-[var(--brand-primary)] dark:text-[#e9a3bd]" />
              <span>{siteSettings.brand.phone}</span>
            </p>
            <p className="text-xs text-neutral-500 dark:text-neutral-400 pt-1">
              সকাল ১০টা – রাত ১০টা (সপ্তাহে ৭ দিন)
            </p>
          </div>
        </div>
      </div>

      <div className="border-t border-neutral-200/80 dark:border-neutral-800 py-5 px-4 sm:px-6">
        <div className="max-w-7xl mx-auto flex flex-col sm:flex-row items-center justify-between gap-2 text-xs text-neutral-500 dark:text-neutral-400">
          <span>{siteSettings.brand.copyrightText}</span>
          <span>ক্যাশ অন ডেলিভারি · বিকাশ · নগদ · রকেট</span>
        </div>
      </div>
    </footer>
  );
}
