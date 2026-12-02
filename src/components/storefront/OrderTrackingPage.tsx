import React, { useEffect, useState } from 'react';
import { CheckCircle2, Package, Search, Truck } from 'lucide-react';
import { doc, getDoc } from 'firebase/firestore';
import { db } from '../../lib/firebase';
import { OrderStatus, OrderTracking } from '../../types/ecommerce';
import { ORDER_STATUS_META, formatBDT, formatFirestoreDate } from '../../utils/formatters';

interface OrderTrackingPageProps {
  initialOrderCode?: string;
}

const TRACKING_STEPS: { status: OrderStatus; label: string }[] = [
  { status: 'new', label: 'অর্ডার গৃহীত' },
  { status: 'confirmed', label: 'কনফার্মড' },
  { status: 'processing', label: 'প্যাকিং চলছে' },
  { status: 'ready_to_ship', label: 'শিপমেন্টের জন্য প্রস্তুত' },
  { status: 'shipped', label: 'কুরিয়ারে প্রেরিত' },
  { status: 'delivered', label: 'ডেলিভারি সম্পন্ন' },
];

export function OrderTrackingPage({ initialOrderCode = '' }: OrderTrackingPageProps) {
  const [orderId, setOrderId] = useState(initialOrderCode);
  const [phoneLast4, setPhoneLast4] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<OrderTracking | null>(null);

  useEffect(() => {
    if (initialOrderCode) setOrderId(initialOrderCode);
  }, [initialOrderCode]);

  const handleTrack = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setResult(null);

    const cleanId = orderId.trim();
    if (!/^[a-zA-Z0-9_-]{3,128}$/.test(cleanId)) {
      setError('সঠিক অর্ডার আইডি লিখুন (যেমন: NM-...)।');
      return;
    }

    setLoading(true);
    try {
      const snap = await getDoc(doc(db, 'order_tracking', cleanId));
      if (!snap.exists()) {
        setError('এই অর্ডার আইডির কোনো তথ্য পাওয়া যায়নি।');
        return;
      }
      const data = snap.data() as OrderTracking;
      if (phoneLast4.trim() && data.phoneLast4 !== phoneLast4.trim()) {
        setError('অর্ডার আইডি এবং মোবাইল নম্বরের শেষ ৪ সংখ্যা মেলেনি।');
        return;
      }
      setResult(data);
    } catch {
      setError('অর্ডার তথ্য যাচাই করতে সমস্যা হয়েছে।');
    } finally {
      setLoading(false);
    }
  };

  const activeStepIndex = result
    ? TRACKING_STEPS.findIndex((s) => s.status === result.status)
    : -1;

  return (
    <div className="max-w-3xl mx-auto px-4 sm:px-6 py-10 space-y-8">
      <div className="text-center space-y-2">
        <h1 className="text-2xl sm:text-3xl font-bold text-neutral-900 dark:text-neutral-50">
          আপনার অর্ডার ট্র্যাক করুন
        </h1>
        <p className="text-sm text-neutral-600 dark:text-neutral-400">
          অর্ডার আইডি এবং আপনার মোবাইল নম্বরের শেষ ৪ সংখ্যা দিয়ে বর্তমান অবস্থা দেখুন।
        </p>
      </div>

      <form
        onSubmit={handleTrack}
        className="p-6 rounded-2xl bg-white dark:bg-[#1e1318] border border-neutral-200 dark:border-neutral-800 space-y-4"
      >
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div className="space-y-1.5">
            <label className="block text-sm font-medium">অর্ডার আইডি *</label>
            <input
              type="text"
              required
              value={orderId}
              onChange={(e) => setOrderId(e.target.value)}
              placeholder="NM-..."
              className="w-full px-4 py-3 text-sm rounded-xl border border-neutral-300 dark:border-neutral-700 bg-neutral-50 dark:bg-neutral-900 font-mono-num"
            />
          </div>
          <div className="space-y-1.5">
            <label className="block text-sm font-medium">মোবাইল নম্বরের শেষ ৪ সংখ্যা</label>
            <input
              type="text"
              maxLength={4}
              value={phoneLast4}
              onChange={(e) => setPhoneLast4(e.target.value.replace(/\D/g, ''))}
              placeholder="যেমন: 6376"
              className="w-full px-4 py-3 text-sm rounded-xl border border-neutral-300 dark:border-neutral-700 bg-neutral-50 dark:bg-neutral-900 font-mono-num"
            />
          </div>
        </div>
        <button
          type="submit"
          disabled={loading}
          style={{
            backgroundColor: 'var(--brand-button)',
            color: 'var(--brand-button-text)',
          }}
          className="w-full py-3 rounded-xl text-sm font-semibold inline-flex items-center justify-center gap-2"
        >
          <Search className="w-4 h-4" />
          <span>{loading ? 'খোঁজা হচ্ছে...' : 'অর্ডার অবস্থা দেখুন'}</span>
        </button>
      </form>

      {error && (
        <div className="p-4 rounded-xl bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-800 text-sm text-rose-700 dark:text-rose-200">
          {error}
        </div>
      )}

      {result && (
        <div className="p-6 rounded-2xl bg-white dark:bg-[#1e1318] border border-neutral-200 dark:border-neutral-800 space-y-6">
          <div className="flex flex-wrap items-center justify-between gap-4 pb-4 border-b border-neutral-200 dark:border-neutral-800">
            <div>
              <p className="text-xs text-neutral-500">অর্ডার নম্বর</p>
              <p className="text-lg font-bold font-mono-num">{result.orderNumber}</p>
            </div>
            <div className="text-right">
              <span
                className={`inline-block px-3 py-1 rounded-lg border text-xs font-semibold ${
                  ORDER_STATUS_META[result.status]?.colorClass || ''
                }`}
              >
                {ORDER_STATUS_META[result.status]?.label || result.status}
              </span>
            </div>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 text-sm tabular-nums">
            <div>
              <p className="text-xs text-neutral-500">মোট পণ্য</p>
              <p className="font-semibold">{result.itemCount} টি</p>
            </div>
            <div>
              <p className="text-xs text-neutral-500">মোট বিল</p>
              <p className="font-semibold">{formatBDT(result.totalAmount)}</p>
            </div>
            <div>
              <p className="text-xs text-neutral-500">কুরিয়ার</p>
              <p className="font-semibold">{result.courierName || 'নির্ধারিত হচ্ছে'}</p>
            </div>
            <div>
              <p className="text-xs text-neutral-500">কনসাইনমেন্ট / আপডেট</p>
              <p className="font-semibold font-mono-num">
                {result.consignmentId || formatFirestoreDate(result.updatedAt)}
              </p>
            </div>
          </div>

          {result.status !== 'cancelled' && result.status !== 'returned' ? (
            <div className="space-y-3 pt-2">
              {TRACKING_STEPS.map((step, idx) => {
                const done = activeStepIndex >= idx;
                return (
                  <div key={step.status} className="flex items-center gap-3">
                    {done ? (
                      <CheckCircle2 className="w-5 h-5 text-emerald-600 shrink-0" />
                    ) : (
                      <Package className="w-5 h-5 text-neutral-300 dark:text-neutral-700 shrink-0" />
                    )}
                    <span
                      className={`text-sm ${
                        done
                          ? 'font-semibold text-neutral-900 dark:text-neutral-100'
                          : 'text-neutral-400'
                      }`}
                    >
                      {step.label}
                    </span>
                  </div>
                );
              })}
            </div>
          ) : (
            <div className="p-4 rounded-xl bg-neutral-50 dark:bg-neutral-900 flex items-center gap-3 text-sm">
              <Truck className="w-5 h-5 text-[var(--brand-primary)] dark:text-[#e3b56c]" />
              <span>অর্ডারটির বর্তমান অবস্থা: {ORDER_STATUS_META[result.status]?.label}</span>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
