from django.conf import settings
from django.contrib.auth import get_user_model
from django.contrib.auth.password_validation import validate_password
from django.contrib.auth.tokens import default_token_generator as tokens
from django.core import signing
from django.core.exceptions import ValidationError
from django.core.mail import send_mail
from django.db import transaction
from rest_framework import serializers as s
from rest_framework.exceptions import NotFound
from rest_framework.response import Response

from catalog.views import LoginLimit

from .inputs import Strict, parse
from .pricing import reject
from .views import GuestView


class Mailbox(Strict):
    email = s.EmailField(max_length=254)


class RecoveryRequest(Strict):
    username = s.CharField(max_length=60)


class Proof(Strict):
    code = s.CharField(max_length=1024)
    password = s.CharField(max_length=128, trim_whitespace=False, required=False)


class Recovery(GuestView):
    throttle_classes = [LoginLimit]

    @transaction.atomic
    def post(self, request, step):
        if not settings.MAIL_ENABLED or not settings.CUSTOMER_ACCOUNTS:
            raise NotFound()
        users = get_user_model().objects.filter(is_staff=False, is_active=True)
        if step in ("verify", "reset"):
            if step == "verify":
                if not request.user.is_authenticated or request.user.is_staff:
                    reject("customer_required")
                email = parse(Mailbox, request.data)["email"]
                user = request.user
            else:
                username = parse(RecoveryRequest, request.data)["username"]
                user = users.filter(username=username).first()
                email = user.email if user else ""
            if email:
                payload = [user.pk, email, tokens.make_token(user)]
                code = signing.dumps(payload, salt="customer." + step)
                try:
                    send_mail(
                        "Verification · " + step,
                        code,
                        settings.DEFAULT_FROM_EMAIL,
                        [email],
                    )
                except (OSError, ValueError):
                    pass
            return Response(status=202)
        if step not in ("confirm-verify", "confirm-reset"):
            raise NotFound()
        data = parse(Proof, request.data)
        try:
            pk, email, token = signing.loads(
                data["code"],
                salt="customer." + step.removeprefix("confirm-"),
                max_age=900,
            )
        except signing.BadSignature:
            reject("invalid_code")
        user = users.select_for_update().filter(pk=pk).first()
        if not user or not tokens.check_token(user, token):
            reject("invalid_code")
        if step == "confirm-verify":
            if request.user.pk != user.pk:
                reject("invalid_code")
            user.email = email
            user.save(update_fields=["email"])
        else:
            if not data.get("password"):
                reject("password_required")
            try:
                validate_password(data["password"], user)
            except ValidationError:
                reject("weak_password")
            user.set_password(data["password"])
            user.save(update_fields=["password"])
        return Response(status=204)
