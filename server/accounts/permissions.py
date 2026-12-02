from rest_framework.permissions import BasePermission
from .models import Role


def get_user_role(user) -> str | None:
    """Return the clinic role for an authenticated user."""
    if not user or not user.is_authenticated:
        return None
    if user.is_superuser:
        return Role.ADMIN
    profile = getattr(user, 'profile', None)
    return profile.role if profile else None


class RoleBasedPermission(BasePermission):
    """
    Checks `allowed_roles` (or per-action `role_permissions` dict) on the view.
    Defaults to clinic staff (ADMIN, MEDECIN, SECRETAIRE) if unspecified.
    """

    default_roles = (Role.ADMIN, Role.MEDECIN, Role.SECRETAIRE)

    def has_permission(self, request, view) -> bool:
        role = get_user_role(request.user)
        if not role:
            return False

        role_map = getattr(view, 'role_permissions', None)
        action = getattr(view, 'action', None)
        if role_map and action in role_map:
            allowed = role_map[action]
        else:
            allowed = getattr(view, 'allowed_roles', self.default_roles)

        return role in allowed


class IsAdminRole(BasePermission):
    def has_permission(self, request, view) -> bool:
        return get_user_role(request.user) == Role.ADMIN


class IsMedicalStaff(BasePermission):
    def has_permission(self, request, view) -> bool:
        return get_user_role(request.user) in (Role.ADMIN, Role.MEDECIN)


class IsClinicStaff(BasePermission):
    def has_permission(self, request, view) -> bool:
        return get_user_role(request.user) in (Role.ADMIN, Role.MEDECIN, Role.SECRETAIRE)
