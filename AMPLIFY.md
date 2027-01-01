# Daymark on Amplify Gen 3

The root [amplify.jsonc](amplify.jsonc) builds the existing Vite app as a static site. It has no backend block, secrets or domain configuration. Hosting requires no changes to Vercel. The app name must be unique within the selected AWS account. Check for an existing app named `daymark` before deploying.

## Check access and price first

Use the AWS console or a recent AWS CLI v2 with `aws amplifygen3 help`. Run `aws sts get-caller-identity` privately to confirm the intended account. Check the [Amplify plan](https://console.aws.amazon.com/amplifygen3/plan/manage), available apps and permissions in that account. Proceed only with **Basic ($0/month)** and available quota. Skip upgrades, paid integrations and separate AWS resources. Basic allowances are shared across the account and delivery can pause at the limit. [AWS pricing](https://aws.amazon.com/amplify/pricing/)

## Build and preview

From the repository root on Node 24, run:

```sh
npm ci
npm test
npm run build
npm run preview
```

After account checks, running `aws amplifygen3 deploy` creates or updates the named AWS app and deploys a preview. Check the returned URL, calendar navigation, task creation, reload, themes, and backup/restore with disposable data. A separate `aws amplifygen3 deploy --env production` publishes on the AWS production hostname. Keep the existing Vercel project and domains in place. [Deployment guide](https://docs.aws.amazon.com/amplify/latest/userguide/getting-started.html)

Browser storage is isolated by origin. To move data, export JSON in **Settings & data** on the original Vercel URL, then restore it on the intended AWS production URL. Restore replaces the destination planner. Preview and production have separate storage.

## Optional private backups

The files in `optional/amplify/` are inactive examples. The frontend currently uses browser storage. These steps are for a future opt-in integration after confirming Basic backend capacity.

1. On a separate development branch, use `aws amplifygen3 local backend add` and inspect the resulting configuration. Use `aws amplifygen3 local migration create --description "private planner snapshots"` and copy [the SQL template](optional/amplify/snapshots.sql) into the generated migration. Test locally with `aws amplifygen3 local run`.
2. Use the official `@aws-amplifygen3/backend-client-js` client. Expose only `AMPLIFY_BACKEND_URL` and `AMPLIFY_BACKEND_PUBLISHABLE_KEY` via explicit Vite build mappings. Keep privileged database and service credentials out of browser code. Pass the initialized client to [privateBackups](optional/amplify/client.js).
3. Wire signup, verification, sign-in and sign-out to optional controls. Check errors and the current session before each backup action. Save only an explicitly requested planner snapshot. Validate a downloaded snapshot through Daymark’s existing JSON restore flow and require confirmation. Preserve local access on sign-out or connection failure.
4. Test as a guest and as two separate users. Verify anonymous access is denied, each user sees only their own snapshots, cross-user deletion fails, and no user can overwrite a snapshot. Test quota failures before release.

[Gen 3 backend tutorial](https://docs.aws.amazon.com/amplify/latest/userguide/getting-started-tutorial-fullstack.html) · [Configuration reference](https://docs.aws.amazon.com/amplify/latest/userguide/yml-specification-syntax.html)
