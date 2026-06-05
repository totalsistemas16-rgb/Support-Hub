---
name: Helpdesk artifact registration
description: Why the helpdesk frontend dir exists but isn't registered as a Replit artifact, and how to start it.
---

The `artifacts/helpdesk` directory was extracted from a zip file. Its `artifact.toml` has `id = "artifacts/helpdesk"` (a path-style string), not a UUID like `3B4_FFSkEVBkAeYMFRJ2e`. The Replit platform only registers artifacts with UUID-style IDs, so the helpdesk does not appear in `listArtifacts()` and cannot be screenshotted via the screenshot tool.

**Why:** The zip extraction predated proper artifact registration. The api-server was pre-registered with a UUID; the helpdesk was not.

**How to apply:** To start the frontend dev server manually:
```
PORT=21622 BASE_PATH=/ pnpm --filter @workspace/helpdesk run dev
```
The proxy routes "/" → port 21622 based on the artifact.toml, so the app IS accessible in the preview pane at "/" even without being a registered artifact. Users can see it by selecting the "/" path in the preview dropdown.
