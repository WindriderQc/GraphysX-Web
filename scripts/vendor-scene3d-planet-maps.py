"""Build compact runtime maps for the distant planet backdrop in Suzanne."""
import hashlib
import json
from pathlib import Path

from PIL import Image

root = Path(__file__).resolve().parents[1]
public = root / "public"
original = public / "assets/archives/milky-way"
output = public / "assets/textures/scene3d"
output.mkdir(parents=True, exist_ok=True)

def digest(file):
    return hashlib.sha256(file.read_bytes()).hexdigest()

maps = []
for name in ("earthgood.jpg", "earth-clouds.jpg", "mars.jpg"):
    source = original / name
    target = output / name
    with Image.open(source) as image:
        source_size = image.size
        resized = image.convert("RGB")
        resized.thumbnail((2048, 1024), Image.Resampling.LANCZOS)
        assert resized.width < image.width
        resized.save(target, format="JPEG", quality=90, subsampling=0, optimize=True)
        maps.append({
            "source": "/" + source.relative_to(public).as_posix(),
            "originalSha256": digest(source),
            "originalSize": source_size,
            "url": "/" + target.relative_to(public).as_posix(),
            "sha256": digest(target),
            "size": resized.size,
        })

manifest = {"method": "Lanczos resize to 2048x1024 and JPEG quality 90", "maps": maps}
fixture = root / "scripts/fixtures/prototypes/scene3d-planet-maps.json"
fixture.write_text(json.dumps(manifest, indent=2) + "\n", encoding="utf-8", newline="\n")
print("Built three compact Scene3D backdrop maps.")
