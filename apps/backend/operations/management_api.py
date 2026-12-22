from django.contrib.auth import get_user_model
from django.contrib.auth.password_validation import validate_password
from django.core.exceptions import ValidationError
from django.db import IntegrityError, transaction
from django.db.models.deletion import ProtectedError
from rest_framework import serializers as s
from rest_framework.exceptions import NotFound, PermissionDenied
from rest_framework.response import Response

from catalog.models import (
    Branch,
    Category,
    DeliveryZone,
    ModifierGroup,
    ModifierOption,
    Product,
)
from orders.inputs import Strict, parse
from orders.models import Closure, Hours, Policy, Variant
from orders.pricing import reject
from orders.service import Conflict

from .models import Audit, Membership
from .views import Staff
from .workflow import MANAGERS

LOCAL = {"zones": DeliveryZone, "hours": Hours, "closures": Closure, "policy": Policy}
SHARED = {
    "categories": Category,
    "products": Product,
    "groups": ModifierGroup,
    "options": ModifierOption,
    "variants": Variant,
}


PLACEHOLDER = "/food/placeholder.webp"


class RecordSerializer(s.ModelSerializer):
    image = s.RegexField(
        r"^/food/[a-zA-Z0-9_-]+\.webp$",
        max_length=100,
        required=False,
        allow_blank=True,
    )

    def get_fields(self):
        fields = super().get_fields()
        if self.Meta.model != Product:
            fields.pop("image", None)
        return fields

    def validate(self, data):
        if set(self.initial_data) - set(self.fields):
            reject("unexpected_fields")
        if self.Meta.model == Product and not data.get("image"):
            # Lets staff create a product first and upload its photo right after.
            if not self.instance or "image" in data:
                data["image"] = PLACEHOLDER
        if self.Meta.model == Policy and data.get("whatsapp"):
            number = data["whatsapp"]
            if (
                not number.isascii()
                or not number.isdigit()
                or len(number) < 8
                or number.startswith("0")
            ):
                reject("invalid_whatsapp")
        return data


def serializer_for(model):
    meta = type(
        "Meta",
        (),
        {"model": model, "exclude": ["branch"] if model in LOCAL.values() else []},
    )
    return type(model.__name__ + "Serializer", (RecordSerializer,), {"Meta": meta})


class Manage(Staff):
    roles = MANAGERS

    def records(self, resource):
        if resource in LOCAL:
            return LOCAL[resource].objects.filter(branch=self.branch)
        if resource not in SHARED:
            raise NotFound()
        if self.role != "owner" and Branch.objects.exclude(pk=self.branch.pk).exists():
            raise PermissionDenied()
        return SHARED[resource].objects.all()

    def get(self, request, branch, resource, pk=None):
        rows = self.records(resource)
        serializer = serializer_for(rows.model)
        if pk:
            row = rows.filter(pk=pk).first()
            if not row:
                raise NotFound()
            return Response(serializer(row).data)
        return Response(serializer(rows, many=True).data)

    def mutate(self, request, resource, pk=None):
        try:
            with transaction.atomic():
                # Serializes management edits with checkout price revalidation.
                list(Branch.objects.select_for_update().order_by("pk"))
                rows = self.records(resource)
                obj = rows.select_for_update().filter(pk=pk).first() if pk else None
                if pk and not obj:
                    raise NotFound()
                if resource == "policy" and request.method != "PATCH":
                    reject("policy_update_only")
                if request.method == "DELETE":
                    obj.delete()
                    result = None
                else:
                    serializer = serializer_for(rows.model)(
                        obj, data=request.data, partial=bool(pk)
                    )
                    serializer.is_valid(raise_exception=True)
                    obj = serializer.save(
                        **({"branch": self.branch} if resource in LOCAL else {})
                    )
                    pk = obj.pk
                    result = serializer.data
                Audit.objects.create(
                    actor=request.user,
                    branch=self.branch,
                    action=request.method + " " + resource,
                    target=str(pk),
                )
                return Response(
                    result,
                    status=204
                    if result is None
                    else 201
                    if request.method == "POST"
                    else 200,
                )
        except (IntegrityError, ProtectedError) as exc:
            raise Conflict({"code": "record_conflict"}) from exc

    def post(self, request, branch, resource, pk=None):
        if pk:
            raise NotFound()
        return self.mutate(request, resource)

    def patch(self, request, branch, resource, pk=None):
        if not pk:
            raise NotFound()
        return self.mutate(request, resource, pk)

    def delete(self, request, branch, resource, pk=None):
        return self.patch(request, branch, resource, pk)


class NewStaff(Strict):
    username = s.RegexField(r"^[a-zA-Z0-9_.-]{3,60}$")
    password = s.CharField(max_length=128, trim_whitespace=False, write_only=True)
    role = s.ChoiceField(choices=Membership._meta.get_field("role").choices)


class Team(Staff):
    roles = {"owner"}

    def get(self, request, branch, pk=None):
        return Response(
            list(
                Membership.objects.filter(branch=self.branch).values(
                    "id", "user__username", "role"
                )
            )
        )

    @transaction.atomic
    def post(self, request, branch, pk=None):
        if pk:
            raise NotFound()
        data = parse(NewStaff, request.data)
        user = get_user_model()(username=data["username"], is_staff=True)
        try:
            validate_password(data["password"], user)
            user.set_password(data["password"])
            user.save()
        except ValidationError:
            reject("weak_password")
        except IntegrityError as exc:
            raise Conflict({"code": "username_unavailable"}) from exc
        member = Membership.objects.create(
            user=user, branch=self.branch, role=data["role"]
        )
        Audit.objects.create(
            actor=request.user,
            branch=self.branch,
            action="staff.create",
            target=str(member.pk),
        )
        return Response({"id": member.pk}, status=201)

    @transaction.atomic
    def patch(self, request, branch, pk=None):
        member = (
            Membership.objects.select_for_update()
            .filter(branch=self.branch, pk=pk)
            .first()
        )
        if not member:
            raise NotFound()
        if member.user_id == request.user.pk:
            reject("self_change")
        if not isinstance(request.data, dict):
            reject("invalid_body")
        if request.method == "DELETE":
            user = member.user
            member.delete()
            if not Membership.objects.filter(user=user).exists():
                user.is_active = False
                user.save(update_fields=["is_active"])
        else:
            member.role = (
                NewStaff().fields["role"].run_validation(request.data.get("role"))
            )
            member.save()
        Audit.objects.create(
            actor=request.user,
            branch=self.branch,
            action="staff." + request.method,
            target=str(pk),
        )
        return Response(status=204)

    def delete(self, request, branch, pk=None):
        return self.patch(request, branch, pk)
