# Repository instructions

## Development

Use Node.js 22 or later. Run all commands from the repository root.
Install workspace dependencies with `npm ci`.

## Testing

- Run `npm run lint` to lint the workspaces.
- Run `npm test` to run the workspace tests. This also packs and installs Spekvet offline and checks its public entry point.
- Run `npm run test:spekvet-package` for the Spekvet package check alone.

## Publishing

Bump the affected package's version in its manifest and update the root lockfile with `npm install --package-lock-only`. On pushes to `main`, CI tests the workspaces and publishes new versions only for packages whose directories changed. npm versions are immutable, so the workflow skips versions already in the registry. Run **Test and publish npm packages** manually on `main` to retry any unpublished versions.

Each public package needs a one-time npm Trusted Publisher registration with GitHub owner `datafilter`, repository `npm`, and workflow `publish.yml`. Enable direct publishing for that registration. All packages use the same GitHub workflow.
