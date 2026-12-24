# Attempt State Machine

Valid transitions enforced inside `transaction.atomic()` with `select_for_update()`:

```text
(start) ──► IN_PROGRESS
IN_PROGRESS ──► SUBMITTED   (manual candidate submit; idempotent)
IN_PROGRESS ──► TIMED_OUT   (request-time deadline check OR Celery Beat task)
IN_PROGRESS ──► VOIDED      (reserved for authorized administrative policy)
```

Terminal states (`SUBMITTED`, `TIMED_OUT`, `VOIDED`) permanently lock `AttemptResponse` writes and reject reopening (`409`). Every transition appends an immutable `AttemptStateHistory` record.
