from datetime import time, timedelta
from unittest.mock import patch

import pytest
from django.utils import timezone

from catalog.models import Branch, Product

from .models import Hours, Policy
from .pricing import is_open
from .test_checkout import post, submission

pytestmark = pytest.mark.django_db


def test_combo_and_promotion(client, cart):
    cart["items"] = [{"product": "duo", "quantity": 1, "options": ["combo-fries"]}]
    assert post(client, "checkout/quote", cart).status_code == 400
    cart["items"][0]["options"].append("combo-lemon")
    Policy.objects.update(discount=100, discount_from=1700, free_from=1700)
    snap = post(client, "checkout/quote", cart).json()["snapshot"]
    assert (snap["subtotal"], snap["discount"], snap["delivery"], snap["total"]) == (
        "1700.00",
        "100.00",
        "0.00",
        "1600.00",
    )


def test_untrusted_price_and_stale(client, cart):
    data = submission(client, cart)
    assert post(client, "orders", {**data, "total": 1}).status_code == 400
    assert post(client, "orders", {**data, "quote": "fake"}).status_code == 409
    with patch(
        "django.core.signing.time.time", return_value=timezone.now().timestamp() + 310
    ):
        assert post(client, "orders", data).status_code == 409
    Product.objects.filter(slug="double").update(available=False)
    assert post(client, "orders", data).status_code == 400


def test_cross_midnight(cart):
    branch = Branch.objects.get()
    now = timezone.localtime().replace(hour=23, minute=0, second=0, microsecond=0)
    Hours.objects.all().delete()
    Hours.objects.create(
        branch=branch, weekday=now.weekday(), start=time(23), end=time(2)
    )
    assert is_open(branch, now)
    assert is_open(branch, now + timedelta(hours=2))
    assert not is_open(branch, now + timedelta(hours=3))


def test_pickup_and_minimum(client, cart):
    cart.pop("zone")
    cart["method"] = "pickup"
    Policy.objects.update(minimum=3000)
    assert post(client, "checkout/quote", cart).status_code == 400
    Policy.objects.update(minimum=0)
    data = submission(client, cart)
    del data["contact"]["address"]
    assert post(client, "orders", data).json()["snapshot"]["delivery"] == "0.00"
