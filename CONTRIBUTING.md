# Contributing to Desktop Buddy

Thanks for your interest in contributing!

## Development Setup

```powershell
git clone https://github.com/DCDingCong/desktopbuddy.git
cd desktopbuddy
npm install
npm run fetch:live2d-presets
npm run dev
```

## Project Structure

- `src/main/` - Electron main process
- `src/renderer/` - React UI (pet, settings, AI chat)
- `src/preload/` - Electron preload script
- `src/shared/` - Shared TypeScript types
- `pets/builtin/` - Built-in theme packages
- `scripts/` - Build, validation, and CLI scripts
- `docs/` - Product and technical documentation

## Before Submitting

Run all checks:

```powershell
npm run typecheck
npm run build
npm run check:p1
```

## Theme Contributions

See [docs/pet-theme-spec.md](docs/pet-theme-spec.md) for the theme package specification.

Quick start:
1. Create a directory under `pets/builtin/` with your theme ID
2. Add a `theme.json` manifest (see spec for required fields)
3. For Live2D themes, include Cubism model files
4. For static image themes, set `renderer: "staticImage"` and provide PNG images
4. Run `npm run check:themes` to validate

## Code Style

- TypeScript strict mode
- No unnecessary abstractions
- Short, direct responses (this is a desktop pet, not a chat app)
- Privacy-first: default permissions off, no auto-read screen/files

## License

By contributing, you agree that your contributions will be licensed under the MIT License.
