import React, { useMemo, useState } from 'react';
import {
  ArrowRight,
  Moon,
  Search,
  ShieldCheck,
  Sparkles,
  Star,
  Sun,
  Tag,
  Truck,
  RefreshCw,
  CheckCircle2,
} from 'lucide-react';
import { useStore } from '../../context/StoreContext';
import { HomepageSection, Product } from '../../types/ecommerce';
import { formatBDT } from '../../utils/formatters';
import { ProductCard } from './ProductCard';
import { SafeImage } from './SafeImage';

interface HomePageProps {
  onOpenProduct: (slug: string) => void;
  onNavigate: (path: string) => void;
}

export function HomePage({ onOpenProduct, onNavigate }: HomePageProps) {
  const {
    products,
    categories,
    promotions,
    reviews,
    siteSettings,
    darkMode,
    toggleDarkMode,
    recentlyViewedIds,
  } = useStore();

  const [searchQuery, setSearchQuery] = useState('');
  const [selectedCategoryId, setSelectedCategoryId] = useState<string>('all');
  const [sortBy, setSortBy] = useState<'featured' | 'price_asc' | 'price_desc' | 'discount'>('featured');
  const [newsletterPhone, setNewsletterPhone] = useState('');
  const [newsletterSaved, setNewsletterSaved] = useState(false);

  const orderedSections = useMemo(
    () =>
      [...(siteSettings.homepageSections || [])]
        .filter((s) => s.enabled)
        .sort((a, b) => a.sortOrder - b.sortOrder),
    [siteSettings.homepageSections]
  );

  const filteredProducts = useMemo(() => {
    let list = [...products];
    if (selectedCategoryId !== 'all') {
      list = list.filter((p) => p.categoryId === selectedCategoryId);
    }
    if (searchQuery.trim()) {
      const q = searchQuery.trim().toLowerCase();
      list = list.filter(
        (p) =>
          p.name.toLowerCase().includes(q) ||
          p.sku.toLowerCase().includes(q) ||
          (p.categoryName || '').toLowerCase().includes(q) ||
          p.description.toLowerCase().includes(q)
      );
    }
    if (sortBy === 'price_asc') {
      list.sort((a, b) => (a.discountedPrice ?? a.regularPrice) - (b.discountedPrice ?? b.regularPrice));
    } else if (sortBy === 'price_desc') {
      list.sort((a, b) => (b.discountedPrice ?? b.regularPrice) - (a.discountedPrice ?? a.regularPrice));
    } else if (sortBy === 'discount') {
      list.sort((a, b) => {
        const da = a.discountedPrice ? a.regularPrice - a.discountedPrice : 0;
        const db = b.discountedPrice ? b.regularPrice - b.discountedPrice : 0;
        return db - da;
      });
    }
    return list;
  }, [products, selectedCategoryId, searchQuery, sortBy]);

  const activePromos = useMemo(() => promotions.filter((p) => p.isActive), [promotions]);
  const approvedReviews = useMemo(() => reviews.filter((r) => r.isApproved), [reviews]);
  const recentlyViewed = useMemo(
    () =>
      recentlyViewedIds
        .map((id) => products.find((p) => p.id === id))
        .filter((p): p is Product => Boolean(p))
        .slice(0, 3),
    [recentlyViewedIds, products]
  );

  const renderSection = (sec: HomepageSection) => {
    switch (sec.type) {
      case 'hero':
        return (
          <section key={sec.id} className="max-w-7xl mx-auto px-4 sm:px-6 pt-6 pb-10">
            <div
              style={{ borderRadius: 'calc(var(--brand-radius) * 1.5)' }}
              className="grid grid-cols-1 lg:grid-cols-12 overflow-hidden border border-[#c69749]/30 dark:border-neutral-800 bg-[var(--brand-surface)] dark:bg-[#1e1318]"
            >
              <div className="lg:col-span-5 p-7 sm:p-10 lg:p-12 flex flex-col justify-center space-y-5">
                <p className="text-xs font-semibold tracking-wide text-[var(--brand-primary)] dark:text-[#e5b869]">
                  {siteSettings.brand.tagline}
                </p>
                <h1 className="font-display text-3xl sm:text-4xl lg:text-5xl font-bold leading-[1.18] text-neutral-900 dark:text-neutral-50 text-balance">
                  {sec.title}
                </h1>
                {sec.subtitle && (
                  <p className="text-sm sm:text-base text-neutral-600 dark:text-neutral-300 leading-relaxed max-w-md">
                    {sec.subtitle}
                  </p>
                )}
                <div className="flex flex-wrap items-center gap-3 pt-2">
                  <button
                    type="button"
                    onClick={() =>
                      document.getElementById('collections')?.scrollIntoView({ behavior: 'smooth' })
                    }
                    style={{
                      backgroundColor: 'var(--brand-button)',
                      color: 'var(--brand-button-text)',
                      borderRadius: 'var(--brand-radius)',
                    }}
                    className="px-6 py-3 text-sm font-semibold inline-flex items-center gap-2 transition-opacity hover:opacity-90 whitespace-nowrap"
                  >
                    <span>{sec.ctaLabel || 'কালেকশন দেখুন'}</span>
                    <ArrowRight className="w-4 h-4" />
                  </button>
                  <button
                    type="button"
                    onClick={() => onNavigate('/track')}
                    style={{ borderRadius: 'var(--brand-radius)' }}
                    className="px-5 py-3 text-sm font-medium border border-neutral-300 dark:border-neutral-700 text-neutral-800 dark:text-neutral-200 hover:bg-white/70 dark:hover:bg-neutral-800 transition-colors whitespace-nowrap"
                  >
                    অর্ডার ট্র্যাক করুন
                  </button>
                </div>
              </div>

              <div className="lg:col-span-7 relative min-h-[280px] sm:min-h-[380px] lg:min-h-[440px]">
                <SafeImage
                  src={
                    sec.imageUrl ||
                    '/src/assets/images/hero_three_piece_editorial_1796172779289.jpg'
                  }
                  alt={sec.title}
                  className="w-full h-full object-cover lg:h-full"
                />
              </div>
            </div>

            {/* Search, Filter & Theme Switch Bar directly under Hero */}
            <div className="mt-6 flex flex-col md:flex-row items-stretch md:items-center justify-between gap-3 p-3.5 bg-white dark:bg-[#1e1318] border border-neutral-200/80 dark:border-neutral-800 rounded-2xl">
              <div className="relative flex-1">
                <Search className="w-4 h-4 text-neutral-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="থ্রি-পিস খুঁজুন (যেমন: জামদানি, চিকনকারি, মসলিন, কোড)..."
                  className="w-full pl-10 pr-4 py-2.5 text-sm rounded-xl bg-neutral-50 dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-800 text-neutral-900 dark:text-neutral-100 focus:outline-none focus:ring-2 focus:ring-[var(--brand-primary)]"
                />
              </div>
              <div className="flex items-center gap-2 flex-wrap">
                <select
                  aria-label="পণ্য সাজান"
                  value={sortBy}
                  onChange={(e) => setSortBy(e.target.value as typeof sortBy)}
                  className="px-3.5 py-2.5 text-sm rounded-xl bg-neutral-50 dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-800 text-neutral-800 dark:text-neutral-200"
                >
                  <option value="featured">জনপ্রিয় ক্রমানুসারে</option>
                  <option value="price_asc">কম দাম থেকে বেশি</option>
                  <option value="price_desc">বেশি দাম থেকে কম</option>
                  <option value="discount">সর্বোচ্চ ছাড়</option>
                </select>
                <button
                  type="button"
                  onClick={toggleDarkMode}
                  aria-label="লাইট বা ডার্ক মোড পরিবর্তন করুন"
                  className="px-3.5 py-2.5 rounded-xl border border-neutral-200 dark:border-neutral-800 bg-neutral-50 dark:bg-neutral-900 text-neutral-700 dark:text-neutral-200 inline-flex items-center gap-2 text-sm hover:bg-neutral-100 dark:hover:bg-neutral-800 whitespace-nowrap"
                >
                  {darkMode ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
                  <span>{darkMode ? 'লাইট' : 'ডার্ক'}</span>
                </button>
              </div>
            </div>
          </section>
        );

      case 'categories':
        return (
          <section key={sec.id} id="collections" className="max-w-7xl mx-auto px-4 sm:px-6 py-8">
            <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-2 mb-6">
              <div>
                <h2 className="text-2xl sm:text-3xl font-bold text-neutral-900 dark:text-neutral-50">
                  {sec.title}
                </h2>
                {sec.subtitle && (
                  <p className="text-sm text-neutral-600 dark:text-neutral-400 mt-1">
                    {sec.subtitle}
                  </p>
                )}
              </div>
            </div>

            <div className="flex items-center gap-2 overflow-x-auto pb-2">
              <button
                type="button"
                onClick={() => setSelectedCategoryId('all')}
                style={
                  selectedCategoryId === 'all'
                    ? { backgroundColor: 'var(--brand-button)', color: 'var(--brand-button-text)' }
                    : undefined
                }
                className={`px-4 py-2 text-sm font-medium rounded-xl whitespace-nowrap shrink-0 transition-colors ${
                  selectedCategoryId === 'all'
                    ? ''
                    : 'bg-neutral-100 dark:bg-neutral-900 text-neutral-700 dark:text-neutral-300 hover:bg-neutral-200 dark:hover:bg-neutral-800'
                }`}
              >
                সব কালেকশন ({products.length})
              </button>
              {categories.map((cat) => (
                <button
                  key={cat.id}
                  type="button"
                  onClick={() => setSelectedCategoryId(cat.id)}
                  style={
                    selectedCategoryId === cat.id
                      ? { backgroundColor: 'var(--brand-button)', color: 'var(--brand-button-text)' }
                      : undefined
                  }
                  className={`px-4 py-2 text-sm font-medium rounded-xl whitespace-nowrap shrink-0 transition-colors ${
                    selectedCategoryId === cat.id
                      ? ''
                      : 'bg-neutral-100 dark:bg-neutral-900 text-neutral-700 dark:text-neutral-300 hover:bg-neutral-200 dark:hover:bg-neutral-800'
                  }`}
                >
                  {cat.name}
                </button>
              ))}
            </div>

            {/* Filtered Catalog Grid */}
            <div className="mt-6 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
              {filteredProducts.length === 0 ? (
                <div className="col-span-full py-12 text-center border border-dashed border-neutral-300 dark:border-neutral-700 rounded-2xl">
                  <p className="text-sm text-neutral-500 dark:text-neutral-400">
                    আপনার অনুসন্ধানের সাথে মিলে এমন কোনো থ্রি-পিস পাওয়া যায়নি।
                  </p>
                  <button
                    type="button"
                    onClick={() => {
                      setSearchQuery('');
                      setSelectedCategoryId('all');
                    }}
                    className="mt-3 text-sm font-medium text-[var(--brand-primary)] dark:text-[#e5b869] underline"
                  >
                    সব পণ্য দেখুন
                  </button>
                </div>
              ) : (
                filteredProducts.map((p) => (
                  <ProductCard key={p.id} product={p} onOpenProduct={onOpenProduct} />
                ))
              )}
            </div>
          </section>
        );

      case 'new_arrivals': {
        const items = products.filter((p) => p.isNewArrival).slice(0, 3);
        if (items.length === 0) return null;
        return (
          <section key={sec.id} className="max-w-7xl mx-auto px-4 sm:px-6 py-10 border-t border-neutral-100 dark:border-neutral-800/80">
            <div className="mb-6">
              <h2 className="text-2xl font-bold text-neutral-900 dark:text-neutral-50">{sec.title}</h2>
              {sec.subtitle && (
                <p className="text-sm text-neutral-600 dark:text-neutral-400 mt-1">{sec.subtitle}</p>
              )}
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
              {items.map((p) => (
                <ProductCard key={p.id} product={p} onOpenProduct={onOpenProduct} />
              ))}
            </div>
          </section>
        );
      }

      case 'best_sellers': {
        const items = products.filter((p) => p.isBestSeller).slice(0, 3);
        if (items.length === 0) return null;
        return (
          <section key={sec.id} className="max-w-7xl mx-auto px-4 sm:px-6 py-10 border-t border-neutral-100 dark:border-neutral-800/80">
            <div className="mb-6">
              <h2 className="text-2xl font-bold text-neutral-900 dark:text-neutral-50">{sec.title}</h2>
              {sec.subtitle && (
                <p className="text-sm text-neutral-600 dark:text-neutral-400 mt-1">{sec.subtitle}</p>
              )}
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
              {items.map((p) => (
                <ProductCard key={p.id} product={p} onOpenProduct={onOpenProduct} />
              ))}
            </div>
          </section>
        );
      }

      case 'trending':
      case 'special_discounts':
      case 'featured_collections': {
        const items =
          sec.type === 'special_discounts'
            ? products.filter((p) => p.discountedPrice && p.discountedPrice < p.regularPrice).slice(0, 3)
            : sec.type === 'featured_collections'
            ? products.filter((p) => p.isFeatured).slice(0, 3)
            : products.filter((p) => p.isTrending).slice(0, 3);
        if (items.length === 0 && activePromos.length === 0) return null;
        return (
          <section
            key={sec.id}
            id="offers"
            className="max-w-7xl mx-auto px-4 sm:px-6 py-10 border-t border-neutral-100 dark:border-neutral-800/80"
          >
            <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 mb-6">
              <div>
                <h2 className="text-2xl font-bold text-neutral-900 dark:text-neutral-50">{sec.title}</h2>
                {sec.subtitle && (
                  <p className="text-sm text-neutral-600 dark:text-neutral-400 mt-1">{sec.subtitle}</p>
                )}
              </div>
              {activePromos.length > 0 && (
                <div className="flex flex-wrap items-center gap-2">
                  {activePromos.map((promo) => (
                    <div
                      key={promo.id}
                      className="px-3.5 py-2 rounded-xl border border-[#c69749]/40 bg-[var(--brand-surface)] dark:bg-[#1e1318] text-xs flex items-center gap-2"
                    >
                      <Tag className="w-3.5 h-3.5 text-[var(--brand-primary)] dark:text-[#e5b869]" />
                      <span className="font-semibold text-neutral-900 dark:text-neutral-100">
                        কোড: {promo.code}
                      </span>
                      <span className="text-neutral-600 dark:text-neutral-400">
                        (
                        {promo.discountType === 'percentage'
                          ? `${promo.discountValue}% ছাড়`
                          : `${formatBDT(promo.discountValue)} ছাড়`}
                        )
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
              {items.map((p) => (
                <ProductCard key={p.id} product={p} onOpenProduct={onOpenProduct} />
              ))}
            </div>
          </section>
        );
      }

      case 'trust_badges':
        return (
          <section key={sec.id} className="max-w-7xl mx-auto px-4 sm:px-6 py-10 border-t border-neutral-100 dark:border-neutral-800/80">
            <div className="mb-6">
              <h2 className="text-2xl font-bold text-neutral-900 dark:text-neutral-50">{sec.title}</h2>
              {sec.subtitle && (
                <p className="text-sm text-neutral-600 dark:text-neutral-400 mt-1">{sec.subtitle}</p>
              )}
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
              {[
                {
                  icon: <Sparkles className="w-5 h-5 text-[var(--brand-primary)] dark:text-[#e5b869]" />,
                  title: '১০০% আসল ও মানসম্মত কাপড়',
                  desc: 'প্রতিটি থ্রি-পিস কোয়ালিটি চেক করে পাঠানো হয়।',
                },
                {
                  icon: <Truck className="w-5 h-5 text-[var(--brand-primary)] dark:text-[#e5b869]" />,
                  title: 'দ্রুত হোম ডেলিভারি',
                  desc: 'ঢাকায় ৳৭০ ও সারাদেশে ৳১২০ ডেলিভারি চার্জ।',
                },
                {
                  icon: <ShieldCheck className="w-5 h-5 text-[var(--brand-primary)] dark:text-[#e5b869]" />,
                  title: 'ক্যাশ অন ডেলিভারি সুবিধা',
                  desc: 'পণ্য হাতে বুঝে পেয়ে ডেলিভারি ম্যানকে টাকা দিন।',
                },
                {
                  icon: <RefreshCw className="w-5 h-5 text-[var(--brand-primary)] dark:text-[#e5b869]" />,
                  title: 'সহজ এক্সচেঞ্জ পলিসি',
                  desc: 'সাইজ বা ডিজাইনে সমস্যা হলে সহজ এক্সচেঞ্জ সুবিধা।',
                },
              ].map((item, idx) => (
                <div
                  key={idx}
                  className="p-5 rounded-2xl border border-[#c69749]/25 dark:border-neutral-800 bg-[var(--brand-surface)] dark:bg-[#1e1318] space-y-2"
                >
                  {item.icon}
                  <h3 className="text-base font-semibold text-neutral-900 dark:text-neutral-100">
                    {item.title}
                  </h3>
                  <p className="text-xs text-neutral-600 dark:text-neutral-400 leading-relaxed">
                    {item.desc}
                  </p>
                </div>
              ))}
            </div>
          </section>
        );

      case 'reviews':
        if (approvedReviews.length === 0) return null;
        return (
          <section key={sec.id} className="max-w-7xl mx-auto px-4 sm:px-6 py-10 border-t border-neutral-100 dark:border-neutral-800/80">
            <div className="mb-6">
              <h2 className="text-2xl font-bold text-neutral-900 dark:text-neutral-50">{sec.title}</h2>
              {sec.subtitle && (
                <p className="text-sm text-neutral-600 dark:text-neutral-400 mt-1">{sec.subtitle}</p>
              )}
            </div>
            <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
              {approvedReviews.slice(0, 6).map((rev) => (
                <div
                  key={rev.id}
                  className="p-5 rounded-2xl border border-neutral-200/80 dark:border-neutral-800 bg-white dark:bg-[#1e1318] space-y-3"
                >
                  <div className="flex items-center gap-1 text-[#c69749]">
                    {Array.from({ length: rev.rating }).map((_, i) => (
                      <Star key={i} className="w-4 h-4 fill-[#c69749]" />
                    ))}
                  </div>
                  <p className="text-sm text-neutral-700 dark:text-neutral-300 leading-relaxed">
                    “{rev.comment}”
                  </p>
                  <div className="text-xs text-neutral-500 dark:text-neutral-400">
                    <span className="font-semibold text-neutral-900 dark:text-neutral-100">
                      {rev.customerName}
                    </span>
                    {rev.location && (
                      <>
                        <span aria-hidden="true"> · </span>
                        <span>{rev.location}</span>
                      </>
                    )}
                  </div>
                </div>
              ))}
            </div>
          </section>
        );

      case 'newsletter':
        return (
          <section key={sec.id} className="max-w-7xl mx-auto px-4 sm:px-6 py-10">
            <div className="p-7 sm:p-10 rounded-2xl border border-[#c69749]/30 dark:border-neutral-800 bg-[var(--brand-surface)] dark:bg-[#1e1318] flex flex-col md:flex-row items-start md:items-center justify-between gap-6">
              <div className="space-y-1.5">
                <h2 className="text-xl font-bold text-neutral-900 dark:text-neutral-50">
                  {sec.title}
                </h2>
                <p className="text-sm text-neutral-600 dark:text-neutral-400">
                  {sec.subtitle || 'নতুন কালেকশন ও উৎসবের ছাড় সবার আগে পেতে নম্বর দিন।'}
                </p>
              </div>
              {newsletterSaved ? (
                <div className="flex items-center gap-2 text-sm text-emerald-700 dark:text-emerald-300 font-medium">
                  <CheckCircle2 className="w-4 h-4" />
                  <span>ধন্যবাদ! আপনাকে নতুন কালেকশনের আপডেট পাঠানো হবে।</span>
                </div>
              ) : (
                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    if (newsletterPhone.trim().length >= 6) setNewsletterSaved(true);
                  }}
                  className="flex w-full md:w-auto gap-2"
                >
                  <input
                    type="text"
                    value={newsletterPhone}
                    onChange={(e) => setNewsletterPhone(e.target.value)}
                    placeholder="মোবাইল বা ইমেইল লিখুন"
                    className="flex-1 md:w-64 px-4 py-2.5 text-sm rounded-xl border border-neutral-300 dark:border-neutral-700 bg-white dark:bg-neutral-900"
                  />
                  <button
                    type="submit"
                    style={{
                      backgroundColor: 'var(--brand-button)',
                      color: 'var(--brand-button-text)',
                    }}
                    className="px-5 py-2.5 rounded-xl text-sm font-semibold whitespace-nowrap"
                  >
                    সাবস্ক্রাইব
                  </button>
                </form>
              )}
            </div>
          </section>
        );

      default:
        return null;
    }
  };

  return (
    <main>
      {orderedSections.map(renderSection)}

      {recentlyViewed.length > 0 && (
        <section className="max-w-7xl mx-auto px-4 sm:px-6 py-8 border-t border-neutral-100 dark:border-neutral-800/80">
          <h2 className="text-lg font-semibold text-neutral-900 dark:text-neutral-100 mb-4">
            আপনি সম্প্রতি দেখেছেন
          </h2>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
            {recentlyViewed.map((p) => (
              <ProductCard key={p.id} product={p} onOpenProduct={onOpenProduct} />
            ))}
          </div>
        </section>
      )}
    </main>
  );
}
