# Daymark on Amplify Gen 3

The existing daymark app in eu-north-1 builds with npm ci and npm run build. Run npm test first (Node 24). Vite reads AMPLIFY_BACKEND_URL and AMPLIFY_BACKEND_PUBLISHABLE_KEY from Amplify during the build. Only these two public values enter the browser. With either missing, including an ordinary Vercel build, the app remains guest-only. Never supply an admin credential.

Amplify applies migrations/ to each branch database on deployment. The private planner table requires the managed auth schema and email/password sign-in. The older optional/amplify examples are inactive and should not be applied. No separate database is needed.

## Check a preview before merging

Non-main branches are configured for Amplify previews. Check Basic plan capacity before deployment. Check that the migration succeeded, the preview origin is trusted for verification callbacks and the sign-in button appears in the sidebar. Use two disposable accounts to check verification, sign-in, logout and row isolation. Create tasks and events, reload and open the same account on another device. Test conflicting edits and reconnect. A main push triggers production and applies SQL independently of web rollback.

## Data

Guest data stays in the original daymark browser key. After signing in, use Account to copy a guest planner into an empty synced account. Other domains have separate storage. To transfer from Vercel, export JSON there and restore in Settings & data on the intended account. Restore replaces the current planner.

One private row holds tasks, events, lists and planner settings per user. Theme stays device-local. Changes queue locally and sync after editing, reconnect, returning to a tab or Sync now. A conflicting revision pauses the upload. Export local JSON before choosing the cloud copy. There is no automatic merge. A successful sign-out clears synced cache. Pending edits stay in browser storage for the same account, so finish syncing before leaving a shared device. Browser storage is not encrypted by Daymark.
