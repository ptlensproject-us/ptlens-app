# PTLens RBAC Permission Matrix

Source of truth: [constants.py](file:///d:/ptlens/backend/apps/roles/constants.py) and [permissions.py](file:///d:/ptlens/backend/apps/roles/permissions.py).

| Permission Code | ADMINISTRATOR | CONTENT_EDITOR | REVIEWER | SUPPORT | CANDIDATE |
| --- | :---: | :---: | :---: | :---: | :---: |
| `users.view` | ✅ | ❌ | ❌ | ✅ | ❌ |
| `users.manage` | ✅ | ❌ | ❌ | ❌ | ❌ |
| `roles.view` / `roles.manage` | ✅ | ❌ | ❌ | ❌ | ❌ |
| `config.manage` | ✅ | ❌ | ❌ | ❌ | ❌ |
| `questions.create` / `edit` / `tag` / `import_export` | ✅ | ✅ | ❌ | ❌ | ❌ |
| `questions.retire` | ✅ | ❌ | ❌ | ❌ | ❌ |
| `content.review` | ✅ | ❌ | ✅ | ❌ | ❌ |
| `taxonomy.manage` | ✅ | ❌ | ❌ | ❌ | ❌ |
| `taxonomy.view` | ✅ | ✅ | ✅ | ❌ | ❌ |
| `assessments.manage` | ✅ | ❌ | ❌ | ❌ | ❌ |
| `assessments.view` | ✅ | ✅ | ✅ | ❌ | ❌ |
| `candidates.view` | ✅ | ❌ | ❌ | ✅ | ❌ |
| `attempts.troubleshoot` | ✅ | ❌ | ❌ | ✅ | ❌ |
| `payments.view` | ✅ | ❌ | ❌ | ✅ | ❌ |
| `events.ingest` | ✅ | ✅ | ✅ | ❌ | ✅ |
| `events.view_own` | ✅ | ✅ | ✅ | ✅ | ✅ |
| `events.view_all` | ✅ | ❌ | ❌ | ✅ | ❌ |
| `audit.view` | ✅ | ❌ | ❌ | ❌ | ❌ |
