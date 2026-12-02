# Security Specification & Payload-First Verification

## 1. Data Invariants
1. **Admin RBAC & Email Verification**: Only authenticated users with `request.auth.token.email_verified == true` who either match the bootstrapped Super Admin (`info.almakkahfabric@gmail.com`) or exist in `/admins/{uid}` with `isActive == true` can perform admin reads/writes.
2. **PII Isolation (`orders`, `customers`, `abandoned_carts`, `audit_logs`, `notifications_log`)**: Unauthenticated storefront guests CANNOT list or read `orders`, `customers`, `abandoned_carts`, `audit_logs`, or `notifications_log`. Guest order tracking reads only `/order_tracking/{orderId}` via single-document `get` (no `list`), containing zero full names, phone numbers, or addresses.
3. **Atomic Order Creation (`existsAfter`)**: Every guest order creation in `/orders/{orderId}` must atomically create its matching `/order_tracking/{orderId}` status mirror in the same batch, initialized strictly with `status == 'new'`, `paymentStatus == 'pending'`, and `stockDeducted == false`.
4. **Catalog & Price Integrity**: Guests cannot create, modify, or delete `products`, `categories`, `promotions`, `site_settings`, or `stock_logs`.
5. **Immutable Audit Trail**: `audit_logs` and `stock_logs` cannot be updated or deleted once created.
6. **Self-Role Escalation Prevention**: Users claiming an `/admins/{uid}` profile can only claim the exact `role` assigned to their verified email in `/admin_invites/{inviteId}` (or `super_admin` for `info.almakkahfabric@gmail.com`), and cannot change their own `role` after creation.

## 2. The "Dirty Dozen" Attack Payloads
1. **Unauthenticated `orders` list scrape**: `getDocs(collection(db, 'orders'))` -> `PERMISSION_DENIED`.
2. **Unauthenticated `order_tracking` list scrape**: `getDocs(collection(db, 'order_tracking'))` -> `PERMISSION_DENIED`.
3. **Shadow field injection on `orders` create**: Guest inserts `isAdminVerified: true` or `courierConsignmentId: 'FAKE123'` -> `PERMISSION_DENIED`.
4. **Status shortcutting on `orders` create**: Guest submits `status: 'delivered'` or `paymentStatus: 'paid'` -> `PERMISSION_DENIED`.
5. **Orphan `orders` create without `order_tracking` mirror**: Guest writes `/orders/{id}` without `/order_tracking/{id}` -> `PERMISSION_DENIED` (`existsAfter` fails).
6. **Price tampering / Product mutation by guest**: Guest updates `products/{id}` `discountedPrice: 1` -> `PERMISSION_DENIED`.
7. **Unverified email admin spoofing**: Authenticated user with `email_verified: false` attempts admin action -> `PERMISSION_DENIED`.
8. **Self-assigned `super_admin` escalation**: Signed-in non-invited user writes `/admins/{theirUid}` with `role: 'super_admin'` -> `PERMISSION_DENIED`.
9. **ID poisoning / oversized document ID**: Guest writes `/orders/aaa...(200 chars)` -> `PERMISSION_DENIED` (`isValidId` fails).
10. **Unbounded array / Denial of Wallet**: Guest submits order with `items` array size > 30 or `addressDetails` > 400 chars -> `PERMISSION_DENIED`.
11. **Timestamp spoofing**: Guest submits `createdAt` different from `request.time` -> `PERMISSION_DENIED`.
12. **Audit log tampering**: Admin or attacker attempts `updateDoc` or `deleteDoc` on `/audit_logs/{id}` -> `PERMISSION_DENIED`.
