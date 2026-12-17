from django.conf import settings
from django.contrib.auth import authenticate, get_user_model, login, logout
from django.contrib.auth.password_validation import validate_password
from django.core.exceptions import ValidationError
from django.db import IntegrityError, transaction
from django.middleware.csrf import get_token
from rest_framework import serializers as s
from rest_framework.exceptions import NotFound, PermissionDenied
from rest_framework.response import Response

from catalog.models import Product
from catalog.views import LoginLimit

from .inputs import Strict, parse
from .models import Order, Profile
from .pricing import reject
from .service import public
from .views import GuestView


class Credentials(Strict):
    username = s.RegexField(r"^[a-zA-Z0-9_.-]{3,60}$")
    password = s.CharField(max_length=128, trim_whitespace=False)


class Details(Strict):
    first = s.CharField(max_length=80)
    last = s.CharField(max_length=80)
    phone = s.RegexField(r"^(?:0|\+213)[567][0-9]{8}$")
    addresses = s.ListField(child=s.CharField(max_length=300), max_length=8)
    favorites = s.ListField(child=s.SlugField(max_length=50), max_length=100)


class CustomerSession(GuestView):
    throttle_classes = [LoginLimit]

    def post(self, request, action):
        if not settings.CUSTOMER_ACCOUNTS:
            raise NotFound()
        if request.user.is_authenticated:
            reject("logout_first")
        data = parse(Credentials, request.data)
        if action == "register":
            user = get_user_model()(username=data["username"])
            try:
                validate_password(data["password"], user)
            except ValidationError:
                reject("weak_password")
            user.set_password(data["password"])
            try:
                with transaction.atomic():
                    user.save()
            except IntegrityError:
                reject("username_unavailable")
        elif action == "login":
            user = authenticate(request, **data)
            if not user or user.is_staff:
                raise PermissionDenied()
        elif action == "logout":
            raise NotFound()
        else:
            raise NotFound()
        login(request, user)
        return Response({"csrf": get_token(request)})

    def delete(self, request, action):
        if action != "logout":
            raise NotFound()
        logout(request)
        return Response({"csrf": get_token(request)})


class CustomerView(GuestView):
    def check_permissions(self, request):
        if (
            not settings.CUSTOMER_ACCOUNTS
            or not request.user.is_authenticated
            or request.user.is_staff
        ):
            raise PermissionDenied()


class Account(CustomerView):
    def get(self, request):
        u = request.user
        profile = Profile.objects.filter(user=u).first()
        return Response(
            {
                "username": u.username,
                "email": u.email,
                "first": u.first_name,
                "last": u.last_name,
                "phone": profile.phone if profile else "",
                "addresses": profile.addresses if profile else [],
                "favorites": list(profile.favorites.values_list("slug", flat=True))
                if profile
                else [],
            }
        )

    @transaction.atomic
    def put(self, request):
        data = parse(Details, request.data)
        u = request.user
        u.first_name, u.last_name = data["first"], data["last"]
        u.save(update_fields=["first_name", "last_name"])
        profile, _ = Profile.objects.update_or_create(
            user=u, defaults={"phone": data["phone"], "addresses": data["addresses"]}
        )
        items = Product.objects.filter(slug__in=data["favorites"])
        if items.count() != len(data["favorites"]):
            reject("invalid_favorites")
        profile.favorites.set(items)
        return self.get(request)


class History(CustomerView):
    def get(self, request, reference=None):
        rows = (
            Order.objects.filter(customer=request.user)
            .select_related("payment")
            .order_by("-created")
        )
        if reference:
            order = rows.filter(reference=reference).first()
            if not order:
                raise NotFound()
            result = public(order)
            result["receipt"] = (
                order.receipts.filter(kind="final")
                .values_list("snapshot", flat=True)
                .first()
            )
            result["repeat_cart"] = {
                "branch": order.branch.slug,
                "method": order.method,
                "language": order.snapshot["language"],
                **(
                    {"zone": order.snapshot["zone"]["slug"]}
                    if order.snapshot["zone"]
                    else {}
                ),
                "items": [
                    {
                        "product": line["slug"],
                        "quantity": line["quantity"],
                        "options": [o["slug"] for o in line["options"]],
                        **(
                            {"variant": line["variant"]["slug"]}
                            if line["variant"]
                            else {}
                        ),
                    }
                    for line in order.snapshot["items"]
                ],
            }
            return Response(result)
        return Response(
            list(rows.values("reference", "status", "total", "created", "method")[:100])
        )
