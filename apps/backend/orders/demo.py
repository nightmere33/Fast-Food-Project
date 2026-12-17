from datetime import time

from catalog.models import Product

from .models import Hours, Policy, Variant


def seed_operations(branch):
    policy, created = Policy.objects.get_or_create(
        branch=branch, defaults={"restaurant_name": "Ember & Bun"}
    )
    if created:
        Hours.objects.bulk_create(
            [
                Hours(branch=branch, weekday=d, start=time.min, end=time.min)
                for d in range(7)
            ]
        )
    for slug, fr, ar, extra in [
        ("three", "3 filets", "ثلاث قطع", 0),
        ("six", "6 filets", "ست قطع", 400),
    ]:
        Variant.objects.update_or_create(
            slug=slug,
            defaults={
                "product": Product.objects.get(slug="tenders"),
                "fr": fr,
                "ar": ar,
                "extra": extra,
            },
        )
