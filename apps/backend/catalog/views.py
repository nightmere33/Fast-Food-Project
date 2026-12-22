from django.contrib.auth import authenticate, login, logout
from django.db import connection
from django.middleware.csrf import get_token
from django.utils.decorators import method_decorator
from django.views.decorators.cache import never_cache
from django.views.decorators.csrf import csrf_protect
from rest_framework import serializers
from rest_framework.decorators import api_view, permission_classes
from rest_framework.permissions import AllowAny
from rest_framework.response import Response
from rest_framework.throttling import AnonRateThrottle
from rest_framework.views import APIView

from .models import Branch, Category, Product


class ProductSerializer(serializers.ModelSerializer):
    media_url = serializers.CharField(source="photo.url", default=None, read_only=True)
    available = serializers.BooleanField(source="sellable", read_only=True)

    class Meta:
        model = Product
        fields = [
            "slug",
            "fr",
            "ar",
            "description_fr",
            "description_ar",
            "price",
            "image",
            "media_url",
            "available",
            "featured",
        ]


class CategorySerializer(serializers.ModelSerializer):
    products = ProductSerializer(many=True)

    class Meta:
        model = Category
        fields = ["slug", "fr", "ar", "products"]


@api_view(["GET"])
@permission_classes([AllowAny])
def catalog(request):
    rows = Category.objects.prefetch_related("products__photo")
    return Response(
        {"currency": "DZD", "categories": CategorySerializer(rows, many=True).data}
    )


@api_view(["GET"])
@permission_classes([AllowAny])
def health(request):
    with connection.cursor() as cursor:
        cursor.execute("SELECT 1")
    return Response({"ready": True})


class LoginLimit(AnonRateThrottle):
    scope = "login"


@method_decorator(never_cache, name="dispatch")
@method_decorator(csrf_protect, name="dispatch")
class Session(APIView):
    permission_classes = [AllowAny]

    def get_throttles(self):
        return [LoginLimit()] if self.request.method == "POST" else []

    def get(self, request):
        return Response(
            {
                "csrf": get_token(request),
                "staff": request.user.is_staff,
                "customer": request.user.is_authenticated and not request.user.is_staff,
            }
        )

    def post(self, request):
        username = (
            request.data.get("username") if isinstance(request.data, dict) else None
        )
        password = (
            request.data.get("password") if isinstance(request.data, dict) else None
        )
        if (
            not isinstance(username, str)
            or not isinstance(password, str)
            or len(username) > 150
            or len(password) > 1024
        ):
            return Response({"code": "invalid_input"}, status=400)
        user = authenticate(request, username=username, password=password)
        if not user or not user.is_staff:
            return Response({"code": "denied"}, status=403)
        login(request, user)
        return self.get(request)

    def delete(self, request):
        logout(request)
        return self.get(request)


@never_cache
@api_view(["GET"])
def summary(request):

    branches = Branch.objects.filter(membership__user=request.user)
    if not branches.exists():
        return Response({"code": "membership_required"}, status=403)
    return Response(
        {
            "branches": list(branches.values("fr", "ar", "slug", "membership__role")),
            "products": Product.objects.count(),
            "available": Product.objects.filter(available=True)
            .exclude(stock=0)
            .count(),
        }
    )
