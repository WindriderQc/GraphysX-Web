"""Package the two Scene3D editor maps from an external read-only GraphysX archive."""
import argparse
import hashlib
from io import BytesIO
from pathlib import Path

from PIL import Image

parser = argparse.ArgumentParser()
parser.add_argument("--archive", required=True, type=Path)
parser.add_argument("--check", action="store_true")
args = parser.parse_args()
output = Path(__file__).resolve().parents[1] / "public/assets/textures/scene3d"

for name, target, expected in [
    ("Galaxy/EarthHI.jpg", "earth-hi-2048.jpg", "9084fbdbcb11c77061072eceac71a919c2f837f813720bf91aa9c9fc925d9802"),
    ("Damier.jpg", "damier.jpg", "bc9936ee4c763f6d73b4fcfceff0c0e9d272902c81e5c2f5c7fbca4a5f3c8d03"),
]:
    data = (args.archive / "StockRoom" / name).read_bytes()
    if hashlib.sha256(data).hexdigest() != expected:
        raise ValueError(f"Unexpected source {name}")
    if name.startswith("Galaxy/"):
        # As in vendor-scene3d-planet-maps, bound the GPU upload on phones.
        with Image.open(BytesIO(data)) as image:
            image.thumbnail((2048, 1024), Image.Resampling.LANCZOS)
            stream = BytesIO()
            image.save(stream, format="JPEG", quality=90, subsampling=0, optimize=True)
            data = stream.getvalue()
    if args.check:
        if (output / target).read_bytes() != data:
            raise ValueError(f"Generated asset drift: {target}")
    else:
        (output / target).write_bytes(data)
    print(target, hashlib.sha256(data).hexdigest())
