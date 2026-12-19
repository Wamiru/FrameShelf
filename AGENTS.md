# FrameShelf project instructions

- After every build, commit and push the resulting source changes and updates to the `github` remote on the `Wamiru` branch. Push any existing commits awaiting upload even when the build leaves the working tree unchanged.
- Before committing, run `npx -y pnpm@11.8.0 test` and `npx -y pnpm@11.8.0 exec eslint` for changed JavaScript files. Commit only tested work.
- Keep signing keys, credentials, local data, dependencies, and generated build outputs out of Git.
- Never push to the Stremio Lite repository. Publishing releases or attaching binaries requires a separate user request.
