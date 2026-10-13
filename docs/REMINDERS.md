# Reminder System

## Step 0: Existing Inventory

This inventory records the implementation before reminder automation changes.

### What exists

- `src/lib/reminders/planner.ts` is a pure planner. It schedules lead, on-date, and overdue-nudge reminders at the fixed local time 08:00, groups doses by child and date, uses a 45-day window and a 60-notification cap, and returns deterministic integer IDs. Its inputs accept the optional child-name preference, but the body contains dose names and dates.
- `src/lib/reminders/scheduler.ts` adapts planned entries to Capacitor Local Notifications and stores the planned list in the reminders repository. `syncAllReminders(database?)` reads children, administered immunizations, and the show-name setting, calculates KEPI schedules using the current date, plans, then calls `syncReminders`. The native adapter creates a private channel, cancels pending notifications, and schedules each planned notification.
- `src/lib/reminders/ics.ts` is a pure RFC 5545 generator and includes stable child/dose UIDs. The dev vaccine page uses it for an in-memory preview; settings currently uses `src/lib/export/localDataExport.ts` for child-specific calendar export.
- `src/lib/db/repositories/` exposes the in-memory and SQLite repository implementations. `DatabaseProvider` initializes/migrates the database and `DatabaseProvider` in `src/lib/db/context.tsx` publishes the ready state. There is no repository decorator, mutation event bus, or reminder lifecycle component.
- `src/lib/db/services/` contains `ChildService`, `VisitService`, and `ImmunizationService`. The visit service writes the visit and indicator results sequentially; vaccine changes are stored as administered records only.
- Settings are stored as untyped strings in the SQLite/in-memory `settings` repositories. The existing persisted setting is `show_child_name_in_notifications`; the settings screen writes `app_language` and that preference.
- The KEPI dev page calculates schedules and reminders entirely from its own in-memory child/records and exposes manual permission, sync, cancel, pending-list, and test-notification buttons. It does not test reminders based on stored rows.

### Current trigger points and what they do

| Trigger point | Current behavior |
|---|---|
| App launch / database initialization | DatabaseProvider initializes the database, but no reminder synchronization is triggered after migrations or readiness. |
| App resume / browser visibility | No lifecycle listener is installed; permission is not rechecked. |
| Child create/update/delete | ChildService writes directly to its repository without an event. The home page and children list have direct delete calls; the home page invokes a manual sync after its delete path, while the children list does not. No general create/update trigger exists. |
| Visit create/update/delete | VisitService writes visit and indicator results through repositories; there is no reminder trigger. The database dev page directly creates visit and indicator rows. |
| Immunization create/delete | ImmunizationService writes through the immunizations repository; no general trigger exists. The database dev page also directly creates immunization rows. |
| Settings changes | Settings page manually syncs after changing show-name; language changes persist to `app_language` and update i18next without a reminder sync. Other callers can write settings without a trigger. |
| Wipe all | Settings and the database dev page call `wipeAll`; settings then manually syncs. No central wipe event guarantees cancellation. |
| Developer vaccine page | All child and dose state is local/in-memory. Device scheduling is initiated only by explicit buttons; its permission button calls the same sync function with an empty plan. |
| Reminder adapter writes | `syncReminders` replaces reminder repository contents before checking native notification permission. Those bookkeeping writes must be excluded from any future change event to avoid a sync loop. |

### Write paths that currently bypass services

- `src/app/page.tsx` and `src/app/children/page.tsx` delete children directly through `repositories.children.delete(...)`.
- `src/app/settings/page.tsx` writes language and notification-name preferences directly through `repositories.settings.set(...)` and wipes the database directly.
- `src/app/dev/database/page.tsx` creates children, visits, indicator results, and immunization rows directly through repositories, and calls `wipeAll()` directly. These are synthetic-only developer operations, but they must still exercise the same automatic triggers.
- `src/app/dev/vaccines/page.tsx` does not write repositories; it uses local state and the notification adapter directly.
- Services themselves write directly through their injected repositories by design. A mutation decorator around the factory-returned database is therefore needed to cover both services and direct repository callers.

### Gaps against the requested behavior

- No `NotificationPort` abstraction, typed notification status/error model, coordinator, debounce/coalescing, serialization, or public `requestResync(reason)` API.
- No automatic launch/resume/change/wipe triggers and no listener cleanup/Strict Mode lifecycle test.
- The adapter can request permission during sync (including schedule calls); there is no explanatory user-controlled permission flow or reliable denied/revoked handling.
- No typed settings accessors/defaults for reminder enablement or battery guidance; language key naming is inconsistent (`app_language` in the settings screen versus the requested `language`).
- No platform-specific reminder runway/cap, truncation keep-alive, or configurable notify time.
- No stored-data calendar export service or production Reminders settings screen; no consent dialog describing calendar account privacy.
- No battery guidance, manufacturer hints, or one-minute adapter-path test reminder.
- Notification action routing is not wired. Existing notification payloads contain a child id and vaccine codes; adapter text can disclose vaccine names/dates and does not implement name-pref privacy consistently.
- No reminder-specific dev route for comparing plans to the OS pending list or for stored synthetic scenarios; no dev hub exists under `src/app/dev/` yet.
- The generated debug merged manifest declares `POST_NOTIFICATIONS` and plugin-injected `SCHEDULE_EXACT_ALARM`; the source manifest declares `POST_NOTIFICATIONS`. The plugin's Android manifest includes a direct-boot-aware `LocalNotificationRestoreReceiver` plus `RECEIVE_BOOT_COMPLETED`, `BOOT_COMPLETED`, `LOCKED_BOOT_COMPLETED`, and `QUICKBOOT_POWERON`. Its receiver restores scheduled notifications and adjusts overdue one-shot alarms to about 15 seconds after restore. The build's exact-alarm permission must be removed because the current plugin defaults `isExactNotification` to true unless explicitly set false. Auto Backup is disabled by `android:allowBackup="false"` and both backup rule files exclude all data.

## Step 1: Proposed Implementation Inventory

- Repository change events are emitted by a wrapper at the database factory boundary after successful writes. The reminders repository is intentionally excluded; `last_reminder_sync_at` is also excluded from triggering another sync.
- Platform limits are named constants: iOS 45 days / 64 pending, Android 180 days / 128 pending. A generic keep-alive is reserved whenever planned doses exceed the runway or cap.
- Notification permission recovery uses `@capawesome/capacitor-settings-launcher` v0.1.2 (MIT; active Capacitor 8 support), loaded only after a user action. Manufacturer hints use `@capacitor/device`.
- Kenya device share (StatCounter, Sept 2025-Sept 2026 chart) identifies Samsung, Tecno, and Infinix among the visible leading vendors. Manufacturer battery hints are not device-verified; see below.

### Synthetic runway count

Measured with the pure planner on 2026-10-13 for one synthetic child born 2026-10-01, female, no malaria/yellow-fever area, no administered records, default 08:00 notify time, Android cap, and each window override:

| Window | Planned slots | Vaccine slots | Keep-alive | Cap-dropped |
|---|---:|---:|---:|---:|
| 45 days | 3 | 2 | 1 | 0 |
| 90 days | 7 | 6 | 1 | 0 |
| 180 days | 9 | 8 | 1 | 0 |

All three plans are marked truncated because the full KEPI schedule includes actionable future doses beyond the tested window. The extra slot is the generic keep-alive.

### Platform cap rationale

- iOS keeps the existing 45-day window. The pending limit is 64, matching the commonly documented iOS pending local-notification limit; the keep-alive reserves one of those slots when truncation occurs.
- Android uses a 180-day window and 128 pending slots. Current Android AlarmManager reference/guide pages do not specify a numeric per-app pending alarm quota. They document delivery-frequency restrictions instead (allow-while-idle alarms are rate-limited; Android's AlarmManager reference says the interval may be significantly longer in low-power idle, such as 15 minutes). Capacitor's current Local Notifications docs specify one `allowWhileIdle` notification per 9 minutes per app in Doze. Therefore 128 is a named, bounded engineering cap, not a claim that it is below a documented Android quota. It needs device testing and review before release.

## Assumptions Needing Review

- `REMINDER_SYNC_DEBOUNCE_MS = 1000`: engineering debounce for coalescing database/lifecycle changes; requires product review.
- `ANDROID_REMINDER_WINDOW_DAYS = 180` and `ANDROID_MAX_PENDING_NOTIFICATIONS = 128`: engineering runway/cap defaults intended to increase coverage while remaining conservative; require clinical/product review.
- `IOS_REMINDER_WINDOW_DAYS = 45` and `IOS_MAX_PENDING_NOTIFICATIONS = 64`: iOS retains the existing 45-day window, with a cap at the documented iOS 64 pending-notification limit; review before release.
- `DEFAULT_REMINDERS_ENABLED = true`, `DEFAULT_SHOW_CHILD_NAME = false`, `DEFAULT_REMINDER_LANGUAGE = "en"`, and `DEFAULT_BATTERY_GUIDANCE_SEEN = false`: app preference defaults; confirm before release. Generic notification text and name-off are privacy defaults.
- Keep-alive is one generic slot at the end of the current planning window, reserved whenever actionable doses exist beyond the window or cap truncation occurs. This is an engineering policy and needs product/clinical review.
- All manufacturer-specific hints are **UNVERIFIED ON DEVICE**. Don’t Kill My App identifies background restrictions affecting Samsung, Tecno, Xiaomi, Huawei, Oppo, and Vivo devices, but model/OS behavior varies. Wording remains generic; menu names may vary by phone model and Android version.
- Kiswahili reminder and battery guidance strings are machine-drafted and need native-speaker review.

## Verification and Device Limitations

- Official documentation read: Capacitor Local Notifications, App, Device, Filesystem, Share; Android notification permission, Doze/App Standby, AlarmManager reference, and alarms guide; Don’t Kill My App vendor guidance; Capawesome Settings Launcher API/compatibility/license.
- Reboot: the official Capacitor Local Notifications documentation does not state reboot restoration behavior. The installed plugin's Android manifest and source do implement a boot restore receiver; that source restores pending schedules and shifts overdue one-shots to about 15 seconds after restore/unlock. Android's AlarmManager documentation says alarms are cleared by reboot unless the app registers for boot and reschedules. Actual delivery after reboot is not verified on a physical Android phone.
- Permission call sites: the existing onboarding Notifications step calls `ensureReminderPermission()` only after the caregiver presses Allow on its explanation screen. The Reminders settings screen offers the same explained user action. Any future Add Child opt-in should call this helper only from a separate caregiver action after the child is saved; creating a child must never prompt automatically.
- Share cache files: Capacitor Share documents cache files as shareable by default; the existing Android app also has a FileProvider. Real share-target import behavior remains unverified.
- Android Doze, OEM background restrictions, permission denial/revocation, calendar import, and notification delivery have not been tested on a physical device.
- Exact-alarm permission is removed from the merged manifest; the plugin boot receiver/`RECEIVE_BOOT_COMPLETED` remain. `POST_NOTIFICATIONS` remains declared. `android:allowBackup="false"` and full exclusions remain intact.
- Final local verification: `npm test` passed 400 tests across 37 files; `npm run typecheck`, `npm run lint`, and `npm run build` passed. `npx cap sync android` passed. `:app:assembleDebug` succeeded; Gradle could not connect to its Kotlin daemon and completed via its fallback compiler.
- Final debug merged manifest contains `POST_NOTIFICATIONS`, `RECEIVE_BOOT_COMPLETED`, and the plugin restore receiver; it contains neither `SCHEDULE_EXACT_ALARM` nor `USE_EXACT_ALARM`. It retains `android:allowBackup="false"`, the data-extraction/full-backup rules, and the AndroidX FileProvider used for cache sharing.
- Physical Android behavior remains unverified: permission denial and settings recovery, reboot delivery, Doze timing, OEM task restrictions, actual test-notification arrival, and calendar-app import/share. The debug APK build alone does not establish these device behaviors.
- Manufacturer hint verification status (all **UNVERIFIED ON DEVICE**): Samsung (Don’t Kill My App `/samsung`); Tecno (`/tecno`); Infinix (StatCounter lists it as a leading Kenya vendor; no Infinix-specific Don’t Kill My App page was found, so the hint stays shared/general with Tecno); Xiaomi (`/xiaomi`); Huawei (`/huawei`); Oppo (`/oppo`); Vivo (`/vivo`). StatCounter's Kenya chart also lists Itel; Itel uses the generic fallback because no current vendor-specific restriction source was verified.
