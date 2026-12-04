# Security Summary

**Reviewed Files**: 22 (backend server, authentication, Google Sheets/GAS services, showcase & print utilities, and React components)  
**Issues Resolved**: 6 code-level fixes applied (+ 1 upstream dependency note)

### Issues Resolved
| Area | File | Line | What Was Happening | Impact | Status | How It Was Fixed |
|---|---|---|---|---|---|---|
| Cross-Member PII & Ledger Exposure | `server.ts`, `src/components/MembersPassbookView.tsx`, `src/App.tsx` | 2046, 195, 291 | Signed-in `MEMBER` sessions received all villagers' 13-digit national IDs, phone numbers, home addresses, photos, and other members' transaction details from `/api/gas/fetch` and `/api/members/photos`, and could fall back to another member's passbook if `memberCode` was unbound. | High | Fixed | Redacted personal identifiers (`nationalId`, `phone`, residential address, `photoUrl`) and other members' transaction identities on the server when `role === 'MEMBER'`, restricted `/api/members/photos` for `MEMBER`, filtered overdue debt alerts, and locked `MembersPassbookView` strictly to the signed-in member's own code. |
| Pre-Setup GAS URL Override | `server.ts` | 1070, 1181 | Before initial admin setup completed, an unauthenticated request to `/api/auth/restore-from-gas` or `/api/auth/setup-admin` could supply a custom `gasUrl` even when a trusted server/environment GAS URL was already configured. | High | Fixed | Locked both routes to use `getConfiguredGasUrl()` whenever already configured on the server and ignore client-supplied `gasUrl` overrides. |
| Spreadsheet Formula Injection | `src/services/gasService.ts`, `src/services/googleSheetsService.ts`, `src/utils/exportReports.ts` | 247, 482, 15 | User-entered text fields starting with `=`, `+`, `-`, `@`, tab, or carriage return were written directly to Google Sheets (`USER_ENTERED`) and Excel exports without escaping. | Medium | Fixed | Added formula-prefix neutralization (`'`) for string cell values across GAS sync, direct Google Sheets sync, and Excel report exports while keeping numeric values intact. |
| Untrusted Image/Media URLs & Print HTML Hardening | `src/services/showcaseService.ts`, `src/components/BoothShowcaseView.tsx`, `src/utils/printHelper.ts` | 61, 581, 58 | Cached showcase media URLs and `bp.logoUrl` were passed to `<img>` without re-validating the URL scheme, and standalone print HTML export did not strip inline `on*` event attributes, `<script>` tags, or `</style` sequences. | Medium | Fixed | Enforced `sanitizeMemberPhotoUrl` / HTTPS scheme validation on `resolveShowcaseImageSrc`, `loadLocalShowcaseCache`, and `BoothShowcaseView`, and stripped scripts, inline event handlers, and unsafe URLs in `downloadPrintableElement`. |
| Missing Defensive HTTP Headers & Unbounded Rate-Limit Map | `server.ts` | 160, 1016 | Express responses lacked `X-Content-Type-Options` and `Referrer-Policy` headers, and the in-memory login rate-limit map could grow without pruning expired entries. | Low | Fixed | Disabled `x-powered-by`, added `X-Content-Type-Options: nosniff`, `Referrer-Policy: strict-origin-when-cross-origin`, and `Permissions-Policy` headers (preserving iframe preview support), and added expired-entry cleanup to `checkRateLimit`. |
| Dependency Advisory (`xlsx@0.18.5`) | `package.json` | 29 | `bun audit` flagged `xlsx@0.18.5` (Prototype Pollution / ReDoS) and transitive `@grpc/grpc-js@1.9.16` (via `firebase`). Note: `0.18.5` is the latest release published on npm, and the app uses `xlsx` strictly for exporting generated reports (never parsing uploaded spreadsheets) and does not use gRPC in the browser. | Low | Needs Follow-Up | Safe in current write-only usage; if Excel file import/parsing is added in the future, migrate to an actively maintained library. |

### Safeguards Verified
| Area | File | How It's Protected |
|---|---|---|
| Passwords & Sessions | `server.ts`, `src/services/roleAuthService.ts` | Passwords are hashed per-user with unique random salts (`scrypt`) and verified with timing-safe comparison; HMAC-SHA256 session tokens (`HS256`, 12h expiry) are held strictly in JavaScript memory (`Authorization: Bearer`), never in `localStorage`. |
| Role-Based Access Control | `server.ts`, `src/App.tsx` | All privileged endpoints (`/api/auth/users`, `/api/gas/sync`, `/api/gas/config`, `/api/bank-profile` writes, `/api/showcase-config` writes, member photo uploads) enforce `requireAuth(['COMMITTEE'])`, while Booth Showcase reads enforce `requireAuth(['COMMITTEE', 'SERICULTURE_OFFICER'])`. |
| GAS & Video URL Allowlisting | `server.ts`, `src/services/gasService.ts`, `src/services/showcaseService.ts` | Outbound server fetches validate `GAS_WEBAPP_URL` strictly against Google Apps Script `https://script.google.com/.../exec` patterns; video embeds accept only HTTPS YouTube, Google Drive, or direct HTTPS video URLs. |
| Secrets Isolation | `.env.example`, `server.ts` | Session signing keys, role passcodes, and server GAS URLs stay strictly in server `process.env` / `.data/` (mode `0600`) and are never exposed to client `VITE_*` variables. |

---

## PoC Verification

### 1. Cross-Member PII & Transaction Exposure (`MEMBER` Session)

#### Summary
| Field | Value |
|---|---|
| Issue Type | Missing Field-Level Access Control / Sensitive Data Exposure |
| Impact | High |
| Affected File | `server.ts:2046`, `src/components/MembersPassbookView.tsx:195` |
| Test Scenario | A signed-in `MEMBER` user (e.g., `WHS-002`) calls `POST /api/gas/fetch` and `GET /api/members/photos` to inspect other villagers' national IDs, phone numbers, photos, and loan transactions. |

#### How It Was Fixed
Added a server-side redaction pass in `/api/gas/fetch` when `req.authUser.role === 'MEMBER'` and blocked full photo-map access in `/api/members/photos`.

#### Step-by-Step Trace
| Step | What Happens in the Code | Outcome |
|---|---|---|
| 1 | `POST /api/gas/fetch` authenticates the Bearer token and sets `req.authUser.role = 'MEMBER'`. | Request enters handler |
| 2 | At `server.ts:2047`, `req.authUser?.role === 'MEMBER'` matches `rowCode === boundCode` (`WHS-002`), and zeroes out `nationalId`, `phone`, `village`, `subDistrict`, `district`, `photoUrl`, `province`, and `postalCode` on every non-matching member row. | Other members' PII stripped |
| 3 | At `server.ts:2084`, `Transactions` rows whose `memberId` is not `ownMemberId` have `receiptNo`, `memberId`, `recordedBy`, `notes`, `repaidFabricDetail`, `voidedBy`, and `voidReason` replaced/redacted. | Cross-member debt & note details redacted |
| 4 | `GET /api/members/photos` (`server.ts:1831`) sees `req.authUser?.role === 'MEMBER'` and returns `{ ok: true, photos: {} }`. | **Handled Safely** |

#### Conclusion
**Fix Verified** - A `MEMBER` session receives only aggregate dashboard numbers and their own passbook profile, with zero access to other members' national IDs, phone numbers, photos, or private notes.

---

### 2. Pre-Setup GAS URL Override on Auth Endpoints

#### Summary
| Field | Value |
|---|---|
| Issue Type | Unauthenticated Configuration Override |
| Impact | High |
| Affected File | `server.ts:1070`, `server.ts:1181` |
| Test Scenario | An unauthenticated caller sends `{ "gasUrl": "https://script.google.com/macros/s/ATTACKER_ID/exec" }` to `POST /api/auth/restore-from-gas` when the server already has `GAS_WEBAPP_URL` configured. |

#### How It Was Fixed
Checked `getConfiguredGasUrl()` first and ignored client-supplied `gasUrl` whenever a server GAS URL is already configured.

#### Step-by-Step Trace
| Step | What Happens in the Code | Outcome |
|---|---|---|
| 1 | Request arrives at `POST /api/auth/restore-from-gas` (`server.ts:1049`). | Request enters handler |
| 2 | `existingServerGas = getConfiguredGasUrl()` (`server.ts:1070`) resolves to the configured server/env URL. | Existing server URL detected |
| 3 | Because `existingServerGas` is truthy, `requestedGas` is forced to `''`, `targetUrl` resolves to `existingServerGas`, and `saveServerGasUrl()` is skipped. | Attacker URL ignored |

#### Conclusion
**Fix Verified** - Unauthenticated callers cannot redirect initial account hydration away from a configured server GAS Web App URL.

---

### 3. Spreadsheet Formula Injection in Sync & Excel Exports

#### Summary
| Field | Value |
|---|---|
| Issue Type | Spreadsheet Formula Injection |
| Impact | Medium |
| Affected File | `src/services/gasService.ts:247`, `src/services/googleSheetsService.ts:482`, `src/utils/exportReports.ts:15` |
| Test Scenario | A member name or transaction note set to `=HYPERLINK("https://example.com","click")` is synced via `USER_ENTERED` to Google Sheets or exported to `.xlsx`. |

#### How It Was Fixed
Prefixed leading formula characters (`=`, `+`, `-`, `@`, `\t`, `\r`) with an apostrophe (`'`) across all string cell serializers while preserving native numeric types.

#### Step-by-Step Trace
| Step | What Happens in the Code | Outcome |
|---|---|---|
| 1 | `=HYPERLINK(...)` enters `sanitizeSheetCell`, `cleanSheetCell`, or `sanitizeExcelCell`. | Input enters serializer |
| 2 | `/^[=+\-@\t\r]/.test(s)` matches the leading `=` character and prepends `'`. | Treated as literal text |
| 3 | Written to Google Sheets / Excel workbook as `'=HYPERLINK(...)`. | **Handled Safely** |

#### Conclusion
**Fix Verified** - Leading formula operators in text fields are neutralized before reaching Google Sheets or downloaded Excel workbooks.

---

### 4. Untrusted Showcase Media URLs & Printable HTML Hardening

#### Summary
| Field | Value |
|---|---|
| Issue Type | Unsafe URL Scheme / HTML Export Injection |
| Impact | Medium |
| Affected File | `src/services/showcaseService.ts:61`, `src/components/BoothShowcaseView.tsx:581`, `src/utils/printHelper.ts:67` |
| Test Scenario | A tampered `localStorage` entry containing `imageUrl: "javascript:alert(1)"` or a cloned print DOM node containing an `onload=` attribute or `</style><script>` string is rendered or exported. |

#### How It Was Fixed
Validated all image and audio URLs against bundled paths, safe raster `data:image/` URLs, or `https:` URLs, and stripped executable tags, inline event attributes, and unsafe URLs from standalone HTML print exports.

#### Step-by-Step Trace
| Step | What Happens in the Code | Outcome |
|---|---|---|
| 1 | `javascript:alert(1)` enters `loadLocalShowcaseCache` / `resolveShowcaseImageSrc` (`showcaseService.ts:62, 150`). | Input enters validator |
| 2 | `sanitizeMemberPhotoUrl` rejects the non-HTTPS, non-raster-image scheme and returns `null` / `''`. | Unsafe URL dropped |
| 3 | In `downloadPrintableElement` (`printHelper.ts:76`), `script`/`iframe` elements, `on*` attributes, and unsafe `href`/`src` attributes are removed, and `</style` in CSS is escaped. | **Handled Safely** |

#### Conclusion
**Fix Verified** - Neither showcase media caches nor downloadable print HTML files can render or execute unsafe scripts or `javascript:` URLs.
