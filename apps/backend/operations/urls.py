from django.urls import path

from . import media, views
from .management_api import Manage, Team

prefix = "admin/<slug:branch>/"
urlpatterns = [
    path("media/<uuid:pk>", media.Media.as_view()),
    path(prefix + "products/<int:pk>/photo", media.PhotoUpload.as_view()),
    path("tracking/receipt", views.GuestReceipt.as_view()),
    path("tracking/cancel", views.GuestCancel.as_view()),
    path(prefix + "overview", views.Overview.as_view()),
    path(prefix + "quote", views.StaffQuote.as_view()),
    path(prefix + "orders", views.Inbox.as_view()),
    path(prefix + "orders/<uuid:pk>", views.Inbox.as_view()),
    path(prefix + "orders/<uuid:pk>/actions", views.Actions.as_view()),
    path(prefix + "orders/<uuid:pk>/tickets/<slug:kind>", views.Ticket.as_view()),
    path(prefix + "reports", views.Reports.as_view()),
    path(prefix + "export", views.Export.as_view()),
    path(prefix + "audit", views.AuditLog.as_view()),
    path(prefix + "manage/<slug:resource>", Manage.as_view()),
    path(prefix + "manage/<slug:resource>/<int:pk>", Manage.as_view()),
    path(prefix + "team", Team.as_view()),
    path(prefix + "team/<int:pk>", Team.as_view()),
]
