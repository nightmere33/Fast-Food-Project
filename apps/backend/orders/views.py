from urllib.parse import urlencode

from django.conf import settings
from django.utils import timezone
from django.utils.decorators import method_decorator
from django.views.decorators.cache import never_cache
from django.views.decorators.csrf import csrf_protect
from rest_framework.exceptions import NotFound
from rest_framework.permissions import AllowAny
from rest_framework.response import Response
from rest_framework.throttling import UserRateThrottle
from rest_framework.views import APIView

from catalog.models import Product

from .inputs import Cart, Submission, parse
from .models import Order
from .pricing import choice, digest, is_open, named, price, reject
from .service import branch_for, key_for, public, sign, submit, token_for


class CheckoutLimit(UserRateThrottle):
    rate = "30/min"
    scope = "checkout"


class TrackingLimit(UserRateThrottle):
    rate = "90/min"
    scope = "tracking"


@method_decorator(never_cache, name="dispatch")
@method_decorator(csrf_protect, name="dispatch")
class GuestView(APIView):
    permission_classes = [AllowAny]
    throttle_classes = [CheckoutLimit]


class Config(GuestView):
    throttle_classes = []

    def get(self, request, slug):
        b = branch_for(slug)
        policy = b.policy
        return Response(
            {
                "branch": named(b),
                "accounts": settings.CUSTOMER_ACCOUNTS,
                "mail": settings.MAIL_ENABLED,
                "demo": settings.DEMO,
                "open": is_open(b, timezone.localtime()),
                "pickup": policy.pickup,
                "delivery": policy.delivery,
                "checkout": policy.checkout,
                "whatsapp": bool(policy.whatsapp),
                "instructions": policy.instructions,
                "customer_cancel": policy.customer_cancel,
                "minimum": str(policy.minimum),
                "discount": str(policy.discount),
                "discount_from": str(policy.discount_from),
                "restaurant": policy.restaurant_name,
                "contact_number": policy.contact_number,
                "free_from": str(policy.free_from)
                if policy.free_from is not None
                else None,
                "pickup_note": policy.pickup_note,
                "hours": list(b.hours.values("weekday", "start", "end")),
                "zones": [
                    {**named(z), "fee": str(z.fee)} for z in b.deliveryzone_set.all()
                ]
                if policy.delivery
                else [],
            }
        )


class Choices(GuestView):
    throttle_classes = []

    def get(self, request, slug):
        try:
            product = Product.objects.prefetch_related(
                "groups__modifieroption_set", "variants"
            ).get(slug=slug)
        except Product.DoesNotExist as exc:
            raise NotFound() from exc
        return Response(
            {
                **named(product),
                "available": product.sellable,
                "price": str(product.price),
                "variants": [
                    {**choice(v), "available": v.available}
                    for v in product.variants.all()
                ],
                "groups": [
                    {
                        **named(g),
                        "minimum": g.minimum,
                        "maximum": g.maximum,
                        "options": [
                            {**choice(o), "available": o.available}
                            for o in g.modifieroption_set.all()
                        ],
                    }
                    for g in product.groups.all()
                ],
            }
        )


class Quote(GuestView):
    def post(self, request):
        data = parse(Cart, request.data)
        branch = branch_for(data["branch"])
        if not branch.policy.checkout and not branch.policy.whatsapp:
            reject("ordering_disabled")
        snapshot = price(data, branch)
        return Response(
            {"snapshot": snapshot, "quote": sign(snapshot), "valid_seconds": 300}
        )


class Create(GuestView):
    def post(self, request):
        order, created = submit(
            parse(Submission, request.data), key_for(request), request.user
        )
        return Response(
            {**public(order), "token": token_for(order), "expires": order.expires},
            status=201 if created else 200,
        )


def tracked(request):
    token = request.headers.get("X-Order-Token", "")
    try:
        return Order.objects.select_related("payment", "branch__policy").get(
            tracking_hash=digest(token), expires__gt=timezone.now()
        )
    except Order.DoesNotExist as exc:
        raise NotFound() from exc


class Tracking(GuestView):
    throttle_classes = [TrackingLimit]

    def get(self, request):
        return Response(public(tracked(request)))


class WhatsApp(GuestView):
    def post(self, request):
        if request.headers.get("X-Order-Token"):
            order = tracked(request)
            branch = order.branch
            snapshot = order.snapshot
            reference = order.reference
        else:
            cart = parse(Cart, request.data)
            branch = branch_for(cart["branch"])
            if branch.policy.checkout:
                reject("order_required")
            snapshot = price(cart, branch)
            reference = None
        if not branch.policy.whatsapp:
            reject("whatsapp_disabled")
        lang = snapshot["language"]
        lines = [reference or ("Brouillon" if lang == "fr" else "مسودة")]
        for item in snapshot["items"]:
            choices = ([item["variant"]] if item["variant"] else []) + item["options"]
            lines.append(
                f"{item['quantity']} × " + ", ".join(x[lang] for x in [item, *choices])
            )
        lines.extend([snapshot["method"], snapshot["total"] + " DZD"])
        message = "\n".join(lines)
        return Response(
            {
                "preview": message,
                "url": "https://wa.me/"
                + branch.policy.whatsapp
                + "?"
                + urlencode({"text": message}),
                "reference": reference,
            }
        )
