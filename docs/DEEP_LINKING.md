# Deep linking

One link per screen, used the same way by banners, announcements and anything shared.

## Links

All paths are relative to the website's address.

| Screen | Path |
|---|---|
| All services | `/user/services` |
| One service | `/user/service/<service-slug>` |
| One priced item in a service | `/user/service/<service-slug>/packages?item=<item-id>` |
| Category | `/user/categories/<category-slug>` |
| A booking | `/user/booking/<booking-id>` |

A customer who is signed out is sent to sign in (or sign up) and then on to the link. The link is kept for 30 minutes.

## What already works on the website

- Banners and admin announcements choose their destination from the same picker.
- Browser push notifications and the in-app notification list open the link they carry.
- Removed services, categories and items show a way back to the services list.
- Each banner shows its taps, and the bookings made within an hour of a tap. Only the one-time service booking flow is counted.

## Still to do: open links in the phone app

Today a link opens in the browser. For it to open the installed app, the app and the website have to vouch for each other. This needs values that are not in this repository.

### 1. Values to collect

- Android: package name and the SHA-256 fingerprint of the signing certificate (Play Console, App signing).
- iOS: Apple Team ID and bundle ID.
- The website's production domain.

### 2. Website files

Create these in `Frontend/public/.well-known/`, replacing every value in angle brackets.

`assetlinks.json`:

```json
[{
  "relation": ["delegate_permission/common.handle_all_urls"],
  "target": {
    "namespace": "android_app",
    "package_name": "<android package name>",
    "sha256_cert_fingerprints": ["<SHA-256 fingerprint>"]
  }
}]
```

`apple-app-site-association` (no file extension):

```json
{
  "applinks": {
    "details": [{
      "appIDs": ["<Team ID>.<bundle ID>"],
      "components": [{ "/": "/user/*" }]
    }]
  }
}
```

In `Frontend/vercel.json`, add to `headers`:

```json
{
  "source": "/.well-known/apple-app-site-association",
  "headers": [{ "key": "Content-Type", "value": "application/json" }]
}
```

### 3. App changes

- Android: add an intent filter with `android:autoVerify="true"` for `https://<domain>/user`.
- iOS: add the Associated Domains entitlement `applinks:<domain>`.
- When the app is opened by a link, load that address in the web view, both on a cold start and when already running.
- Push notifications carry the destination in `data.link`. When one is tapped, load it in the web view. A value that starts with `/` needs the website's address in front.

## Not built

- **Landing on a screen after a fresh install.** This normally uses a paid service such as Branch or AppsFlyer.
- **Counting taps from notifications and SMS.** Only banners are counted.
- **Links in SMS.** In India a message with a link needs a DLT-approved template first.
