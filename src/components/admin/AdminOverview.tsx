import React, { useMemo, useState } from 'react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { Order, Product, SiteSettings } from '../../types/ecommerce';
import { ORDER_STATUS_META, formatBDT, toJsDate } from '../../utils/formatters';

interface AdminOverviewProps {
  orders: Order[];
  products: Product[];
  siteSettings: SiteSettings;
  onSelectSection: (section: string) => void;
}

export function AdminOverview({
  orders,
  products,
  siteSettings,
  onSelectSection,
}: AdminOverviewProps) {
  const [range, setRange] = useState<'all' | 'today' | '7d' | '30d'>('all');

  const filteredOrders = useMemo(() => {
    if (range === 'all') return orders;
    const now = new Date();
    const startOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate());
    return orders.filter((o) => {
      const d = toJsDate(o.createdAt);
      if (!d) return false;
      if (range === 'today') return d >= startOfToday;
      const days = range === '7d' ? 7 : 30;
      const cutoff = new Date(now.getTime() - days * 86400000);
      return d >= cutoff;
    });
  }, [orders, range]);

  const stats = useMemo(() => {
    const countBy = (s: string) => filteredOrders.filter((o) => o.status === s).length;
    const validSalesOrders = filteredOrders.filter(
      (o) => !['cancelled', 'returned', 'refunded'].includes(o.status)
    );
    const totalSales = validSalesOrders.reduce((s, o) => s + o.totalAmount, 0);
    const totalRevenue = filteredOrders
      .filter((o) => o.status === 'delivered' || o.paymentStatus === 'paid')
      .reduce((s, o) => s + o.totalAmount, 0);
    const pendingPayments = validSalesOrders
      .filter((o) => o.paymentStatus === 'pending')
      .reduce((s, o) => s + o.totalAmount, 0);
    const paidOrders = filteredOrders.filter((o) => o.paymentStatus === 'paid').length;
    const threshold = siteSettings.inventoryRules?.lowStockThreshold ?? 5;
    const lowStock = products.filter((p) => p.stockQuantity > 0 && p.stockQuantity <= threshold).length;
    const outOfStock = products.filter((p) => p.stockQuantity <= 0 || !p.isAvailable).length;

    return {
      totalOrders: filteredOrders.length,
      newOrders: countBy('new'),
      pendingOrders: countBy('confirmation_pending'),
      confirmedOrders: countBy('confirmed'),
      processingOrders: countBy('processing'),
      readyOrders: countBy('ready_to_ship'),
      shippedOrders: countBy('shipped'),
      deliveredOrders: countBy('delivered'),
      cancelledOrders: countBy('cancelled'),
      returnedOrders: countBy('returned'),
      totalSales,
      totalRevenue,
      pendingPayments,
      paidOrders,
      lowStock,
      outOfStock,
    };
  }, [filteredOrders, products, siteSettings.inventoryRules]);

  const dailyChartData = useMemo(() => {
    const map = new Map<string, { date: string; sales: number; orders: number }>();
    for (const o of filteredOrders) {
      const d = toJsDate(o.createdAt);
      if (!d) continue;
      const key = `${d.getDate()}/${d.getMonth() + 1}`;
      const existing = map.get(key) || { date: key, sales: 0, orders: 0 };
      existing.orders += 1;
      if (!['cancelled', 'returned', 'refunded'].includes(o.status)) {
        existing.sales += o.totalAmount;
      }
      map.set(key, existing);
    }
    return Array.from(map.values()).slice(-10);
  }, [filteredOrders]);

  const statusChartData = useMemo(
    () =>
      Object.entries(ORDER_STATUS_META).map(([key, meta]) => ({
        status: meta.label,
        count: filteredOrders.filter((o) => o.status === key).length,
      })),
    [filteredOrders]
  );

  const kpiCards = [
    { label: 'মোট অর্ডার', value: stats.totalOrders },
    { label: 'নতুন অর্ডার', value: stats.newOrders },
    { label: 'পেন্ডিং অর্ডার', value: stats.pendingOrders },
    { label: 'কনফার্মড অর্ডার', value: stats.confirmedOrders },
    { label: 'প্রসেসিং চলছে', value: stats.processingOrders },
    { label: 'রেডি ফর শিপমেন্ট', value: stats.readyOrders },
    { label: 'শিপড অর্ডার', value: stats.shippedOrders },
    { label: 'ডেলিভার্ড অর্ডার', value: stats.deliveredOrders },
    { label: 'বাতিল অর্ডার', value: stats.cancelledOrders },
    { label: 'রিটার্ন অর্ডার', value: stats.returnedOrders },
    { label: 'মোট সেলস', value: formatBDT(stats.totalSales) },
    { label: 'প্রাপ্ত আয় (Revenue)', value: formatBDT(stats.totalRevenue) },
    { label: 'বকেয়া পেমেন্ট', value: formatBDT(stats.pendingPayments) },
    { label: 'পেইড অর্ডার', value: stats.paidOrders },
    { label: 'লো স্টক পণ্য', value: stats.lowStock },
    { label: 'স্টক শেষ (Out of Stock)', value: stats.outOfStock },
  ];

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold text-neutral-900 dark:text-neutral-50">
            বিজনেস ড্যাশবোর্ড ওভারভিউ
          </h1>
          <p className="text-xs text-neutral-500">
            লাইভ Firestore ডেটাবেস থেকে রিয়েল-টাইম অর্ডার, সেলস এবং ইনভেন্টরি পরিসংখ্যান
          </p>
        </div>
        <div className="flex items-center gap-1 p-1 rounded-xl bg-neutral-100 dark:bg-neutral-900">
          {[
            { id: 'all', label: 'সর্বমোট' },
            { id: 'today', label: 'আজকে' },
            { id: '7d', label: '৭ দিন' },
            { id: '30d', label: '৩০ দিন' },
          ].map((btn) => (
            <button
              key={btn.id}
              type="button"
              onClick={() => setRange(btn.id as typeof range)}
              className={`px-3 py-1.5 text-xs font-medium rounded-lg transition-colors whitespace-nowrap ${
                range === btn.id
                  ? 'bg-white dark:bg-neutral-800 text-neutral-900 dark:text-white shadow-sm'
                  : 'text-neutral-600 dark:text-neutral-400'
              }`}
            >
              {btn.label}
            </button>
          ))}
        </div>
      </div>

      {/* 16 KPI Grid */}
      <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-4 gap-3.5">
        {kpiCards.map((k, idx) => (
          <div
            key={idx}
            className="p-4 rounded-xl bg-white dark:bg-[#1b1518] border border-neutral-200 dark:border-neutral-800 space-y-1"
          >
            <p className="text-xs text-neutral-500 dark:text-neutral-400 truncate">{k.label}</p>
            <p className="text-xl font-bold tabular-nums text-neutral-900 dark:text-neutral-50">
              {k.value}
            </p>
          </div>
        ))}
      </div>

      {/* Charts */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="p-5 rounded-xl bg-white dark:bg-[#1b1518] border border-neutral-200 dark:border-neutral-800">
          <h2 className="text-sm font-semibold mb-4">দৈনিক বিক্রয় (৳)</h2>
          {dailyChartData.length === 0 ? (
            <div className="h-64 flex flex-col items-center justify-center text-xs text-neutral-500 space-y-2">
              <p>এখনো কোনো বিক্রয়ের ডেটা তৈরি হয়নি।</p>
              <button
                type="button"
                onClick={() => onSelectSection('orders')}
                className="text-rose-700 dark:text-rose-300 underline"
              >
                অর্ডার সেকশন দেখুন
              </button>
            </div>
          ) : (
            <div className="h-64">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={dailyChartData}>
                  <CartesianGrid strokeDasharray="3 3" strokeOpacity={0.2} />
                  <XAxis dataKey="date" tick={{ fontSize: 11 }} />
                  <YAxis tick={{ fontSize: 11 }} />
                  <Tooltip />
                  <Bar dataKey="sales" name="বিক্রয় (৳)" fill="#be185d" radius={[6, 6, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          )}
        </div>

        <div className="p-5 rounded-xl bg-white dark:bg-[#1b1518] border border-neutral-200 dark:border-neutral-800">
          <h2 className="text-sm font-semibold mb-4">অর্ডার স্ট্যাটাস বিশ্লেষণ</h2>
          <div className="h-64">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={statusChartData}>
                <CartesianGrid strokeDasharray="3 3" strokeOpacity={0.2} />
                <XAxis dataKey="status" tick={{ fontSize: 10 }} interval={0} angle={-20} textAnchor="end" height={55} />
                <YAxis allowDecimals={false} tick={{ fontSize: 11 }} />
                <Tooltip />
                <Bar dataKey="count" name="অর্ডার সংখ্যা" fill="#4f46e5" radius={[6, 6, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>
      </div>
    </div>
  );
}
