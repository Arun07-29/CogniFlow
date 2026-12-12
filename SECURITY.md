<div align="center">

<img src="./docs/assets/cogniflow-security.svg" alt="CogniFlow Security Policy" width="100%" />

<br /><br />

[Supported Versions](#supported-versions) · [Reporting a Vulnerability](#reporting-a-vulnerability) · [Public Data Scope](#public-data-and-application-scope) · [README](./README.md)

</div>

<br />

<img src="./docs/assets/cogniflow-divider.svg" alt="" width="100%" />

## Supported Versions

The repository does not currently declare release branches or a formal support window.

| Target | Support Status | Notes |
|---|---|---|
| Default branch (latest state) | Active reporting target | Include the affected commit or release, if known. |
| Older commits / undeclared branches | Unsupported | No formal release or backport window is declared. |

<img src="./docs/assets/cogniflow-divider.svg" alt="" width="100%" />

## Reporting a Vulnerability

> [!IMPORTANT]
> Please do **not** report suspected vulnerabilities in public issues, discussions, pull requests, or social media.

1. Use **GitHub's private vulnerability reporting** or **private security advisory** feature for this repository, if enabled.
2. If private reporting is unavailable, contact the repository owner through a private channel listed on the owner's GitHub profile and ask for a secure reporting route. The repository owner must provide and maintain any direct reporting contact details; none are supplied here.

When submitting a report, please include:

- The affected component and relevant versions or commit hash.
- Potential impact and concise reproduction steps.
- **No sensitive material** — avoid including real user data, credentials, or secrets unless strictly necessary to explain the issue.

> [!NOTE]
> There is **no published response-time commitment** and **no bug bounty program**. Please allow the repository owner time to investigate and coordinate a fix before any public disclosure.

<img src="./docs/assets/cogniflow-divider.svg" alt="" width="100%" />

## Public Data and Application Scope

> [!WARNING]
> **Public showcase exposure:** The public showcase RPC (`get_public_showcase_data()`) currently returns individual creator identity/profile fields (names, Instagram handles, profile URLs, brand associations) and outreach status/date information to anonymous callers. This is documented behavior in the current SQL migrations and should be treated as **public data exposure**, not as a private or aggregate-only endpoint. Report unintended access or disclosure through the private route above.

- **Not a security certification:** This policy does **not** certify the application or its deployment as secure.
- **External configuration:** Production Supabase, Vercel, and third-party AI provider configurations live outside this repository and must be reviewed separately by the operator.
