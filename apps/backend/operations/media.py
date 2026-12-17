import io
import uuid

from django.core.files.base import ContentFile
from django.db import transaction
from django.http import FileResponse
from PIL import Image, ImageOps
from rest_framework.exceptions import NotFound, PermissionDenied
from rest_framework.parsers import MultiPartParser
from rest_framework.permissions import AllowAny
from rest_framework.response import Response
from rest_framework.views import APIView

from catalog.models import Branch, Product
from orders.pricing import reject

from .models import Audit, Photo
from .views import Staff
from .workflow import MANAGERS


def normalize(upload):
    if not upload or upload.size > 5 * 1024 * 1024:
        reject("invalid_file_size")
    try:
        with Image.open(upload, formats=["JPEG", "PNG", "WEBP"]) as source:
            if source.width * source.height > 12000000 or getattr(
                source, "is_animated", False
            ):
                reject("invalid_dimensions")
            image = ImageOps.exif_transpose(source).convert("RGB")
            image.thumbnail((1400, 1400))
            image.info.clear()
            result = io.BytesIO()
            image.save(result, "WEBP", quality=86)
    except (OSError, ValueError, Image.DecompressionBombError) as exc:
        from rest_framework.exceptions import ValidationError

        raise ValidationError({"code": "invalid_image"}) from exc
    return ContentFile(result.getvalue(), name=uuid.uuid4().hex + ".webp")


class PhotoUpload(Staff):
    roles = MANAGERS
    parser_classes = [MultiPartParser]

    def target(self, pk):
        if self.role != "owner" and Branch.objects.exclude(pk=self.branch.pk).exists():
            raise PermissionDenied()
        product = Product.objects.select_for_update().filter(pk=pk).first()
        if not product:
            raise NotFound()
        return product

    @transaction.atomic
    def post(self, request, branch, pk):
        product = self.target(pk)
        image = normalize(request.FILES.get("file"))
        Photo.objects.filter(product=product).delete()
        photo = Photo.objects.create(product=product, file=image)
        Audit.objects.create(
            actor=request.user,
            branch=self.branch,
            action="photo.upload",
            target=str(pk),
        )
        return Response({"media_url": photo.url}, status=201)

    @transaction.atomic
    def delete(self, request, branch, pk):
        Photo.objects.filter(product=self.target(pk)).delete()
        Audit.objects.create(
            actor=request.user,
            branch=self.branch,
            action="photo.remove",
            target=str(pk),
        )
        return Response(status=204)


class Media(APIView):
    permission_classes = [AllowAny]

    def get(self, request, pk):
        try:
            asset = Photo.objects.get(pk=pk)
            return FileResponse(
                asset.file.open("rb"),
                content_type="image/webp",
                headers={"Cache-Control": "public, max-age=3600"},
            )
        except (Photo.DoesNotExist, FileNotFoundError) as exc:
            raise NotFound() from exc
