import React, { useEffect, useState } from 'react';
import {
  ArrowLeft,
  BarChart3,
  Bell,
  Boxes,
  CreditCard,
  FileSpreadsheet,
  FolderTree,
  Globe,
  LayoutDashboard,
  LayoutTemplate,
  LogOut,
  Menu,
  MessageCircle,
  Package,
  Paintbrush,
  Percent,
  Settings,
  Share2,
  Shield,
  ShoppingCart,
  Truck,
  Users,
  UserCheck,
  X,
} from 'lucide-react';
import { collection, onSnapshot, orderBy, query } from 'firebase/firestore';
import { useAuth } from '../../context/AuthContext';
import { useStore } from '../../context/StoreContext';
import { db } from '../../lib/firebase';
import {
  AbandonedCartRecord,
  AdminInvite,
  AdminUser,
  AuditLog,
  CustomerRecord,
  NotificationLog,
  Order,
  StockLog,
} from '../../types/ecommerce';
import { OperationType, handleFirestoreError } from '../../utils/firestoreErrors';
import { AdminCatalog } from './AdminCatalog';
import { AdminCommunicationsAndSystem } from './AdminCommunicationsAndSystem';
import { AdminCustomersAndReports } from './AdminCustomersAndReports';
import { AdminCustomization } from './AdminCustomization';
import { AdminOperations } from './AdminOperations';
import { AdminOrders } from './AdminOrders';
import { AdminOverview } from './AdminOverview';

interface AdminDashboardProps {
  onNavigateStorefront: (path: string) => void;
}

const ADMIN_MENU = [
  { id: 'dashboard', label: 'Dashboard', bn: 'ড্যাশবোর্ড', icon: LayoutDashboard },
  { id: 'orders', label: 'Orders', bn: 'অর্ডারসমূহ', icon: ShoppingCart },
  { id: 'products', label: 'Products', bn: 'পণ্যসমূহ', icon: Package },
  { id: 'categories', label: 'Categories', bn: 'ক্যাটাগরি', icon: FolderTree },
  { id: 'inventory', label: 'Inventory', bn: 'ইনভেন্টরি ও স্টক', icon: Boxes },
  { id: 'customers', label: 'Customers', bn: 'কাস্টমার', icon: Users },
  { id: 'payments', label: 'Payments', bn: 'পেমেন্ট সেটিংস', icon: CreditCard },
  { id: 'delivery', label: 'Delivery Settings', bn: 'ডেলিভারি জোন', icon: Truck },
  { id: 'steadfast', label: 'Steadfast Courier', bn: 'Steadfast কুরিয়ার', icon: Globe },
  { id: 'promotions', label: 'Promotions', bn: 'প্রোমোশন ও কুপন', icon: Percent },
  { id: 'landing_pages', label: 'Landing Pages', bn: 'ল্যান্ডিং পেজ', icon: LayoutTemplate },
  { id: 'homepage_builder', label: 'Homepage Builder', bn: 'হোমপেজ বিল্ডার', icon: BarChart3 },
  { id: 'customizer', label: 'Website Customizer', bn: 'ওয়েবসাইট কাস্টমাইজার', icon: Paintbrush },
  { id: 'whatsapp', label: 'WhatsApp Settings', bn: 'হোয়াটসঅ্যাপ সেটিংস', icon: MessageCircle },
  { id: 'social', label: 'Social Media', bn: 'সোশ্যাল মিডিয়া', icon: Share2 },
  { id: 'notifications', label: 'Notifications', bn: 'নোটিফিকেশন', icon: Bell },
  { id: 'reports', label: 'Reports & Analytics', bn: 'Excel রিপোর্ট', icon: FileSpreadsheet },
  { id: 'staff', label: 'Staff & Permissions', bn: 'স্টাফ ও রোল', icon: UserCheck },
  { id: 'security', label: 'Security & Audit Logs', bn: 'নিরাপত্তা ও অডিট লগ', icon: Shield },
  { id: 'general', label: 'General Settings', bn: 'সাধারণ সেটিংস', icon: Settings },
] as const;

export function AdminDashboard({ onNavigateStorefront }: AdminDashboardProps) {
  const {
    user,
    adminProfile,
    authReady,
    isAuthorizedAdmin,
    authError,
    loginWithGoogle,
    logout,
  } = useAuth();
  const { products, categories, promotions, reviews, siteSettings, draftSettings } = useStore();

  const [activeSection, setActiveSection] = useState<string>('dashboard');
  const [sidebarOpen, setSidebarOpen] = useState(false);

  const [orders, setOrders] = useState<Order[]>([]);
  const [customers, setCustomers] = useState<CustomerRecord[]>([]);
  const [stockLogs, setStockLogs] = useState<StockLog[]>([]);
  const [adminUsers, setAdminUsers] = useState<AdminUser[]>([]);
  const [adminInvites, setAdminInvites] = useState<AdminInvite[]>([]);
  const [auditLogs, setAuditLogs] = useState<AuditLog[]>([]);
  const [notificationLogs, setNotificationLogs] = useState<NotificationLog[]>([]);
  const [abandonedCarts, setAbandonedCarts] = useState<AbandonedCartRecord[]>([]);

  const isFirebaseAdmin = Boolean(authReady && user && adminProfile && adminProfile.isActive);

  // Subscribe to protected Firestore admin collections ONLY when verified with Firebase Admin Auth
  useEffect(() => {
    if (!isFirebaseAdmin) return;

    const unsubs = [
      onSnapshot(
        query(collection(db, 'orders'), orderBy('createdAt', 'desc')),
        (snap) => {
          setOrders(snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<Order, 'id'>) })));
        },
        (err) => handleFirestoreError(err, OperationType.LIST, 'orders')
      ),
      onSnapshot(
        collection(db, 'customers'),
        (snap) => {
          setCustomers(
            snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<CustomerRecord, 'id'>) }))
          );
        },
        (err) => handleFirestoreError(err, OperationType.LIST, 'customers')
      ),
      onSnapshot(
        query(collection(db, 'stock_logs'), orderBy('createdAt', 'desc')),
        (snap) => {
          setStockLogs(snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<StockLog, 'id'>) })));
        },
        (err) => handleFirestoreError(err, OperationType.LIST, 'stock_logs')
      ),
      onSnapshot(
        collection(db, 'admins'),
        (snap) => {
          setAdminUsers(snap.docs.map((d) => d.data() as AdminUser));
        },
        (err) => handleFirestoreError(err, OperationType.LIST, 'admins')
      ),
      onSnapshot(
        collection(db, 'admin_invites'),
        (snap) => {
          setAdminInvites(
            snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<AdminInvite, 'id'>) }))
          );
        },
        (err) => handleFirestoreError(err, OperationType.LIST, 'admin_invites')
      ),
      onSnapshot(
        query(collection(db, 'audit_logs'), orderBy('createdAt', 'desc')),
        (snap) => {
          setAuditLogs(snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<AuditLog, 'id'>) })));
        },
        (err) => handleFirestoreError(err, OperationType.LIST, 'audit_logs')
      ),
      onSnapshot(
        query(collection(db, 'notifications_log'), orderBy('createdAt', 'desc')),
        (snap) => {
          setNotificationLogs(
            snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<NotificationLog, 'id'>) }))
          );
        },
        (err) => handleFirestoreError(err, OperationType.LIST, 'notifications_log')
      ),
      onSnapshot(
        query(collection(db, 'abandoned_carts'), orderBy('createdAt', 'desc')),
        (snap) => {
          setAbandonedCarts(
            snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<AbandonedCartRecord, 'id'>) }))
          );
        },
        (err) => handleFirestoreError(err, OperationType.LIST, 'abandoned_carts')
      ),
    ];

    return () => unsubs.forEach((u) => u());
  }, [isFirebaseAdmin]);

  if (!authReady) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-neutral-50 dark:bg-[#120e10]">
        <p className="text-sm text-neutral-500">অ্যাডমিন সেশন যাচাই হচ্ছে...</p>
      </div>
    );
  }

  // Google-only Admin Gate (fallback when navigating directly to /admin while logged out)
  if (!isAuthorizedAdmin) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-[var(--brand-surface)] dark:bg-[#140c10] p-6">
        <div className="max-w-md w-full bg-white dark:bg-[#1e1318] border border-neutral-200 dark:border-neutral-800 rounded-2xl p-8 space-y-6 text-center">
          <div className="space-y-2">
            {siteSettings.brand.logoUrl && (
              <img
                src={siteSettings.brand.logoUrl}
                alt={siteSettings.brand.name}
                className="w-14 h-14 rounded-xl object-cover mx-auto border border-[#c69749]/40"
              />
            )}
            <h1 className="font-display text-3xl font-bold text-neutral-900 dark:text-neutral-50">
              {siteSettings.brand.name}
            </h1>
            <p className="text-sm text-neutral-600 dark:text-neutral-400">
              অনুমোদিত Google (Gmail) অ্যাকাউন্ট দিয়ে সাইন-ইন করুন।
            </p>
          </div>

          {authError && (
            <div className="p-3.5 rounded-xl bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-800 text-xs text-rose-700 dark:text-rose-200">
              {authError}
            </div>
          )}

          {user && !isAuthorizedAdmin ? (
            <div className="space-y-3">
              <p className="text-xs text-neutral-500">
                লগইন করা অ্যাকাউন্ট: <strong>{user.email}</strong> (অ্যাডমিন অনুমোদন নেই)
              </p>
              <button
                type="button"
                onClick={logout}
                className="w-full py-3 rounded-xl border border-neutral-300 dark:border-neutral-700 text-sm font-medium"
              >
                অন্য Gmail দিয়ে চেষ্টা করুন (লগআউট)
              </button>
            </div>
          ) : (
            <button
              type="button"
              onClick={loginWithGoogle}
              className="w-full h-12 px-5 rounded-full bg-white hover:bg-[#f8f9fa] active:bg-[#f1f3f4] text-[#3c4043] border border-[#dadce0] shadow-xs text-sm font-medium transition-colors flex items-center justify-center gap-3 cursor-pointer"
            >
              <svg className="w-5 h-5 shrink-0" viewBox="0 0 24 24" aria-hidden="true">
                <path fill="#4285F4" d="M23.745 12.27c0-.7-.06-1.4-.19-2.07H12v4.51h6.6c-.29 1.52-1.14 2.82-2.4 3.68v3.05h3.88c2.27-2.09 3.665-5.17 3.665-9.17Z" />
                <path fill="#34A853" d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.88-3.05c-1.08.72-2.45 1.16-4.05 1.16-3.12 0-5.77-2.11-6.72-4.96H1.29v3.14C3.26 21.3 7.31 24 12 24Z" />
                <path fill="#FBBC05" d="M5.28 14.24c-.24-.72-.38-1.49-.38-2.24s.14-1.52.38-2.24V6.62H1.29C.47 8.24 0 10.06 0 12s.47 3.76 1.29 5.38l3.99-3.14Z" />
                <path fill="#EA4335" d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0 7.31 0 3.26 2.7 1.29 6.62l3.99 3.14c.95-2.85 3.6-4.96 6.72-4.96Z" />
              </svg>
              <span>Continue with Google · Google দিয়ে লগইন করুন</span>
            </button>
          )}

          <button
            type="button"
            onClick={() => onNavigateStorefront('/')}
            className="text-xs text-neutral-500 hover:underline inline-flex items-center gap-1"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            <span>স্টোরফ্রন্টে ফিরে যান</span>
          </button>
        </div>
      </div>
    );
  }

  const renderSection = () => {
    switch (activeSection) {
      case 'dashboard':
        return (
          <AdminOverview
            orders={orders}
            products={products}
            siteSettings={siteSettings}
            onSelectSection={setActiveSection}
          />
        );
      case 'orders':
        return <AdminOrders orders={orders} siteSettings={siteSettings} />;
      case 'products':
      case 'categories':
      case 'inventory':
        return (
          <AdminCatalog
            mode={activeSection}
            products={products}
            categories={categories}
            stockLogs={stockLogs}
            siteSettings={siteSettings}
          />
        );
      case 'customers':
      case 'reports':
        return (
          <AdminCustomersAndReports
            mode={activeSection}
            customers={customers}
            orders={orders}
            products={products}
          />
        );
      case 'payments':
      case 'delivery':
      case 'steadfast':
      case 'promotions':
        return (
          <AdminOperations
            mode={activeSection}
            siteSettings={siteSettings}
            promotions={promotions}
          />
        );
      case 'landing_pages':
      case 'homepage_builder':
      case 'customizer':
        return (
          <AdminCustomization
            mode={activeSection}
            products={products}
            siteSettings={siteSettings}
            draftSettings={draftSettings}
            onNavigateStorefront={onNavigateStorefront}
          />
        );
      case 'whatsapp':
      case 'social':
      case 'notifications':
      case 'staff':
      case 'security':
      case 'general':
        return (
          <AdminCommunicationsAndSystem
            mode={activeSection}
            siteSettings={siteSettings}
            adminUsers={adminUsers}
            adminInvites={adminInvites}
            auditLogs={auditLogs}
            notificationLogs={notificationLogs}
            reviews={reviews}
            abandonedCarts={abandonedCarts}
            orders={orders}
            products={products}
          />
        );
      default:
        return null;
    }
  };

  return (
    <div className="min-h-screen flex bg-neutral-50 dark:bg-[#140c10] text-neutral-900 dark:text-neutral-100">
      {/* Sidebar */}
      <aside
        className={`no-print fixed inset-y-0 left-0 z-40 w-64 bg-white dark:bg-[#1e1318] border-r border-neutral-200 dark:border-neutral-800 flex flex-col transition-transform lg:translate-x-0 lg:static ${
          sidebarOpen ? 'translate-x-0' : '-translate-x-full'
        }`}
      >
        <div className="h-16 px-4 border-b border-neutral-200 dark:border-neutral-800 flex items-center justify-between">
          <span className="font-display text-xl font-bold truncate">
            {siteSettings.brand.name}
          </span>
          <button
            type="button"
            onClick={() => setSidebarOpen(false)}
            className="lg:hidden p-1.5"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <nav className="flex-1 overflow-y-auto p-3 space-y-0.5">
          {ADMIN_MENU.map((item) => {
            const Icon = item.icon;
            const active = activeSection === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => {
                  setActiveSection(item.id);
                  setSidebarOpen(false);
                }}
                className={`w-full flex items-center gap-2.5 px-3 py-2 rounded-lg text-xs font-medium transition-colors text-left ${
                  active
                    ? 'bg-[#8e1344] text-white'
                    : 'text-neutral-700 dark:text-neutral-300 hover:bg-neutral-100 dark:hover:bg-neutral-800'
                }`}
              >
                <Icon className="w-4 h-4 shrink-0" />
                <span className="truncate">{item.bn}</span>
              </button>
            );
          })}
        </nav>

        <div className="p-3 border-t border-neutral-200 dark:border-neutral-800 space-y-2 text-xs">
          <div className="px-2">
            <p className="font-semibold truncate">
              {adminProfile?.displayName || adminProfile?.email}
            </p>
            <p className="text-[11px] text-neutral-500">{adminProfile?.role}</p>
          </div>
          <div className="flex gap-1.5">
            <button
              type="button"
              onClick={() => onNavigateStorefront('/')}
              className="flex-1 py-2 rounded-lg border text-center hover:bg-neutral-50 dark:hover:bg-neutral-800"
            >
              স্টোর দেখুন
            </button>
            <button
              type="button"
              onClick={logout}
              aria-label="লগআউট"
              className="p-2 rounded-lg border text-rose-600 hover:bg-rose-50"
            >
              <LogOut className="w-4 h-4" />
            </button>
          </div>
        </div>
      </aside>

      {/* Main Content */}
      <div className="flex-1 min-w-0 flex flex-col">
        <header className="no-print h-14 px-4 sm:px-6 bg-white dark:bg-[#1e1318] border-b border-neutral-200 dark:border-neutral-800 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => setSidebarOpen(true)}
              className="lg:hidden p-2 -ml-2"
            >
              <Menu className="w-5 h-5" />
            </button>
            <span className="text-xs text-neutral-500">
              Admin / {ADMIN_MENU.find((m) => m.id === activeSection)?.label}
            </span>
          </div>
          <span className="text-xs font-medium text-neutral-600 dark:text-neutral-300 truncate">
            {adminProfile?.email}
          </span>
        </header>

        <main className="flex-1 p-4 sm:p-6 overflow-y-auto">{renderSection()}</main>
      </div>
    </div>
  );
}
