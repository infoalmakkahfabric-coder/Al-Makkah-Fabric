import { OrderStatus, PaymentStatus } from '../types/ecommerce';

export function formatBDT(amount: number): string {
  const safe = Number.isFinite(amount) ? Math.round(amount) : 0;
  return `৳${safe.toLocaleString('en-US')}`;
}

export const ORDER_STATUS_META: Record<
  OrderStatus,
  { label: string; colorClass: string }
> = {
  new: { label: 'নতুন অর্ডার', colorClass: 'text-sky-700 dark:text-sky-300 bg-sky-50 dark:bg-sky-950/50 border-sky-200 dark:border-sky-800' },
  confirmation_pending: { label: 'কনফার্মেশন পেন্ডিং', colorClass: 'text-amber-700 dark:text-amber-300 bg-amber-50 dark:bg-amber-950/50 border-amber-200 dark:border-amber-800' },
  confirmed: { label: 'কনফার্মড', colorClass: 'text-emerald-700 dark:text-emerald-300 bg-emerald-50 dark:bg-emerald-950/50 border-emerald-200 dark:border-emerald-800' },
  processing: { label: 'প্রসেসিং চলছে', colorClass: 'text-indigo-700 dark:text-indigo-300 bg-indigo-50 dark:bg-indigo-950/50 border-indigo-200 dark:border-indigo-800' },
  ready_to_ship: { label: 'শিপমেন্টের জন্য প্রস্তুত', colorClass: 'text-violet-700 dark:text-violet-300 bg-violet-50 dark:bg-violet-950/50 border-violet-200 dark:border-violet-800' },
  shipped: { label: 'কুরিয়ারে পাঠানো হয়েছে', colorClass: 'text-blue-700 dark:text-blue-300 bg-blue-50 dark:bg-blue-950/50 border-blue-200 dark:border-blue-800' },
  delivered: { label: 'ডেলিভার্ড', colorClass: 'text-green-700 dark:text-green-300 bg-green-50 dark:bg-green-950/50 border-green-200 dark:border-green-800' },
  cancelled: { label: 'বাতিলকৃত', colorClass: 'text-rose-700 dark:text-rose-300 bg-rose-50 dark:bg-rose-950/50 border-rose-200 dark:border-rose-800' },
  returned: { label: 'রিটার্নড', colorClass: 'text-orange-700 dark:text-orange-300 bg-orange-50 dark:bg-orange-950/50 border-orange-200 dark:border-orange-800' },
  refunded: { label: 'রিফান্ডেড', colorClass: 'text-neutral-700 dark:text-neutral-300 bg-neutral-100 dark:bg-neutral-800 border-neutral-300 dark:border-neutral-700' },
};

export const PAYMENT_STATUS_META: Record<
  PaymentStatus,
  { label: string; colorClass: string }
> = {
  pending: { label: 'পেমেন্ট বাকি', colorClass: 'text-amber-700 dark:text-amber-300' },
  paid: { label: 'পেইড', colorClass: 'text-emerald-700 dark:text-emerald-300' },
  failed: { label: 'ব্যর্থ', colorClass: 'text-rose-700 dark:text-rose-300' },
  refunded: { label: 'রিফান্ডেড', colorClass: 'text-neutral-600 dark:text-neutral-400' },
};

export function formatFirestoreDate(val: unknown): string {
  if (!val) return '—';
  let date: Date | null = null;
  if (typeof val === 'object' && val !== null && 'toDate' in val && typeof (val as { toDate: () => Date }).toDate === 'function') {
    date = (val as { toDate: () => Date }).toDate();
  } else if (val instanceof Date) {
    date = val;
  } else if (typeof val === 'string' || typeof val === 'number') {
    date = new Date(val);
  }
  if (!date || Number.isNaN(date.getTime())) return '—';
  return date.toLocaleString('bn-BD', {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

export function toJsDate(val: unknown): Date | null {
  if (!val) return null;
  if (typeof val === 'object' && val !== null && 'toDate' in val && typeof (val as { toDate: () => Date }).toDate === 'function') {
    return (val as { toDate: () => Date }).toDate();
  }
  if (val instanceof Date) return val;
  if (typeof val === 'string' || typeof val === 'number') {
    const d = new Date(val);
    return Number.isNaN(d.getTime()) ? null : d;
  }
  return null;
}

export function slugify(input: string): string {
  const cleaned = input
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9\s-]/g, '')
    .replace(/\s+/g, '-')
    .replace(/-+/g, '-');
  return cleaned || `three-piece-${Date.now()}`;
}

export function updateDocumentMeta(opts: { title: string; description: string; image?: string }) {
  document.title = opts.title;
  const desc = document.querySelector('meta[name="description"]');
  if (desc) desc.setAttribute('content', opts.description);
  const ogTitle = document.querySelector('meta[property="og:title"]');
  if (ogTitle) ogTitle.setAttribute('content', opts.title);
  const ogDesc = document.querySelector('meta[property="og:description"]');
  if (ogDesc) ogDesc.setAttribute('content', opts.description);
  if (opts.image) {
    let ogImage = document.querySelector('meta[property="og:image"]');
    if (!ogImage) {
      ogImage = document.createElement('meta');
      ogImage.setAttribute('property', 'og:image');
      document.head.appendChild(ogImage);
    }
    ogImage.setAttribute('content', opts.image);
  }
}
