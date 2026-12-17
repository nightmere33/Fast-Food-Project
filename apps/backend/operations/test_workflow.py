import uuid
from concurrent.futures import ThreadPoolExecutor

import pytest
from django.contrib.auth.models import User
from django.db import connections
from django.test import Client

from catalog.models import Branch, Product
from orders.models import Order
from orders.service import Conflict
from orders.test_checkout import post, submission

from .models import Audit, Membership
from .workflow import execute

pytestmark = pytest.mark.django_db
API = "/api/v1/admin/centre/"


@pytest.fixture
def sale(client, cart):
    result = post(client, "orders", submission(client, cart)).json()
    order = Order.objects.get()
    user = User.objects.create_user("demo", is_staff=True)
    Membership.objects.create(branch=order.branch, role="owner", user=user)
    client.force_login(user)
    return order, user, result["token"]


def act(client, order, action, key=None, **fields):
    url = API + "orders/" + str(order.pk) + "/actions"
    return client.post(
        url,
        {"action": action, **fields},
        content_type="application/json",
        HTTP_IDEMPOTENCY_KEY=key or str(uuid.uuid4()),
    )


def test_lifecycle(client, sale):
    order, user, token = sale
    assert client.get(API + "orders?status=PENDING").json()["count"] == 1
    assert act(client, order, "payment").status_code == 409
    key = str(uuid.uuid4())
    assert act(client, order, "accept", key).json()["payment_status"] == "DUE"
    assert act(client, order, "accept", key).status_code == 200
    assert order.receipts.count() == 2 and order.events.count() == 2
    assert act(client, order, "accept").status_code == 409
    assert act(client, order, "payment", key).status_code == 409
    first = act(client, order, "print", kind="kitchen").json()
    assert first["copy"] is False
    assert (
        act(
            client, order, "print-result", attempt=first["attempt"], state="failed"
        ).json()["status"]
        == "ACCEPTED"
    )
    assert act(client, order, "print", kind="kitchen").json()["copy"]
    for status in ["PREPARING", "OUT_FOR_DELIVERY", "COMPLETED"]:
        assert act(client, order, "transition", status=status).status_code == 200
    assert (
        act(client, order, "transition", status="CANCELLED", reason="late").status_code
        == 409
    )
    assert act(client, order, "payment").json()["payment_status"] == "PAID"
    assert act(client, order, "payment").status_code == 409
    assert order.receipts.get(kind="customer").snapshot["payment_status"] == "DUE"
    receipt = Client().get("/api/v1/tracking/receipt", HTTP_X_ORDER_TOKEN=token)
    assert receipt.json()["payment_status"] == "PAID"
    text = Client().get(
        "/api/v1/tracking/receipt?download=text", HTTP_X_ORDER_TOKEN=token
    )
    assert b"2050.00 DZD" in text.content and b"phone" not in text.content
    report = client.get(API + "reports").json()
    assert report["cash_collected"] == report["completed_sales"] == "2050.00"
    assert order.reference.encode() in client.get(API + "export").content
    assert Audit.objects.count() >= 8


def test_access(client, sale):
    order, user, _ = sale
    assert client.get(API.replace("centre", "other") + "orders").status_code == 403
    assert act(client, order, "accept").status_code == 200
    Membership.objects.update(role="kitchen")
    detail = client.get(API + "orders/" + str(order.pk))
    assert b"phone" not in detail.content and b"total" not in detail.content
    assert client.get(API + "reports").status_code == 403
    assert act(client, order, "payment").status_code == 403
    assert act(client, order, "transition", status="PREPARING").status_code == 200
    assert (
        act(client, order, "transition", status="READY_FOR_PICKUP").status_code == 409
    )
    Membership.objects.all().delete()
    assert client.get(API + "orders").status_code == 403


def test_rejection(client, sale):
    order, _, _ = sale
    assert act(client, order, "transition", status="REJECTED").status_code == 400
    assert (
        act(client, order, "transition", status="REJECTED", reason="stock").json()[
            "payment_status"
        ]
        == "VOID"
    )
    assert act(client, order, "accept").status_code == 409


def test_management(client, sale):
    order, _, _ = sale
    for resource in [
        "policy",
        "zones",
        "categories",
        "products",
        "groups",
        "options",
        "variants",
        "closures",
        "hours",
    ]:
        assert client.get(API + "manage/" + resource).status_code == 200
    p = Product.objects.get(slug="double")
    url = API + "manage/products/" + str(p.pk)
    assert (
        client.patch(
            url, {"price": "990.00"}, content_type="application/json"
        ).status_code
        == 200
    )
    assert order.snapshot["items"][0]["base"] == "850.00"
    assert (
        client.patch(
            url, {"image": "https://example.org"}, content_type="application/json"
        ).status_code
        == 400
    )
    url = API + "manage/closures"
    created = client.post(url, {"date": "2030-01-01"}, content_type="application/json")
    assert created.status_code == 201, created.content
    assert client.delete(url + "/" + str(created.json()["id"])).status_code == 204
    branch = Branch.objects.create(slug="new", ar="x", fr="new")
    assert (
        client.get(API.replace("centre", branch.slug) + "manage/zones").status_code
        == 403
    )
    created = client.post(
        API + "team",
        {"username": "team", "password": uuid.uuid4().hex, "role": "cashier"},
        content_type="application/json",
    )
    assert created.status_code == 201
    assert client.delete(API + "team/" + str(created.json()["id"])).status_code == 204
    assert not User.objects.get(username="team").is_active


@pytest.mark.django_db(transaction=True)
def test_parallel_accept(sale):
    order, user, _ = sale

    def run(i):
        try:
            execute(order.branch, "owner", user, order.pk, str(i), {"action": "accept"})
            return True
        except Conflict:
            return False
        finally:
            connections.close_all()

    with ThreadPoolExecutor(max_workers=2) as pool:
        assert sum(pool.map(run, range(2))) == 1
    assert order.events.count() == 2 and order.receipts.count() == 2


def test_photo(client, sale, settings, tmp_path):
    import io

    from django.core.files.uploadedfile import SimpleUploadedFile
    from PIL import Image

    settings.MEDIA_ROOT = tmp_path
    product = Product.objects.get(slug="double")
    url = API + "products/" + str(product.pk) + "/photo"
    assert (
        client.post(
            url, {"file": SimpleUploadedFile("bad.jpg", b"invalid")}
        ).status_code
        == 400
    )
    raw = io.BytesIO()
    Image.new("RGB", (25, 25)).save(raw, "PNG")
    created = client.post(
        url, {"file": SimpleUploadedFile("photo.png", raw.getvalue())}
    )
    path = created.json()["media_url"]
    assert Client().get(path)["Content-Type"] == "image/webp"
    assert (
        Client()
        .get("/api/v1/catalog")
        .json()["categories"][0]["products"][0]["media_url"]
        == path
    )
    assert client.delete(url).status_code == 204
    assert Client().get(path).status_code == 404
