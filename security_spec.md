# Security Specification & Red-Team Payloads

## Data Invariants
1. **Default Deny**: All unmatched paths are explicitly denied for read and write.
2. **PII Isolation**: `/users/{userId}` and its subcollections are strictly readable only by the authenticated owner (`request.auth.uid == userId`) or a verified admin. Zero blanket `isSignedIn()` reads or collection-wide `list` operations.
3. **Master Gate**: Subcollection documents under `/users/{userId}/saves/flight` and `/users/{userId}/saves/car` require the parent `/users/{userId}` document to exist via `exists()`.
4. **Role Protection**: Standard users may only create profiles with `role == 'pilot'` and may never update `role`, `uid`, or `createdAt`.
5. **Temporal Integrity**: `createdAt` and `updatedAt` must equal `request.time`.
6. **Verified Identity**: All writes require `request.auth.token.email_verified == true`.
7. **Bounded Lists & Strings**: Every string has an explicit `.size()` upper bound and IDs match `^[a-zA-Z0-9_\-]+$`. Every array is strictly bounded (`<= 30`, `<= 60`, `<= 80`) and element-type guarded.

## Dirty Dozen Attack Payloads (All Must Return PERMISSION_DENIED)
1. **Unauthenticated read** of `/users/victimUid` -> denied by `isSignedIn()`.
2. **Cross-user PII read** (`attacker` reading `/users/victimUid`) -> denied by `isOwner(userId) || isAdmin()`.
3. **Role escalation on create** (`/users/attackerUid` with `role: "admin"`) -> denied by `incoming().role == 'pilot'`.
4. **Role escalation on update** (changing `role` to `"admin"`) -> denied by `affectedKeys().hasOnly(...)`.
5. **Shadow/ghost field injection** (`isVerified: true` on `/users/u1/saves/flight`) -> denied by `keys().hasOnly(...)` and `affectedKeys().hasOnly(...)`.
6. **Spoofed admin email with `email_verified: false`** -> denied by `request.auth.token.email_verified == true`.
7. **UID spoofing in payload** (`/users/u1/saves/flight` with `uid: "victim"`) -> denied by `data.uid == request.auth.uid`.
8. **Orphaned save write** (writing `/users/u1/saves/flight` without parent `/users/u1`) -> denied by `exists(/databases/$(database)/documents/users/$(userId))`.
9. **ID poisoning** (1.5KB junk string as `{userId}`) -> denied by `isValidId(userId)`.
10. **Client-forged timestamp** (`updatedAt` set to past/future Date instead of `request.time`) -> denied by `incoming().updatedAt == request.time`.
11. **Array Denial-of-Wallet** (`ownedCars` with 500 items or non-string element) -> denied by `size() <= 60` and type guard.
12. **Immutable field tampering** (changing `createdAt` on `/users/u1` update) -> denied by `incoming().createdAt == existing().createdAt` and `affectedKeys().hasOnly(...)`.
