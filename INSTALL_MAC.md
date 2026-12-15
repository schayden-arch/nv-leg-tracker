# Add Bill Desk to the Mac Dock

Bill Desk is a private web app. It installs from Safari. There is no Mac App Store build and no Apple Developer account.

1. Open the site in Safari while signed in.
2. Choose File → Add to Dock. On older Safari, choose File → Add to Dock from the Share menu.
3. Keep the name Bill Desk. Safari uses the app icon and opens it in its own window.
4. In the docked app, click **Enable reminders** and allow notifications.
5. A reminder fires while the app is open. Push notifications while it is closed also need three secrets on the deploy, which are not set in the repo:
   - `VAPID_PUBLIC_KEY`
   - `VAPID_PRIVATE_KEY`
   - `VAPID_SUBJECT` (a `mailto:` address)

Generate the key pair on your own machine with `npx web-push generate-vapid-keys` and paste them into the platform's Secrets. Do not commit them.

The service worker caches the app shell so a dropped connection shows an offline page. Bills, notes, and news still need the network.

There is no daily email. The platform includes no mailer. A digest would need an SMTP or mail-API secret plus an outside scheduler.
