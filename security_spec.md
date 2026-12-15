# AI STORY — Firestore Security Specification (Phase 0 TDD)

## 1. Data Invariants
1. **Strict PII & Ownership Isolation**: `users/{userId}` and `userPreferences/{userId}` contain private user profile/email/preference data and are strictly readable/writable only by `request.auth.uid == userId`.
2. **Female-Only & 18+ Character Integrity**: Every custom character in `/characters/{characterId}` MUST enforce `gender == 'female'`, `age >= 18 && age <= 1000`, and valid owner identity (`ownerId == request.auth.uid`). Public listing is strictly constrained to approved public characters or owned characters.
3. **Master Gate on Messages**: A message in `/conversations/{conversationId}/messages/{messageId}` can only be read, created, updated, or deleted if the parent `/conversations/{conversationId}` document exists and its `userId == request.auth.uid`.
4. **Strict Temporal & Immutable Fields**: `createdAt`, `ownerId`, and `userId` are immutable after creation, and `createdAt`/`updatedAt` must strictly equal `request.time`.
5. **Bounded Arrays & Strings**: Every string checks `.size()` matching `firebase-blueprint.json` maxLength, and every array checks `.size() <= MAX` plus element type validation.
6. **Verified Identity**: All writes mandate `request.auth != null && request.auth.token.email_verified == true`.

## 2. The "Dirty Dozen" Adversarial Payloads (Must All Be Rejected)
1. **Shadow Field Injection on User Create**: `{ uid: "u1", displayName: "A", ageVerified: true, isAdmin: true, createdAt: serverTimestamp(), updatedAt: serverTimestamp() }` -> Rejected by `hasOnly`.
2. **PII Cross-User Read**: User B attempts `get` on `/users/userA` -> Rejected by `isOwner(userId)`.
3. **Non-Female Character Creation**: `{ ..., gender: "male", age: 22 }` -> Rejected by `data.gender == 'female'`.
4. **Underage Character Creation**: `{ ..., gender: "female", age: 16 }` -> Rejected by `data.age >= 18`.
5. **Owner Spoofing on Custom Character**: User A submits `ownerId: "userB"` -> Rejected by `data.ownerId == request.auth.uid`.
6. **Unbounded Array Resource Exhaustion**: Character `interests` with 50 items -> Rejected by `data.interests.size() <= 10`.
7. **ID Poisoning**: Creating `/characters/a...1500_chars` -> Rejected by `isValidId(characterId)`.
8. **Orphaned Message Creation**: Creating `/conversations/nonexistent/messages/m1` -> Rejected by Master Gate `get()` on parent conversation.
9. **Cross-User Message Hijack**: User B reading/creating message in User A's conversation -> Rejected by parent `userId == request.auth.uid`.
10. **Immutable Field Tampering**: Updating `createdAt` or `ownerId` on an existing character or memory -> Rejected by `affectedKeys().hasOnly(...)` and immutability gate.
11. **Client-Spoofed Timestamp**: Creating a memory with `createdAt: Timestamp(2020-01-01)` instead of `request.time` -> Rejected by `incoming().createdAt == request.time`.
12. **Blanket List Query Scraping**: User B querying `/memories` without `where('userId', '==', uid)` -> Rejected by `allow list: if isSignedIn() && existing().userId == request.auth.uid`.
