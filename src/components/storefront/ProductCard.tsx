import React from 'react';
import { Heart, ShoppingBag } from 'lucide-react';
import { useStore } from '../../context/StoreContext';
import { Product } from '../../types/ecommerce';
import { formatBDT } from '../../utils/formatters';
import { SafeImage } from './SafeImage';

interface ProductCardProps {
  product: Product;
  onOpenProduct: (slug: string) => void;
}

export function ProductCard({ product, onOpenProduct }: ProductCardProps) {
  const { addToCart, wishlistIds, toggleWishlist, siteSettings } = useStore();
  const layout = siteSettings.theme.productCardLayout || 'boutique';
  const isWishlisted = wishlistIds.includes(product.id);
  const effectivePrice =
    product.discountedPrice && product.discountedPrice < product.regularPrice
      ? product.discountedPrice
      : product.regularPrice;
  const hasDiscount = product.discountedPrice && product.discountedPrice < product.regularPrice;
  const discountPct = hasDiscount
    ? Math.round(((product.regularPrice - effectivePrice) / product.regularPrice) * 100)
    : 0;
  const inStock = product.isAvailable && product.stockQuantity > 0;

  const handleQuickAdd = (e: React.MouseEvent) => {
    e.stopPropagation();
    if (!inStock) return;
    const defaultVar = product.variations?.[0];
    addToCart({
      productId: product.id,
      sku: product.sku,
      slug: product.slug,
      name: product.name,
      image: defaultVar?.imageUrl || product.images[0] || '',
      price: effectivePrice,
      regularPrice: product.regularPrice,
      quantity: 1,
      variationId: defaultVar?.id,
      variationLabel: defaultVar
        ? `${defaultVar.colorName} · ${defaultVar.size}`
        : undefined,
      maxStock: defaultVar ? defaultVar.stock : product.stockQuantity,
    });
  };

  return (
    <article
      onClick={() => onOpenProduct(product.slug)}
      style={{ borderRadius: 'var(--brand-radius)' }}
      className={`group cursor-pointer overflow-hidden transition-transform duration-200 hover:-translate-y-0.5 bg-white dark:bg-[#1e1318] ${
        layout === 'bordered'
          ? 'border border-neutral-200 dark:border-neutral-800'
          : 'border border-neutral-100 dark:border-neutral-800/70'
      }`}
    >
      <div className="relative aspect-[4/3] w-full overflow-hidden bg-stone-100 dark:bg-neutral-900">
        <SafeImage
          src={product.images[0]}
          alt={product.name}
          className="w-full h-full object-cover transition-transform duration-300 group-hover:scale-[1.03]"
        />
        <button
          type="button"
          aria-label="পছন্দের তালিকায় রাখুন"
          onClick={(e) => {
            e.stopPropagation();
            toggleWishlist(product.id);
          }}
          className="absolute top-3 right-3 w-9 h-9 rounded-full bg-white/90 dark:bg-neutral-900/90 flex items-center justify-center text-neutral-700 dark:text-neutral-200 hover:text-[var(--brand-primary)] transition-colors"
        >
          <Heart
            className={`w-4 h-4 ${isWishlisted ? 'fill-[var(--brand-primary)] text-[var(--brand-primary)]' : ''}`}
          />
        </button>
      </div>

      <div className={layout === 'compact' ? 'p-3.5 space-y-2' : 'p-4 sm:p-5 space-y-2.5'}>
        {/* Unboxed zero-pill metadata line */}
        <div className="flex items-center gap-2 text-xs text-neutral-500 dark:text-neutral-400 truncate">
          <span>{product.categoryName || 'থ্রি-পিস'}</span>
          <span aria-hidden="true">·</span>
          <span>{inStock ? 'স্টকে আছে' : 'স্টক শেষ'}</span>
          {hasDiscount && (
            <>
              <span aria-hidden="true">·</span>
              <span className="text-[var(--brand-primary)] dark:text-[#e5b869] font-medium">
                {discountPct}% ছাড়
              </span>
            </>
          )}
        </div>

        <h3 className="text-base font-semibold leading-snug text-neutral-900 dark:text-neutral-100 line-clamp-2 min-h-[2.75rem]">
          {product.name}
        </h3>

        <div className="flex items-center justify-between gap-3 pt-1">
          <div className="flex items-baseline gap-2 tabular-nums">
            <span className="text-base font-bold text-neutral-900 dark:text-neutral-50">
              {formatBDT(effectivePrice)}
            </span>
            {hasDiscount && (
              <span className="text-xs text-neutral-400 line-through">
                {formatBDT(product.regularPrice)}
              </span>
            )}
          </div>

          <button
            type="button"
            disabled={!inStock}
            onClick={handleQuickAdd}
            style={{
              backgroundColor: inStock ? 'var(--brand-button)' : undefined,
              color: inStock ? 'var(--brand-button-text)' : undefined,
              borderRadius: 'calc(var(--brand-radius) * 0.75)',
            }}
            className="px-3.5 py-2 text-xs font-medium inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 transition-opacity hover:opacity-90 disabled:bg-neutral-200 disabled:text-neutral-500 dark:disabled:bg-neutral-800"
          >
            <ShoppingBag className="w-3.5 h-3.5" />
            <span>{inStock ? 'ব্যাগে যোগ করুন' : 'স্টক নেই'}</span>
          </button>
        </div>
      </div>
    </article>
  );
}
