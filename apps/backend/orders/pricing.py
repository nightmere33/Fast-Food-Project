import hashlib
import json
from collections import Counter
from decimal import Decimal

from django.utils import timezone
from rest_framework.exceptions import ValidationError

from catalog.models import Product


def reject(code):
    raise ValidationError({"code": code})


def digest(value):
    return hashlib.sha256(
        json.dumps(value, sort_keys=True, separators=(",", ":")).encode()
    ).hexdigest()


def named(row):
    return {"slug": row.slug, "fr": row.fr, "ar": row.ar}


def choice(row):
    return {**named(row), "extra": str(row.extra)}


def is_open(branch, now):
    if branch.policy.paused or branch.closures.filter(date=now.date()).exists():
        return False
    day, t = now.weekday(), now.time()
    for h in branch.hours.all():
        if h.start < h.end:
            if day == h.weekday and h.start <= t < h.end:
                return True
        elif (day == h.weekday and t >= h.start) or (
            day == (h.weekday + 1) % 7 and t < h.end
        ):
            return True
    return False


def price_line(item, product):
    if not product or not product.sellable:
        reject("unavailable")
    variants = list(product.variants.all())
    variant = next(
        (v for v in variants if v.slug == item.get("variant") and v.available), None
    )
    if (variants or "variant" in item) and not variant:
        reject("invalid_variant")
    remaining = set(item["options"])
    if len(remaining) != len(item["options"]):
        reject("duplicate_option")
    selected = []
    unit = product.price + (variant.extra if variant else 0)
    for group in sorted(product.groups.all(), key=lambda g: g.pk):
        options = sorted(
            [o for o in group.modifieroption_set.all() if o.slug in remaining],
            key=lambda o: o.pk,
        )
        if not group.minimum <= len(options) <= group.maximum:
            reject("invalid_choices")
        for option in options:
            if not option.available:
                reject("option_unavailable")
            remaining.remove(option.slug)
            unit += option.extra
            selected.append({**choice(option), "group": named(group)})
    if remaining:
        reject("unknown_option")
    return {
        **named(product),
        "variant": choice(variant) if variant else None,
        "quantity": item["quantity"],
        "base": str(product.price),
        "options": selected,
        "unit": str(unit),
        "amount": str(unit * item["quantity"]),
    }


def price(cart, branch):
    policy = branch.policy
    if not is_open(branch, timezone.localtime()):
        reject("closed")
    method = cart["method"]
    if not getattr(policy, method):
        reject("method_disabled")
    products = (
        Product.objects.filter(slug__in=[line["product"] for line in cart["items"]])
        .prefetch_related("groups__modifieroption_set", "variants")
        .in_bulk(field_name="slug")
    )
    lines = [price_line(line, products.get(line["product"])) for line in cart["items"]]
    wanted = Counter()
    for line in cart["items"]:
        wanted[line["product"]] += line["quantity"]
    for slug, quantity in wanted.items():
        if products[slug].stock is not None and products[slug].stock < quantity:
            reject("out_of_stock")
    subtotal = sum(Decimal(line["amount"]) for line in lines)
    if subtotal < policy.minimum:
        reject("below_minimum")
    discount = (
        min(subtotal, policy.discount)
        if subtotal >= policy.discount_from
        else Decimal("0.00")
    )
    fee = Decimal("0.00")
    zone = None
    if method == "delivery":
        zone = branch.deliveryzone_set.filter(slug=cart.get("zone")).first()
        if not zone:
            reject("unsupported_zone")
        if policy.free_from is None or subtotal < policy.free_from:
            fee = zone.fee
    elif "zone" in cart:
        reject("unexpected_zone")
    return {
        "branch": named(branch),
        "method": method,
        "language": cart["language"],
        "zone": {
            **named(zone),
            "fee": str(zone.fee),
            "free_from": str(policy.free_from)
            if policy.free_from is not None
            else None,
        }
        if zone
        else None,
        "items": lines,
        "subtotal": str(subtotal),
        "delivery": str(fee),
        "discount": str(discount),
        "discount_from": str(policy.discount_from),
        "restaurant": policy.restaurant_name,
        "contact_number": policy.contact_number,
        "total": str(subtotal - discount + fee),
        "currency": "DZD",
        "payment": "cash",
    }
