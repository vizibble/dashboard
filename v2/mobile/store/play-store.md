# Google Play release

App ID `com.vizibble.mobile`. It cannot change after the first upload.

## One-time setup

1. Deploy the server and web app first. The app needs account deletion on the live server, and Play checks
   <https://app.vizibble.in/delete-account>.
2. Create a [Play Console](https://play.google.com/console/signup) account ($25). Personal accounts must run a
   closed test with 12 testers for 14 days before going public.
3. In `mobile/`, run `bunx eas-cli login`, then `bunx eas-cli init`. Commit the project ID it adds to `app.json`.
4. Push notifications: create a [Firebase](https://console.firebase.google.com) project and add an Android app with
   the ID above.
   - Save its `google-services.json` in `mobile/` and add `"googleServicesFile": "./google-services.json"` under
     `android` in `app.json`.
   - Under Project settings > Service accounts, generate a private key. Upload it with `bunx eas-cli credentials`
     (Android > production > Google Service Account > Push Notifications (FCM V1)). Never commit this key.

## Every release

1. Raise `version` in `app.json`. EAS raises the build number.
2. Test on a phone: `bun run mobile:build:test` from `v2` gives an installable APK.
3. Build for Play: `bun run mobile:build:store` from `v2`.
4. Upload the first `.aab` by hand in Play Console. Later ones can use `bunx eas-cli submit -p android`, which
   needs a Google service account key.

Check on the phone: log in with email and Google, open a dashboard, turn on notifications and tap one, use the app
offline, and delete a test account.

## Store listing

- **App name:** Vizibble
- **Category:** Business
- **Email:** contact@vizibble.in
- **Website:** https://vizibble.in
- **Privacy policy:** https://vizibble.in/privacy
- **Icon:** `icon-512.png`
- **Feature graphic:** `feature-graphic.png`
- **Phone screenshots:** at least 2, taken from the preview build. Suggested: dashboards, one dashboard, devices,
  alerts. Use demo data, not a customer's.

**Short description** (80 characters at most)

> See your factory live: dashboards, devices and alerts on your phone.

**Full description**

> Vizibble shows what is happening on your factory floor, wherever you are.
>
> • Open your live dashboards
> • Check which devices are online and see their latest readings
> • Get a notification when an alert triggers
> • See the last saved data when you are offline
> • Switch between organisations
>
> You need a Vizibble account. Dashboards, devices and alerts are set up in the web app at app.vizibble.in.

## App content forms

- **App access:** all of the app needs a login. Give reviewers a demo email and password (not a Google account) in an
  organisation with sample data.
- **Ads:** no.
- **Target audience:** 18 and over.
- **Content rating:** no violence, sexual content, gambling or user-to-user chat.
- **Government, financial, health app:** no.

### Data safety

Drafted from the code. Confirm it before submitting.

- **Collects data:** yes. **Encrypted in transit:** yes. **Can request deletion:** yes.
- **Account creation:** email and password, and Google.
- **Account deletion URL:** https://app.vizibble.in/delete-account

| Data                | Why                               | Required |
| ------------------- | --------------------------------- | -------- |
| Name                | Account management                | Yes      |
| Email address       | Account management, app functions | Yes      |
| User IDs            | Account management, app functions | Yes      |
| Device or other IDs | Push notifications                | No       |

- **Shared with third parties:** no. Expo and Google deliver notifications as service providers.
- **Analytics or advertising SDKs:** none.
