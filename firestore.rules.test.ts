// Security rules adversarial test payload specifications (Dirty Dozen)
// Used to audit firestore.rules constraints across all user-scoped collections.

export const DIRTY_DOZEN_PAYLOADS = [
  {
    name: 'Unauthenticated read/write attempt',
    auth: null,
    path: '/users/userA/tasks/t-1',
    expectAllowed: false,
  },
  {
    name: 'Cross-tenant access attempt (userB accessing userA)',
    auth: { uid: 'userB' },
    path: '/users/userA/students/s-1',
    expectAllowed: false,
  },
  {
    name: 'Path traversal or invalid ID injection',
    auth: { uid: 'userA' },
    path: '/users/userA/tasks/..%2Fadmin',
    expectAllowed: false,
  },
  {
    name: 'Payload spoofing userId field inside userA collection',
    auth: { uid: 'userA' },
    path: '/users/userA/tasks/t-1',
    data: { id: 't-1', userId: 'userB', title: 'Spoofed' },
    expectAllowed: false,
  },
  {
    name: 'Payload mutating immutable createdAt or userId on update',
    auth: { uid: 'userA' },
    path: '/users/userA/payments/p-1',
    updateData: { userId: 'userB', createdAt: '1999-01-01T00:00:00.000Z' },
    expectAllowed: false,
  },
  {
    name: 'Negative monetary amount injection in tuition payment or transaction',
    auth: { uid: 'userA' },
    path: '/users/userA/transactions/tx-1',
    data: { id: 'tx-1', userId: 'userA', type: 'income', amount: -500 },
    expectAllowed: false,
  },
  {
    name: 'Oversized string payload DoS (> 5000 chars in quickNote)',
    auth: { uid: 'userA' },
    path: '/users/userA/quickNotes/n-1',
    data: { id: 'n-1', userId: 'userA', content: 'x'.repeat(6000) },
    expectAllowed: false,
  },
  {
    name: 'Invalid enum value for Task priority/period',
    auth: { uid: 'userA' },
    path: '/users/userA/tasks/t-2',
    data: { id: 't-2', userId: 'userA', period: 'yearly', priority: 'Critical' },
    expectAllowed: false,
  },
  {
    name: 'Unknown settings document ID injection',
    auth: { uid: 'userA' },
    path: '/users/userA/settings/arbitraryAdminFlag',
    data: { id: 'arbitraryAdminFlag', userId: 'userA', isAdmin: true },
    expectAllowed: false,
  },
  {
    name: 'Invalid progress > 100 on project',
    auth: { uid: 'userA' },
    path: '/users/userA/projects/pr-1',
    data: { id: 'pr-1', userId: 'userA', progress: 150 },
    expectAllowed: false,
  },
  {
    name: 'Mismatched document id field vs path wildcard',
    auth: { uid: 'userA' },
    path: '/users/userA/students/s-1',
    data: { id: 's-999', userId: 'userA', name: 'Mismatch' },
    expectAllowed: false,
  },
  {
    name: 'Access to undeclared root collection outside /users/{userId}',
    auth: { uid: 'userA' },
    path: '/publicNotes/note-1',
    expectAllowed: false,
  },
];
