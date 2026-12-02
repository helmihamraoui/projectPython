from .models import AuditLog


def get_client_ip(request) -> str | None:
    if request is None:
        return None
    forwarded = request.META.get('HTTP_X_FORWARDED_FOR')
    if forwarded:
        return forwarded.split(',')[0].strip()
    return request.META.get('REMOTE_ADDR')


def log_audit(
    request,
    action: str,
    resource_type: str,
    resource_id: str | int = '',
    details: dict | None = None,
    user=None,
) -> AuditLog:
    """Record a compliance audit event."""
    actor = user or (request.user if request and request.user.is_authenticated else None)
    return AuditLog.objects.create(
        user=actor,
        action=action,
        resource_type=resource_type,
        resource_id=str(resource_id) if resource_id != '' else '',
        ip_address=get_client_ip(request),
        details=details or {},
    )
