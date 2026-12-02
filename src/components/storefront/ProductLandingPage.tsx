import React, { useEffect, useMemo, useState } from 'react';
import {
  ArrowLeft,
  Check,
  Copy,
  MessageCircle,
  Minus,
  Plus,
  ShieldCheck,
  ShoppingBag,
  Star,
  Truck,
  Video,
} from 'lucide-react';
import { doc, serverTimestamp, setDoc } from 'firebase/firestore';
import { useStore } from '../../context/StoreContext';
import { db } from '../../lib/firebase';
import { ProductVariation } from '../../types/ecommerce';
import { formatBDT, updateDocumentMeta } from '../../utils/formatters';
import { ProductCard } from './ProductCard';
import { SafeImage } from './SafeImage';

interface ProductLandingPageProps {
  slug: string;
  onNavigate: (path: string) => void;
  onOpenProduct: (slug: string) => void;
}

export function ProductLandingPage({
  slug,
  onNavigate,
  onOpenProduct,
}: ProductLandingPageProps) {
  const {
    products,
    reviews,
    siteSettings,
    addToCart,
    markProductViewed,
    trackMarketingEvent,
  } = useStore();

  const product = useMemo(
    () => products.find((p) => p.slug === slug || p.id === slug),
    [products, slug]
  );

  const [selectedVariation, setSelectedVariation] = useState<ProductVariation | null>(null);
  const [activeImage, setActiveImage] = useState<string>('');
  const [quantity, setQuantity] = useState(1);
  const [copiedLink, setCopiedLink] = useState(false);

  // Review form state
  const [reviewerName, setReviewerName] = useState('');
  const [reviewerLocation, setReviewerLocation] = useState('');
  const [reviewerRating, setReviewerRating] = useState(5);
  const [reviewerComment, setReviewerComment] = useState('');
  const [reviewSubmitted, setReviewSubmitted] = useState(false);

  useEffect(() => {
    if (!product) return;
    markProductViewed(product.id);
    const firstVar = product.variations?.[0] || null;
    setSelectedVariation(firstVar);
    setActiveImage(firstVar?.imageUrl || product.images[0] || '');
    setQuantity(1);

    updateDocumentMeta({
      title: product.seoTitle || `${product.name} | ${siteSettings.brand.name}`,
      description: product.seoDescription || product.description.slice(0, 155),
      image: product.images[0],
    });

    trackMarketingEvent('ViewContent', {
      content_name: product.name,
      content_ids: [product.sku],
      value: product.discountedPrice ?? product.regularPrice,
      currency: 'BDT',
    });
  }, [product, siteSettings.brand.name, markProductViewed, trackMarketingEvent]);

  if (!product) {
    return (
      <div className="max-w-3xl mx-auto px-4 py-20 text-center space-y-4">
        <h1 className="text-2xl font-bold text-neutral-900 dark:text-neutral-100">
          পণ্যটি খুঁজে পাওয়া যায়নি
        </h1>
        <p className="text-sm text-neutral-500">
          সম্ভবত এই থ্রি-পিসটি স্টক থেকে সরানো হয়েছে বা লিংকটি সঠিক নয়।
        </p>
        <button
          type="button"
          onClick={() => onNavigate('/')}
          className="px-5 py-2.5 rounded-xl bg-rose-700 text-white text-sm font-medium"
        >
          হোমপেজে ফিরে যান
        </button>
      </div>
    );
  }

  const effectivePrice =
    product.discountedPrice && product.discountedPrice < product.regularPrice
      ? product.discountedPrice
      : product.regularPrice;
  const hasDiscount = product.discountedPrice && product.discountedPrice < product.regularPrice;
  const availableStock = selectedVariation ? selectedVariation.stock : product.stockQuantity;
  const inStock = product.isAvailable && availableStock > 0;
  const shareUrl = `${window.location.origin}/product/${product.slug}`;

  const productReviews = reviews.filter((r) => r.productId === product.id && r.isApproved);
  const relatedProducts = products
    .filter((p) => p.id !== product.id && p.categoryId === product.categoryId)
    .slice(0, 3);

  const handleSelectVariation = (v: ProductVariation) => {
    setSelectedVariation(v);
    if (v.imageUrl) setActiveImage(v.imageUrl);
    setQuantity(1);
  };

  const buildCartItem = () => ({
    productId: product.id,
    sku: product.sku,
    slug: product.slug,
    name: product.name,
    image: selectedVariation?.imageUrl || activeImage || product.images[0] || '',
    price: effectivePrice,
    regularPrice: product.regularPrice,
    quantity,
    variationId: selectedVariation?.id,
    variationLabel: selectedVariation
      ? `${selectedVariation.designName} · ${selectedVariation.colorName} · ${selectedVariation.size}`
      : undefined,
    maxStock: availableStock,
  });

  const handleCopyShareUrl = async () => {
    try {
      await navigator.clipboard.writeText(shareUrl);
      setCopiedLink(true);
      setTimeout(() => setCopiedLink(false), 2000);
    } catch {
      // ignore clipboard restriction
    }
  };

  const handleReviewSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!reviewerName.trim() || !reviewerComment.trim()) return;
    try {
      const revId = `rev_${Date.now()}`;
      await setDoc(doc(db, 'reviews', revId), {
        productId: product.id,
        customerName: reviewerName.trim().slice(0, 100),
        location: reviewerLocation.trim().slice(0, 100),
        rating: reviewerRating,
        comment: reviewerComment.trim().slice(0, 1000),
        isApproved: false,
        createdAt: serverTimestamp(),
      });
      setReviewSubmitted(true);
      setReviewerName('');
      setReviewerLocation('');
      setReviewerComment('');
    } catch (err) {
      console.error('Review submit error:', err);
    }
  };

  const landing = product.landingConfig;
  const waNumber = (siteSettings.whatsapp.phoneNumber || '+8801893536376').replace(/[^0-9]/g, '');

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 py-6 sm:py-10 pb-28 md:pb-12">
      <div className="flex items-center justify-between gap-4 mb-6">
        <button
          type="button"
          onClick={() => onNavigate('/')}
          className="inline-flex items-center gap-2 text-sm text-neutral-600 dark:text-neutral-300 hover:text-neutral-900 dark:hover:text-white"
        >
          <ArrowLeft className="w-4 h-4" />
          <span>সব কালেকশনে ফিরে যান</span>
        </button>

        <button
          type="button"
          onClick={handleCopyShareUrl}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-neutral-200 dark:border-neutral-700 text-xs font-medium text-neutral-700 dark:text-neutral-200 hover:bg-neutral-50 dark:hover:bg-neutral-800"
        >
          {copiedLink ? <Check className="w-3.5 h-3.5 text-emerald-600" /> : <Copy className="w-3.5 h-3.5" />}
          <span>{copiedLink ? 'লিংক কপি হয়েছে' : 'শেয়ার লিংক কপি করুন'}</span>
        </button>
      </div>

      {/* Custom Landing Page Hero Banner (if configured by Admin) */}
      {landing?.enabled && landing.customHeadline && (
        <div className="mb-8 p-5 sm:p-7 rounded-2xl bg-[var(--brand-surface)] dark:bg-[#1e1318] border border-[#c69749]/30 dark:border-neutral-800">
          <p className="text-xs font-semibold text-[var(--brand-primary)] dark:text-[#e5b869] mb-1">
            {landing.urgencyText || 'স্পেশাল বুটিক কালেকশন'}
          </p>
          <h2 className="font-display text-2xl sm:text-3xl font-bold text-neutral-900 dark:text-neutral-50">
            {landing.customHeadline}
          </h2>
          {landing.customSubheadline && (
            <p className="text-sm text-neutral-600 dark:text-neutral-300 mt-1.5">
              {landing.customSubheadline}
            </p>
          )}
        </div>
      )}

      {/* Main 2-Column Contiguous Purchase Module */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
        {/* Left: Sticky Gallery */}
        <div className="lg:col-span-6 space-y-3 lg:sticky lg:top-24">
          <div className="aspect-[4/3] w-full rounded-2xl overflow-hidden bg-stone-100 dark:bg-neutral-900 border border-neutral-200/80 dark:border-neutral-800">
            <SafeImage src={activeImage || product.images[0]} alt={product.name} />
          </div>

          <div className="flex items-center gap-2.5 overflow-x-auto pb-1">
            {Array.from(
              new Set([
                ...product.images,
                ...(product.variations || []).map((v) => v.imageUrl).filter(Boolean) as string[],
              ])
            ).map((imgUrl, idx) => (
              <button
                key={idx}
                type="button"
                onClick={() => setActiveImage(imgUrl)}
                className={`w-20 h-16 rounded-xl overflow-hidden border-2 shrink-0 transition-all ${
                  activeImage === imgUrl
                    ? 'border-[var(--brand-primary)]'
                    : 'border-transparent opacity-75 hover:opacity-100'
                }`}
              >
                <SafeImage src={imgUrl} alt={`${product.name} ${idx + 1}`} />
              </button>
            ))}
          </div>

          {product.videoUrl && (
            <a
              href={product.videoUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-2 px-4 py-2 rounded-xl border border-neutral-200 dark:border-neutral-700 text-xs font-medium text-neutral-700 dark:text-neutral-200 hover:bg-neutral-50 dark:hover:bg-neutral-800"
            >
              <Video className="w-4 h-4 text-[var(--brand-primary)] dark:text-[#e5b869]" />
              <span>প্রোডাক্ট ভিডিও দেখুন</span>
            </a>
          )}
        </div>

        {/* Right: Contiguous Purchase Details */}
        <div className="lg:col-span-6 space-y-6 bg-white dark:bg-[#1e1318] p-6 sm:p-8 rounded-2xl border border-neutral-200/80 dark:border-neutral-800">
          <div className="space-y-2">
            <div className="flex flex-wrap items-center gap-2 text-xs text-neutral-500 dark:text-neutral-400">
              <span>{product.categoryName}</span>
              <span aria-hidden="true">·</span>
              <span className="font-mono-num">কোড: {product.sku}</span>
              <span aria-hidden="true">·</span>
              <span className={inStock ? 'text-emerald-700 dark:text-emerald-300 font-medium' : 'text-rose-600 font-medium'}>
                {inStock ? `স্টকে আছে (${availableStock} টি)` : 'স্টক শেষ'}
              </span>
            </div>

            <h1 className="text-2xl sm:text-3xl font-bold text-neutral-900 dark:text-neutral-50 leading-snug">
              {product.name}
            </h1>

            <div className="flex items-baseline gap-3 pt-1 tabular-nums">
              <span className="text-2xl sm:text-3xl font-bold text-[var(--brand-primary)] dark:text-[#e5b869]">
                {formatBDT(effectivePrice)}
              </span>
              {hasDiscount && (
                <>
                  <span className="text-base text-neutral-400 line-through">
                    {formatBDT(product.regularPrice)}
                  </span>
                  <span className="text-xs font-semibold text-emerald-700 dark:text-emerald-300">
                    সাশ্রয় {formatBDT(product.regularPrice - effectivePrice)}
                  </span>
                </>
              )}
            </div>
          </div>

          <p className="text-sm sm:text-base text-neutral-700 dark:text-neutral-300 leading-relaxed">
            {product.description}
          </p>

          {/* Variations Selector */}
          {product.variations && product.variations.length > 0 && (
            <div className="space-y-3 pt-2 border-t border-neutral-100 dark:border-neutral-800">
              <div className="flex items-center justify-between">
                <span className="text-sm font-semibold text-neutral-900 dark:text-neutral-100">
                  ডিজাইন, কালার ও সাইজ নির্বাচন করুন
                </span>
                {selectedVariation && (
                  <span className="text-xs text-neutral-500 dark:text-neutral-400">
                    {selectedVariation.fabric}
                  </span>
                )}
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                {product.variations.map((v) => {
                  const active = selectedVariation?.id === v.id;
                  return (
                    <button
                      key={v.id}
                      type="button"
                      onClick={() => handleSelectVariation(v)}
                      className={`p-3 rounded-xl border text-left transition-all flex items-center gap-3 ${
                        active
                          ? 'border-[var(--brand-primary)] bg-[var(--brand-surface)] dark:bg-[#2a1720]'
                          : 'border-neutral-200 dark:border-neutral-700 hover:border-neutral-400'
                      }`}
                    >
                      <span
                        className="w-6 h-6 rounded-full border border-neutral-300 shrink-0"
                        style={{ backgroundColor: v.colorHex || '#e5e7eb' }}
                      />
                      <div className="min-w-0 flex-1">
                        <p className="text-xs font-semibold text-neutral-900 dark:text-neutral-100 truncate">
                          {v.designName} · {v.colorName}
                        </p>
                        <p className="text-xs text-neutral-500 dark:text-neutral-400">
                          সাইজ: {v.size} · {v.stock > 0 ? `স্টক ${v.stock}` : 'স্টক শেষ'}
                        </p>
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {/* Landing Page Bullet Highlights */}
          {landing?.enabled && landing.highlights && landing.highlights.length > 0 && (
            <ul className="space-y-2 p-4 rounded-xl bg-neutral-50 dark:bg-neutral-900/70 border border-neutral-200/60 dark:border-neutral-800">
              {landing.highlights.map((h, i) => (
                <li key={i} className="flex items-start gap-2 text-xs sm:text-sm text-neutral-700 dark:text-neutral-300">
                  <Check className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
                  <span>{h}</span>
                </li>
              ))}
            </ul>
          )}

          {/* Quantity & Primary Purchase CTAs */}
          <div className="space-y-3 pt-2">
            <div className="flex items-center gap-4">
              <span className="text-sm font-medium text-neutral-700 dark:text-neutral-300">
                পরিমাণ:
              </span>
              <div className="inline-flex items-center border border-neutral-200 dark:border-neutral-700 rounded-xl overflow-hidden">
                <button
                  type="button"
                  aria-label="পরিমাণ কমান"
                  onClick={() => setQuantity((q) => Math.max(1, q - 1))}
                  className="px-3.5 py-2.5 hover:bg-neutral-100 dark:hover:bg-neutral-800"
                >
                  <Minus className="w-4 h-4" />
                </button>
                <span className="px-4 text-sm font-semibold tabular-nums">{quantity}</span>
                <button
                  type="button"
                  aria-label="পরিমাণ বাড়ান"
                  onClick={() => setQuantity((q) => Math.min(availableStock || 1, q + 1))}
                  className="px-3.5 py-2.5 hover:bg-neutral-100 dark:hover:bg-neutral-800"
                >
                  <Plus className="w-4 h-4" />
                </button>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <button
                type="button"
                disabled={!inStock}
                onClick={() => {
                  addToCart(buildCartItem(), false);
                  onNavigate('/checkout');
                }}
                style={{
                  backgroundColor: inStock ? 'var(--brand-button)' : undefined,
                  color: inStock ? 'var(--brand-button-text)' : undefined,
                  borderRadius: 'var(--brand-radius)',
                }}
                className="py-3.5 px-5 text-sm font-semibold transition-opacity hover:opacity-90 disabled:bg-neutral-300 disabled:text-neutral-500"
              >
                {inStock ? landing?.ctaText || 'এখনই অর্ডার করুন' : 'স্টক শেষ'}
              </button>

              <button
                type="button"
                disabled={!inStock}
                onClick={() => addToCart(buildCartItem(), true)}
                style={{ borderRadius: 'var(--brand-radius)' }}
                className="py-3.5 px-5 text-sm font-semibold border border-[var(--brand-primary)] text-[var(--brand-primary)] dark:text-[#e5b869] dark:border-[#c69749] hover:bg-[var(--brand-surface)] dark:hover:bg-[#2a1720] inline-flex items-center justify-center gap-2 disabled:opacity-50"
              >
                <ShoppingBag className="w-4 h-4" />
                <span>ব্যাগে যোগ করুন</span>
              </button>
            </div>

            <a
              href={`https://wa.me/${waNumber}?text=${encodeURIComponent(
                `আসসালামু আলাইকুম, আমি "${product.name}" (কোড: ${product.sku}) অর্ডার করতে চাই।`
              )}`}
              target="_blank"
              rel="noopener noreferrer"
              className="w-full py-3 px-4 rounded-xl border border-emerald-200 dark:border-emerald-900 bg-emerald-50/70 dark:bg-emerald-950/30 text-emerald-800 dark:text-emerald-200 text-sm font-medium inline-flex items-center justify-center gap-2 hover:bg-emerald-100/70 transition-colors"
            >
              <MessageCircle className="w-4 h-4" />
              <span>হোয়াটসঅ্যাপে অর্ডার বা প্রশ্ন করুন</span>
            </a>
          </div>

          {/* Delivery & Trust Info */}
          <div className="pt-4 border-t border-neutral-100 dark:border-neutral-800 grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs text-neutral-600 dark:text-neutral-400">
            <div className="flex items-start gap-2">
              <Truck className="w-4 h-4 text-[var(--brand-primary)] dark:text-[#e5b869] shrink-0 mt-0.5" />
              <span>
                {landing?.trustNote || 'ঢাকা সিটিতে ৳৭০ (২৪-৪৮ ঘণ্টা) এবং সারাদেশে ৳১২০ (২-৪ দিন)।'}
              </span>
            </div>
            <div className="flex items-start gap-2">
              <ShieldCheck className="w-4 h-4 text-[var(--brand-primary)] dark:text-[#e5b869] shrink-0 mt-0.5" />
              <span>পণ্য হাতে পেয়ে চেক করে মূল্য পরিশোধের সুবিধা (ক্যাশ অন ডেলিভারি)।</span>
            </div>
          </div>
        </div>
      </div>

      {/* Customer Reviews Section */}
      <section className="mt-14 pt-10 border-t border-neutral-200 dark:border-neutral-800 grid grid-cols-1 lg:grid-cols-12 gap-8">
        <div className="lg:col-span-7 space-y-4">
          <h2 className="text-xl font-bold text-neutral-900 dark:text-neutral-50">
            ক্রেতাদের রিভিউ ({productReviews.length})
          </h2>
          {productReviews.length === 0 ? (
            <p className="text-sm text-neutral-500">
              এই পণ্যটির জন্য এখনো কোনো রিভিউ প্রকাশিত হয়নি। আপনি প্রথম রিভিউ দিন!
            </p>
          ) : (
            <div className="space-y-3">
              {productReviews.map((r) => (
                <div
                  key={r.id}
                  className="p-4 rounded-xl border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-[#1b1518] space-y-1.5"
                >
                  <div className="flex items-center justify-between">
                    <span className="text-sm font-semibold text-neutral-900 dark:text-neutral-100">
                      {r.customerName}
                      {r.location ? ` · ${r.location}` : ''}
                    </span>
                    <div className="flex items-center gap-0.5 text-amber-500">
                      {Array.from({ length: r.rating }).map((_, idx) => (
                        <Star key={idx} className="w-3.5 h-3.5 fill-amber-500" />
                      ))}
                    </div>
                  </div>
                  <p className="text-sm text-neutral-600 dark:text-neutral-300">{r.comment}</p>
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="lg:col-span-5 bg-white dark:bg-[#1b1518] p-6 rounded-2xl border border-neutral-200 dark:border-neutral-800">
          <h3 className="text-base font-semibold text-neutral-900 dark:text-neutral-100 mb-3">
            আপনার মতামত লিখুন
          </h3>
          {reviewSubmitted ? (
            <p className="text-sm text-emerald-700 dark:text-emerald-300">
              ধন্যবাদ! আপনার রিভিউটি অ্যাডমিন অনুমোদনের পর প্রকাশিত হবে।
            </p>
          ) : (
            <form onSubmit={handleReviewSubmit} className="space-y-3">
              <input
                type="text"
                required
                value={reviewerName}
                onChange={(e) => setReviewerName(e.target.value)}
                placeholder="আপনার নাম"
                className="w-full px-3.5 py-2.5 text-sm rounded-xl border border-neutral-200 dark:border-neutral-700 bg-neutral-50 dark:bg-neutral-900"
              />
              <input
                type="text"
                value={reviewerLocation}
                onChange={(e) => setReviewerLocation(e.target.value)}
                placeholder="এলাকা / জেলা (ঐচ্ছিক)"
                className="w-full px-3.5 py-2.5 text-sm rounded-xl border border-neutral-200 dark:border-neutral-700 bg-neutral-50 dark:bg-neutral-900"
              />
              <select
                value={reviewerRating}
                onChange={(e) => setReviewerRating(Number(e.target.value))}
                className="w-full px-3.5 py-2.5 text-sm rounded-xl border border-neutral-200 dark:border-neutral-700 bg-neutral-50 dark:bg-neutral-900"
              >
                <option value={5}>৫ স্টার — অসাধারণ</option>
                <option value={4}>৪ স্টার — খুব ভালো</option>
                <option value={3}>৩ স্টার — ভালো</option>
                <option value={2}>২ স্টার — মোটামুটি</option>
                <option value={1}>১ স্টার — সন্তুষ্ট নই</option>
              </select>
              <textarea
                required
                rows={3}
                value={reviewerComment}
                onChange={(e) => setReviewerComment(e.target.value)}
                placeholder="পণ্যটি সম্পর্কে আপনার অভিজ্ঞতা লিখুন..."
                className="w-full px-3.5 py-2.5 text-sm rounded-xl border border-neutral-200 dark:border-neutral-700 bg-neutral-50 dark:bg-neutral-900"
              />
              <button
                type="submit"
                className="w-full py-2.5 rounded-xl bg-neutral-900 dark:bg-white text-white dark:text-neutral-900 text-sm font-medium"
              >
                রিভিউ জমা দিন
              </button>
            </form>
          )}
        </div>
      </section>

      {/* Related Products */}
      {relatedProducts.length > 0 && (
        <section className="mt-14 pt-10 border-t border-neutral-200 dark:border-neutral-800">
          <h2 className="text-xl font-bold text-neutral-900 dark:text-neutral-50 mb-5">
            একই ক্যাটাগরির আরও থ্রি-পিস
          </h2>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
            {relatedProducts.map((p) => (
              <ProductCard key={p.id} product={p} onOpenProduct={onOpenProduct} />
            ))}
          </div>
        </section>
      )}

      {/* Mobile Sticky Bottom Buy Bar (<= 15% mobile height) */}
      <div className="md:hidden fixed bottom-0 left-0 right-0 z-30 bg-white/95 dark:bg-[#1b1518]/95 backdrop-blur-md border-t border-neutral-200 dark:border-neutral-800 px-4 py-2.5 flex items-center justify-between gap-3 no-print">
        <div className="tabular-nums">
          <p className="text-xs text-neutral-500 truncate max-w-[140px]">{product.name}</p>
          <p className="text-base font-bold text-rose-700 dark:text-rose-300">
            {formatBDT(effectivePrice * quantity)}
          </p>
        </div>
        <button
          type="button"
          disabled={!inStock}
          onClick={() => {
            addToCart(buildCartItem(), false);
            onNavigate('/checkout');
          }}
          style={{
            backgroundColor: inStock ? 'var(--brand-button)' : undefined,
            color: inStock ? 'var(--brand-button-text)' : undefined,
          }}
          className="px-5 py-2.5 rounded-xl text-sm font-semibold whitespace-nowrap shrink-0 disabled:bg-neutral-300"
        >
          {inStock ? 'এখনই অর্ডার করুন' : 'স্টক নেই'}
        </button>
      </div>
    </div>
  );
}
