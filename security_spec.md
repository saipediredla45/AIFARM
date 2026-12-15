# FarmVoice AI Security Specification

## 1. Data Invariants

1. **Strict User Ownership & Verification**: Every profile (`/users/{userId}`), chat message (`/users/{userId}/messages/{messageId}`), and RAG memory vector (`/users/{userId}/memories/{memoryId}`) is strictly private to `request.auth.uid == userId` with `request.auth.token.email_verified == true`.
2. **Relational Parent Integrity (Master Gate)**: Subcollection documents (`messages` and `memories`) cannot be created unless the parent `/users/{userId}` profile document exists and belongs to the authenticated user.
3. **Immutable Identity & Timestamps**: `uid` and `createdAt` can never be changed after creation, and `createdAt`/`updatedAt` must strictly equal `request.time`.
4. **Strict Payload Boundaries**: Every string and array is strictly size-bounded and checked against `hasAll`/`hasOnly` keys to prevent ghost fields, denial-of-wallet payloads, and type poisoning.
5. **Path Variable Hardening**: All document IDs (`userId`, `messageId`, `memoryId`) are validated with `isValidId()` on single-document operations.

## 2. The "Dirty Dozen" Attack Payloads (All Must Return `PERMISSION_DENIED`)

1. **Cross-User Profile Read**: User B (`uid_b`) attempts `get` on `/users/uid_a`.
2. **Unverified User Write**: User A with `email_verified: false` attempts `create` on `/users/uid_a`.
3. **Shadow/Ghost Field Injection**: User A attempts to create `/users/uid_a` with an extra field `{"isAdmin": true}`.
4. **UID Spoofing on Create**: User A attempts to create `/users/uid_a/messages/msg1` with `{"uid": "uid_b", ...}`.
5. **Client Timestamp Forgery**: User A attempts to create `/users/uid_a` with a backdated `createdAt` instead of `request.time`.
6. **Immutable Field Tampering**: User A attempts to `update` `/users/uid_a` changing `createdAt` or `uid`.
7. **Orphaned Subcollection Write**: User A attempts to create `/users/uid_a/memories/mem1` before `/users/uid_a` exists.
8. **ID Poisoning Attack**: User A attempts to create `/users/uid_a/messages/bad$id..with..spaces` (fails regex `^[a-zA-Z0-9_\-]+$`).
9. **Oversized String Exhaustion**: User A attempts to create a `ChatMessageRecord` with `content` exceeding 6000 characters.
10. **Embedding Array Poisoning**: User A attempts to create a `FarmMemoryVector` with `embedding` containing > 256 entries or non-numeric element `["malicious"]`.
11. **Cross-User Subcollection List**: User B attempts `list` on `/users/uid_a/memories`.
12. **Immutable Message Mutation**: User A attempts to `update` an existing `/users/uid_a/messages/msg1` (messages are append-only/deletable, never mutated).
