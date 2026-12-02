import React, { useEffect, useMemo, useState } from 'react';
import {
  LogOut,
  MapPin,
  Package,
  Phone,
  Save,
  ShoppingBag,
  UserCheck,
  UserPlus,
} from 'lucide-react';
import { collection, onSnapshot, orderBy, query, where } from 'firebase/firestore';
import { useAuth } from '../../context/AuthContext';
import { useStore } from '../../context/StoreContext';
import { BANGLADESH_LOCATIONS, toLocalBdPhone } from '../../data/bangladeshLocations';
import { db } from '../../lib/firebase';
import { Order } from '../../types/ecommerce';
import { formatBDT, formatFirestoreDate } from '../../utils/formatters';

interface LoginPageProps {
  onNavigate: (path: string) => void;
}

function OfficialGoogleIcon() {
  return (
    <svg className="w-5 h-5 shrink-0" viewBox="0 0 24 24" aria-hidden="true">
      <path
        fill="#4285F4"
        d="M23.745 12.27c0-.7-.06-1.4-.19-2.07H12v4.51h6.6c-.29 1.52-1.14 2.82-2.4 3.68v3.05h3.88c2.27-2.09 3.665-5.17 3.665-9.17Z"
      />
      <path
        fill="#34A853"
        d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.88-3.05c-1.08.72-2.45 1.16-4.05 1.16-3.12 0-5.77-2.11-6.72-4.96H1.29v3.14C3.26 21.3 7.31 24 12 24Z"
      />
      <path
        fill="#FBBC05"
        d="M5.28 14.24c-.24-.72-.38-1.49-.38-2.24s.14-1.52.38-2.24V6.62H1.29C.47 8.24 0 10.06 0 12s.47 3.76 1.29 5.38l3.99-3.14Z"
      />
      <path
        fill="#EA4335"
        d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0 7.31 0 3.26 2.7 1.29 6.62l3.99 3.14c.95-2.85 3.6-4.96 6.72-4.96Z"
      />
    </svg>
  );
}

export function LoginPage({ onNavigate }: LoginPageProps) {
  const {
    user,
    customerProfile,
    isAuthorizedAdmin,
    authError,
    loginWithGoogle,
    loginWithPhone,
    registerWithPhone,
    saveCustomerProfile,
    logout,
  } = useAuth();
  const { siteSettings, cart } = useStore();

  const [customerMode, setCustomerMode] = useState<'login' | 'register'>('login');

  // Phone Login state
  const [loginPhone, setLoginPhone] = useState('');
  const [loginPassword, setLoginPassword] = useState('');

  // Phone Register / Profile Edit state
  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [division, setDivision] = useState('ঢাকা');
  const [district, setDistrict] = useState('ঢাকা');
  const [upazila, setUpazila] = useState('ঢাকা উত্তর সিটি কর্পোরেশন');
  const [area, setArea] = useState('বসুন্ধরা আবাসিক এলাকা (ব্লক A–M)');
  const [postcode, setPostcode] = useState('');
  const [addressDetails, setAddressDetails] = useState('');
  const [regPassword, setRegPassword] = useState('');

  const [busy, setBusy] = useState(false);
  const [feedback, setFeedback] = useState<{ type: 'success' | 'error'; text: string } | null>(null);
  const [myOrders, setMyOrders] = useState<Order[]>([]);

  // Automatically redirect authorized Admin / Moderator Gmail straight into Admin Dashboard
  useEffect(() => {
    if (isAuthorizedAdmin) {
      onNavigate('/admin');
    }
  }, [isAuthorizedAdmin, onNavigate]);

  // Populate profile editor when customerProfile exists
  useEffect(() => {
    if (!customerProfile) return;
    setName(customerProfile.name || '');
    setPhone(customerProfile.phone ? toLocalBdPhone(customerProfile.phone) : '');
    setDivision(customerProfile.division || 'ঢাকা');
    setDistrict(customerProfile.district || 'ঢাকা');
    setUpazila(customerProfile.upazila || 'ঢাকা উত্তর সিটি কর্পোরেশন');
    setArea(customerProfile.area || 'বসুন্ধরা আবাসিক এলাকা (ব্লক A–M)');
    setPostcode(customerProfile.postcode || '');
    setAddressDetails(customerProfile.addressDetails || '');
  }, [customerProfile]);

  // Fetch personal order history for Google-authenticated customers
  useEffect(() => {
    if (!user || !user.emailVerified || isAuthorizedAdmin) {
      setMyOrders([]);
      return;
    }
    const q = query(
      collection(db, 'orders'),
      where('customerUid', '==', user.uid),
      orderBy('createdAt', 'desc')
    );
    const unsub = onSnapshot(
      q,
      (snap) => {
        setMyOrders(snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<Order, 'id'>) })));
      },
      () => {
        // Ignore while index warms or empty
      }
    );
    return () => unsub();
  }, [user, isAuthorizedAdmin]);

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

  const handleGoogleSignIn = async () => {
    setFeedback(null);
    setBusy(true);
    try {
      const res = await loginWithGoogle();
      if (res.isAdmin) {
        onNavigate('/admin');
        return;
      }
      setFeedback({
        type: 'success',
        text: 'Google অ্যাকাউন্ট দিয়ে সফলভাবে লগইন সম্পন্ন হয়েছে!',
      });
    } catch (err) {
      setFeedback({
        type: 'error',
        text: err instanceof Error ? err.message : 'Google লগইন ব্যর্থ হয়েছে।',
      });
    } finally {
      setBusy(false);
    }
  };

  const handlePhoneLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setFeedback(null);
    setBusy(true);
    try {
      await loginWithPhone(loginPhone, loginPassword);
      setFeedback({
        type: 'success',
        text: 'সফলভাবে লগইন হয়েছে! এখন চেকআউটে আপনার ঠিকানা অটো-ফিল হবে।',
      });
    } catch (err) {
      setFeedback({
        type: 'error',
        text: err instanceof Error ? err.message : 'মোবাইল নম্বর বা পাসওয়ার্ড সঠিক নয়।',
      });
    } finally {
      setBusy(false);
    }
  };

  const handlePhoneRegister = async (e: React.FormEvent) => {
    e.preventDefault();
    setFeedback(null);
    setBusy(true);
    try {
      await registerWithPhone({
        name,
        phone,
        division,
        district,
        upazila,
        area,
        postcode,
        addressDetails,
        password: regPassword,
      });
      setFeedback({
        type: 'success',
        text: 'অভিনন্দন! আপনার অ্যাকাউন্ট তৈরি হয়েছে।',
      });
    } catch (err) {
      setFeedback({
        type: 'error',
        text: err instanceof Error ? err.message : 'অ্যাকাউন্ট তৈরি করা যায়নি।',
      });
    } finally {
      setBusy(false);
    }
  };

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    setFeedback(null);
    setBusy(true);
    try {
      await saveCustomerProfile({
        name,
        phone,
        division,
        district,
        upazila,
        area,
        postcode,
        addressDetails,
      });
      setFeedback({
        type: 'success',
        text: 'আপনার প্রোফাইল ও ডেলিভারি ঠিকানা সংরক্ষিত হয়েছে!',
      });
    } catch (err) {
      setFeedback({
        type: 'error',
        text: err instanceof Error ? err.message : 'তথ্য সংরক্ষণ ব্যর্থ হয়েছে।',
      });
    } finally {
      setBusy(false);
    }
  };

  // Brief transition state if authorized admin is automatically redirecting
  if (isAuthorizedAdmin) {
    return (
      <div className="max-w-md mx-auto px-4 py-20 text-center space-y-3">
        <p className="text-sm text-neutral-600 dark:text-neutral-300">
          ড্যাশবোর্ডে নিয়ে যাওয়া হচ্ছে...
        </p>
      </div>
    );
  }

  // Logged-in Customer Account View
  if (customerProfile) {
    return (
      <div className="max-w-4xl mx-auto px-4 sm:px-6 py-10 space-y-8">
        <div className="bg-white dark:bg-[#1e1318] border border-neutral-200 dark:border-neutral-800 rounded-2xl p-6 flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-3.5">
            <div className="w-12 h-12 rounded-full bg-[#f8f2ee] dark:bg-[#2c1922] text-[var(--brand-primary)] dark:text-[#e9a3bd] flex items-center justify-center shrink-0">
              <UserCheck className="w-6 h-6" />
            </div>
            <div>
              <h1 className="text-xl font-bold text-neutral-900 dark:text-neutral-50">
                আসসালামু আলাইকুম, {customerProfile.name}
              </h1>
              <p className="text-xs text-neutral-500 dark:text-neutral-400">
                {customerProfile.authMode === 'google'
                  ? `Google অ্যাকাউন্ট · ${customerProfile.email}`
                  : `মোবাইল অ্যাকাউন্ট · ${customerProfile.phone}`}
              </p>
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            {cart.length > 0 && (
              <button
                type="button"
                onClick={() => onNavigate('/checkout')}
                style={{
                  backgroundColor: 'var(--brand-button)',
                  color: 'var(--brand-button-text)',
                }}
                className="px-4 py-2.5 rounded-xl text-xs font-semibold inline-flex items-center gap-1.5"
              >
                <ShoppingBag className="w-3.5 h-3.5" />
                <span>চেকআউটে যান</span>
              </button>
            )}
            <button
              type="button"
              onClick={() => onNavigate('/')}
              className="px-4 py-2.5 rounded-xl border border-neutral-300 dark:border-neutral-700 text-xs font-medium"
            >
              শপিং করুন
            </button>
            <button
              type="button"
              onClick={logout}
              className="px-4 py-2.5 rounded-xl border border-[var(--brand-primary)]/30 text-[var(--brand-primary)] dark:text-[#e9a3bd] text-xs font-medium inline-flex items-center gap-1.5"
            >
              <LogOut className="w-3.5 h-3.5" />
              <span>লগআউট</span>
            </button>
          </div>
        </div>

        {feedback && (
          <div
            className={`p-3.5 rounded-xl text-xs border ${
              feedback.type === 'success'
                ? 'bg-emerald-50 dark:bg-emerald-950/30 border-emerald-200 dark:border-emerald-900 text-emerald-800 dark:text-emerald-200'
                : 'bg-rose-50 dark:bg-rose-950/30 border-rose-200 dark:border-rose-900 text-rose-800 dark:text-rose-200'
            }`}
          >
            {feedback.text}
          </div>
        )}

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          <form
            onSubmit={handleSaveProfile}
            className="lg:col-span-7 bg-white dark:bg-[#1e1318] border border-neutral-200 dark:border-neutral-800 rounded-2xl p-6 space-y-4 text-xs"
          >
            <h2 className="text-base font-bold flex items-center gap-2">
              <MapPin className="w-4 h-4 text-[var(--brand-primary)] dark:text-[#e9a3bd]" />
              <span>সংরক্ষিত নাম ও ডেলিভারি ঠিকানা</span>
            </h2>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block font-medium mb-1">আপনার নাম *</label>
                <input
                  type="text"
                  required
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  className="w-full px-3.5 py-2.5 rounded-xl border bg-neutral-50 dark:bg-neutral-900"
                />
              </div>
              <div>
                <label className="block font-medium mb-1">মোবাইল নম্বর *</label>
                <input
                  type="tel"
                  required
                  value={phone}
                  disabled={customerProfile.authMode === 'phone'}
                  onChange={(e) => setPhone(e.target.value)}
                  placeholder="018XXXXXXXX"
                  className="w-full px-3.5 py-2.5 rounded-xl border bg-neutral-50 dark:bg-neutral-900 tabular-nums disabled:opacity-60"
                />
              </div>
              <div>
                <label className="block font-medium mb-1">বিভাগ</label>
                <select
                  value={division}
                  onChange={(e) => handleDivisionChange(e.target.value)}
                  className="w-full px-3.5 py-2.5 rounded-xl border bg-neutral-50 dark:bg-neutral-900"
                >
                  {BANGLADESH_LOCATIONS.map((d) => (
                    <option key={d.name} value={d.name}>
                      {d.name} ({d.en})
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block font-medium mb-1">জেলা</label>
                <select
                  value={district}
                  onChange={(e) => handleDistrictChange(e.target.value)}
                  className="w-full px-3.5 py-2.5 rounded-xl border bg-neutral-50 dark:bg-neutral-900"
                >
                  {selectedDivisionObj.districts.map((d) => (
                    <option key={d.name} value={d.name}>
                      {d.name} ({d.en})
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block font-medium mb-1">সিটি / উপজেলা</label>
                <select
                  value={upazila}
                  onChange={(e) => handleUpazilaChange(e.target.value)}
                  className="w-full px-3.5 py-2.5 rounded-xl border bg-neutral-50 dark:bg-neutral-900"
                >
                  {selectedDistrictObj.upazilas.map((u) => (
                    <option key={u.name} value={u.name}>
                      {u.name}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block font-medium mb-1">এলাকা / সাব-সিটি</label>
                <select
                  value={area}
                  onChange={(e) => setArea(e.target.value)}
                  className="w-full px-3.5 py-2.5 rounded-xl border bg-neutral-50 dark:bg-neutral-900"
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

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div className="sm:col-span-2">
                <label className="block font-medium mb-1">বিস্তারিত ঠিকানা *</label>
                <input
                  type="text"
                  required
                  value={addressDetails}
                  onChange={(e) => setAddressDetails(e.target.value)}
                  placeholder="বাসা নম্বর, রোড, ব্লক"
                  className="w-full px-3.5 py-2.5 rounded-xl border bg-neutral-50 dark:bg-neutral-900"
                />
              </div>
              <div>
                <label className="block font-medium mb-1">পোস্টকোড</label>
                <input
                  type="text"
                  value={postcode}
                  onChange={(e) => setPostcode(e.target.value)}
                  placeholder="১২২৯"
                  className="w-full px-3.5 py-2.5 rounded-xl border bg-neutral-50 dark:bg-neutral-900 tabular-nums"
                />
              </div>
            </div>

            <button
              type="submit"
              disabled={busy}
              style={{
                backgroundColor: 'var(--brand-button)',
                color: 'var(--brand-button-text)',
              }}
              className="px-5 py-2.5 rounded-xl font-semibold inline-flex items-center gap-1.5 disabled:opacity-60"
            >
              <Save className="w-3.5 h-3.5" />
              <span>{busy ? 'সংরক্ষণ হচ্ছে...' : 'ঠিকানা সেভ করুন'}</span>
            </button>
          </form>

          <div className="lg:col-span-5 bg-white dark:bg-[#1e1318] border border-neutral-200 dark:border-neutral-800 rounded-2xl p-6 space-y-4 text-xs">
            <div className="flex items-center justify-between">
              <h2 className="text-base font-bold flex items-center gap-2">
                <Package className="w-4 h-4 text-[var(--brand-primary)] dark:text-[#e9a3bd]" />
                <span>আমার অর্ডারসমূহ</span>
              </h2>
              <button
                type="button"
                onClick={() => onNavigate('/track')}
                className="text-[var(--brand-primary)] dark:text-[#e9a3bd] font-medium hover:underline"
              >
                ট্র্যাক পেজ
              </button>
            </div>

            {customerProfile.authMode !== 'google' ? (
              <div className="p-4 rounded-xl bg-neutral-50 dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-800 space-y-2.5">
                <p className="text-neutral-600 dark:text-neutral-300 leading-relaxed">
                  অর্ডার নম্বর ও মোবাইল নম্বরের শেষ ৪ সংখ্যা ব্যবহার করে যেকোনো সময় আপনার অর্ডার ট্র্যাক করতে পারেন।
                </p>
                <button
                  type="button"
                  onClick={() => onNavigate('/track')}
                  className="px-4 py-2 rounded-lg border font-semibold hover:bg-neutral-100 dark:hover:bg-neutral-800"
                >
                  অর্ডার ট্র্যাক করুন
                </button>
              </div>
            ) : myOrders.length === 0 ? (
              <p className="text-neutral-500">
                এই Google অ্যাকাউন্ট থেকে এখনো কোনো অর্ডার করা হয়নি।
              </p>
            ) : (
              <div className="space-y-2.5 max-h-96 overflow-y-auto">
                {myOrders.map((o) => (
                  <div
                    key={o.id}
                    className="p-3.5 rounded-xl border border-neutral-200 dark:border-neutral-800 flex items-center justify-between gap-2"
                  >
                    <div>
                      <p className="font-mono-num font-bold text-neutral-900 dark:text-neutral-100">
                        {o.orderNumber}
                      </p>
                      <p className="text-[11px] text-neutral-500">
                        {formatFirestoreDate(o.createdAt)} · {o.status}
                      </p>
                    </div>
                    <div className="text-right">
                      <p className="font-bold tabular-nums">{formatBDT(o.totalAmount)}</p>
                      <button
                        type="button"
                        onClick={() => onNavigate(`/track?order=${o.orderNumber}`)}
                        className="text-[11px] text-[var(--brand-primary)] dark:text-[#e9a3bd] hover:underline"
                      >
                        বিস্তারিত দেখুন
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="max-w-xl mx-auto px-4 sm:px-6 py-10 space-y-6">
      <div className="text-center space-y-2">
        {siteSettings.brand.logoUrl && (
          <img
            src={siteSettings.brand.logoUrl}
            alt={siteSettings.brand.name}
            referrerPolicy="no-referrer"
            className="w-16 h-16 rounded-2xl object-cover mx-auto border border-[#c69749]/40 shadow-sm"
          />
        )}
        <h1 className="font-display text-3xl font-bold text-neutral-900 dark:text-neutral-50">
          {siteSettings.brand.name} — লগইন ও অ্যাকাউন্ট
        </h1>
        <p className="text-sm text-neutral-600 dark:text-neutral-400">
          দ্রুত অর্ডারের জন্য লগইন করতে পারেন। তবে{' '}
          <strong className="text-neutral-900 dark:text-neutral-100">
            অ্যাকাউন্ট ছাড়াও সরাসরি অর্ডার করা যাবে।
          </strong>
        </p>
      </div>

      {/* Optional Guest Order Shortcut */}
      <div className="p-4 rounded-2xl bg-[var(--brand-surface)] dark:bg-[#1e1318] border border-[#c69749]/30 dark:border-neutral-800 flex flex-wrap items-center justify-between gap-3">
        <div className="text-xs text-neutral-700 dark:text-neutral-300">
          <p className="font-semibold text-sm text-neutral-900 dark:text-neutral-100">
            অ্যাকাউন্ট ছাড়াই অর্ডার করতে চান?
          </p>
          <p>লগইন না করেই সরাসরি আপনার নাম, ফোন ও ঠিকানায় অর্ডার করতে পারবেন।</p>
        </div>
        <button
          type="button"
          onClick={() => onNavigate(cart.length > 0 ? '/checkout' : '/')}
          className="px-4 py-2 rounded-xl border border-[var(--brand-primary)]/40 text-xs font-semibold text-[var(--brand-primary)] dark:text-[#e9a3bd] hover:bg-white/70 dark:hover:bg-neutral-800 shrink-0"
        >
          {cart.length > 0 ? 'গেস্ট চেকআউটে যান' : 'অ্যাকাউন্ট ছাড়াই শপিং করুন'}
        </button>
      </div>

      {/* Main Single User Login Card */}
      <div className="bg-white dark:bg-[#1e1318] border border-neutral-200 dark:border-neutral-800 rounded-2xl p-6 sm:p-8 space-y-6">
        {(feedback || authError) && (
          <div
            className={`p-3.5 rounded-xl text-xs border ${
              feedback?.type === 'success'
                ? 'bg-emerald-50 dark:bg-emerald-950/30 border-emerald-200 dark:border-emerald-900 text-emerald-800 dark:text-emerald-200'
                : 'bg-rose-50 dark:bg-rose-950/30 border-rose-200 dark:border-rose-900 text-rose-800 dark:text-rose-200'
            }`}
          >
            {feedback?.text || authError}
          </div>
        )}

        {/* Official Google Identity Sign-In Button */}
        <div className="space-y-3">
          <button
            type="button"
            disabled={busy}
            onClick={handleGoogleSignIn}
            className="w-full h-12 px-5 rounded-full bg-white hover:bg-[#f8f9fa] active:bg-[#f1f3f4] text-[#3c4043] border border-[#dadce0] shadow-xs text-sm font-medium tracking-wide transition-colors disabled:opacity-60 flex items-center justify-center gap-3 cursor-pointer"
          >
            <OfficialGoogleIcon />
            <span>Continue with Google · Google দিয়ে লগইন করুন</span>
          </button>
        </div>

        <div className="relative flex items-center py-1">
          <div className="flex-grow border-t border-neutral-200 dark:border-neutral-800" />
          <span className="shrink mx-3 text-[11px] text-neutral-400">
            অথবা মোবাইল নম্বর ও ঠিকানা ব্যবহার করুন
          </span>
          <div className="flex-grow border-t border-neutral-200 dark:border-neutral-800" />
        </div>

        {/* Sub-toggle: Phone Login vs Phone Account Registration */}
        <div className="flex items-center gap-2 text-xs">
          <button
            type="button"
            onClick={() => {
              setCustomerMode('login');
              setFeedback(null);
            }}
            className={`flex-1 py-2.5 rounded-xl border font-medium transition-colors ${
              customerMode === 'login'
                ? 'border-[var(--brand-primary)] bg-[var(--brand-surface)] dark:bg-[#2a1720] text-[var(--brand-primary)] dark:text-[#e9a3bd]'
                : 'border-neutral-200 dark:border-neutral-700 text-neutral-600 dark:text-neutral-300'
            }`}
          >
            মোবাইল দিয়ে লগইন
          </button>
          <button
            type="button"
            onClick={() => {
              setCustomerMode('register');
              setFeedback(null);
            }}
            className={`flex-1 py-2.5 rounded-xl border font-medium inline-flex items-center justify-center gap-1.5 transition-colors ${
              customerMode === 'register'
                ? 'border-[var(--brand-primary)] bg-[var(--brand-surface)] dark:bg-[#2a1720] text-[var(--brand-primary)] dark:text-[#e9a3bd]'
                : 'border-neutral-200 dark:border-neutral-700 text-neutral-600 dark:text-neutral-300'
            }`}
          >
            <UserPlus className="w-3.5 h-3.5" />
            <span>নতুন অ্যাকাউন্ট তৈরি (ঐচ্ছিক)</span>
          </button>
        </div>

        {customerMode === 'login' ? (
          <form onSubmit={handlePhoneLogin} className="space-y-4 text-xs">
            <div>
              <label className="block font-medium mb-1">মোবাইল নম্বর *</label>
              <div className="relative">
                <Phone className="w-4 h-4 text-neutral-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                <input
                  type="tel"
                  required
                  value={loginPhone}
                  onChange={(e) => setLoginPhone(e.target.value)}
                  placeholder="018XXXXXXXX"
                  className="w-full pl-10 pr-3.5 py-3 rounded-xl border border-neutral-300 dark:border-neutral-700 bg-neutral-50 dark:bg-neutral-900 tabular-nums"
                />
              </div>
            </div>
            <div>
              <label className="block font-medium mb-1">পাসওয়ার্ড / পিন *</label>
              <input
                type="password"
                required
                minLength={4}
                value={loginPassword}
                onChange={(e) => setLoginPassword(e.target.value)}
                placeholder="কমপক্ষে ৪ অক্ষরের পাসওয়ার্ড"
                className="w-full px-3.5 py-3 rounded-xl border border-neutral-300 dark:border-neutral-700 bg-neutral-50 dark:bg-neutral-900"
              />
            </div>
            <button
              type="submit"
              disabled={busy}
              style={{
                backgroundColor: 'var(--brand-button)',
                color: 'var(--brand-button-text)',
              }}
              className="w-full py-3 rounded-xl text-sm font-semibold hover:opacity-90 disabled:opacity-60"
            >
              {busy ? 'যাচাই হচ্ছে...' : 'লগইন করুন'}
            </button>
          </form>
        ) : (
          <form onSubmit={handlePhoneRegister} className="space-y-4 text-xs">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block font-medium mb-1">আপনার সম্পূর্ণ নাম *</label>
                <input
                  type="text"
                  required
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="যেমন: নুসরাত জাহান"
                  className="w-full px-3.5 py-2.5 rounded-xl border border-neutral-300 dark:border-neutral-700 bg-neutral-50 dark:bg-neutral-900"
                />
              </div>
              <div>
                <label className="block font-medium mb-1">মোবাইল নম্বর *</label>
                <input
                  type="tel"
                  required
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  placeholder="018XXXXXXXX"
                  className="w-full px-3.5 py-2.5 rounded-xl border border-neutral-300 dark:border-neutral-700 bg-neutral-50 dark:bg-neutral-900 tabular-nums"
                />
              </div>
              <div>
                <label className="block font-medium mb-1">বিভাগ *</label>
                <select
                  value={division}
                  onChange={(e) => handleDivisionChange(e.target.value)}
                  className="w-full px-3.5 py-2.5 rounded-xl border border-neutral-300 dark:border-neutral-700 bg-neutral-50 dark:bg-neutral-900"
                >
                  {BANGLADESH_LOCATIONS.map((d) => (
                    <option key={d.name} value={d.name}>
                      {d.name} ({d.en})
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block font-medium mb-1">জেলা *</label>
                <select
                  value={district}
                  onChange={(e) => handleDistrictChange(e.target.value)}
                  className="w-full px-3.5 py-2.5 rounded-xl border border-neutral-300 dark:border-neutral-700 bg-neutral-50 dark:bg-neutral-900"
                >
                  {selectedDivisionObj.districts.map((d) => (
                    <option key={d.name} value={d.name}>
                      {d.name} ({d.en})
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block font-medium mb-1">সিটি / উপজেলা *</label>
                <select
                  value={upazila}
                  onChange={(e) => handleUpazilaChange(e.target.value)}
                  className="w-full px-3.5 py-2.5 rounded-xl border border-neutral-300 dark:border-neutral-700 bg-neutral-50 dark:bg-neutral-900"
                >
                  {selectedDistrictObj.upazilas.map((u) => (
                    <option key={u.name} value={u.name}>
                      {u.name}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block font-medium mb-1">এলাকা / সাব-সিটি *</label>
                <select
                  value={area}
                  onChange={(e) => setArea(e.target.value)}
                  className="w-full px-3.5 py-2.5 rounded-xl border border-neutral-300 dark:border-neutral-700 bg-neutral-50 dark:bg-neutral-900"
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

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div className="sm:col-span-2">
                <label className="block font-medium mb-1">বাসা / রোড ও বিস্তারিত ঠিকানা *</label>
                <input
                  type="text"
                  required
                  value={addressDetails}
                  onChange={(e) => setAddressDetails(e.target.value)}
                  placeholder="যেমন: বাসা ২৪, রোড ৫, ব্লক সি"
                  className="w-full px-3.5 py-2.5 rounded-xl border border-neutral-300 dark:border-neutral-700 bg-neutral-50 dark:bg-neutral-900"
                />
              </div>
              <div>
                <label className="block font-medium mb-1">পোস্টকোড</label>
                <input
                  type="text"
                  value={postcode}
                  onChange={(e) => setPostcode(e.target.value)}
                  placeholder="১২২৯"
                  className="w-full px-3.5 py-2.5 rounded-xl border border-neutral-300 dark:border-neutral-700 bg-neutral-50 dark:bg-neutral-900 tabular-nums"
                />
              </div>
            </div>

            <div>
              <label className="block font-medium mb-1">
                নতুন পাসওয়ার্ড / পিন সেট করুন (কমপক্ষে ৪ অক্ষর) *
              </label>
              <input
                type="password"
                required
                minLength={4}
                value={regPassword}
                onChange={(e) => setRegPassword(e.target.value)}
                placeholder="যেমন: 1234 বা আপনার গোপন পিন"
                className="w-full px-3.5 py-2.5 rounded-xl border border-neutral-300 dark:border-neutral-700 bg-neutral-50 dark:bg-neutral-900"
              />
            </div>

            <button
              type="submit"
              disabled={busy}
              style={{
                backgroundColor: 'var(--brand-button)',
                color: 'var(--brand-button-text)',
              }}
              className="w-full py-3 rounded-xl text-sm font-semibold hover:opacity-90 disabled:opacity-60"
            >
              {busy ? 'অ্যাকাউন্ট তৈরি হচ্ছে...' : 'অ্যাকাউন্ট তৈরি করুন'}
            </button>
          </form>
        )}
      </div>
    </div>
  );
}
