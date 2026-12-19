from rest_framework.throttling import AnonRateThrottle, UserRateThrottle


class LoginRateThrottle(AnonRateThrottle):
    scope = "auth_login"


class RegisterRateThrottle(AnonRateThrottle):
    scope = "auth_register"


class PasswordActionRateThrottle(AnonRateThrottle):
    scope = "auth_password"


class VerificationRateThrottle(UserRateThrottle):
    scope = "auth_verify"
