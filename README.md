# Warehouse Management System

React, TypeScript, Vite, and Three.js frontend with a Supabase REST catalog.

## Run locally

```sh
npm install
npm run dev
```

Open `http://127.0.0.1:5173/`. The app reads `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY` from `.env.local`, which is ignored by Git. Copy `.env.example` to create it if needed, then restart Vite after changing it.

The Inventory sidebar categories come from the active product categories endpoint. Selecting a category filters catalog variations. The app fetches products, variations, categories, and active image records from `product_media` directly from Supabase. Inventory shows one card per **available `variation_group_id`** (3,226 in the current data), collapsing repeated branch rows while keeping distinct groups even when they share an SKU. Catalog cards use variation thumbnails when available, then product images. Information and rack item selection use the same catalog.

## Production

```sh
npm run build
npm run preview
```

The Vite `VITE_` values are included in the browser build. The anon/publishable key is public and must be protected by appropriate Supabase Row Level Security policies. Never use a service-role or secret key in `.env.local`.

Warehouse stock counts and rack assignments are still local demo data. The catalog API only reads products, variations, and categories.
# Windows desktop build

The desktop app uses the same React/Three.js interface and connects to the configured Supabase projects. Install Rust, Microsoft C++ Build Tools, and WebView2 as described in the [Tauri prerequisites](https://v2.tauri.app/start/prerequisites/). Set the four `VITE_` Supabase variables in `.env.local` before building; only use publishable client keys.

Run `npm install --legacy-peer-deps`, then `npm run desktop:dev` to launch the desktop app. Install NSIS on the build PC, then run `npm run desktop:build` to produce an installer in `src-tauri/target/release/bundle/nsis/`. This command builds through Tauri with the production frontend embedded and checks the generated binary before packaging it. Do not package the output of a standalone `cargo build --release`; that can open the local development server on other PCs. A network connection is required for live Supabase data.

## Android smartphone and tablet build

The shared interface includes a touch-friendly navigation drawer, responsive content, safe-area handling, and mobile 3D controls. Install Android Studio with its SDK, NDK, platform tools, and an emulator or connected device, then configure `ANDROID_HOME` and `NDK_HOME`.

Install Java 17 or later, Android SDK platform/build tools 36, NDK 27.2.12479018, and the `aarch64-linux-android` Rust target. Set `JAVA_HOME`, `ANDROID_HOME`, and `NDK_HOME` to those installations.

Run `powershell -ExecutionPolicy Bypass -File scripts/build-android-apk.ps1` to initialize the Android project if needed and create an installable, debug-signed ARM64 APK in `release/android/`. The script can also find the temporary toolchain downloaded during this setup. Use `npm run android:dev` for device testing. `npm run android:build` creates release artifacts; production distribution requires your Android signing key. Debug and release keys must remain consistent to install updates without uninstalling.

Phones use bottom navigation with all other sections available through More. Larger windows retain the sidebar/drawer. Rack controls use one finger to orbit, two fingers to pan, and pinch to zoom. Tap selects; dragging the camera does not select. The camera lock and edit tools continue to govern interaction. Phone and tablet hardware testing is still required before distribution.

