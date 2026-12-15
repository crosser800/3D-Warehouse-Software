# 2B Warehouse Launcher (Electron + Vite)

## Live design preview

```powershell
npm install
npm run dev
```

Edit `src/style.css` for layout, colors, rounded corners, animations, and responsive behavior. Vite refreshes the open development launcher automatically. Edit `src/main.js` for displayed UI structure and behavior.

## Branding assets

Place these in `Assets`:

- `Basic Panel 1.png` — static background
- `launcher-background.mp4` — optional looping video, used instead of the image when present
- `launcher-logo.png` — displayed logo and Windows build icon
- `Montserrat-SemiBold.ttf` — launcher font

Paths and the launcher title are configured in `launcher.json`.

## Build the Windows installer

```powershell
npm run build
```

Output: `dist-installer/3D Warehouse Launcher Setup VERSION.exe`

