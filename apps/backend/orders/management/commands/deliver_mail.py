import time
from datetime import timedelta

from django.conf import settings
from django.core.mail import send_mail
from django.core.management.base import BaseCommand, CommandError
from django.db import transaction
from django.utils import timezone

from orders.models import Outbox


@transaction.atomic
def deliver_one():
    job = (
        Outbox.objects.select_for_update(skip_locked=True)
        .filter(sent=None, next_try__lte=timezone.now(), attempts__lt=6)
        .order_by("next_try")
        .first()
    )
    if not job:
        return False
    order = job.order
    ar = order.snapshot["language"] == "ar"
    if job.kind == "receipt":
        title = "إيصال الدفع" if ar else "Reçu de paiement"
    else:
        title = "تسجيل الطلب" if ar else "Commande enregistrée"
    lines = [order.reference, order.status]
    lines.extend(
        f"{item['quantity']} × {item[order.snapshot['language']]} — {item['amount']} DZD"
        for item in order.snapshot["items"]
    )
    lines.extend(
        [
            order.snapshot["delivery"] + " DZD",
            order.snapshot["total"] + " DZD",
            order.payment.status,
        ]
    )
    job.attempts += 1
    try:
        sent = send_mail(
            title,
            "\n".join(lines),
            settings.DEFAULT_FROM_EMAIL,
            [order.contact["email"]],
        )
    except (OSError, ValueError):
        sent = 0
    if sent:
        job.sent = timezone.now()
    else:
        job.next_try = timezone.now() + timedelta(seconds=30 * 2**job.attempts)
    job.save()
    return True


class Command(BaseCommand):
    help = "Deliver pending transactional messages. Use --once for a scheduled queue drain."

    def add_arguments(self, parser):
        parser.add_argument("--once", action="store_true")

    def handle(self, once, **options):
        if not settings.MAIL_ENABLED:
            raise CommandError("Configure SMTP before running delivery")
        while True:
            if deliver_one():
                continue
            if once:
                return
            time.sleep(5)
