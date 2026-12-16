# Verification record

Date: 16 December 2026. This records actual checks, not predicted results.

## Executed

- 45 financial/parser/storage and real server-handler tests passed under Node 22.23.1, without external API calls.
- Real `app.mjs` passed 13 DOM user flows; the exported standalone HTML passed its own execution flow (14 flows, 15 Node test entries including the parent). Locally cached jsdom 16.7.0 was used. The project declares jsdom 26.1.0 for portable installs; that declared version was not downloaded in this environment.
- Financial assertions include Rp700,000 saldo / Rp300,000 available / Rp30,000 per day, bill payment/reopen, deficits, strict input and exact decimal conversion.
- Notification assertions include default OFF, filtering before text access, shared parser fixtures, duplicate updates, equal independent payments and idempotent confirmation.
- AI tests include consent/auth, private-field rejection, numerical consistency, invalid/dangerous output, unavailable credentials and network failure.
- Reset regressions were observed failing, then fixed: an old rate cannot repopulate cache and pending config loading cannot send a later AI POST after reset.
- Source syntax checks and XML parsing performed; final static code review and follow-up identified no remaining concrete important issues.

## Environment blocked

- `./gradlew :app:testDebugUnitTest :app:assembleDebug :bankdemo:assembleDebug`: stopped because only Oracle Java 1.8.0_431 is present, no JDK 17 compiler. Android SDK and Gradle cache are absent.
- Outbound command networking cannot resolve services.gradle.org, so tools/dependencies cannot be downloaded here.
- Binding localhost port 8787 or ephemeral test ports fails `listen EPERM`. Server handlers were exercised in-process with real request/response-shaped streams instead of sockets.
- Chrome headless process exits under the managed environment; browser rendering/screenshot smoke tests could not run. No screenshots of a running APK are supplied.

## Requires actual Android/credentials/respondents

- Kotlin compilation, lint, APK build, installation and SQLite instrumentation tests. Native tests are included but not run here.
- System notification permission grant/revocation, native Bank Demo delivery, service restart, battery/device behavior, WebView compatibility gate and lifecycle testing.
- Real Frankfurter network response and real Gemini model response. Fixed URL/client code are implemented; network tests use controlled stubs.
- Ten actual AI input/output evaluations and usability testing with five real respondents required by the UTS. Do not report unit test stubs as these results.

## Manual Android acceptance cases

1. Fresh install: OFF; manual CRUD and budgets persist after restart and offline.
2. Deny notification access: no drafts; manual features work.
3. Grant, select Bank Demo, enable: a valid payment creates one PENDING draft, saldo unchanged.
4. Confirm twice: one expense only. Updated notification does not double-charge.
5. Revoke access in Android, restore it without opening UangKos: detection remains OFF until explicit activation.
6. Turn OFF during parsing: no write after disable completes. Unknown/OTP/transfer/failure messages ignored.
7. Start rate or AI request and reset: queued work obsolete; cache/data do not reappear. Already-sent requests cannot be recalled from the provider.
8. Pay bill, delete payment: bill reopens, totals remain consistent.
9. Old WebView: show native update screen, no blank application or teardown crash.
10. Check database/logs/network: no notification raw text, credentials or notes in AI payload.
