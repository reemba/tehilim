# העלאה ל-Firebase בעזרת Claude Code

פתחו טרמינל בתיקייה הזו, הריצו `claude`, והדביקו את ההוראה הבאה:

---
Deploy this project to Firebase for the first time. Steps:
1. `npm install`
2. `npx firebase login` (I will sign in in the browser with the Google account for this project).
3. Create a new Firebase project with `npx firebase projects:create` (pick an available id based on "tehilim-lekolam", display name "שותפים בתהילים").
4. Create the default Firestore database in production mode, location `eur3` (multi-region Europe) or `europe-west1`: `npx firebase firestore:databases:create "(default)" --location=<loc> --project <id>`. If the CLI cannot, tell me exactly what to click in the console.
5. Register a web app: `npx firebase apps:create web "tehillim-web" --project <id>`, then get its config with `npx firebase apps:sdkconfig web <appId> --project <id>` and write it into `src/config.js` (keep the export name `firebaseConfig`).
6. Run `npx firebase use --add <id>` so `.firebaserc` exists.
7. Run `npm run deploy` (builds and deploys hosting + firestore.rules).
8. Open the hosting URL, create a test campaign, join it, mark a chapter done, and confirm everything works. Report the final URL.
Do not change firestore.rules or the app logic. Ask me before anything that costs money (do not enable billing).
---
