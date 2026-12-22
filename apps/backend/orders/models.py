import uuid

from django.conf import settings
from django.db import models
from django.db.models import Q

from catalog.models import Branch, Named, Product

USER = settings.AUTH_USER_MODEL


class Policy(models.Model):
    branch = models.OneToOneField(
        Branch, on_delete=models.CASCADE, related_name="policy"
    )
    paused = models.BooleanField(default=False)
    pickup = models.BooleanField(default=True)
    delivery = models.BooleanField(default=True)
    checkout = models.BooleanField(default=True)
    instructions = models.BooleanField(default=True)
    whatsapp = models.CharField(max_length=15, blank=True)
    minimum = models.DecimalField(max_digits=10, decimal_places=2, default=0)
    free_from = models.DecimalField(
        max_digits=10, decimal_places=2, null=True, blank=True
    )
    pickup_note = models.CharField(max_length=240, blank=True)
    receipt_width = models.PositiveSmallIntegerField(
        choices=[(58, "58"), (80, "80")], default=80
    )
    emails = models.BooleanField(default=False)
    discount = models.DecimalField(max_digits=10, decimal_places=2, default=0)
    discount_from = models.DecimalField(max_digits=10, decimal_places=2, default=0)
    restaurant_name = models.CharField(max_length=100, default="Restaurant")
    contact_number = models.CharField(max_length=32, blank=True)
    customer_cancel = models.BooleanField(default=False)

    class Meta:
        constraints = [
            models.CheckConstraint(
                condition=Q(
                    minimum__gte=0,
                    free_from__gte=0,
                    discount__gte=0,
                    discount_from__gte=0,
                ),
                name="valid_thresholds",
            )
        ]


class Hours(models.Model):
    branch = models.ForeignKey(Branch, on_delete=models.CASCADE, related_name="hours")
    weekday = models.PositiveSmallIntegerField()
    start = models.TimeField()
    end = models.TimeField()

    class Meta:
        constraints = [
            models.CheckConstraint(condition=Q(weekday__lte=6), name="valid_weekday")
        ]


class Closure(models.Model):
    branch = models.ForeignKey(
        Branch, on_delete=models.CASCADE, related_name="closures"
    )
    date = models.DateField()

    class Meta:
        constraints = [
            models.UniqueConstraint(fields=["branch", "date"], name="unique_closure")
        ]


class Variant(Named):
    product = models.ForeignKey(
        Product, on_delete=models.CASCADE, related_name="variants"
    )
    extra = models.DecimalField(max_digits=10, decimal_places=2)
    available = models.BooleanField(default=True)

    class Meta:
        constraints = [
            models.CheckConstraint(
                condition=Q(extra__gte=0), name="variant_nonnegative"
            )
        ]


class Profile(models.Model):
    user = models.OneToOneField(USER, on_delete=models.CASCADE)
    phone = models.CharField(max_length=16, blank=True)
    addresses = models.JSONField(default=list)
    favorites = models.ManyToManyField(Product, blank=True)


class Order(models.Model):
    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    branch = models.ForeignKey(Branch, on_delete=models.PROTECT)
    customer = models.ForeignKey(USER, on_delete=models.SET_NULL, null=True)
    reference = models.CharField(max_length=40, unique=True)
    created = models.DateTimeField(auto_now_add=True)
    method = models.CharField(max_length=12)
    source = models.CharField(max_length=12, default="web")
    contact = models.JSONField()
    snapshot = models.JSONField()
    total = models.DecimalField(max_digits=14, decimal_places=2)
    status = models.CharField(max_length=24, default="PENDING")
    tracking_hash = models.CharField(max_length=64, unique=True)
    expires = models.DateTimeField()
    request_key = models.CharField(max_length=64, unique=True)
    fingerprint = models.CharField(max_length=64)
    # Limited portions taken by this order, by product id, returned if it is cancelled.
    reserved = models.JSONField(default=dict)

    class Meta:
        indexes = [models.Index(fields=["branch", "status", "-created"])]
        constraints = [
            models.CheckConstraint(condition=Q(total__gte=0), name="order_nonnegative"),
            models.CheckConstraint(
                condition=Q(method__in=["pickup", "delivery"]), name="valid_method"
            ),
            models.CheckConstraint(
                condition=Q(
                    status__in=[
                        "PENDING",
                        "ACCEPTED",
                        "REJECTED",
                        "CANCELLED",
                        "PREPARING",
                        "READY_FOR_PICKUP",
                        "OUT_FOR_DELIVERY",
                        "COMPLETED",
                    ]
                ),
                name="valid_state",
            ),
        ]


class Event(models.Model):
    order = models.ForeignKey(Order, on_delete=models.CASCADE, related_name="events")
    status = models.CharField(max_length=24)
    created = models.DateTimeField(auto_now_add=True)
    actor = models.ForeignKey(USER, on_delete=models.SET_NULL, null=True)
    reason = models.CharField(max_length=240, blank=True)

    class Meta:
        constraints = [
            models.UniqueConstraint(
                fields=["order", "status"], name="one_transition_per_state"
            )
        ]


class Payment(models.Model):
    order = models.OneToOneField(
        Order, on_delete=models.PROTECT, related_name="payment"
    )
    method = models.CharField(max_length=12, default="cash")
    status = models.CharField(max_length=12, default="DUE")
    received = models.DateTimeField(null=True)
    actor = models.ForeignKey(USER, on_delete=models.PROTECT, null=True)


class Outbox(models.Model):
    order = models.ForeignKey(Order, on_delete=models.CASCADE)
    kind = models.CharField(max_length=24)
    attempts = models.PositiveSmallIntegerField(default=0)
    next_try = models.DateTimeField()
    sent = models.DateTimeField(null=True)

    class Meta:
        constraints = [
            models.UniqueConstraint(fields=["order", "kind"], name="one_email_per_kind")
        ]
