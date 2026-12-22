import hmac
import secrets
import uuid
from datetime import timedelta

from django.conf import settings
from django.core import signing
from django.db import connection, transaction
from django.utils import timezone
from rest_framework.exceptions import APIException, NotFound

from catalog.models import Branch

from .models import Event, Order, Outbox, Payment
from .pricing import digest, price, reject
from .stock import reserve


class Conflict(APIException):
    status_code = 409


def branch_for(slug, lock=False):
    branches = Branch.objects.select_related("policy").filter(policy__isnull=False)
    if lock:
        branches = branches.select_for_update()
    try:
        return branches.get(slug=slug)
    except Branch.DoesNotExist as exc:
        raise NotFound() from exc


def key_for(request):
    try:
        key = uuid.UUID(request.headers.get("Idempotency-Key", ""))
        if key.version != 4:
            raise ValueError
    except ValueError:
        reject("uuid4_key_required")
    return digest(str(key))


def sign(snapshot):
    return signing.TimestampSigner(salt="order-quote").sign(digest(snapshot))


def token_for(order):
    return hmac.digest(
        settings.SECRET_KEY.encode(), b"tracking:" + order.pk.bytes, "sha256"
    ).hex()


def public(order):
    return {
        "reference": order.reference,
        "created": order.created,
        "status": order.status,
        "payment_status": order.payment.status,
        "snapshot": order.snapshot,
        "can_cancel": order.status == "PENDING" and order.branch.policy.customer_cancel,
        "history": list(order.events.order_by("created").values("status", "created")),
    }


def enqueue(order, kind):
    if order.contact.get("email") and order.branch.policy.emails:
        Outbox.objects.get_or_create(
            order=order, kind=kind, defaults={"next_try": timezone.now()}
        )


@transaction.atomic
def submit(data, key, user, staff=False):
    customer = (
        user
        if settings.CUSTOMER_ACCOUNTS and user.is_authenticated and not user.is_staff
        else None
    )
    actor = user if staff else customer
    fingerprint = digest([actor.pk if actor else None, data])
    # Serialize identical retries even before the order row exists.
    with connection.cursor() as cursor:
        cursor.execute("SELECT pg_advisory_xact_lock(%s)", [int(key[:15], 16)])
    order = Order.objects.filter(request_key=key).first()
    if order:
        if order.fingerprint != fingerprint:
            raise Conflict({"code": "key_reused"})
        return order, False
    branch = branch_for(data["branch"], lock=True)
    if not staff and not branch.policy.checkout:
        reject("checkout_disabled")
    contact = data["contact"]
    if data["method"] == "delivery" and not contact.get("address"):
        reject("address_required")
    if data["method"] == "delivery" and not contact.get("phone"):
        reject("phone_required")
    if not staff and contact.get("notes") and not branch.policy.instructions:
        reject("notes_disabled")
    snapshot = price(data, branch)
    try:
        expected = signing.TimestampSigner(salt="order-quote").unsign(
            data["quote"], max_age=300
        )
    except signing.BadSignature as exc:
        raise Conflict({"code": "expired_or_invalid_quote"}) from exc
    if not expected.isascii() or not hmac.compare_digest(expected, digest(snapshot)):
        raise Conflict({"code": "quote_changed"})
    reference = timezone.localdate().strftime("%Y%m%d-") + secrets.token_hex(6).upper()
    order = Order(
        branch=branch,
        customer=customer,
        reference=reference,
        method=data["method"],
        contact=contact,
        snapshot=snapshot,
        total=snapshot["total"],
        request_key=key,
        fingerprint=fingerprint,
        source=data.get("source", "web"),
        reserved=reserve(data["items"]),
        expires=timezone.now() + timedelta(days=30),
    )
    order.tracking_hash = digest(token_for(order))
    order.save(force_insert=True)
    Payment.objects.create(order=order)
    Event.objects.create(order=order, status=order.status, actor=actor)
    enqueue(order, "confirmation")
    return order, True
