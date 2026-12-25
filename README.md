# Meatfest Catering

Static website with an AWS backend for the contact and request forms, plus inbound email forwarding.

- Site: the HTML files in the root and `assets/`, served from S3 and CloudFront
- Forms: `infra/template.yaml` and `infra/src/` (API Gateway, Lambda, DynamoDB, SES)
- Email forwarding: `infra/email-forwarder/` (SES, S3, Lambda)

## Deploying

Push to `main`. GitHub Actions runs the checks, then deploys:

- changes outside `infra/` with `deploy-site.yml`
- changes under `infra/` with `deploy-infra.yml` (forms stack and email forwarder)

Both can also be run by hand from the Actions tab.

Repo settings used by the workflows:

- Variables: `AWS_REGION`, `S3_BUCKET`, `DISTRIBUTION_ID`, `API_BASE_URL`
- Secrets: `AWS_OIDC_ROLE_ARN`, `TO_EMAIL`, `FROM_EMAIL`

The deploy role's permissions and trust policy are in `infra/iam/`. Changing those files does not change AWS; apply them with the AWS CLI.

## Previewing locally

Serve the root over HTTP, for example `npx http-server .`. To connect the forms, copy `assets/js/config.example.js` to `assets/js/config.js` and set `apiBaseUrl`. Submissions from a local preview reach the live backend.
