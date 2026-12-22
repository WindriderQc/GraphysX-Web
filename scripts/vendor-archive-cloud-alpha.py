"""Recreate the cloud shell alpha from the archived grayscale coverage map."""
import argparse
import hashlib
import io
import json
from pathlib import Path

from PIL import Image

root = Path(__file__).resolve().parents[1]
parser = argparse.ArgumentParser(description=__doc__)
parser.add_argument("--stockroom", type=Path, default=Path("E:/Media/Datalake/Tech/Repos/GraphysX/StockRoom"))
parser.add_argument("--check", action="store_true")
args = parser.parse_args()


def sha256(data):
    return hashlib.sha256(data).hexdigest()


original = args.stockroom / "Galaxy/EarthCloudsLowRes.png"
source_bytes = original.read_bytes()
assert sha256(source_bytes) == "04ced4bddda82641357bf3ef9f99864daf66cf87e0719bc5bb328bb4ec38ea37"
with Image.open(io.BytesIO(source_bytes)) as mask:
    assert mask.mode == "L" and mask.size == (2048, 1024)
    clouds = Image.new("RGBA", mask.size, (255, 255, 255, 255))
    clouds.putalpha(mask)
    assert clouds.getchannel("A").tobytes() == mask.tobytes()
    buffer = io.BytesIO()
    clouds.save(buffer, "PNG", optimize=True)

url = "/assets/archives/milky-way/earth-clouds-alpha.png"
asset = root / "public" / url.lstrip("/")
payload = buffer.getvalue()
manifest = {
    "source": "StockRoom/Galaxy/EarthCloudsLowRes.png",
    "sourceSha256": sha256(source_bytes),
    "size": [2048, 1024],
    "method": "White RGB with alpha equal to each original luminance byte; no resize or threshold.",
    "url": url,
    "sha256": sha256(payload),
}
fixture = root / "scripts/fixtures/prototypes/archive-cloud-alpha.json"
if args.check:
    assert json.loads(fixture.read_text(encoding="utf-8")) == manifest
    assert asset.read_bytes() == payload
else:
    asset.write_bytes(payload)
    fixture.write_text(json.dumps(manifest, indent=2) + "\n", encoding="utf-8", newline="\n")
print(json.dumps(manifest))
