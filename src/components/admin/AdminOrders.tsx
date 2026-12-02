import React, { useMemo, useState } from 'react';
import {
  CheckCircle2,
  Eye,
  Printer,
  RefreshCw,
  Search,
  Send,
  Truck,
  X,
} from 'lucide-react';
import { doc, serverTimestamp, writeBatch } from 'firebase/firestore';
import { useAuth } from '../../context/AuthContext';
import { db } from '../../lib/firebase';
import {
  applyOrderStockTransaction,
  callAdminApi,
  dispatchOrderNotification,
  logAdminAudit,
  sendOrderWebPush,
  syncCustomerFromOrders,
} from '../../services/adminApi';
import { toLocalBdPhone } from '../../data/bangladeshLocations';
import { Order, OrderStatus, PaymentStatus, SiteSettings } from '../../types/ecommerce';
import {
  ORDER_STATUS_META,
  PAYMENT_STATUS_META,
  formatBDT,
  formatFirestoreDate,
} from '../../utils/formatters';

interface AdminOrdersProps {
  orders: Order[];
  siteSettings: SiteSettings;
}

export function AdminOrders({ orders, siteSettings }: AdminOrdersProps) {
  const { adminProfile, getToken, hasRole } = useAuth();
  const [statusFilter, setStatusFilter] = useState<string>('all');
  const [searchTerm, setSearchTerm] = useState('');
  const [selectedOrder, setSelectedOrder] = useState<Order | null>(null);
  const [printMode, setPrintMode] = useState<'invoice' | 'packing' | null>(null);
  const [busyMessage, setBusyMessage] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);

  // Editable draft fields inside detail modal
  const [editName, setEditName] = useState('');
  const [editPhone, setEditPhone] = useState('');
  const [editAddress, setEditAddress] = useState('');
  const [editDeliveryCharge, setEditDeliveryCharge] = useState(70);
  const [editStatus, setEditStatus] = useState<OrderStatus>('new');
  const [editPaymentStatus, setEditPaymentStatus] = useState<PaymentStatus>('pending');
  const [editInternalNote, setEditInternalNote] = useState('');
  const [editCustomerNote, setEditCustomerNote] = useState('');
  const [editItems, setEditItems] = useState<Order['items']>([]);

  const canEditOrders = hasRole(['super_admin', 'manager', 'order_manager']);

  const openOrderModal = (order: Order) => {
    setSelectedOrder(order);
    setEditName(order.customerName);
    setEditPhone(order.customerPhone);
    setEditAddress(order.addressDetails);
    setEditDeliveryCharge(order.deliveryCharge);
    setEditStatus(order.status);
    setEditPaymentStatus(order.paymentStatus);
    setEditInternalNote(order.internalNote || '');
    setEditCustomerNote(order.customerNote || '');
    setEditItems(order.items.map((i) => ({ ...i })));
    setActionError(null);
    setPrintMode(null);
  };

  const filteredOrders = useMemo(() => {
    return orders.filter((o) => {
      if (statusFilter !== 'all' && o.status !== statusFilter) return false;
      if (searchTerm.trim()) {
        const q = searchTerm.trim().toLowerCase();
        return (
          o.orderNumber.toLowerCase().includes(q) ||
          o.customerName.toLowerCase().includes(q) ||
          o.customerPhone.toLowerCase().includes(q) ||
          (o.consignmentId || '').toLowerCase().includes(q)
        );
      }
      return true;
    });
  }, [orders, statusFilter, searchTerm]);

  const handleSaveOrderChanges = async () => {
    if (!selectedOrder || !adminProfile || !canEditOrders) return;
    setActionError(null);
    setBusyMessage('অর্ডার আপডেট হচ্ছে...');

    try {
      const subtotal = editItems.reduce((s, i) => s + i.unitPrice * i.quantity, 0);
      const totalAmount = Math.max(0, subtotal + editDeliveryCharge - (selectedOrder.discountAmount || 0));

      let stockDeducted = Boolean(selectedOrder.stockDeducted);
      // Transaction-safe stock deduction on confirm & restoration on cancel/return
      if (
        siteSettings.inventoryRules?.autoDeductOnConfirm &&
        editStatus === 'confirmed' &&
        !stockDeducted
      ) {
        await applyOrderStockTransaction({
          order: { ...selectedOrder, items: editItems },
          mode: 'deduct',
          actorEmail: adminProfile.email,
        });
        stockDeducted = true;
      } else if (
        siteSettings.inventoryRules?.autoRestoreOnCancel &&
        (editStatus === 'cancelled' || editStatus === 'returned') &&
        stockDeducted
      ) {
        await applyOrderStockTransaction({
          order: { ...selectedOrder, items: editItems },
          mode: 'restore',
          actorEmail: adminProfile.email,
        });
        stockDeducted = false;
      }

      const nextLog = [
        ...(selectedOrder.activityLog || []),
        {
          status: editStatus,
          note: `স্ট্যাটাস: ${ORDER_STATUS_META[editStatus].label} | পেমেন্ট: ${PAYMENT_STATUS_META[editPaymentStatus].label}`,
          actor: adminProfile.email,
          timestamp: new Date().toISOString(),
        },
      ].slice(-50);

      const batch = writeBatch(db);
      batch.update(doc(db, 'orders', selectedOrder.id), {
        customerName: editName.trim(),
        customerPhone: editPhone.trim(),
        addressDetails: editAddress.trim(),
        deliveryCharge: editDeliveryCharge,
        items: editItems,
        subtotal,
        totalAmount,
        status: editStatus,
        paymentStatus: editPaymentStatus,
        internalNote: editInternalNote.trim(),
        customerNote: editCustomerNote.trim(),
        stockDeducted,
        activityLog: nextLog,
        updatedAt: serverTimestamp(),
      });

      batch.update(doc(db, 'order_tracking', selectedOrder.id), {
        status: editStatus,
        paymentStatus: editPaymentStatus,
        itemCount: editItems.reduce((s, i) => s + i.quantity, 0),
        totalAmount,
        updatedAt: serverTimestamp(),
      });
      await batch.commit();

      await logAdminAudit({
        actorUid: adminProfile.uid,
        actorEmail: adminProfile.email,
        action: `অর্ডার #${selectedOrder.orderNumber} আপডেট`,
        targetType: 'order',
        targetId: selectedOrder.id,
        details: `নতুন স্ট্যাটাস: ${editStatus}`,
      });

      const token = await getToken();
      if (token && editStatus !== selectedOrder.status) {
        await dispatchOrderNotification({
          token,
          order: { ...selectedOrder, status: editStatus, totalAmount },
          event: editStatus,
          settings: siteSettings,
        });
      }

      const webPushCfg = siteSettings.notificationsConfig?.webPush;
      const pushEnabled =
        editStatus === 'confirmed'
          ? (webPushCfg?.notifyOnOrderConfirmation ?? true)
          : (webPushCfg?.notifyOnOrderStatusChange ?? true);

      if (
        token &&
        pushEnabled &&
        (editStatus !== selectedOrder.status || editPaymentStatus !== selectedOrder.paymentStatus)
      ) {
        const statusLabel = ORDER_STATUS_META[editStatus]?.label || editStatus;
        const payLabel = PAYMENT_STATUS_META[editPaymentStatus]?.label || editPaymentStatus;
        void sendOrderWebPush({
          token,
          orderNumber: selectedOrder.orderNumber,
          customerPhone: editPhone.trim() || selectedOrder.customerPhone,
          customerName: editName.trim() || selectedOrder.customerName,
          title:
            editStatus === 'confirmed'
              ? `অর্ডার কনফার্মড! #${selectedOrder.orderNumber}`
              : `অর্ডার #${selectedOrder.orderNumber} — ${statusLabel}`,
          body: `প্রিয় ${editName.trim() || selectedOrder.customerName}, আপনার অর্ডারের বর্তমান অবস্থা: ${statusLabel} (পেমেন্ট: ${payLabel})। মোট: ${formatBDT(totalAmount)}।`,
        });
      }

      await syncCustomerFromOrders([
        { ...selectedOrder, status: editStatus, totalAmount },
        ...orders.filter((o) => o.id !== selectedOrder.id),
      ]);

      setSelectedOrder({
        ...selectedOrder,
        customerName: editName.trim(),
        customerPhone: editPhone.trim(),
        addressDetails: editAddress.trim(),
        deliveryCharge: editDeliveryCharge,
        items: editItems,
        subtotal,
        totalAmount,
        status: editStatus,
        paymentStatus: editPaymentStatus,
        internalNote: editInternalNote.trim(),
        customerNote: editCustomerNote.trim(),
        stockDeducted,
        activityLog: nextLog,
      });
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'অর্ডার আপডেট ব্যর্থ হয়েছে');
    } finally {
      setBusyMessage(null);
    }
  };

  const handleSendToSteadfast = async (order: Order) => {
    if (!adminProfile || !canEditOrders) return;
    if (order.consignmentId) {
      setActionError(`ইতিমধ্যে কনসাইনমেন্ট তৈরি করা আছে: ${order.consignmentId}`);
      return;
    }
    setActionError(null);
    setBusyMessage('Steadfast কুরিয়ারে পাঠানো হচ্ছে...');

    try {
      const token = await getToken();
      if (!token) throw new Error('অথেনটিকেশন টোকেন পাওয়া যায়নি।');

      const localPhone = toLocalBdPhone(order.customerPhone);
      const fullAddress = `${order.addressDetails}, ${order.area || ''}, ${order.upazila || ''}, ${order.district}`;
      const codAmount = order.paymentStatus === 'paid' ? 0 : order.totalAmount;

      const resp = await callAdminApi<{
        consignment: { consignment_id: number; tracking_code: string; status: string };
      }>(token, '/api/admin/steadfast/create-order', 'POST', {
        invoice: order.orderNumber,
        recipient_name: order.customerName,
        recipient_phone: localPhone,
        recipient_address: fullAddress.slice(0, 250),
        cod_amount: codAmount,
        note: order.deliveryNote || order.customerNote || '',
      });

      const cid = String(resp.consignment.consignment_id);
      const courierStatus = String(resp.consignment.status || 'in_review');
      const nextLog = [
        ...(order.activityLog || []),
        {
          status: 'ready_to_ship',
          note: `Steadfast কুরিয়ারে বুকিং সম্পন্ন (CID: ${cid})`,
          actor: adminProfile.email,
          timestamp: new Date().toISOString(),
        },
      ].slice(-50);

      const batch = writeBatch(db);
      batch.update(doc(db, 'orders', order.id), {
        courierName: 'Steadfast Courier',
        consignmentId: cid,
        courierStatus,
        status: 'ready_to_ship',
        activityLog: nextLog,
        updatedAt: serverTimestamp(),
      });
      batch.update(doc(db, 'order_tracking', order.id), {
        courierName: 'Steadfast Courier',
        consignmentId: cid,
        courierStatus,
        status: 'ready_to_ship',
        updatedAt: serverTimestamp(),
      });
      await batch.commit();

      await logAdminAudit({
        actorUid: adminProfile.uid,
        actorEmail: adminProfile.email,
        action: 'Steadfast কনসাইনমেন্ট তৈরি',
        targetType: 'order',
        targetId: order.id,
        details: `CID: ${cid}`,
      });

      if (siteSettings.notificationsConfig?.webPush?.notifyOnOrderStatusChange ?? true) {
        void sendOrderWebPush({
          token,
          orderNumber: order.orderNumber,
          customerPhone: order.customerPhone,
          customerName: order.customerName,
          title: `কুরিয়ারে হস্তান্তর — অর্ডার #${order.orderNumber}`,
          body: `আপনার পার্সেল Steadfast Courier-এ বুকিং হয়েছে। ট্র্যাকিং কোড: ${cid}।`,
        });
      }

      if (selectedOrder?.id === order.id) {
        setSelectedOrder({
          ...order,
          courierName: 'Steadfast Courier',
          consignmentId: cid,
          courierStatus,
          status: 'ready_to_ship',
          activityLog: nextLog,
        });
        setEditStatus('ready_to_ship');
      }
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Steadfast API ব্যর্থ হয়েছে');
    } finally {
      setBusyMessage(null);
    }
  };

  const handleSyncSteadfastStatus = async (order: Order) => {
    if (!order.consignmentId || !adminProfile) return;
    setActionError(null);
    setBusyMessage('কুরিয়ার স্ট্যাটাস যাচাই হচ্ছে...');
    try {
      const token = await getToken();
      if (!token) throw new Error('টোকেন নেই');
      const resp = await callAdminApi<{ delivery_status: string }>(
        token,
        `/api/admin/steadfast/status/${encodeURIComponent(order.consignmentId)}`
      );
      const courierStatus = resp.delivery_status || 'unknown';
      const mappedStatus: OrderStatus =
        courierStatus === 'delivered'
          ? 'delivered'
          : courierStatus === 'cancelled'
          ? 'cancelled'
          : courierStatus === 'in_transit' || courierStatus === 'pending'
          ? 'shipped'
          : order.status;

      const batch = writeBatch(db);
      batch.update(doc(db, 'orders', order.id), {
        courierStatus,
        status: mappedStatus,
        updatedAt: serverTimestamp(),
      });
      batch.update(doc(db, 'order_tracking', order.id), {
        courierStatus,
        status: mappedStatus,
        updatedAt: serverTimestamp(),
      });
      await batch.commit();
      if (
        mappedStatus !== order.status &&
        (siteSettings.notificationsConfig?.webPush?.notifyOnOrderStatusChange ?? true)
      ) {
        void sendOrderWebPush({
          token,
          orderNumber: order.orderNumber,
          customerPhone: order.customerPhone,
          customerName: order.customerName,
          title: `ডেলিভারি আপডেট — অর্ডার #${order.orderNumber}`,
          body: `কুরিয়ার স্ট্যাটাস: ${ORDER_STATUS_META[mappedStatus]?.label || courierStatus}`,
        });
      }
      if (selectedOrder?.id === order.id) {
        setSelectedOrder({ ...order, courierStatus, status: mappedStatus });
        setEditStatus(mappedStatus);
      }
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'স্ট্যাটাস সিঙ্ক ব্যর্থ');
    } finally {
      setBusyMessage(null);
    }
  };

  // Print Invoice / Packing Slip View
  if (selectedOrder && printMode) {
    return (
      <div className="bg-white text-black p-8 max-w-3xl mx-auto rounded-xl border border-neutral-300 space-y-6">
        <div className="no-print flex items-center justify-between pb-4 border-b">
          <span className="text-sm font-semibold">
            {printMode === 'invoice' ? 'কাস্টমার ইনভয়েস প্রিভিউ' : 'প্যাকিং স্লিপ প্রিভিউ'}
          </span>
          <div className="flex gap-2">
            <button
              type="button"
              onClick={() => window.print()}
              className="px-4 py-2 rounded-lg bg-neutral-900 text-white text-xs font-semibold inline-flex items-center gap-1.5"
            >
              <Printer className="w-4 h-4" />
              <span>প্রিন্ট করুন</span>
            </button>
            <button
              type="button"
              onClick={() => setPrintMode(null)}
              className="px-3 py-2 rounded-lg border text-xs"
            >
              ফিরে যান
            </button>
          </div>
        </div>

        <div className="flex justify-between items-start border-b pb-4">
          <div>
            <h1 className="text-2xl font-bold">{siteSettings.brand.name}</h1>
            <p className="text-xs text-neutral-600">{siteSettings.brand.address}</p>
            <p className="text-xs text-neutral-600">ফোন: {siteSettings.brand.phone}</p>
          </div>
          <div className="text-right text-sm">
            <p className="font-bold uppercase">
              {printMode === 'invoice' ? 'INVOICE' : 'PACKING SLIP'}
            </p>
            <p className="font-mono">অর্ডার: {selectedOrder.orderNumber}</p>
            <p className="text-xs text-neutral-600">{formatFirestoreDate(selectedOrder.createdAt)}</p>
            {selectedOrder.consignmentId && (
              <p className="text-xs font-mono">Steadfast CID: {selectedOrder.consignmentId}</p>
            )}
          </div>
        </div>

        <div className="text-sm space-y-1">
          <p className="font-semibold">প্রাপক: {selectedOrder.customerName}</p>
          <p>মোবাইল: {selectedOrder.customerPhone}</p>
          <p>
            ঠিকানা: {selectedOrder.addressDetails}, {selectedOrder.area}, {selectedOrder.upazila},{' '}
            {selectedOrder.district}, {selectedOrder.division}
          </p>
        </div>

        <table className="w-full text-sm border-collapse border border-neutral-300">
          <thead>
            <tr className="bg-neutral-100">
              <th className="border border-neutral-300 p-2 text-left">পণ্য ও ভেরিয়েশন</th>
              <th className="border border-neutral-300 p-2 text-center">SKU</th>
              <th className="border border-neutral-300 p-2 text-center">পরিমাণ</th>
              {printMode === 'invoice' && (
                <th className="border border-neutral-300 p-2 text-right">মূল্য</th>
              )}
            </tr>
          </thead>
          <tbody>
            {selectedOrder.items.map((item, idx) => (
              <tr key={idx}>
                <td className="border border-neutral-300 p-2">
                  {item.name}
                  {item.variationLabel && (
                    <span className="block text-xs text-neutral-600">{item.variationLabel}</span>
                  )}
                </td>
                <td className="border border-neutral-300 p-2 text-center font-mono text-xs">
                  {item.sku}
                </td>
                <td className="border border-neutral-300 p-2 text-center">{item.quantity}</td>
                {printMode === 'invoice' && (
                  <td className="border border-neutral-300 p-2 text-right">
                    {formatBDT(item.unitPrice * item.quantity)}
                  </td>
                )}
              </tr>
            ))}
          </tbody>
        </table>

        {printMode === 'invoice' && (
          <div className="flex justify-end">
            <div className="w-64 space-y-1 text-sm">
              <div className="flex justify-between">
                <span>সাবটোটাল:</span>
                <span>{formatBDT(selectedOrder.subtotal)}</span>
              </div>
              <div className="flex justify-between">
                <span>ডেলিভারি চার্জ:</span>
                <span>{formatBDT(selectedOrder.deliveryCharge)}</span>
              </div>
              {selectedOrder.discountAmount ? (
                <div className="flex justify-between">
                  <span>ছাড়:</span>
                  <span>-{formatBDT(selectedOrder.discountAmount)}</span>
                </div>
              ) : null}
              <div className="flex justify-between font-bold text-base border-t pt-1">
                <span>সর্বমোট (COD):</span>
                <span>{formatBDT(selectedOrder.totalAmount)}</span>
              </div>
            </div>
          </div>
        )}
      </div>
    );
  }

  return (
    <div className="space-y-5">
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold">অর্ডার ম্যানেজমেন্ট ({filteredOrders.length})</h1>
          <p className="text-xs text-neutral-500">
            অর্ডার কনফার্ম, এডিট, স্টক সমন্বয়, Steadfast কুরিয়ার ও ইনভয়েস প্রিন্ট
          </p>
        </div>

        <div className="flex flex-wrap gap-2">
          <div className="relative">
            <Search className="w-4 h-4 text-neutral-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              placeholder="অর্ডার আইডি / ফোন / নাম..."
              className="pl-9 pr-3 py-2 text-xs rounded-xl border border-neutral-200 dark:border-neutral-700 bg-white dark:bg-neutral-900"
            />
          </div>
          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            className="px-3 py-2 text-xs rounded-xl border border-neutral-200 dark:border-neutral-700 bg-white dark:bg-neutral-900"
          >
            <option value="all">সকল স্ট্যাটাস</option>
            {Object.entries(ORDER_STATUS_META).map(([key, m]) => (
              <option key={key} value={key}>
                {m.label}
              </option>
            ))}
          </select>
        </div>
      </div>

      {/* Orders Table */}
      <div className="bg-white dark:bg-[#1b1518] border border-neutral-200 dark:border-neutral-800 rounded-xl overflow-x-auto">
        <table className="w-full text-left text-xs">
          <thead className="border-b border-neutral-200 dark:border-neutral-800 bg-neutral-50 dark:bg-neutral-900/60 text-neutral-500">
            <tr>
              <th className="py-3 px-4">অর্ডার আইডি</th>
              <th className="py-3 px-4">ক্রেতা ও মোবাইল</th>
              <th className="py-3 px-4">জেলা ও এলাকা</th>
              <th className="py-3 px-4 text-right">মোট বিল</th>
              <th className="py-3 px-4">পেমেন্ট</th>
              <th className="py-3 px-4">স্ট্যাটাস</th>
              <th className="py-3 px-4">কুরিয়ার</th>
              <th className="py-3 px-4 text-right">অ্যাকশন</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-neutral-100 dark:divide-neutral-800">
            {filteredOrders.length === 0 ? (
              <tr>
                <td colSpan={8} className="py-10 text-center text-neutral-500">
                  কোনো অর্ডার পাওয়া যায়নি।
                </td>
              </tr>
            ) : (
              filteredOrders.map((ord) => (
                <tr key={ord.id} className="hover:bg-neutral-50/70 dark:hover:bg-neutral-900/40">
                  <td className="py-3 px-4 font-mono-num font-semibold">
                    <div>{ord.orderNumber}</div>
                    <div className="text-[11px] text-neutral-400">
                      {formatFirestoreDate(ord.createdAt)}
                    </div>
                  </td>
                  <td className="py-3 px-4">
                    <div className="font-semibold text-neutral-900 dark:text-neutral-100">
                      {ord.customerName}
                    </div>
                    <div className="text-neutral-500 tabular-nums">{ord.customerPhone}</div>
                  </td>
                  <td className="py-3 px-4">
                    <div>{ord.district}</div>
                    <div className="text-neutral-500 truncate max-w-[160px]">{ord.area}</div>
                  </td>
                  <td className="py-3 px-4 text-right font-bold tabular-nums">
                    {formatBDT(ord.totalAmount)}
                  </td>
                  <td className="py-3 px-4">
                    <div className="truncate max-w-[120px]">{ord.paymentMethod}</div>
                    <div className={PAYMENT_STATUS_META[ord.paymentStatus]?.colorClass}>
                      {PAYMENT_STATUS_META[ord.paymentStatus]?.label}
                    </div>
                  </td>
                  <td className="py-3 px-4">
                    <span
                      className={`inline-block px-2.5 py-1 rounded-md border text-[11px] font-medium whitespace-nowrap ${
                        ORDER_STATUS_META[ord.status]?.colorClass || ''
                      }`}
                    >
                      {ORDER_STATUS_META[ord.status]?.label || ord.status}
                    </span>
                  </td>
                  <td className="py-3 px-4 font-mono-num">
                    {ord.consignmentId ? (
                      <div>
                        <div>CID: {ord.consignmentId}</div>
                        <div className="text-[11px] text-neutral-500">{ord.courierStatus}</div>
                      </div>
                    ) : (
                      <span className="text-neutral-400">পাঠানো হয়নি</span>
                    )}
                  </td>
                  <td className="py-3 px-4 text-right whitespace-nowrap">
                    <button
                      type="button"
                      onClick={() => openOrderModal(ord)}
                      className="px-3 py-1.5 rounded-lg bg-neutral-900 dark:bg-white text-white dark:text-neutral-900 font-medium inline-flex items-center gap-1"
                    >
                      <Eye className="w-3.5 h-3.5" />
                      <span>বিস্তারিত</span>
                    </button>
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>

      {/* Order Detail & Edit Modal */}
      {selectedOrder && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 overflow-y-auto">
          <div className="bg-white dark:bg-[#1b1518] border border-neutral-200 dark:border-neutral-800 rounded-2xl max-w-4xl w-full max-h-[90vh] overflow-y-auto p-6 space-y-5">
            <div className="flex items-center justify-between border-b border-neutral-200 dark:border-neutral-800 pb-3">
              <div>
                <h2 className="text-lg font-bold font-mono-num">
                  অর্ডার #{selectedOrder.orderNumber}
                </h2>
                <p className="text-xs text-neutral-500">
                  তৈরি হয়েছে: {formatFirestoreDate(selectedOrder.createdAt)}
                </p>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setPrintMode('invoice')}
                  className="px-3 py-1.5 rounded-lg border text-xs font-medium inline-flex items-center gap-1"
                >
                  <Printer className="w-3.5 h-3.5" />
                  <span>ইনভয়েস</span>
                </button>
                <button
                  type="button"
                  onClick={() => setPrintMode('packing')}
                  className="px-3 py-1.5 rounded-lg border text-xs font-medium inline-flex items-center gap-1"
                >
                  <Printer className="w-3.5 h-3.5" />
                  <span>প্যাকিং স্লিপ</span>
                </button>
                <button
                  type="button"
                  onClick={() => setSelectedOrder(null)}
                  className="p-2 rounded-lg hover:bg-neutral-100 dark:hover:bg-neutral-800"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>

            {actionError && (
              <div className="p-3 rounded-xl bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-800 text-xs text-rose-700 dark:text-rose-200">
                {actionError}
              </div>
            )}
            {busyMessage && (
              <div className="p-3 rounded-xl bg-sky-50 dark:bg-sky-950/40 text-xs text-sky-700 dark:text-sky-200">
                {busyMessage}
              </div>
            )}

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs">
              <div className="space-y-2">
                <label className="block font-medium">ক্রেতার নাম</label>
                <input
                  type="text"
                  value={editName}
                  onChange={(e) => setEditName(e.target.value)}
                  className="w-full px-3 py-2 rounded-lg border border-neutral-300 dark:border-neutral-700 bg-neutral-50 dark:bg-neutral-900"
                />
              </div>
              <div className="space-y-2">
                <label className="block font-medium">মোবাইল নম্বর</label>
                <input
                  type="text"
                  value={editPhone}
                  onChange={(e) => setEditPhone(e.target.value)}
                  className="w-full px-3 py-2 rounded-lg border border-neutral-300 dark:border-neutral-700 bg-neutral-50 dark:bg-neutral-900 tabular-nums"
                />
              </div>
              <div className="md:col-span-2 space-y-2">
                <label className="block font-medium">
                  বিস্তারিত ঠিকানা ({selectedOrder.area}, {selectedOrder.upazila},{' '}
                  {selectedOrder.district})
                </label>
                <input
                  type="text"
                  value={editAddress}
                  onChange={(e) => setEditAddress(e.target.value)}
                  className="w-full px-3 py-2 rounded-lg border border-neutral-300 dark:border-neutral-700 bg-neutral-50 dark:bg-neutral-900"
                />
              </div>

              <div className="space-y-2">
                <label className="block font-medium">অর্ডার স্ট্যাটাস</label>
                <select
                  value={editStatus}
                  onChange={(e) => setEditStatus(e.target.value as OrderStatus)}
                  className="w-full px-3 py-2 rounded-lg border border-neutral-300 dark:border-neutral-700 bg-neutral-50 dark:bg-neutral-900"
                >
                  {Object.entries(ORDER_STATUS_META).map(([k, m]) => (
                    <option key={k} value={k}>
                      {m.label}
                    </option>
                  ))}
                </select>
              </div>

              <div className="space-y-2">
                <label className="block font-medium">
                  পেমেন্ট স্ট্যাটাস ({selectedOrder.paymentMethod}
                  {selectedOrder.transactionId ? ` · TrxID: ${selectedOrder.transactionId}` : ''})
                </label>
                <select
                  value={editPaymentStatus}
                  onChange={(e) => setEditPaymentStatus(e.target.value as PaymentStatus)}
                  className="w-full px-3 py-2 rounded-lg border border-neutral-300 dark:border-neutral-700 bg-neutral-50 dark:bg-neutral-900"
                >
                  {Object.entries(PAYMENT_STATUS_META).map(([k, m]) => (
                    <option key={k} value={k}>
                      {m.label}
                    </option>
                  ))}
                </select>
              </div>

              <div className="space-y-2">
                <label className="block font-medium">ডেলিভারি চার্জ (৳)</label>
                <input
                  type="number"
                  value={editDeliveryCharge}
                  onChange={(e) => setEditDeliveryCharge(Number(e.target.value))}
                  className="w-full px-3 py-2 rounded-lg border border-neutral-300 dark:border-neutral-700 bg-neutral-50 dark:bg-neutral-900 tabular-nums"
                />
              </div>

              <div className="space-y-2">
                <label className="block font-medium">ইন্টারনাল নোট (শুধু অ্যাডমিন)</label>
                <input
                  type="text"
                  value={editInternalNote}
                  onChange={(e) => setEditInternalNote(e.target.value)}
                  placeholder="অর্ডার যাচাই বা কল নোট..."
                  className="w-full px-3 py-2 rounded-lg border border-neutral-300 dark:border-neutral-700 bg-neutral-50 dark:bg-neutral-900"
                />
              </div>

              <div className="md:col-span-2 space-y-2">
                <label className="block font-medium">ক্রেতার সাথে যোগাযোগের নোট</label>
                <input
                  type="text"
                  value={editCustomerNote}
                  onChange={(e) => setEditCustomerNote(e.target.value)}
                  placeholder="ক্রেতার বিশেষ অনুরোধ..."
                  className="w-full px-3 py-2 rounded-lg border border-neutral-300 dark:border-neutral-700 bg-neutral-50 dark:bg-neutral-900"
                />
              </div>
            </div>

            {/* Items & Quantity Adjustment */}
            <div className="space-y-2">
              <h3 className="text-xs font-semibold">অর্ডারকৃত পণ্যসমূহ</h3>
              <div className="border border-neutral-200 dark:border-neutral-800 rounded-xl divide-y divide-neutral-100 dark:divide-neutral-800">
                {editItems.map((item, idx) => (
                  <div key={idx} className="p-3 flex items-center justify-between gap-3 text-xs">
                    <div>
                      <p className="font-semibold">{item.name}</p>
                      <p className="text-neutral-500">
                        {item.variationLabel || item.sku} · একক মূল্য: {formatBDT(item.unitPrice)}
                      </p>
                    </div>
                    <div className="flex items-center gap-2">
                      <label className="text-neutral-500">পরিমাণ:</label>
                      <input
                        type="number"
                        min={1}
                        max={20}
                        value={item.quantity}
                        onChange={(e) => {
                          const q = Math.max(1, Number(e.target.value));
                          setEditItems((prev) =>
                            prev.map((p, i) => (i === idx ? { ...p, quantity: q } : p))
                          );
                        }}
                        className="w-16 px-2 py-1 rounded border border-neutral-300 dark:border-neutral-700 bg-neutral-50 dark:bg-neutral-900 tabular-nums"
                      />
                    </div>
                  </div>
                ))}
              </div>
            </div>

            {/* Courier & Save Controls */}
            <div className="flex flex-wrap items-center justify-between gap-3 pt-3 border-t border-neutral-200 dark:border-neutral-800">
              <div className="flex flex-wrap items-center gap-2">
                {!selectedOrder.consignmentId ? (
                  <button
                    type="button"
                    disabled={!canEditOrders || Boolean(busyMessage)}
                    onClick={() => handleSendToSteadfast(selectedOrder)}
                    className="px-4 py-2 rounded-xl bg-emerald-600 text-white text-xs font-semibold inline-flex items-center gap-1.5 hover:bg-emerald-700 disabled:opacity-50"
                  >
                    <Send className="w-3.5 h-3.5" />
                    <span>Steadfast কুরিয়ারে পাঠান</span>
                  </button>
                ) : (
                  <button
                    type="button"
                    disabled={Boolean(busyMessage)}
                    onClick={() => handleSyncSteadfastStatus(selectedOrder)}
                    className="px-4 py-2 rounded-xl border border-emerald-600 text-emerald-700 dark:text-emerald-300 text-xs font-semibold inline-flex items-center gap-1.5"
                  >
                    <RefreshCw className="w-3.5 h-3.5" />
                    <span>
                      Steadfast স্ট্যাটাস আপডেট ({selectedOrder.consignmentId})
                    </span>
                  </button>
                )}
              </div>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  disabled={!canEditOrders || Boolean(busyMessage)}
                  onClick={handleSaveOrderChanges}
                  className="px-5 py-2.5 rounded-xl bg-rose-700 text-white text-xs font-semibold inline-flex items-center gap-1.5 hover:bg-rose-800 disabled:opacity-50"
                >
                  <CheckCircle2 className="w-4 h-4" />
                  <span>পরিবর্তন সেভ করুন</span>
                </button>
              </div>
            </div>

            {/* Activity Log */}
            {selectedOrder.activityLog && selectedOrder.activityLog.length > 0 && (
              <div className="pt-3 border-t border-neutral-200 dark:border-neutral-800 space-y-2">
                <h3 className="text-xs font-semibold flex items-center gap-1.5">
                  <Truck className="w-3.5 h-3.5" />
                  <span>অর্ডার অ্যাক্টিভিটি লগ</span>
                </h3>
                <div className="space-y-1.5 max-h-36 overflow-y-auto text-[11px] text-neutral-600 dark:text-neutral-400">
                  {selectedOrder.activityLog.map((entry, idx) => (
                    <div key={idx} className="flex justify-between gap-4 py-1 border-b border-neutral-100 dark:border-neutral-800/60">
                      <span>
                        <strong>{entry.actor}:</strong> {entry.note}
                      </span>
                      <span className="tabular-nums shrink-0">
                        {new Date(entry.timestamp).toLocaleString('bn-BD')}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
