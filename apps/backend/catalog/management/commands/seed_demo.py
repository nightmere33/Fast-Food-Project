import json
from pathlib import Path

from django.conf import settings
from django.core.management.base import BaseCommand, CommandError
from django.db import transaction

from catalog.models import (
    Branch,
    Category,
    DeliveryZone,
    ModifierGroup,
    ModifierOption,
    Product,
)


class Command(BaseCommand):
    def add_arguments(self, parser):
        parser.add_argument("--if-empty", action="store_true")

    @transaction.atomic
    def handle(self, **options):
        if not settings.DEMO:
            raise CommandError("Demo mode required")
        if options.get("if_empty") and Branch.objects.exists():
            return
        source = Path(__file__).resolve().parents[5] / "restaurants/demo/seed.json"
        data = json.loads(source.read_text(encoding="utf8"))
        branch, _ = Branch.objects.update_or_create(
            slug="centre", defaults=data["branch"]
        )
        for zone in data["zones"]:
            DeliveryZone.objects.update_or_create(
                slug=zone["slug"], defaults={**zone, "branch": branch}
            )
        groups = {}
        for row in data["groups"]:
            choices = row.pop("options")
            group, _ = ModifierGroup.objects.update_or_create(
                slug=row["slug"], defaults=row
            )
            groups[group.slug] = group
            for choice in choices:
                ModifierOption.objects.update_or_create(
                    slug=choice["slug"], defaults={**choice, "group": group}
                )
        for position, row in enumerate(data["categories"]):
            products = row.pop("products")
            category, _ = Category.objects.update_or_create(
                slug=row["slug"], defaults={**row, "position": position}
            )
            for index, item in enumerate(products):
                selected = item.pop("groups")
                product, _ = Product.objects.update_or_create(
                    slug=item["slug"],
                    defaults={**item, "category": category, "position": index},
                )
                product.groups.set(groups[key] for key in selected)
        from orders.demo import seed_operations

        seed_operations(branch)
        self.stdout.write("Demo catalog synchronized")
