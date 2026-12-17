import uuid

from django.conf import settings
from django.db import models

from catalog.models import Branch
from orders.models import Order

USER = settings.AUTH_USER_MODEL


class Membership(models.Model):
    branch = models.ForeignKey(Branch, on_delete=models.CASCADE)
    user = models.ForeignKey(USER, on_delete=models.CASCADE)
    role = models.CharField(
        max_length=12,
        choices=[(x, x) for x in ["owner", "manager", "cashier", "kitchen", "driver"]],
    )

    class Meta:
        constraints = [
            models.UniqueConstraint(
                fields=["branch", "user"], name="one_role_per_branch"
            )
        ]


class Audit(models.Model):
    actor = models.ForeignKey(USER, on_delete=models.PROTECT)
    branch = models.ForeignKey(Branch, on_delete=models.PROTECT)
    created = models.DateTimeField(auto_now_add=True)
    action = models.CharField(max_length=80)
    target = models.CharField(max_length=100)
    fingerprint = models.CharField(max_length=64, blank=True)
    key = models.CharField(max_length=64, null=True, unique=True)
    result = models.JSONField(default=dict)


class Receipt(models.Model):
    order = models.ForeignKey(Order, on_delete=models.PROTECT, related_name="receipts")
    kind = models.CharField(max_length=16)
    snapshot = models.JSONField()
    created = models.DateTimeField(auto_now_add=True)

    class Meta:
        constraints = [
            models.UniqueConstraint(
                fields=["order", "kind"], name="one_receipt_per_kind"
            )
        ]


class PrintAttempt(models.Model):
    receipt = models.ForeignKey(
        Receipt, on_delete=models.PROTECT, related_name="attempts"
    )
    actor = models.ForeignKey(USER, on_delete=models.PROTECT)
    created = models.DateTimeField(auto_now_add=True)
    updated = models.DateTimeField(auto_now=True)
    state = models.CharField(max_length=16, default="attempted")
    width = models.PositiveSmallIntegerField()
    copy = models.BooleanField(default=False)


class Photo(models.Model):
    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    product = models.OneToOneField(
        "catalog.Product", on_delete=models.CASCADE, related_name="photo"
    )
    file = models.FileField(upload_to="food")

    @property
    def url(self):
        return f"/api/v1/media/{self.pk}"
