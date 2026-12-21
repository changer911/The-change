# Security Summary

**Reviewed Files**: 22
**Issues Resolved**: 10

### Issues Resolved
| Area | File | Line | What Was Happening | Impact | Status | How It Was Fixed |
|---|---|---|---|---|---|---|
| Hardcoded & Plaintext Credentials | `src/lib/localSupabase.ts`, `src/hooks/useAuth.ts`, `server.ts` | 258 | The local preview `owner` account used a hardcoded password in client-side source code, and local user passwords were stored in plaintext in `localStorage`. | High | Fixed | Removed all hardcoded passwords from client code, added server-side `scrypt` / `OWNER_PASSCODE` verification with a first-run setup claim flow, rate-limited failed owner login attempts, and migrated local user accounts to salted PBKDF2-SHA256 hashes. |
| Exposed Private Login IDs | `src/lib/localSupabase.ts`, `src/components/UserProfileCard.tsx`, `src/hooks/useFriends.ts` | 606 | Queries against `profiles` selected and returned other users' private `login_id` values, which could allow sign-in via `/functions/v1/login-by-id` or `localSignInById`. | High | Fixed | Stopped requesting `login_id` in friend/profile-card queries and redacted `login_id` to `null` inside `hydrateRow` whenever a profile does not belong to the signed-in user. |
| Missing Local Data Access Control | `src/lib/localSupabase.ts` | 630 | Local query builders returned all rows without checking sign-in state or room/ownership boundaries and trusted client-supplied `user_id` and immutable profile fields. | High | Fixed | Enforced authenticated session checks, room membership visibility, moderator-only posting in public rooms, ownership/role validation on updates and deletes, and server-side stripping of immutable columns (`id`, `username`, `login_id`, `created_at`). |
| Overly Permissive Edge CORS & Moderator Login | `supabase/functions/login-by-id/index.ts` | 11 | The `login-by-id` Edge Function allowed wildcard `*` cross-origin access, did not restrict HTTP methods, and did not verify format constraints before querying. | Medium | Fixed | Restricted HTTP methods to `POST`/`OPTIONS`, replaced wildcard CORS with an origin allowlist plus `Vary: Origin` and `Cache-Control: no-store`, validated `loginId` format, and blocked moderator/owner accounts from ID-only sign-in. |
| Unsafe Image & Script URL Sinks | `src/components/ChatRoom.tsx`, `src/components/ProfileEditor.tsx`, `src/components/UserProfileCard.tsx`, `src/components/Avatar.tsx`, `src/components/RoomIconBar.tsx`, `src/lib/chatBackground.ts` | 808 | Image URLs, profile images, server icons, and `data:image/*` backgrounds accepted unsafe schemes such as `javascript:` or inline `image/svg+xml` payloads. | High | Fixed | Added centralized `isSafeHttpUrl` and `isSafeImageUrl` validation allowing only `http:`, `https:`, and raster `data:image/(png\|jpeg\|jpg\|webp\|gif);base64,...` URLs, and added `referrerPolicy="no-referrer"` to external image elements. |
| Unsafe Audio & Meeting Link Handling | `src/components/VoiceRecorder.tsx`, `src/components/CreateMeetingModal.tsx`, `src/components/MeetingChatCard.tsx` | 344 | Voice playback and online meeting links lacked strict URL scheme verification before passing URLs to `new Audio(...)` or `<a href>`. | Medium | Fixed | Added `isSafeAudioUrl` checks prior to uploading and initializing `Audio` in `VoicePlayer`, and enforced `isSafeHttpUrl` on online meeting links in both creation and chat card rendering. |
| Unvalidated Image Uploads & Filenames | `src/components/ChatRoom.tsx`, `src/components/ProfileEditor.tsx`, `src/hooks/useAuth.ts`, `src/lib/localSupabase.ts` | 753 | File pickers accepted `image/*` (including `.svg`) without checking MIME types, file size limits, or sanitizing filenames against path traversal. | Medium | Fixed | Enforced `validateImageUpload` (blocking SVGs, empty files, unsupported types, and files over 8 MB), restricted `<input>` `accept` lists to raster formats, and applied `sanitizeStorageFilename` on upload and storage keys. |
| Predictable Code Generation | `src/lib/chatUtils.ts`, `src/lib/security.ts` | 75 | Room invite codes and user Login IDs were generated using `Math.random()`. | Medium | Fixed | Replaced `Math.random()` in `generateCode` with rejection-sampled `crypto.getRandomValues` via `cryptoRandomCode`. |
| Unbounded Outbound Fetches & Missing Security Headers | `server.ts` | 98 | Express lacked protective security headers and request body size limits, and outbound fetch helpers did not explicitly pin HTTPS hosts across redirects. | Medium | Fixed | Disabled `x-powered-by`, added `64kb` JSON body limits, set `X-Content-Type-Options`, `Referrer-Policy`, and `Permissions-Policy` headers, bounded `/api/shorts` query lengths, validated Google Bearer token format with `Cache-Control: no-store`, and constrained outbound fetches and redirects to `https:` on allowlisted YouTube/Google hosts. |
| Missing First-Run Owner Auth Rate Limiting | `server.ts`, `src/components/AuthForm.tsx` | 68 | No server-side rate limiting existed for local owner verification, and removing hardcoded passwords required a safe setup path in preview mode. | Medium | Fixed | Added per-IP rate limiting on `/api/auth/owner-verify` (`15` failed attempts per `60s`), `timingSafeEqual` hash/token checks, `OWNER_PASSCODE` secret support via `.env.example`, and an inline first-run owner password claim UI in `AuthForm`. |

### Safeguards Verified
| Area | File | How It's Protected |
|---|---|---|
| OAuth & Session Tokens | `src/lib/youtubeAuth.ts`, `src/hooks/useAuth.ts` | Google YouTube access tokens and owner verification tokens are kept strictly in module memory rather than `localStorage`, and cleared on sign-out. |
| Backend YouTube Endpoints | `server.ts` | `/api/shorts` validates video IDs, channel IDs, handles, and query lengths; `/api/shorts/account` validates authorization header tokens before forwarding to Google APIs and sets `Cache-Control: no-store`. |
| Supabase Database Policies | `supabase/migrations/` | Existing Row-Level Security policies and `SECURITY DEFINER` triggers validate room access, ownership, and username uniqueness on the hosted database. |
| Third-Party Dependencies | `bun.lock` | `bun audit` completed across all 363 installed packages with 0 reported vulnerabilities. |

## PoC Verification

### 1. Hardcoded Owner Credential & Plaintext Storage Removal
#### Summary
| Field | Value |
|---|---|
| Issue Type | Hardcoded Password & Unhashed Credential Storage |
| Impact | High |
| Affected File | `src/lib/localSupabase.ts:258`, `server.ts:398` |
| Test Scenario | Attempt `signInWithPassword` with the previously hardcoded owner password or read `the-change-local-db-v2` from `localStorage` after signing up a user. |

#### How It Was Fixed
Removed the hardcoded owner password from source code, added PBKDF2-SHA256 salted password hashing (`100,000` iterations) with constant-time comparison for local accounts, and routed owner verification to `/api/auth/owner-verify` (`OWNER_PASSCODE` secret or server-side claimed `scrypt` hash).

#### Step-by-Step Trace
| Step | What Happens in the Code | Outcome |
|---|---|---|
| 1 | A user attempts to sign in as `owner` with the old hardcoded password | Sent to `POST /api/auth/owner-verify` via `src/hooks/useAuth.ts:116` |
| 2 | `server.ts:411-437` checks `OWNER_PASSCODE` or `claimedOwnerHash` using `timingSafeEqual`, or returns `409 { needsClaim: true }` if unclaimed | Old credential rejected (`401`) or prompts first-run owner claim (`409`) |
| 3 | Local user sign-up or legacy migration runs `hashPassword` (`src/lib/localSupabase.ts:97`) and strips any legacy `password` property | **Handled Safely** — only `salt:hash` is persisted in storage |

#### Conclusion
**Fix Verified** - Neither hardcoded credentials nor plaintext passwords exist in source code or persisted local storage.

---

### 2. Private Login ID Exposure on Other User Profiles
#### Summary
| Field | Value |
|---|---|
| Issue Type | Sensitive Field Exposure & Privilege Bypass |
| Impact | High |
| Affected File | `src/lib/localSupabase.ts:606`, `src/components/UserProfileCard.tsx:35`, `src/hooks/useFriends.ts:40` |
| Test Scenario | Signed-in user `sam` queries `profiles` selecting `id, username, login_id` to obtain `owner`'s `login_id` and call `signInById`. |

#### How It Was Fixed
Removed `login_id` from friend and user-card profile queries, redacted `login_id` to `null` for any row where `row.id !== db.sessionUserId`, and blocked moderator/owner accounts in both `localSignInById` and `supabase/functions/login-by-id/index.ts`.

#### Step-by-Step Trace
| Step | What Happens in the Code | Outcome |
|---|---|---|
| 1 | Signed-in user `sam` runs `.from('profiles').select('id, username, login_id')` | Query executes against `makeQueryBuilder` |
| 2 | `hydrateRow` (`src/lib/localSupabase.ts:607-609`) checks `row.id !== db.sessionUserId` | Sets `clone.login_id = null` on all other users' rows |
| 3 | If a moderator/owner `login_id` is manually submitted to `signInById` or `/functions/v1/login-by-id` | Blocked at `src/lib/localSupabase.ts:1285` and `supabase/functions/login-by-id/index.ts:99` (`403`) |

#### Conclusion
**Fix Verified** - Users can only read their own `login_id`, and privileged accounts cannot be accessed via ID-only login.

---

### 3. Unsafe Image / SVG / Script URL Injection & Malicious File Uploads
#### Summary
| Field | Value |
|---|---|
| Issue Type | Unsafe URL Rendering & Unrestricted File Upload |
| Impact | High |
| Affected File | `src/lib/security.ts:42`, `src/lib/chatBackground.ts:11`, `src/components/ChatRoom.tsx:750`, `src/components/ProfileEditor.tsx:86` |
| Test Scenario | Submit `javascript:alert(1)` as a server icon or meeting link, submit `data:image/svg+xml;base64,...` as a chat background, or upload an `.svg` file named `../../evil.svg`. |

#### How It Was Fixed
Introduced `isSafeHttpUrl`, `isSafeImageUrl`, `isSafeAudioUrl`, `validateImageUpload`, and `sanitizeStorageFilename` in `src/lib/security.ts` and enforced them at every upload handler, URL dialog, storage adapter, and media element render sink.

#### Step-by-Step Trace
| Step | What Happens in the Code | Outcome |
|---|---|---|
| 1 | User enters `javascript:alert(1)` in Server Icon URL, Profile Image URL, Background Picker, or Online Meeting form | Enters URL validation guard |
| 2 | `isSafeHttpUrl` / `isSafeImageUrl` (`src/lib/security.ts:27-50`) parses URL and checks `http:`/`https:` or raster `data:image/(png\|jpeg\|jpg\|webp\|gif)` | Returns `false`; UI displays validation error and blocks state/DB write |
| 3 | User uploads `../../evil.svg` via image picker | Blocked by `validateImageUpload` (`src/lib/security.ts:84`) and rejected at storage key sanitization |

#### Conclusion
**Fix Verified** - Scriptable URL schemes and SVG uploads/data URIs are blocked prior to storage, persistence, and rendering.

---

### 4. Outbound SSRF / Redirect Guard on Server Proxy Routes
#### Summary
| Field | Value |
|---|---|
| Issue Type | Unvalidated Outbound Redirects & Oversized Request Inputs |
| Impact | Medium |
| Affected File | `server.ts:98` |
| Test Scenario | External YouTube fetch receives an HTTP `302` redirect to `http://169.254.169.254/latest/meta-data/` or a caller sends oversized query strings or invalid Bearer tokens. |

#### How It Was Fixed
Configured `fetchWithTimeout` to use `redirect: 'manual'` and re-validate every `Location` target through `assertSafeOutboundUrl`, allowing only `https:` requests to `www.youtube.com`, `youtube.com`, and `www.googleapis.com`, while bounding `/api/shorts` query lengths and validating `/api/shorts/account` tokens.

#### Step-by-Step Trace
| Step | What Happens in the Code | Outcome |
|---|---|---|
| 1 | Outbound fetch receives a `302` redirect to `http://169.254.169.254/latest/meta-data/` | Caught inside `fetchWithTimeout` (`server.ts:126-131`) |
| 2 | `assertSafeOutboundUrl` (`server.ts:98-104`) checks `parsed.protocol === 'https:'` and `ALLOWED_OUTBOUND_HOSTS.has(parsed.hostname)` | Throws `Blocked outbound host` before any redirect request is issued |

#### Conclusion
**Fix Verified** - Server-side outbound requests and redirects are pinned strictly to allowlisted HTTPS YouTube/Google hosts.
