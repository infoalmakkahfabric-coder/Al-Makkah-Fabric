export type AdminRole = 'super_admin' | 'manager' | 'moderator' | 'order_manager' | 'inventory_manager';

export type OrderStatus =
  | 'new'
  | 'confirmation_pending'
  | 'confirmed'
  | 'processing'
  | 'ready_to_ship'
  | 'shipped'
  | 'delivered'
  | 'cancelled'
  | 'returned'
  | 'refunded';

export type PaymentStatus = 'pending' | 'paid' | 'failed' | 'refunded';

export type CustomerCategory =
  | 'new'
  | 'regular'
  | 'repeat'
  | 'vip'
  | 'high_cancellation'
  | 'manual_review';

export interface ProductVariation {
  id: string;
  designName: string;
  colorName: string;
  colorHex: string;
  size: string;
  fabric: string;
  stock: number;
  imageUrl?: string;
  skuSuffix?: string;
}

export interface ProductLandingConfig {
  enabled: boolean;
  customHeadline: string;
  customSubheadline: string;
  highlights: string[];
  ctaText: string;
  showCountdown: boolean;
  urgencyText: string;
  trustNote: string;
}

export interface Product {
  id: string;
  sku: string;
  slug: string;
  name: string;
  description: string;
  categoryId: string;
  categoryName: string;
  regularPrice: number;
  discountedPrice?: number;
  stockQuantity: number;
  isAvailable: boolean;
  isFeatured: boolean;
  isNewArrival: boolean;
  isBestSeller: boolean;
  isTrending: boolean;
  images: string[];
  videoUrl?: string;
  variations: ProductVariation[];
  seoTitle?: string;
  seoDescription?: string;
  landingConfig?: ProductLandingConfig;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface Category {
  id: string;
  name: string;
  slug: string;
  description?: string;
  imageUrl?: string;
  sortOrder: number;
  isActive: boolean;
  createdAt?: unknown;
}

export interface CartItem {
  productId: string;
  sku: string;
  slug: string;
  name: string;
  image: string;
  price: number;
  regularPrice: number;
  quantity: number;
  variationId?: string;
  variationLabel?: string;
  maxStock: number;
}

export interface OrderItem {
  productId: string;
  sku: string;
  name: string;
  image: string;
  unitPrice: number;
  quantity: number;
  variationId?: string;
  variationLabel?: string;
}

export interface OrderActivityEntry {
  status: string;
  note: string;
  actor: string;
  timestamp: string;
}

export interface Order {
  id: string;
  orderNumber: string;
  customerName: string;
  customerPhone: string;
  division: string;
  district: string;
  upazila?: string;
  area?: string;
  postcode?: string;
  addressDetails: string;
  deliveryNote?: string;
  deliveryZone?: string;
  items: OrderItem[];
  subtotal: number;
  deliveryCharge: number;
  discountAmount?: number;
  totalAmount: number;
  couponCode?: string;
  paymentMethod: string;
  transactionId?: string;
  paymentStatus: PaymentStatus;
  status: OrderStatus;
  courierName?: string;
  consignmentId?: string;
  courierStatus?: string;
  internalNote?: string;
  customerNote?: string;
  customerUid?: string;
  stockDeducted?: boolean;
  activityLog?: OrderActivityEntry[];
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface OrderTracking {
  orderNumber: string;
  phoneLast4: string;
  status: OrderStatus;
  paymentStatus: PaymentStatus;
  itemCount: number;
  totalAmount: number;
  courierName?: string;
  consignmentId?: string;
  courierStatus?: string;
  updatedAt?: unknown;
}

export interface CustomerRecord {
  id: string;
  name: string;
  phone: string;
  lastAddress?: string;
  division?: string;
  district?: string;
  category: CustomerCategory;
  totalOrders: number;
  deliveredOrders: number;
  cancelledOrders: number;
  totalSpending: number;
  notes?: string;
  lastOrderAt?: unknown;
  updatedAt?: unknown;
}

export interface Promotion {
  id: string;
  title: string;
  code: string;
  discountType: 'percentage' | 'fixed';
  discountValue: number;
  minOrderAmount?: number;
  isFlashSale?: boolean;
  isActive: boolean;
  startsAt?: string;
  endsAt?: string;
  createdAt?: unknown;
}

export interface Review {
  id: string;
  productId: string;
  customerName: string;
  location?: string;
  rating: number;
  comment: string;
  isApproved: boolean;
  createdAt?: unknown;
}

export interface HomepageSection {
  id: string;
  type:
    | 'promo_banner'
    | 'hero'
    | 'categories'
    | 'new_arrivals'
    | 'best_sellers'
    | 'trending'
    | 'special_discounts'
    | 'featured_collections'
    | 'reviews'
    | 'trust_badges'
    | 'newsletter';
  title: string;
  subtitle?: string;
  ctaLabel?: string;
  imageUrl?: string;
  enabled: boolean;
  sortOrder: number;
}

export interface DeliveryZone {
  id: string;
  name: string;
  charge: number;
  estimatedDays: string;
  districts: string[];
  areas: string[];
  isDefaultOutside?: boolean;
  isActive: boolean;
}

export interface PaymentMethodConfig {
  id: string;
  name: string;
  type: 'cod' | 'bkash' | 'nagad' | 'rocket' | 'bank' | 'custom';
  enabled: boolean;
  accountNumber?: string;
  accountType?: string;
  instructions: string;
  requireTransactionId: boolean;
  verificationMode: 'manual' | 'gateway' | 'cod';
}

export interface WhatsAppTemplate {
  id: string;
  label: string;
  category: 'welcome' | 'order' | 'delivery' | 'payment' | 'availability';
  message: string;
  isActive: boolean;
}

export interface WhatsAppConfig {
  enabled: boolean;
  phoneNumber: string;
  welcomeMessage: string;
  templates: WhatsAppTemplate[];
}

export interface SocialLink {
  id: string;
  platform: 'facebook' | 'instagram' | 'tiktok' | 'youtube' | 'whatsapp' | 'other';
  label: string;
  url: string;
  enabled: boolean;
}

export interface NotificationTemplate {
  event: OrderStatus | 'order_received';
  label: string;
  enabled: boolean;
  channel: 'sms' | 'whatsapp' | 'email';
  template: string;
}

export interface SiteSettings {
  brand: {
    name: string;
    tagline: string;
    logoUrl: string;
    faviconUrl: string;
    promoTopBarText: string;
    promoTopBarEnabled: boolean;
    phone: string;
    email: string;
    address: string;
    copyrightText: string;
  };
  theme: {
    defaultMode: 'light' | 'dark';
    primaryColor: string;
    secondaryColor: string;
    backgroundColor: string;
    surfaceColor: string;
    textColor: string;
    buttonColor: string;
    buttonTextColor: string;
    fontFamily: 'Noto Sans Bengali' | 'System Default' | 'Hind Siliguri' | 'Plus Jakarta Sans';
    borderRadius: number;
    headerStyle: 'classic' | 'centered' | 'minimal';
    footerStyle: 'editorial' | 'compact';
    productCardLayout: 'boutique' | 'compact' | 'bordered';
  };
  homepageSections: HomepageSection[];
  deliveryZones: DeliveryZone[];
  paymentMethods: PaymentMethodConfig[];
  whatsapp: WhatsAppConfig;
  socialLinks: SocialLink[];
  notificationsConfig: {
    autoSendOnOrder: boolean;
    templates: NotificationTemplate[];
    webPush?: {
      autoPromptOnVisit: boolean;
      notifyOnOrderConfirmation: boolean;
      notifyOnOrderStatusChange: boolean;
      notifyOnOffers: boolean;
      notifyOnProductChanges: boolean;
      notifyOnStoreUpdates: boolean;
    };
  };
  analytics: {
    facebookPixelId: string;
    googleAnalyticsId: string;
    abandonedCartTrackingEnabled: boolean;
  };
  inventoryRules: {
    autoDeductOnConfirm: boolean;
    autoRestoreOnCancel: boolean;
    lowStockThreshold: number;
  };
  updatedAt?: unknown;
}

export interface StockLog {
  id: string;
  productId: string;
  productName: string;
  variationLabel?: string;
  delta: number;
  previousStock: number;
  newStock: number;
  reason: string;
  orderId?: string;
  actorEmail: string;
  createdAt?: unknown;
}

export interface AdminUser {
  uid: string;
  email: string;
  displayName?: string;
  role: AdminRole;
  isActive: boolean;
  createdAt?: unknown;
}

export interface AdminInvite {
  id: string;
  email: string;
  role: AdminRole;
  invitedBy: string;
  isActive: boolean;
  createdAt?: unknown;
}

export interface AuditLog {
  id: string;
  actorUid: string;
  actorEmail: string;
  action: string;
  targetType: string;
  targetId?: string;
  details?: string;
  createdAt?: unknown;
}

export interface NotificationLog {
  id: string;
  orderId: string;
  channel: 'sms' | 'email' | 'whatsapp';
  recipient: string;
  event: string;
  status: 'sent' | 'failed' | 'skipped';
  providerMessage?: string;
  createdAt?: unknown;
}

export interface AbandonedCartRecord {
  id: string;
  customerName?: string;
  customerPhone: string;
  itemsCount: number;
  subtotal: number;
  recovered: boolean;
  createdAt?: unknown;
}

export interface CustomerAccountProfile {
  id: string;
  authMode: 'google' | 'phone';
  email?: string;
  name: string;
  phone: string;
  division: string;
  district: string;
  upazila: string;
  area: string;
  postcode?: string;
  addressDetails: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface ModeratorAccount {
  moderatorId: string;
  displayName: string;
  role: AdminRole;
  linkedEmail?: string;
  isActive: boolean;
  createdBy: string;
  createdAt: string;
}

