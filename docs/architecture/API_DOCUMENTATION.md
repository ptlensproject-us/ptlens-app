# PTLens API Documentation Summary (`/api/v1/`)

Interactive OpenAPI schemas are served at `/api/docs/` (Swagger) and `/api/redoc/` (ReDoc).

| Group | Endpoint | Methods | Access |
| --- | --- | --- | --- |
| System | `/api/v1/health/` | `GET` | Public |
| Auth | `/api/v1/auth/{register,login,logout,token/refresh,me,profile,password/change,password/forgot,password/reset,email/verify,email/resend-verification}/` | `POST`/`GET`/`PATCH` | Public / Auth |
| Admin Analytics | `/api/v1/admin/analytics/summary/` | `GET` | Editorial Staff |
| Admin Analytics | `/api/v1/admin/analytics/assessment-activity/?range=7d\|30d\|90d` | `GET` | Editorial Staff |
| Admin Analytics | `/api/v1/admin/analytics/attempt-outcomes/` | `GET` | Editorial Staff |
| Admin Analytics | `/api/v1/admin/attempts/recent/` | `GET` | Editorial Staff |
| Global Search | `/api/v1/admin/search/?q=` | `GET` | Editorial Staff (candidates/attempts restricted to Admin/Support) |
| Candidates | `/api/v1/admin/candidates/` | `GET` | Admin / Support |
| Candidates | `/api/v1/admin/candidates/<uuid>/` | `GET` | Admin / Support |
| Candidates | `/api/v1/admin/candidates/<uuid>/{suspend,activate}/` | `POST` | Administrator |
| RBAC | `/api/v1/admin/{roles,users,config}/` | `GET`/`POST`/`DELETE` | Admin / Support (config Admin only) |
| Audit | `/api/v1/audit-logs/` | `GET` | Administrator |
| Events | `/api/v1/assessment-events/` | `GET`/`POST` | Authenticated (scoped) |
| Taxonomy | `/api/v1/taxonomy/{dimensions,values,values/export,values/import}/` | `GET`/`POST`/`PATCH` | Editorial / Admin |
| Questions | `/api/v1/questions/` | `GET`/`POST` | Editorial / Admin+Editor |
| Questions | `/api/v1/questions/<uuid>/` | `GET`/`PATCH` | Editorial / Admin+Editor |
| Questions | `/api/v1/questions/<uuid>/{duplicate,versions,submit-review,approve,reject,retire,assets}/` | `GET`/`POST` | Role-scoped |
| Import/Export | `/api/v1/questions/{import-template,import/preview,import/commit,import-history,export}/` | `GET`/`POST` | Admin+Editor / Editorial |
| Assessments | `/api/v1/assessments/` & `/<uuid>/{,preview,publish,versions}/` | `GET`/`POST`/`PATCH` | Editorial / Admin |
| Notifications | `/api/v1/notifications/` & `/{read-all,<uuid>/read}/` | `GET`/`POST` | Authenticated (owner only) |
