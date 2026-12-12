# Security Policy

## Supported versions

The repository does not currently declare release branches or a formal support window. Until that policy is established, report suspected vulnerabilities affecting the latest state of the default branch and include the affected commit or release, if known.

## Reporting a vulnerability

Please do **not** report suspected vulnerabilities in public issues, discussions, pull requests, or social media. Use GitHub's private vulnerability reporting or private security advisory feature for this repository, if enabled.

If private reporting is unavailable, contact the repository owner through a private channel listed on the owner's GitHub profile and ask for a secure reporting route. The repository owner must provide and maintain any direct reporting contact details; none are supplied here.

When reporting, include the affected component, relevant versions or commit, impact, and concise reproduction information. Avoid including real user data, credentials, or other sensitive material unless necessary to explain the issue.

There is no published response-time commitment. Please allow the owner time to investigate and coordinate a fix before any public disclosure.

## Public data and application scope

The public showcase RPC currently returns individual creator identity/profile fields and outreach status/date information to anonymous callers. This is documented behavior in the current SQL migrations and should be treated as public data exposure, not as a private endpoint. Report unintended access or disclosure through the private route above.

This policy does not certify the application or its deployment as secure. Production Supabase, Vercel, and third-party provider configuration must be reviewed separately.
