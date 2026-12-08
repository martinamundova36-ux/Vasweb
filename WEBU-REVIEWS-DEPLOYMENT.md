# WEBU review moderation – staging only

Do not merge into production until configuration and preview tests pass.
This is exclusively for WEBU, not Student House.

1. In Cloudflare, confirm WEBU's Pages project builds the repository root and supports Functions. Create a separate D1 database named webu-reviews and run webu-reviews-schema.sql. Bind as WEBU_REVIEWS_DB in Pages preview and production separately.
2. Configure Cloudflare Zero Trust Access self-hosted application for www.webu.sk/reviews/admin (also protect the non-www and preview domains if enabled). Allow only the actual WEBU administrator's verified email. Configure REVIEW_ACCESS_ISSUER (https://TEAM.cloudflareaccess.com), REVIEW_ACCESS_AUD (application AUD), REVIEW_ADMIN_EMAIL and REVIEW_WEB3FORMS_KEY (the existing WEBU review form key) on Pages. Never commit secrets. Use separate preview settings.
3. Set a Cloudflare rate-limiting rule on POST /reviews/submit before public rollout; verify privacy notice accurately describes the new private storage, moderation, retention and Web3Forms notification. Existing submissions stay in email until explicitly imported or re-entered as pending; never publish them without checking the original consent.
4. Verify preview: valid and invalid forms; retry; email notification and clickable admin URL; unauthenticated admin denied even on pages.dev; no-consent submission cannot publish; pending and rejected rows cannot be fetched publicly; approved row appears publicly without email or project; hide removes it; XSS payload displays as text; both SK and EN home/contact. Check no regressions in contact inquiries.
5. Only after tests, merge and redeploy. Verify on production and remove test data. If deployment is not Cloudflare Pages, adapt backend to verified hosting rather than deploying these files blindly.

No secrets or review contents belong in GitHub. Admin URL is /reviews/admin. Notification failure does not lose stored reviews.
