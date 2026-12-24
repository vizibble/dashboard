# Vizibble Mobile App Plan

## Product direction

Build Vizibble Mobile as a native-first operations companion for the existing web application.
The primary mobile jobs are to check live operational status, find a device, and respond to an
alert. Mobile is not a compressed copy of the desktop dashboard builder.

The web application remains the main place to configure organisations, dashboards, reports,
templates, integrations, and other dense administrative workflows unless a clear mobile use case
justifies adding them.

## Reuse strategy

Keep business behavior and native presentation separate:

- Reuse `@vizibble/shared` schemas, API route definitions, types, permissions, and pure business
  rules wherever they are platform-independent.
- Extract reusable logic from the web client into `shared/` incrementally, as a mobile feature
  needs it. Do not move browser-dependent code into the shared package.
- Keep React Native screens and controls in `mobile/`. Do not import the web client's Radix,
  React DOM, Tailwind web components, React Router, or browser-only hooks into the native app.
- Put platform-specific concerns such as secure storage, navigation, notifications, and offline
  persistence behind mobile adapters.
- Keep the server authoritative for authentication, permissions, and data access. UI permission
  checks improve the experience but never replace server enforcement.

## Current foundation

The mobile app currently uses:

- Expo SDK 58, React Native, and Expo Router.
- NativeWind 4.2 with Tailwind CSS 3.4 for utility-based native styling.
- React Native Reanimated for small, purposeful transitions.
- Better Auth's Expo client with Expo SecureStore for native session cookies.
- TanStack Query for server-state loading and refresh.
- Shared login validation, API route construction, and dashboard response validation.

The first flow is implemented: sign in, load the user's first organisation, list its organisation
dashboards, refresh the list, and sign out with a confirmation dialog. There are shared Button,
TextField, Card, AppModal, ConfirmDialog, ToastProvider, and animation foundations.

Not implemented yet: dashboard details or widgets, device and alert screens, organisation
switching, push notifications, persisted offline caching, offline mutations, account creation,
password reset, or store release setup.

## Project structure

Keep Expo Router route entries small. Put feature code in the client-inspired structure under
`mobile/src/`:

```text
mobile/
  src/
    app/                             # Expo Router routes and layouts only
    features/                        # Client-inspired feature/domain boundaries
      auth/
        client.ts                    # Native auth client
        login/
          page.tsx                   # Native login screen
      dashboards/
        list/
          page.tsx
        detail/
          page.tsx
        shared/
          api.ts
          types.ts
          hooks/
          lib/
      devices/
      alerts/
    shared/
      components/
        ui/                          # Native reusable controls and overlays
      hooks/
      utils/
  assets/
  global.css
  tailwind.config.js
  babel.config.js
  metro.config.js
```

`src/app/` is the single route tree automatically recognized by Expo Router. It imports screens
from `src/features/`; do not move feature screens directly into the route tree, where they would
accidentally become routes. The top-level `src/` layout follows Expo's default template and keeps
route entries separate from the web-client-inspired feature boundaries.

Within each feature, follow the web client's separation of screens, components, hooks, API
functions, types, and pure helpers. Add only folders a feature actually needs.

## Phased delivery

### Phase 1: Foundation — in progress

- [x] Add an Expo mobile workspace without replacing the existing web client.
- [x] Add NativeWind and verify native utility-class configuration.
- [x] Share login validation and dashboard API contracts with the web/server workspace.
- [x] Add native sign-in and the first organisation's dashboard list.
- [x] Establish shared buttons, fields, cards, toasts, dialogs, and transition tokens.
- [ ] Finish visual validation on both an Android device/emulator and an iOS device/simulator.
- [x] Add a root-level user-friendly error boundary and confirm recovery behavior.
- [ ] Review dark mode, keyboard handling, safe areas, screen reader behavior, and reduced-motion
      preferences across the reusable UI.

### Phase 2: Authentication and organisation context

- [x] Support password recovery using the existing Better Auth endpoint.
- [ ] Support email-verification flows using the existing Better Auth endpoints.
- [x] Handle server errors and explicit sign-out cleanly.
- [ ] Complete expired and offline sign-in handling.
- Add deep links for verification and password-reset flows only after the server's trusted-origin
  and callback behavior is verified.
- [x] Keep session credentials in Expo SecureStore through Better Auth's Expo integration. Never place
      cookies, passwords, API keys, or access tokens in AsyncStorage, query keys, logs, or analytics.
- [x] Add organisation switching for the mobile operations context.

### Phase 3: Mobile dashboards

- [x] Add a dashboard detail route with a mobile-first, vertically stacked layout.
- Reuse shared dashboard definitions, query schemas, filters, and pure formatting logic.
- [x] Render saved widgets with clear live values, units, and error states on mobile. Prefer clear values, status,
      units, and time ranges over attempting to squeeze desktop grid layouts onto a phone.
- [x] Reuse dashboard saved time ranges and add pull-to-refresh with clear loading, empty, and error states.
- [ ] Add an interactive time-range selector and stale-value indicator.
- Reuse query keys and API contracts where practical; do not import web widget renderers that depend
  on DOM, ECharts web, CSS, or browser layout.
- Add chart libraries only after confirming native compatibility, bundle cost, accessibility, and
  the value of charts on small screens.

### Phase 4: Devices, locations, and alerts

- [x] Add searchable device lists with permission-aware server visibility.
- [ ] Add location lists and navigation.
- [x] Add device detail views with status and last-seen information.
- [x] Add an alert inbox with severity, firing state, timestamp, and enable/disable actions.
- [ ] Add navigation to the related
      device or dashboard.
- [ ] Add push notification delivery with token lifecycle handling, server
      registration, user preferences, and meaningful notification deep links.
- Ensure that alert notification content does not leak sensitive organisation data on lock screens
  unless product requirements explicitly allow it.

### Phase 5: Offline reading, then carefully scoped offline work

- [x] Start with persistent read-only caching for dashboards and devices.
- Show when content is cached and its last successful refresh time; distinguish stale data from a
  live response and provide a manual retry.
- Choose storage based on the actual data model and threat model. Keep private user data protected,
  scope records to the signed-in user and organisation, and clear sensitive local state on sign-out.
- Only add queued offline mutations for operations with a clear business need. Define idempotency,
  retry/backoff, ordering, conflict resolution, and a visible pending/synced/failed state first.
- Never silently replace a server value with an unreviewed local change.

### Phase 6: Release readiness

- Replace the Expo starter icon/splash art with approved Vizibble assets and verify the bundle ID and
  Android package name are available to the organisation.
- Configure production API URLs, privacy disclosures, app permissions, account deletion behavior,
  support links, and store metadata.
- Configure Expo Application Services builds and internal distribution.
- Test upgrades, cold starts, authentication expiry, offline startup, notifications, deep links,
  accessibility, and release builds on real devices before store submission.

## UI and interaction conventions

- Use NativeWind for ordinary layout and visual styling. Keep reusable values in the Tailwind theme
  and shared components rather than scattering one-off colors and spacing.
- Use React Native primitives and Expo Router. Prefer native navigation, keyboard, safe-area, and
  platform behavior over recreating browser interactions.
- Use Reanimated for short transitions that clarify state changes: modal entry, toast entry/exit,
  and restrained list/card feedback. Respect reduced-motion settings and avoid decorative motion
  that delays an action.
- Use the shared toast API for brief success, warning, and recoverable error feedback. Toasts must
  be dismissible, accessible, bounded in number, and automatically expire unless intentionally
  persistent. Do not use the web-only Sonner/Radix toast implementation in React Native.
- Use `AppModal` for interruptive or focused content and `ConfirmDialog` for destructive or
  consequential actions. Support Android back dismissal, backdrop dismissal when safe, disabled
  states while work is pending, and accessible labels.
- Keep inline validation next to the relevant form field. Use toasts for transient outcomes, not as
  the only way to report a blocking form error.
- Give every screen deliberate loading, empty, failure, retry, and offline states. Never silently
  return fake data or turn a failed request into an empty success state.
- Make touch targets comfortable, keyboard submission predictable, and important actions usable
  with screen readers and dynamic font sizing.

## Data and reliability guardrails

- Validate API responses against schemas from `@vizibble/shared`.
- Pass abort signals to fetch/query functions when the server request can be cancelled.
- Keep TanStack Query for remote server state; keep transient view state local to the feature.
- Treat connectivity as a hint, not proof that a request will succeed. Handle timeouts, server
  failures, expired sessions, and partial connectivity explicitly.
- Do not cache passwords, session secrets, or authentication headers in query data or logs.
- Avoid adding dependencies for components already provided by React Native or Expo. For any new
  native dependency, check SDK 58 compatibility and whether it requires a development build.
- Do not manually edit generated `ios/` or `android/` directories. Configure native behavior via
  Expo app config and supported config plugins.

## Local development and validation

1. Copy `mobile/.env.example` to `mobile/.env` and set `EXPO_PUBLIC_API_URL`.
2. Use `http://10.0.2.2:3000` for an Android emulator, a reachable LAN address for a physical phone,
   or the appropriate simulator host for the local backend. `localhost` on a phone means the phone,
   not the development computer.
3. From the repository root, run `bun install`, then `bun run mobile`.
4. Typecheck with `bun --filter '@vizibble/mobile' typecheck`.
5. Check Expo dependency compatibility from `mobile/` with `bunx expo install --check`.
6. Export/bundle both platforms before completing cross-platform changes:

   ```powershell
   Set-Location mobile
   bunx expo export --platform android --output-dir $env:TEMP\vizibble-android-export
   bunx expo export --platform ios --output-dir $env:TEMP\vizibble-ios-export
   ```

7. After changing Metro, Babel, Tailwind, or native dependencies, restart Metro with a clean cache
   and recheck the rendered preview as well as native bundles.

The local `.env` is ignored by Git. Keep it local; only commit `.env.example` with non-secret
defaults.

## Completion checklist for each feature

- [ ] The feature follows the `src/features/<feature>` structure and uses shared primitives where
      appropriate.
- [ ] Shared business logic, schemas, API routes, and permissions are reused instead of copied.
- [ ] Native interaction is usable on Android and iOS, including safe areas, back behavior, and
      keyboard behavior where relevant.
- [ ] Loading, empty, error, retry, and offline/stale states are explicit.
- [ ] Actions have pending/disabled states and clear success/failure feedback.
- [ ] Accessibility labels, focus/order, contrast, and touch targets are checked.
- [ ] Animations are short, purposeful, and do not block interaction.
- [ ] Mobile typecheck, Expo dependency check, formatting/lint, and platform bundling pass.
- [ ] No credentials, generated native projects, caches, or unrelated changes are included.
