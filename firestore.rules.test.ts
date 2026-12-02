/**
 * Payload-First Security Test Suite for firestore.rules
 * Verifies the "Dirty Dozen" invariants against the Firestore ruleset.
 */

export interface SecurityTestCase {
  id: string;
  description: string;
  collection: string;
  operation: 'get' | 'list' | 'create' | 'update' | 'delete';
  expected: 'PERMISSION_DENIED' | 'ALLOW';
}

export const DIRTY_DOZEN_TESTS: SecurityTestCase[] = [
  { id: 'DD-01', description: 'Unauthenticated orders list scrape', collection: 'orders', operation: 'list', expected: 'PERMISSION_DENIED' },
  { id: 'DD-02', description: 'Unauthenticated order_tracking list scrape', collection: 'order_tracking', operation: 'list', expected: 'PERMISSION_DENIED' },
  { id: 'DD-03', description: 'Guest shadow field injection (consignmentId/internalNote)', collection: 'orders', operation: 'create', expected: 'PERMISSION_DENIED' },
  { id: 'DD-04', description: 'Guest status shortcutting (status: delivered)', collection: 'orders', operation: 'create', expected: 'PERMISSION_DENIED' },
  { id: 'DD-05', description: 'Orphan order create without order_tracking mirror', collection: 'orders', operation: 'create', expected: 'PERMISSION_DENIED' },
  { id: 'DD-06', description: 'Guest price tampering on products', collection: 'products', operation: 'update', expected: 'PERMISSION_DENIED' },
  { id: 'DD-07', description: 'Unverified email admin spoofing', collection: 'orders', operation: 'get', expected: 'PERMISSION_DENIED' },
  { id: 'DD-08', description: 'Self-assigned super_admin role escalation', collection: 'admins', operation: 'create', expected: 'PERMISSION_DENIED' },
  { id: 'DD-09', description: 'Oversized/poisoned document ID (>128 chars)', collection: 'orders', operation: 'create', expected: 'PERMISSION_DENIED' },
  { id: 'DD-10', description: 'Unbounded items array (>30 items)', collection: 'orders', operation: 'create', expected: 'PERMISSION_DENIED' },
  { id: 'DD-11', description: 'Client timestamp spoofing on order create', collection: 'orders', operation: 'create', expected: 'PERMISSION_DENIED' },
  { id: 'DD-12', description: 'Immutable audit_logs update/delete attempt', collection: 'audit_logs', operation: 'update', expected: 'PERMISSION_DENIED' },
];
