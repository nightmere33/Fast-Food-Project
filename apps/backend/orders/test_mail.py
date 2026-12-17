import uuid
from unittest.mock import patch

import pytest
from django.core import mail
from django.utils import timezone

from .management.commands.deliver_mail import deliver_one
from .models import Order, Outbox, Policy
from .test_checkout import post, submission

pytestmark = pytest.mark.django_db


def test_mail_retry(client, cart):
    Policy.objects.update(emails=True)
    data = submission(client, cart)
    data["contact"]["email"] = "demo@example.invalid"
    assert post(client, "orders", data).status_code == 201
    with patch(
        "orders.management.commands.deliver_mail.send_mail", side_effect=OSError
    ):
        assert deliver_one()
    assert Outbox.objects.get().attempts == 1 and Order.objects.count() == 1
    Outbox.objects.update(next_try=timezone.now())
    assert deliver_one() and not deliver_one()
    assert len(mail.outbox) == 1 and "2050.00" in mail.outbox[0].body


def test_recovery(client, settings):
    settings.MAIL_ENABLED = True
    data = {"username": "testmail", "password": uuid.uuid4().hex}
    post(client, "account/register", data)
    root = "account/mail/"
    assert (
        post(client, root + "verify", {"email": "demo@example.invalid"}).status_code
        == 202
    )
    assert (
        post(
            client, root + "confirm-verify", {"code": mail.outbox[-1].body}
        ).status_code
        == 204
    )
    client.logout()
    assert post(client, root + "reset", {"username": "testmail"}).status_code == 202
    payload = {"code": mail.outbox[-1].body, "password": uuid.uuid4().hex}
    assert post(client, root + "confirm-reset", payload).status_code == 204
    assert post(client, root + "confirm-reset", payload).status_code == 400
    assert (
        post(
            client,
            "account/login",
            {"username": "testmail", "password": payload["password"]},
        ).status_code
        == 200
    )
