from django.urls import include, path

from catalog import views

urlpatterns = [
    path("api/v1/", include("operations.urls")),
    path("api/v1/", include("orders.urls")),
    path("api/v1/catalog", views.catalog),
    path("api/v1/session", views.Session.as_view()),
    path("api/v1/admin/summary", views.summary),
    path("api/v1/health", views.health),
]
