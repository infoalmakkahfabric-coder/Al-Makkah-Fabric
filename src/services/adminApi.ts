import {
  addDoc,
  collection,
  doc,
  getDoc,
  runTransaction,
  serverTimestamp,
  setDoc,
  writeBatch,
} from 'firebase/firestore';
import { db } from '../lib/firebase';
import {
  CustomerCategory,
  CustomerRecord,
  Order,
  OrderStatus,
  Product,
  SiteSettings,
} from '../types/ecommerce';
import { OperationType, handleFirestoreError } from '../utils/firestoreErrors';
import { safeFetchJson } from '../utils/safeFetchJson';

export async function logAdminAudit(params: {
  actorUid: string;
  actorEmail: string;
  action: string;
  targetType: string;
  targetId?: string;
  details?: string;
}) {
  try {
    const id = `aud_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
    await setDoc(doc(db, 'audit_logs', id), {
      actorUid: params.actorUid,
      actorEmail: params.actorEmail,
      action: params.action.slice(0, 120),
      targetType: params.targetType.slice(0, 80),
      ...(params.targetId ? { targetId: params.targetId.slice(0, 128) } : {}),
      ...(params.details ? { details: params.details.slice(0, 1000) } : {}),
      createdAt: serverTimestamp(),
    });
  } catch (err) {
    console.warn('Audit log write failed:', err);
  }
}

export async function saveDraftSettings(settings: SiteSettings) {
  try {
    await setDoc(doc(db, 'site_settings', 'draft'), {
      ...settings,
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, 'site_settings/draft');
  }
}

export async function publishSiteSettings(settings: SiteSettings) {
  try {
    const currentPub = await getDoc(doc(db, 'site_settings', 'published'));
    const batch = writeBatch(db);
    if (currentPub.exists()) {
      batch.set(doc(db, 'site_settings', 'previous_published'), {
        ...(currentPub.data() as SiteSettings),
        updatedAt: serverTimestamp(),
      });
    }
    batch.set(doc(db, 'site_settings', 'published'), {
      ...settings,
      updatedAt: serverTimestamp(),
    });
    batch.set(doc(db, 'site_settings', 'draft'), {
      ...settings,
      updatedAt: serverTimestamp(),
    });
    await batch.commit();
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, 'site_settings/published');
  }
}

export async function rollbackPublishedSettings(): Promise<SiteSettings | null> {
  try {
    const prevSnap = await getDoc(doc(db, 'site_settings', 'previous_published'));
    if (!prevSnap.exists()) return null;
    const prevData = prevSnap.data() as SiteSettings;
    await setDoc(doc(db, 'site_settings', 'published'), {
      ...prevData,
      updatedAt: serverTimestamp(),
    });
    await setDoc(doc(db, 'site_settings', 'draft'), {
      ...prevData,
      updatedAt: serverTimestamp(),
    });
    return prevData;
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, 'site_settings/rollback');
  }
}

export async function applyOrderStockTransaction(params: {
  order: Order;
  mode: 'deduct' | 'restore';
  actorEmail: string;
}) {
  const { order, mode, actorEmail } = params;
  const factor = mode === 'deduct' ? -1 : 1;

  for (const item of order.items) {
    const prodRef = doc(db, 'products', item.productId);
    let prevStock = 0;
    let nextStock = 0;

    await runTransaction(db, async (tx) => {
      const snap = await tx.get(prodRef);
      if (!snap.exists()) return;
      const prod = snap.data() as Product;
      prevStock = prod.stockQuantity;

      const updatedVariations = (prod.variations || []).map((v) => {
        if (item.variationId && v.id === item.variationId) {
          const calc = v.stock + factor * item.quantity;
          if (mode === 'deduct' && calc < 0) {
            throw new Error(`"${prod.name}" (${v.colorName}) এর স্টক পর্যাপ্ত নেই।`);
          }
          return { ...v, stock: Math.max(0, calc) };
        }
        return v;
      });

      const calcTotal = prod.stockQuantity + factor * item.quantity;
      if (mode === 'deduct' && calcTotal < 0) {
        throw new Error(`"${prod.name}" এর স্টক পর্যাপ্ত নেই।`);
      }
      nextStock = Math.max(0, calcTotal);

      tx.update(prodRef, {
        stockQuantity: nextStock,
        variations: updatedVariations,
        isAvailable: nextStock > 0,
        updatedAt: serverTimestamp(),
      });
    });

    await addDoc(collection(db, 'stock_logs'), {
      productId: item.productId,
      productName: item.name,
      ...(item.variationLabel ? { variationLabel: item.variationLabel } : {}),
      delta: factor * item.quantity,
      previousStock: prevStock,
      newStock: nextStock,
      reason:
        mode === 'deduct'
          ? `অর্ডার #${order.orderNumber} কনফার্মড (অটো স্টক কর্তন)`
          : `অর্ডার #${order.orderNumber} বাতিল/রিটার্ন (স্টক ফেরত)`,
      orderId: order.id,
      actorEmail,
      createdAt: serverTimestamp(),
    });
  }
}

export async function syncCustomerFromOrders(orders: Order[]) {
  const grouped = new Map<string, Order[]>();
  for (const ord of orders) {
    const phoneKey = ord.customerPhone.replace(/[^0-9]/g, '');
    if (!phoneKey) continue;
    const list = grouped.get(phoneKey) || [];
    list.push(ord);
    grouped.set(phoneKey, list);
  }

  for (const [phoneKey, list] of grouped.entries()) {
    const latest = list[0];
    const totalOrders = list.length;
    const deliveredOrders = list.filter((o) => o.status === 'delivered').length;
    const cancelledOrders = list.filter((o) => o.status === 'cancelled' || o.status === 'returned').length;
    const totalSpending = list
      .filter((o) => o.status !== 'cancelled' && o.status !== 'returned' && o.status !== 'refunded')
      .reduce((s, o) => s + o.totalAmount, 0);

    let category: CustomerCategory = 'new';
    if (totalSpending >= 12000 || deliveredOrders >= 4) category = 'vip';
    else if (totalOrders >= 3) category = 'repeat';
    else if (totalOrders === 2) category = 'regular';

    const existingRef = doc(db, 'customers', phoneKey);
    const existingSnap = await getDoc(existingRef);
    const existingData = existingSnap.exists() ? (existingSnap.data() as CustomerRecord) : null;

    // Preserve admin's manual category override if set to manual_review or high_cancellation
    const finalCategory =
      existingData?.category === 'manual_review' || existingData?.category === 'high_cancellation'
        ? existingData.category
        : category;

    await setDoc(existingRef, {
      name: latest.customerName,
      phone: latest.customerPhone,
      lastAddress: `${latest.addressDetails}, ${latest.area || ''}, ${latest.district}`,
      division: latest.division,
      district: latest.district,
      category: finalCategory,
      totalOrders,
      deliveredOrders,
      cancelledOrders,
      totalSpending,
      ...(existingData?.notes ? { notes: existingData.notes } : {}),
      lastOrderAt: latest.createdAt || serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  }
}

export async function callAdminApi<T = unknown>(
  token: string,
  path: string,
  method: 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE' = 'GET',
  body?: unknown
): Promise<T> {
  if (!token || !token.trim()) {
    throw new Error('অ্যাডমিন অথেনটিকেশন টোকেন পাওয়া যায়নি। অনুগ্রহ করে আবার লগইন করুন।');
  }

  return safeFetchJson<T>(path, {
    method,
    headers: {
      Authorization: `Bearer ${token}`,
      Accept: 'application/json',
      ...(body !== undefined ? { 'Content-Type': 'application/json' } : {}),
    },
    ...(body !== undefined ? { body: JSON.stringify(body) } : {}),
  });
}

export async function dispatchOrderNotification(params: {
  token: string;
  order: Order;
  event: OrderStatus | 'order_received';
  settings: SiteSettings;
}) {
  const { token, order, event, settings } = params;
  const tpl = settings.notificationsConfig?.templates.find(
    (t) => t.event === event && t.enabled
  );
  if (!tpl) return;

  const message = tpl.template
    .replace('{name}', order.customerName)
    .replace('{orderNumber}', order.orderNumber)
    .replace('{total}', String(order.totalAmount))
    .replace('{consignmentId}', order.consignmentId || 'N/A');

  try {
    const resp = await callAdminApi<{ sent: boolean; providerMessage: string }>(
      token,
      '/api/admin/notifications/send',
      'POST',
      {
        channel: tpl.channel,
        recipient: order.customerPhone,
        message,
        subject: `অর্ডার #${order.orderNumber} আপডেট`,
      }
    );

    await addDoc(collection(db, 'notifications_log'), {
      orderId: order.id,
      channel: tpl.channel,
      recipient: order.customerPhone,
      event,
      status: resp.sent ? 'sent' : 'failed',
      providerMessage: (resp.providerMessage || '').slice(0, 400),
      createdAt: serverTimestamp(),
    });
  } catch (err) {
    await addDoc(collection(db, 'notifications_log'), {
      orderId: order.id,
      channel: tpl.channel,
      recipient: order.customerPhone,
      event,
      status: 'failed',
      providerMessage: err instanceof Error ? err.message.slice(0, 400) : 'Error',
      createdAt: serverTimestamp(),
    });
  }
}

export async function sendOrderWebPush(params: {
  token: string;
  orderNumber: string;
  customerPhone: string;
  customerName?: string;
  title: string;
  body: string;
}): Promise<{ ok: boolean; sentCount?: number; failedCount?: number }> {
  try {
    return await callAdminApi<{ ok: boolean; sentCount?: number; failedCount?: number }>(
      params.token,
      '/api/admin/push/order-update',
      'POST',
      {
        orderNumber: params.orderNumber,
        customerPhone: params.customerPhone,
        customerName: params.customerName,
        title: params.title,
        body: params.body,
      }
    );
  } catch {
    return { ok: false };
  }
}

export async function sendBroadcastWebPush(params: {
  token: string;
  title: string;
  body: string;
  url?: string;
  image?: string;
  category: 'offer' | 'order' | 'product' | 'store' | 'broadcast' | 'courier';
  audience?: 'all' | 'admins';
}): Promise<{ ok: boolean; targetCount?: number; sentCount?: number; failedCount?: number }> {
  try {
    return await callAdminApi<{
      ok: boolean;
      targetCount?: number;
      sentCount?: number;
      failedCount?: number;
    }>(params.token, '/api/admin/push/broadcast', 'POST', {
      title: params.title,
      body: params.body,
      url: params.url || '/',
      ...(params.image ? { image: params.image } : {}),
      category: params.category,
      audience: params.audience || 'all',
    });
  } catch {
    return { ok: false };
  }
}
