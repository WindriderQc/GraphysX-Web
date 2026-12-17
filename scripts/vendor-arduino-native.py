"""Pack the pinned original TV3D flame cells and copy the ArduinoGUI media."""
from argparse import ArgumentParser
from hashlib import sha256
from io import BytesIO
import json
from pathlib import Path
from subprocess import check_output
from xml.etree import ElementTree

from PIL import Image


ROOT = Path(__file__).resolve().parent.parent
REVISION = "e113a1a0b016f7b52e90fca1dfba9f91d8a0e01d"
ASSET_DIR = "/assets/ports/arduino-native"
SOURCE_PATHS = (
    "ArduinoGUI/ArduinoGUI/ScreenSys/BallZScreen.cs",
    "ArduinoGUI/ArduinoGUI/LevelList.cs",
    "GfxNet/Airplane.cpp", "GfxNet/LChecker.cpp", "GfxNet/RingSys.cpp",
    "GfxNet/scEditor.cpp", "GfxNet/Zk.cpp",
    "GraphysX/Airplane.cpp", "GraphysX/Airplane.h", "GraphysX/Camera.cpp",
    "GraphysX/Clock.cpp", "GraphysX/Human.cpp", "GraphysX/LapChecker.cpp",
    "GraphysX/Mesh.cpp", "GraphysX/MeshBillboard.cpp", "GraphysX/PhysGeom.cpp",
    "GraphysX/Ring.cpp", "GraphysX/RingSys.cpp", "GraphysX/SceneEditor.cpp",
    "GraphysX/Tools.cpp", "Deps/TV3D65.dll", "StockRoom/levelList.xml",
    "StockRoom/Airplane/AirplaneLP.TVM",
    *(f"StockRoom/Level{i}_base.ASCII" for i in range(1, 4)),
)


def fingerprint(data):
    return {"bytes": len(data), "sha256": sha256(data).hexdigest()}


def run(archive, check):
    assert archive != ROOT and archive not in ROOT.parents

    def git(*args):
        return check_output(["git", "--no-optional-locks", "-C", str(archive), *args])

    def read(file):
        return git("show", f"{REVISION}:{file}")

    def output(relative, data):
        destination = ROOT / relative
        if check:
            existing = destination.read_bytes()
            if destination.suffix == ".json":
                existing = existing.replace(b"\r\n", b"\n")
            assert existing == data, destination
        else:
            destination.parent.mkdir(parents=True, exist_ok=True)
            destination.write_bytes(data)

    sources = [{"path": file, **fingerprint(read(file))} for file in SOURCE_PATHS]
    levels = []
    settings_list = ElementTree.fromstring(read("StockRoom/levelList.xml")).findall("./levels/Level")
    for index, settings in enumerate(settings_list, 1):
        path = f"StockRoom/Level{index}_base.ASCII"
        rows = read(path).decode("ascii").splitlines()
        width = len(rows[0])
        assert all(len(row) == width for row in rows)
        markers, rings = {}, []
        for z, row in enumerate(rows):
            for x, tile in enumerate(row):
                if tile in "FfHh":
                    markers[tile] = [x + .5, .5, z + .5]
                if tile in "Rr":
                    rings.append([x + .5, .7 if tile == "R" else 1.65, z + .5])
        levels.append({
            "size": [width, len(rows)],
            "rings": rings,
            "gates": {key: markers[key] for key in "FfHh"},
            "humanCount": int(settings.findtext("iNumHuman")),
            "archivedBest": float(settings.findtext("ScoreBest")),
        })
    assert len(levels) == 3

    # Keep this supplement separate from the immutable native-gameplay manifests.
    selector = []
    for index, settings in enumerate(settings_list, 1):
        assert settings.findtext("ASCIIFilePath") == f"..\\StockRoom\\Level{index}_base.ASCII"
        filename = settings.findtext("Screenshot")
        assert filename == f"screenShotLevel{index}.png"
        capture = read("StockRoom/" + filename)
        url = "/assets/references/" + filename
        assert (ROOT / ("public" + url)).read_bytes() == capture
        selector.append({
            "sky": settings.findtext("SkyDay"), "laps": int(settings.findtext("nbrTour")),
            "screenshot": {"url": url, **fingerprint(capture)},
            "rows": read(f"StockRoom/Level{index}_base.ASCII").decode("ascii").splitlines(),
        })
    flow = [
        "ArduinoGUI/ArduinoGUI/" + name + ".cs" for name in (
            "Program", "ArduinoGUI", "FormLevels", "FormLevels.Designer", "Level",
            "ScreenSys/ScreenList", "ScreenSys/FormTv", "ScreenSys/FormTv.Designer",
            "ScreenSys/IntroScreen", "ScreenSys/tvScreen",
        )
    ] + ["GfxNet/SceneNET.cpp", "GfxNet/Entities.cpp", "GraphysX/Light.cpp",
         "GraphysX/Displayer.cpp", "GraphysX/ZombieKiller.cpp", "GfxNet/GfxNet.cpp",
         "GraphysX/TV3DMoteur.cpp", "GraphysX/GfxEnum.h", "GraphysX/GraphysXdef.h",
         "GraphysX/PhysMatCache.cpp", "GraphysX/PhysMatCache.h", "GraphysX/STSceneParam.h",
         "GraphysX/LapChecker.h"]
    arenas = {"revision": REVISION, "levels": selector,
              "sources": [{"path": file, **fingerprint(read(file))} for file in flow]}
    output("src/content/arduino-arenas.json", (json.dumps(arenas, indent=2) + "\n").encode())

    media = {}
    for filename in ("ZTokenFree.png", "ZTokenPicked.png", "COKE.jpg", "airportRunway.jpg", "Zorro.png", "ball_Normal.png"):
        file = f"StockRoom/{filename}"
        data = read(file)
        url = f"{ASSET_DIR}/{filename}"
        output("public" + url, data)
        media[filename] = {"path": file, "url": url, **fingerprint(data)}

    columns, rows, size = 8, 7, 256
    atlas = Image.new("RGBA", (columns * size, rows * size))
    flame_frames = []
    for i in range(50):
        file = f"StockRoom/Flames/256x256/50 frames/fire1_ {i + 1:02d}.png"
        data = read(file)
        frame = Image.open(BytesIO(data)).convert("RGBA")
        assert frame.size == (size, size)
        atlas.paste(frame, ((i % columns) * size, (i // columns) * size))
        flame_frames.append({"path": file, **fingerprint(data), "rgbaSha256": sha256(frame.tobytes()).hexdigest()})
    packed = BytesIO()
    atlas.save(packed, format="PNG", compress_level=9)
    atlas_bytes = packed.getvalue()
    atlas_url = f"{ASSET_DIR}/flame-50.png"
    output("public" + atlas_url, atlas_bytes)
    payload = {
        "schema": "graphysx.arduino-native/v1",
        "revision": REVISION,
        "tree": git("rev-parse", REVISION + "^{tree}").decode().strip(),
        "sources": sources,
        "levels": levels,
        "media": media,
        "flame": {
            "atlas": {"url": atlas_url, **fingerprint(atlas_bytes)},
            "columns": columns,
            "rows": rows,
            "size": size,
            "fps": 15,
            "frames": flame_frames,
        },
    }
    output("src/content/arduino-native.json", (json.dumps(payload, indent=2) + "\n").encode("utf-8"))

    particle_path = "StockRoom/particle.dds"
    particle = read(particle_path)
    # Compare with the identical DDS versioned alongside Suzanne 1.
    assert particle == (ROOT / "public/assets/textures/suzanne1/particle.dds").read_bytes()
    frame = Image.open(BytesIO(particle)).convert("RGBA")
    packed = BytesIO()
    frame.save(packed, format="PNG", compress_level=9)
    particle_url = f"{ASSET_DIR}/particle-rgba-v1.png"
    output("public" + particle_url, packed.getvalue())
    effects = {
        "schema": "graphysx.arduino-effects/v1",
        "revision": REVISION,
        "sources": [
            {"path": file, **fingerprint(read(file))}
            for file in ("GraphysX/Human.cpp", "GraphysX/ParticleEffect.cpp",
                         "GraphysX/RingSys.cpp", "GfxNet/RingSys.cpp",
                         "ArduinoGUI/ArduinoGUI/ScreenSys/BallZScreen.cs",
                         "ArduinoGUI/ArduinoGUI/LevelList.cs", "StockRoom/levelList.xml", "Deps/TV3D65.dll")
        ],
        "texture": {
            "path": particle_path, **fingerprint(particle), "size": list(frame.size),
            "rgbaSha256": sha256(frame.tobytes()).hexdigest(),
            "png": {"url": particle_url, **fingerprint(packed.getvalue())},
        },
        # Defaults checked by saving and stepping both C++ setups with the pinned TV3D DLL.
        "generationSpeedMilliseconds": 100,
        "gravity": [0, -.5, 0],
        "direction": [1, 1, 0],
        "blending": "source-alpha",
        "particleChange": "alpha",
        "smoke": {
            "maxParticles": 64, "lifetimeSeconds": 1, "power": 2, "size": .5,
            "randomDirectionFactor": [.25, .5, 0], "color": [1, 1, 1, 1],
            "radiusOffset": 4, "looping": True,
        },
        "pickup": {
            "maxParticles": 16, "lifetimeSeconds": 2, "power": .15, "size": 1,
            "randomDirectionFactor": [.5, .5, 0], "color": [1, 0, 0, 1],
            "looping": False,
        },
    }
    output("src/content/arduino-effects.json", (json.dumps(effects, indent=2) + "\n").encode("utf-8"))

    motion = {
        "schema": "graphysx.arduino-human-motion/v1",
        "revision": REVISION,
        "sources": [
            {"path": file, **fingerprint(read(file))}
            for file in (
                "ArduinoGUI/ArduinoGUI/ScreenSys/BallZScreen.cs", "ArduinoGUI/ArduinoGUI/ScreenSys/FormTv.cs",
                "GfxNet/EntityNET.cpp", "GraphysX/SceneEditor.cpp", "GraphysX/TV3DMoteur.cpp",
                "GraphysX/Human.cpp", "GraphysX/Human.h", "GraphysX/Tools.cpp", "GraphysX/DynamicMesh.cpp",
                "GraphysX/PhysGeom.cpp", "GraphysX/PhysMatCache.cpp", "GraphysX/PhysMatCache.h",
                "GraphysX/GraphysXdef.h", "Deps/TV3D65.dll", "Deps/Lib/newton_d.dll",
                "Deps/Include/Newton/newton/Newton.h", "StockRoom/Level2_base.ASCII", "StockRoom/levelList.xml",
            )
        ],
        "actor": {"spawnInset": 2, "spawnY": 2.5, "radius": .3, "mass": .2, "force": .2},
        "turn": {"turnEveryTicks": 21, "maxTurnDegrees": 40, "physicsHz": 60},
        "nativeProbe": {
            "newtonVersion": 314,
            "linearDamping": .1045,
            "angularDamping": .1045,
            "rotatePositive40FromX": [.766044438, 0, -.6427875],
            "beforeFirstTurn": {
                "tick": 20, "direction": [.9486832, 0, -.316227734],
                "displacementXZ": [.0546131, -.018207], "velocityXZ": [.310027122, -.103342384],
            },
        },
    }
    output("src/content/arduino-human-motion.json", (json.dumps(motion, indent=2) + "\n").encode("utf-8"))

    # BallZScreen's floor surfaces and BuildASCIIScene's active wall bindings.
    classic_url = "/assets/textures/classic"
    wood_normal = "StockRoom/Texture/Wood/Wood03_normal.bmp"
    materials_media = {
        "StockRoom/twoway.jpg": "/assets/threejs-playground/textures/twoway.jpg",
        "StockRoom/Texture/Wood/Wood03_diff.bmp": f"{classic_url}/Wood03_diff.bmp",
        wood_normal: f"{ASSET_DIR}/Wood03_normal.bmp",
    }
    floor_bindings = []
    for settings in settings_list:
        floor = {
            kind: "StockRoom/" + settings.findtext(element).strip("\\").replace("\\", "/")
            for kind, element in (("diffuse", "FloorTex"), ("normal", "FloorNormals"))
            if settings.findtext(element)
        }
        floor_bindings.append(floor)
        for file in floor.values():
            materials_media[file] = f"{classic_url}/{Path(file).name}"

    output("public" + materials_media[wood_normal], read(wood_normal))
    material_media_receipts = []
    for file, url in materials_media.items():
        data = read(file)
        assert (ROOT / "public" / url[1:]).read_bytes() == data, url
        material_media_receipts.append({"path": file, "url": url, **fingerprint(data)})

    materials = {
        "schema": "graphysx.arduino-materials/v1",
        "revision": REVISION,
        "sources": [
            {"path": file, **fingerprint(read(file))}
            for file in (
                "ArduinoGUI/ArduinoGUI/ScreenSys/BallZScreen.cs", "GraphysX/SceneEditor.cpp",
                "GraphysX/Mesh.cpp", "GraphysX/MaterialCache.cpp", "GraphysX/GraphysXdef.h",
                "GraphysX/TextureCache.cpp", "StockRoom/levelList.xml",
                *(f"StockRoom/Level{i}_base.ASCII" for i in range(1, 4)),
                *(f"StockRoom/screenShotLevel{i}.png" for i in range(1, 4)),
            )
        ],
        "floorRepeat": [6, 6],
        "levelFloors": floor_bindings,
        "wallBindings": [
            {"symbols": "T", "diffuse": "StockRoom/twoway.jpg"},
            {"symbols": "Z", "diffuse": "StockRoom/Texture/Wood/Wood03_diff.bmp", "normal": wood_normal},
            {"symbols": "Mr", "diffuse": "StockRoom/twoway.jpg", "unresolvedNormal": "StockRoom/Texture/Metal/Metal03_normal.bmp"},
        ],
        "vertexColors": {"finish": "#ff0000", "halfway": "#0000ff", "human": "#0000ff"},
        "defaultMaterial": {"ambient": [.1, .1, .1], "diffuse": [.15, .15, .15], "specular": [.15, .15, .15], "power": 100},
        "adaptations": [
            "Tangent-space normal maps use the web PBR renderer. TV3D's additional height offset and lighting equation are not reproduced.",
            "The checkerboard tint uses the default TV3D diffuse multiplier. A directional key keeps Level 3's arrows legible under the night sky. The port retains its board and collision geometry.",
        ],
        "media": material_media_receipts,
    }
    output(f"public{ASSET_DIR}/materials-v1.json", (json.dumps(materials, indent=2) + "\n").encode("utf-8"))

    controls = {
        "schema": "graphysx.arduino-controls/v1",
        "revision": REVISION,
        "sources": [
            {"path": file, **fingerprint(read(file))}
            for file in (
                "ArduinoGUI/ArduinoGUI/ScreenSys/BallZScreen.cs", "ArduinoGUI/ArduinoGUI/ScreenSys/FormTv.cs",
                "ArduinoGUI/ArduinoGUI/FormLevels.Designer.cs", "GfxNet/Zk.cpp",
                "GraphysX/SceneEditor.cpp", "GraphysX/ZombieKiller.cpp", "GraphysX/ZombieKiller.h",
                "ArduinoGUI/ArduinoGUI/ArduinoGUI.cs", "ArduinoGUI/ArduinoGUI/ArduinoGUI.Designer.cs",
                "ArduinoGUI/ArduinoCode/PhysXRobot/PhysXRobot.ino",
            )
        ],
        "game": {
            "target": "Mouse pick on the flat landscape at Y=0",
            "throttle": {"initialTorque": 0, "stepPerUpdate": .05, "maxTorque": .5},
            "axes": ["direction.z", "0", "-direction.x"],
            "jump": "Space flags a grounded vertical jump",
        },
        "robot": {
            "target": "PhysXRobot firmware through the separate ArduinoGUI serial form",
            "portSettings": {"baudRate": 9600},
            "webSimulation": "?app=device-lab",
        },
        "web": {
            "referenceUpdatesPerSecond": 60,
            "torqueScale": "Squared world units per source unit at the same player mass",
            "adaptations": ["Rapier contact and angular speed limits", "Web keyboard, touch and gamepad controls", "Immediate cancellation on pause, blur and pointer cancellation"],
        },
    }
    output(f"public{ASSET_DIR}/controls-v1.json", (json.dumps(controls, indent=2) + "\n").encode("utf-8"))

    print(f"PASS {len(sources)} sources, {len(media)} exact files and {len(flame_frames)} unresampled flame frames")
    print(f"PASS {frame.width}×{frame.height} source particle RGBA and ArduinoGUI effects evidence")
    print(f"PASS {len(motion['sources'])} pinned ArduinoGUI human movement sources")
    print(f"PASS {len(materials_media)} byte-identical TV3D material maps and source evidence")
    print(f"PASS {len(controls['sources'])} pinned ArduinoGUI control and robot sources")


if __name__ == "__main__":
    parser = ArgumentParser()
    parser.add_argument("archive", type=Path, help="Read-only historical GraphysX Git checkout")
    parser.add_argument("--check", action="store_true")
    args = parser.parse_args()
    run(args.archive.resolve(strict=True), args.check)
