# AWS deployment guide

Detailed walkthrough for provisioning the AWS resources and running
deploys. Pair with `docs/install.md` (the higher-level overview) and
the CloudFormation template at `infra/gammon-pwa.yaml`.

---

## Table of contents

1. [What gets created](#1-what-gets-created)
2. [Prerequisites](#2-prerequisites)
3. [IAM permissions](#3-iam-permissions)
4. [Configuring the AWS CLI](#4-configuring-the-aws-cli)
5. [First-time deploy (one-time setup)](#5-first-time-deploy-one-time-setup)
6. [Routine content deploys](#6-routine-content-deploys)
7. [Verifying a deploy](#7-verifying-a-deploy)
8. [Troubleshooting](#8-troubleshooting)
9. [Updating the stack](#9-updating-the-stack)
10. [Cost estimate](#10-cost-estimate)
11. [Tearing down](#11-tearing-down)

---

## 1. What gets created

The CloudFormation stack `gammon-pwa` (in `us-east-1`) provisions:

| Resource                                   | Purpose                                                                     |
| ------------------------------------------ | --------------------------------------------------------------------------- |
| **S3 bucket** (private, encrypted)         | Stores the built site (`dist/`).                                            |
| **CloudFront Origin Access Control** (OAC) | Lets CloudFront read from the private bucket via SigV4 signed requests.     |
| **CloudFront distribution**                | HTTPS edge for the site, with split cache policies and SPA fallback.        |
| **2 cache policies**                       | 1 y immutable for `/assets/*`; no-cache for `/index.html` and `/sw.js`.     |
| **ACM certificate**                        | TLS cert for `gammon.beta-site.us`, DNS-validated against your hosted zone. |
| **Route53 A-alias record**                 | `gammon.beta-site.us` → CloudFront distribution.                            |
| **S3 bucket policy**                       | Grants the CloudFront OAC `s3:GetObject`. No public access.                 |

Stack outputs you'll reference later: `BucketName`, `DistributionId`,
`DistributionDomain`, `SiteUrl`.

---

## 2. Prerequisites

Before you run anything:

1. **An AWS account** you have administrative or near-admin access to.
2. **A Route53 hosted zone for the parent domain** (`beta-site.us` in
   our case) already exists and is the authoritative nameserver for
   the domain. You should already see it under Route53 → Hosted zones.
3. **AWS CLI v2** installed locally:
   ```bash
   aws --version
   # aws-cli/2.x.x ...
   ```
   Install instructions: <https://docs.aws.amazon.com/cli/latest/userguide/getting-started-install.html>
4. **Node 18.19 or newer** (per `package.json` engines field) and
   `npm install` already run in this repo.

---

## 3. IAM permissions

Two IAM principals are involved:

- **The deploy principal** — the IAM user / role / SSO permission set
  whose credentials run `npm run infra:deploy` and `npm run deploy`.
- **CloudFront's OAC service principal** — automatically used by the
  distribution at runtime. The bucket policy in the template grants
  it `s3:GetObject` scoped to your distribution's ARN. You don't have
  to configure this; the template wires it up.

### 3a. Easy mode — `AdministratorAccess`

For a personal project on an account you own, attaching the AWS-managed
`AdministratorAccess` policy to your deploy user is the simplest path
and what most people do. Skip to §4.

### 3b. Least-privilege — a custom policy

If you want a scoped-down policy (recommended for shared accounts),
attach the JSON below to the deploy user/role. It covers everything
both scripts (`infra:deploy` and `deploy`) need: stack lifecycle, S3
bucket creation/management, CloudFront distribution + OAC + cache
policies + invalidations, ACM certs, and Route53 record changes for
the named hosted zone.

Replace `<YOUR_HOSTED_ZONE_ID>` with your Route53 zone id and
`<YOUR_BUCKET_NAME>` with whatever you'll use (default
`gammon-pwa-<account-id>`).

```json
{
  "Version": "2012-10-17",
  "Statement": [
    {
      "Sid": "CloudFormationStackLifecycle",
      "Effect": "Allow",
      "Action": [
        "cloudformation:CreateStack",
        "cloudformation:UpdateStack",
        "cloudformation:DeleteStack",
        "cloudformation:DescribeStacks",
        "cloudformation:DescribeStackEvents",
        "cloudformation:DescribeStackResources",
        "cloudformation:GetTemplate",
        "cloudformation:ListStacks",
        "cloudformation:CreateChangeSet",
        "cloudformation:ExecuteChangeSet",
        "cloudformation:DescribeChangeSet",
        "cloudformation:DeleteChangeSet",
        "cloudformation:ValidateTemplate"
      ],
      "Resource": "*"
    },
    {
      "Sid": "S3BucketLifecycle",
      "Effect": "Allow",
      "Action": [
        "s3:CreateBucket",
        "s3:DeleteBucket",
        "s3:GetBucketLocation",
        "s3:GetBucketPolicy",
        "s3:PutBucketPolicy",
        "s3:DeleteBucketPolicy",
        "s3:GetBucketEncryption",
        "s3:PutBucketEncryption",
        "s3:GetBucketVersioning",
        "s3:PutBucketVersioning",
        "s3:GetBucketPublicAccessBlock",
        "s3:PutBucketPublicAccessBlock",
        "s3:GetBucketOwnershipControls",
        "s3:PutBucketOwnershipControls",
        "s3:GetBucketTagging",
        "s3:PutBucketTagging"
      ],
      "Resource": "arn:aws:s3:::<YOUR_BUCKET_NAME>"
    },
    {
      "Sid": "S3ContentSync",
      "Effect": "Allow",
      "Action": ["s3:ListBucket", "s3:GetObject", "s3:PutObject", "s3:DeleteObject"],
      "Resource": ["arn:aws:s3:::<YOUR_BUCKET_NAME>", "arn:aws:s3:::<YOUR_BUCKET_NAME>/*"]
    },
    {
      "Sid": "CloudFrontDistribution",
      "Effect": "Allow",
      "Action": [
        "cloudfront:CreateDistribution",
        "cloudfront:UpdateDistribution",
        "cloudfront:DeleteDistribution",
        "cloudfront:GetDistribution",
        "cloudfront:GetDistributionConfig",
        "cloudfront:ListDistributions",
        "cloudfront:TagResource",
        "cloudfront:UntagResource",
        "cloudfront:CreateOriginAccessControl",
        "cloudfront:UpdateOriginAccessControl",
        "cloudfront:DeleteOriginAccessControl",
        "cloudfront:GetOriginAccessControl",
        "cloudfront:ListOriginAccessControls",
        "cloudfront:CreateCachePolicy",
        "cloudfront:UpdateCachePolicy",
        "cloudfront:DeleteCachePolicy",
        "cloudfront:GetCachePolicy",
        "cloudfront:ListCachePolicies",
        "cloudfront:CreateInvalidation",
        "cloudfront:GetInvalidation",
        "cloudfront:ListInvalidations"
      ],
      "Resource": "*"
    },
    {
      "Sid": "ACMCertificates",
      "Effect": "Allow",
      "Action": [
        "acm:RequestCertificate",
        "acm:DescribeCertificate",
        "acm:GetCertificate",
        "acm:DeleteCertificate",
        "acm:ListCertificates",
        "acm:AddTagsToCertificate",
        "acm:RemoveTagsFromCertificate",
        "acm:ListTagsForCertificate"
      ],
      "Resource": "*"
    },
    {
      "Sid": "Route53Zone",
      "Effect": "Allow",
      "Action": [
        "route53:ListHostedZones",
        "route53:ListHostedZonesByName",
        "route53:GetHostedZone",
        "route53:GetChange"
      ],
      "Resource": "*"
    },
    {
      "Sid": "Route53Records",
      "Effect": "Allow",
      "Action": ["route53:ChangeResourceRecordSets", "route53:ListResourceRecordSets"],
      "Resource": "arn:aws:route53:::hostedzone/<YOUR_HOSTED_ZONE_ID>"
    }
  ]
}
```

Notes:

- `cloudfront:*` and `acm:*` actions are not resource-scoped because
  CloudFront distributions and certs are global (no region) and most
  CloudFront APIs don't accept `Resource` ARNs.
- The `Route53Records` statement is scoped to your specific hosted
  zone; everything else under Route53 is metadata reads.
- The S3 statements are scoped to the one bucket the stack creates.
  If you change the default bucket name, update the ARNs.

Save the policy as e.g. `gammon-deploy-policy.json` and attach it:

```bash
aws iam create-policy \
  --policy-name GammonDeploy \
  --policy-document file://gammon-deploy-policy.json

aws iam attach-user-policy \
  --user-name <your-deploy-user> \
  --policy-arn arn:aws:iam::<account>:policy/GammonDeploy
```

---

## 4. Configuring the AWS CLI

Use a named profile so the deploy doesn't accidentally hit your default
account:

```bash
aws configure --profile gammon
# AWS Access Key ID [None]:    AKIA...
# AWS Secret Access Key [None]: ...
# Default region name [None]:  us-east-1
# Default output format [None]: json
```

If you use IAM Identity Center / SSO instead:

```bash
aws configure sso --profile gammon
# follow prompts; pick the role with the policy from §3
```

Verify:

```bash
AWS_PROFILE=gammon aws sts get-caller-identity
# {
#   "UserId": "...",
#   "Account": "123456789012",
#   "Arn": "arn:aws:iam::123456789012:user/your-deploy-user"
# }
```

### 4a. Save the profile + zone in `deploy.env`

Both deploy scripts source a project-local `deploy.env` file before
doing anything else, so you don't have to remember (or re-export) the
profile name and zone id every shell. Copy the template and fill it in:

```bash
cp deploy.env.example deploy.env
# edit deploy.env — set AWS_PROFILE and HOSTED_ZONE_ID
```

`deploy.env` is gitignored. Anything you set in your shell environment
**overrides** the file, so one-off tweaks still work:

```bash
STACK_NAME=gammon-test npm run infra:deploy
```

After this, every routine run is just:

```bash
npm run infra:deploy   # provisions / updates the stack
npm run deploy         # builds + pushes to S3 + invalidates CDN
```

(no env vars needed)

---

## 5. First-time deploy (one-time setup)

### 5.1 Find your Route53 hosted zone ID

```bash
AWS_PROFILE=gammon aws route53 list-hosted-zones-by-name \
  --dns-name beta-site.us \
  --query 'HostedZones[0].Id' --output text | sed 's|/hostedzone/||'
# Z1234567890ABC
```

If that returns nothing, the hosted zone doesn't exist in this
account. Create it (or point at the right account) before continuing.

### 5.2 Provision the stack

With `deploy.env` populated (§4a):

```bash
npm run infra:deploy
```

Or, explicitly per-invocation:

```bash
AWS_PROFILE=gammon HOSTED_ZONE_ID=Z1234567890ABC npm run infra:deploy
```

What happens, in order (typically 8–12 minutes total on first deploy):

1. **CloudFormation creates the stack** (a few seconds).
2. **S3 bucket is created** (~10 seconds). Bucket name defaults to
   `gammon-pwa-<account-id>`. Override with `BucketName` parameter
   if you need a different name.
3. **OAC + cache policies are created** (~10 seconds).
4. **ACM cert is requested** (instant) and starts DNS validation. ACM
   automatically writes a `CNAME` validation record into your
   hosted zone (this is why the cert needs `HostedZoneId`). DNS
   validation typically completes in **2–5 minutes** but can take
   longer on first cert issuance. The stack waits.
5. **CloudFront distribution is created** (~5–10 minutes — this is
   the slowest step). The distribution must propagate to all edge
   locations before being marked "Deployed".
6. **Route53 alias record is created** (~30 seconds).
7. **Bucket policy is attached** (~10 seconds).
8. **Stack outputs print** to your terminal.

If everything works, you'll see the outputs table at the end:

```
-----------------------------------------------------------------------
|                            DescribeStacks                           |
+--------------------+------------------------------------------------+
|  BucketName        |  gammon-pwa-123456789012                       |
|  DistributionId    |  E1ABCDEF1234GH                                |
|  DistributionDomain|  d1abcdef1234.cloudfront.net                   |
|  SiteUrl           |  https://gammon.beta-site.us                   |
+--------------------+------------------------------------------------+

Next: run 'npm run deploy' to push the built site to S3.
```

### 5.3 First content deploy

```bash
npm run deploy
```

(or `AWS_PROFILE=gammon npm run deploy` if you didn't populate
`deploy.env`)

What happens:

1. **`npm run build`** — compiles TypeScript, builds the Vite bundle,
   generates the service worker.
2. **Stack outputs are read** from CloudFormation.
3. **`dist/assets/` is synced to S3** with `Cache-Control: public,
max-age=31536000, immutable`.
4. **The rest of `dist/` is synced** with `Cache-Control: no-cache,
no-store, must-revalidate` (`index.html`, `sw.js`,
   `manifest.webmanifest`, `registerSW.js`, `workbox-*.js`, all the
   icons).
5. **A CloudFront invalidation is created** for the no-cache surface.
   Invalidations clear in ~30–60 seconds.

You should now be able to visit `https://gammon.beta-site.us` from any
browser. (DNS may take a couple of minutes to propagate the very first
time the alias record exists.)

---

## 6. Routine content deploys

After the stack is in place, every subsequent deploy is just:

```bash
npm run deploy
```

Takes ~15–30 seconds end to end (build is the longest part). The new
bundle is live as soon as the invalidation clears, usually under a
minute. Existing PWA installs on the iPad pick up the new build on
their next launch (the service worker fetches `sw.js`, sees a new
precache manifest, swaps in on the page-load after that).

If you want to deploy without rebuilding (e.g. you just want to push
an existing `dist/`):

```bash
AWS_PROFILE=gammon SKIP_BUILD=1 npm run deploy
```

---

## 7. Verifying a deploy

A few quick checks:

```bash
# DNS resolves to CloudFront
dig +short gammon.beta-site.us
# d1abcdef1234.cloudfront.net.
# 13.x.x.x
# 13.x.x.x

# HTTPS is live and serves the SPA shell
curl -sI https://gammon.beta-site.us/ | head -5
# HTTP/2 200
# content-type: text/html
# cache-control: no-cache, no-store, must-revalidate
# ...

# Service worker is served with no-cache
curl -sI https://gammon.beta-site.us/sw.js | grep -i cache
# cache-control: no-cache, no-store, must-revalidate

# Hashed assets are immutable
curl -sI https://gammon.beta-site.us/assets/$(curl -s https://gammon.beta-site.us/ | \
  grep -oE 'assets/index-[A-Za-z0-9-]+\.js' | head -1) | grep -i cache
# cache-control: public, max-age=31536000, immutable
```

In a browser, open DevTools → Application → Service Workers and
confirm `sw.js` is "activated and is running". Application → Manifest
should show "Gammon" with `display: standalone`.

---

## 8. Troubleshooting

### ACM validation hangs > 10 minutes

The cert state stays at `PENDING_VALIDATION`. Check that the
validation `CNAME` was actually written into your hosted zone:

```bash
AWS_PROFILE=gammon aws route53 list-resource-record-sets \
  --hosted-zone-id <YOUR_HOSTED_ZONE_ID> \
  --query "ResourceRecordSets[?Type=='CNAME' && contains(Name, 'acm-validations')]"
```

If it's there but the cert is still pending, propagation is slow —
wait. If it's missing, the deploy principal probably lacks
`route53:ChangeResourceRecordSets` on the zone (check the IAM policy
in §3b).

### `BucketAlreadyOwnedByYou` or `BucketAlreadyExists`

S3 bucket names are globally unique. If the default
`gammon-pwa-<account-id>` is taken (rare — the account id makes it
collision-resistant) or already exists from a previous attempt,
either:

- Pass `--parameter-overrides BucketName=<your-unique-name>` (edit
  `scripts/infra-deploy.sh` to add this), or
- Delete the existing bucket if it's yours and not in use.

### `An error occurred (AccessDenied)` during `aws s3 sync`

Your deploy principal can't write to the bucket. If you used the
least-privilege policy from §3b, check that `<YOUR_BUCKET_NAME>` in
the `S3ContentSync` statement matches the actual bucket name (look at
the stack output `BucketName`).

### CloudFront distribution stuck "InProgress"

First-time distribution creation is slow (5–10 minutes). The CLI
deploy waits for it. If it's still going after 20 minutes, check the
CloudFormation events:

```bash
AWS_PROFILE=gammon aws cloudformation describe-stack-events \
  --stack-name gammon-pwa --region us-east-1 \
  --query 'StackEvents[?ResourceStatus==`CREATE_FAILED` || ResourceStatus==`UPDATE_FAILED`]'
```

### `npm run deploy` fails with "Could not read BucketName / DistributionId"

The script reads from CloudFormation stack outputs. Either the stack
doesn't exist (`infra:deploy` hasn't been run), the stack name doesn't
match (`STACK_NAME` env var override), or the region is wrong (the
script pins `us-east-1` — don't change it).

### "Operation must be done from us-east-1" when re-running infra:deploy

You're hitting a different region. The script pins `us-east-1`. Either
unset `AWS_REGION` or let the script override it.

### iPad shows the old version after a deploy

The service worker caches aggressively. The `autoUpdate` strategy
detects new builds on the next page load, but iOS Safari sometimes
defers the SW update by one extra navigation. Force it:

1. On the iPad, open the PWA from the Home Screen.
2. Wait ~5 seconds (the SW does a background fetch of `sw.js`).
3. Close the PWA.
4. Reopen — the new bundle is now active.

If even that doesn't work, you may need to delete the PWA from the
Home Screen and re-add it (a clean SW install).

### CloudFront invalidation eats credits / takes too long

The first 1,000 invalidation paths per month are free. Each path counts
separately (so the 5 paths in `scripts/deploy.sh` count as 5). At one
deploy/day that's 150/month — well within free tier.

---

## 9. Updating the stack

To apply changes to `infra/gammon-pwa.yaml` (e.g., adding a new cache
behavior, adjusting TTLs):

```bash
AWS_PROFILE=gammon HOSTED_ZONE_ID=Z1234567890ABC npm run infra:deploy
```

CloudFormation computes a diff and updates only what changed. `--no-fail-on-empty-changeset`
in the script means a no-op deploy exits cleanly.

### Cert renewal

ACM-issued, DNS-validated certs renew **automatically** as long as the
validation `CNAME` stays in the hosted zone. The stack keeps the record
in place, so cert rotation is hands-off.

### Adding a second domain (e.g., `www.gammon.beta-site.us`)

Edit the template:

- Add a second `DomainValidationOptions` entry on the cert and a
  second entry in CloudFront's `Aliases`.
- Add a second `Route53::RecordSet` for the new alias.

Then `npm run infra:deploy`.

---

## 10. Cost estimate

For a personal-use PWA with a handful of users, monthly cost is
**effectively $0**:

| Service                 | Free tier (12 mo) / always-free                 | This app's usage                | Estimated cost                 |
| ----------------------- | ----------------------------------------------- | ------------------------------- | ------------------------------ |
| **S3**                  | 5 GB storage, 20k GET, 2k PUT (12 mo)           | < 5 MB, ~100 req/mo             | ~$0 in tier; pennies otherwise |
| **CloudFront**          | 1 TB data out, 10M HTTPS requests (always-free) | < 1 MB/install, ~50 req/install | $0                             |
| **Route53 hosted zone** | none                                            | 1 zone (already paying)         | $0.50/mo (already incurred)    |
| **Route53 queries**     | 1B free for the first month                     | tiny                            | $0                             |
| **ACM cert**            | unlimited free public certs                     | 1 cert                          | $0                             |
| **CloudFormation**      | unlimited free for AWS-managed stacks           | n/a                             | $0                             |

Total marginal cost **above the existing hosted zone fee: $0–$0.10/month**.

If you somehow exceed the CloudFront free tier (unlikely for a
single-player app), it's $0.085/GB out and $0.0075 per 10k requests in
North America — still cheap.

---

## 11. Tearing down

If you ever want to remove the entire stack:

```bash
AWS_PROFILE=gammon aws cloudformation delete-stack \
  --stack-name gammon-pwa --region us-east-1
```

**Important caveat:** the S3 bucket has `DeletionPolicy: Retain` (and
`UpdateReplacePolicy: Retain`) on it. CloudFormation will leave the
bucket behind so a misclick can't lose your built artifacts. To fully
clean up after stack deletion:

```bash
# Empty the bucket (versioning is on, so delete all versions too)
AWS_PROFILE=gammon aws s3api delete-objects \
  --bucket <YOUR_BUCKET_NAME> \
  --delete "$(aws s3api list-object-versions \
    --bucket <YOUR_BUCKET_NAME> \
    --query '{Objects: Versions[].{Key: Key, VersionId: VersionId}}')"

AWS_PROFILE=gammon aws s3api delete-objects \
  --bucket <YOUR_BUCKET_NAME> \
  --delete "$(aws s3api list-object-versions \
    --bucket <YOUR_BUCKET_NAME> \
    --query '{Objects: DeleteMarkers[].{Key: Key, VersionId: VersionId}}')"

# Delete the now-empty bucket
AWS_PROFILE=gammon aws s3 rb s3://<YOUR_BUCKET_NAME>
```

The Route53 record and ACM cert are **not** retained — they're deleted
with the stack. The hosted zone itself is yours; the stack never owned
it.

---

## Cross-references

- **Higher-level overview:** `docs/install.md`
- **CloudFormation template:** `infra/gammon-pwa.yaml`
- **Deploy scripts:** `scripts/infra-deploy.sh`, `scripts/deploy.sh`
- **PWA configuration:** `vite.config.ts` (`VitePWA(...)` block)
- **ADR:** `docs/decisions/0017-pwa-and-aws-static-hosting.md`
