import csv
from datetime import timedelta

from django.core.paginator import Paginator
from django.db import transaction
from django.db.models import Count, Min, Q, Sum
from django.http import HttpResponse
from django.utils import timezone
from django.utils.decorators import method_decorator
from django.views.decorators.cache import never_cache
from rest_framework import serializers as s
from rest_framework.exceptions import NotFound, PermissionDenied
from rest_framework.response import Response
from rest_framework.views import APIView

from catalog.models import Product
from orders.inputs import StaffCart, StaffSubmission, Strict, parse
from orders.models import Order, Payment
from orders.pricing import is_open, price, reject
from orders.service import branch_for, key_for, public, sign, submit, token_for
from orders.views import GuestView, tracked

from .models import Audit, Membership
from .workflow import MANAGERS, ROLES, SALES, customer_cancel, execute


@method_decorator(never_cache, name="dispatch")
class Staff(APIView):
    roles = ROLES

    def check_permissions(self, request):
        super().check_permissions(request)
        member = (
            Membership.objects.select_related("branch")
            .filter(user=request.user, branch__slug=self.kwargs["branch"])
            .first()
        )
        if not member or member.role not in self.roles:
            raise PermissionDenied()
        self.branch, self.role = member.branch, member.role


class Filter(s.Serializer):
    status = s.CharField(max_length=24, required=False)
    payment = s.ChoiceField(choices=["DUE", "PAID", "VOID"], required=False)
    reference = s.CharField(max_length=40, required=False)
    q = s.CharField(max_length=80, required=False)
    method = s.ChoiceField(choices=["pickup", "delivery"], required=False)
    source = s.ChoiceField(
        choices=["web", "phone", "whatsapp", "counter"], required=False
    )
    start = s.DateField(required=False)
    end = s.DateField(required=False)
    page = s.IntegerField(min_value=1, default=1)


def filtered(view, request):
    f = parse(Filter, request.query_params)
    rows = (
        Order.objects.filter(branch=view.branch)
        .select_related("payment")
        .order_by("-created", "id")
    )
    if view.role == "driver":
        rows = rows.filter(method="delivery", status="OUT_FOR_DELIVERY")
    elif view.role == "kitchen":
        rows = rows.filter(status__in=["ACCEPTED", "PREPARING"])
    for field, lookup in [
        ("status", "status"),
        ("payment", "payment__status"),
        ("reference", "reference__icontains"),
        ("method", "method"),
        ("source", "source"),
        ("start", "created__date__gte"),
        ("end", "created__date__lte"),
    ]:
        if field in f:
            if field == "payment" and view.role not in SALES:
                raise PermissionDenied()
            rows = rows.filter(**{lookup: f[field]})
    if "q" in f:
        if view.role not in SALES:
            raise PermissionDenied()
        for word in f["q"].split():
            # Match 0555… and +213555… whichever way the customer typed the number.
            phone = word.removeprefix("+213").removeprefix("0") or word
            rows = rows.filter(
                Q(reference__icontains=word)
                | Q(contact__first__icontains=word)
                | Q(contact__last__icontains=word)
                | Q(contact__phone__icontains=phone)
            )
    return rows, f


class Inbox(Staff):
    def get(self, request, branch, pk=None):
        rows, f = filtered(self, request)
        if pk:
            order = rows.filter(pk=pk).first()
            if not order:
                raise NotFound()
            if self.role == "kitchen":
                return Response(
                    {
                        "status": order.status,
                        "ticket": order.receipts.get(kind="kitchen").snapshot,
                    }
                )
            if self.role == "driver":
                return Response(
                    {
                        "reference": order.reference,
                        "address": order.contact["address"],
                        "phone": order.contact["phone"],
                    }
                )
            return Response(
                {
                    **public(order),
                    "contact": order.contact,
                    "source": order.source,
                    "tickets": list(order.receipts.values_list("kind", flat=True)),
                    "attempts": list(
                        order.receipts.filter(attempts__isnull=False).values(
                            "kind",
                            "attempts__id",
                            "attempts__state",
                            "attempts__created",
                        )
                    ),
                }
            )
        fields = ["id", "reference", "created", "method", "status"]
        if self.role in SALES:
            fields.extend(["total", "payment__status", "source"])
        page = Paginator(rows.values(*fields), 40).get_page(f["page"])
        return Response({"count": page.paginator.count, "results": list(page)})

    def post(self, request, branch, pk=None):
        """Record an order taken by phone, on WhatsApp or at the counter."""
        if pk:
            raise NotFound()
        if self.role not in SALES:
            raise PermissionDenied()
        data = {**parse(StaffSubmission, request.data), "branch": self.branch.slug}
        with transaction.atomic():
            order, created = submit(data, key_for(request), request.user, staff=True)
            if created:
                Audit.objects.create(
                    actor=request.user,
                    branch=self.branch,
                    action="order.create",
                    target=str(order.pk),
                )
        return Response(
            {
                **public(order),
                "id": order.pk,
                "source": order.source,
                "token": token_for(order),
            },
            status=201 if created else 200,
        )


class StaffQuote(Staff):
    roles = SALES

    def post(self, request, branch):
        cart = {**parse(StaffCart, request.data), "branch": self.branch.slug}
        snapshot = price(cart, branch_for(self.branch.slug))
        return Response(
            {"snapshot": snapshot, "quote": sign(snapshot), "valid_seconds": 300}
        )


class Action(Strict):
    action = s.ChoiceField(
        choices=["accept", "transition", "payment", "print", "print-result"]
    )
    status = s.ChoiceField(
        choices=[
            "REJECTED",
            "CANCELLED",
            "PREPARING",
            "READY_FOR_PICKUP",
            "OUT_FOR_DELIVERY",
            "COMPLETED",
        ],
        required=False,
    )
    reason = s.CharField(max_length=240, required=False)
    kind = s.ChoiceField(choices=["customer", "kitchen", "final"], required=False)
    attempt = s.IntegerField(min_value=1, required=False)
    state = s.ChoiceField(choices=["unknown", "confirmed", "failed"], required=False)

    def validate(self, data):
        required = {
            "transition": {"status"},
            "print": {"kind"},
            "print-result": {"attempt", "state"},
        }.get(data["action"], set())
        if not required <= data.keys():
            reject("missing_action_fields")
        return data


class Actions(Staff):
    def post(self, request, branch, pk):
        return Response(
            execute(
                self.branch,
                self.role,
                request.user,
                pk,
                key_for(request),
                parse(Action, request.data),
            )
        )


class Ticket(Staff):
    roles = SALES

    def get(self, request, branch, pk, kind):
        order = Order.objects.filter(branch=self.branch, pk=pk).first()
        receipt = order.receipts.filter(kind=kind).first() if order else None
        if not receipt:
            raise NotFound()
        return Response(receipt.snapshot)


class GuestReceipt(GuestView):
    def get(self, request):
        order = tracked(request)
        receipt = order.receipts.filter(kind="final").first()
        if not receipt:
            raise NotFound()
        if request.query_params.get("download") == "text":
            from .receipt import download

            return download(receipt.snapshot)
        return Response(
            receipt.snapshot,
            headers={"Content-Disposition": "attachment; filename=receipt.json"},
        )


class GuestCancel(GuestView):
    def post(self, request):
        return Response(public(customer_cancel(tracked(request).pk)))


def money(rows, field="total"):
    return str(rows.aggregate(v=Sum(field))["v"] or "0.00")


def collected(branch, start, end):
    paid = Payment.objects.filter(
        order__branch=branch, status="PAID", received__date__range=(start, end)
    )
    return money(paid, "order__total")


class Overview(Staff):
    """Today's activity plus everything still open, whatever day it was ordered."""

    roles = SALES

    def get(self, request, branch):
        now = timezone.localtime()
        today = now.date()
        policy = branch_for(self.branch.slug).policy
        orders = Order.objects.filter(branch=self.branch)
        placed = orders.filter(created__date=today)
        waiting = orders.filter(status="PENDING")
        result = {
            "date": today,
            "open": is_open(policy.branch, now),
            "paused": policy.paused,
            "orders": placed.count(),
            "completed": placed.filter(status="COMPLETED").count(),
            "refused": placed.filter(status__in=["REJECTED", "CANCELLED"]).count(),
            "pending": waiting.count(),
            "oldest_pending": waiting.aggregate(v=Min("created"))["v"],
            "in_progress": orders.filter(
                status__in=[
                    "ACCEPTED",
                    "PREPARING",
                    "READY_FOR_PICKUP",
                    "OUT_FOR_DELIVERY",
                ]
            ).count(),
            "low_stock": list(
                Product.objects.filter(stock__lte=5)
                .order_by("stock", "pk")
                .values("slug", "fr", "ar", "stock")
            ),
        }
        if self.role in MANAGERS:
            result.update(
                completed_sales=money(placed.filter(status="COMPLETED")),
                cash_collected=collected(self.branch, today, today),
                cash_due=money(placed.filter(payment__status="DUE")),
            )
        return Response(result)


class Reports(Staff):
    roles = MANAGERS

    def get(self, request, branch):
        if set(request.query_params) - {"start", "end"}:
            reject("date_range_only")
        rows, f = filtered(self, request)
        end = f.get("end", timezone.localdate())
        start = f.get("start", end)
        if end < start or end - start > timedelta(days=366):
            reject("invalid_range")
        rows = rows.filter(created__date__range=(start, end)).order_by()
        completed = rows.filter(status="COMPLETED")
        ranking = {}
        for snapshot in completed.values_list("snapshot", flat=True).iterator():
            for item in snapshot["items"]:
                ranking[item["slug"]] = ranking.get(item["slug"], 0) + item["quantity"]
        return Response(
            {
                "start": start,
                "end": end,
                "orders": rows.count(),
                "statuses": list(rows.values("status").annotate(count=Count("pk"))),
                "methods": list(rows.values("method").annotate(count=Count("pk"))),
                "completed_sales": money(completed),
                "cash_collected": collected(self.branch, start, end),
                "cash_due": money(rows.filter(payment__status="DUE")),
                "top_products": sorted(ranking.items(), key=lambda x: -x[1])[:10],
            }
        )


class Export(Staff):
    roles = MANAGERS

    def get(self, request, branch):
        rows, _ = filtered(self, request)
        response = HttpResponse(
            content_type="text/csv",
            headers={"Content-Disposition": "attachment; filename=orders.csv"},
        )
        writer = csv.writer(response)
        writer.writerow(["reference", "created", "method", "status", "payment", "DZD"])
        writer.writerows(
            rows.values_list(
                "reference", "created", "method", "status", "payment__status", "total"
            ).iterator()
        )
        Audit.objects.create(
            actor=request.user, branch=self.branch, action="export", target="orders"
        )
        return response


class AuditLog(Staff):
    roles = {"owner"}

    def get(self, request, branch):
        return Response(
            list(
                Audit.objects.filter(branch=self.branch)
                .order_by("-created")
                .values("actor_id", "action", "target", "created", "result")[:200]
            )
        )
