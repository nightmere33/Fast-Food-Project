from django.db import connection, transaction
from django.utils import timezone
from rest_framework.exceptions import NotFound, PermissionDenied

from orders.models import Event, Order
from orders.pricing import digest, reject
from orders.service import Conflict, enqueue
from orders.stock import release

from .models import Audit, PrintAttempt, Receipt

MANAGERS = {"owner", "manager"}
SALES = MANAGERS | {"cashier"}
ROLES = SALES | {"driver", "kitchen"}


def ticket(order, kind):
    now = timezone.localtime()
    snapshot = order.snapshot
    common = {
        "reference": order.reference,
        "issued": now.isoformat(),
        "created": order.created.isoformat(),
        "branch": snapshot["branch"],
        "method": order.method,
        "kind": kind,
    }
    if kind == "kitchen":
        lines = []
        for line in snapshot["items"]:
            choices = ([line["variant"]] if line["variant"] else []) + line["options"]
            lines.append(
                {
                    "fr": line["fr"],
                    "ar": line["ar"],
                    "quantity": line["quantity"],
                    "choices": [{"fr": x["fr"], "ar": x["ar"]} for x in choices],
                }
            )
        common.update(items=lines, notes=order.contact.get("notes", ""))
    else:
        common.update(snapshot=snapshot, payment_status=order.payment.status)
    return Receipt.objects.create(order=order, kind=kind, snapshot=common)


def void(order):
    if order.payment.status != "DUE":
        raise Conflict({"code": "already_settled"})
    order.payment.status = "VOID"
    order.payment.save(update_fields=["status"])
    release(order)


def record(order, target, reason, actor):
    order.status = target
    order.save(update_fields=["status"])
    Event.objects.create(order=order, status=target, actor=actor, reason=reason)


@transaction.atomic
def customer_cancel(pk):
    """Cancel for the holder of the tracking link, while nobody has accepted yet."""
    order = (
        Order.objects.select_for_update(of=("self",))
        .select_related("payment", "branch__policy", "customer")
        .get(pk=pk)
    )
    if order.status == "CANCELLED":
        return order
    if not order.branch.policy.customer_cancel:
        raise PermissionDenied({"code": "cancel_disabled"})
    if order.status != "PENDING":
        raise Conflict({"code": "contact_restaurant"})
    void(order)
    record(order, "CANCELLED", "customer", order.customer)
    return order


def transition(order, target, reason, actor, role):
    current = order.status
    ready = "READY_FOR_PICKUP" if order.method == "pickup" else "OUT_FOR_DELIVERY"
    allowed = {
        "PENDING": {"ACCEPTED": SALES, "REJECTED": SALES, "CANCELLED": SALES},
        "ACCEPTED": {"PREPARING": SALES | {"kitchen"}, "CANCELLED": MANAGERS},
        "PREPARING": {ready: SALES | {"kitchen"}},
        ready: {
            "COMPLETED": SALES | ({"driver"} if ready == "OUT_FOR_DELIVERY" else set())
        },
    }
    roles = allowed.get(current, {}).get(target)
    if not roles:
        raise Conflict({"code": "invalid_transition"})
    if role not in roles:
        raise PermissionDenied()
    if target in ("REJECTED", "CANCELLED"):
        if not reason:
            reject("reason_required")
        void(order)
    record(order, target, reason, actor)
    if target == "ACCEPTED":
        ticket(order, "kitchen")
        ticket(order, "customer")


def pay(order, actor):
    payment = order.payment
    if payment.status != "DUE" or order.status in ("PENDING", "REJECTED", "CANCELLED"):
        raise Conflict({"code": "not_payable"})
    payment.status = "PAID"
    payment.received = timezone.now()
    payment.actor = actor
    payment.save()
    ticket(order, "final")
    enqueue(order, "receipt")


def print_action(order, data, actor):
    if data["action"] == "print":
        receipt = order.receipts.filter(kind=data["kind"]).first()
        if not receipt or order.status in ("CANCELLED", "REJECTED"):
            raise Conflict({"code": "no_ticket"})
        attempt = PrintAttempt.objects.create(
            receipt=receipt,
            actor=actor,
            width=order.branch.policy.receipt_width,
            copy=receipt.attempts.exists(),
        )
    else:
        attempt = PrintAttempt.objects.filter(
            pk=data["attempt"], receipt__order=order, actor=actor
        ).first()
        if not attempt:
            raise NotFound()
        if attempt.state not in ("attempted", "unknown"):
            raise Conflict({"code": "print_closed"})
        attempt.state = data["state"]
        attempt.save()
    return {
        "attempt": attempt.pk,
        "copy": attempt.copy,
        "width": attempt.width,
        "state": attempt.state,
        "kind": attempt.receipt.kind,
    }


@transaction.atomic
def execute(branch, role, actor, pk, key, data):
    action = data["action"]
    if role not in SALES and action != "transition":
        raise PermissionDenied()
    order = (
        Order.objects.select_for_update(of=("self",))
        .select_related("payment", "branch__policy")
        .filter(branch=branch, pk=pk)
        .first()
    )
    if not order:
        raise NotFound()
    fingerprint = digest([str(pk), actor.pk, data])
    with connection.cursor() as cursor:
        cursor.execute("SELECT pg_advisory_xact_lock(%s)", [int(digest(key)[:15], 16)])
    previous = Audit.objects.filter(key=key).first()
    if previous:
        if previous.fingerprint != fingerprint:
            raise Conflict({"code": "key_reused"})
        return previous.result
    result = {}
    if action == "accept":
        transition(order, "ACCEPTED", "", actor, role)
    elif action == "transition":
        transition(order, data["status"], data.get("reason", ""), actor, role)
    elif action == "payment":
        pay(order, actor)
    else:
        result = print_action(order, data, actor)
    result.update(status=order.status, payment_status=order.payment.status)
    Audit.objects.create(
        actor=actor,
        branch=branch,
        target=str(pk),
        action=action,
        key=key,
        fingerprint=fingerprint,
        result=result,
    )
    return result
