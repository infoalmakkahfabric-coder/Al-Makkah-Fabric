import React, { useState } from 'react';
import { MessageCircle, Send, X } from 'lucide-react';
import { useStore } from '../../context/StoreContext';

export function WhatsAppWidget() {
  const { siteSettings } = useStore();
  const [open, setOpen] = useState(false);
  const [customMessage, setCustomMessage] = useState('');

  if (!siteSettings.whatsapp?.enabled) return null;

  const cleanPhone = (siteSettings.whatsapp.phoneNumber || '+8801893536376').replace(/[^0-9]/g, '');
  const activeTemplates = (siteSettings.whatsapp.templates || []).filter((t) => t.isActive);

  const openWhatsApp = (text: string) => {
    const url = `https://wa.me/${cleanPhone}?text=${encodeURIComponent(text)}`;
    window.open(url, '_blank', 'noopener,noreferrer');
  };

  return (
    <div className="fixed bottom-20 md:bottom-6 right-4 sm:right-6 z-40 no-print">
      {open && (
        <div className="mb-3 w-80 max-w-[calc(100vw-2rem)] bg-white dark:bg-[#1b1518] border border-neutral-200 dark:border-neutral-800 rounded-2xl shadow-xl overflow-hidden">
          <div className="bg-emerald-600 text-white px-4 py-3 flex items-center justify-between">
            <div>
              <h4 className="text-sm font-semibold">হোয়াটসঅ্যাপ লাইভ সাপোর্ট</h4>
              <p className="text-xs text-emerald-50 tabular-nums">
                {siteSettings.whatsapp.phoneNumber}
              </p>
            </div>
            <button
              type="button"
              aria-label="চ্যাট বন্ধ করুন"
              onClick={() => setOpen(false)}
              className="p-1 rounded-full hover:bg-emerald-700"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          <div className="p-4 space-y-3 max-h-80 overflow-y-auto">
            <p className="text-xs leading-relaxed text-neutral-700 dark:text-neutral-300 bg-neutral-50 dark:bg-neutral-900 p-3 rounded-xl">
              {siteSettings.whatsapp.welcomeMessage}
            </p>

            <div className="space-y-1.5">
              <p className="text-xs font-medium text-neutral-500 dark:text-neutral-400">
                দ্রুত প্রশ্ন নির্বাচন করুন:
              </p>
              {activeTemplates.map((tpl) => (
                <button
                  key={tpl.id}
                  type="button"
                  onClick={() => openWhatsApp(tpl.message)}
                  className="w-full text-left px-3 py-2 text-xs font-medium rounded-lg border border-emerald-200 dark:border-emerald-900/60 bg-emerald-50/50 dark:bg-emerald-950/30 text-emerald-900 dark:text-emerald-200 hover:bg-emerald-100/70 dark:hover:bg-emerald-900/40 transition-colors"
                >
                  {tpl.label}
                </button>
              ))}
            </div>

            <div className="flex items-center gap-2 pt-1">
              <input
                type="text"
                value={customMessage}
                onChange={(e) => setCustomMessage(e.target.value)}
                placeholder="নিজে মেসেজ লিখুন..."
                className="flex-1 px-3 py-2 text-xs rounded-lg border border-neutral-200 dark:border-neutral-700 bg-white dark:bg-neutral-900 text-neutral-900 dark:text-neutral-100 focus:outline-none focus:ring-2 focus:ring-emerald-500"
              />
              <button
                type="button"
                aria-label="পাঠান"
                onClick={() =>
                  openWhatsApp(customMessage.trim() || siteSettings.whatsapp.welcomeMessage)
                }
                className="p-2 rounded-lg bg-emerald-600 text-white hover:bg-emerald-700"
              >
                <Send className="w-4 h-4" />
              </button>
            </div>
          </div>
        </div>
      )}

      <button
        type="button"
        aria-label="WhatsApp চ্যাট খুলুন"
        onClick={() => setOpen(!open)}
        className="h-12 px-4 rounded-full bg-emerald-600 text-white shadow-lg hover:bg-emerald-700 transition-transform hover:scale-105 flex items-center gap-2 text-sm font-medium"
      >
        <MessageCircle className="w-5 h-5" />
        <span className="hidden sm:inline">হোয়াটসঅ্যাপ</span>
      </button>
    </div>
  );
}
