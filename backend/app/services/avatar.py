"""Profile pictures: any photo becomes a square JPEG without its hidden data, such as the place it was taken."""

from io import BytesIO
from pathlib import Path
from typing import Optional
from uuid import uuid4

from PIL import Image, ImageOps

from app.config import settings

SIZE = 512
MAX_BYTES = 10 * 1024 * 1024
MAX_PIXELS = 50_000_000


class AvatarError(ValueError):
    """The message is shown to the student."""


def save_avatar(data: bytes) -> str:
    """Return the name of the new file inside the upload folder."""
    if len(data) > MAX_BYTES:
        raise AvatarError("Ảnh vượt quá 10 MB")
    try:
        with Image.open(BytesIO(data), formats=("JPEG", "PNG", "WEBP")) as image:
            if image.width * image.height > MAX_PIXELS:
                raise AvatarError("Ảnh có kích thước quá lớn, hãy chọn ảnh nhỏ hơn")
            image = ImageOps.exif_transpose(image).convert("RGBA")
    except AvatarError:
        raise
    except Exception as exc:  # Broken images fail in many ways inside Pillow.
        raise AvatarError("Không đọc được ảnh. Hãy chọn ảnh JPG, PNG hoặc WEBP") from exc
    square = ImageOps.fit(image, (SIZE, SIZE), Image.Resampling.LANCZOS)
    flat = Image.new("RGB", square.size, "white")
    flat.paste(square, mask=square.getchannel("A"))
    folder = Path(settings.upload_dir)
    folder.mkdir(parents=True, exist_ok=True)
    name = f"avatar-{uuid4()}.jpg"
    flat.save(folder / name, "JPEG", quality=88)
    return name


def avatar_file(name: Optional[str]) -> Optional[Path]:
    path = Path(settings.upload_dir) / Path(name).name if name else None
    return path if path and path.is_file() else None


def delete_avatar(name: Optional[str]) -> None:
    path = avatar_file(name)
    if path:
        path.unlink(missing_ok=True)
