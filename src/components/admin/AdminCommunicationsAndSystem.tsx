import React, { useEffect, useState } from 'react';
import { BellRing, Download, Plus, RefreshCw, Send, ShieldCheck, Smartphone, Trash2, Upload } from 'lucide-react';
import { deleteDoc, doc, serverTimestamp, setDoc, updateDoc } from 'firebase/firestore';
import { useAuth } from '../../context/AuthContext';
import { useStore } from '../../context/StoreContext';
import { DEFAULT_BRAND_LOGO_URL } from '../../data/defaultSettings';
import { db } from '../../lib/firebase';
import {
  callAdminApi,
  logAdminAudit,
  publishSiteSettings,
  sendBroadcastWebPush,
} from '../../services/adminApi';
import {
  AbandonedCartRecord,
  AdminInvite,
  AdminRole,
  AdminUser,
  AuditLog,
  NotificationLog,
  Order,
  Product,
  Review,
  SiteSettings,
  SocialLink,
  WhatsAppTemplate,
} from '../../types/ecommerce';
import { formatBDT, formatFirestoreDate } from '../../utils/formatters';

interface AdminCommAndSystemProps {
  mode: 'whatsapp' | 'social' | 'notifications' | 'staff' | 'security' | 'general';
  siteSettings: SiteSettings;
  adminUsers: AdminUser[];
  adminInvites: AdminInvite[];
  auditLogs: AuditLog[];
  notificationLogs: NotificationLog[];
  reviews: Review[];
  abandonedCarts: AbandonedCartRecord[];
  orders: Order[];
  products: Product[];
}

export function AdminCommunicationsAndSystem({
  mode,
  siteSettings,
  adminUsers,
  adminInvites,
  auditLogs,
  notificationLogs,
  reviews,
  abandonedCarts,
  orders,
  products,
}: AdminCommAndSystemProps) {
  const { adminProfile, primaryAdminEmail, getToken, hasRole } = useAuth();
  const { forceReseedDemoCatalog } = useStore();
  const isSuper = hasRole(['super_admin']);

  const [notice, setNotice] = useState<string | null>(null);
  const [waConfig, setWaConfig] = useState(siteSettings.whatsapp);
  const [waToken, setWaToken] = useState('');
  const [waPhoneId, setWaPhoneId] = useState('');

  const [socials, setSocials] = useState<SocialLink[]>(siteSettings.socialLinks || []);
  const [notifConfig, setNotifConfig] = useState(siteSettings.notificationsConfig);
  const [smsApiUrl, setSmsApiUrl] = useState('');
  const [smsApiKey, setSmsApiKey] = useState('');
  const [smsSenderId, setSmsSenderId] = useState('');
  const [emailWebhookUrl, setEmailWebhookUrl] = useState('');

  // Web Push Center state
  const [pushStats, setPushStats] = useState<{
    totalSubscribers: number;
    mobileCount: number;
    desktopCount: number;
    linkedOrdersCount: number;
    recentLogs: {
      id: string;
      category: string;
      title: string;
      body: string;
      audience: string;
      targetCount: number;
      sentCount: number;
      failedCount: number;
      createdAt: string;
    }[];
  } | null>(null);
  const [pushTitle, setPushTitle] = useState('');
  const [pushBody, setPushBody] = useState('');
  const [pushUrl, setPushUrl] = useState('/');
  const [pushImage, setPushImage] = useState('');
  const [pushAudience, setPushAudience] = useState<'all' | 'admins'>('all');
  const [sendingPush, setSendingPush] = useState(false);

  // Staff invite & Primary Admin Gmail state
  const [inviteEmail, setInviteEmail] = useState('');
  const [inviteRole, setInviteRole] = useState<AdminRole>('moderator');
  const [nextPrimaryEmail, setNextPrimaryEmail] = useState(primaryAdminEmail || 'info.almakkahfabric@gmail.com');

  const loadPushStats = async () => {
    try {
      const token = await getToken();
      if (!token) return;
      const stats = await callAdminApi<{
        totalSubscribers: number;
        mobileCount: number;
        desktopCount: number;
        linkedOrdersCount: number;
        recentLogs: {
          id: string;
          category: string;
          title: string;
          body: string;
          audience: string;
          targetCount: number;
          sentCount: number;
          failedCount: number;
          createdAt: string;
        }[];
      }>(token, '/api/admin/push/stats');
      setPushStats(stats);
    } catch {
      // ignore if stats fail initially
    }
  };

  // General settings state
  const [brandContact, setBrandContact] = useState(siteSettings.brand);
  const [analyticsCfg, setAnalyticsCfg] = useState(siteSettings.analytics);

  useEffect(() => {
    setWaConfig(siteSettings.whatsapp);
    setSocials(siteSettings.socialLinks || []);
    setNotifConfig(siteSettings.notificationsConfig);
    setBrandContact(siteSettings.brand);
    setAnalyticsCfg(siteSettings.analytics);
  }, [siteSettings]);

  useEffect(() => {
    if (mode === 'notifications') {
      void loadPushStats();
    }
  }, [mode]);

  useEffect(() => {
    setNextPrimaryEmail(primaryAdminEmail);
  }, [primaryAdminEmail]);

  const showNotice = (msg: string) => {
    setNotice(msg);
    setTimeout(() => setNotice(null), 3500);
  };

  // 14. WHATSAPP SETTINGS
  if (mode === 'whatsapp') {
    return (
      <div className="space-y-6">
        <div>
          <h1 className="text-xl font-bold">হোয়াটসঅ্যাপ লাইভ চ্যাট ও অটো রিপ্লাই</h1>
          <p className="text-xs text-neutral-500">
            ডিফল্ট নম্বর (+8801893536376) পরিবর্তন করুন এবং বাংলা অটো-রিপ্লাই টেমপ্লেট সাজান
          </p>
        </div>

        {notice && (
          <div className="p-3 rounded-xl bg-emerald-50 text-emerald-700 text-xs">{notice}</div>
        )}

        <div className="p-5 rounded-xl bg-white dark:bg-[#1b1518] border border-neutral-200 dark:border-neutral-800 space-y-4 text-xs">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block font-medium mb-1">হোয়াটসঅ্যাপ নম্বর</label>
              <input
                type="text"
                value={waConfig.phoneNumber}
                onChange={(e) => setWaConfig({ ...waConfig, phoneNumber: e.target.value })}
                className="w-full px-3 py-2 rounded-lg border bg-neutral-50 dark:bg-neutral-900 tabular-nums"
              />
            </div>
            <div className="flex items-end pb-2">
              <label className="flex items-center gap-2">
                <input
                  type="checkbox"
                  checked={waConfig.enabled}
                  onChange={(e) => setWaConfig({ ...waConfig, enabled: e.target.checked })}
                />
                <span>ওয়েবসাইটে ফ্লোটিং WhatsApp বাটন চালু রাখুন</span>
              </label>
            </div>
          </div>

          <div>
            <label className="block font-medium mb-1">স্বাগতম মেসেজ</label>
            <textarea
              rows={2}
              value={waConfig.welcomeMessage}
              onChange={(e) => setWaConfig({ ...waConfig, welcomeMessage: e.target.value })}
              className="w-full px-3 py-2 rounded-lg border bg-neutral-50 dark:bg-neutral-900"
            />
          </div>

          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <span className="font-semibold">বাংলা অটো-রিপ্লাই টেমপ্লেটসমূহ</span>
              <button
                type="button"
                onClick={() =>
                  setWaConfig({
                    ...waConfig,
                    templates: [
                      ...waConfig.templates,
                      {
                        id: `wa_${Date.now()}`,
                        label: 'নতুন টেমপ্লেট',
                        category: 'order',
                        message: 'আসসালামু আলাইকুম, বিস্তারিত জানতে চাই।',
                        isActive: true,
                      },
                    ],
                  })
                }
                className="px-3 py-1.5 rounded-lg border inline-flex items-center gap-1"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>যোগ করুন</span>
              </button>
            </div>

            {waConfig.templates.map((tpl, idx) => (
              <div key={tpl.id} className="grid grid-cols-1 sm:grid-cols-12 gap-2 p-3 rounded-lg bg-neutral-50 dark:bg-neutral-900 border">
                <input
                  type="text"
                  value={tpl.label}
                  onChange={(e) =>
                    setWaConfig({
                      ...waConfig,
                      templates: waConfig.templates.map((t, i) =>
                        i === idx ? { ...t, label: e.target.value } : t
                      ),
                    })
                  }
                  className="sm:col-span-3 px-2.5 py-1.5 rounded border bg-white dark:bg-neutral-800"
                />
                <select
                  value={tpl.category}
                  onChange={(e) =>
                    setWaConfig({
                      ...waConfig,
                      templates: waConfig.templates.map((t, i) =>
                        i === idx
                          ? { ...t, category: e.target.value as WhatsAppTemplate['category'] }
                          : t
                      ),
                    })
                  }
                  className="sm:col-span-2 px-2 py-1.5 rounded border bg-white dark:bg-neutral-800"
                >
                  <option value="welcome">স্বাগতম</option>
                  <option value="order">অর্ডার</option>
                  <option value="delivery">ডেলিভারি</option>
                  <option value="payment">পেমেন্ট</option>
                  <option value="availability">স্টক</option>
                </select>
                <input
                  type="text"
                  value={tpl.message}
                  onChange={(e) =>
                    setWaConfig({
                      ...waConfig,
                      templates: waConfig.templates.map((t, i) =>
                        i === idx ? { ...t, message: e.target.value } : t
                      ),
                    })
                  }
                  className="sm:col-span-5 px-2.5 py-1.5 rounded border bg-white dark:bg-neutral-800"
                />
                <div className="sm:col-span-2 flex items-center justify-end gap-2">
                  <input
                    type="checkbox"
                    checked={tpl.isActive}
                    onChange={(e) =>
                      setWaConfig({
                        ...waConfig,
                        templates: waConfig.templates.map((t, i) =>
                          i === idx ? { ...t, isActive: e.target.checked } : t
                        ),
                      })
                    }
                  />
                  <button
                    type="button"
                    onClick={() =>
                      setWaConfig({
                        ...waConfig,
                        templates: waConfig.templates.filter((_, i) => i !== idx),
                      })
                    }
                    className="text-rose-600"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            ))}
          </div>

          <button
            type="button"
            onClick={async () => {
              await publishSiteSettings({ ...siteSettings, whatsapp: waConfig });
              showNotice('WhatsApp সেটিংস সেভ ও পাবলিশ হয়েছে।');
            }}
            className="px-5 py-2.5 rounded-xl bg-emerald-600 text-white font-semibold"
          >
            WhatsApp সেটিংস সেভ করুন
          </button>

          {/* Optional Official Cloud API */}
          <div className="pt-4 border-t border-neutral-200 dark:border-neutral-800 space-y-3">
            <h3 className="font-bold">WhatsApp Business Cloud API (ঐচ্ছিক — সার্ভার সুরক্ষিত)</h3>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <input
                type="text"
                value={waPhoneId}
                onChange={(e) => setWaPhoneId(e.target.value)}
                placeholder="WhatsApp Phone Number ID"
                className="px-3 py-2 rounded-lg border bg-neutral-50 dark:bg-neutral-900"
              />
              <input
                type="password"
                value={waToken}
                onChange={(e) => setWaToken(e.target.value)}
                placeholder="Meta Cloud API Access Token"
                className="px-3 py-2 rounded-lg border bg-neutral-50 dark:bg-neutral-900"
              />
            </div>
            <button
              type="button"
              onClick={async () => {
                const token = await getToken();
                if (!token) return;
                await callAdminApi(token, '/api/admin/integrations/save', 'POST', {
                  whatsappPhoneNumberId: waPhoneId,
                  whatsappCloudToken: waToken,
                });
                showNotice('WhatsApp Cloud API টোকেন সার্ভারে সংরক্ষিত হয়েছে।');
              }}
              className="px-4 py-2 rounded-lg bg-neutral-900 dark:bg-white text-white dark:text-neutral-900 font-semibold"
            >
              Cloud API সেভ করুন
            </button>
          </div>
        </div>
      </div>
    );
  }

  // 15. SOCIAL MEDIA
  if (mode === 'social') {
    return (
      <div className="space-y-6">
        <div className="flex items-center justify-between">
          <div>
            <h1 className="text-xl font-bold">সোশ্যাল মিডিয়া লিংক</h1>
            <p className="text-xs text-neutral-500">
              Facebook, Instagram, TikTok, YouTube ও WhatsApp লিংক যোগ বা পরিবর্তন করুন
            </p>
          </div>
          <button
            type="button"
            onClick={() =>
              setSocials((prev) => [
                ...prev,
                {
                  id: `soc_${Date.now()}`,
                  platform: 'facebook',
                  label: 'Facebook Page',
                  url: 'https://facebook.com',
                  enabled: true,
                },
              ])
            }
            className="px-3.5 py-2 rounded-xl border text-xs font-semibold inline-flex items-center gap-1"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>নতুন লিংক</span>
          </button>
        </div>

        {notice && <div className="p-3 rounded-xl bg-emerald-50 text-emerald-700 text-xs">{notice}</div>}

        <div className="space-y-3 text-xs">
          {socials.map((s, idx) => (
            <div key={s.id} className="p-4 rounded-xl bg-white dark:bg-[#1b1518] border border-neutral-200 dark:border-neutral-800 grid grid-cols-1 sm:grid-cols-12 gap-3 items-center">
              <select
                value={s.platform}
                onChange={(e) =>
                  setSocials((prev) =>
                    prev.map((item, i) =>
                      i === idx
                        ? { ...item, platform: e.target.value as SocialLink['platform'] }
                        : item
                    )
                  )
                }
                className="sm:col-span-3 px-3 py-2 rounded-lg border bg-neutral-50 dark:bg-neutral-900"
              >
                <option value="facebook">Facebook</option>
                <option value="instagram">Instagram</option>
                <option value="tiktok">TikTok</option>
                <option value="youtube">YouTube</option>
                <option value="whatsapp">WhatsApp</option>
                <option value="other">Other</option>
              </select>
              <input
                type="text"
                value={s.label}
                onChange={(e) =>
                  setSocials((prev) =>
                    prev.map((item, i) => (i === idx ? { ...item, label: e.target.value } : item))
                  )
                }
                className="sm:col-span-3 px-3 py-2 rounded-lg border bg-neutral-50 dark:bg-neutral-900"
              />
              <input
                type="url"
                value={s.url}
                onChange={(e) =>
                  setSocials((prev) =>
                    prev.map((item, i) => (i === idx ? { ...item, url: e.target.value } : item))
                  )
                }
                className="sm:col-span-4 px-3 py-2 rounded-lg border bg-neutral-50 dark:bg-neutral-900"
              />
              <div className="sm:col-span-2 flex items-center justify-end gap-2">
                <input
                  type="checkbox"
                  checked={s.enabled}
                  onChange={(e) =>
                    setSocials((prev) =>
                      prev.map((item, i) =>
                        i === idx ? { ...item, enabled: e.target.checked } : item
                      )
                    )
                  }
                />
                <button
                  type="button"
                  onClick={() => setSocials((prev) => prev.filter((_, i) => i !== idx))}
                  className="text-rose-600"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              </div>
            </div>
          ))}
        </div>

        <button
          type="button"
          onClick={async () => {
            await publishSiteSettings({ ...siteSettings, socialLinks: socials });
            showNotice('সোশ্যাল মিডিয়া লিংকগুলো পাবলিশ হয়েছে।');
          }}
          className="px-5 py-2.5 rounded-xl bg-rose-700 text-white text-xs font-semibold"
        >
          সেভ করুন
        </button>
      </div>
    );
  }

  // 16. NOTIFICATIONS & BACKGROUND WEB PUSH CENTER
  if (mode === 'notifications') {
    const webPush = notifConfig.webPush || {
      autoPromptOnVisit: true,
      notifyOnOrderConfirmation: true,
      notifyOnOrderStatusChange: true,
      notifyOnOffers: true,
      notifyOnProductChanges: true,
      notifyOnStoreUpdates: true,
    };

    const toggleWebPushKey = (key: keyof typeof webPush, value: boolean) => {
      setNotifConfig({
        ...notifConfig,
        webPush: {
          ...webPush,
          [key]: value,
        },
      });
    };

    return (
      <div className="space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h1 className="text-xl font-bold">মোবাইল ও ডেস্কটপ পুশ নোটিফিকেশন এবং SMS/Email</h1>
            <p className="text-xs text-neutral-500">
              ওয়েবসাইট লগইন বা ওপেন না থাকলেও ক্রেতার ফোনের নোটিফিকেশন বার ও ডেস্কটপে অফার, অর্ডার কনফার্মেশন ও A-to-Z আপডেট পাঠান
            </p>
          </div>
          <button
            type="button"
            onClick={() => void loadPushStats()}
            className="px-3 py-2 rounded-xl border border-neutral-300 dark:border-neutral-700 text-xs font-medium inline-flex items-center gap-1.5"
          >
            <RefreshCw className="w-3.5 h-3.5" />
            <span>রিফ্রেশ</span>
          </button>
        </div>

        {notice && <div className="p-3 rounded-xl bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-300 text-xs">{notice}</div>}

        {/* Live Subscriber Metrics */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 text-xs">
          <div className="p-4 rounded-xl bg-white dark:bg-[#1e1318] border border-neutral-200 dark:border-neutral-800 space-y-1">
            <p className="text-neutral-500 flex items-center gap-1.5">
              <BellRing className="w-3.5 h-3.5 text-[#8e1344]" />
              <span>মোট সাবস্ক্রাইবার</span>
            </p>
            <p className="text-2xl font-bold tabular-nums">{pushStats?.totalSubscribers ?? 0}</p>
          </div>
          <div className="p-4 rounded-xl bg-white dark:bg-[#1e1318] border border-neutral-200 dark:border-neutral-800 space-y-1">
            <p className="text-neutral-500 flex items-center gap-1.5">
              <Smartphone className="w-3.5 h-3.5 text-emerald-600" />
              <span>মোবাইল ডিভাইস</span>
            </p>
            <p className="text-2xl font-bold tabular-nums">{pushStats?.mobileCount ?? 0}</p>
          </div>
          <div className="p-4 rounded-xl bg-white dark:bg-[#1e1318] border border-neutral-200 dark:border-neutral-800 space-y-1">
            <p className="text-neutral-500">ডেস্কটপ / ল্যাপটপ</p>
            <p className="text-2xl font-bold tabular-nums">{pushStats?.desktopCount ?? 0}</p>
          </div>
          <div className="p-4 rounded-xl bg-white dark:bg-[#1e1318] border border-neutral-200 dark:border-neutral-800 space-y-1">
            <p className="text-neutral-500">লিংকড অর্ডার ডিভাইস</p>
            <p className="text-2xl font-bold tabular-nums">{pushStats?.linkedOrdersCount ?? 0}</p>
          </div>
        </div>

        {/* A-to-Z Auto Web Push Settings */}
        <div className="p-5 rounded-xl bg-white dark:bg-[#1e1318] border border-[#c69749]/35 space-y-4 text-xs">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="font-bold text-sm">A-to-Z অটো পুশ নোটিফিকেশন কন্ট্রোল</h2>
              <p className="text-neutral-500">
                ভিজিটর একবার ওয়েবসাইটে প্রবেশ করলেই অটো নোটিফিকেশন পারমিশন নিয়ে ব্যাকগ্রাউন্ডে আপডেট পাঠানো চালু রাখুন
              </p>
            </div>
            <button
              type="button"
              onClick={async () => {
                await publishSiteSettings({ ...siteSettings, notificationsConfig: notifConfig });
                showNotice('অটো পুশ নোটিফিকেশন সেটিংস সেভ ও পাবলিশ হয়েছে!');
              }}
              className="px-4 py-2 rounded-xl bg-[#8e1344] text-white font-semibold"
            >
              পুশ সেটিংস সেভ করুন
            </button>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
            <label className="p-3 rounded-xl bg-neutral-50 dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-800 flex items-start gap-2.5 cursor-pointer">
              <input
                type="checkbox"
                checked={webPush.autoPromptOnVisit}
                onChange={(e) => toggleWebPushKey('autoPromptOnVisit', e.target.checked)}
                className="mt-0.5 accent-[#8e1344]"
              />
              <div>
                <p className="font-semibold">ভিজিট করলেই অটো Allow রিকোয়েস্ট</p>
                <p className="text-neutral-500">প্রথমবার সাইটে ঢুকে ট্যাপ করলেই নোটিফিকেশন চালু</p>
              </div>
            </label>

            <label className="p-3 rounded-xl bg-neutral-50 dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-800 flex items-start gap-2.5 cursor-pointer">
              <input
                type="checkbox"
                checked={webPush.notifyOnOrderConfirmation}
                onChange={(e) => toggleWebPushKey('notifyOnOrderConfirmation', e.target.checked)}
                className="mt-0.5 accent-[#8e1344]"
              />
              <div>
                <p className="font-semibold">অর্ডার রিসিভড ও কনফার্মেশন</p>
                <p className="text-neutral-500">গেস্ট বা লগইন ক্রেতাকে তাৎক্ষণিক অর্ডার কনফার্মেশন পুশ</p>
              </div>
            </label>

            <label className="p-3 rounded-xl bg-neutral-50 dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-800 flex items-start gap-2.5 cursor-pointer">
              <input
                type="checkbox"
                checked={webPush.notifyOnOrderStatusChange}
                onChange={(e) => toggleWebPushKey('notifyOnOrderStatusChange', e.target.checked)}
                className="mt-0.5 accent-[#8e1344]"
              />
              <div>
                <p className="font-semibold">অর্ডার স্ট্যাটাস ও কুরিয়ার আপডেট</p>
                <p className="text-neutral-500">প্যাকিং, Steadfast ট্র্যাকিং, ডেলিভারি ও পেমেন্ট আপডেট</p>
              </div>
            </label>

            <label className="p-3 rounded-xl bg-neutral-50 dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-800 flex items-start gap-2.5 cursor-pointer">
              <input
                type="checkbox"
                checked={webPush.notifyOnOffers}
                onChange={(e) => toggleWebPushKey('notifyOnOffers', e.target.checked)}
                className="mt-0.5 accent-[#8e1344]"
              />
              <div>
                <p className="font-semibold">নতুন অফার, কুপন ও ফ্ল্যাশ সেল</p>
                <p className="text-neutral-500">নতুন অফার তৈরি করলেই সব ভিজিটরের ফোনে নোটিফিকেশন</p>
              </div>
            </label>

            <label className="p-3 rounded-xl bg-neutral-50 dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-800 flex items-start gap-2.5 cursor-pointer">
              <input
                type="checkbox"
                checked={webPush.notifyOnProductChanges}
                onChange={(e) => toggleWebPushKey('notifyOnProductChanges', e.target.checked)}
                className="mt-0.5 accent-[#8e1344]"
              />
              <div>
                <p className="font-semibold">নতুন থ্রি-পিস, মূল্য ছাড় ও রিস্টক</p>
                <p className="text-neutral-500">নতুন ডিজাইন বা দাম কমলে অটো ক্রেতাদের কাছে পুশ</p>
              </div>
            </label>

            <label className="p-3 rounded-xl bg-neutral-50 dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-800 flex items-start gap-2.5 cursor-pointer">
              <input
                type="checkbox"
                checked={webPush.notifyOnStoreUpdates}
                onChange={(e) => toggleWebPushKey('notifyOnStoreUpdates', e.target.checked)}
                className="mt-0.5 accent-[#8e1344]"
              />
              <div>
                <p className="font-semibold">হোমপেজ ও স্টোর আপডেট</p>
                <p className="text-neutral-500">হোমপেজ বা প্রোমো ব্যানার পরিবর্তনে অটো নোটিফিকেশন</p>
              </div>
            </label>
          </div>
        </div>

        {/* Manual Instant Push Broadcast */}
        <form
          onSubmit={async (e) => {
            e.preventDefault();
            if (!pushTitle.trim() || !pushBody.trim()) return;
            setSendingPush(true);
            try {
              const token = await getToken();
              if (!token) return;
              const res = await sendBroadcastWebPush({
                token,
                title: pushTitle.trim(),
                body: pushBody.trim(),
                url: pushUrl.trim() || '/',
                image: pushImage.trim() || undefined,
                category: 'broadcast',
                audience: pushAudience,
              });
              setPushTitle('');
              setPushBody('');
              setPushImage('');
              await loadPushStats();
              showNotice(
                `পুশ নোটিফিকেশন পাঠানো হয়েছে! সফল: ${res.sentCount ?? 0} / মোট ডিভাইস: ${res.targetCount ?? 0}`
              );
            } finally {
              setSendingPush(false);
            }
          }}
          className="p-5 rounded-xl bg-white dark:bg-[#1e1318] border border-neutral-200 dark:border-neutral-800 space-y-3 text-xs"
        >
          <h2 className="font-bold text-sm flex items-center gap-2">
            <Send className="w-4 h-4 text-[#8e1344]" />
            <span>তাৎক্ষণিক পুশ নোটিফিকেশন পাঠান (ওয়েবসাইট ওপেন না থাকলেও ফোনে যাবে)</span>
          </h2>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block font-medium mb-1">নোটিফিকেশন শিরোনাম *</label>
              <input
                type="text"
                required
                value={pushTitle}
                onChange={(e) => setPushTitle(e.target.value)}
                placeholder="যেমন: ঈদ স্পেশাল ২০% ডিসকাউন্ট চলছে!"
                className="w-full px-3 py-2 rounded-lg border bg-neutral-50 dark:bg-neutral-900"
              />
            </div>
            <div>
              <label className="block font-medium mb-1">ক্লিক করলে যে পেজ খুলবে (URL)</label>
              <input
                type="text"
                value={pushUrl}
                onChange={(e) => setPushUrl(e.target.value)}
                placeholder="/ অথবা /#offers অথবা /product/..."
                className="w-full px-3 py-2 rounded-lg border bg-neutral-50 dark:bg-neutral-900"
              />
            </div>
            <div className="sm:col-span-2">
              <label className="block font-medium mb-1">বিস্তারিত মেসেজ *</label>
              <textarea
                rows={2}
                required
                value={pushBody}
                onChange={(e) => setPushBody(e.target.value)}
                placeholder="যেমন: আজ রাত ১২টা পর্যন্ত সকল জামদানি ও চিকনকারি থ্রি-পিসে বিশেষ ছাড়!"
                className="w-full px-3 py-2 rounded-lg border bg-neutral-50 dark:bg-neutral-900"
              />
            </div>
            <div>
              <label className="block font-medium mb-1">ব্যানার ছবি URL (ঐচ্ছিক)</label>
              <input
                type="text"
                value={pushImage}
                onChange={(e) => setPushImage(e.target.value)}
                placeholder="https://... অথবা /src/assets/..."
                className="w-full px-3 py-2 rounded-lg border bg-neutral-50 dark:bg-neutral-900"
              />
            </div>
            <div>
              <label className="block font-medium mb-1">টার্গেট অডিয়েন্স</label>
              <select
                value={pushAudience}
                onChange={(e) => setPushAudience(e.target.value as 'all' | 'admins')}
                className="w-full px-3 py-2 rounded-lg border bg-neutral-50 dark:bg-neutral-900"
              >
                <option value="all">সকল ওয়েবসাইট ভিজিটর ও ক্রেতা</option>
                <option value="admins">শুধুমাত্র অ্যাডমিন ও মডারেটর</option>
              </select>
            </div>
          </div>
          <button
            type="submit"
            disabled={sendingPush}
            className="px-5 py-2.5 rounded-xl bg-[#8e1344] text-white font-semibold inline-flex items-center gap-2 disabled:opacity-60"
          >
            <Send className="w-3.5 h-3.5" />
            <span>{sendingPush ? 'পাঠানো হচ্ছে...' : 'সবাইকে পুশ নোটিফিকেশন পাঠান'}</span>
          </button>
        </form>

        {/* Recent Web Push Delivery Log */}
        <div className="bg-white dark:bg-[#1e1318] border border-neutral-200 dark:border-neutral-800 rounded-xl p-5 space-y-2 text-xs">
          <h2 className="font-bold text-sm">সাম্প্রতিক Web Push ডেলিভারি লগ ({pushStats?.recentLogs?.length ?? 0})</h2>
          {!pushStats?.recentLogs?.length ? (
            <p className="text-neutral-500">এখনো কোনো Web Push পাঠানো হয়নি।</p>
          ) : (
            <div className="divide-y divide-neutral-100 dark:divide-neutral-800 max-h-64 overflow-y-auto">
              {pushStats.recentLogs.map((pl) => (
                <div key={pl.id} className="py-2.5 flex justify-between gap-3">
                  <div className="space-y-0.5">
                    <p className="font-semibold">
                      <span className="uppercase text-[10px] px-1.5 py-0.5 rounded bg-neutral-100 dark:bg-neutral-800 mr-1.5">
                        {pl.category}
                      </span>
                      {pl.title}
                    </p>
                    <p className="text-neutral-500">{pl.body}</p>
                  </div>
                  <div className="text-right shrink-0 tabular-nums">
                    <p className="font-semibold text-emerald-600">
                      প্রেরিত: {pl.sentCount}/{pl.targetCount}
                    </p>
                    <p className="text-[10px] text-neutral-400">
                      {new Date(pl.createdAt).toLocaleString('bn-BD')}
                    </p>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="p-5 rounded-xl bg-white dark:bg-[#1e1318] border border-neutral-200 dark:border-neutral-800 space-y-4 text-xs">
          <h2 className="font-bold text-sm">SMS / Email গেটওয়ে কনফিগারেশন (সার্ভার-সাইড)</h2>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <input
              type="url"
              value={smsApiUrl}
              onChange={(e) => setSmsApiUrl(e.target.value)}
              placeholder="SMS Gateway API URL (e.g. https://bulksmsbd.net/api/smsapi)"
              className="px-3 py-2 rounded-lg border bg-neutral-50 dark:bg-neutral-900"
            />
            <input
              type="password"
              value={smsApiKey}
              onChange={(e) => setSmsApiKey(e.target.value)}
              placeholder="SMS API Key"
              className="px-3 py-2 rounded-lg border bg-neutral-50 dark:bg-neutral-900"
            />
            <input
              type="text"
              value={smsSenderId}
              onChange={(e) => setSmsSenderId(e.target.value)}
              placeholder="Sender ID"
              className="px-3 py-2 rounded-lg border bg-neutral-50 dark:bg-neutral-900"
            />
            <input
              type="url"
              value={emailWebhookUrl}
              onChange={(e) => setEmailWebhookUrl(e.target.value)}
              placeholder="Email Webhook URL (ঐচ্ছিক)"
              className="px-3 py-2 rounded-lg border bg-neutral-50 dark:bg-neutral-900"
            />
          </div>
          <button
            type="button"
            onClick={async () => {
              const token = await getToken();
              if (!token) return;
              await callAdminApi(token, '/api/admin/integrations/save', 'POST', {
                smsApiUrl,
                smsApiKey,
                smsSenderId,
                emailWebhookUrl,
              });
              showNotice('নোটিফিকেশন গেটওয়ে ক্রেডেনশিয়াল সার্ভারে সংরক্ষিত হয়েছে।');
            }}
            className="px-4 py-2 rounded-lg bg-neutral-900 dark:bg-white text-white dark:text-neutral-900 font-semibold"
          >
            গেটওয়ে সেভ করুন
          </button>
        </div>

        <div className="p-5 rounded-xl bg-white dark:bg-[#1b1518] border border-neutral-200 dark:border-neutral-800 space-y-3 text-xs">
          <h2 className="font-bold text-sm">বাংলা মেসেজ টেমপ্লেট</h2>
          {notifConfig.templates.map((t, idx) => (
            <div key={t.event} className="grid grid-cols-1 sm:grid-cols-12 gap-2 items-center p-2.5 rounded-lg bg-neutral-50 dark:bg-neutral-900 border">
              <label className="sm:col-span-3 flex items-center gap-2 font-medium">
                <input
                  type="checkbox"
                  checked={t.enabled}
                  onChange={(e) =>
                    setNotifConfig({
                      ...notifConfig,
                      templates: notifConfig.templates.map((item, i) =>
                        i === idx ? { ...item, enabled: e.target.checked } : item
                      ),
                    })
                  }
                />
                <span>{t.label}</span>
              </label>
              <select
                value={t.channel}
                onChange={(e) =>
                  setNotifConfig({
                    ...notifConfig,
                    templates: notifConfig.templates.map((item, i) =>
                      i === idx
                        ? { ...item, channel: e.target.value as 'sms' | 'whatsapp' | 'email' }
                        : item
                    ),
                  })
                }
                className="sm:col-span-2 px-2 py-1.5 rounded border bg-white dark:bg-neutral-800"
              >
                <option value="sms">SMS</option>
                <option value="whatsapp">WhatsApp API</option>
                <option value="email">Email</option>
              </select>
              <input
                type="text"
                value={t.template}
                onChange={(e) =>
                  setNotifConfig({
                    ...notifConfig,
                    templates: notifConfig.templates.map((item, i) =>
                      i === idx ? { ...item, template: e.target.value } : item
                    ),
                  })
                }
                className="sm:col-span-7 px-3 py-1.5 rounded border bg-white dark:bg-neutral-800"
              />
            </div>
          ))}
          <button
            type="button"
            onClick={async () => {
              await publishSiteSettings({ ...siteSettings, notificationsConfig: notifConfig });
              showNotice('নোটিফিকেশন টেমপ্লেট পাবলিশ হয়েছে।');
            }}
            className="px-5 py-2 rounded-xl bg-rose-700 text-white font-semibold"
          >
            টেমপ্লেট সেভ করুন
          </button>
        </div>

        {/* Honest Notification Logs */}
        <div className="bg-white dark:bg-[#1b1518] border border-neutral-200 dark:border-neutral-800 rounded-xl p-5 space-y-2 text-xs">
          <h2 className="font-bold text-sm">নোটিফিকেশন ডেলিভারি লগ ({notificationLogs.length})</h2>
          {notificationLogs.length === 0 ? (
            <p className="text-neutral-500">এখনো কোনো নোটিফিকেশন পাঠানো হয়নি।</p>
          ) : (
            <div className="divide-y divide-neutral-100 dark:divide-neutral-800 max-h-60 overflow-y-auto">
              {notificationLogs.map((nl) => (
                <div key={nl.id} className="py-2 flex justify-between gap-3">
                  <div>
                    <span className="font-semibold uppercase">{nl.channel}</span> → {nl.recipient} ({nl.event})
                    <p className="text-neutral-500">{nl.providerMessage}</p>
                  </div>
                  <span className={nl.status === 'sent' ? 'text-emerald-600 font-semibold' : 'text-rose-600'}>
                    {nl.status}
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    );
  }

  // 18. STAFF & PERMISSIONS
  if (mode === 'staff') {
    const syncWhitelistToServer = async (invites: AdminInvite[], admins: AdminUser[]) => {
      const token = await getToken();
      if (!token) return;
      const merged = [
        ...admins.map((a) => ({ email: a.email, role: a.role, isActive: a.isActive })),
        ...invites.map((i) => ({ email: i.email, role: i.role, isActive: i.isActive })),
      ];
      await callAdminApi(token, '/api/admin/staff-sync', 'POST', { staff: merged });
    };

    const handleChangePrimaryGmail = async (e: React.FormEvent) => {
      e.preventDefault();
      if (!isSuper || !adminProfile) return;
      const cleanEmail = nextPrimaryEmail.trim().toLowerCase();
      if (!cleanEmail.includes('@')) return;

      await setDoc(doc(db, 'system_config', 'primary_admin'), {
        primaryEmail: cleanEmail,
        updatedBy: adminProfile.email,
        updatedAt: serverTimestamp(),
      });
      await setDoc(doc(db, 'admin_invites', cleanEmail), {
        email: cleanEmail,
        role: 'super_admin',
        invitedBy: adminProfile.email,
        isActive: true,
        createdAt: serverTimestamp(),
      });

      const token = await getToken();
      if (token) {
        await callAdminApi(token, '/api/admin/primary-email', 'POST', { email: cleanEmail });
      }
      await logAdminAudit({
        actorUid: adminProfile.uid,
        actorEmail: adminProfile.email,
        action: 'প্রাইমারি সুপার অ্যাডমিন Gmail পরিবর্তন',
        targetType: 'system_config',
        targetId: 'primary_admin',
        details: `New primary Gmail: ${cleanEmail}`,
      });
      showNotice(`প্রাইমারি সুপার অ্যাডমিন Gmail "${cleanEmail}" হিসেবে আপডেট হয়েছে!`);
    };

    return (
      <div className="space-y-6">
        <div>
          <h1 className="text-xl font-bold">অ্যাডমিন ও মডারেটর Gmail পারমিশন</h1>
          <p className="text-xs text-neutral-500">
            এখানে যুক্ত করা প্রাইমারি Gmail ও মডারেটর Gmail-গুলো সাধারণ লগইন পেজ (/login) থেকে Google দিয়ে লগইন করলেই সরাসরি অ্যাডমিন ড্যাশবোর্ডে প্রবেশ করবে
          </p>
        </div>

        {notice && <div className="p-3 rounded-xl bg-emerald-50 text-emerald-700 text-xs">{notice}</div>}

        {/* Primary Super Admin Gmail Changer */}
        <form
          onSubmit={handleChangePrimaryGmail}
          className="p-5 rounded-xl bg-white dark:bg-[#1e1318] border border-[var(--brand-primary)]/30 space-y-3 text-xs"
        >
          <div>
            <h2 className="text-sm font-bold flex items-center gap-2">
              <ShieldCheck className="w-4 h-4 text-[var(--brand-primary)]" />
              <span>প্রাইমারি সুপার অ্যাডমিন Gmail পরিবর্তন</span>
            </h2>
            <p className="text-neutral-500 mt-0.5">
              এই Gmail দিয়ে সাধারণ লগইন পেজে সাইন-ইন করলেই স্বয়ংক্রিয়ভাবে সুপার অ্যাডমিন প্যানেল ওপেন হবে।
            </p>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-4 gap-3 items-end">
            <div className="sm:col-span-3">
              <label className="block font-medium mb-1">প্রাইমারি সুপার অ্যাডমিন Gmail *</label>
              <input
                type="email"
                required
                value={nextPrimaryEmail}
                onChange={(e) => setNextPrimaryEmail(e.target.value)}
                placeholder="info.almakkahfabric@gmail.com"
                className="w-full px-3 py-2 rounded-lg border bg-neutral-50 dark:bg-neutral-900"
              />
            </div>
            <button
              type="submit"
              disabled={!isSuper}
              className="px-4 py-2 rounded-lg bg-neutral-900 dark:bg-white text-white dark:text-neutral-900 font-semibold disabled:opacity-50"
            >
              Gmail আপডেট করুন
            </button>
          </div>
        </form>

        {/* Google Gmail Invite Whitelist (Moderators & Staff) */}
        <form
          onSubmit={async (e) => {
            e.preventDefault();
            if (!isSuper || !adminProfile || !inviteEmail.trim()) return;
            const email = inviteEmail.trim().toLowerCase();
            await setDoc(doc(db, 'admin_invites', email), {
              email,
              role: inviteRole,
              invitedBy: adminProfile.email,
              isActive: true,
              createdAt: serverTimestamp(),
            });
            await syncWhitelistToServer(
              [...adminInvites, { id: email, email, role: inviteRole, invitedBy: adminProfile.email, isActive: true }],
              adminUsers
            );
            await logAdminAudit({
              actorUid: adminProfile.uid,
              actorEmail: adminProfile.email,
              action: 'মডারেটর / স্টাফ Gmail যোগ',
              targetType: 'admin_invite',
              targetId: email,
              details: `Role: ${inviteRole}`,
            });
            setInviteEmail('');
            showNotice(`${email} কে (${inviteRole}) হিসেবে অনুমোদন দেওয়া হয়েছে।`);
          }}
          className="p-5 rounded-xl bg-white dark:bg-[#1e1318] border border-neutral-200 dark:border-neutral-800 space-y-3 text-xs"
        >
          <div>
            <h2 className="text-sm font-bold">নতুন মডারেটর / স্টাফ Gmail যোগ করুন</h2>
            <p className="text-neutral-500 mt-0.5">
              যে Gmail এখানে যোগ করবেন, তিনি সাধারণ লগইন পেজ থেকে Google দিয়ে লগইন করলেই সরাসরি ড্যাশবোর্ড পাবেন।
            </p>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-4 gap-3 items-end">
            <div className="sm:col-span-2">
              <label className="block font-medium mb-1">মডারেটর / স্টাফ Gmail ঠিকানা *</label>
              <input
                type="email"
                required
                value={inviteEmail}
                onChange={(e) => setInviteEmail(e.target.value)}
                placeholder="moderator@gmail.com"
                className="w-full px-3 py-2 rounded-lg border bg-neutral-50 dark:bg-neutral-900"
              />
            </div>
            <div>
              <label className="block font-medium mb-1">রোল নির্বাচন করুন</label>
              <select
                value={inviteRole}
                onChange={(e) => setInviteRole(e.target.value as AdminRole)}
                className="w-full px-3 py-2 rounded-lg border bg-neutral-50 dark:bg-neutral-900"
              >
                <option value="moderator">Moderator</option>
                <option value="manager">Manager</option>
                <option value="order_manager">Order Manager</option>
                <option value="inventory_manager">Inventory Manager</option>
                <option value="super_admin">Super Admin</option>
              </select>
            </div>
            <button
              type="submit"
              disabled={!isSuper}
              style={{
                backgroundColor: 'var(--brand-button)',
                color: 'var(--brand-button-text)',
              }}
              className="px-4 py-2 rounded-lg font-semibold disabled:opacity-50"
            >
              অনুমোদন দিন
            </button>
          </div>
        </form>

        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 text-xs">
          <div className="p-5 rounded-xl bg-white dark:bg-[#1b1518] border border-neutral-200 dark:border-neutral-800 space-y-3">
            <h2 className="font-bold text-sm">সক্রিয় অ্যাডমিন স্টাফ ({adminUsers.length})</h2>
            {adminUsers.map((a) => (
              <div key={a.uid} className="p-3 rounded-lg border flex items-center justify-between gap-2">
                <div>
                  <p className="font-semibold">{a.displayName || a.email}</p>
                  <p className="text-neutral-500">{a.email} · রোল: {a.role}</p>
                </div>
                {isSuper && a.uid !== adminProfile?.uid && (
                  <button
                    type="button"
                    onClick={() =>
                      updateDoc(doc(db, 'admins', a.uid), { isActive: !a.isActive })
                    }
                    className={`px-2.5 py-1 rounded border ${
                      a.isActive ? 'border-emerald-400 text-emerald-700' : 'text-rose-600'
                    }`}
                  >
                    {a.isActive ? 'সক্রিয়' : 'নিষ্ক্রিয়'}
                  </button>
                )}
              </div>
            ))}
          </div>

          <div className="p-5 rounded-xl bg-white dark:bg-[#1b1518] border border-neutral-200 dark:border-neutral-800 space-y-3">
            <h2 className="font-bold text-sm">অনুমোদিত Gmail তালিকা ({adminInvites.length})</h2>
            {adminInvites.map((inv) => (
              <div key={inv.id} className="p-3 rounded-lg border flex items-center justify-between gap-2">
                <div>
                  <p className="font-semibold">{inv.email}</p>
                  <p className="text-neutral-500">রোল: {inv.role}</p>
                </div>
                {isSuper && (
                  <button
                    type="button"
                    onClick={() => deleteDoc(doc(db, 'admin_invites', inv.id))}
                    className="p-1.5 text-rose-600"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                )}
              </div>
            ))}
          </div>
        </div>
      </div>
    );
  }

  // 19. SECURITY & AUDIT LOGS
  if (mode === 'security') {
    const handleFullJsonBackup = () => {
      const payload = {
        exportedAt: new Date().toISOString(),
        siteSettings,
        products,
        orders,
        reviews,
        auditLogs,
      };
      const blob = new Blob([JSON.stringify(payload, null, 2)], {
        type: 'application/json',
      });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `makkah_fabric_backup_${new Date().toISOString().slice(0, 10)}.json`;
      a.click();
      URL.revokeObjectURL(url);
    };

    return (
      <div className="space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h1 className="text-xl font-bold">সিকিউরিটি, অডিট লগ ও ডেটাবেস ব্যাকআপ</h1>
            <p className="text-xs text-neutral-500">
              সার্ভার-সাইড গোপনীয়তা, অপরিবর্তনীয় অডিট লগ ও পূর্ণ ডেটাবেস ব্যাকআপ
            </p>
          </div>
          <button
            type="button"
            onClick={handleFullJsonBackup}
            className="px-4 py-2 rounded-xl bg-neutral-900 dark:bg-white text-white dark:text-neutral-900 text-xs font-semibold inline-flex items-center gap-1.5"
          >
            <Download className="w-3.5 h-3.5" />
            <span>JSON ব্যাকআপ ডাউনলোড</span>
          </button>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
          {[
            'Google OAuth ভেরিফাইড ইমেইল + Firestore RBAC নিরাপত্তা চালু',
            'কুরিয়ার ও পেমেন্ট API কী সার্ভার ভল্টে AES-256-GCM এনক্রিপ্টেড',
            'ক্রেতার PII (orders/customers) জনসাধারণের জন্য সম্পূর্ণ সুরক্ষিত',
          ].map((msg, i) => (
            <div
              key={i}
              className="p-4 rounded-xl bg-emerald-50/70 dark:bg-emerald-950/30 border border-emerald-200 dark:border-emerald-900 flex items-start gap-2"
            >
              <ShieldCheck className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
              <span>{msg}</span>
            </div>
          ))}
        </div>

        <div className="bg-white dark:bg-[#1b1518] border border-neutral-200 dark:border-neutral-800 rounded-xl overflow-x-auto">
          <div className="px-4 py-3 border-b border-neutral-200 dark:border-neutral-800 text-xs font-bold">
            সাম্প্রতিক অ্যাডমিন অডিট লগ ({auditLogs.length})
          </div>
          <table className="w-full text-left text-xs">
            <thead className="bg-neutral-50 dark:bg-neutral-900/60 text-neutral-500">
              <tr>
                <th className="py-2.5 px-4">সময়</th>
                <th className="py-2.5 px-4">অ্যাডমিন</th>
                <th className="py-2.5 px-4">অ্যাকশন</th>
                <th className="py-2.5 px-4">বিবরণ</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-neutral-100 dark:divide-neutral-800">
              {auditLogs.slice(0, 40).map((log) => (
                <tr key={log.id}>
                  <td className="py-2.5 px-4 text-neutral-500 whitespace-nowrap">
                    {formatFirestoreDate(log.createdAt)}
                  </td>
                  <td className="py-2.5 px-4 font-medium">{log.actorEmail}</td>
                  <td className="py-2.5 px-4 font-semibold">{log.action}</td>
                  <td className="py-2.5 px-4 text-neutral-500">{log.details || log.targetId}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    );
  }

  // 20. GENERAL SETTINGS (Contact, Pixel/GA4, Reviews Moderation, Abandoned Carts, Seed)
  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold">সাধারণ সেটিংস, অ্যানালিটিক্স ও রিভিউ মডারেশন</h1>
          <p className="text-xs text-neutral-500">
            যোগাযোগের ঠিকানা, Meta Pixel, Google Analytics, পরিত্যক্ত কার্ট ও রিভিউ অনুমোদন
          </p>
        </div>
        <button
          type="button"
          onClick={async () => {
            await forceReseedDemoCatalog();
            showNotice('প্রাথমিক থ্রি-পিস ক্যাটালগ ও সেটিংস পুনরায় লোড হয়েছে।');
          }}
          className="px-3.5 py-2 rounded-xl border text-xs font-medium inline-flex items-center gap-1.5"
        >
          <RefreshCw className="w-3.5 h-3.5" />
          <span>স্যাম্পল ক্যাটালগ রিসিড করুন</span>
        </button>
      </div>

      {notice && <div className="p-3 rounded-xl bg-emerald-50 text-emerald-700 text-xs">{notice}</div>}

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 text-xs">
        <div className="p-5 rounded-xl bg-white dark:bg-[#1b1518] border border-neutral-200 dark:border-neutral-800 space-y-3">
          <div className="flex items-center justify-between gap-2">
            <h2 className="font-bold text-sm">পেজ নাম, লোগো ও স্টোর তথ্য</h2>
            {brandContact.logoUrl && (
              <img
                src={brandContact.logoUrl}
                alt={brandContact.name}
                className="h-8 w-8 rounded-lg object-cover border border-neutral-200 dark:border-neutral-700"
              />
            )}
          </div>
          <input
            type="text"
            value={brandContact.name}
            onChange={(e) => setBrandContact({ ...brandContact, name: e.target.value })}
            placeholder="পেজ বা ব্র্যান্ডের নাম"
            className="w-full px-3 py-2 rounded-lg border bg-neutral-50 dark:bg-neutral-900"
          />
          <div className="flex gap-2">
            <input
              type="text"
              value={brandContact.logoUrl}
              onChange={(e) => setBrandContact({ ...brandContact, logoUrl: e.target.value })}
              placeholder="লোগো URL"
              className="flex-1 px-3 py-2 rounded-lg border bg-neutral-50 dark:bg-neutral-900"
            />
            <button
              type="button"
              onClick={() => setBrandContact({ ...brandContact, logoUrl: DEFAULT_BRAND_LOGO_URL, faviconUrl: DEFAULT_BRAND_LOGO_URL })}
              className="px-3 py-2 rounded-lg border text-[11px] hover:bg-neutral-50 dark:hover:bg-neutral-800"
            >
              ডিফল্ট লোগো
            </button>
            <label className="px-3 py-2 rounded-lg border cursor-pointer inline-flex items-center gap-1">
              <Upload className="w-3.5 h-3.5" />
              <span>আপলোড</span>
              <input
                type="file"
                accept="image/*"
                onChange={async (e) => {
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
                  const resp = await callAdminApi<{ url: string }>(
                    token,
                    '/api/admin/upload-image',
                    'POST',
                    { filename: file.name, mimeType: file.type, base64Data }
                  );
                  setBrandContact({ ...brandContact, logoUrl: resp.url });
                }}
                className="hidden"
              />
            </label>
          </div>
          <input
            type="text"
            value={brandContact.phone}
            onChange={(e) => setBrandContact({ ...brandContact, phone: e.target.value })}
            placeholder="ফোন নম্বর"
            className="w-full px-3 py-2 rounded-lg border bg-neutral-50 dark:bg-neutral-900"
          />
          <input
            type="email"
            value={brandContact.email}
            onChange={(e) => setBrandContact({ ...brandContact, email: e.target.value })}
            placeholder="ইমেইল"
            className="w-full px-3 py-2 rounded-lg border bg-neutral-50 dark:bg-neutral-900"
          />
          <input
            type="text"
            value={brandContact.address}
            onChange={(e) => setBrandContact({ ...brandContact, address: e.target.value })}
            placeholder="শোরুম / অফিসের ঠিকানা"
            className="w-full px-3 py-2 rounded-lg border bg-neutral-50 dark:bg-neutral-900"
          />
          <input
            type="text"
            value={brandContact.copyrightText}
            onChange={(e) => setBrandContact({ ...brandContact, copyrightText: e.target.value })}
            placeholder="কপিরাইট টেক্সট"
            className="w-full px-3 py-2 rounded-lg border bg-neutral-50 dark:bg-neutral-900"
          />
        </div>

        <div className="p-5 rounded-xl bg-white dark:bg-[#1b1518] border border-neutral-200 dark:border-neutral-800 space-y-3">
          <h2 className="font-bold text-sm">Meta Pixel, Google Analytics ও ট্র্যাকিং</h2>
          <input
            type="text"
            value={analyticsCfg.facebookPixelId}
            onChange={(e) =>
              setAnalyticsCfg({ ...analyticsCfg, facebookPixelId: e.target.value })
            }
            placeholder="Facebook / Meta Pixel ID"
            className="w-full px-3 py-2 rounded-lg border bg-neutral-50 dark:bg-neutral-900 font-mono-num"
          />
          <input
            type="text"
            value={analyticsCfg.googleAnalyticsId}
            onChange={(e) =>
              setAnalyticsCfg({ ...analyticsCfg, googleAnalyticsId: e.target.value })
            }
            placeholder="Google Analytics Measurement ID (G-XXXX)"
            className="w-full px-3 py-2 rounded-lg border bg-neutral-50 dark:bg-neutral-900 font-mono-num"
          />
          <label className="flex items-center gap-2 pt-1">
            <input
              type="checkbox"
              checked={analyticsCfg.abandonedCartTrackingEnabled}
              onChange={(e) =>
                setAnalyticsCfg({
                  ...analyticsCfg,
                  abandonedCartTrackingEnabled: e.target.checked,
                })
              }
            />
            <span>অ্যাব্যান্ডন্ড কার্ট (Abandoned Cart) ট্র্যাকিং চালু রাখুন</span>
          </label>
        </div>
      </div>

      <button
        type="button"
        onClick={async () => {
          await publishSiteSettings({
            ...siteSettings,
            brand: brandContact,
            analytics: analyticsCfg,
          });
          showNotice('সাধারণ সেটিংস পাবলিশ হয়েছে।');
        }}
        className="px-5 py-2.5 rounded-xl bg-rose-700 text-white text-xs font-semibold"
      >
        সেটিংস সেভ করুন
      </button>

      {/* Review Moderation & Abandoned Carts */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 text-xs">
        <div className="p-5 rounded-xl bg-white dark:bg-[#1b1518] border border-neutral-200 dark:border-neutral-800 space-y-3">
          <h2 className="font-bold text-sm">ক্রেতা রিভিউ মডারেশন ({reviews.length})</h2>
          <div className="divide-y divide-neutral-100 dark:divide-neutral-800 max-h-60 overflow-y-auto">
            {reviews.map((r) => (
              <div key={r.id} className="py-2.5 flex items-start justify-between gap-3">
                <div>
                  <p className="font-semibold">
                    {r.customerName} ({r.rating}★)
                  </p>
                  <p className="text-neutral-500">{r.comment}</p>
                </div>
                <div className="flex items-center gap-1.5 shrink-0">
                  <button
                    type="button"
                    onClick={() => updateDoc(doc(db, 'reviews', r.id), { isApproved: !r.isApproved })}
                    className={`px-2 py-1 rounded border ${
                      r.isApproved ? 'border-emerald-400 text-emerald-700' : 'border-amber-400 text-amber-700'
                    }`}
                  >
                    {r.isApproved ? 'অনুমোদিত' : 'অনুমোদন দিন'}
                  </button>
                  <button
                    type="button"
                    onClick={() => deleteDoc(doc(db, 'reviews', r.id))}
                    className="p-1 text-rose-600"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>

        <div className="p-5 rounded-xl bg-white dark:bg-[#1b1518] border border-neutral-200 dark:border-neutral-800 space-y-3">
          <h2 className="font-bold text-sm">অ্যাব্যান্ডন্ড কার্ট ({abandonedCarts.length})</h2>
          {abandonedCarts.length === 0 ? (
            <p className="text-neutral-500">এখনো কোনো অসম্পূর্ণ চেকআউট নেই।</p>
          ) : (
            <div className="divide-y divide-neutral-100 dark:divide-neutral-800 max-h-60 overflow-y-auto">
              {abandonedCarts.map((ac) => (
                <div key={ac.id} className="py-2.5 flex items-center justify-between">
                  <div>
                    <p className="font-semibold">{ac.customerName || 'অতিথি ক্রেতা'}</p>
                    <p className="text-neutral-500 tabular-nums">
                      {ac.customerPhone} · {ac.itemsCount} টি পণ্য · {formatBDT(ac.subtotal)}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() =>
                      updateDoc(doc(db, 'abandoned_carts', ac.id), { recovered: !ac.recovered })
                    }
                    className="px-2.5 py-1 rounded border"
                  >
                    {ac.recovered ? 'রিকভার্ড' : 'ফলোআপ করুন'}
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
