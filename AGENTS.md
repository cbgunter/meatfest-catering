<!-- Verified 2026-12-25 against 379f4a8. -->

# meatfest-catering

Website for Meatfest Catering: static HTML/CSS/JS with no build step, served from S3 and CloudFront. Contact and request forms post to an AWS SAM backend (API Gateway, Lambda, DynamoDB, SES) in `infra/`.

## Policy

- Pushing to `main` needs no extra OK. It deploys straight to production, so verify changes first.
- The site deploy publishes every file in the repo except those excluded in `.github/workflows/deploy-site.yml`. Never add secrets, personal data or private notes; exclude any new non-site file there.
- Keep personal email addresses out of the repo; forwarding addresses belong in the forwarder's `FORWARD_MAPPING` environment variable.
- Keep `drop.html` and `drop-faq.html` (a joke page) hidden: `noindex`, not in `sitemap.xml`, not linked from the main pages.

## Where things are

- Form behavior: `assets/js/forms.js` (browser) and `infra/src/handler.js` (Lambda).
- AWS resources for the forms: `infra/template.yaml`.
- GitHub deploy role permissions: `infra/iam/`, applied by hand with the AWS CLI. A new AWS resource type needs a permission there first.
- Inbound email forwarding: `infra/email-forwarder/`.

## Running and verifying

- There are no tests. `.github/workflows/checks.yml` only checks JavaScript syntax and the SAM template, so verify page changes in a browser.
- Preview by serving the repo root over HTTP (for example `npx http-server .`); opening files directly breaks the `/assets/...` paths.
- A local preview with `assets/js/config.js` set posts to the live backend: submitting a form stores a lead and sends real email.

## Conventions that differ from defaults

- Header, footer and phone number are copied into each page and the auto-reply in `handler.js`; change every copy.

## Known pitfalls

- A new form field needs all of: the HTML form, the payload in `forms.js`, and both the DynamoDB item and email text in `handler.js`.
- A successful form response does not prove email was sent: `handler.js` swallows SES errors. Check the Lambda logs.
- `assets/js/config.js` is gitignored; CI generates it from the `API_BASE_URL` repo variable.
- Deploy only through GitHub Actions; the deploy role trusts `main` alone.
- The email forwarder is not in the SAM template. CI updates its code and runtime; its environment variables and SES rule are managed in AWS.
