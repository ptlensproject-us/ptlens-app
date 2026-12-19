from rest_framework import status
from rest_framework.response import Response
from rest_framework.views import exception_handler


def custom_exception_handler(exc, context):
    """Normalize DRF error responses into a consistent envelope."""
    response = exception_handler(exc, context)
    if response is None:
        return None

    error_code = getattr(exc, "default_code", "error")
    if isinstance(error_code, list):
        error_code = "error"

    detail = response.data
    if isinstance(detail, dict) and "detail" in detail and len(detail) == 1:
        message = str(detail["detail"])
        errors = {}
    elif isinstance(detail, dict):
        message = "Validation failed. Please review the highlighted fields."
        errors = detail
    elif isinstance(detail, list):
        message = str(detail[0]) if detail else "Request error."
        errors = {"non_field_errors": detail}
    else:
        message = str(detail)
        errors = {}

    if response.status_code == status.HTTP_401_UNAUTHORIZED:
        error_code = "authentication_failed"
    elif response.status_code == status.HTTP_403_FORBIDDEN:
        error_code = "permission_denied"
    elif response.status_code == status.HTTP_429_TOO_MANY_REQUESTS:
        error_code = "rate_limited"

    response.data = {
        "error": {
            "code": str(error_code),
            "message": message,
            "details": errors,
        }
    }
    return response
