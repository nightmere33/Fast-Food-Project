import uuid
from concurrent.futures import ThreadPoolExecutor

import pytest
from django.contrib.auth.models import AnonymousUser, User
from django.db import connections
from django.test import Client
from rest_framework.exceptions import ValidationError

from catalog.models import Product
from orders.inputs import Submission, parse
from orders.models import Order, Policy
from orders.service import submit
from orders.test_checkout import post, submission

from .models import Audit, Membership
from .test_workflow import API, act, sale  # noqa: F401

pytestmark = pytest.mark.django_db
DESK = "admin/centre/"


def stock():
    return Product.objects.get(slug="double").stock


def limit(quantity):
    Product.objects.filter(slug="double").update(stock=quantity)


def manual(client, cart, **contact):
    body = {k: v for k, v in cart.items() if k != "branch"}
    quote = post(client, DESK + "quote", body)
    assert quote.status_code == 200, quote.content
    return {
        **body,
        "quote": quote.json()["quote"],
        "source": "phone",
        "contact": {"first": "Amine", **contact},
    }


def test_stock_is_taken_and_returned(client, sale, cart):  # noqa: F811
    limit(3)
    first = post(client, "orders", submission(client, cart))
    assert first.status_code == 201 and stock() == 1
    refused = post(client, "checkout/quote", cart)
    assert refused.status_code == 400 and refused.json()["code"] == "out_of_stock"
    order = Order.objects.get(reference=first.json()["reference"])
    act(client, order, "transition", status="REJECTED", reason="closed")
    assert stock() == 3
    limit(0)
    row = client.get("/api/v1/catalog").json()["categories"][0]["products"][0]
    assert row["slug"] == "double" and row["available"] is False


def test_stock_counts_all_lines_of_a_product(client, cart):
    limit(3)
    cart["items"].append(dict(cart["items"][0]))
    assert post(client, "checkout/quote", cart).json()["code"] == "out_of_stock"


def test_untracked_order_does_not_invent_stock(client, sale):  # noqa: F811
    order, _, _ = sale
    limit(5)
    act(client, order, "transition", status="REJECTED", reason="closed")
    assert stock() == 5


@pytest.mark.django_db(transaction=True)
def test_last_portions_sell_once(client, cart):
    limit(2)
    data = parse(Submission, submission(client, cart))

    def run(key):
        try:
            submit(data, key * 64, AnonymousUser())
            return True
        except ValidationError:
            return False
        finally:
            connections.close_all()

    with ThreadPoolExecutor(max_workers=2) as pool:
        assert sorted(pool.map(run, "ab")) == [False, True]
    assert stock() == 0 and Order.objects.count() == 1


def test_customer_cancel(client, cart):
    limit(4)
    guest = Client()

    def cancel(token):
        return guest.post("/api/v1/tracking/cancel", HTTP_X_ORDER_TOKEN=token)

    created = post(guest, "orders", submission(guest, cart)).json()
    assert created["can_cancel"] is False
    assert cancel(created["token"]).json()["code"] == "cancel_disabled"
    Policy.objects.update(customer_cancel=True)
    assert cancel("wrong").status_code == 404
    assert stock() == 2
    for _ in range(2):
        done = cancel(created["token"])
        assert done.status_code == 200 and done.json()["status"] == "CANCELLED"
    assert done.json()["payment_status"] == "VOID" and stock() == 4
    second = post(guest, "orders", submission(guest, cart)).json()
    Order.objects.filter(reference=second["reference"]).update(status="ACCEPTED")
    assert cancel(second["token"]).status_code == 409
    strict = Client(enforce_csrf_checks=True)
    assert (
        strict.post(
            "/api/v1/tracking/cancel", HTTP_X_ORDER_TOKEN=second["token"]
        ).status_code
        == 403
    )


def test_staff_records_phone_order(client, sale, cart):  # noqa: F811
    Policy.objects.update(checkout=False)
    data = manual(client, cart, phone="0661234567", address="Rue 1")
    key = str(uuid.uuid4())
    created = post(client, DESK + "orders", data, key)
    assert created.status_code == 201, created.content
    assert created.json()["source"] == "phone"
    assert post(client, DESK + "orders", data, key).status_code == 200
    changed = {**data, "source": "whatsapp"}
    assert post(client, DESK + "orders", changed, key).status_code == 409
    order = Order.objects.get(pk=created.json()["id"])
    assert order.customer is None and order.events.get().actor is not None
    assert Audit.objects.filter(action="order.create").count() == 1
    del data["contact"]["phone"]
    assert post(client, DESK + "orders", data).json()["code"] == "phone_required"
    assert act(client, order, "accept").status_code == 200


def test_counter_order_needs_only_a_name(client, sale, cart):  # noqa: F811
    cart.pop("zone")
    cart["method"] = "pickup"
    data = {**manual(client, cart), "source": "counter"}
    assert post(client, DESK + "orders", data).status_code == 201
    assert post(client, DESK + "orders", {**data, "total": 1}).status_code == 400
    for role in ("kitchen", "driver"):
        Membership.objects.update(role=role)
        assert post(client, DESK + "orders", data).status_code == 403
        assert post(client, DESK + "quote", {}).status_code == 403
    client.force_login(User.objects.create_user("guest"))
    assert post(client, DESK + "orders", data).status_code == 403


def test_customer_search(client, sale):  # noqa: F811
    order, _, _ = sale

    def count(query):
        return client.get(API + "orders?" + query).json()["count"]

    for text in ("demo", "TEST", "Demo Test", "0555555555", "%2B213555555555"):
        assert count("q=" + text) == 1, text
    assert count("q=" + order.reference[-6:]) == 1
    assert count("q=nobody") == 0
    assert count("method=delivery&source=web") == 1
    assert count("source=phone") == 0
    Membership.objects.update(role="kitchen")
    assert client.get(API + "orders?q=demo").status_code == 403


def test_overview(client, sale):  # noqa: F811
    order, _, _ = sale
    limit(2)
    data = client.get(API + "overview").json()
    assert (data["orders"], data["pending"], data["in_progress"]) == (1, 1, 0)
    assert data["open"] and data["oldest_pending"] and data["cash_due"] == "2050.00"
    assert [row["slug"] for row in data["low_stock"]] == ["double"]
    act(client, order, "accept")
    act(client, order, "payment")
    data = client.get(API + "overview").json()
    assert (data["pending"], data["in_progress"]) == (0, 1)
    assert data["cash_collected"] == "2050.00" and data["cash_due"] == "0.00"
    Membership.objects.update(role="cashier")
    assert "cash_collected" not in client.get(API + "overview").json()
    Membership.objects.update(role="kitchen")
    assert client.get(API + "overview").status_code == 403


def test_error_shape(client, sale, cart):  # noqa: F811
    bad = post(client, "checkout/quote", {**cart, "items": []}).json()
    assert bad["code"] == "invalid_fields" and "items" in bad["fields"]
    assert post(client, "checkout/quote", {**cart, "x": 1}).json()["code"] == (
        "unexpected_fields"
    )
    assert client.get("/api/v1/catalog/none/choices").json()["code"] == "not_found"
    assert Client().get(API + "orders").json()["code"] == "denied"


def test_product_without_photo(client, sale):  # noqa: F811
    category = Product.objects.get(slug="double").category_id
    body = {
        "slug": "new-item",
        "fr": "Nouveau",
        "ar": "جديد",
        "description_fr": "x",
        "description_ar": "x",
        "category": category,
        "groups": [],
        "price": "300",
        "position": 9,
        "image": "",
        "stock": 10,
    }
    created = post(client, DESK + "manage/products", body)
    assert created.status_code == 201, created.content
    assert created.json()["image"] == "/food/placeholder.webp"
    assert created.json()["stock"] == 10
