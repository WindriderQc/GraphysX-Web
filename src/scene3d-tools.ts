import { Euler, Matrix4, Vector3 } from "three";
import type { AgentWorldVector3, GraphysXAgentWorldApi } from "./agent-world-runtime";
import { convertLegacyGraphysXXml } from "./agent-world-legacy-xml";
import { STOCKROOM_DOCUMENTS, stockroomXml } from "./stockroom-scenes";
import { editorViews } from "./scene3d-editor";
import "./scene3d-tools.css";

export type TargetAction = "aim" | "move";
export function scene3dTarget(action: TargetAction, from: Vector3, point: Vector3, seconds: number) {
  const distance = from.distanceTo(point);
  if (distance <= .02) return null;
  if (action === "move") {
    // EditorScreen scales a unit step by elapsed milliseconds * .01.
    const step = Math.min(distance, seconds * 10);
    return { position: from.clone().lerp(point, step / distance).toArray() as AgentWorldVector3 };
  }
  // TV3D forward +Z becomes -Z in our reflected world.
  const angles = new Euler().setFromRotationMatrix(new Matrix4().lookAt(from, point, new Vector3(0, 1, 0)));
  return { rotationDegrees: [angles.x, angles.y, angles.z].map(n => n * 180 / Math.PI) as AgentWorldVector3 };
}

export function appendSceneXml(api: GraphysXAgentWorldApi, source: string) {
  const occupied = api.query().map(entity => entity.id);
  const { definition, warnings } = convertLegacyGraphysXXml(source, {}, occupied);
  const entities = definition.entities;
  if (!entities.length) throw new Error("Aucun objet compatible dans ce fichier.");
  const result = api.transaction(entities.map(entity => ({ op: "spawn", entity })));
  if (!result.ok) throw new Error(result.error ?? "Ajout impossible");
  return { ids: entities.map(entity => entity.id!), warnings };
}

export function openScene3dTools(options: {
  container: HTMLElement; selected: string | null; triangles: number; seconds: number; atelier: boolean;
  diagnostics: { axes: boolean; physics: boolean }; toggle: (key: "axes" | "physics") => void;
  view: (name: keyof typeof editorViews) => void; cube: () => void;
  target: (action: TargetAction) => void;
  xml: (xml: string, replace: boolean) => void;
  file: () => void;
}): HTMLDialogElement {
  const dialog = document.createElement("dialog");
  dialog.className = "gx-scene3d-tools";
  dialog.setAttribute("aria-labelledby", "scene3d-heading");
  dialog.innerHTML = `
    <header><h2 id="scene3d-heading">Scene3D</h2><button type="button" data-s3-close>Fermer</button></header>
    <small></small>
    <section data-s3-views><h3>Caméras de l’atelier</h3><div></div></section>
    <section><h3>Inspection · GfxNet</h3>
      <div><button type="button" data-s3-axes>Axes XYZ</button>
      <button type="button" data-s3-physics>Collisions Rapier</button></div>
    </section>
    <section><h3>Assembler des scènes</h3>
      <select aria-label="Scène StockRoom"></select>
      <div><button type="button" data-s3-append>Ajouter à la scène</button>
      <button type="button" data-s3-open>Ouvrir à la place…</button></div>
      <button type="button" data-s3-file>Ajouter un fichier XML…</button>
      <p>Les objets gardent leurs positions. Annuler retire tout le dernier ajout. Enregistre en JSON pour conserver les modèles et les animations.</p>
    </section>
    <section><h3>Commandes de l’éditeur</h3>
      <button type="button" data-s3-cube>Créer un cube à l’origine</button>
      <p data-s3-selection></p>
      <div><button type="button" data-s3-aim>Orienter vers…</button>
      <button type="button" data-s3-move>Avancer d’un pas…</button></div>
    </section>`;
  dialog.querySelector("small")!.textContent = options.triangles.toLocaleString("fr-CA") + " triangles rendus · " + options.seconds.toFixed(1) + " s de simulation";
  const choose = dialog.querySelector("select")!;
  for (const doc of STOCKROOM_DOCUMENTS) choose.append(new Option(doc.label, doc.id));
  const current = () => stockroomXml(STOCKROOM_DOCUMENTS[choose.selectedIndex]);
  const bind = (selector: string, callback: () => void) => {
    dialog.querySelector<HTMLButtonElement>(selector)!.onclick = () => { dialog.close(); callback(); };
  };
  bind("[data-s3-close]", () => {});
  for (const key of ["axes", "physics"] as const) {
    const selector = "[data-s3-" + key + "]";
    dialog.querySelector(selector)!.setAttribute("aria-pressed", String(options.diagnostics[key]));
    bind(selector, () => options.toggle(key));
  }
  bind("[data-s3-append]", () => options.xml(current(), false));
  bind("[data-s3-open]", () => options.xml(current(), true));
  bind("[data-s3-file]", options.file);
  bind("[data-s3-cube]", options.cube);
  dialog.querySelector("[data-s3-selection]")!.textContent = options.selected
    ? options.selected + " · Choisis une commande puis touche une surface dans la vue 3D."
    : "Sélectionne un objet racine pour le déplacer ou l’orienter.";
  for (const action of ["aim", "move"] as const) {
    const selector = "[data-s3-" + action + "]";
    dialog.querySelector<HTMLButtonElement>(selector)!.disabled = !options.selected;
    bind(selector, () => options.target(action));
  }
  dialog.querySelector<HTMLElement>("[data-s3-views]")!.hidden = !options.atelier;
  for (const name of Object.keys(editorViews) as (keyof typeof editorViews)[]) {
    const button = document.createElement("button"); button.type = "button"; button.textContent = editorViews[name].label;
    button.dataset.s3View = name; button.onclick = () => { dialog.close(); options.view(name); };
    dialog.querySelector("[data-s3-views] div")!.append(button);
  }
  dialog.addEventListener("keydown", event => event.stopPropagation());
  dialog.addEventListener("close", () => dialog.remove(), { once: true });
  options.container.append(dialog); dialog.showModal();
  return dialog;
}
