# Vizibble Mobile

The mobile app is built with Expo and React Native. It reuses shared authentication validation,
API routes, and response schemas from `shared/`; its screens are native and separate from the web UI.
Styling uses NativeWind (Tailwind CSS), and Reanimated powers small modal and toast transitions.

## Code layout

- `src/app/` contains thin Expo Router route entries and navigators, following the current Expo default template.
- `src/features/` groups screens, feature hooks, APIs, and types by domain, following the web client's
  feature boundaries without mixing feature implementation into the route tree.
- `src/shared/` contains reusable native UI, hooks, and utilities.

## Run locally

1. Copy `.env.example` to `.env` and set `EXPO_PUBLIC_API_URL` to the reachable Vizibble API URL.
   For a physical phone, use your development machine's LAN address instead of `localhost`; Android
   emulators can use `http://10.0.2.2:3000`.
2. From the repository root, run `bun install` and then `bun run mobile`.
3. Open the project in the development app and sign in with an existing Vizibble account.

The development app is built once with `bun run mobile:build:dev` and installed on the phone from the link
it prints. Code changes then show within seconds; build it again only after adding a native package,
changing `app.json` or upgrading Expo.

The first screen lists organisation dashboards. Creating organisations and dashboards is still done
in the web app.

## Release

See [store/play-store.md](store/play-store.md) for the Google Play steps and listing.
