# Security Specification — Nafha IDE

## 1. Data Invariants
- A `UserProfile` at `/users/{userId}` can only be read (`get`), created, or updated by the authenticated, email-verified user whose `request.auth.uid == userId`. Listing `/users` is strictly forbidden to prevent PII scraping.
- A `NafhaScript` at `/scripts/{scriptId}` must always carry `ownerId == request.auth.uid`, valid `dir` (`rtl` | `ltr`), bounded `name` (`1..100` chars) and `code` (`<= 50000` chars), and server timestamps (`request.time`).
- Users cannot read, list, update, or delete another user's scripts.
- `ownerId` and `createdAt` are immutable after creation.

## 2. Adversarial "Dirty Dozen" Payloads (Expected: PERMISSION_DENIED)
1. Unauthenticated read of `/users/userA`.
2. Unauthenticated write to `/scripts/script1`.
3. Signed-in user with `email_verified: false` attempting to create `/scripts/script1`.
4. UserB attempting to `get` `/users/userA` (PII leak).
5. UserA attempting to `list` `/users` collection.
6. UserA attempting to create `/scripts/script1` with `ownerId: "userB"` (identity spoofing).
7. UserA attempting to create `/scripts/script1` with an extra shadow field `isAdmin: true`.
8. UserA attempting to update `/scripts/script1` changing `ownerId` or `createdAt` (immutable fields).
9. UserA attempting to write `/scripts/../../badId` or a 200-char invalid `scriptId` (ID poisoning).
10. UserA attempting to write `code` exceeding 50,000 characters (resource exhaustion).
11. UserA attempting to pass client-forged `createdAt` instead of `request.time`.
12. UserB attempting to `list` `/scripts` without matching `resource.data.ownerId == request.auth.uid` or deleting UserA's script.
