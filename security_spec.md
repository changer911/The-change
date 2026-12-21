# Security Specification — The Change (Firestore)

## 1. Data Invariants
1. Every document write requires `request.auth != null && request.auth.token.email_verified == true`.
2. PII (`email`, `login_id`, `dopes_gifted_today`, `dopes_gift_date`) lives strictly in `/users/{userId}/private/info` and is readable/writable only by `userId` or verified admin.
3. Public display info lives in `/public_profiles/{userId}` with zero PII; non-admin users cannot set or mutate `is_permanent_owner` or `mod_expires_at`.
4. All document IDs match `^[a-zA-Z0-9_\-]+$` with length `1..128`.
5. Room subcollections (`sub_rooms`, `messages`) verify parent room access via `get(/databases/$(database)/documents/rooms/$(roomId))` or membership.
6. Only `isAdmin()` can create/update/delete `admin_abuse_events`, `admin_abuse_broadcasts`, or `admins` documents.
7. Only `from` or `to` participants can read/delete WebRTC `voice_signals` and `call_rings`; only `from == request.auth.uid` can create them.
8. `dope_gifts` are immutable after creation; only sender or recipient can read them.
9. All `owned_designs` arrays are capped (`size() <= 100`) and element-checked when non-empty.
10. All `allow update` statements wrap validation with `isValid[Entity](incoming())` and restrict changed keys using `affectedKeys().hasOnly(...)`.

## 2. Dirty Dozen Attack Payloads (must all return PERMISSION_DENIED)
1. Unauthenticated read of `/public_profiles/user1`
2. Unverified email (`email_verified: false`) attempting spoofed admin write to `/admin_abuse_events/evt1`
3. Non-owner creating `/public_profiles/attacker` with `"is_permanent_owner": true`
4. Non-owner updating `/public_profiles/attacker` with shadow field `"isAdmin": true`
5. User B reading `/users/userA/private/info` (PII theft)
6. Non-member posting a message to private room `/rooms/priv1/messages/m1`
7. Spoofing message author: `user_id: "victim"` while signed in as `attacker`
8. Poisoned document ID (`"a".repeat(200)`) on `/public_profiles/{id}`
9. Oversized message body (`"x".repeat(5000)`) on `/rooms/00000000-0000-0000-0000-000000000001/messages/m1`
10. Non-owner creating `/admin_abuse_broadcasts/b1`
11. Third-party reading `/call_rings/r1` where `from != uid && to != uid`
12. Mutating an immutable `created_at` field on `/rooms/r1`
