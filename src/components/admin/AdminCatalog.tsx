import React, { useState } from 'react';
import {
  AlertTriangle,
  Check,
  Copy,
  Edit3,
  Plus,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import {
  addDoc,
  collection,
  deleteDoc,
  doc,
  runTransaction,
  serverTimestamp,
  setDoc,
  updateDoc,
} from 'firebase/firestore';
import { useAuth } from '../../context/AuthContext';
import { db } from '../../lib/firebase';
import {
  callAdminApi,
  logAdminAudit,
  publishSiteSettings,
  sendBroadcastWebPush,
} from '../../services/adminApi';
import {
  Category,
  Product,
  ProductVariation,
  SiteSettings,
  StockLog,
} from '../../types/ecommerce';
import { formatBDT, formatFirestoreDate, slugify } from '../../utils/formatters';
import { SafeImage } from '../storefront/SafeImage';

interface AdminCatalogProps {
  mode: 'products' | 'categories' | 'inventory';
  products: Product[];
  categories: Category[];
  stockLogs: StockLog[];
  siteSettings: SiteSettings;
}

export function AdminCatalog({
  mode,
  products,
  categories,
  stockLogs,
  siteSettings,
}: AdminCatalogProps) {
  const { adminProfile, getToken, hasRole } = useAuth();
  const canEdit = hasRole(['super_admin', 'manager', 'inventory_manager']);
  const isSuper = hasRole(['super_admin']);

  // Product modal state
  const [editingProduct, setEditingProduct] = useState<Product | null>(null);
  const [showProdModal, setShowProdModal] = useState(false);
  const [prodName, setProdName] = useState('');
  const [prodSku, setProdSku] = useState('');
  const [prodSlug, setProdSlug] = useState('');
  const [prodDesc, setProdDesc] = useState('');
  const [prodCatId, setProdCatId] = useState('');
  const [prodRegPrice, setProdRegPrice] = useState(3200);
  const [prodDiscPrice, setProdDiscPrice] = useState<number | ''>(2750);
  const [prodImages, setProdImages] = useState<string[]>([
    '/src/assets/images/product_jamdani_rose_1796172780657.jpg',
  ]);
  const [newImageUrl, setNewImageUrl] = useState('');
  const [prodVideoUrl, setProdVideoUrl] = useState('');
  const [prodStock, setProdStock] = useState(15);
  const [prodAvailable, setProdAvailable] = useState(true);
  const [prodFeatured, setProdFeatured] = useState(true);
  const [prodNewArrival, setProdNewArrival] = useState(true);
  const [prodBestSeller, setProdBestSeller] = useState(false);
  const [prodTrending, setProdTrending] = useState(false);
  const [prodSeoTitle, setProdSeoTitle] = useState('');
  const [prodSeoDesc, setProdSeoDesc] = useState('');
  const [prodVariations, setProdVariations] = useState<ProductVariation[]>([]);
  const [uploadingImg, setUploadingImg] = useState(false);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [notifyCustomersOnSave, setNotifyCustomersOnSave] = useState(
    siteSettings.notificationsConfig?.webPush?.notifyOnProductChanges ?? true
  );

  // Category state
  const [catName, setCatName] = useState('');
  const [catSlug, setCatSlug] = useState('');
  const [catDesc, setCatDesc] = useState('');
  const [editingCatId, setEditingCatId] = useState<string | null>(null);

  // Inventory manual adjust state
  const [adjustProdId, setAdjustProdId] = useState<string>('');
  const [adjustDelta, setAdjustDelta] = useState<number>(5);
  const [adjustReason, setAdjustReason] = useState('নতুন স্টক যোগ');
  const [invRules, setInvRules] = useState(siteSettings.inventoryRules);

  const openNewProduct = () => {
    setEditingProduct(null);
    setProdName('');
    setProdSku(`NM-${Math.floor(100 + Math.random() * 900)}`);
    setProdSlug(`three-piece-${Date.now().toString().slice(-4)}`);
    setProdDesc('');
    setProdCatId(categories[0]?.id || 'cat-jamdani');
    setProdRegPrice(3200);
    setProdDiscPrice(2690);
    setProdImages(['/src/assets/images/product_jamdani_rose_1796172780657.jpg']);
    setProdVideoUrl('');
    setProdStock(20);
    setProdAvailable(true);
    setProdFeatured(true);
    setProdNewArrival(true);
    setProdBestSeller(false);
    setProdTrending(false);
    setProdSeoTitle('');
    setProdSeoDesc('');
    setProdVariations([
      {
        id: `var_${Date.now()}`,
        designName: 'ক্লাসিক ডিজাইন',
        colorName: 'ব্লাশ রোজ',
        colorHex: '#f4c2c2',
        size: 'ফ্রি সাইজ',
        fabric: 'প্রিমিয়াম কটন',
        stock: 20,
      },
    ]);
    setShowProdModal(true);
  };

  const openEditProduct = (p: Product) => {
    setEditingProduct(p);
    setProdName(p.name);
    setProdSku(p.sku);
    setProdSlug(p.slug);
    setProdDesc(p.description);
    setProdCatId(p.categoryId);
    setProdRegPrice(p.regularPrice);
    setProdDiscPrice(p.discountedPrice ?? '');
    setProdImages(p.images?.length ? p.images : ['/src/assets/images/product_jamdani_rose_1796172780657.jpg']);
    setProdVideoUrl(p.videoUrl || '');
    setProdStock(p.stockQuantity);
    setProdAvailable(p.isAvailable);
    setProdFeatured(p.isFeatured);
    setProdNewArrival(p.isNewArrival);
    setProdBestSeller(p.isBestSeller);
    setProdTrending(p.isTrending);
    setProdSeoTitle(p.seoTitle || '');
    setProdSeoDesc(p.seoDescription || '');
    setProdVariations(p.variations || []);
    setShowProdModal(true);
  };

  const handleImageFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type)) {
      return;
    }
    setUploadingImg(true);
    try {
      const token = await getToken();
      if (!token) return;
      const base64Data = await new Promise<string>((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve(String(reader.result));
        reader.onerror = reject;
        reader.readAsDataURL(file);
      });
      const resp = await callAdminApi<{ url: string }>(token, '/api/admin/upload-image', 'POST', {
        filename: file.name,
        mimeType: file.type,
        base64Data,
      });
      setProdImages((prev) => [...prev, resp.url]);
    } catch (err) {
      console.error('Upload failed:', err);
    } finally {
      setUploadingImg(false);
    }
  };

  const handleSaveProduct = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!adminProfile || !canEdit) return;
    setSaving(true);
    try {
      const cat = categories.find((c) => c.id === prodCatId);
      const totalVarStock =
        prodVariations.length > 0
          ? prodVariations.reduce((s, v) => s + (Number(v.stock) || 0), 0)
          : Number(prodStock);
      const finalSlug = slugify(prodSlug || prodSku);
      const id = editingProduct?.id || finalSlug;

      const payload: Record<string, unknown> = {
        sku: prodSku.trim(),
        slug: finalSlug,
        name: prodName.trim(),
        description: prodDesc.trim(),
        categoryId: prodCatId,
        categoryName: cat?.name || 'থ্রি-পিস',
        regularPrice: Number(prodRegPrice),
        ...(prodDiscPrice !== '' && Number(prodDiscPrice) > 0
          ? { discountedPrice: Number(prodDiscPrice) }
          : {}),
        stockQuantity: totalVarStock,
        isAvailable: prodAvailable && totalVarStock > 0,
        isFeatured: prodFeatured,
        isNewArrival: prodNewArrival,
        isBestSeller: prodBestSeller,
        isTrending: prodTrending,
        images: prodImages.length ? prodImages : ['/src/assets/images/product_jamdani_rose_1796172780657.jpg'],
        ...(prodVideoUrl.trim() ? { videoUrl: prodVideoUrl.trim() } : {}),
        variations: prodVariations,
        ...(prodSeoTitle.trim() ? { seoTitle: prodSeoTitle.trim() } : {}),
        ...(prodSeoDesc.trim() ? { seoDescription: prodSeoDesc.trim() } : {}),
        ...(editingProduct?.landingConfig ? { landingConfig: editingProduct.landingConfig } : {}),
        updatedAt: serverTimestamp(),
      };

      if (editingProduct) {
        await updateDoc(doc(db, 'products', id), payload);
      } else {
        await setDoc(doc(db, 'products', id), {
          ...payload,
          createdAt: serverTimestamp(),
        });
      }

      await logAdminAudit({
        actorUid: adminProfile.uid,
        actorEmail: adminProfile.email,
        action: editingProduct ? 'পণ্য আপডেট' : 'নতুন পণ্য যোগ',
        targetType: 'product',
        targetId: id,
        details: prodName,
      });

      if (
        notifyCustomersOnSave &&
        (siteSettings.notificationsConfig?.webPush?.notifyOnProductChanges ?? true) &&
        prodAvailable &&
        totalVarStock > 0
      ) {
        const token = await getToken();
        if (token) {
          const finalPrice =
            prodDiscPrice !== '' && Number(prodDiscPrice) > 0
              ? Number(prodDiscPrice)
              : Number(prodRegPrice);
          const hasDiscount = prodDiscPrice !== '' && Number(prodDiscPrice) < Number(prodRegPrice);
          const pushTitle = editingProduct
            ? hasDiscount
              ? `স্পেশাল মূল্য ছাড়: ${prodName.trim()}`
              : `কালেকশন আপডেট: ${prodName.trim()}`
            : `নতুন থ্রি-পিস এসেছে: ${prodName.trim()}`;
          const pushBody = hasDiscount
            ? `এখন পাচ্ছেন মাত্র ${formatBDT(finalPrice)} (আগের মূল্য ${formatBDT(Number(prodRegPrice))})! স্টক: ${totalVarStock} টি।`
            : `মূল্য: ${formatBDT(finalPrice)} · স্টকে রয়েছে ${totalVarStock} টি। এখনই দেখুন!`;
          void sendBroadcastWebPush({
            token,
            title: pushTitle,
            body: pushBody,
            url: `/product/${finalSlug}`,
            image: prodImages[0],
            category: 'product',
          });
        }
      }

      setShowProdModal(false);
    } catch (err) {
      console.error('Save product failed:', err);
    } finally {
      setSaving(false);
    }
  };

  const handleDeleteProduct = async (p: Product) => {
    if (!isSuper || !adminProfile) return;
    await deleteDoc(doc(db, 'products', p.id));
    await logAdminAudit({
      actorUid: adminProfile.uid,
      actorEmail: adminProfile.email,
      action: 'পণ্য ডিলিট',
      targetType: 'product',
      targetId: p.id,
      details: p.name,
    });
  };

  const handleSaveCategory = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!canEdit || !adminProfile || !catName.trim()) return;
    const slug = slugify(catSlug || catName);
    const id = editingCatId || `cat-${slug}`;
    if (editingCatId) {
      await updateDoc(doc(db, 'categories', id), {
        name: catName.trim(),
        slug,
        description: catDesc.trim(),
      });
    } else {
      await setDoc(doc(db, 'categories', id), {
        name: catName.trim(),
        slug,
        description: catDesc.trim(),
        sortOrder: categories.length + 1,
        isActive: true,
        createdAt: serverTimestamp(),
      });
    }
    setCatName('');
    setCatSlug('');
    setCatDesc('');
    setEditingCatId(null);
  };

  const handleManualStockAdjust = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!canEdit || !adminProfile || !adjustProdId) return;
    const prodRef = doc(db, 'products', adjustProdId);
    let prevStock = 0;
    let nextStock = 0;
    let prodName = '';

    await runTransaction(db, async (tx) => {
      const snap = await tx.get(prodRef);
      if (!snap.exists()) return;
      const p = snap.data() as Product;
      prodName = p.name;
      prevStock = p.stockQuantity;
      nextStock = Math.max(0, prevStock + adjustDelta);
      tx.update(prodRef, {
        stockQuantity: nextStock,
        isAvailable: nextStock > 0,
        updatedAt: serverTimestamp(),
      });
    });

    await addDoc(collection(db, 'stock_logs'), {
      productId: adjustProdId,
      productName: prodName || adjustProdId,
      delta: adjustDelta,
      previousStock: prevStock,
      newStock: nextStock,
      reason: adjustReason.trim() || 'ম্যানুয়াল স্টক আপডেট',
      actorEmail: adminProfile.email,
      createdAt: serverTimestamp(),
    });

    if (
      adjustDelta > 0 &&
      (siteSettings.notificationsConfig?.webPush?.notifyOnProductChanges ?? true)
    ) {
      const token = await getToken();
      const targetProd = products.find((p) => p.id === adjustProdId);
      if (token && targetProd) {
        void sendBroadcastWebPush({
          token,
          title: `রিস্টক হয়েছে: ${targetProd.name}`,
          body: `পছন্দের থ্রি-পিসটি আবার স্টকে এসেছে (বর্তমান স্টক: ${nextStock} টি)। ফুরিয়ে যাওয়ার আগেই অর্ডার করুন!`,
          url: `/product/${targetProd.slug}`,
          image: targetProd.images?.[0],
          category: 'product',
        });
      }
    }
  };

  // CATEGORIES VIEW
  if (mode === 'categories') {
    return (
      <div className="space-y-6">
        <h1 className="text-xl font-bold">ক্যাটাগরি ম্যানেজমেন্ট</h1>

        <form
          onSubmit={handleSaveCategory}
          className="p-5 rounded-xl bg-white dark:bg-[#1b1518] border border-neutral-200 dark:border-neutral-800 grid grid-cols-1 sm:grid-cols-4 gap-3 items-end"
        >
          <div>
            <label className="block text-xs font-medium mb-1">ক্যাটাগরির নাম *</label>
            <input
              type="text"
              required
              value={catName}
              onChange={(e) => setCatName(e.target.value)}
              placeholder="যেমন: পার্টি মসলিন"
              className="w-full px-3 py-2 text-xs rounded-lg border border-neutral-300 dark:border-neutral-700 bg-neutral-50 dark:bg-neutral-900"
            />
          </div>
          <div>
            <label className="block text-xs font-medium mb-1">URL স্লাগ (ইংরেজি)</label>
            <input
              type="text"
              value={catSlug}
              onChange={(e) => setCatSlug(e.target.value)}
              placeholder="party-muslin"
              className="w-full px-3 py-2 text-xs rounded-lg border border-neutral-300 dark:border-neutral-700 bg-neutral-50 dark:bg-neutral-900"
            />
          </div>
          <div>
            <label className="block text-xs font-medium mb-1">বিবরণ</label>
            <input
              type="text"
              value={catDesc}
              onChange={(e) => setCatDesc(e.target.value)}
              placeholder="সংক্ষিপ্ত বিবরণ..."
              className="w-full px-3 py-2 text-xs rounded-lg border border-neutral-300 dark:border-neutral-700 bg-neutral-50 dark:bg-neutral-900"
            />
          </div>
          <button
            type="submit"
            disabled={!canEdit}
            className="px-4 py-2 rounded-lg bg-rose-700 text-white text-xs font-semibold hover:bg-rose-800 disabled:opacity-50"
          >
            {editingCatId ? 'আপডেট করুন' : 'ক্যাটাগরি যোগ করুন'}
          </button>
        </form>

        <div className="bg-white dark:bg-[#1b1518] border border-neutral-200 dark:border-neutral-800 rounded-xl divide-y divide-neutral-100 dark:divide-neutral-800">
          {categories.map((c) => (
            <div key={c.id} className="p-4 flex items-center justify-between gap-4 text-xs">
              <div>
                <p className="font-semibold text-sm">{c.name}</p>
                <p className="text-neutral-500">/{c.slug} · {c.description || 'কোনো বিবরণ নেই'}</p>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={async () => {
                    await updateDoc(doc(db, 'categories', c.id), { isActive: !c.isActive });
                  }}
                  className={`px-2.5 py-1 rounded-md border ${
                    c.isActive ? 'border-emerald-300 text-emerald-700' : 'border-neutral-300 text-neutral-500'
                  }`}
                >
                  {c.isActive ? 'সক্রিয়' : 'নিষ্ক্রিয়'}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setEditingCatId(c.id);
                    setCatName(c.name);
                    setCatSlug(c.slug);
                    setCatDesc(c.description || '');
                  }}
                  className="p-1.5 rounded-lg hover:bg-neutral-100 dark:hover:bg-neutral-800"
                >
                  <Edit3 className="w-4 h-4" />
                </button>
                {isSuper && (
                  <button
                    type="button"
                    onClick={() => deleteDoc(doc(db, 'categories', c.id))}
                    className="p-1.5 rounded-lg text-rose-600 hover:bg-rose-50"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                )}
              </div>
            </div>
          ))}
        </div>
      </div>
    );
  }

  // INVENTORY VIEW
  if (mode === 'inventory') {
    const threshold = invRules?.lowStockThreshold ?? 5;
    const alerts = products.filter((p) => p.stockQuantity <= threshold || !p.isAvailable);

    return (
      <div className="space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h1 className="text-xl font-bold">স্টক ও ইনভেন্টরি ম্যানেজমেন্ট</h1>
            <p className="text-xs text-neutral-500">
              ভেরিয়েশন-ভিত্তিক স্টক, অটো-ডিডাক্ট নিয়ম ও স্টক পরিবর্তনের ইতিহাস
            </p>
          </div>
        </div>

        {alerts.length > 0 && (
          <div className="p-4 rounded-xl bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-800 space-y-2">
            <h2 className="text-xs font-bold text-amber-800 dark:text-amber-300 flex items-center gap-1.5">
              <AlertTriangle className="w-4 h-4" />
              <span>লো-স্টক / আউট-অব-স্টক সতর্কতা ({alerts.length} টি পণ্য)</span>
            </h2>
            <div className="flex flex-wrap gap-2 text-xs">
              {alerts.map((p) => (
                <span key={p.id} className="px-2.5 py-1 rounded-lg bg-white dark:bg-neutral-900 border border-amber-200 dark:border-amber-800">
                  {p.name}: <strong>{p.stockQuantity} টি</strong>
                </span>
              ))}
            </div>
          </div>
        )}

        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          {/* Manual Stock Update */}
          <form
            onSubmit={handleManualStockAdjust}
            className="p-5 rounded-xl bg-white dark:bg-[#1b1518] border border-neutral-200 dark:border-neutral-800 space-y-3"
          >
            <h2 className="text-sm font-semibold">ম্যানুয়াল স্টক সমন্বয় (+/-)</h2>
            <select
              required
              value={adjustProdId}
              onChange={(e) => setAdjustProdId(e.target.value)}
              className="w-full px-3 py-2 text-xs rounded-lg border border-neutral-300 dark:border-neutral-700 bg-neutral-50 dark:bg-neutral-900"
            >
              <option value="">পণ্য নির্বাচন করুন...</option>
              {products.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name} (বর্তমান স্টক: {p.stockQuantity})
                </option>
              ))}
            </select>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-[11px] text-neutral-500 mb-1">পরিমাণ (+/-)</label>
                <input
                  type="number"
                  value={adjustDelta}
                  onChange={(e) => setAdjustDelta(Number(e.target.value))}
                  className="w-full px-3 py-2 text-xs rounded-lg border border-neutral-300 dark:border-neutral-700 bg-neutral-50 dark:bg-neutral-900 tabular-nums"
                />
              </div>
              <div>
                <label className="block text-[11px] text-neutral-500 mb-1">কারণ</label>
                <input
                  type="text"
                  value={adjustReason}
                  onChange={(e) => setAdjustReason(e.target.value)}
                  className="w-full px-3 py-2 text-xs rounded-lg border border-neutral-300 dark:border-neutral-700 bg-neutral-50 dark:bg-neutral-900"
                />
              </div>
            </div>
            <button
              type="submit"
              disabled={!canEdit}
              className="px-4 py-2 rounded-lg bg-rose-700 text-white text-xs font-semibold"
            >
              স্টক আপডেট করুন
            </button>
          </form>

          {/* Configurable Stock Rules */}
          <div className="p-5 rounded-xl bg-white dark:bg-[#1b1518] border border-neutral-200 dark:border-neutral-800 space-y-3 text-xs">
            <h2 className="text-sm font-semibold">অটো স্টক রুলস সেটিংস</h2>
            <label className="flex items-center gap-2">
              <input
                type="checkbox"
                checked={invRules.autoDeductOnConfirm}
                onChange={(e) =>
                  setInvRules({ ...invRules, autoDeductOnConfirm: e.target.checked })
                }
              />
              <span>অর্ডার কনফার্ম করলে স্বয়ংক্রিয়ভাবে স্টক কাটবে</span>
            </label>
            <label className="flex items-center gap-2">
              <input
                type="checkbox"
                checked={invRules.autoRestoreOnCancel}
                onChange={(e) =>
                  setInvRules({ ...invRules, autoRestoreOnCancel: e.target.checked })
                }
              />
              <span>অর্ডার বাতিল বা রিটার্ন হলে স্বয়ংক্রিয়ভাবে স্টক ফেরত আসবে</span>
            </label>
            <div>
              <label className="block text-[11px] text-neutral-500 mb-1">
                লো-স্টক সতর্কতা সীমা (সংখ্যা)
              </label>
              <input
                type="number"
                min={1}
                value={invRules.lowStockThreshold}
                onChange={(e) =>
                  setInvRules({ ...invRules, lowStockThreshold: Number(e.target.value) })
                }
                className="w-28 px-3 py-1.5 rounded-lg border border-neutral-300 dark:border-neutral-700 bg-neutral-50 dark:bg-neutral-900 tabular-nums"
              />
            </div>
            <button
              type="button"
              onClick={async () => {
                await publishSiteSettings({ ...siteSettings, inventoryRules: invRules });
              }}
              className="px-4 py-2 rounded-lg bg-neutral-900 dark:bg-white text-white dark:text-neutral-900 font-semibold"
            >
              নিয়ম সেভ করুন
            </button>
          </div>
        </div>

        {/* Stock History */}
        <div className="bg-white dark:bg-[#1b1518] border border-neutral-200 dark:border-neutral-800 rounded-xl overflow-x-auto">
          <div className="px-4 py-3 border-b border-neutral-200 dark:border-neutral-800 font-semibold text-xs">
            স্টক পরিবর্তনের ইতিহাস (Stock Logs)
          </div>
          <table className="w-full text-left text-xs">
            <thead className="bg-neutral-50 dark:bg-neutral-900/60 text-neutral-500">
              <tr>
                <th className="py-2.5 px-4">সময়</th>
                <th className="py-2.5 px-4">পণ্য</th>
                <th className="py-2.5 px-4 text-right">পরিবর্তন</th>
                <th className="py-2.5 px-4 text-right">পূর্ববর্তী → নতুন</th>
                <th className="py-2.5 px-4">কারণ ও অ্যাডমিন</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-neutral-100 dark:divide-neutral-800">
              {stockLogs.length === 0 ? (
                <tr>
                  <td colSpan={5} className="py-8 text-center text-neutral-500">
                    এখনো কোনো স্টক পরিবর্তনের লগ নেই।
                  </td>
                </tr>
              ) : (
                stockLogs.slice(0, 30).map((log) => (
                  <tr key={log.id}>
                    <td className="py-2.5 px-4 text-neutral-500 whitespace-nowrap">
                      {formatFirestoreDate(log.createdAt)}
                    </td>
                    <td className="py-2.5 px-4 font-medium">
                      {log.productName}
                      {log.variationLabel && (
                        <span className="block text-[11px] text-neutral-500">{log.variationLabel}</span>
                      )}
                    </td>
                    <td
                      className={`py-2.5 px-4 text-right font-bold tabular-nums ${
                        log.delta >= 0 ? 'text-emerald-600' : 'text-rose-600'
                      }`}
                    >
                      {log.delta >= 0 ? `+${log.delta}` : log.delta}
                    </td>
                    <td className="py-2.5 px-4 text-right tabular-nums">
                      {log.previousStock} → {log.newStock}
                    </td>
                    <td className="py-2.5 px-4">
                      <div>{log.reason}</div>
                      <div className="text-[11px] text-neutral-400">{log.actorEmail}</div>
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

  // PRODUCTS VIEW
  return (
    <div className="space-y-5">
      <div className="flex items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold">পণ্য ও ভেরিয়েশন ম্যানেজমেন্ট ({products.length})</h1>
          <p className="text-xs text-neutral-500">
            নতুন থ্রি-পিস যোগ, ডিজাইন/কালার/সাইজ ভেরিয়েশন ও মার্কেটিং শেয়ার লিংক
          </p>
        </div>
        <button
          type="button"
          disabled={!canEdit}
          onClick={openNewProduct}
          className="px-4 py-2.5 rounded-xl bg-rose-700 text-white text-xs font-semibold inline-flex items-center gap-1.5 hover:bg-rose-800 disabled:opacity-50"
        >
          <Plus className="w-4 h-4" />
          <span>নতুন থ্রি-পিস যোগ করুন</span>
        </button>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
        {products.map((p) => (
          <div
            key={p.id}
            className="bg-white dark:bg-[#1b1518] border border-neutral-200 dark:border-neutral-800 rounded-xl overflow-hidden flex flex-col"
          >
            <div className="aspect-[4/3] bg-stone-100 dark:bg-neutral-900">
              <SafeImage src={p.images[0]} alt={p.name} />
            </div>
            <div className="p-4 flex-1 flex flex-col justify-between space-y-3 text-xs">
              <div className="space-y-1">
                <div className="flex items-center justify-between text-neutral-500">
                  <span className="font-mono-num">{p.sku}</span>
                  <span>স্টক: {p.stockQuantity} টি</span>
                </div>
                <h3 className="text-sm font-semibold line-clamp-2">{p.name}</h3>
                <p className="font-bold text-rose-700 dark:text-rose-300 tabular-nums">
                  {formatBDT(p.discountedPrice ?? p.regularPrice)}
                  {p.discountedPrice && p.discountedPrice < p.regularPrice && (
                    <span className="ml-2 text-neutral-400 line-through font-normal">
                      {formatBDT(p.regularPrice)}
                    </span>
                  )}
                </p>
                <p className="text-[11px] text-neutral-500">
                  ভেরিয়েশন: {p.variations?.length || 0} টি · {p.categoryName}
                </p>
              </div>

              <div className="flex items-center justify-between gap-2 pt-2 border-t border-neutral-100 dark:border-neutral-800">
                <button
                  type="button"
                  onClick={async () => {
                    await navigator.clipboard.writeText(`${window.location.origin}/product/${p.slug}`);
                    setCopiedId(p.id);
                    setTimeout(() => setCopiedId(null), 1500);
                  }}
                  className="px-2.5 py-1.5 rounded-lg border border-neutral-200 dark:border-neutral-700 inline-flex items-center gap-1"
                >
                  {copiedId === p.id ? <Check className="w-3.5 h-3.5 text-emerald-600" /> : <Copy className="w-3.5 h-3.5" />}
                  <span>{copiedId === p.id ? 'কপি হয়েছে' : 'লিংক'}</span>
                </button>
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => openEditProduct(p)}
                    className="px-3 py-1.5 rounded-lg bg-neutral-900 dark:bg-white text-white dark:text-neutral-900 font-medium"
                  >
                    এডিট
                  </button>
                  {isSuper && (
                    <button
                      type="button"
                      onClick={() => handleDeleteProduct(p)}
                      className="p-1.5 rounded-lg text-rose-600 hover:bg-rose-50"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  )}
                </div>
              </div>
            </div>
          </div>
        ))}
      </div>

      {/* Product Create/Edit Modal */}
      {showProdModal && (
        <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4">
          <form
            onSubmit={handleSaveProduct}
            className="bg-white dark:bg-[#1b1518] border border-neutral-200 dark:border-neutral-800 rounded-2xl max-w-3xl w-full max-h-[90vh] overflow-y-auto p-6 space-y-4 text-xs"
          >
            <div className="flex items-center justify-between pb-3 border-b border-neutral-200 dark:border-neutral-800">
              <h2 className="text-base font-bold">
                {editingProduct ? 'পণ্য এডিট করুন' : 'নতুন থ্রি-পিস যোগ করুন'}
              </h2>
              <button type="button" onClick={() => setShowProdModal(false)} className="p-1">
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="sm:col-span-2">
                <label className="block font-medium mb-1">পণ্যের নাম *</label>
                <input
                  type="text"
                  required
                  value={prodName}
                  onChange={(e) => setProdName(e.target.value)}
                  className="w-full px-3 py-2 rounded-lg border border-neutral-300 dark:border-neutral-700 bg-neutral-50 dark:bg-neutral-900"
                />
              </div>
              <div>
                <label className="block font-medium mb-1">SKU কোড *</label>
                <input
                  type="text"
                  required
                  value={prodSku}
                  onChange={(e) => setProdSku(e.target.value)}
                  className="w-full px-3 py-2 rounded-lg border border-neutral-300 dark:border-neutral-700 bg-neutral-50 dark:bg-neutral-900 font-mono-num"
                />
              </div>
              <div>
                <label className="block font-medium mb-1">URL স্লাগ (ইংরেজি) *</label>
                <input
                  type="text"
                  required
                  value={prodSlug}
                  onChange={(e) => setProdSlug(e.target.value)}
                  className="w-full px-3 py-2 rounded-lg border border-neutral-300 dark:border-neutral-700 bg-neutral-50 dark:bg-neutral-900 font-mono-num"
                />
              </div>
              <div>
                <label className="block font-medium mb-1">ক্যাটাগরি</label>
                <select
                  value={prodCatId}
                  onChange={(e) => setProdCatId(e.target.value)}
                  className="w-full px-3 py-2 rounded-lg border border-neutral-300 dark:border-neutral-700 bg-neutral-50 dark:bg-neutral-900"
                >
                  {categories.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name}
                    </option>
                  ))}
                </select>
              </div>
              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="block font-medium mb-1">নিয়মিত মূল্য (৳) *</label>
                  <input
                    type="number"
                    required
                    value={prodRegPrice}
                    onChange={(e) => setProdRegPrice(Number(e.target.value))}
                    className="w-full px-3 py-2 rounded-lg border border-neutral-300 dark:border-neutral-700 bg-neutral-50 dark:bg-neutral-900 tabular-nums"
                  />
                </div>
                <div>
                  <label className="block font-medium mb-1">ডিসকাউন্ট মূল্য (৳)</label>
                  <input
                    type="number"
                    value={prodDiscPrice}
                    onChange={(e) =>
                      setProdDiscPrice(e.target.value === '' ? '' : Number(e.target.value))
                    }
                    className="w-full px-3 py-2 rounded-lg border border-neutral-300 dark:border-neutral-700 bg-neutral-50 dark:bg-neutral-900 tabular-nums"
                  />
                </div>
              </div>
            </div>

            <div>
              <label className="block font-medium mb-1">বিস্তারিত বিবরণ</label>
              <textarea
                rows={3}
                value={prodDesc}
                onChange={(e) => setProdDesc(e.target.value)}
                className="w-full px-3 py-2 rounded-lg border border-neutral-300 dark:border-neutral-700 bg-neutral-50 dark:bg-neutral-900"
              />
            </div>

            {/* Images & Secure Upload */}
            <div className="space-y-2">
              <label className="block font-medium">পণ্যের ছবিসমূহ</label>
              <div className="flex flex-wrap gap-2">
                {prodImages.map((url, idx) => (
                  <div key={idx} className="relative w-20 h-16 rounded-lg overflow-hidden border">
                    <SafeImage src={url} alt={`img-${idx}`} />
                    <button
                      type="button"
                      onClick={() => setProdImages((prev) => prev.filter((_, i) => i !== idx))}
                      className="absolute top-0.5 right-0.5 bg-black/70 text-white rounded-full p-0.5"
                    >
                      <X className="w-3 h-3" />
                    </button>
                  </div>
                ))}
              </div>
              <div className="flex flex-wrap gap-2">
                <input
                  type="text"
                  value={newImageUrl}
                  onChange={(e) => setNewImageUrl(e.target.value)}
                  placeholder="ছবির URL পেস্ট করুন..."
                  className="flex-1 px-3 py-2 rounded-lg border border-neutral-300 dark:border-neutral-700 bg-neutral-50 dark:bg-neutral-900"
                />
                <button
                  type="button"
                  onClick={() => {
                    if (newImageUrl.trim()) {
                      setProdImages((prev) => [...prev, newImageUrl.trim()]);
                      setNewImageUrl('');
                    }
                  }}
                  className="px-3 py-2 rounded-lg border font-medium"
                >
                  যোগ করুন
                </button>
                <label className="px-3 py-2 rounded-lg bg-neutral-900 dark:bg-white text-white dark:text-neutral-900 font-medium inline-flex items-center gap-1.5 cursor-pointer">
                  <Upload className="w-3.5 h-3.5" />
                  <span>{uploadingImg ? 'আপলোড হচ্ছে...' : 'ফাইল আপলোড'}</span>
                  <input
                    type="file"
                    accept="image/jpeg,image/png,image/webp"
                    onChange={handleImageFileUpload}
                    className="hidden"
                  />
                </label>
              </div>
            </div>

            {/* Variations Matrix */}
            <div className="space-y-2 border-t pt-3">
              <div className="flex items-center justify-between">
                <span className="font-semibold">ভেরিয়েশন (ডিজাইন, কালার, সাইজ, ফ্যাব্রিক ও স্টক)</span>
                <button
                  type="button"
                  onClick={() =>
                    setProdVariations((prev) => [
                      ...prev,
                      {
                        id: `var_${Date.now()}`,
                        designName: 'নতুন ডিজাইন',
                        colorName: 'প্যাস্টেল',
                        colorHex: '#f4c2c2',
                        size: 'M / ৩৮',
                        fabric: 'কটন',
                        stock: 10,
                      },
                    ])
                  }
                  className="px-2.5 py-1 rounded-lg border border-rose-300 text-rose-700 font-medium"
                >
                  + ভেরিয়েশন যোগ
                </button>
              </div>
              {prodVariations.map((v, idx) => (
                <div key={v.id} className="grid grid-cols-2 sm:grid-cols-6 gap-2 p-2.5 rounded-lg bg-neutral-50 dark:bg-neutral-900 border">
                  <input
                    type="text"
                    value={v.designName}
                    onChange={(e) =>
                      setProdVariations((prev) =>
                        prev.map((item, i) => (i === idx ? { ...item, designName: e.target.value } : item))
                      )
                    }
                    placeholder="ডিজাইন"
                    className="px-2 py-1.5 rounded border bg-white dark:bg-neutral-800"
                  />
                  <input
                    type="text"
                    value={v.colorName}
                    onChange={(e) =>
                      setProdVariations((prev) =>
                        prev.map((item, i) => (i === idx ? { ...item, colorName: e.target.value } : item))
                      )
                    }
                    placeholder="কালার"
                    className="px-2 py-1.5 rounded border bg-white dark:bg-neutral-800"
                  />
                  <input
                    type="text"
                    value={v.size}
                    onChange={(e) =>
                      setProdVariations((prev) =>
                        prev.map((item, i) => (i === idx ? { ...item, size: e.target.value } : item))
                      )
                    }
                    placeholder="সাইজ"
                    className="px-2 py-1.5 rounded border bg-white dark:bg-neutral-800"
                  />
                  <input
                    type="text"
                    value={v.fabric}
                    onChange={(e) =>
                      setProdVariations((prev) =>
                        prev.map((item, i) => (i === idx ? { ...item, fabric: e.target.value } : item))
                      )
                    }
                    placeholder="ফ্যাব্রিক"
                    className="px-2 py-1.5 rounded border bg-white dark:bg-neutral-800"
                  />
                  <input
                    type="number"
                    min={0}
                    value={v.stock}
                    onChange={(e) =>
                      setProdVariations((prev) =>
                        prev.map((item, i) => (i === idx ? { ...item, stock: Number(e.target.value) } : item))
                      )
                    }
                    placeholder="স্টক"
                    className="px-2 py-1.5 rounded border bg-white dark:bg-neutral-800 tabular-nums"
                  />
                  <div className="flex items-center gap-1">
                    <input
                      type="color"
                      value={v.colorHex}
                      onChange={(e) =>
                        setProdVariations((prev) =>
                          prev.map((item, i) => (i === idx ? { ...item, colorHex: e.target.value } : item))
                        )
                      }
                      className="w-8 h-7 rounded cursor-pointer"
                    />
                    <button
                      type="button"
                      onClick={() => setProdVariations((prev) => prev.filter((_, i) => i !== idx))}
                      className="p-1 text-rose-600"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              ))}
            </div>

            {/* Flags & SEO */}
            <div className="flex flex-wrap gap-4 pt-2">
              <label className="flex items-center gap-1.5">
                <input type="checkbox" checked={prodAvailable} onChange={(e) => setProdAvailable(e.target.checked)} />
                <span>বিক্রয়ের জন্য সক্রিয়</span>
              </label>
              <label className="flex items-center gap-1.5">
                <input type="checkbox" checked={prodFeatured} onChange={(e) => setProdFeatured(e.target.checked)} />
                <span>ফিচার্ড</span>
              </label>
              <label className="flex items-center gap-1.5">
                <input type="checkbox" checked={prodNewArrival} onChange={(e) => setProdNewArrival(e.target.checked)} />
                <span>নতুন কালেকশন</span>
              </label>
              <label className="flex items-center gap-1.5">
                <input type="checkbox" checked={prodBestSeller} onChange={(e) => setProdBestSeller(e.target.checked)} />
                <span>বেস্ট-সেলিং</span>
              </label>
              <label className="flex items-center gap-1.5">
                <input type="checkbox" checked={prodTrending} onChange={(e) => setProdTrending(e.target.checked)} />
                <span>ট্রেন্ডিং</span>
              </label>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <input
                type="text"
                value={prodVideoUrl}
                onChange={(e) => setProdVideoUrl(e.target.value)}
                placeholder="প্রোডাক্ট ভিডিও URL (ঐচ্ছিক)"
                className="px-3 py-2 rounded-lg border bg-neutral-50 dark:bg-neutral-900"
              />
              <input
                type="text"
                value={prodSeoTitle}
                onChange={(e) => setProdSeoTitle(e.target.value)}
                placeholder="SEO Title"
                className="px-3 py-2 rounded-lg border bg-neutral-50 dark:bg-neutral-900"
              />
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3 pt-3 border-t">
              <label className="flex items-center gap-2 text-xs text-neutral-700 dark:text-neutral-300 cursor-pointer">
                <input
                  type="checkbox"
                  checked={notifyCustomersOnSave}
                  onChange={(e) => setNotifyCustomersOnSave(e.target.checked)}
                  className="accent-[#8e1344]"
                />
                <span>সেভ করলে সব ক্রেতাকে পুশ নোটিফিকেশন পাঠান</span>
              </label>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setShowProdModal(false)}
                  className="px-4 py-2 rounded-xl border"
                >
                  বাতিল
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="px-5 py-2 rounded-xl bg-[#8e1344] text-white font-semibold"
                >
                  {saving ? 'সেভ হচ্ছে...' : 'পণ্য সেভ করুন'}
                </button>
              </div>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
