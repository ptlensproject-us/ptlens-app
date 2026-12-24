"""Canonical system role and permission codes for PTLens."""

ROLE_ADMINISTRATOR = "ADMINISTRATOR"
ROLE_CONTENT_EDITOR = "CONTENT_EDITOR"
ROLE_REVIEWER = "REVIEWER"
ROLE_SUPPORT = "SUPPORT"
ROLE_CANDIDATE = "CANDIDATE"

SYSTEM_ROLES = [
    {
        "code": ROLE_ADMINISTRATOR,
        "name": "Administrator / Owner",
        "description": (
            "Platform administration, user and role management, operational "
            "configuration, and full platform access subject to security controls."
        ),
    },
    {
        "code": ROLE_CONTENT_EDITOR,
        "name": "Content Editor",
        "description": (
            "Future question creation, question editing, question tagging, "
            "and content preparation."
        ),
    },
    {
        "code": ROLE_REVIEWER,
        "name": "Reviewer",
        "description": (
            "Future content review, approval and rejection, with restricted "
            "administrative access."
        ),
    },
    {
        "code": ROLE_SUPPORT,
        "name": "Support",
        "description": (
            "Candidate account troubleshooting, payment/access visibility, and "
            "attempt troubleshooting. No access to confidential diagnostic configurations."
        ),
    },
    {
        "code": ROLE_CANDIDATE,
        "name": "Candidate",
        "description": (
            "Personal account, own profile, future assessment access, "
            "examination history, and reports."
        ),
    },
]

SYSTEM_PERMISSIONS = [
    ("users.view", "View user accounts", "users"),
    ("users.manage", "Manage user accounts and suspensions", "users"),
    ("roles.view", "View roles and permissions", "roles"),
    ("roles.manage", "Assign and revoke user roles", "roles"),
    ("config.manage", "Manage confidential platform and diagnostic configuration", "config"),
    ("questions.create", "Create draft questions", "content"),
    ("questions.edit", "Edit questions and metadata", "content"),
    ("questions.tag", "Manage tags on questions", "content"),
    ("questions.import_export", "Bulk import and export questions", "content"),
    ("questions.retire", "Retire/archive questions", "content"),
    ("content.review", "Review, approve, and reject content", "content"),
    ("taxonomy.manage", "Create and manage tag dimensions and values", "taxonomy"),
    ("taxonomy.view", "View taxonomy dimensions and values", "taxonomy"),
    ("assessments.manage", "Create, edit, and publish assessments", "assessments"),
    ("assessments.view", "View assessments and versions", "assessments"),
    ("candidates.view", "View candidate profiles for support", "candidates"),
    ("attempts.troubleshoot", "Troubleshoot candidate assessment attempts", "attempts"),
    ("payments.view", "View payment and entitlement status", "payments"),
    ("events.ingest", "Submit assessment telemetry events", "events"),
    ("events.view_own", "View own assessment telemetry events", "events"),
    ("events.view_all", "View assessment telemetry events across users", "events"),
    ("audit.view", "View immutable audit logs", "audit"),
]

ROLE_PERMISSION_MAP = {
    ROLE_ADMINISTRATOR: [code for code, _, _ in SYSTEM_PERMISSIONS],
    ROLE_CONTENT_EDITOR: [
        "questions.create",
        "questions.edit",
        "questions.tag",
        "questions.import_export",
        "taxonomy.view",
        "assessments.view",
        "events.ingest",
        "events.view_own",
    ],
    ROLE_REVIEWER: [
        "content.review",
        "taxonomy.view",
        "assessments.view",
        "events.ingest",
        "events.view_own",
    ],
    ROLE_SUPPORT: [
        "users.view",
        "candidates.view",
        "attempts.troubleshoot",
        "payments.view",
        "events.view_all",
        "events.view_own",
    ],
    ROLE_CANDIDATE: [
        "events.ingest",
        "events.view_own",
    ],
}
