from rest_framework import serializers as s


class Strict(s.Serializer):
    def to_internal_value(self, data):
        if not isinstance(data, dict) or set(data) - set(self.fields):
            raise s.ValidationError({"code": "unexpected_fields"})
        return super().to_internal_value(data)


class Line(Strict):
    product = s.SlugField(max_length=50)
    quantity = s.IntegerField(min_value=1, max_value=25)
    variant = s.SlugField(max_length=50, required=False)
    options = s.ListField(child=s.SlugField(max_length=50), max_length=32, default=list)


class Cart(Strict):
    branch = s.SlugField(max_length=50)
    method = s.ChoiceField(choices=["pickup", "delivery"])
    zone = s.SlugField(max_length=50, required=False)
    items = Line(many=True, allow_empty=False, max_length=40)
    language = s.ChoiceField(choices=["fr", "ar"], default="fr")


class Contact(Strict):
    first = s.CharField(max_length=80)
    last = s.CharField(max_length=80)
    phone = s.RegexField(r"^(?:0|\+213)[567][0-9]{8}$", max_length=13)
    email = s.EmailField(max_length=254, required=False, allow_blank=True)
    address = s.CharField(max_length=300, required=False)
    notes = s.CharField(max_length=500, required=False, allow_blank=True)


class Submission(Cart):
    contact = Contact()
    quote = s.CharField(max_length=256)


class StaffCart(Cart):
    # The branch comes from the staff URL, never from the body.
    branch = None


class StaffContact(Contact):
    last = s.CharField(max_length=80, required=False, allow_blank=True)
    phone = s.RegexField(
        r"^(?:0|\+213)[567][0-9]{8}$", max_length=13, required=False, allow_blank=True
    )


class StaffSubmission(StaffCart):
    contact = StaffContact()
    quote = s.CharField(max_length=256)
    source = s.ChoiceField(choices=["phone", "whatsapp", "counter"])


def parse(serializer, data):
    value = serializer(data=data)
    value.is_valid(raise_exception=True)
    return value.validated_data
