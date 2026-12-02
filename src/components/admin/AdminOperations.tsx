import React, { useEffect, useState } from 'react';
import { CheckCircle2, Plus, RefreshCw, Shield, Trash2 } from 'lucide-react';
import { deleteDoc, doc, serverTimestamp, setDoc } from 'firebase/firestore';
import { useAuth } from '../../context/AuthContext';
import { db } from '../../lib/firebase';
import {
  callAdminApi,
  logAdminAudit,
  publishSiteSettings,
  sendBroadcastWebPush,
} from '../../services/adminApi';
import {
  DeliveryZone,
  PaymentMethodConfig,
  Promotion,
  SiteSettings,
} from '../../types/ecommerce';
import { formatBDT } from '../../utils/formatters';
import { resolveApiUrl } from '../../utils/safeFetchJson';

interface AdminOperationsProps {
  mode: 'payments' | 'delivery' | 'steadfast' | 'promotions';
  siteSettings: SiteSettings;
  promotions: Promotion[];
}

export function AdminOperations({ mode, siteSettings, promotions }: AdminOperationsProps) {
  const { adminProfile, getToken, hasRole } = useAuth();
  const isManager = hasRole(['super_admin', 'manager']);
  const [savedNotice, setSavedNotice] = useState<string | null>(null);

  // Payments state
  const [paymentMethods, setPaymentMethods] = useState<PaymentMethodConfig[]>(
    siteSettings.paymentMethods || []
  );
  const [bkashAppKey, setBkashAppKey] = useState('');
  const [bkashAppSecret, setBkashAppSecret] = useState('');
  const [bkashUsername, setBkashUsername] = useState('');
  const [bkashPassword, setBkashPassword] = useState('');
  const [nagadMerchantId, setNagadMerchantId] = useState('');
  const [nagadPrivateKey, setNagadPrivateKey] = useState('');

  // Delivery zones state
  const [zones, setZones] = useState<DeliveryZone[]>(siteSettings.deliveryZones || []);

  // Steadfast state
  const [sfApiKey, setSfApiKey] = useState('');
  const [sfSecretKey, setSfSecretKey] = useState('');
  const [sfWebhookToken, setSfWebhookToken] = useState('');
  const [sfEnabled, setSfEnabled] = useState(true);
  const [sfStatus, setSfStatus] = useState<{
    configured: boolean;
    apiKeyMasked: string;
    secretKeyMasked: string;
  } | null>(null);
  const [sfBalance, setSfBalance] = useState<string | null>(null);
  const [sfWebhooks, setSfWebhooks] = useState<
    { id: string; consignmentId: string; invoice: string; status: string; trackingMessage: string; receivedAt: string }[]
  >([]);
  const [sfError, setSfError] = useState<string | null>(null);

  // Promotions state
  const [promoTitle, setPromoTitle] = useState('');
  const [promoCode, setPromoCode] = useState('');
  const [promoType, setPromoType] = useState<'percentage' | 'fixed'>('percentage');
  const [promoValue, setPromoValue] = useState(10);
  const [promoMinOrder, setPromoMinOrder] = useState(1500);
  const [promoFlash, setPromoFlash] = useState(false);
  const [sendOfferPush, setSendOfferPush] = useState(
    siteSettings.notificationsConfig?.webPush?.notifyOnOffers ?? true
  );

  useEffect(() => {
    setPaymentMethods(siteSettings.paymentMethods || []);
    setZones(siteSettings.deliveryZones || []);
  }, [siteSettings]);

  const loadServerStatus = async () => {
    try {
      const token = await getToken();
      if (!token) return;
      const status = await callAdminApi<{
        steadfast: { configured: boolean; enabled: boolean; apiKeyMasked: string; secretKeyMasked: string };
      }>(token, '/api/admin/integrations/status');
      setSfStatus(status.steadfast);
      setSfEnabled(status.steadfast.enabled);
      const hooks = await callAdminApi<{
        events: { id: string; consignmentId: string; invoice: string; status: string; trackingMessage: string; receivedAt: string }[];
      }>(token, '/api/admin/steadfast/webhooks');
      setSfWebhooks(hooks.events || []);
    } catch {
      // ignore initial fetch error if unconfigured
    }
  };

  useEffect(() => {
    if (mode === 'steadfast' || mode === 'payments') {
      void loadServerStatus();
    }
  }, [mode]);

  const showSaved = (msg: string) => {
    setSavedNotice(msg);
    setTimeout(() => setSavedNotice(null), 3000);
  };

  // PAYMENTS VIEW
  if (mode === 'payments') {
    return (
      <div className="space-y-6">
        <div className="flex items-center justify-between">
          <div>
            <h1 className="text-xl font-bold">পেমেন্ট মেথড ও গেটওয়ে কনফিগারেশন</h1>
            <p className="text-xs text-neutral-500">
              COD, বিকাশ, নগদ, রকেট, ব্যাংক ট্রান্সফার ও সার্ভার-সাইড মার্চেন্ট গেটওয়ে সেটিংস
            </p>
          </div>
          <button
            type="button"
            onClick={() =>
              setPaymentMethods((prev) => [
                ...prev,
                {
                  id: `pm_${Date.now()}`,
                  name: 'নতুন পেমেন্ট মেথড',
                  type: 'custom',
                  enabled: true,
                  accountNumber: '',
                  instructions: 'পেমেন্ট নির্দেশনা লিখুন',
                  requireTransactionId: true,
                  verificationMode: 'manual',
                },
              ])
            }
            className="px-3.5 py-2 rounded-xl border text-xs font-semibold inline-flex items-center gap-1"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>নতুন মেথড</span>
          </button>
        </div>

        {savedNotice && (
          <div className="p-3 rounded-xl bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-300 text-xs flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4" />
            <span>{savedNotice}</span>
          </div>
        )}

        <div className="space-y-4">
          {paymentMethods.map((pm, idx) => (
            <div
              key={pm.id}
              className="p-5 rounded-xl bg-white dark:bg-[#1b1518] border border-neutral-200 dark:border-neutral-800 space-y-3 text-xs"
            >
              <div className="flex items-center justify-between gap-3">
                <input
                  type="text"
                  value={pm.name}
                  onChange={(e) =>
                    setPaymentMethods((prev) =>
                      prev.map((m, i) => (i === idx ? { ...m, name: e.target.value } : m))
                    )
                  }
                  className="font-bold text-sm bg-transparent border-b border-transparent focus:border-rose-500 focus:outline-none flex-1"
                />
                <div className="flex items-center gap-3">
                  <label className="flex items-center gap-1.5">
                    <input
                      type="checkbox"
                      checked={pm.enabled}
                      onChange={(e) =>
                        setPaymentMethods((prev) =>
                          prev.map((m, i) => (i === idx ? { ...m, enabled: e.target.checked } : m))
                        )
                      }
                    />
                    <span>সক্রিয়</span>
                  </label>
                  {pm.type !== 'cod' && (
                    <button
                      type="button"
                      onClick={() => setPaymentMethods((prev) => prev.filter((_, i) => i !== idx))}
                      className="text-rose-600 p-1"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  )}
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block text-[11px] text-neutral-500 mb-1">অ্যাকাউন্ট নম্বর</label>
                  <input
                    type="text"
                    value={pm.accountNumber || ''}
                    onChange={(e) =>
                      setPaymentMethods((prev) =>
                        prev.map((m, i) => (i === idx ? { ...m, accountNumber: e.target.value } : m))
                      )
                    }
                    className="w-full px-3 py-2 rounded-lg border bg-neutral-50 dark:bg-neutral-900"
                  />
                </div>
                <div>
                  <label className="block text-[11px] text-neutral-500 mb-1">নির্দেশনা</label>
                  <input
                    type="text"
                    value={pm.instructions}
                    onChange={(e) =>
                      setPaymentMethods((prev) =>
                        prev.map((m, i) => (i === idx ? { ...m, instructions: e.target.value } : m))
                      )
                    }
                    className="w-full px-3 py-2 rounded-lg border bg-neutral-50 dark:bg-neutral-900"
                  />
                </div>
                <div className="flex items-end gap-4 pb-2">
                  <label className="flex items-center gap-1.5">
                    <input
                      type="checkbox"
                      checked={pm.requireTransactionId}
                      onChange={(e) =>
                        setPaymentMethods((prev) =>
                          prev.map((m, i) =>
                            i === idx ? { ...m, requireTransactionId: e.target.checked } : m
                          )
                        )
                      }
                    />
                    <span>TrxID বাধ্যতামূলক</span>
                  </label>
                </div>
              </div>
            </div>
          ))}
        </div>

        <button
          type="button"
          onClick={async () => {
            await publishSiteSettings({ ...siteSettings, paymentMethods });
            if (adminProfile) {
              await logAdminAudit({
                actorUid: adminProfile.uid,
                actorEmail: adminProfile.email,
                action: 'পেমেন্ট মেথড আপডেট',
                targetType: 'site_settings',
              });
            }
            showSaved('পেমেন্ট মেথডগুলো সফলভাবে পাবলিশ হয়েছে।');
          }}
          className="px-5 py-2.5 rounded-xl bg-rose-700 text-white text-xs font-semibold"
        >
          পেমেন্ট মেথড সেভ করুন
        </button>

        {/* Secure Server-Side Payment Gateway Credentials */}
        <div className="p-5 rounded-xl bg-white dark:bg-[#1b1518] border border-neutral-200 dark:border-neutral-800 space-y-4 text-xs">
          <h2 className="text-sm font-bold flex items-center gap-2">
            <Shield className="w-4 h-4 text-emerald-600" />
            <span>অনলাইন পেমেন্ট গেটওয়ে API ক্রেডেনশিয়ালস (সার্ভার এনক্রিপ্টেড)</span>
          </h2>
          <p className="text-neutral-500">
            এই ক্রেডেনশিয়ালগুলো শুধুমাত্র সার্ভার ভল্টে এনক্রিপ্ট করে সংরক্ষিত থাকে, কখনোই ফ্রন্টএন্ডে পাঠানো হয় না।
          </p>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <input
              type="password"
              value={bkashAppKey}
              onChange={(e) => setBkashAppKey(e.target.value)}
              placeholder="bKash App Key"
              className="px-3 py-2 rounded-lg border bg-neutral-50 dark:bg-neutral-900"
            />
            <input
              type="password"
              value={bkashAppSecret}
              onChange={(e) => setBkashAppSecret(e.target.value)}
              placeholder="bKash App Secret"
              className="px-3 py-2 rounded-lg border bg-neutral-50 dark:bg-neutral-900"
            />
            <input
              type="text"
              value={bkashUsername}
              onChange={(e) => setBkashUsername(e.target.value)}
              placeholder="bKash Merchant Username"
              className="px-3 py-2 rounded-lg border bg-neutral-50 dark:bg-neutral-900"
            />
            <input
              type="password"
              value={bkashPassword}
              onChange={(e) => setBkashPassword(e.target.value)}
              placeholder="bKash Merchant Password"
              className="px-3 py-2 rounded-lg border bg-neutral-50 dark:bg-neutral-900"
            />
            <input
              type="text"
              value={nagadMerchantId}
              onChange={(e) => setNagadMerchantId(e.target.value)}
              placeholder="Nagad Merchant ID"
              className="px-3 py-2 rounded-lg border bg-neutral-50 dark:bg-neutral-900"
            />
            <input
              type="password"
              value={nagadPrivateKey}
              onChange={(e) => setNagadPrivateKey(e.target.value)}
              placeholder="Nagad Private Key"
              className="px-3 py-2 rounded-lg border bg-neutral-50 dark:bg-neutral-900"
            />
          </div>
          <button
            type="button"
            disabled={!isManager}
            onClick={async () => {
              const token = await getToken();
              if (!token) return;
              await callAdminApi(token, '/api/admin/integrations/save', 'POST', {
                bkashAppKey,
                bkashAppSecret,
                bkashUsername,
                bkashPassword,
                nagadMerchantId,
                nagadPrivateKey,
              });
              showSaved('গেটওয়ে API ক্রেডেনশিয়াল সার্ভারে সুরক্ষিতভাবে সেভ হয়েছে।');
            }}
            className="px-4 py-2 rounded-lg bg-neutral-900 dark:bg-white text-white dark:text-neutral-900 font-semibold"
          >
            গেটওয়ে API সেভ করুন
          </button>
        </div>
      </div>
    );
  }

  // DELIVERY SETTINGS VIEW
  if (mode === 'delivery') {
    return (
      <div className="space-y-6">
        <div className="flex items-center justify-between">
          <div>
            <h1 className="text-xl font-bold">ডেলিভারি জোন ও চার্জ সেটিংস</h1>
            <p className="text-xs text-neutral-500">
              ঢাকার ভেতরে (৳৭০), ঢাকার বাইরে (৳১২০) বা এরিয়া-ভিত্তিক বিশেষ ডেলিভারি রেট পরিবর্তন করুন
            </p>
          </div>
          <button
            type="button"
            onClick={() =>
              setZones((prev) => [
                ...prev,
                {
                  id: `zone_${Date.now()}`,
                  name: 'নতুন ডেলিভারি জোন',
                  charge: 100,
                  estimatedDays: '১-৩ কার্যদিবস',
                  districts: [],
                  areas: [],
                  isActive: true,
                },
              ])
            }
            className="px-3.5 py-2 rounded-xl border text-xs font-semibold inline-flex items-center gap-1"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>নতুন জোন</span>
          </button>
        </div>

        {savedNotice && (
          <div className="p-3 rounded-xl bg-emerald-50 text-emerald-700 text-xs">{savedNotice}</div>
        )}

        <div className="space-y-4">
          {zones.map((z, idx) => (
            <div
              key={z.id}
              className="p-5 rounded-xl bg-white dark:bg-[#1b1518] border border-neutral-200 dark:border-neutral-800 space-y-3 text-xs"
            >
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block text-[11px] text-neutral-500 mb-1">জোনের নাম</label>
                  <input
                    type="text"
                    value={z.name}
                    onChange={(e) =>
                      setZones((prev) =>
                        prev.map((item, i) => (i === idx ? { ...item, name: e.target.value } : item))
                      )
                    }
                    className="w-full px-3 py-2 rounded-lg border bg-neutral-50 dark:bg-neutral-900"
                  />
                </div>
                <div>
                  <label className="block text-[11px] text-neutral-500 mb-1">চার্জ (৳)</label>
                  <input
                    type="number"
                    min={0}
                    value={z.charge}
                    onChange={(e) =>
                      setZones((prev) =>
                        prev.map((item, i) =>
                          i === idx ? { ...item, charge: Number(e.target.value) } : item
                        )
                      )
                    }
                    className="w-full px-3 py-2 rounded-lg border bg-neutral-50 dark:bg-neutral-900 tabular-nums"
                  />
                </div>
                <div>
                  <label className="block text-[11px] text-neutral-500 mb-1">সম্ভাব্য সময়</label>
                  <input
                    type="text"
                    value={z.estimatedDays}
                    onChange={(e) =>
                      setZones((prev) =>
                        prev.map((item, i) =>
                          i === idx ? { ...item, estimatedDays: e.target.value } : item
                        )
                      )
                    }
                    className="w-full px-3 py-2 rounded-lg border bg-neutral-50 dark:bg-neutral-900"
                  />
                </div>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-[11px] text-neutral-500 mb-1">
                    জেলাসমূহ (কমা দিয়ে আলাদা করুন)
                  </label>
                  <input
                    type="text"
                    value={z.districts.join(', ')}
                    onChange={(e) =>
                      setZones((prev) =>
                        prev.map((item, i) =>
                          i === idx
                            ? {
                                ...item,
                                districts: e.target.value
                                  .split(',')
                                  .map((s) => s.trim())
                                  .filter(Boolean),
                              }
                            : item
                        )
                      )
                    }
                    className="w-full px-3 py-2 rounded-lg border bg-neutral-50 dark:bg-neutral-900"
                  />
                </div>
                <div>
                  <label className="block text-[11px] text-neutral-500 mb-1">
                    এলাকাসমূহ (কমা দিয়ে আলাদা করুন)
                  </label>
                  <input
                    type="text"
                    value={z.areas.join(', ')}
                    onChange={(e) =>
                      setZones((prev) =>
                        prev.map((item, i) =>
                          i === idx
                            ? {
                                ...item,
                                areas: e.target.value
                                  .split(',')
                                  .map((s) => s.trim())
                                  .filter(Boolean),
                              }
                            : item
                        )
                      )
                    }
                    className="w-full px-3 py-2 rounded-lg border bg-neutral-50 dark:bg-neutral-900"
                  />
                </div>
              </div>
              <div className="flex items-center justify-between pt-1">
                <label className="flex items-center gap-1.5">
                  <input
                    type="checkbox"
                    checked={z.isActive}
                    onChange={(e) =>
                      setZones((prev) =>
                        prev.map((item, i) =>
                          i === idx ? { ...item, isActive: e.target.checked } : item
                        )
                      )
                    }
                  />
                  <span>সক্রিয়</span>
                </label>
                {!z.isDefaultOutside && (
                  <button
                    type="button"
                    onClick={() => setZones((prev) => prev.filter((_, i) => i !== idx))}
                    className="text-rose-600"
                  >
                    মুছে ফেলুন
                  </button>
                )}
              </div>
            </div>
          ))}
        </div>

        <button
          type="button"
          onClick={async () => {
            await publishSiteSettings({ ...siteSettings, deliveryZones: zones });
            showSaved('ডেলিভারি জোন সেটিংস পাবলিশ হয়েছে।');
          }}
          className="px-5 py-2.5 rounded-xl bg-rose-700 text-white text-xs font-semibold"
        >
          ডেলিভারি চার্জ সেভ করুন
        </button>
      </div>
    );
  }

  // STEADFAST COURIER VIEW
  if (mode === 'steadfast') {
    const resolvedWebhook = resolveApiUrl('/api/webhooks/steadfast');
    const webhookUrl = /^https?:\/\//i.test(resolvedWebhook)
      ? resolvedWebhook
      : `${window.location.origin}${resolvedWebhook}`;

    return (
      <div className="space-y-6">
        <div>
          <h1 className="text-xl font-bold">Steadfast Courier ইন্টিগ্রেশন (Packzy API v1)</h1>
          <p className="text-xs text-neutral-500">
            সরাসরি portal.packzy.com/api/v1 ব্যবহার করে কনসাইনমেন্ট তৈরি, ব্যালেন্স ও ট্র্যাকিং
          </p>
        </div>

        {savedNotice && (
          <div className="p-3 rounded-xl bg-emerald-50 text-emerald-700 text-xs">{savedNotice}</div>
        )}
        {sfError && (
          <div className="p-3 rounded-xl bg-rose-50 text-rose-700 text-xs">{sfError}</div>
        )}

        <div className="p-5 rounded-xl bg-white dark:bg-[#1b1518] border border-neutral-200 dark:border-neutral-800 space-y-4 text-xs">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <p className="font-semibold text-sm">API ক্রেডেনশিয়ালস (সার্ভার এনক্রিপ্টেড)</p>
              <p className="text-neutral-500">
                বর্তমান অবস্থা:{' '}
                {sfStatus?.configured
                  ? `কনফিগার্ড (${sfStatus.apiKeyMasked})`
                  : 'এখনো কনফিগার করা হয়নি'}
              </p>
            </div>
            <button
              type="button"
              onClick={async () => {
                setSfError(null);
                try {
                  const token = await getToken();
                  if (!token) return;
                  const resp = await callAdminApi<{ current_balance: number }>(
                    token,
                    '/api/admin/steadfast/balance'
                  );
                  setSfBalance(formatBDT(resp.current_balance));
                } catch (err) {
                  setSfError(err instanceof Error ? err.message : 'ব্যালেন্স যাচাই ব্যর্থ');
                }
              }}
              className="px-3.5 py-2 rounded-lg border border-emerald-600 text-emerald-700 dark:text-emerald-300 font-semibold inline-flex items-center gap-1.5"
            >
              <RefreshCw className="w-3.5 h-3.5" />
              <span>Steadfast ব্যালেন্স চেক করুন</span>
            </button>
          </div>

          {sfBalance && (
            <div className="p-3 rounded-lg bg-emerald-50 dark:bg-emerald-950/30 font-semibold text-emerald-800 dark:text-emerald-200">
              বর্তমান Steadfast ব্যালেন্স: {sfBalance}
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <input
              type="password"
              value={sfApiKey}
              onChange={(e) => setSfApiKey(e.target.value)}
              placeholder="Steadfast Api-Key লিখুন"
              className="px-3 py-2.5 rounded-lg border bg-neutral-50 dark:bg-neutral-900"
            />
            <input
              type="password"
              value={sfSecretKey}
              onChange={(e) => setSfSecretKey(e.target.value)}
              placeholder="Steadfast Secret-Key লিখুন"
              className="px-3 py-2.5 rounded-lg border bg-neutral-50 dark:bg-neutral-900"
            />
            <input
              type="password"
              value={sfWebhookToken}
              onChange={(e) => setSfWebhookToken(e.target.value)}
              placeholder="Webhook Bearer Token (ঐচ্ছিক)"
              className="px-3 py-2.5 rounded-lg border bg-neutral-50 dark:bg-neutral-900"
            />
            <label className="flex items-center gap-2 px-3">
              <input
                type="checkbox"
                checked={sfEnabled}
                onChange={(e) => setSfEnabled(e.target.checked)}
              />
              <span>Steadfast ইন্টিগ্রেশন চালু রাখুন</span>
            </label>
          </div>

          <div className="p-3 rounded-lg bg-neutral-50 dark:bg-neutral-900 border text-[11px] space-y-1">
            <p className="font-semibold">Steadfast Webhook Callback URL:</p>
            <p className="font-mono-num break-all select-all">{webhookUrl}</p>
          </div>

          <button
            type="button"
            disabled={!isManager}
            onClick={async () => {
              setSfError(null);
              try {
                const token = await getToken();
                if (!token) return;
                await callAdminApi(token, '/api/admin/integrations/save', 'POST', {
                  steadfastApiKey: sfApiKey,
                  steadfastSecretKey: sfSecretKey,
                  steadfastWebhookToken: sfWebhookToken,
                  steadfastEnabled: sfEnabled,
                });
                setSfApiKey('');
                setSfSecretKey('');
                await loadServerStatus();
                showSaved('Steadfast API ক্রেডেনশিয়ালস সুরক্ষিতভাবে সংরক্ষিত হয়েছে।');
              } catch (err) {
                setSfError(err instanceof Error ? err.message : 'সেভ ব্যর্থ হয়েছে');
              }
            }}
            className="px-5 py-2.5 rounded-xl bg-rose-700 text-white font-semibold"
          >
            ক্রেডেনশিয়ালস সেভ করুন
          </button>
        </div>

        {/* Webhook Events */}
        <div className="bg-white dark:bg-[#1b1518] border border-neutral-200 dark:border-neutral-800 rounded-xl p-5 space-y-3 text-xs">
          <h2 className="text-sm font-bold">সাম্প্রতিক Steadfast Webhook ইভেন্ট ({sfWebhooks.length})</h2>
          {sfWebhooks.length === 0 ? (
            <p className="text-neutral-500">এখনো কোনো Webhook আপডেট আসেনি।</p>
          ) : (
            <div className="divide-y divide-neutral-100 dark:divide-neutral-800">
              {sfWebhooks.slice(0, 15).map((ev) => (
                <div key={ev.id} className="py-2.5 flex justify-between gap-4">
                  <div>
                    <span className="font-mono-num font-semibold">
                      ইনভয়েস: {ev.invoice} · CID: {ev.consignmentId}
                    </span>
                    <p className="text-neutral-500">
                      স্ট্যাটাস: {ev.status} · {ev.trackingMessage}
                    </p>
                  </div>
                  <span className="text-neutral-400">{new Date(ev.receivedAt).toLocaleString('bn-BD')}</span>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    );
  }

  // PROMOTIONS VIEW
  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-xl font-bold">ডিসকাউন্ট কুপন ও ফ্ল্যাশ সেল</h1>
        <p className="text-xs text-neutral-500">
          প্রোমোশনাল কুপন কোড তৈরি ও পরিচালনা করুন
        </p>
      </div>

      <form
        onSubmit={async (e) => {
          e.preventDefault();
          if (!promoTitle.trim() || !promoCode.trim()) return;
          const code = promoCode.trim().toUpperCase();
          const discLabel =
            promoType === 'percentage' ? `${promoValue}%` : formatBDT(Number(promoValue));
          await setDoc(doc(db, 'promotions', `promo_${code.toLowerCase()}`), {
            title: promoTitle.trim(),
            code,
            discountType: promoType,
            discountValue: Number(promoValue),
            minOrderAmount: Number(promoMinOrder),
            isFlashSale: promoFlash,
            isActive: true,
            createdAt: serverTimestamp(),
          });
          if (sendOfferPush && (siteSettings.notificationsConfig?.webPush?.notifyOnOffers ?? true)) {
            const token = await getToken();
            if (token) {
              const res = await sendBroadcastWebPush({
                token,
                title: `নতুন অফার: ${promoTitle.trim()} (${discLabel} ছাড়!)`,
                body: `কোড "${code}" ব্যবহার করে পাচ্ছেন ${discLabel} ছাড়${
                  promoMinOrder > 0 ? ` (ন্যূনতম অর্ডার ${formatBDT(promoMinOrder)})` : ''
                }। সীমিত সময়ের অফার!`,
                url: '/#offers',
                category: 'offer',
              });
              showSaved(`অফার সেভ হয়েছে! (${res.sentCount ?? 0} টি ডিভাইসে পুশ পাঠানো হয়েছে)`);
            }
          } else {
            showSaved('নতুন অফার সফলভাবে তৈরি হয়েছে।');
          }
          setPromoTitle('');
          setPromoCode('');
        }}
        className="p-5 rounded-xl bg-white dark:bg-[#1e1318] border border-neutral-200 dark:border-neutral-800 space-y-3 text-xs"
      >
        <div className="grid grid-cols-1 sm:grid-cols-6 gap-3 items-end">
        <div className="sm:col-span-2">
          <label className="block font-medium mb-1">ক্যাম্পেইনের নাম *</label>
          <input
            type="text"
            required
            value={promoTitle}
            onChange={(e) => setPromoTitle(e.target.value)}
            placeholder="যেমন: শীতকালীন ছাড়"
            className="w-full px-3 py-2 rounded-lg border bg-neutral-50 dark:bg-neutral-900"
          />
        </div>
        <div>
          <label className="block font-medium mb-1">কুপন কোড *</label>
          <input
            type="text"
            required
            value={promoCode}
            onChange={(e) => setPromoCode(e.target.value)}
            placeholder="WINTER15"
            className="w-full px-3 py-2 rounded-lg border bg-neutral-50 dark:bg-neutral-900 uppercase"
          />
        </div>
        <div>
          <label className="block font-medium mb-1">ধরণ ও পরিমাণ</label>
          <div className="flex gap-1">
            <select
              value={promoType}
              onChange={(e) => setPromoType(e.target.value as 'percentage' | 'fixed')}
              className="px-2 py-2 rounded-lg border bg-neutral-50 dark:bg-neutral-900"
            >
              <option value="percentage">%</option>
              <option value="fixed">৳</option>
            </select>
            <input
              type="number"
              value={promoValue}
              onChange={(e) => setPromoValue(Number(e.target.value))}
              className="w-full px-2 py-2 rounded-lg border bg-neutral-50 dark:bg-neutral-900 tabular-nums"
            />
          </div>
        </div>
        <div>
          <label className="block font-medium mb-1">ন্যূনতম অর্ডার (৳)</label>
          <input
            type="number"
            value={promoMinOrder}
            onChange={(e) => setPromoMinOrder(Number(e.target.value))}
            className="w-full px-3 py-2 rounded-lg border bg-neutral-50 dark:bg-neutral-900 tabular-nums"
          />
        </div>
        <button
          type="submit"
          className="px-4 py-2 rounded-lg bg-[#8e1344] text-white font-semibold"
        >
          তৈরি করুন
        </button>
        </div>
        <label className="flex items-center gap-2 pt-1 text-xs text-neutral-700 dark:text-neutral-300 cursor-pointer">
          <input
            type="checkbox"
            checked={sendOfferPush}
            onChange={(e) => setSendOfferPush(e.target.checked)}
            className="accent-[#8e1344]"
          />
          <span>অফার তৈরি হওয়ার সাথে সাথে সকল ভিজিটরের ফোনে/ডেস্কটপে অটো পুশ নোটিফিকেশন পাঠান</span>
        </label>
      </form>
      {savedNotice && (
        <div className="p-3 rounded-xl bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-300 text-xs">
          {savedNotice}
        </div>
      )}

      <div className="bg-white dark:bg-[#1b1518] border border-neutral-200 dark:border-neutral-800 rounded-xl divide-y divide-neutral-100 dark:divide-neutral-800 text-xs">
        {promotions.map((p) => (
          <div key={p.id} className="p-4 flex items-center justify-between gap-4">
            <div>
              <p className="font-bold text-sm">
                {p.title} · <span className="font-mono-num text-rose-700">{p.code}</span>
              </p>
              <p className="text-neutral-500">
                ছাড়: {p.discountType === 'percentage' ? `${p.discountValue}%` : formatBDT(p.discountValue)} · ন্যূনতম অর্ডার:{' '}
                {formatBDT(p.minOrderAmount || 0)}
              </p>
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() =>
                  setDoc(doc(db, 'promotions', p.id), { ...p, isActive: !p.isActive }, { merge: true })
                }
                className={`px-3 py-1 rounded-lg border ${
                  p.isActive ? 'border-emerald-400 text-emerald-700' : 'text-neutral-400'
                }`}
              >
                {p.isActive ? 'সক্রিয়' : 'বন্ধ'}
              </button>
              <button
                type="button"
                onClick={() => deleteDoc(doc(db, 'promotions', p.id))}
                className="p-1.5 text-rose-600"
              >
                <Trash2 className="w-4 h-4" />
              </button>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
