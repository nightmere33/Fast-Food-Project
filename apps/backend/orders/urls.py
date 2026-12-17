from django.urls import path

from . import accounts, views
from .recovery import Recovery

urlpatterns = [
    path("account/mail/<slug:step>", Recovery.as_view()),
    path("account", accounts.Account.as_view()),
    path("account/orders", accounts.History.as_view()),
    path("account/orders/<str:reference>", accounts.History.as_view()),
    path("account/<slug:action>", accounts.CustomerSession.as_view()),
    path("storefront/<slug:slug>", views.Config.as_view()),
    path("catalog/<slug:slug>/choices", views.Choices.as_view()),
    path("checkout/quote", views.Quote.as_view()),
    path("orders", views.Create.as_view()),
    path("tracking", views.Tracking.as_view()),
    path("whatsapp", views.WhatsApp.as_view()),
]
