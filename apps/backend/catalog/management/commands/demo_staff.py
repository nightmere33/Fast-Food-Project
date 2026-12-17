import os
from getpass import getpass

from django.conf import settings
from django.contrib.auth import get_user_model
from django.contrib.auth.password_validation import validate_password
from django.core.exceptions import ValidationError
from django.core.management.base import BaseCommand, CommandError


class Command(BaseCommand):
    help = "Create a local demo staff member without superuser privileges."

    def add_arguments(self, parser):
        parser.add_argument("username")

    def handle(self, username, **options):
        if not settings.DEMO:
            raise CommandError("Demo mode required")
        password = os.getenv("E2E_PASSWORD") or getpass("Staff password: ")
        user = get_user_model()(username=username, is_staff=True)
        try:
            user.full_clean(exclude=["password"])
            validate_password(password, user)
        except ValidationError as error:
            raise CommandError(str(error)) from error
        user.set_password(password)
        from django.db import transaction

        from catalog.models import Branch
        from operations.models import Membership

        with transaction.atomic():
            branch = Branch.objects.get(slug="centre")
            user.save()
            Membership.objects.create(user=user, branch=branch, role="owner")
        self.stdout.write("Created demo staff member")
