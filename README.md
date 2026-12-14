# datafilter npm packages

- [clia](packages/clia) parses command-line arguments.
- [spekvet](packages/spekvet) validates JavaScript values and checks runtime invariants.
- [t3st](packages/t3st) runs ES module tests.

Use Node.js 22 or later. Run `npm ci`, `npm test`, and `npm run lint` from the repository root. The test command also packs and installs Spekvet offline and checks its public entry point. Run `npm run test:spekvet-package` to check just the package.

## Publishing

Bump the affected package's version in its manifest and update the root lockfile with `npm install --package-lock-only`. On pushes to `main`, CI tests the workspaces and publishes new versions only for packages whose directories changed. npm versions are immutable, so the workflow skips versions already in the registry. Run **Test and publish npm packages** manually on `main` to retry any unpublished versions.

Each public package needs a one-time npm Trusted Publisher registration with GitHub owner `datafilter`, repository `npm`, and workflow `publish.yml`. Enable direct publishing for that registration. All packages use the same GitHub workflow.
