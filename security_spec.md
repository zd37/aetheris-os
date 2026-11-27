# Security Specification — Aetheris OS

## 1. Access Control Model
- **Strict Private Tenant Isolation**: Every document in Cloud Firestore resides strictly beneath `/users/{userId}/...`.
- **Zero Public Collections**: There are no shared or unauthenticated collections. All reads and writes require `request.auth != null && request.auth.uid == userId`.
- **Registration & Immediate Migration Note**: Users can authenticate via Google Sign-In or Email/Password. Because newly registered Email/Password accounts must be able to immediately migrate pre-existing local device records to their own private `/users/{userId}/...` namespace without experiencing `permission-denied`, ownership is enforced by `request.auth != null && request.auth.uid == userId` while `sendEmailVerification` is triggered at signup.

## 2. Collection Permissions & Invariants
| Path | Read | Create | Update | Delete | Key Invariants |
|---|---|---|---|---|---|
| `/users/{userId}` | Owner (`uid == userId`) | Owner | Owner | Owner | `uid == userId`, bounded strings (`displayName`, `email`), immutable `uid` & `createdAt` |
| `/users/{userId}/students/{studentId}` | Owner | Owner | Owner | Owner | `id == studentId`, `userId == userId`, valid `paymentStatus`, non-negative `monthlyFee` & `dueAmount`, bounded arrays |
| `/users/{userId}/attendance/{attendanceId}` | Owner | Owner | Owner | Owner | `id == attendanceId`, `userId == userId`, valid `status` enum |
| `/users/{userId}/payments/{paymentId}` | Owner | Owner | Owner | Owner | `id == paymentId`, `userId == userId`, `amount >= 0`, valid `status` enum |
| `/users/{userId}/gymRecords/{recordId}` | Owner | Owner | Owner | Owner | `id == recordId`, `userId == userId`, `completed is bool` |
| `/users/{userId}/workoutPlans/{planId}` | Owner | Owner | Owner | Owner | `id == planId`, `userId == userId`, bounded `exercises` list |
| `/users/{userId}/tasks/{taskId}` | Owner | Owner | Owner | Owner | `id == taskId`, `userId == userId`, valid `priority`, `category`, `period` enums |
| `/users/{userId}/projects/{projectId}` | Owner | Owner | Owner | Owner | `id == projectId`, `userId == userId`, `progress` in `[0, 100]`, valid `status` |
| `/users/{userId}/quickNotes/{noteId}` | Owner | Owner | Owner | Owner | `id == noteId`, `userId == userId`, `content` <= 5000 chars, `tags` <= 20 |
| `/users/{userId}/shoppingList/{itemId}` | Owner | Owner | Owner | Owner | `id == itemId`, `userId == userId`, `price >= 0` |
| `/users/{userId}/transactions/{transactionId}` | Owner | Owner | Owner | Owner | `id == transactionId`, `userId == userId`, `type` in `['income', 'expense']`, `amount >= 0` |
| `/users/{userId}/salahRecords/{dateId}` | Owner | Owner | Owner | Owner | `id == dateId`, `userId == userId`, boolean prayer fields |
| `/users/{userId}/settings/{settingId}` | Owner | Owner | Owner | Owner | `settingId` in `['preferences', 'notifications', 'gymConfig', 'migration', 'aiState']`, `userId == userId` |
| `/{document=**}` | Deny | Deny | Deny | Deny | Default-deny catch-all |

## 3. Path & Input Hardening
- Every document ID is validated via `isValidId(id)` (`^[a-zA-Z0-9._-]{1,128}$`).
- `userId` and `id` fields are immutable on update; `createdAt` is immutable on update.
- All strings and lists enforce explicit `.size()` bounds.
