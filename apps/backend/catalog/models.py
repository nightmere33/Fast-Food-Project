from django.db import models


class Named(models.Model):
    slug = models.SlugField(unique=True)
    fr = models.CharField(max_length=140)
    ar = models.CharField(max_length=140)

    class Meta:
        abstract = True


class Branch(Named):
    pass


class DeliveryZone(Named):
    branch = models.ForeignKey(Branch, on_delete=models.CASCADE)
    fee = models.DecimalField(max_digits=10, decimal_places=2)

    class Meta:
        constraints = [
            models.CheckConstraint(
                condition=models.Q(fee__gte=0), name="zone_fee_nonnegative"
            )
        ]


class Category(Named):
    position = models.PositiveSmallIntegerField()

    class Meta:
        ordering = ["position", "pk"]


class ModifierGroup(Named):
    minimum = models.PositiveSmallIntegerField()
    maximum = models.PositiveSmallIntegerField()

    class Meta:
        constraints = [
            models.CheckConstraint(
                condition=models.Q(maximum__gte=models.F("minimum")),
                name="valid_choice_range",
            )
        ]


class ModifierOption(Named):
    group = models.ForeignKey(ModifierGroup, on_delete=models.CASCADE)
    extra = models.DecimalField(max_digits=10, decimal_places=2)
    available = models.BooleanField(default=True)

    class Meta:
        constraints = [
            models.CheckConstraint(
                condition=models.Q(extra__gte=0), name="extra_nonnegative"
            )
        ]


class Product(Named):
    category = models.ForeignKey(
        Category, related_name="products", on_delete=models.PROTECT
    )
    groups = models.ManyToManyField(ModifierGroup, blank=True)
    description_fr = models.TextField()
    description_ar = models.TextField()
    price = models.DecimalField(max_digits=10, decimal_places=2)
    image = models.CharField(max_length=100)
    available = models.BooleanField(default=True)
    featured = models.BooleanField(default=False)
    position = models.PositiveSmallIntegerField()
    # Portions left to sell. Empty means the quantity is not limited.
    stock = models.PositiveIntegerField(null=True, blank=True)

    @property
    def sellable(self):
        return self.available and self.stock != 0

    class Meta:
        ordering = ["position", "pk"]
        constraints = [
            models.CheckConstraint(
                condition=models.Q(price__gte=0), name="product_price_nonnegative"
            )
        ]
