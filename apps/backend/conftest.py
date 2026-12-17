import pytest
from django.core.cache import cache

pytest_plugins = ["orders.test_checkout"]


@pytest.fixture(autouse=True)
def clear_rates():
    cache.clear()
