import React, { useEffect, useState } from 'react';
import {
  ArrowDown,
  ArrowUp,
  Check,
  Copy,
  Eye,
  Plus,
  RotateCcw,
  Save,
  Trash2,
  Upload,
} from 'lucide-react';
import { doc, serverTimestamp, updateDoc } from 'firebase/firestore';
import { useAuth } from '../../context/AuthContext';
import { useStore } from '../../context/StoreContext';
import { DEFAULT_BRAND_LOGO_URL, DEFAULT_SITE_SETTINGS } from '../../data/defaultSettings';
import { db } from '../../lib/firebase';
import {
  callAdminApi,
  logAdminAudit,
  publishSiteSettings,
  rollbackPublishedSettings,
  saveDraftSettings,
  sendBroadcastWebPush,
} from '../../services/adminApi';
import {
  HomepageSection,
  Product,
  ProductLandingConfig,
  SiteSettings,
} from '../../types/ecommerce';

interface AdminCustomizationProps {
  mode: 'landing_pages' | 'homepage_builder' | 'customizer';
  products: Product[];
  siteSettings: SiteSettings;
  draftSettings: SiteSettings | null;
  onNavigateStorefront: (path: string) => void;
}

export function AdminCustomization({
  mode,
  products,
  siteSettings,
  draftSettings,
  onNavigateStorefront,
}: AdminCustomizationProps) {
  const { adminProfile, getToken } = useAuth();
  const { previewSettings, setPreviewSettings } = useStore();
  const [notice, setNotice] = useState<string | null>(null);

  // Landing page editor state
  const [selectedProductId, setSelectedProductId] = useState<string>(products[0]?.id || '');
  const selectedProd = products.find((p) => p.id === selectedProductId) || products[0];
  const [landingCfg, setLandingCfg] = useState<ProductLandingConfig>({
    enabled: true,
    customHeadline: '',
    customSubheadline: '',
    highlights: [''],
    ctaText: 'এখনই অর্ডার করুন',
    showCountdown: false,
    urgencyText: '',
    trustNote: '',
  });
  const [copiedUrl, setCopiedUrl] = useState(false);
  const [sendStoreUpdatePush, setSendStoreUpdatePush] = useState(
    siteSettings.notificationsConfig?.webPush?.notifyOnStoreUpdates ?? true
  );

  // Homepage builder & Customizer draft state
  const [localSettings, setLocalSettings] = useState<SiteSettings>(
    draftSettings || siteSettings
  );

  useEffect(() => {
    setLocalSettings(draftSettings || siteSettings);
  }, [draftSettings, siteSettings]);

  useEffect(() => {
    if (selectedProd) {
      setLandingCfg(
        selectedProd.landingConfig || {
          enabled: true,
          customHeadline: selectedProd.name,
          customSubheadline: selectedProd.description.slice(0, 120),
          highlights: [
            '১০০% প্রিমিয়াম কোয়ালিটি কাপড়',
            'সারা বাংলাদেশে ক্যাশ অন ডেলিভারি',
          ],
          ctaText: 'এখনই অর্ডার করুন',
          showCountdown: false,
          urgencyText: 'সীমিত স্টক — আজই অর্ডার করুন',
          trustNote: 'ঢাকায় ২৪-৪৮ ঘণ্টা ও সারাদেশে ২-৪ দিনে ডেলিভারি',
        }
      );
    }
  }, [selectedProd?.id]);

  const showNotice = (msg: string) => {
    setNotice(msg);
    setTimeout(() => setNotice(null), 3000);
  };

  // 11. LANDING PAGES
  if (mode === 'landing_pages') {
    const shareUrl = selectedProd
      ? `${window.location.origin}/product/${selectedProd.slug}`
      : '';

    return (
      <div className="space-y-6">
        <div>
          <h1 className="text-xl font-bold">প্রোডাক্ট ল্যান্ডিং পেজ ম্যানেজার</h1>
          <p className="text-xs text-neutral-500">
            প্রতিটি থ্রি-পিসের জন্য আলাদা মার্কেটিং ল্যান্ডিং পেজ কাস্টমাইজ করুন এবং Facebook Ads-এর জন্য লিংক কপি করুন
          </p>
        </div>

        {notice && (
          <div className="p-3 rounded-xl bg-emerald-50 text-emerald-700 text-xs">{notice}</div>
        )}

        <div className="p-5 rounded-xl bg-white dark:bg-[#1b1518] border border-neutral-200 dark:border-neutral-800 space-y-4 text-xs">
          <div className="flex flex-col sm:flex-row gap-3 sm:items-end justify-between">
            <div className="flex-1">
              <label className="block font-medium mb-1">পণ্য নির্বাচন করুন</label>
              <select
                value={selectedProductId}
                onChange={(e) => setSelectedProductId(e.target.value)}
                className="w-full px-3 py-2.5 rounded-lg border bg-neutral-50 dark:bg-neutral-900"
              >
                {products.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name} ({p.sku})
                  </option>
                ))}
              </select>
            </div>
            {selectedProd && (
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={async () => {
                    await navigator.clipboard.writeText(shareUrl);
                    setCopiedUrl(true);
                    setTimeout(() => setCopiedUrl(false), 1800);
                  }}
                  className="px-3.5 py-2.5 rounded-lg border inline-flex items-center gap-1.5 font-medium"
                >
                  {copiedUrl ? <Check className="w-3.5 h-3.5 text-emerald-600" /> : <Copy className="w-3.5 h-3.5" />}
                  <span>{copiedUrl ? 'কপি হয়েছে' : 'অ্যাড লিংক কপি'}</span>
                </button>
                <button
                  type="button"
                  onClick={() => onNavigateStorefront(`/product/${selectedProd.slug}`)}
                  className="px-3.5 py-2.5 rounded-lg bg-neutral-900 dark:bg-white text-white dark:text-neutral-900 inline-flex items-center gap-1.5 font-medium"
                >
                  <Eye className="w-3.5 h-3.5" />
                  <span>পেজ দেখুন</span>
                </button>
              </div>
            )}
          </div>

          {selectedProd && (
            <div className="space-y-3 pt-2 border-t border-neutral-200 dark:border-neutral-800">
              <label className="flex items-center gap-2">
                <input
                  type="checkbox"
                  checked={landingCfg.enabled}
                  onChange={(e) => setLandingCfg({ ...landingCfg, enabled: e.target.checked })}
                />
                <span>কাস্টম ল্যান্ডিং ব্যানার ও হাইলাইটস চালু রাখুন</span>
              </label>

              <div>
                <label className="block font-medium mb-1">ল্যান্ডিং পেজ হেডলাইন</label>
                <input
                  type="text"
                  value={landingCfg.customHeadline}
                  onChange={(e) =>
                    setLandingCfg({ ...landingCfg, customHeadline: e.target.value })
                  }
                  className="w-full px-3 py-2 rounded-lg border bg-neutral-50 dark:bg-neutral-900"
                />
              </div>

              <div>
                <label className="block font-medium mb-1">সাব-হেডলাইন</label>
                <input
                  type="text"
                  value={landingCfg.customSubheadline}
                  onChange={(e) =>
                    setLandingCfg({ ...landingCfg, customSubheadline: e.target.value })
                  }
                  className="w-full px-3 py-2 rounded-lg border bg-neutral-50 dark:bg-neutral-900"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block font-medium mb-1">অর্ডার বাটন টেক্সট</label>
                  <input
                    type="text"
                    value={landingCfg.ctaText}
                    onChange={(e) => setLandingCfg({ ...landingCfg, ctaText: e.target.value })}
                    className="w-full px-3 py-2 rounded-lg border bg-neutral-50 dark:bg-neutral-900"
                  />
                </div>
                <div>
                  <label className="block font-medium mb-1">আর্জেন্সি টেক্সট</label>
                  <input
                    type="text"
                    value={landingCfg.urgencyText}
                    onChange={(e) =>
                      setLandingCfg({ ...landingCfg, urgencyText: e.target.value })
                    }
                    className="w-full px-3 py-2 rounded-lg border bg-neutral-50 dark:bg-neutral-900"
                  />
                </div>
                <div>
                  <label className="block font-medium mb-1">ডেলিভারি ট্রাস্ট নোট</label>
                  <input
                    type="text"
                    value={landingCfg.trustNote}
                    onChange={(e) => setLandingCfg({ ...landingCfg, trustNote: e.target.value })}
                    className="w-full px-3 py-2 rounded-lg border bg-neutral-50 dark:bg-neutral-900"
                  />
                </div>
              </div>

              <div>
                <label className="block font-medium mb-1">
                  বিশেষ বৈশিষ্ট্যসমূহ (প্রতি লাইনে একটি করে লিখুন)
                </label>
                <textarea
                  rows={4}
                  value={landingCfg.highlights.join('\n')}
                  onChange={(e) =>
                    setLandingCfg({
                      ...landingCfg,
                      highlights: e.target.value.split('\n').filter((line) => line.trim() !== ''),
                    })
                  }
                  className="w-full px-3 py-2 rounded-lg border bg-neutral-50 dark:bg-neutral-900"
                />
              </div>

              <button
                type="button"
                onClick={async () => {
                  await updateDoc(doc(db, 'products', selectedProd.id), {
                    landingConfig: landingCfg,
                    updatedAt: serverTimestamp(),
                  });
                  showNotice('ল্যান্ডিং পেজ সফলভাবে সেভ ও পাবলিশ হয়েছে।');
                }}
                className="px-5 py-2.5 rounded-xl bg-rose-700 text-white font-semibold"
              >
                ল্যান্ডিং পেজ সেভ করুন
              </button>
            </div>
          )}
        </div>
      </div>
    );
  }

  // 12. HOMEPAGE BUILDER
  if (mode === 'homepage_builder') {
    const sections = [...(localSettings.homepageSections || [])].sort(
      (a, b) => a.sortOrder - b.sortOrder
    );

    const moveSection = (idx: number, dir: -1 | 1) => {
      const target = idx + dir;
      if (target < 0 || target >= sections.length) return;
      const next = [...sections];
      [next[idx], next[target]] = [next[target], next[idx]];
      const reindexed = next.map((s, i) => ({ ...s, sortOrder: i + 1 }));
      setLocalSettings({ ...localSettings, homepageSections: reindexed });
    };

    const updateSection = (id: string, patch: Partial<HomepageSection>) => {
      setLocalSettings({
        ...localSettings,
        homepageSections: localSettings.homepageSections.map((s) =>
          s.id === id ? { ...s, ...patch } : s
        ),
      });
    };

    return (
      <div className="space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h1 className="text-xl font-bold">হোমপেজ সেকশন বিল্ডার</h1>
            <p className="text-xs text-neutral-500">
              হোমপেজের প্রতিটি সেকশন চালু/বন্ধ, পুনর্বিন্যাস, এডিট বা ডিলিট করুন
            </p>
          </div>
          <div className="flex items-center gap-2 text-xs">
            <button
              type="button"
              onClick={() =>
                setLocalSettings({
                  ...localSettings,
                  homepageSections: [
                    ...localSettings.homepageSections,
                    {
                      id: `sec_${Date.now()}`,
                      type: 'newsletter',
                      title: 'নতুন কালেকশন আপডেট পান',
                      subtitle: 'নতুন ডিজাইন ও ডিসকাউন্ট অফার সবার আগে জানতে সাবস্ক্রাইব করুন',
                      enabled: true,
                      sortOrder: localSettings.homepageSections.length + 1,
                    },
                  ],
                })
              }
              className="px-3 py-2 rounded-lg border font-medium inline-flex items-center gap-1"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>নতুন সেকশন</span>
            </button>
            <button
              type="button"
              onClick={async () => {
                await publishSiteSettings(localSettings);
                if (
                  sendStoreUpdatePush &&
                  (siteSettings.notificationsConfig?.webPush?.notifyOnStoreUpdates ?? true)
                ) {
                  const token = await getToken();
                  if (token) {
                    const heroSec = localSettings.homepageSections?.find((s) => s.type === 'hero');
                    void sendBroadcastWebPush({
                      token,
                      title: `${localSettings.brand.name} — নতুন আপডেট!`,
                      body:
                        heroSec?.title ||
                        localSettings.brand.promoTopBarText ||
                        'আমাদের হোমপেজে নতুন কালেকশন ও অফার যুক্ত হয়েছে।',
                      url: '/',
                      image: heroSec?.imageUrl,
                      category: 'store',
                    });
                  }
                }
                showNotice('হোমপেজ লেআউট পাবলিশ হয়েছে।');
              }}
              className="px-4 py-2 rounded-lg bg-[#8e1344] text-white font-semibold"
            >
              হোমপেজ পাবলিশ করুন
            </button>
          </div>
        </div>

        <label className="flex items-center gap-2 text-xs text-neutral-600 dark:text-neutral-300 cursor-pointer">
          <input
            type="checkbox"
            checked={sendStoreUpdatePush}
            onChange={(e) => setSendStoreUpdatePush(e.target.checked)}
            className="accent-[#8e1344]"
          />
          <span>হোমপেজ পাবলিশ করলে ভিজিটরদের ফোনে/ডেস্কটপে আপডেট নোটিফিকেশন পাঠান</span>
        </label>

        {notice && (
          <div className="p-3 rounded-xl bg-emerald-50 text-emerald-700 text-xs">{notice}</div>
        )}

        <div className="space-y-3">
          {sections.map((sec, idx) => (
            <div
              key={sec.id}
              className="p-4 rounded-xl bg-white dark:bg-[#1b1518] border border-neutral-200 dark:border-neutral-800 space-y-3 text-xs"
            >
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <span className="font-mono-num text-neutral-400">#{idx + 1}</span>
                  <span className="font-bold text-sm">{sec.type}</span>
                </div>
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => moveSection(idx, -1)}
                    className="p-1.5 rounded border hover:bg-neutral-100 dark:hover:bg-neutral-800"
                    title="উপরে নিন"
                  >
                    <ArrowUp className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => moveSection(idx, 1)}
                    className="p-1.5 rounded border hover:bg-neutral-100 dark:hover:bg-neutral-800"
                    title="নিচে নিন"
                  >
                    <ArrowDown className="w-3.5 h-3.5" />
                  </button>
                  <label className="flex items-center gap-1 px-2">
                    <input
                      type="checkbox"
                      checked={sec.enabled}
                      onChange={(e) => updateSection(sec.id, { enabled: e.target.checked })}
                    />
                    <span>দৃশ্যমান</span>
                  </label>
                  <button
                    type="button"
                    onClick={() =>
                      setLocalSettings({
                        ...localSettings,
                        homepageSections: localSettings.homepageSections.filter(
                          (s) => s.id !== sec.id
                        ),
                      })
                    }
                    className="p-1.5 text-rose-600"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <input
                  type="text"
                  value={sec.title}
                  onChange={(e) => updateSection(sec.id, { title: e.target.value })}
                  placeholder="শিরোনাম"
                  className="px-3 py-2 rounded-lg border bg-neutral-50 dark:bg-neutral-900"
                />
                <input
                  type="text"
                  value={sec.subtitle || ''}
                  onChange={(e) => updateSection(sec.id, { subtitle: e.target.value })}
                  placeholder="উপ-শিরোনাম"
                  className="px-3 py-2 rounded-lg border bg-neutral-50 dark:bg-neutral-900"
                />
                {sec.type === 'hero' && (
                  <>
                    <input
                      type="text"
                      value={sec.ctaLabel || ''}
                      onChange={(e) => updateSection(sec.id, { ctaLabel: e.target.value })}
                      placeholder="বাটন টেক্সট"
                      className="px-3 py-2 rounded-lg border bg-neutral-50 dark:bg-neutral-900"
                    />
                    <input
                      type="text"
                      value={sec.imageUrl || ''}
                      onChange={(e) => updateSection(sec.id, { imageUrl: e.target.value })}
                      placeholder="হিরো ব্যানার ইমেজ URL"
                      className="px-3 py-2 rounded-lg border bg-neutral-50 dark:bg-neutral-900"
                    />
                  </>
                )}
              </div>
            </div>
          ))}
        </div>
      </div>
    );
  }

  // 13. LIVE WEBSITE CUSTOMIZER
  const handleLogoUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const token = await getToken();
    if (!token) return;
    const base64Data = await new Promise<string>((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(String(reader.result));
      reader.onerror = reject;
      reader.readAsDataURL(file);
    });
    const resp = await callAdminApi<{ url: string }>(token, '/api/admin/upload-image', 'POST', {
      filename: file.name,
      mimeType: file.type,
      base64Data,
    });
    const next = {
      ...localSettings,
      brand: { ...localSettings.brand, logoUrl: resp.url },
    };
    setLocalSettings(next);
    if (previewSettings) setPreviewSettings(next);
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold">লাইভ ওয়েবসাইট কাস্টমাইজার</h1>
          <p className="text-xs text-neutral-500">
            কোনো কোড এডিট ছাড়াই লোগো, কালার, ফন্ট, কার্ড লেআউট ও থিম পরিবর্তন করুন
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 text-xs">
          <button
            type="button"
            onClick={() => {
              if (previewSettings) {
                setPreviewSettings(null);
              } else {
                setPreviewSettings(localSettings);
              }
            }}
            className={`px-3 py-2 rounded-lg border font-medium inline-flex items-center gap-1.5 ${
              previewSettings ? 'border-rose-600 text-rose-700 bg-rose-50' : ''
            }`}
          >
            <Eye className="w-3.5 h-3.5" />
            <span>{previewSettings ? 'লাইভ প্রিভিউ চালু আছে' : 'লাইভ প্রিভিউ চালু করুন'}</span>
          </button>

          <button
            type="button"
            onClick={async () => {
              await saveDraftSettings(localSettings);
              showNotice('ড্রাফট হিসেবে সেভ হয়েছে।');
            }}
            className="px-3 py-2 rounded-lg border font-medium inline-flex items-center gap-1.5"
          >
            <Save className="w-3.5 h-3.5" />
            <span>ড্রাফট সেভ</span>
          </button>

          <button
            type="button"
            onClick={async () => {
              const prev = await rollbackPublishedSettings();
              if (prev) {
                setLocalSettings(prev);
                setPreviewSettings(null);
                showNotice('আগের পাবলিশকৃত সংস্করণে রোলব্যাক করা হয়েছে।');
              } else {
                showNotice('রোলব্যাক করার জন্য কোনো পূর্ববর্তী সংস্করণ নেই।');
              }
            }}
            className="px-3 py-2 rounded-lg border font-medium inline-flex items-center gap-1.5"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            <span>রোলব্যাক</span>
          </button>

          <button
            type="button"
            onClick={async () => {
              setLocalSettings(DEFAULT_SITE_SETTINGS);
              setPreviewSettings(null);
              await publishSiteSettings(DEFAULT_SITE_SETTINGS);
              showNotice('ডিফল্ট ডিজাইনে রিসেট হয়েছে।');
            }}
            className="px-3 py-2 rounded-lg border font-medium"
          >
            ডিফল্ট রিসেট
          </button>

          <button
            type="button"
            onClick={async () => {
              await publishSiteSettings(localSettings);
              setPreviewSettings(null);
              if (adminProfile) {
                await logAdminAudit({
                  actorUid: adminProfile.uid,
                  actorEmail: adminProfile.email,
                  action: 'ওয়েবসাইট কাস্টমাইজেশন পাবলিশ',
                  targetType: 'site_settings',
                });
              }
              if (
                sendStoreUpdatePush &&
                (siteSettings.notificationsConfig?.webPush?.notifyOnStoreUpdates ?? true)
              ) {
                const token = await getToken();
                if (token) {
                  void sendBroadcastWebPush({
                    token,
                    title: `${localSettings.brand.name} — স্টোর আপডেট`,
                    body:
                      localSettings.brand.promoTopBarText ||
                      localSettings.brand.tagline ||
                      'আমাদের ওয়েবসাইটে নতুন ডিজাইন ও অফার যুক্ত হয়েছে।',
                    url: '/',
                    category: 'store',
                  });
                }
              }
              showNotice('পরিবর্তনগুলো লাইভ ওয়েবসাইটে পাবলিশ হয়েছে!');
            }}
            className="px-4 py-2 rounded-lg bg-[#8e1344] text-white font-semibold"
          >
            পাবলিশ করুন
          </button>
        </div>
      </div>

      <label className="flex items-center gap-2 text-xs text-neutral-600 dark:text-neutral-300 cursor-pointer">
        <input
          type="checkbox"
          checked={sendStoreUpdatePush}
          onChange={(e) => setSendStoreUpdatePush(e.target.checked)}
          className="accent-[#8e1344]"
        />
        <span>পাবলিশ করলে সকল গ্রাহককে স্টোর আপডেট পুশ নোটিফিকেশন পাঠান</span>
      </label>

      {notice && (
        <div className="p-3 rounded-xl bg-emerald-50 text-emerald-700 text-xs">{notice}</div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 text-xs">
        {/* Brand & Logo */}
        <div className="p-5 rounded-xl bg-white dark:bg-[#1b1518] border border-neutral-200 dark:border-neutral-800 space-y-3">
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-sm font-bold">ব্র্যান্ড, লোগো ও প্রোমো বার</h2>
            {localSettings.brand.logoUrl && (
              <img
                src={localSettings.brand.logoUrl}
                alt={localSettings.brand.name}
                className="h-9 w-9 rounded-lg object-cover border border-neutral-200 dark:border-neutral-700"
              />
            )}
          </div>
          <div>
            <label className="block text-[11px] text-neutral-500 mb-1">ওয়েবসাইটের নাম</label>
            <input
              type="text"
              value={localSettings.brand.name}
              onChange={(e) => {
                const next = {
                  ...localSettings,
                  brand: { ...localSettings.brand, name: e.target.value },
                };
                setLocalSettings(next);
                if (previewSettings) setPreviewSettings(next);
              }}
              className="w-full px-3 py-2 rounded-lg border bg-neutral-50 dark:bg-neutral-900"
            />
          </div>
          <div>
            <label className="block text-[11px] text-neutral-500 mb-1">ট্যাগলাইন</label>
            <input
              type="text"
              value={localSettings.brand.tagline}
              onChange={(e) => {
                const next = {
                  ...localSettings,
                  brand: { ...localSettings.brand, tagline: e.target.value },
                };
                setLocalSettings(next);
                if (previewSettings) setPreviewSettings(next);
              }}
              className="w-full px-3 py-2 rounded-lg border bg-neutral-50 dark:bg-neutral-900"
            />
          </div>
          <div>
            <div className="flex items-center justify-between mb-1">
              <label className="block text-[11px] text-neutral-500">লোগো URL বা আপলোড</label>
              <button
                type="button"
                onClick={() => {
                  const next = {
                    ...localSettings,
                    brand: {
                      ...localSettings.brand,
                      logoUrl: DEFAULT_BRAND_LOGO_URL,
                      faviconUrl: DEFAULT_BRAND_LOGO_URL,
                    },
                  };
                  setLocalSettings(next);
                  if (previewSettings) setPreviewSettings(next);
                }}
                className="text-[11px] text-rose-700 dark:text-rose-300 hover:underline"
              >
                ডিফল্ট লোগো রিস্টোর
              </button>
            </div>
            <div className="flex gap-2">
              <input
                type="text"
                value={localSettings.brand.logoUrl}
                onChange={(e) => {
                  const next = {
                    ...localSettings,
                    brand: { ...localSettings.brand, logoUrl: e.target.value },
                  };
                  setLocalSettings(next);
                  if (previewSettings) setPreviewSettings(next);
                }}
                placeholder="https://... অথবা আপলোড করুন"
                className="flex-1 px-3 py-2 rounded-lg border bg-neutral-50 dark:bg-neutral-900"
              />
              <label className="px-3 py-2 rounded-lg border cursor-pointer inline-flex items-center gap-1">
                <Upload className="w-3.5 h-3.5" />
                <span>আপলোড</span>
                <input type="file" accept="image/*" onChange={handleLogoUpload} className="hidden" />
              </label>
            </div>
          </div>
          <div>
            <label className="block text-[11px] text-neutral-500 mb-1">ফ্যাভিকন (Favicon) URL</label>
            <input
              type="text"
              value={localSettings.brand.faviconUrl}
              onChange={(e) => {
                const next = {
                  ...localSettings,
                  brand: { ...localSettings.brand, faviconUrl: e.target.value },
                };
                setLocalSettings(next);
                if (previewSettings) setPreviewSettings(next);
              }}
              placeholder="ব্রাউজার ট্যাব আইকন URL"
              className="w-full px-3 py-2 rounded-lg border bg-neutral-50 dark:bg-neutral-900"
            />
          </div>
          <div>
            <label className="block text-[11px] text-neutral-500 mb-1">উপরের প্রোমোশনাল মেসেজ</label>
            <input
              type="text"
              value={localSettings.brand.promoTopBarText}
              onChange={(e) => {
                const next = {
                  ...localSettings,
                  brand: { ...localSettings.brand, promoTopBarText: e.target.value },
                };
                setLocalSettings(next);
                if (previewSettings) setPreviewSettings(next);
              }}
              className="w-full px-3 py-2 rounded-lg border bg-neutral-50 dark:bg-neutral-900"
            />
          </div>
        </div>

        {/* Colors, Fonts & Layout */}
        <div className="p-5 rounded-xl bg-white dark:bg-[#1b1518] border border-neutral-200 dark:border-neutral-800 space-y-3">
          <h2 className="text-sm font-bold">রঙ, ফন্ট ও লেআউট সিস্টেম</h2>
          <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
            {[
              { key: 'primaryColor', label: 'প্রাইমারি রঙ' },
              { key: 'secondaryColor', label: 'সেকেন্ডারি রঙ' },
              { key: 'backgroundColor', label: 'ব্যাকগ্রাউন্ড' },
              { key: 'surfaceColor', label: 'সারফেস / কার্ড' },
              { key: 'textColor', label: 'টেক্সট রঙ' },
              { key: 'buttonColor', label: 'বাটন রঙ' },
            ].map((item) => (
              <div key={item.key}>
                <label className="block text-[11px] text-neutral-500 mb-1">{item.label}</label>
                <div className="flex items-center gap-2">
                  <input
                    type="color"
                    value={String(localSettings.theme[item.key as keyof SiteSettings['theme']])}
                    onChange={(e) => {
                      const next = {
                        ...localSettings,
                        theme: { ...localSettings.theme, [item.key]: e.target.value },
                      };
                      setLocalSettings(next);
                      if (previewSettings) setPreviewSettings(next);
                    }}
                    className="w-9 h-8 rounded border cursor-pointer"
                  />
                  <span className="font-mono-num text-[11px]">
                    {String(localSettings.theme[item.key as keyof SiteSettings['theme']])}
                  </span>
                </div>
              </div>
            ))}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-2">
            <div>
              <label className="block text-[11px] text-neutral-500 mb-1">বাংলা ফন্ট</label>
              <select
                value={localSettings.theme.fontFamily === 'System Default' ? 'System Default' : 'Noto Sans Bengali'}
                onChange={(e) =>
                  setLocalSettings({
                    ...localSettings,
                    theme: {
                      ...localSettings.theme,
                      fontFamily: e.target.value as SiteSettings['theme']['fontFamily'],
                    },
                  })
                }
                className="w-full px-3 py-2 rounded-lg border bg-neutral-50 dark:bg-neutral-900"
              >
                <option value="Noto Sans Bengali">সাধারণ বাংলা ফন্ট (স্ট্যান্ডার্ড)</option>
                <option value="System Default">ব্রাউজার ডিফল্ট ফন্ট (নরমাল)</option>
              </select>
            </div>
            <div>
              <label className="block text-[11px] text-neutral-500 mb-1">
                বর্ডার রেডিয়াস ({localSettings.theme.borderRadius}px)
              </label>
              <input
                type="range"
                min={4}
                max={24}
                value={localSettings.theme.borderRadius}
                onChange={(e) =>
                  setLocalSettings({
                    ...localSettings,
                    theme: { ...localSettings.theme, borderRadius: Number(e.target.value) },
                  })
                }
                className="w-full"
              />
            </div>
            <div>
              <label className="block text-[11px] text-neutral-500 mb-1">প্রোডাক্ট কার্ড স্টাইল</label>
              <select
                value={localSettings.theme.productCardLayout}
                onChange={(e) =>
                  setLocalSettings({
                    ...localSettings,
                    theme: {
                      ...localSettings.theme,
                      productCardLayout: e.target.value as SiteSettings['theme']['productCardLayout'],
                    },
                  })
                }
                className="w-full px-3 py-2 rounded-lg border bg-neutral-50 dark:bg-neutral-900"
              >
                <option value="boutique">বুটিক (প্রশস্ত প্যাডিং)</option>
                <option value="compact">কম্প্যাক্ট</option>
                <option value="bordered">বর্ডার্ড কার্ড</option>
              </select>
            </div>
            <div>
              <label className="block text-[11px] text-neutral-500 mb-1">ডিফল্ট থিম মোড</label>
              <select
                value={localSettings.theme.defaultMode}
                onChange={(e) =>
                  setLocalSettings({
                    ...localSettings,
                    theme: {
                      ...localSettings.theme,
                      defaultMode: e.target.value as 'light' | 'dark',
                    },
                  })
                }
                className="w-full px-3 py-2 rounded-lg border bg-neutral-50 dark:bg-neutral-900"
              >
                <option value="light">লাইট মোড</option>
                <option value="dark">ডার্ক মোড</option>
              </select>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
