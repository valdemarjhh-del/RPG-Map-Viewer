# Map displayer

## Put it on GitHub
1. Create a repository and upload all files in this folder to its root.
2. Settings → Pages → Deploy from a branch → `main`, `/ (root)`.
3. Open `https://YOURNAME.github.io/REPO/`.

## Install it
Chrome/Edge: install icon in the address bar. Android: menu → Install app. iPhone: Share → Add to Home Screen.

## Google sync
1. In https://console.cloud.google.com create a project and enable the **Google Drive API**.
2. Configure the OAuth consent screen (External) and add your Google account as a test user.
3. Credentials → Create OAuth client ID → Web application. Under *Authorized JavaScript origins* add `https://YOURNAME.github.io` (no path).
4. Paste the client ID into `CLIENT_ID` at the top of `app.js` and commit.
5. In the app: File → Sync with Google. Do this on each device with the same account.

Sign-in lasts about an hour; press File → Sync with Google again after reopening.

## Using it
- File → Open map picks the background image.
- Right-click (touch: press and hold) the map, a point, the blurred area or a note/image for its menu.
- Click a point to see its notes and images.
- Move a point: drag it (touch: hold 1 second, then drag; release without moving for the point menu).
- Put the same `#tag` in a point name, note or caption to link them.
