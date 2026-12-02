import React, { useEffect, useMemo, useState } from 'react';
import {
  CheckCircle2,
  CreditCard,
  MapPin,
  Phone,
  Printer,
  ShieldCheck,
  Tag,
  Truck,
  User,
} from 'lucide-react';
import { doc, serverTimestamp, setDoc, writeBatch } from 'firebase/firestore';
import { useAuth } from '../../context/AuthContext';
import { useStore } from '../../context/StoreContext';
import {
  BANGLADESH_LOCATIONS,
  normalizeBdPhone,
  resolveDeliveryZone,
  toLocalBdPhone,
} from '../../data/bangladeshLocations';
import { linkOrderToPushDevice } from '../../hooks/usePushNotifications';
import { db } from '../../lib/firebase';
import { Order, OrderItem, OrderTracking } from '../../types/ecommerce';
import { OperationType, handleFirestoreError } from '../../utils/firestoreErrors';
import { formatBDT } from '../../utils/formatters';
import { SafeImage } from './SafeImage';

interface CheckoutPageProps {
  onNavigate: (path: string) => void;
}

export function CheckoutPage({ onNavigate }: CheckoutPageProps) {
  const { cart, siteSettings, promotions, clearCart, trackMarketingEvent } = useStore();
  const { user, customerProfile, registerWithPhone } = useAuth();

  const [customerName, setCustomerName] = useState('');
  const [customerPhone, setCustomerPhone] = useState('');
  const [division, setDivision] = useState('ঢাকা');
  const [district, setDistrict] = useState('ঢাকা');
  const [upazila, setUpazila] = useState('ঢাকা উত্তর সিটি কর্পোরেশন');
  const [area, setArea] = useState('বসুন্ধরা আবাসিক এলাকা (ব্লক A–M)');
  const [postcode, setPostcode] = useState('');
  const [addressDetails, setAddressDetails] = useState('');
  const [deliveryNote, setDeliveryNote] = useState('');
  const [couponInput, setCouponInput] = useState('');
  const [appliedCoupon, setAppliedCoupon] = useState<{ code: string; discount: number } | null>(null);
  const [couponMessage, setCouponMessage] = useState('');

  // Optional inline account creation
  const [saveAsAccount, setSaveAsAccount] = useState(false);
  const [accountPin, setAccountPin] = useState('');
  const [prefilledProfileId, setPrefilledProfileId] = useState<string | null>(null);

  const enabledPayments = useMemo(
    () => (siteSettings.paymentMethods || []).filter((m) => m.enabled),
    [siteSettings.paymentMethods]
  );
  const [selectedPaymentId, setSelectedPaymentId] = useState<string>(
    () => enabledPayments[0]?.id || 'cod'
  );
  const [transactionId, setTransactionId] = useState('');

  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [confirmedOrder, setConfirmedOrder] = useState<Order | null>(null);
  const [abandonedLogged, setAbandonedLogged] = useState(false);

  // Auto-fill from logged-in customer profile (optional feature)
  useEffect(() => {
    if (!customerProfile || prefilledProfileId === customerProfile.id) return;
    if (customerProfile.name) setCustomerName(customerProfile.name);
    if (customerProfile.phone) setCustomerPhone(toLocalBdPhone(customerProfile.phone));
    if (customerProfile.division) setDivision(customerProfile.division);
    if (customerProfile.district) setDistrict(customerProfile.district);
    if (customerProfile.upazila) setUpazila(customerProfile.upazila);
    if (customerProfile.area) setArea(customerProfile.area);
    if (customerProfile.postcode) setPostcode(customerProfile.postcode);
    if (customerProfile.addressDetails) setAddressDetails(customerProfile.addressDetails);
    setPrefilledProfileId(customerProfile.id);
  }, [customerProfile, prefilledProfileId]);

  const selectedDivisionObj = useMemo(
    () => BANGLADESH_LOCATIONS.find((d) => d.name === division) || BANGLADESH_LOCATIONS[0],
    [division]
  );
  const selectedDistrictObj = useMemo(
    () =>
      selectedDivisionObj.districts.find((d) => d.name === district) ||
      selectedDivisionObj.districts[0],
    [selectedDivisionObj, district]
  );
  const selectedUpazilaObj = useMemo(
    () =>
      selectedDistrictObj.upazilas.find((u) => u.name === upazila) ||
      selectedDistrictObj.upazilas[0],
    [selectedDistrictObj, upazila]
  );

  const handleDivisionChange = (nextDiv: string) => {
    setDivision(nextDiv);
    const divObj = BANGLADESH_LOCATIONS.find((d) => d.name === nextDiv);
    const firstDist = divObj?.districts[0];
    const firstUp = firstDist?.upazilas[0];
    setDistrict(firstDist?.name || '');
    setUpazila(firstUp?.name || '');
    setArea(firstUp?.areas[0] || '');
  };

  const handleDistrictChange = (nextDist: string) => {
    setDistrict(nextDist);
    const distObj = selectedDivisionObj.districts.find((d) => d.name === nextDist);
    const firstUp = distObj?.upazilas[0];
    setUpazila(firstUp?.name || '');
    setArea(firstUp?.areas[0] || '');
  };

  const handleUpazilaChange = (nextUp: string) => {
    setUpazila(nextUp);
    const upObj = selectedDistrictObj.upazilas.find((u) => u.name === nextUp);
    setArea(upObj?.areas[0] || '');
  };

  const subtotal = cart.reduce((sum, item) => sum + item.price * item.quantity, 0);
  const matchedZone = useMemo(
    () => resolveDeliveryZone(siteSettings.deliveryZones, district, area),
    [siteSettings.deliveryZones, district, area]
  );
  const deliveryCharge = cart.length > 0 ? matchedZone.charge : 0;
  const discountAmount = appliedCoupon?.discount || 0;
  const totalAmount = Math.max(0, subtotal + deliveryCharge - discountAmount);

  const activePayment = enabledPayments.find((p) => p.id === selectedPaymentId) || enabledPayments[0];

  // Record abandoned cart snapshot if enabled and valid BD phone typed
  useEffect(() => {
    if (
      !siteSettings.analytics.abandonedCartTrackingEnabled ||
      abandonedLogged ||
      cart.length === 0 ||
      confirmedOrder
    ) {
      return;
    }
    const localPhone = toLocalBdPhone(customerPhone);
    if (/^01[3-9][0-9]{8}$/.test(localPhone)) {
      const timer = setTimeout(async () => {
        try {
          await setDoc(doc(db, 'abandoned_carts', `ac_${localPhone}_${Date.now()}`), {
            customerName: customerName.trim().slice(0, 120) || 'অতিথি ক্রেতা',
            customerPhone: normalizeBdPhone(localPhone),
            itemsCount: cart.reduce((s, i) => s + i.quantity, 0),
            subtotal,
            recovered: false,
            createdAt: serverTimestamp(),
          });
          setAbandonedLogged(true);
        } catch {
          // ignore silent tracking errors
        }
      }, 4500);
      return () => clearTimeout(timer);
    }
  }, [
    customerPhone,
    customerName,
    cart,
    subtotal,
    siteSettings.analytics.abandonedCartTrackingEnabled,
    abandonedLogged,
    confirmedOrder,
  ]);

  const handleApplyCoupon = () => {
    setCouponMessage('');
    const code = couponInput.trim().toUpperCase();
    if (!code) return;
    const found = promotions.find((p) => p.isActive && p.code.toUpperCase() === code);
    if (!found) {
      setCouponMessage('দুঃখিত, এই কুপন কোডটি সঠিক নয় বা মেয়াদ শেষ হয়েছে।');
      return;
    }
    if (found.minOrderAmount && subtotal < found.minOrderAmount) {
      setCouponMessage(`এই কুপনটি ব্যবহার করতে কমপক্ষে ${formatBDT(found.minOrderAmount)} টাকার অর্ডার করতে হবে।`);
      return;
    }
    const calcDiscount =
      found.discountType === 'percentage'
        ? Math.round((subtotal * found.discountValue) / 100)
        : found.discountValue;
    setAppliedCoupon({ code: found.code, discount: Math.min(calcDiscount, subtotal) });
    setCouponMessage(`কুপন "${found.code}" সফলভাবে প্রয়োগ হয়েছে!`);
  };

  const handleSubmitOrder = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);

    if (cart.length === 0) {
      setErrorMsg('আপনার শপিং ব্যাগ খালি। অনুগ্রহ করে আগে পণ্য যোগ করুন।');
      return;
    }

    const cleanLocalPhone = toLocalBdPhone(customerPhone);
    if (!/^01[3-9][0-9]{8}$/.test(cleanLocalPhone)) {
      setErrorMsg('সঠিক ১১ সংখ্যার বাংলাদেশি মোবাইল নম্বর দিন (যেমন: 01893536376)।');
      return;
    }

    if (customerName.trim().length < 2) {
      setErrorMsg('অনুগ্রহ করে আপনার সম্পূর্ণ নাম লিখুন।');
      return;
    }

    if (addressDetails.trim().length < 5) {
      setErrorMsg('অনুগ্রহ করে বাসা নম্বর, রোড বা এলাকার বিস্তারিত ঠিকানা লিখুন।');
      return;
    }

    if (activePayment?.requireTransactionId && transactionId.trim().length < 4) {
      setErrorMsg(`${activePayment.name}-এর ট্রানজেকশন আইডি (TrxID) লিখুন।`);
      return;
    }

    if (!customerProfile && saveAsAccount && accountPin.trim().length < 4) {
      setErrorMsg('অ্যাকাউন্ট সেভ করতে কমপক্ষে ৪ অক্ষরের পাসওয়ার্ড বা পিন দিন।');
      return;
    }

    setSubmitting(true);
    const orderId = `NM-${Date.now().toString(36).toUpperCase()}-${Math.floor(100 + Math.random() * 900)}`;
    const normalizedPhone = normalizeBdPhone(cleanLocalPhone);
    const orderItems: OrderItem[] = cart.map((c) => ({
      productId: c.productId,
      sku: c.sku,
      name: c.name,
      image: c.image,
      unitPrice: c.price,
      quantity: c.quantity,
      ...(c.variationId ? { variationId: c.variationId } : {}),
      ...(c.variationLabel ? { variationLabel: c.variationLabel } : {}),
    }));

    const orderPayload: Record<string, unknown> = {
      orderNumber: orderId,
      customerName: customerName.trim().slice(0, 120),
      customerPhone: normalizedPhone,
      ...(user && user.emailVerified ? { customerUid: user.uid } : {}),
      division,
      district,
      upazila,
      area,
      ...(postcode.trim() ? { postcode: postcode.trim().slice(0, 20) } : {}),
      addressDetails: addressDetails.trim().slice(0, 400),
      ...(deliveryNote.trim() ? { deliveryNote: deliveryNote.trim().slice(0, 300) } : {}),
      deliveryZone: matchedZone.name,
      items: orderItems,
      subtotal,
      deliveryCharge,
      discountAmount,
      totalAmount,
      ...(appliedCoupon ? { couponCode: appliedCoupon.code } : {}),
      paymentMethod: activePayment?.name || 'ক্যাশ অন ডেলিভারি',
      ...(transactionId.trim() ? { transactionId: transactionId.trim().slice(0, 80) } : {}),
      paymentStatus: 'pending',
      status: 'new',
      stockDeducted: false,
      activityLog: [
        {
          status: 'new',
          note: 'ক্রেতা ওয়েবসাইট থেকে নতুন অর্ডার করেছেন',
          actor: customerProfile ? `Customer (${customerProfile.authMode})` : 'Guest Customer',
          timestamp: new Date().toISOString(),
        },
      ],
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    };

    const trackingPayload: OrderTracking = {
      orderNumber: orderId,
      phoneLast4: cleanLocalPhone.slice(-4),
      status: 'new',
      paymentStatus: 'pending',
      itemCount: orderItems.reduce((s, i) => s + i.quantity, 0),
      totalAmount,
      updatedAt: serverTimestamp(),
    };

    try {
      const batch = writeBatch(db);
      batch.set(doc(db, 'orders', orderId), orderPayload);
      batch.set(doc(db, 'order_tracking', orderId), trackingPayload);
      await batch.commit();

      void linkOrderToPushDevice({
        orderNumber: orderId,
        phone: normalizedPhone,
        customerName: customerName.trim(),
        totalAmount,
        sendConfirmation: siteSettings.notificationsConfig?.webPush?.notifyOnOrderConfirmation ?? true,
      });

      if (!customerProfile && saveAsAccount && accountPin.trim().length >= 4) {
        try {
          await registerWithPhone({
            name: customerName.trim(),
            phone: cleanLocalPhone,
            division,
            district,
            upazila,
            area,
            postcode: postcode.trim(),
            addressDetails: addressDetails.trim(),
            password: accountPin.trim(),
          });
        } catch {
          // Non-blocking: order already succeeded even if phone already registered
        }
      }

      trackMarketingEvent('Purchase', {
        value: totalAmount,
        currency: 'BDT',
        num_items: trackingPayload.itemCount,
      });

      setConfirmedOrder({
        ...(orderPayload as unknown as Order),
        id: orderId,
      });
      clearCart();
    } catch (err) {
      setErrorMsg('অর্ডার সম্পন্ন করতে সমস্যা হয়েছে। অনুগ্রহ করে আবার চেষ্টা করুন।');
      handleFirestoreError(err, OperationType.WRITE, `orders/${orderId}`);
    } finally {
      setSubmitting(false);
    }
  };

  if (confirmedOrder) {
    return (
      <div className="max-w-2xl mx-auto px-4 py-12">
        <div className="bg-white dark:bg-[#1e1318] border border-emerald-200 dark:border-emerald-900 rounded-2xl p-6 sm:p-8 space-y-6">
          <div className="text-center space-y-2">
            <CheckCircle2 className="w-14 h-14 text-emerald-600 mx-auto" />
            <h1 className="text-2xl font-bold text-neutral-900 dark:text-neutral-50">
              জাযাকাল্লাহু খাইরান! আপনার অর্ডার সফল হয়েছে
            </h1>
            <p className="text-sm text-neutral-600 dark:text-neutral-400">
              শীঘ্রই আমাদের প্রতিনিধি আপনার মোবাইলে কল করে অর্ডারটি কনফার্ম করবেন।
            </p>
          </div>

          <div className="p-4 rounded-xl bg-neutral-50 dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-800 space-y-2 text-sm">
            <div className="flex justify-between">
              <span className="text-neutral-500">অর্ডার আইডি:</span>
              <span className="font-mono-num font-bold text-neutral-900 dark:text-neutral-100">
                {confirmedOrder.orderNumber}
              </span>
            </div>
            <div className="flex justify-between">
              <span className="text-neutral-500">নাম ও মোবাইল:</span>
              <span className="font-medium tabular-nums">
                {confirmedOrder.customerName} ({confirmedOrder.customerPhone})
              </span>
            </div>
            <div className="flex justify-between">
              <span className="text-neutral-500">ঠিকানা:</span>
              <span className="text-right max-w-xs">
                {confirmedOrder.addressDetails}, {confirmedOrder.area}, {confirmedOrder.district}
              </span>
            </div>
            <div className="flex justify-between">
              <span className="text-neutral-500">মোট পরিশোধযোগ্য:</span>
              <span className="font-bold text-[var(--brand-primary)] dark:text-[#e3b56c] tabular-nums">
                {formatBDT(confirmedOrder.totalAmount)}
              </span>
            </div>
          </div>

          <div className="flex flex-wrap gap-3 justify-center no-print">
            <button
              type="button"
              onClick={() => window.print()}
              className="px-4 py-2.5 rounded-xl border border-neutral-300 dark:border-neutral-700 text-sm font-medium inline-flex items-center gap-2"
            >
              <Printer className="w-4 h-4" />
              <span>রশিদ প্রিন্ট করুন</span>
            </button>
            <button
              type="button"
              onClick={() => onNavigate(`/track?order=${confirmedOrder.orderNumber}`)}
              style={{
                backgroundColor: 'var(--brand-button)',
                color: 'var(--brand-button-text)',
              }}
              className="px-5 py-2.5 rounded-xl text-sm font-semibold"
            >
              অর্ডার ট্র্যাক করুন
            </button>
            <button
              type="button"
              onClick={() => onNavigate('/')}
              className="px-4 py-2.5 rounded-xl text-sm text-neutral-600 dark:text-neutral-300 hover:underline"
            >
              শপিং চালিয়ে যান
            </button>
          </div>
        </div>
      </div>
    );
  }

  if (cart.length === 0) {
    return (
      <div className="max-w-xl mx-auto px-4 py-20 text-center space-y-4">
        <h1 className="text-2xl font-bold text-neutral-900 dark:text-neutral-100">
          আপনার ব্যাগে কোনো পণ্য নেই
        </h1>
        <p className="text-sm text-neutral-500">
          অর্ডার করতে প্রথমে কালেকশন থেকে আপনার পছন্দের থ্রি-পিস ব্যাগে যোগ করুন।
        </p>
        <button
          type="button"
          onClick={() => onNavigate('/')}
          style={{
            backgroundColor: 'var(--brand-button)',
            color: 'var(--brand-button-text)',
          }}
          className="px-6 py-3 rounded-xl text-sm font-semibold"
        >
          কালেকশন দেখুন
        </button>
      </div>
    );
  }

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 py-8">
      <div className="mb-6 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl sm:text-3xl font-bold text-neutral-900 dark:text-neutral-50">
            সহজ অর্ডার ও চেকআউট {customerProfile ? '' : '(লগইন ছাড়াই)'}
          </h1>
          <p className="text-sm text-neutral-600 dark:text-neutral-400 mt-1">
            {customerProfile
              ? `স্বাগতম, ${customerProfile.name} — আপনার অ্যাকাউন্টের নাম ও ঠিকানা অটো-ফিল করা হয়েছে।`
              : 'কোনো অ্যাকাউন্ট তৈরি করতে হবে না — নিচের সহজ ৩টি ধাপে অর্ডার সম্পন্ন করুন অথবা চাইলে লগইন করুন।'}
          </p>
        </div>
        {!customerProfile && (
          <button
            type="button"
            onClick={() => onNavigate('/login')}
            className="px-4 py-2 rounded-xl border border-neutral-300 dark:border-neutral-700 text-xs font-semibold hover:bg-neutral-100 dark:hover:bg-neutral-800"
          >
            লগইন / অ্যাকাউন্ট তৈরি করুন (ঐচ্ছিক)
          </button>
        )}
      </div>

      {errorMsg && (
        <div className="mb-6 p-4 rounded-xl bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-800 text-sm text-rose-800 dark:text-rose-200">
          {errorMsg}
        </div>
      )}

      <form onSubmit={handleSubmitOrder} className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
        {/* Left: Customer Address & Payment */}
        <div className="lg:col-span-7 space-y-6">
          {/* Step 1: Contact */}
          <div className="p-6 rounded-2xl bg-white dark:bg-[#1e1318] border border-neutral-200/80 dark:border-neutral-800 space-y-4">
            <h2 className="text-lg font-semibold text-neutral-900 dark:text-neutral-100 flex items-center gap-2">
              <User className="w-5 h-5 text-[var(--brand-primary)] dark:text-[#e3b56c]" />
              <span>১. আপনার নাম ও মোবাইল নম্বর</span>
            </h2>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="space-y-1.5">
                <label className="block text-sm font-medium">আপনার সম্পূর্ণ নাম *</label>
                <input
                  type="text"
                  required
                  value={customerName}
                  onChange={(e) => setCustomerName(e.target.value)}
                  placeholder="যেমন: তাসনিম আক্তার"
                  className="w-full px-4 py-3 text-sm rounded-xl border border-neutral-300 dark:border-neutral-700 bg-neutral-50 dark:bg-neutral-900"
                />
              </div>
              <div className="space-y-1.5">
                <label className="block text-sm font-medium flex items-center gap-1.5">
                  <Phone className="w-3.5 h-3.5" />
                  <span>মোবাইল নম্বর (+880) *</span>
                </label>
                <input
                  type="tel"
                  required
                  value={customerPhone}
                  onChange={(e) => setCustomerPhone(e.target.value)}
                  placeholder="018XXXXXXXX"
                  className="w-full px-4 py-3 text-sm rounded-xl border border-neutral-300 dark:border-neutral-700 bg-neutral-50 dark:bg-neutral-900 tabular-nums"
                />
              </div>
            </div>
          </div>

          {/* Step 2: Bangladesh Structured Address */}
          <div className="p-6 rounded-2xl bg-white dark:bg-[#1e1318] border border-neutral-200/80 dark:border-neutral-800 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="text-lg font-semibold text-neutral-900 dark:text-neutral-100 flex items-center gap-2">
                <MapPin className="w-5 h-5 text-[var(--brand-primary)] dark:text-[#e3b56c]" />
                <span>২. ডেলিভারি ঠিকানা (বাংলাদেশ)</span>
              </h2>
              <span className="text-xs font-medium text-[var(--brand-primary)] dark:text-[#e3b56c] tabular-nums">
                {matchedZone.name} · {formatBDT(matchedZone.charge)}
              </span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="space-y-1.5">
                <label className="block text-sm font-medium">বিভাগ *</label>
                <select
                  value={division}
                  onChange={(e) => handleDivisionChange(e.target.value)}
                  className="w-full px-4 py-3 text-sm rounded-xl border border-neutral-300 dark:border-neutral-700 bg-neutral-50 dark:bg-neutral-900"
                >
                  {BANGLADESH_LOCATIONS.map((div) => (
                    <option key={div.name} value={div.name}>
                      {div.name} ({div.en})
                    </option>
                  ))}
                </select>
              </div>

              <div className="space-y-1.5">
                <label className="block text-sm font-medium">জেলা *</label>
                <select
                  value={district}
                  onChange={(e) => handleDistrictChange(e.target.value)}
                  className="w-full px-4 py-3 text-sm rounded-xl border border-neutral-300 dark:border-neutral-700 bg-neutral-50 dark:bg-neutral-900"
                >
                  {selectedDivisionObj.districts.map((dist) => (
                    <option key={dist.name} value={dist.name}>
                      {dist.name} ({dist.en})
                    </option>
                  ))}
                </select>
              </div>

              <div className="space-y-1.5">
                <label className="block text-sm font-medium">সিটি / উপজেলা *</label>
                <select
                  value={upazila}
                  onChange={(e) => handleUpazilaChange(e.target.value)}
                  className="w-full px-4 py-3 text-sm rounded-xl border border-neutral-300 dark:border-neutral-700 bg-neutral-50 dark:bg-neutral-900"
                >
                  {selectedDistrictObj.upazilas.map((u) => (
                    <option key={u.name} value={u.name}>
                      {u.name}
                    </option>
                  ))}
                </select>
              </div>

              <div className="space-y-1.5">
                <label className="block text-sm font-medium">এলাকা / সাব-সিটি *</label>
                <select
                  value={area}
                  onChange={(e) => setArea(e.target.value)}
                  className="w-full px-4 py-3 text-sm rounded-xl border border-neutral-300 dark:border-neutral-700 bg-neutral-50 dark:bg-neutral-900"
                >
                  {selectedUpazilaObj.areas.map((a) => (
                    <option key={a} value={a}>
                      {a}
                    </option>
                  ))}
                  <option value="অন্যান্য এলাকা">অন্যান্য এলাকা</option>
                </select>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              <div className="sm:col-span-2 space-y-1.5">
                <label className="block text-sm font-medium">
                  বাসা / ব্লক / রোড ও বিস্তারিত ঠিকানা *
                </label>
                <input
                  type="text"
                  required
                  value={addressDetails}
                  onChange={(e) => setAddressDetails(e.target.value)}
                  placeholder="যেমন: বাসা ২৪, রোড ৫, ব্লক সি (লিফটের ৩)"
                  className="w-full px-4 py-3 text-sm rounded-xl border border-neutral-300 dark:border-neutral-700 bg-neutral-50 dark:bg-neutral-900"
                />
              </div>
              <div className="space-y-1.5">
                <label className="block text-sm font-medium">পোস্টকোড (ঐচ্ছিক)</label>
                <input
                  type="text"
                  value={postcode}
                  onChange={(e) => setPostcode(e.target.value)}
                  placeholder="যেমন: ১২২৯"
                  className="w-full px-4 py-3 text-sm rounded-xl border border-neutral-300 dark:border-neutral-700 bg-neutral-50 dark:bg-neutral-900 tabular-nums"
                />
              </div>
            </div>

            <div className="space-y-1.5">
              <label className="block text-sm font-medium">
                ডেলিভারি নির্দেশনা বা নোট (ঐচ্ছিক)
              </label>
              <input
                type="text"
                value={deliveryNote}
                onChange={(e) => setDeliveryNote(e.target.value)}
                placeholder="যেমন: বিকাল ৪টার পর ডেলিভারি দিলে সুবিধা হয়"
                className="w-full px-4 py-3 text-sm rounded-xl border border-neutral-300 dark:border-neutral-700 bg-neutral-50 dark:bg-neutral-900"
              />
            </div>
          </div>

          {/* Step 3: Payment Method */}
          <div className="p-6 rounded-2xl bg-white dark:bg-[#1e1318] border border-neutral-200/80 dark:border-neutral-800 space-y-4">
            <h2 className="text-lg font-semibold text-neutral-900 dark:text-neutral-100 flex items-center gap-2">
              <CreditCard className="w-5 h-5 text-[var(--brand-primary)] dark:text-[#e3b56c]" />
              <span>৩. পেমেন্ট পদ্ধতি নির্বাচন করুন</span>
            </h2>

            <div className="space-y-2.5">
              {enabledPayments.map((pm) => {
                const selected = pm.id === selectedPaymentId;
                return (
                  <div
                    key={pm.id}
                    onClick={() => setSelectedPaymentId(pm.id)}
                    className={`p-4 rounded-xl border cursor-pointer transition-all ${
                      selected
                        ? 'border-[var(--brand-primary)] bg-[var(--brand-surface)]/80 dark:bg-[#2a1721]'
                        : 'border-neutral-200 dark:border-neutral-700 hover:border-neutral-400'
                    }`}
                  >
                    <div className="flex items-center gap-3">
                      <input
                        type="radio"
                        name="paymentMethod"
                        checked={selected}
                        onChange={() => setSelectedPaymentId(pm.id)}
                        className="w-4 h-4 accent-[#8e1344]"
                      />
                      <span className="text-sm font-semibold text-neutral-900 dark:text-neutral-100">
                        {pm.name}
                      </span>
                    </div>
                    {selected && (
                      <div className="mt-2.5 pl-7 space-y-2 text-xs text-neutral-600 dark:text-neutral-300">
                        {pm.accountNumber && (
                          <p className="font-mono-num font-semibold text-neutral-900 dark:text-neutral-100">
                            অ্যাকাউন্ট নম্বর: {pm.accountNumber} ({pm.accountType || 'Personal'})
                          </p>
                        )}
                        <p>{pm.instructions}</p>
                        {pm.requireTransactionId && (
                          <input
                            type="text"
                            required
                            value={transactionId}
                            onChange={(e) => setTransactionId(e.target.value)}
                            placeholder="ট্রানজেকশন আইডি (TrxID) লিখুন *"
                            className="w-full px-3.5 py-2.5 text-sm rounded-lg border border-neutral-300 dark:border-neutral-700 bg-white dark:bg-neutral-900"
                          />
                        )}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </div>
        </div>

        {/* Right: Order Summary */}
        <div className="lg:col-span-5 bg-white dark:bg-[#1e1318] p-6 rounded-2xl border border-neutral-200/80 dark:border-neutral-800 space-y-5 lg:sticky lg:top-24">
          <h2 className="text-lg font-semibold text-neutral-900 dark:text-neutral-100">
            অর্ডার সামারি
          </h2>

          <div className="space-y-3 max-h-72 overflow-y-auto pr-1">
            {cart.map((item) => (
              <div
                key={`${item.productId}-${item.variationId || 'default'}`}
                className="flex items-center gap-3 pb-3 border-b border-neutral-100 dark:border-neutral-800"
              >
                <div className="w-14 h-14 rounded-lg overflow-hidden bg-stone-100 shrink-0">
                  <SafeImage src={item.image} alt={item.name} />
                </div>
                <div className="flex-1 min-w-0">
                  <p className="text-sm font-medium truncate">{item.name}</p>
                  <p className="text-xs text-neutral-500">
                    {item.variationLabel ? `${item.variationLabel} · ` : ''}পরিমাণ: {item.quantity}
                  </p>
                </div>
                <span className="text-sm font-semibold tabular-nums">
                  {formatBDT(item.price * item.quantity)}
                </span>
              </div>
            ))}
          </div>

          {/* Coupon */}
          <div className="space-y-1.5">
            <div className="flex gap-2">
              <div className="relative flex-1">
                <Tag className="w-4 h-4 text-neutral-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={couponInput}
                  onChange={(e) => setCouponInput(e.target.value)}
                  placeholder="কুপন কোড (যেমন: EID10)"
                  className="w-full pl-9 pr-3 py-2 text-sm rounded-xl border border-neutral-200 dark:border-neutral-700 bg-neutral-50 dark:bg-neutral-900"
                />
              </div>
              <button
                type="button"
                onClick={handleApplyCoupon}
                className="px-4 py-2 rounded-xl border border-neutral-300 dark:border-neutral-700 text-xs font-semibold hover:bg-neutral-100 dark:hover:bg-neutral-800"
              >
                প্রয়োগ
              </button>
            </div>
            {couponMessage && (
              <p className="text-xs text-[var(--brand-primary)] dark:text-[#e3b56c]">{couponMessage}</p>
            )}
          </div>

          <div className="space-y-2 pt-3 border-t border-neutral-200 dark:border-neutral-800 text-sm tabular-nums">
            <div className="flex justify-between text-neutral-600 dark:text-neutral-400">
              <span>পণ্যের মূল্য</span>
              <span>{formatBDT(subtotal)}</span>
            </div>
            <div className="flex justify-between text-neutral-600 dark:text-neutral-400">
              <span className="flex items-center gap-1.5">
                <Truck className="w-4 h-4" />
                <span>ডেলিভারি চার্জ ({matchedZone.name})</span>
              </span>
              <span>{formatBDT(deliveryCharge)}</span>
            </div>
            {discountAmount > 0 && (
              <div className="flex justify-between text-emerald-700 dark:text-emerald-300">
                <span>কুপন ছাড় ({appliedCoupon?.code})</span>
                <span>-{formatBDT(discountAmount)}</span>
              </div>
            )}
            <div className="flex justify-between text-base font-bold pt-2 border-t border-neutral-200 dark:border-neutral-800 text-neutral-900 dark:text-neutral-50">
              <span>সর্বমোট পরিশোধযোগ্য</span>
              <span className="text-[var(--brand-primary)] dark:text-[#e3b56c] text-xl">
                {formatBDT(totalAmount)}
              </span>
            </div>
          </div>

          {!customerProfile && (
            <div className="p-3.5 rounded-xl bg-neutral-50 dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-800 space-y-2.5 text-xs">
              <label className="flex items-start gap-2 cursor-pointer">
                <input
                  type="checkbox"
                  checked={saveAsAccount}
                  onChange={(e) => setSaveAsAccount(e.target.checked)}
                  className="mt-0.5 w-4 h-4 accent-[#8e1344]"
                />
                <span className="text-neutral-700 dark:text-neutral-300">
                  ভবিষ্যতে দ্রুত অর্ডারের জন্য এই তথ্য দিয়ে একটি ক্রেতা অ্যাকাউন্ট সেভ করুন{' '}
                  <span className="text-neutral-400">(ঐচ্ছিক)</span>
                </span>
              </label>
              {saveAsAccount && (
                <input
                  type="password"
                  required
                  minLength={4}
                  value={accountPin}
                  onChange={(e) => setAccountPin(e.target.value)}
                  placeholder="পিন বা পাসওয়ার্ড সেট করুন (কমপক্ষে ৪ অক্ষর) *"
                  className="w-full px-3 py-2 rounded-lg border border-neutral-300 dark:border-neutral-700 bg-white dark:bg-neutral-800"
                />
              )}
            </div>
          )}

          <button
            type="submit"
            disabled={submitting}
            style={{
              backgroundColor: 'var(--brand-button)',
              color: 'var(--brand-button-text)',
              borderRadius: 'var(--brand-radius)',
            }}
            className="w-full py-4 text-base font-bold transition-opacity hover:opacity-90 disabled:opacity-60"
          >
            {submitting ? 'অর্ডার সম্পন্ন হচ্ছে...' : `অর্ডার কনফার্ম করুন (${formatBDT(totalAmount)})`}
          </button>

          <p className="text-xs text-center text-neutral-500 flex items-center justify-center gap-1.5">
            <ShieldCheck className="w-4 h-4 text-emerald-600" />
            <span>সুরক্ষিত গেস্ট চেকআউট · অ্যাকাউন্ট তৈরি করা সম্পূর্ণ ঐচ্ছিক</span>
          </p>
        </div>
      </form>
    </div>
  );
}
