import React, { useMemo, useState } from 'react';
import { Download, RefreshCw, Search } from 'lucide-react';
import { doc, serverTimestamp, updateDoc } from 'firebase/firestore';
import * as XLSX from 'xlsx';
import { db } from '../../lib/firebase';
import { syncCustomerFromOrders } from '../../services/adminApi';
import {
  CustomerCategory,
  CustomerRecord,
  Order,
  Product,
} from '../../types/ecommerce';
import { formatBDT, toJsDate } from '../../utils/formatters';

interface AdminCustomersAndReportsProps {
  mode: 'customers' | 'reports';
  customers: CustomerRecord[];
  orders: Order[];
  products: Product[];
}

const CUSTOMER_CAT_LABELS: Record<CustomerCategory, string> = {
  new: 'নতুন ক্রেতা',
  regular: 'নিয়মিত ক্রেতা',
  repeat: 'রিপিট ক্রেতা',
  vip: 'VIP ক্রেতা',
  high_cancellation: 'উচ্চ বাতিল হার',
  manual_review: 'ম্যানুয়াল রিভিউ',
};

export function AdminCustomersAndReports({
  mode,
  customers,
  orders,
  products,
}: AdminCustomersAndReportsProps) {
  const [search, setSearch] = useState('');
  const [syncing, setSyncing] = useState(false);
  const [dateFrom, setDateFrom] = useState('');
  const [dateTo, setDateTo] = useState('');
  const [exportFormat, setExportFormat] = useState<'xlsx' | 'csv'>('xlsx');

  const analytics = useMemo(() => {
    const total = customers.length;
    const repeatCount = customers.filter((c) => c.totalOrders >= 2).length;
    const repeatRate = total ? Math.round((repeatCount / total) * 100) : 0;

    const totalOrdersCount = orders.length;
    const deliveredCount = orders.filter((o) => o.status === 'delivered').length;
    const cancelledCount = orders.filter((o) => o.status === 'cancelled').length;

    const cancellationRate = totalOrdersCount
      ? Math.round((cancelledCount / totalOrdersCount) * 100)
      : 0;
    const deliverySuccessRate = totalOrdersCount
      ? Math.round((deliveredCount / totalOrdersCount) * 100)
      : 0;
    const totalClv = customers.reduce((s, c) => s + c.totalSpending, 0);
    const avgClv = total ? Math.round(totalClv / total) : 0;

    return {
      repeatRate,
      cancellationRate,
      deliverySuccessRate,
      avgClv,
      topCustomers: [...customers].sort((a, b) => b.totalOrders - a.totalOrders).slice(0, 5),
      multiCancel: customers.filter((c) => c.cancelledOrders >= 2),
    };
  }, [customers, orders]);

  const filteredCustomers = useMemo(() => {
    if (!search.trim()) return customers;
    const q = search.trim().toLowerCase();
    return customers.filter(
      (c) =>
        c.name.toLowerCase().includes(q) ||
        c.phone.toLowerCase().includes(q) ||
        (c.district || '').toLowerCase().includes(q)
    );
  }, [customers, search]);

  const filterByDate = (items: Order[]) => {
    return items.filter((o) => {
      const d = toJsDate(o.createdAt);
      if (!d) return !dateFrom && !dateTo;
      if (dateFrom && d < new Date(dateFrom)) return false;
      if (dateTo && d > new Date(`${dateTo}T23:59:59`)) return false;
      return true;
    });
  };

  const downloadSheet = (rows: Record<string, unknown>[], filenameBase: string) => {
    const safeRows = rows.length ? rows : [{ notice: 'কোনো ডেটা পাওয়া যায়নি' }];
    const ws = XLSX.utils.json_to_sheet(safeRows);
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, 'Report');
    XLSX.writeFile(wb, `${filenameBase}_${new Date().toISOString().slice(0, 10)}.${exportFormat}`);
  };

  const exportReport = (
    type:
      | 'all_orders'
      | 'delivered'
      | 'cancelled'
      | 'pending'
      | 'sales'
      | 'customers'
      | 'products'
      | 'inventory'
      | 'payments'
  ) => {
    const datedOrders = filterByDate(orders);

    if (type === 'all_orders' || type === 'delivered' || type === 'cancelled' || type === 'pending') {
      const list =
        type === 'delivered'
          ? datedOrders.filter((o) => o.status === 'delivered')
          : type === 'cancelled'
          ? datedOrders.filter((o) => o.status === 'cancelled')
          : type === 'pending'
          ? datedOrders.filter((o) => ['new', 'confirmation_pending'].includes(o.status))
          : datedOrders;
      downloadSheet(
        list.map((o) => ({
          OrderNumber: o.orderNumber,
          Customer: o.customerName,
          Phone: o.customerPhone,
          District: o.district,
          Area: o.area || '',
          Address: o.addressDetails,
          Items: o.items.map((i) => `${i.name} x${i.quantity}`).join('; '),
          Subtotal: o.subtotal,
          DeliveryCharge: o.deliveryCharge,
          Discount: o.discountAmount || 0,
          TotalAmount: o.totalAmount,
          PaymentMethod: o.paymentMethod,
          PaymentStatus: o.paymentStatus,
          OrderStatus: o.status,
          ConsignmentID: o.consignmentId || '',
        })),
        `orders_${type}`
      );
      return;
    }

    if (type === 'sales') {
      const valid = datedOrders.filter((o) => !['cancelled', 'returned', 'refunded'].includes(o.status));
      downloadSheet(
        valid.map((o) => ({
          OrderNumber: o.orderNumber,
          Subtotal: o.subtotal,
          DeliveryCharge: o.deliveryCharge,
          Discount: o.discountAmount || 0,
          NetTotal: o.totalAmount,
          Status: o.status,
        })),
        'sales_report'
      );
      return;
    }

    if (type === 'customers') {
      downloadSheet(
        customers.map((c) => ({
          Name: c.name,
          Phone: c.phone,
          District: c.district || '',
          Category: CUSTOMER_CAT_LABELS[c.category],
          TotalOrders: c.totalOrders,
          DeliveredOrders: c.deliveredOrders,
          CancelledOrders: c.cancelledOrders,
          TotalSpending: c.totalSpending,
        })),
        'customers_report'
      );
      return;
    }

    if (type === 'products' || type === 'inventory') {
      downloadSheet(
        products.map((p) => ({
          SKU: p.sku,
          Name: p.name,
          Category: p.categoryName,
          RegularPrice: p.regularPrice,
          DiscountedPrice: p.discountedPrice || p.regularPrice,
          TotalStock: p.stockQuantity,
          Available: p.isAvailable ? 'Yes' : 'No',
          Variations: p.variations.map((v) => `${v.colorName}-${v.size}: ${v.stock}`).join('; '),
        })),
        type === 'inventory' ? 'inventory_report' : 'products_report'
      );
      return;
    }

    if (type === 'payments') {
      downloadSheet(
        datedOrders.map((o) => ({
          OrderNumber: o.orderNumber,
          Customer: o.customerName,
          Method: o.paymentMethod,
          TransactionID: o.transactionId || '',
          PaymentStatus: o.paymentStatus,
          Amount: o.totalAmount,
        })),
        'payments_report'
      );
    }
  };

  if (mode === 'reports') {
    const reportButtons: { id: Parameters<typeof exportReport>[0]; title: string; desc: string }[] = [
      { id: 'all_orders', title: 'সকল অর্ডার রিপোর্ট', desc: 'সকল স্ট্যাটাসের বিস্তারিত অর্ডার তালিকা' },
      { id: 'delivered', title: 'ডেলিভার্ড অর্ডার রিপোর্ট', desc: 'সফলভাবে ডেলিভারি হওয়া অর্ডার' },
      { id: 'cancelled', title: 'বাতিল অর্ডার রিপোর্ট', desc: 'বাতিলকৃত অর্ডার ও কারণসমূহ' },
      { id: 'pending', title: 'পেন্ডিং অর্ডার রিপোর্ট', desc: 'নতুন ও কনফার্মেশন পেন্ডিং অর্ডার' },
      { id: 'sales', title: 'সেলস রিপোর্ট', desc: 'মোট বিক্রয়, ডিসকাউন্ট ও নিট আয়' },
      { id: 'customers', title: 'কাস্টমার রিপোর্ট', desc: 'ক্রেতাদের অর্ডার ও ব্যয় তালিকা' },
      { id: 'products', title: 'প্রোডাক্ট রিপোর্ট', desc: 'পণ্য, মূল্য ও ক্যাটাগরি ডেটা' },
      { id: 'inventory', title: 'ইনভেন্টরি রিপোর্ট', desc: 'পণ্য ও ভেরিয়েশন-ভিত্তিক স্টক' },
      { id: 'payments', title: 'পেমেন্ট রিপোর্ট', desc: 'COD, বিকাশ, নগদ ও TrxID হিসাব' },
    ];

    return (
      <div className="space-y-6">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h1 className="text-xl font-bold">Excel (.xlsx) ও CSV রিপোর্ট এক্সপোর্ট</h1>
            <p className="text-xs text-neutral-500">
              তারিখ অনুযায়ী ফিল্টার করে সরাসরি এক্সেল বা সিএসভি ফাইল ডাউনলোড করুন
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2 text-xs">
            <input
              type="date"
              value={dateFrom}
              onChange={(e) => setDateFrom(e.target.value)}
              className="px-3 py-2 rounded-lg border border-neutral-300 dark:border-neutral-700 bg-white dark:bg-neutral-900"
            />
            <span>থেকে</span>
            <input
              type="date"
              value={dateTo}
              onChange={(e) => setDateTo(e.target.value)}
              className="px-3 py-2 rounded-lg border border-neutral-300 dark:border-neutral-700 bg-white dark:bg-neutral-900"
            />
            <select
              value={exportFormat}
              onChange={(e) => setExportFormat(e.target.value as 'xlsx' | 'csv')}
              className="px-3 py-2 rounded-lg border border-neutral-300 dark:border-neutral-700 bg-white dark:bg-neutral-900 font-semibold"
            >
              <option value="xlsx">Excel (.xlsx)</option>
              <option value="csv">CSV (.csv)</option>
            </select>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {reportButtons.map((rb) => (
            <div
              key={rb.id}
              className="p-5 rounded-xl bg-white dark:bg-[#1b1518] border border-neutral-200 dark:border-neutral-800 flex flex-col justify-between gap-4"
            >
              <div>
                <h3 className="text-sm font-bold">{rb.title}</h3>
                <p className="text-xs text-neutral-500 mt-1">{rb.desc}</p>
              </div>
              <button
                type="button"
                onClick={() => exportReport(rb.id)}
                className="px-4 py-2 rounded-lg bg-neutral-900 dark:bg-white text-white dark:text-neutral-900 text-xs font-semibold inline-flex items-center justify-center gap-1.5"
              >
                <Download className="w-3.5 h-3.5" />
                <span>ডাউনলোড ({exportFormat.toUpperCase()})</span>
              </button>
            </div>
          ))}
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold">কাস্টমার ম্যানেজমেন্ট ও অ্যানালিটিক্স</h1>
          <p className="text-xs text-neutral-500">
            মোবাইল নম্বর অনুযায়ী কাস্টমার প্রোফাইল, রিপিট রেট, এবং ম্যানুয়াল ক্যাটাগরি নিয়ন্ত্রণ
          </p>
        </div>
        <button
          type="button"
          disabled={syncing}
          onClick={async () => {
            setSyncing(true);
            await syncCustomerFromOrders(orders);
            setSyncing(false);
          }}
          className="px-4 py-2 rounded-xl bg-rose-700 text-white text-xs font-semibold inline-flex items-center gap-1.5"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${syncing ? 'animate-spin' : ''}`} />
          <span>অর্ডার থেকে কাস্টমার সিঙ্ক করুন</span>
        </button>
      </div>

      {/* Customer Analytics KPIs */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3.5">
        <div className="p-4 rounded-xl bg-white dark:bg-[#1b1518] border border-neutral-200 dark:border-neutral-800">
          <p className="text-xs text-neutral-500">রিপিট কাস্টমার হার</p>
          <p className="text-xl font-bold tabular-nums">{analytics.repeatRate}%</p>
        </div>
        <div className="p-4 rounded-xl bg-white dark:bg-[#1b1518] border border-neutral-200 dark:border-neutral-800">
          <p className="text-xs text-neutral-500">ডেলিভারি সাফল্যের হার</p>
          <p className="text-xl font-bold tabular-nums text-emerald-600">{analytics.deliverySuccessRate}%</p>
        </div>
        <div className="p-4 rounded-xl bg-white dark:bg-[#1b1518] border border-neutral-200 dark:border-neutral-800">
          <p className="text-xs text-neutral-500">অর্ডার বাতিলের হার</p>
          <p className="text-xl font-bold tabular-nums text-rose-600">{analytics.cancellationRate}%</p>
        </div>
        <div className="p-4 rounded-xl bg-white dark:bg-[#1b1518] border border-neutral-200 dark:border-neutral-800">
          <p className="text-xs text-neutral-500">গড় কাস্টমার ভ্যালু (CLV)</p>
          <p className="text-xl font-bold tabular-nums">{formatBDT(analytics.avgClv)}</p>
        </div>
      </div>

      <div className="relative max-w-sm">
        <Search className="w-4 h-4 text-neutral-400 absolute left-3 top-1/2 -translate-y-1/2" />
        <input
          type="text"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="ক্রেতার নাম, ফোন বা জেলা খুঁজুন..."
          className="w-full pl-9 pr-3 py-2 text-xs rounded-xl border border-neutral-200 dark:border-neutral-700 bg-white dark:bg-neutral-900"
        />
      </div>

      <div className="bg-white dark:bg-[#1b1518] border border-neutral-200 dark:border-neutral-800 rounded-xl overflow-x-auto">
        <table className="w-full text-left text-xs">
          <thead className="bg-neutral-50 dark:bg-neutral-900/60 text-neutral-500 border-b border-neutral-200 dark:border-neutral-800">
            <tr>
              <th className="py-3 px-4">ক্রেতা ও মোবাইল</th>
              <th className="py-3 px-4">ঠিকানা</th>
              <th className="py-3 px-4 text-center">মোট / ডেলিভার্ড / বাতিল</th>
              <th className="py-3 px-4 text-right">মোট ব্যয়</th>
              <th className="py-3 px-4">ক্যাটাগরি (রিভিউযোগ্য)</th>
              <th className="py-3 px-4">নোট</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-neutral-100 dark:divide-neutral-800">
            {filteredCustomers.length === 0 ? (
              <tr>
                <td colSpan={6} className="py-8 text-center text-neutral-500">
                  কোনো কাস্টমার রেকর্ড নেই। অর্ডার এলে উপরের "সিঙ্ক" বাটনে ক্লিক করুন।
                </td>
              </tr>
            ) : (
              filteredCustomers.map((c) => (
                <tr key={c.id}>
                  <td className="py-3 px-4">
                    <div className="font-semibold">{c.name}</div>
                    <div className="text-neutral-500 tabular-nums">{c.phone}</div>
                  </td>
                  <td className="py-3 px-4 max-w-[200px] truncate">{c.lastAddress || c.district}</td>
                  <td className="py-3 px-4 text-center tabular-nums">
                    {c.totalOrders} / <span className="text-emerald-600">{c.deliveredOrders}</span> /{' '}
                    <span className="text-rose-600">{c.cancelledOrders}</span>
                  </td>
                  <td className="py-3 px-4 text-right font-bold tabular-nums">
                    {formatBDT(c.totalSpending)}
                  </td>
                  <td className="py-3 px-4">
                    <select
                      value={c.category}
                      onChange={async (e) => {
                        await updateDoc(doc(db, 'customers', c.id), {
                          category: e.target.value,
                          updatedAt: serverTimestamp(),
                        });
                      }}
                      className="px-2 py-1 rounded-lg border border-neutral-200 dark:border-neutral-700 bg-neutral-50 dark:bg-neutral-900"
                    >
                      {Object.entries(CUSTOMER_CAT_LABELS).map(([k, lbl]) => (
                        <option key={k} value={k}>
                          {lbl}
                        </option>
                      ))}
                    </select>
                  </td>
                  <td className="py-3 px-4">
                    <input
                      type="text"
                      defaultValue={c.notes || ''}
                      onBlur={async (e) => {
                        if (e.target.value !== (c.notes || '')) {
                          await updateDoc(doc(db, 'customers', c.id), {
                            notes: e.target.value,
                            updatedAt: serverTimestamp(),
                          });
                        }
                      }}
                      placeholder="নোট যোগ করুন..."
                      className="px-2 py-1 rounded border border-neutral-200 dark:border-neutral-700 bg-transparent w-36"
                    />
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}
