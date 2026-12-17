import pytest
from django.contrib.auth import get_user_model
from django.core.management import call_command
from django.core.management.base import CommandError
from django.db import IntegrityError, transaction
from django.test import Client

from catalog.models import Branch, DeliveryZone, ModifierOption, Product

pytestmark = pytest.mark.django_db


def test_seed_and_live_catalog(client):
    for _ in range(2):
        call_command("seed_demo")
    assert (
        Branch.objects.count(),
        Product.objects.count(),
        DeliveryZone.objects.count(),
        ModifierOption.objects.count(),
    ) == (1, 20, 2, 8)
    Product.objects.filter(slug="double").update(price="905.50")
    call_command("seed_demo", if_empty=True)
    rows = client.get("/api/v1/catalog").json()["categories"]
    assert len(rows) == 4
    assert rows[0]["products"][0]["price"] == "905.50"
    assert any(not p["available"] for row in rows for p in row["products"])
    with pytest.raises(IntegrityError), transaction.atomic():
        Product.objects.update(price=-1)


def test_seed_guard(settings):
    settings.DEMO = False
    with pytest.raises(CommandError):
        call_command("seed_demo")


def test_staff_boundary():
    client = Client(enforce_csrf_checks=True)
    url = "/api/v1/session"
    private = "/api/v1/admin/summary"
    assert client.get(private).status_code == 403
    credentials = {"username": "test", "password": "fixture-only"}
    user = get_user_model().objects.create_user(**credentials)
    assert client.post(url, credentials).status_code == 403
    token = client.get(url).json()["csrf"]
    assert client.post(url, credentials, HTTP_X_CSRFTOKEN=token).status_code == 403
    user.is_staff = True
    user.save()
    session = client.post(url, credentials, HTTP_X_CSRFTOKEN=token).json()
    from operations.models import Membership

    assert session["staff"] and client.get(private).status_code == 403
    call_command("seed_demo")
    Membership.objects.create(user=user, branch=Branch.objects.get(), role="owner")
    assert client.get(private).status_code == 200
    assert client.delete(url, HTTP_X_CSRFTOKEN=session["csrf"]).status_code == 200
    assert client.get(private).status_code == 403
