# Scene3D in Studio

Open **Archives → Scene3D · L’atelier orbital** or the
[workshop](https://graphysx.specialblend.ca/?host=editor&studio=simple&atelier=scene3d).
Press **Simuler** to drop the cube. Open **Scene3D** in either editor layout.
The workshop starts on a wide shot so the fall is visible. **Caméra C++**
returns to the source eye and target. The three other views are Web additions.

## Two source revisions

GraphysX `f4cf357bc98cfad689d7a40a07fdd2dd0dc15d25`

- `Scene3D/MainMenuScreen.cpp:57–58,81–82` routes bMapEditor to the
  screen constructed by `Scene3D/App.cpp:20`.
- `Scene3D/EditorScreen.cpp:169–222` enables camera input, sets the eye
  to (−0.5, 4, −7) looking at the origin, calls CreateVoieLactee, adds
  the EarthHI test sphere at (3, 1.5, 0), a unit mass-2 cube at Y=20 and
  a static 10 × 0.01 × 10 floor. The cube uses twoway.jpg, ball_Normal.png
  and ppl.shade with BumpAmount 0.025. The shadow cube-map block is commented.
- `GraphysX_1/STEntityParam.h:32–44` supplies unit defaults.
  `MeshPrimitive.cpp:60–64` uses full box dimensions and a sphere radius.
  `Scene.cpp:89–105,144–149,419–423,760–772` supplies the point source
  (25, 10, −5), Earth tilt 23°, clouds, Moon, Mars and Venus. The Moon
  intersects Earth in these original coordinates. No 2015 orbit update runs.
  Native Z is reflected once. The original color-key intent is represented
  by the luminance-derived StockRoom cloud alpha in the editor and both
  Suzanne profiles. The alpha blend, fill, gravity, directional light,
  shader translation and Rapier contacts are Web adaptations.
- `EditorScreen.cpp:32–41,68–137` reports polygons and time, picks meshes,
  toggles camera input with C, turns toward the picked point with R,
  creates cubeBasic with Space and moves toward the point with M.
  `Scene.cpp:244–249` uses the mouse collision impact. Studio retains its
  camera and shortcuts. The Scene3D panel reports rendered triangles and
  simulation seconds and exposes the cube, aim and move actions by button.
  Select a root object then touch another surface. One move uses a
  1/60-second reference step at 0.01 units/ms, stops within 0.02 and
  clamps to the remaining distance. Aim uses reflected forward −Z.

GraphysX `e113a1a0b016f7b52e90fca1dfba9f91d8a0e01d`

- `GfxNet/scEditor.cpp:18–25` exposes showAxis, newtonDebug and BuildScene.
  `GraphysX/SceneEditor.cpp:176–188` draws axes and per-body Newton helpers.
  Studio uses a Three.js axes helper and Rapier debug segments outside the
  document. They follow the simulation and are released on exit or replacement.
  The separate addVoieLactee helper at lines 413–426 constructs three
  planet parameters without submitting those three meshes. The five-body
  workshop follows the active Scene3D call above.

## XML and persistence

`EditorScreen.cpp:143–160,240–280` binds Load, Save, Clear and AddX.
CheckboxClear selects clear-and-build versus append-and-build. AddX's loader
is commented out. **Ouvrir à la place** and the normal file importer replace
the document. **Ajouter à la scène** and **Ajouter un fichier XML** convert
through the existing importer, reserve existing ids and spawn every converted
record in a single undoable transaction. No extra presentation lights are added.
The [five StockRoom files and the BallZ2015 V1_0 Suzanne backup](STOCKROOM_SCENES_REVIVAL.md)
keep their per-file action tables. Edited or unrelated XML follows the existing compatibility
converter. The flat XML export subset remains lossy. Save or export v2 JSON
to preserve the shader, model origins, physical bodies and gate track.

## Provenance and checks

The StockRoom backup supplies EarthHI.jpg (8192 × 4096, packaged at 2048 × 1024)
and the distinct Damier.jpg (original bytes). TwoWay and ball_Normal match
the existing texture bytes. The vendored PPL source matches after line-ending
normalisation. Source and generated hashes are checked by the vendor and test.
The planetary backdrop reuses the Scene3D texture catalog.

```sh
python scripts/vendor-scene3d-editor.py --archive=/path/to/GraphysX --check
node --test test/scene3d-editor.test.mjs
node scripts/verify.mjs --wait --checks=scene3d-editor,studio-simple,scenenet-xml,stockroom-scenes,ppl,archive-host-recovery
```

Source file SHA-256 pins for the two revisions above

| Tree | Path | Digest |
| --- | --- | --- |
| f4cf357 | Scene3D/EditorScreen.cpp | `5c495a9f5e516386e283fee349e8b5483441bfd7f19087b445ec13ab89f5b86b` |
| f4cf357 | GraphysX_1/Scene.cpp | `ff58807d2650991f72aa2a90625f938c6d23b3d547b6a2b282a910fae61e4c5f` |
| f4cf357 | GraphysX_1/MeshPrimitive.cpp | `9148c4b38d863a8d8d3dfc983f036f176ceef89bd6bd01b43e89980cc022c722` |
| f4cf357 | GraphysX_1/STEntityParam.h | `953e533920de25f347720ec6541ee360dfa4b7c0fa65842c40c8b70112c97027` |
| f4cf357 | Scene3D/App.cpp | `5130c3818ab3e5d60f96f571d09a155006d60c11fc6cb9b9e3fe88081c0337a2` |
| f4cf357 | Scene3D/MainMenuScreen.cpp | `7e88f7e7da1e6f1974173cf8c811263f9f6f3a66b68a39049b1f667aa52aa619` |
| e113a1a | GraphysX/SceneEditor.cpp | `af315a4ffbe0be9899a8d791684c688985355ab36b3c621f9ad69aa56822eab6` |
| e113a1a | GfxNet/scEditor.cpp | `731c6503eafc146a9b104504b1f788aa32669604aa8cf85c090597bd8e5f3025` |
