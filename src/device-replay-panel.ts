import { examples, replay, replayLimit, type ReplayTarget } from "./device-replay";

type Result = ReturnType<typeof replay>;

function describe(target: ReplayTarget, result: Result) {
  const lines = ["Étape " + result.step + " / " + result.total];
  if (target === "atmel-rtc") {
    const board = result.rtc.getState();
    lines.push(board.clock.slice(0, 2) + ":" + board.clock.slice(2) + " · P1 0x" + board.portP1.toString(16).padStart(2, "0").toUpperCase());
  } else {
    lines.push(result.connected ? "Identifié" : "Non identifié");
    if (result.lastLoop.length) lines.push("Dernier CSV · " + result.lastLoop.join(", "));
    if (result.rejected) lines.push("CSV ignorés · " + result.rejected);
    if (result.sonar) lines.push("Sonar brut · " + JSON.stringify(result.sonar));
    if (result.lastLine) lines.push("Écran · " + result.lastLine);
    if (result.lamp !== undefined) lines.push("Dernière commande · " + (result.lamp ? "A (ON)" : "a (OFF)"));
    if (result.waiting) lines.push(result.waiting);
  }
  return lines.join("\n");
}

export function mountReplay(panel: HTMLDetailsElement, target: ReplayTarget, available: () => boolean,
  apply: (result: Result) => void, program?: string) {
  const board = target === "atmel-rtc";
  const help = board
    ? "TX suivi de P, SHHMM ou C + sortie + début + fin + état. +60 avance d’une heure. Chaque lecture repart de la mise sous tension."
    : 'Un bloc par ligne, par exemple RX "Hello\\n" ou HEX 48 69 0A. ' + (target === "serialcomm"
      ? "Après huit octets, lire les triplets CSV. SONAR réserve les huit octets suivants."
      : "LED ON ou LED OFF prépare la commande. Une ligne reçue déclenche l’envoi. TIMEOUT simule 20 ms sans ligne.");
  panel.innerHTML = '<summary>' + (program ? "Horaires de CubX · prêts à rejouer" : "Rejouer un échange") + '</summary>' +
    (program ? "<p>Adaptation Web · lumière sur P1.0 et ventilateur sur P1.1. Seules les heures de commutation changent les sorties.</p>" : "") +
    '<p>Simulation locale à 9 600 bauds. Les délais sont indiqués, sans attente réelle. ' + help + '</p>' +
    '<textarea data-replay-text aria-label="Étapes de la simulation" rows="6" spellcheck="false"></textarea>' +
    '<div class="gx-device-actions"><button data-replay-back>Retour</button><button data-replay-next>Un pas</button><button data-replay-run>Tout rejouer</button></div>' +
    '<output data-replay-status role="status"></output><pre data-replay-events></pre>' +
    '<div class="gx-device-actions"><button data-replay-load>Importer</button><button data-replay-save>Exporter</button><button data-replay-example>' +
    (program ? "Horaires CubX" : "Exemple") + '</button></div><input type="file" accept=".txt,text/plain" hidden data-replay-file>';
  const el = <T extends HTMLElement = HTMLElement>(s: string) => panel.querySelector<T>("[data-replay-" + s + "]")!;
  const editor = el<HTMLTextAreaElement>("text"), file = el<HTMLInputElement>("file");
  const status = el("status"), events = el("events");
  let step = 0, change = 0;
  editor.maxLength = replayLimit;
  const reset = () => {
    change++;
    step = 0;
    status.textContent = "Prêt · la lecture remplacera la simulation actuelle.";
    events.textContent = "";
  };
  const seed = () => { editor.value = program ?? examples[target]; reset(); };
  const run = (limit: number) => {
    if (!available()) return;
    change++;
    try {
      const result = replay(target, editor.value, limit);
      apply(result);
      step = result.step;
      status.textContent = describe(target, result);
      events.textContent = result.events.join("\n");
      events.scrollTop = events.scrollHeight;
    } catch (err) {
      status.textContent = (err as Error).message;
    }
  };
  seed();
  if (program) panel.open = true;
  editor.oninput = reset;
  el("example").onclick = seed;
  el("back").onclick = () => run(Math.max(0, step - 1));
  el("next").onclick = () => run(step + 1);
  el("run").onclick = () => run(Infinity);
  el("load").onclick = () => file.click();
  file.onchange = async () => {
    const source = file.files?.[0];
    file.value = "";
    if (!source || !available()) return;
    const id = ++change;
    try {
      if (source.size > replayLimit * 4) throw Error("Fichier trop volumineux.");
      const text = await source.text();
      if (id !== change || !available()) return;
      replay(target, text);
      editor.value = text;
      reset();
    } catch (err) {
      if (id === change && available()) status.textContent = (err as Error).message;
    }
  };
  el("save").onclick = () => {
    if (!available()) return;
    const link = document.createElement("a");
    link.download = target + ".txt";
    link.href = URL.createObjectURL(new Blob([editor.value], { type: "text/plain" }));
    link.click();
    setTimeout(() => URL.revokeObjectURL(link.href), 1000);
  };
}
