# Security Policy

## Supported version

Security fixes are maintained on the current `main` branch and the latest tagged release.

## Reporting a vulnerability

Do not open a public issue for authentication bypass, privilege escalation, sensitive data exposure, path traversal, file upload bypass, secret leakage, audit tampering or remote code execution.

Send a private report through GitHub Security Advisories for this repository. Include:

- affected route, file or component;
- reproduction steps;
- required role and data scope;
- observed and expected behavior;
- impact assessment;
- proof of concept with secrets and personal data removed.

The repository owner will acknowledge a complete report, reproduce the issue, classify severity, prepare a fix and publish remediation information after the fix is available.

## Security controls

The application includes server-side authentication, role-based access control, object-level data scope, CSRF protection, strict CORS, request rate limiting, file signature validation, high-risk duty separation and tamper-evident audit chaining. The full design is documented in [`docs/07_SECURITY/SECURITY_AND_AUDIT.md`](docs/07_SECURITY/SECURITY_AND_AUDIT.md).

## Secret handling

Never commit `.env`, `.security/`, `backend/data/auth-users.json`, local databases, upload directories, private keys, access tokens or connector credentials. Rotate any secret immediately after accidental exposure and remove it from Git history before publishing a replacement.
