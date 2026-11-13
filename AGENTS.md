# SuiDhaaga — agent notes

- Android only (sideloaded APK). Ignore iOS.
- `android/` is generated: native config lives in `app.json`, `plugins/withSuiCapture.js` and the local module `modules/sui-capture` (Kotlin: SMS receiver, notification listener, ML Kit OCR, share intent). Regenerate with `npx expo prebuild -p android` (never `--clean`).
- Verify: `npx tsc --noEmit`, `npm test` (vitest, parser tests in `src/services/capture/__tests__`), `cd android && JAVA_HOME=/opt/homebrew/opt/openjdk@17 ./gradlew assembleDebug`.
- Migrations: append-only blocks in `src/database/migrations.ts`; must keep `backupdb/SuiDhaaga_Backup_2026-08-14.db` (schema v2, 14 cards, custom FALTU category) restorable.
- Do not modify `src/components/cards/CreditCard3D.tsx` / `CreditCardCarousel.tsx`.
- Dark mode is hidden for now (`useAppTheme` forces light). Avoid Android `elevation` on translucent (glass) views — it renders solid boxes.
- Dates from captures are local `YYYY-MM-DD` (`src/utils/dates.ts`), never via `toISOString`.
- Disk is tight: keep scratch files minimal and clean them up.
- Cash & Bank is separate from cards: `accounts` (seeded `cash` wallet + bank accounts), `account_entries` (spend/withdrawal/adjustment), and append-only `activity_log` (pruned at 20k rows) — all created in migration 8. Cash on hand = adjustments + all withdrawals − cash spends.
- Captures carry `kind` (card_spend/card_credit/account_spend/withdrawal), `matched_account_id`, `available_balance`, `account_entry_id`. "Clear dismissed" archives captures — nothing is deleted, the activity log references `capture_id` for the original message.
- Automatic SMS catch-up (`useCaptureSync`) only runs when READ_SMS is already granted — never prompt; throttled to once/60 s via `captureLastSmsScanAt`.
