import React from 'react';
import { Minus, Plus, ShoppingBag, Trash2, X } from 'lucide-react';
import { useStore } from '../../context/StoreContext';
import { formatBDT } from '../../utils/formatters';
import { SafeImage } from './SafeImage';

interface CartDrawerProps {
  onCheckout: () => void;
}

export function CartDrawer({ onCheckout }: CartDrawerProps) {
  const { cart, isCartOpen, setIsCartOpen, updateCartQty, removeFromCart } = useStore();

  if (!isCartOpen) return null;

  const subtotal = cart.reduce((sum, item) => sum + item.price * item.quantity, 0);

  return (
    <div className="fixed inset-0 z-50 flex justify-end no-print">
      <div
        className="fixed inset-0 bg-black/40 backdrop-blur-[2px]"
        onClick={() => setIsCartOpen(false)}
      />

      <aside className="relative w-full max-w-md bg-white dark:bg-[#1e1318] h-full flex flex-col shadow-2xl border-l border-neutral-200 dark:border-neutral-800">
        <div className="px-5 py-4 border-b border-neutral-200 dark:border-neutral-800 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <ShoppingBag className="w-5 h-5 text-[var(--brand-primary)] dark:text-[#e3b56c]" />
            <h2 className="text-base font-semibold text-neutral-900 dark:text-neutral-100">
              আপনার শপিং ব্যাগ ({cart.reduce((s, i) => s + i.quantity, 0)})
            </h2>
          </div>
          <button
            type="button"
            aria-label="ব্যাগ বন্ধ করুন"
            onClick={() => setIsCartOpen(false)}
            className="p-2 rounded-lg text-neutral-500 hover:bg-neutral-100 dark:hover:bg-neutral-800"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-5 space-y-4">
          {cart.length === 0 ? (
            <div className="py-16 text-center space-y-3">
              <ShoppingBag className="w-10 h-10 mx-auto text-neutral-300 dark:text-neutral-700" />
              <p className="text-sm text-neutral-500 dark:text-neutral-400">
                আপনার ব্যাগে এখনো কোনো থ্রি-পিস যোগ করা হয়নি।
              </p>
            </div>
          ) : (
            cart.map((item) => (
              <div
                key={`${item.productId}-${item.variationId || 'default'}`}
                className="flex gap-3.5 pb-4 border-b border-neutral-100 dark:border-neutral-800"
              >
                <div className="w-20 h-20 rounded-xl overflow-hidden bg-stone-100 dark:bg-neutral-900 shrink-0">
                  <SafeImage src={item.image} alt={item.name} />
                </div>
                <div className="flex-1 min-w-0 space-y-1">
                  <h3 className="text-sm font-medium text-neutral-900 dark:text-neutral-100 line-clamp-2">
                    {item.name}
                  </h3>
                  {item.variationLabel && (
                    <p className="text-xs text-neutral-500 dark:text-neutral-400">
                      {item.variationLabel}
                    </p>
                  )}
                  <div className="flex items-center justify-between pt-1">
                    <span className="text-sm font-semibold tabular-nums text-neutral-900 dark:text-neutral-50">
                      {formatBDT(item.price * item.quantity)}
                    </span>

                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        aria-label="পরিমাণ কমান"
                        onClick={() =>
                          updateCartQty(item.productId, item.variationId, item.quantity - 1)
                        }
                        className="w-7 h-7 rounded-lg border border-neutral-200 dark:border-neutral-700 flex items-center justify-center hover:bg-neutral-100 dark:hover:bg-neutral-800"
                      >
                        <Minus className="w-3.5 h-3.5" />
                      </button>
                      <span className="w-6 text-center text-xs font-medium tabular-nums">
                        {item.quantity}
                      </span>
                      <button
                        type="button"
                        aria-label="পরিমাণ বাড়ান"
                        onClick={() =>
                          updateCartQty(item.productId, item.variationId, item.quantity + 1)
                        }
                        className="w-7 h-7 rounded-lg border border-neutral-200 dark:border-neutral-700 flex items-center justify-center hover:bg-neutral-100 dark:hover:bg-neutral-800"
                      >
                        <Plus className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        aria-label="সরিয়ে ফেলুন"
                        onClick={() => removeFromCart(item.productId, item.variationId)}
                        className="p-1.5 text-neutral-400 hover:text-rose-600 ml-1"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  </div>
                </div>
              </div>
            ))
          )}
        </div>

        {cart.length > 0 && (
          <div className="p-5 border-t border-neutral-200 dark:border-neutral-800 bg-neutral-50/70 dark:bg-neutral-900/50 space-y-3">
            <div className="flex items-center justify-between text-sm">
              <span className="text-neutral-600 dark:text-neutral-400">মোট (ডেলিভারি চার্জ ছাড়া)</span>
              <span className="text-lg font-bold tabular-nums text-neutral-900 dark:text-neutral-50">
                {formatBDT(subtotal)}
              </span>
            </div>
            <button
              type="button"
              onClick={() => {
                setIsCartOpen(false);
                onCheckout();
              }}
              style={{
                backgroundColor: 'var(--brand-button)',
                color: 'var(--brand-button-text)',
                borderRadius: 'var(--brand-radius)',
              }}
              className="w-full py-3.5 text-sm font-semibold transition-opacity hover:opacity-90"
            >
              অর্ডার সম্পন্ন করুন (চেকআউট)
            </button>
          </div>
        )}
      </aside>
    </div>
  );
}
