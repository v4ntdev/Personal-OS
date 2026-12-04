# Internal deployment notes

This directory contains the server-side assistant service. Credentials are stored
only as platform secrets and are never shipped to the client.

## Deployment

Deploy from a trusted machine with the required platform credentials configured
as secrets. Do not store secrets in files, frontend code, or git history.

## Operational notes

- Keep allowed origins restricted to trusted app origins.
- Keep request limits and rate limiting enabled.
- Do not log prompt content or credentials.
