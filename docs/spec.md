# UangKos — implementation spec

Implements the UTS proposal v1.1 discussed with the user: an Android application for student household finances, optional bank notification drafts, public exchange-rate API, and opt-in generative AI. The user explicitly asked to build the code without another design approval round.

Implementation decision: Kotlin Android host, private SQLite storage, bundled HTML/CSS/ES module interface. The same financial logic and interface run in a local browser preview. Notification access is native Android; the browser only simulates dummy notifications. SQLite satisfies the assignment's local-storage requirement. A small Node service proxies Gemini so its secret key is never shipped in the APK. This replaces the proposal's suggested Room/Compose/Firebase implementation, while preserving the agreed behavior.

## Requirements

- Indonesian UI; no external fonts, scripts or analytics. Core CRUD, budgets and planning work offline.
- Income/expense CRUD, fixed categories, monthly budgets, unpaid bills, reserve and next income date.
- Saldo = opening + actual income − actual expenses. Available = saldo − unpaid bills due before next income − reserve. Count local calendar days. Negative available shows deficit. Drafts never count.
- Paying a bill and storing its transaction is atomic; deleting that transaction reopens the bill.
- Notification detection defaults OFF. Explicit disclosure + system access + source selection are required. Turning OFF stops new processing; system revocation is a separate user action.
- Initially support only the separate Bank Demo app's successful payment format. Never claim all banks or complete bank history. Reject OTP, failed messages, promotion, transfer and unknown formats.
- Store extracted drafts and hashed event IDs, not raw notification text. Confirm exactly once; flag likely manual duplicates. Preserve event tombstones when deleting a confirmed transaction. No text sent to AI.
- Frankfurter USD/IDR reference rates with source/date, cache and error handling; saved exchange estimates do not revalue existing transactions.
- AI only receives a reviewed aggregate payload after fresh consent. Server validates inputs/output, limits requests, keeps no payload logs. Missing credentials show unavailable, never fake an AI response.
- No real bank credentials, OTPs or financial data in tests. Include a separate notification simulator and reproducible tests.

## Environment constraint

This Mac has Node 22 but no Android SDK, JDK compiler or Gradle cache. Outbound command networking fails DNS. Build source and CI are deliverables; an APK/build success cannot be claimed unless a real Android build becomes possible. Browser/domain/server tests should run locally now.
