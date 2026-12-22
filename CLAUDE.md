# Orbiter

## Dependency updates (Dependabot)
- A change under `packages/*` needs a version bump in that package, or "version guard" fails. Dependabot never bumps: redo its PR on an own branch.
- Never narrow published ranges (`peerDependencies`, `engines`) as a side effect of an update. Astro peer stays `>=6.0.0`.
- Before raising a major, compare its Node requirement with `engines`.
- Overrides: add the package to root `devDependencies` and reference it as `$name`. A bare range can make npm drop the package, and `npm audit` then reports 0. Check with `npm ls <name>`.
- Electron: bump `build.electronVersion` in `apps/desktop/package.json` together with the `electron` dependency.
