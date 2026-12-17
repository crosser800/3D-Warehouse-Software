# Warehouse UI, UX, efficiency and security review

## Retention and signer update

The latest signed 1.1.4 ARM64 APK has SHA-256 `7963C9697E9ED56AD43ED79C764AB34BA613CDEA7EDBF9D1F80D2079857EC5F5`. Release export now requires one verified certificate matching the pinned SHA-256. Both debug-signed and unsigned packages failed the release check as expected.

Local stock chart records expire after 168 hours. Cleanup includes legacy and inactive-account records on startup, resume and scheduled expiry. A closed or suspended app cleans up when it next runs. This does not delete server inventory records. Three browser tests passed. The separate chart completeness warning for failed local writes remains open.

## Draft protection update

Both high-priority findings below were addressed in the rebuilt 1.1.4 ARM64 release. Editing requires a loaded warehouse revision. Failed loads offer Retry. Information now checks unsaved quantities across warehouses and item settings before navigation or sign-out. Five focused browser tests passed with mocked data. The release signer matches the earlier build. Updated APK SHA-256 is `F823F1A794448A2C7D7EAFD3F74E1A14FBC2917045ECCFF6B89D1DCD517C00FB`. Physical device testing is pending.

## Re-audit of the signed 1.1.4 ARM64 release and working tree

**Hold wider rollout pending the two draft-loss fixes.** Five browser checks used the current Vite app in Chrome with synthetic accounts and mocked API responses. The checks recorded observed behavior. A completed check does not mean the behavior was correct. No live records were changed.

### High priority

1. **Layout loading can silently discard new work.** Delay the initial layout response, enter Edit layout and add a wall. Save was enabled. Returning an empty layout disabled Save, replaced the scene objects and allowed Home navigation without confirmation. [Layout loading](src/components/Racks/RackOverview/RackOverview.tsx#L397) unconditionally applies the response and resets dirty state. [The edit button](src/components/Racks/RackOverview/ROHeader.tsx#L113) only requires a selected warehouse and edit permission to start. Gate editing on a successfully loaded revision for the current warehouse, reject obsolete responses and offer Retry after failures. Test delayed initial loads and warehouse switches.

2. **Information loses stock drafts on navigation.** Change Stocks from 10 to 77, select Home and return to Information. No dialog appeared and the field returned to 10. This discarded an unsaved value. The saved quantity was unchanged. [Navigation](src/App.tsx#L118) guards only Racks, while [Information](src/components/Sidebar/Information.tsx#L122) tracks changes locally. Include all warehouse drafts and item settings in the leave and sign-out guard. Verify cancellation preserves every pending edit.

### Medium priority

3. **Role changes can leave stale edit controls.** After changing a mocked administrator to viewer, a token refresh triggered a warehouse reload with the new token. The profile request count stayed at one and Edit layout remained enabled. [Access loading](src/auth/AuthContext.tsx#L26) depends only on user ID. Refresh access on session renewal and foreground return, handle failed checks explicitly and preserve drafts safely when access is lost. No successful unauthorized write was observed or attempted. Server enforcement still needs separate validation.

4. **Opacity changes rebuild the WebGL renderer.** The original canvas was replaced after the first slider change. [The scene effect](src/components/Racks/RackOverview/RackOverview.tsx#L1642) includes selection opacity and disposes the renderer on cleanup. Update materials in place, request one redraw and verify the same canvas survives dragging. Measure frame time on a populated tablet scene before estimating battery savings.

5. **Landscape controls remain small.** Toolbar buttons measured 20 px at 568 × 320 and 22.4 px at 640 × 360, compared with 40 px at 320 × 740 and 600 × 960. No horizontal page or toolbar overflow appeared in the six sampled sizes. Move lower-frequency actions into a menu on short landscape screens and retest on touch hardware.

6. **Release verification accepts an unintended signer.** [The export script](scripts/build-android-apk.ps1#L89) checks signature validity and rejects the Android debug name, but does not compare the certificate fingerprint to the intended release identity before replacing the output. Pin the expected SHA-256 in release configuration and test rejection with a disposable alternate signer. The current artifact matches the recorded signer.

7. **Stock totals can undercount and remain stored beyond seven days.** [The local history helper](src/data/inventorySettings.ts#L24) filters old entries on read but only writes the filtered list after a new addition. Inactive accounts retain old entries. Failed storage writes are silently ignored. Add expiry cleanup and indicate incomplete chart data without retrying a committed adjustment.

### Package verification

Android build tools verified the signed APK. SHA-256 was `03FDB9F4993E2774355FD759DFAB64ECBE4BA98BA32C32F0CFA9089A77298DFC`. The certificate matched the release fingerprint below. The manifest had no debuggable flag and explicitly disabled cleartext traffic and backup. These checks covered the artifact. Browser observations were made against the working tree, without physical Android hardware or a live backend.

## Follow-up on 17 December 2026

The findings below describe the original build. The updated ARM64 release passed Android signature verification with v2 and v3 signatures. The manifest has no debug flag and disables cleartext traffic and Android app backups. Browser tests covered production assets under the content security policy, mocked session refresh and logout, isolated stock totals, retry handling and storage failure. Physical device testing and live backend verification remain open.

### Android release handoff

- Use `npm.cmd run android:release` on the signing machine. For this workspace the verified offline Cargo folder is `$env:TEMP\warehouse-android-tools\cargo-local`. Set `CARGO_HOME` to it if the usual registry is unavailable. For a separate unsigned package run `npm.cmd run android:release -- -Unsigned`.
- The local keystore is `%LOCALAPPDATA%\3D-Warehouse\signing\warehouse-release.p12`, alias `warehouse-release`. Its random password is encrypted for the current Windows user in `password.dpapi`. The release certificate SHA-256 is `5798ef8472fc07441874312b71e67400be163f4fc5683029b79eb6e725c624bf`.
- Before distribution, back up the keystore and its password in approved separate secure storage. The DPAPI file alone is not a portable backup. On this Windows account, use a PowerShell secure-string-aware vault to store the result of `Get-Content "$env:LOCALAPPDATA\3D-Warehouse\signing\password.dpapi" -Raw | ConvertTo-SecureString` directly as a secret. Test recovery and compare certificate fingerprints. Never commit credentials or post them in chat.
- For a managed signing identity, provide `WAREHOUSE_KEYSTORE`, `WAREHOUSE_KEY_ALIAS`, `WAREHOUSE_STORE_PASSWORD` and optionally `WAREHOUSE_KEY_PASSWORD` via the signing environment. Keep the same signer for subsequent releases. Increase the Android version code before publishing an update.
- This release cannot install over the debug build because their signing certificates differ. Verify synced records and preserve any device-only data before removing an existing installation. Use a separate test device first. Legacy unscoped device history is ignored and remains on the old installation. Local chart totals are scoped by project, account and accessible warehouse. They are not encrypted or an authoritative audit log.

## Original findings

17 December 2026 · main at 82e6cb4 plus the local sidebar and toolbar changes · Android 1.1.4 ARM64 debug

**Release recommendation** — Keep the current APK for internal testing. Before wider use, verify a signed release, guard unsaved changes at sign-out, and make viewer access read-only throughout the editor.

## Highest priorities

1. **Security and distribution — the distributed build is debuggable and permits cleartext traffic.** Android build tools reported both flags enabled in the packaged manifest. This is expected for the debug variant. It does not establish that any request used HTTP. The script also copies every APK under the output tree, including stale variants. During the preceding build this produced an older ARM64 file alongside the new universal-named ARM64 artifact. In [the build script](scripts/build-android-apk.ps1#L21), export only the output produced by the requested build. Sign a release with the intended release key. Check the final manifest, signer, version and architecture before publishing. Test migration with backed-up data because a different signer can block an in-place update. See [Android debugging guidance](https://developer.android.com/privacy-and-security/risks/android-debuggable) and [cleartext guidance](https://developer.android.com/privacy-and-security/risks/cleartext-communications).

2. **UX and data loss — sign-out skips the unsaved layout prompt.** [Section navigation](src/App.tsx#L59) checks for dirty layouts. [Sign out](src/components/MainContent/MainContent.tsx#L138) calls logout directly, which unmounts the editor on success. Route voluntary sign-out through the existing transition guard and reset selection and dirty state when the account changes. Verify that Cancel preserves edits, explicit discard signs out, and the next user starts with a clean view. This is a code-path finding. No live edits were discarded.

3. **UX and permissions — viewers can start work they cannot save.** With a mocked viewer assigned Racks, Edit layout was enabled and tapping it showed Save layout. [AuthContext](src/auth/AuthContext.tsx#L26) uses the profile role to assemble section access but exposes no edit capability. [ROHeader](src/components/Racks/RackOverview/ROHeader.tsx#L113) presents editing controls. The [checked-in migration](supabase/migrations/20261213094921_safe_shared_updates.sql#L81) explicitly denies viewer edits. Expose a read-only state, disable editing commands including shortcuts, and retain server enforcement. Verify viewer and authorized editor flows separately against a test deployment. No unauthorized write was attempted or demonstrated.

## Next improvements

4. **Privacy and reporting — the dashboard mixes activity across accounts on shared devices.** [Stock additions](src/data/inventorySettings.ts#L21) use one device key and only store time and units. A mocked viewer saw the seeded 123 units on Home. [The chart](src/components/Dashboard/Dashboard.tsx#L98) explains device scope but cannot filter by user or warehouse. Decide whether device-wide reporting is intended. For account reporting, use authorized server aggregates or key future entries by identity and warehouse. Do not assign old unscoped totals to the next user. Test two accounts with different assignments on one tablet.

5. **Efficiency — the idle 3D view keeps rendering.** Chrome recorded 121 WebGL2 clear calls during two idle seconds on an empty 768 × 1024 scene. [The frame loop](src/components/Racks/RackOverview/RackOverview.tsx#L1586) updates controls and draws unconditionally. Render on scene, resize and camera changes and continue while damping or animations are active. Pause offscreen. Recheck idle draws, camera motion, selection, loading and resize on real hardware. Battery impact was not measured.

6. **Accessibility — the drawer leaves focus behind it.** At 768 × 1024 and 1024 × 768 focus stayed on the menu trigger. Escape left the drawer open. [App](src/App.tsx#L73) handles Escape for the unsaved changes dialog only. Move focus to Close, keep background controls inert while open, close on Escape, and restore focus to the invoking control. Verify Tab and Shift+Tab with both menu triggers. Keep the permanent desktop sidebar reachable.

7. **UI — small touch targets on narrow screens.** Rack buttons measured 22.7 px square at 320 × 740 and 25.6 px at 600 × 960, versus 36 px on both portrait tablets. [The grid](src/components/Racks/RackOverview/RackOverview.module.css#L2656) squeezes 11 actions into one strip. Move secondary actions into an overflow menu on narrow screens, keeping destructive actions distinct. Preserve the tablet row. Verify touch accuracy at 320, 412 and 600 px with the editor active.

8. **UI — notification bell has no action or accessible name.** Chrome exposed only “button”. [The header](src/components/MainContent/MainContent.tsx#L125) renders a bell and indicator without a handler. Remove it until notifications exist, or implement an accessible list with accurate unread status.

9. **Efficiency — the initial bundle includes the rack editor.** [MainContent](src/components/MainContent/MainContent.tsx#L7) imports every section eagerly. Vite emitted a single 1.27 MB JavaScript file, about 347 KB gzip. Lazy-load the rack section first, provide a loading state and retry path, then compare cold launch and first rack opening. Bundle size alone does not establish startup latency.

10. **Security hardening — no Tauri content security policy is configured.** [Tauri configuration](src-tauri/tauri.conf.json#L23) sets CSP to null. [Authentication](src/auth/AuthContext.tsx#L7) persists sessions. Inventory actual script, image, API and WebView origins, then test a restrictive policy in a staging package, including sign-in, media and 3D rendering. No script injection was demonstrated. See [Tauri CSP guidance](https://v2.tauri.app/security/csp/).

## Verification scope

Chrome touch emulation used mocked authentication, catalog and warehouse data. The existing two toolbar tests passed. Additional temporary checks measured geometry, focus, WebGL clears, seeded history and viewer controls. The latter checks recorded observations without treating usability defects as test failures.

| Viewport | Rack button size | Toolbar rows | Horizontal overflow on Home or Racks |
|---|---:|---:|---|
| 320 × 740 | 22.7 px | 2 | None |
| 412 × 915 | 31.1 px | 2 | None |
| 600 × 960 | 25.6 px | 1 | None |
| 768 × 1024 | 36 px | 1 | None |
| 1024 × 1366 | 36 px | 1 | None |
| 1024 × 768 | 30 px | 1 | None |

The close button measured 44 × 44 px in the tested drawers. Android checks inspected the built APK with aapt. The review did not include a physical device, production Supabase configuration, live account operations, a signed release, a dependency advisory scan or a penetration test.
