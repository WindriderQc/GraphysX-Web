import { Box3, MathUtils, Vector3 } from "three";
import type { AgentWorldCommand, AgentWorldDefinition, AgentWorldVector3 } from "./agent-world-runtime";
import {
  BIGWAY_BEHAVIOR, BIGWAY_IDS, BIGWAY_MAX_KEYS, BIGWAY_MAX_XML, BIGWAY_POSITION_LIMIT, BIGWAY_ROTATION_LIMIT,
  bigWayTrack, readBigWayXml, writeBigWayXml, type BigWayPaths, type BigWayPose,
} from "./ballz2015-bigway";
import type { PlatformHost } from "./platform-host";

export function mountBigWay(host: PlatformHost, animate: (active: boolean) => void, frame: () => void) {
  const { api } = host;
  const panel = document.createElement("details");
  panel.className = "gx-bigway";
  panel.hidden = true;
  panel.innerHTML = [
    "<summary>Poses BigWay</summary>",
    '<form data-bigway-place>',
    '<label>Cube <select data-bigway-flyer>' + BIGWAY_IDS.map((_, index) => '<option value="' + index + '">Cube ' + (index + 1) + "</option>").join("") + "</select></label>",
    ...["Position", "Rotation"].map(kind =>
      "<fieldset><legend>" + kind + "</legend>" + ["X", "Y", "Z"].map(axis =>
        '<label>' + axis + ' <input data-bigway-coordinate type="number" step="any" required aria-label="' + kind + " " + axis + '"></label>',
      ).join("") + "</fieldset>",
    ),
    '<button type="submit">Placer le cube</button>',
    "</form>",
    '<div class="gx-revival-actions">',
    '<button type="button" data-bigway-capture>Enregistrer la pose</button>',
    '<button type="button" data-bigway-play>Rejouer</button>',
    '<button type="button" data-bigway-import>Importer le XML</button>',
    '<button type="button" data-bigway-export>Exporter le XML</button>',
    "</div>",
    '<input type="file" accept=".xml,application/xml,text/xml" data-bigway-file hidden>',
    '<p data-bigway-status role="status"></p>',
  ].join("");

  const picker = panel.querySelector<HTMLSelectElement>("[data-bigway-flyer]")!;
  const fields = [...panel.querySelectorAll<HTMLInputElement>("[data-bigway-coordinate]")];
  const play = panel.querySelector<HTMLButtonElement>("[data-bigway-play]")!;
  const share = panel.querySelector<HTMLButtonElement>("[data-bigway-export]")!;
  const capture = panel.querySelector<HTMLButtonElement>("[data-bigway-capture]")!;
  const file = panel.querySelector<HTMLInputElement>("[data-bigway-file]")!;
  const status = panel.querySelector<HTMLElement>("[data-bigway-status]")!;
  let generation = 0;
  let worldId: string | undefined;
  let seed: BigWayPose[] = [];
  let paths: BigWayPaths | null = null;

  const ownsScene = () => worldId !== undefined && host.world.getClock().worldId === worldId;
  function readPoses(): BigWayPose[] {
    if (!ownsScene()) throw new Error("La scène BallZ2015 est fermée.");
    return BIGWAY_IDS.map(id => {
      const cube = host.world.getEntityObject(id);
      if (!cube) throw new Error("La formation de huit cubes est incomplète.");
      const { x, y, z } = cube.rotation;
      return {
        position: cube.position.toArray(),
        rotationDegrees: [MathUtils.radToDeg(x), MathUtils.radToDeg(y), MathUtils.radToDeg(z)],
      };
    });
  }

  function setFields() {
    const pose = readPoses()[Number(picker.value)];
    const values = [...pose.position, ...pose.rotationDegrees];
    fields.forEach((input, index) => { input.value = String(Number(values[index].toFixed(4))); });
  }

  function report() {
    const count = paths ? Math.max(...paths.map(path => path.length)) : 2;
    status.textContent = count + (count === 1 ? " pose" : " poses") + " · 1 s entre deux poses dans l’aperçu Web.";
    capture.disabled = count >= BIGWAY_MAX_KEYS;
    play.disabled = share.disabled = !paths;
  }

  function safely(action: () => void) {
    try { action(); }
    catch (error) { status.textContent = error instanceof Error ? error.message : "Impossible de modifier la formation."; }
  }

  function editWorld(pose: BigWayPose[] | null, clip: BigWayPaths | null) {
    if (!ownsScene()) throw new Error("La scène BallZ2015 est fermée.");
    const scene = api.exportDocument();
    if (!scene) throw new Error("La scène BallZ2015 est indisponible.");
    const start = host.world.getClock().elapsedSeconds;
    const commands: AgentWorldCommand[] = [];
    BIGWAY_IDS.forEach((id, index) => {
      const entity = scene.entities.find(candidate => candidate.id === id);
      if (!entity) throw new Error("La formation de huit cubes est incomplète.");
      if (entity.behaviors?.some(behavior => behavior.id === BIGWAY_BEHAVIOR)) {
        commands.push({ op: "detach-behavior", id, behaviorId: BIGWAY_BEHAVIOR });
      }
      if (pose) commands.push({ op: "update", id, patch: { transform: pose[index] } });
      if (clip) {
        if (entity.physics?.mode === "static") commands.push({ op: "update", id, patch: { physics: { mode: "kinematic" } } });
        commands.push({ op: "attach-behavior", id, behavior: bigWayTrack(clip[index], start) });
      }
    });
    const result = api.transaction(commands);
    if (!result.ok) throw new Error(result.error ?? "La formation n’a pas pu être modifiée.");
  }

  picker.addEventListener("change", () => safely(setFields));
  panel.addEventListener("toggle", () => frame());
  panel.querySelector("form")!.addEventListener("submit", event => {
    event.preventDefault();
    safely(() => {
      const values = fields.map(input => input.valueAsNumber);
      if (values.some((value, index) => !Number.isFinite(value) ||
        Math.abs(value) > (index < 3 ? BIGWAY_POSITION_LIMIT : BIGWAY_ROTATION_LIMIT))) {
        throw new Error("Entre des coordonnées et des angles valides.");
      }
      const pose = readPoses();
      pose[Number(picker.value)] = {
        position: values.slice(0, 3) as AgentWorldVector3,
        rotationDegrees: values.slice(3) as AgentWorldVector3,
      };
      editWorld(pose, null);
      animate(false);
      report();
      frame();
    });
  });
  capture.addEventListener("click", () => safely(() => {
    const current = readPoses();
    const previous = paths ?? seed.map(pose => [pose, pose]);
    const length = Math.max(...previous.map(path => path.length));
    if (length >= BIGWAY_MAX_KEYS) throw new Error("La formation a atteint 1 024 poses.");
    const recorded = previous.map((path, index) => [
      ...path, ...Array<BigWayPose>(length - path.length).fill(path[path.length - 1]), current[index],
    ]);
    editWorld(current, null);
    paths = recorded;
    animate(false);
    setFields();
    report();
    frame();
  }));
  play.addEventListener("click", () => safely(() => {
    if (!paths) return;
    editWorld(null, paths);
    animate(true);
    report();
    frame();
  }));
  panel.querySelector("[data-bigway-import]")!.addEventListener("click", () => file.click());
  file.addEventListener("change", async () => {
    const selected = file.files?.[0];
    file.value = "";
    if (!selected || !ownsScene()) return;
    const request = ++generation;
    const revision = host.world.getClock().revision;
    try {
      if (selected.size > BIGWAY_MAX_XML) throw new Error("Le fichier XML dépasse 2 Mio.");
      const imported = readBigWayXml(await selected.text());
      if (request !== generation || !ownsScene()) return;
      if (host.world.getClock().revision !== revision) throw new Error("La scène a changé pendant la lecture. Relance l’import.");
      editWorld(imported.map(path => path[0]), null);
      paths = imported;
      animate(false);
      setFields();
      report();
      frame();
    } catch (error) {
      if (request === generation && ownsScene()) {
        status.textContent = error instanceof Error ? error.message : "Impossible de lire le XML.";
      }
    }
  });
  share.addEventListener("click", () => safely(() => {
    if (!paths || !ownsScene()) return;
    const link = document.createElement("a");
    link.href = URL.createObjectURL(new Blob([writeBigWayXml(paths)], { type: "application/xml" }));
    link.download = "Formation-BigWay.xml";
    link.click();
    setTimeout(() => URL.revokeObjectURL(link.href), 0);
  }));

  return {
    panel,
    open() {
      generation++;
      worldId = host.world.getClock().worldId;
      seed = readPoses();
      paths = null;
      picker.value = "0";
      setFields();
      report();
    },
    close() {
      generation++;
      worldId = undefined;
      paths = null;
      seed = [];
      panel.open = false;
    },
    bounds() {
      const bounds = new Box3();
      if (paths) {
        const point = new Vector3();
        for (const poses of paths) for (const pose of poses) bounds.expandByPoint(point.fromArray(pose.position));
        bounds.expandByScalar(1.3);
      }
      return bounds;
    },
    snapshot(scene: AgentWorldDefinition): AgentWorldDefinition {
      const clips = paths;
      if (!clips || !ownsScene()) return scene;
      return {
        ...scene,
        entities: scene.entities.map(entity => {
          const index = entity.id ? BIGWAY_IDS.indexOf(entity.id) : -1;
          if (index < 0) return entity;
          return {
            ...entity,
            transform: { ...entity.transform, ...clips[index][0] },
            physics: entity.physics?.mode === "static" ? { ...entity.physics, mode: "kinematic" } : entity.physics,
            behaviors: [...(entity.behaviors ?? []).filter(behavior => behavior.id !== BIGWAY_BEHAVIOR), bigWayTrack(clips[index])],
          };
        }),
      };
    },
  };
}
