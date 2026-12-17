import csv
from datetime import timedelta

from django.core.paginator import Paginator
from django.db.models import Count, Sum
from django.http import HttpResponse
from django.utils import timezone
from django.utils.decorators import method_decorator
from django.views.decorators.cache import never_cache
from rest_framework import serializers as s
from rest_framework.exceptions import NotFound, PermissionDenied
from rest_framework.response import Response
from rest_framework.views import APIView

from orders.inputs import Strict, parse
from orders.models import Order, Payment
from orders.pricing import reject
from orders.service import key_for, public
from orders.views import GuestView, tracked

from .models import Audit, Membership
from .workflow import MANAGERS, ROLES, SALES, execute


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
        ("start", "created__date__gte"),
        ("end", "created__date__lte"),
    ]:
        if field in f:
            if field == "payment" and view.role not in SALES:
                raise PermissionDenied()
            rows = rows.filter(**{lookup: f[field]})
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
        paid = Payment.objects.filter(
            order__branch=self.branch, status="PAID", received__date__range=(start, end)
        )
        return Response(
            {
                "start": start,
                "end": end,
                "orders": rows.count(),
                "statuses": list(rows.values("status").annotate(count=Count("pk"))),
                "methods": list(rows.values("method").annotate(count=Count("pk"))),
                "completed_sales": str(
                    completed.aggregate(v=Sum("total"))["v"] or "0.00"
                ),
                "cash_collected": str(
                    paid.aggregate(v=Sum("order__total"))["v"] or "0.00"
                ),
                "cash_due": str(
                    rows.filter(payment__status="DUE").aggregate(v=Sum("total"))["v"]
                    or "0.00"
                ),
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
