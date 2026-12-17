import uuid
from concurrent.futures import ThreadPoolExecutor

import pytest
from django.contrib.auth.models import User
from django.core.management import call_command
from django.db import connections
from django.test import Client
from django.utils import timezone

from catalog.models import ModifierOption, Product

from .models import Closure, Order, Policy
from .service import submit

pytestmark = pytest.mark.django_db
ROOT = "/api/v1/"


@pytest.fixture
def cart():
    call_command("seed_demo")
    return {
        "branch": "centre",
        "method": "delivery",
        "zone": "west",
        "items": [
            {
                "product": "double",
                "quantity": 2,
                "options": ["regular", "cheese", "pickles"],
            }
        ],
    }


def post(client, path, data, key=None):
    return client.post(
        ROOT + path,
        data,
        content_type="application/json",
        HTTP_IDEMPOTENCY_KEY=key or str(uuid.uuid4()),
    )


def submission(client, cart):
    quote = post(client, "checkout/quote", cart)
    assert quote.status_code == 200, quote.content
    return {
        **cart,
        "quote": quote.json()["quote"],
        "contact": {
            "first": "Demo",
            "last": "Test",
            "phone": "0555555555",
            "address": "Test address",
        },
    }


def test_order_retry_tracking(client, cart):
    data = submission(client, cart)
    key = str(uuid.uuid4())
    response = post(client, "orders", data, key)
    assert response.status_code == 201, response.content
    result = response.json()
    assert result["snapshot"]["total"] == "2050.00"
    assert result["status"] == "PENDING" and result["payment_status"] == "DUE"
    assert post(client, "orders", data, key).json() == result
    assert Order.objects.count() == 1
    data["contact"]["first"] = "Different"
    assert post(client, "orders", data, key).status_code == 409
    url = ROOT + "tracking"
    assert client.get(url, HTTP_X_ORDER_TOKEN=result["reference"]).status_code == 404
    tracked = client.get(url, HTTP_X_ORDER_TOKEN=result["token"])
    assert tracked.status_code == 200 and b"0555555555" not in tracked.content
    Order.objects.update(expires=timezone.now())
    assert client.get(url, HTTP_X_ORDER_TOKEN=result["token"]).status_code == 404


@pytest.mark.parametrize(
    "options", [[], ["regular", "large"], ["regular", "regular"], ["regular", "fake"]]
)
def test_choices(client, cart, options):
    cart["items"][0]["options"] = options
    assert post(client, "checkout/quote", cart).status_code == 400


def test_quote_drift(client, cart):
    data = submission(client, cart)
    Product.objects.filter(slug="double").update(price=900)
    assert post(client, "orders", data).status_code == 409
    ModifierOption.objects.filter(slug="cheese").update(available=False)
    assert post(client, "checkout/quote", cart).status_code == 400
    assert not Order.objects.exists()


def test_policies(client, cart):
    cart["zone"] = "unknown"
    assert post(client, "checkout/quote", cart).status_code == 400
    cart["zone"] = "centre"
    assert post(client, "checkout/quote", cart).json()["snapshot"]["delivery"] == "0.00"
    data = submission(client, cart)
    del data["contact"]["address"]
    assert post(client, "orders", data).status_code == 400
    cart.pop("zone")
    cart["method"] = "pickup"
    cart["items"] = [{"product": "tenders", "quantity": 1, "variant": "six"}]
    assert post(client, "checkout/quote", cart).json()["snapshot"]["total"] == "950.00"
    Policy.objects.update(paused=True)
    assert post(client, "checkout/quote", cart).status_code == 400
    Policy.objects.update(paused=False)
    Closure.objects.create(
        branch=Policy.objects.get().branch, date=timezone.localdate()
    )
    assert post(client, "checkout/quote", cart).status_code == 400


def test_account_isolation(client, cart):
    assert (
        post(
            client,
            "account/register",
            {"username": "tester", "password": uuid.uuid4().hex},
        ).status_code
        == 200
    )
    result = post(client, "orders", submission(client, cart)).json()
    url = ROOT + "account/orders/" + result["reference"]
    assert client.get(url).json()["repeat_cart"]["items"] == cart["items"]
    client.force_login(User.objects.create_user(username="other"))
    assert client.get(url).status_code == 404
    assert client.get(ROOT + "account/orders").json() == []


def test_csrf_and_channel(client, cart):
    assert (
        post(Client(enforce_csrf_checks=True), "checkout/quote", cart).status_code
        == 403
    )
    data = submission(client, cart)
    Policy.objects.update(checkout=False, whatsapp="213555555555")
    assert post(client, "orders", data).status_code == 400
    preview = post(client, "whatsapp", cart).json()
    assert "2050.00" in preview["preview"] and not Order.objects.exists()


@pytest.mark.django_db(transaction=True)
def test_concurrent_submit(client, cart):
    from .inputs import Submission, parse

    data = parse(Submission, submission(client, cart))
    from django.contrib.auth.models import AnonymousUser

    def run(_):
        try:
            return submit(data, "a" * 64, AnonymousUser())[1]
        finally:
            connections.close_all()

    with ThreadPoolExecutor(max_workers=2) as pool:
        assert sorted(pool.map(run, range(2))) == [False, True]
    assert Order.objects.count() == 1
