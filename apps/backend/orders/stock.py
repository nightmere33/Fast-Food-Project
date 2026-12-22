from collections import Counter

from django.db.models import F

from catalog.models import Product

from .pricing import reject


def reserve(items):
    """Take limited portions and return them by product id. Needs a transaction."""
    wanted = Counter()
    for item in items:
        wanted[item["product"]] += item["quantity"]
    # A fixed lock order prevents deadlocks between simultaneous checkouts.
    limited = (
        Product.objects.select_for_update()
        .filter(slug__in=wanted, stock__isnull=False)
        .order_by("pk")
    )
    taken = {}
    for product in limited:
        quantity = wanted[product.slug]
        if product.stock < quantity:
            reject("out_of_stock")
        product.stock -= quantity
        product.save(update_fields=["stock"])
        taken[str(product.pk)] = quantity
    return taken


def release(order):
    for pk, quantity in sorted(order.reserved.items(), key=lambda row: int(row[0])):
        # A product switched back to unlimited meanwhile has nothing to restore.
        Product.objects.filter(pk=pk, stock__isnull=False).update(
            stock=F("stock") + quantity
        )
    order.reserved = {}
    order.save(update_fields=["reserved"])
