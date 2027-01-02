import { mountImpact } from "./impact-app";
import "./impact.css";
import { mountHarbor } from "./harbor-app";
import "./harbor.css";
import { mountArcade } from "./arcade-app";
import { mountSillage } from "./sillage-app";
import { mountRebond } from "./rebond-app";
import { mountDuo } from "./duo-app";
import { mountDecale } from "./decale-app";
import { mountOrbitalShot } from "./orbital-shot-app";
import "./orbital-shot.css";
import { driveGarageRival, duelId } from "./garage-driver";
import { connectLocalGraphysXAgent } from './graphysx-agent-connection';
import { GRAPHYSX_DISCOVERY_TOUR } from "./showroom-journey";
import { AGENT_WORLD_DNA_MAX_GENERATION } from "./agent-world-dna";
import type { ContentCollection } from "./content-collections";
import {
  ARCHIVE_BUILDINGS,
  buildArchiveBuilding,
  composeArchiveBuilding,
} from "./archive-buildings";
import {
  ARCHIVE_MILKYWAY_SCENES,
  archiveMilkyWayBrowseRows,
  buildArchiveMilkyWay,
  composeArchiveMilkyWay,
} from "./archive-milkyway";
import {
  ARCHIVE_PLAYGROUNDS,
  archivePlaygroundBrowseRows,
  buildArchivePlayground,
  composeArchivePlayground,
} from "./archive-playgrounds";
import { composeSkyboxSpiral, frameSkyboxSpiral, SKYBOX_SPIRAL_PROVENANCE } from "./archive-skybox-spiral";
import type { GraphysXAgentWorldApi } from "./agent-world-runtime";
import { showStartupError } from "./startup-error";
import type { KidxApplication } from "./kidx-app";
import type { TenWorkshopApplication } from "./ten-workshop-app";
import type { LlmXApplication } from "./llmx-contracts";
import type { DiskxApplication } from "./diskx-app";
import type { EcosystemApplication } from "./ecosystem-app";
import type { NetxApplication } from "./netx-app";
import type { IslandApplication } from "./island-app";
import type { FirstCreationApplication } from "./first-creation-app";
import type { DnaCreationApplication } from "./dna-creation-app";
import type { CubzMenuApplication } from "./cubz-menu-app";
import type { ImprezaApplication } from "./impreza-app";
import type { FlightxApplication } from "./flightx-app";
import type { MaisonApplication } from "./maison-app";
import type { ArchiveRevivalApplication } from "./archive-revival-app";
import type { SceneBrowser } from "./scene-browser";
import type { LiveAgentPresenceController, LiveAgentPresenceState } from "./live-agent-presence";
import type { LiveMissionRuntimeController, LiveMissionRuntimeState } from "./live-mission-runtime";
import { nestorTopicRequest, type NestorConsoleTopic } from "./showroom-nestor";
import { IDLE_TOUR_STATE, createNestorTourController } from "./nestor-tour";
import type { NestorTourController } from "./nestor-tour";
import { motionIsReduced } from "./platform-theme";
import { archiveReferenceMs } from "./archive-race-records";
import { getArchiveCupRuntimeState, type ArchiveCupCourse } from "./archive-cup";
import { getPersonalGhostState } from "./level-ghosts";
import {
  createHttpProposalProvider,
  describeProposalSource,
  isAllowedSessionProviderUrl,
  proposalProvider,
  setProposalProvider,
  summarizeSceneForProvider,
} from "./coauthor-provider";
import { createHostBridge, parseHostOriginAllowList, type HostBridge } from "./coauthor-host-bridge";
import { meshProposalFocus } from "./mesh-proposal-focus";

import type { CoauthorOutcome } from "./coauthor-proposal";
import { randomPlayerName } from "./player-name";
import {
  ARCHIVE_BALLZ_LEVELS,
  seedArchiveBallzLevels,
  toPlatformRows,
} from "./archive-ballz-levels";
const root = document.querySelector<HTMLDivElement>("#app");

if (!root) {
  throw new Error("App root not found.");
}

const params = new URLSearchParams(window.location.search);
const mode = params.get("host");
// `?scene=<name>` opens a scene held by the scene store instead of the built-in showroom,
// and keeps polling it, so an agent writing to the store changes what is on screen here.
// `?store=<url>` points at a store other than the local default.
const storeScene = params.get("scene");
const explicitStore = params.get("store");

/**
 * The store a production visitor talks to, baked in at build time.
 *
 * Opt-in, and deliberately empty by default. Set `VITE_GRAPHYSX_STORE_URL` when a store is
 * actually reachable from the browser and every visitor gets live sessions, leaderboards and
 * shared ghosts without a `?store=` parameter. Leave it unset and the build behaves exactly
 * as it always has: no probe, no request, no console error.
 *
 * A **same-origin path** (`/store`) is the intended value rather than an absolute URL. It
 * inherits the site's TLS — an `http://` store on an `https://` page is blocked outright as
 * mixed content — it needs no CORS allowlist because it is not cross-origin, and it needs no
 * second certificate. `ops/nginx/graphysx.specialblend.ca` carries the proxy block, and
 * `docs/DEPLOYING_THE_STORE.md` is the runbook.
 */
const configuredStore = (import.meta.env.VITE_GRAPHYSX_STORE_URL ?? "").trim();
const storeUrl = explicitStore ?? (configuredStore || "http://localhost:8788");
// Probing a store that isn't there costs a `net::ERR_CONNECTION_REFUSED` in the console —
// Chromium logs the failed request itself, so no try/catch can swallow it. A deploy with no
// store behind it would show that to every visitor. Probe only when a store was actually
// asked for, configured at build time, or in dev where one is plausibly running.
const wantsStore = Boolean(storeScene || explicitStore || configuredStore || import.meta.env.DEV);

/**
 * Where proposals are composed, if not here.
 *
 * Same shape as the store: opt-in, same-origin by intent, and absent by default. With nothing
 * configured Nestor composes the three demonstrations locally and the page makes no request at
 * all — the roadmap guardrail is explicit that the front door must not require a model, an
 * account or a key. `?propose=<url>` overrides it for a session, which is how the seam gets
 * exercised without a deploy.
 */
const sessionProposalUrl = (params.get("propose") ?? "").trim();
// A session override is attacker-supplied — a crafted link is a link someone can be sent — so it
// must be same-origin or loopback. The build-time value is not checked: whoever built the site
// is already trusted with the whole bundle.
const allowedSessionProposalUrl = sessionProposalUrl
  && isAllowedSessionProviderUrl(sessionProposalUrl, window.location.origin) ? sessionProposalUrl : "";
if (sessionProposalUrl && !allowedSessionProposalUrl) {
  console.warn("Ignoring ?propose= — a session provider must be same-origin or loopback.");
}
const configuredProposalUrl = allowedSessionProposalUrl || (import.meta.env.VITE_GRAPHYSX_PROPOSAL_URL ?? "").trim();
if (configuredProposalUrl) {
  setProposalProvider(createHttpProposalProvider({ url: configuredProposalUrl, label: "Model provider" }));
}
/**
 * Framed by a host page — an AgentX Core page serving the Center under its own origin
 * (docs/NESTOR_PROPOSALS.md, phase 2). The host becomes the provider once it has said hello from
 * an allowed origin: same-origin, the build-time `VITE_GRAPHYSX_HOST_ORIGINS`, or loopback in
 * development only. A framing page from anywhere else gets no answer at all. Top-level pages
 * have no host.
 */
const framedByHost = window.parent !== window;
const hostOriginAllowList = parseHostOriginAllowList(import.meta.env.VITE_GRAPHYSX_HOST_ORIGINS);

// `?session=<id>` joins a live collaboration session on the store. The invitation itself
// arrives in the fragment as `#session=<id>&invite=<code>` — never in the query string,
// because a query string is what gets pasted, bookmarked and sent as a referrer. The client
// exchanges the code for a scoped credential and scrubs the fragment on the way in.
// `?app=<id>` opens one application surface instead of the front door. Today the only one is
// the EV3 lab, whose child-facing strip exists because the editor is unusable at 800x480 by the
// person the lab was built for. This is the seam a second application would use, not a special
// case for EV3 — hence a value, not a boolean.
const appParam = document.documentElement.dataset.mathLabLevel === "numbers" ? "make-ten" : (params.get("app") ?? "").trim();
const localScene = params.get("localScene")?.trim() || null;
const localDraft = params.get("localDraft")?.trim() || null;
const localVersion = params.get("localVersion")?.trim() || null;

const sessionParam = params.get("session");
const liveSessionRequested = Boolean(
  sessionParam || new URLSearchParams(window.location.hash.replace(/^#/, "")).get("session"),
);

/**
 * Exact model colliders resolve asynchronously from their registered asset. Pause before a game
 * load and wait for both layers to say ready so neither gravity nor the rules clock can start
 * while the course is still missing its floor.
 */
async function waitForExactCollider(
  api: GraphysXAgentWorldApi,
  entityId: string,
  expected: "trimesh" | "convex-hull" = "trimesh",
  timeoutMs = 20_000,
): Promise<void> {
  const startedAt = performance.now();
  while (performance.now() - startedAt < timeoutMs) {
    const entity = api.query({ ids: [entityId] })[0];
    if (entity?.asset?.status === "ready" && entity.physics?.collider?.effective === expected) return;
    if (entity?.asset?.status === "error" || entity?.physics?.collider?.error) {
      throw new Error(entity.asset?.error ?? entity.physics?.collider?.error ?? "Exact collider failed to load");
    }
    await new Promise((resolve) => window.setTimeout(resolve, 40));
  }
  throw new Error(`Timed out waiting for ${entityId}'s exact collider`);
}

async function waitForWorld1Assembly(api: GraphysXAgentWorldApi): Promise<void> {
  await Promise.all([
    ...["core", "finish", "hole-1", "hole-2"].map(role => waitForExactCollider(api, "world1-" + role)),
    waitForExactCollider(api, "world1-elevator", "convex-hull"),
  ]);
}

// Opt-in VR entry. Keep the XR factories out of ordinary routes until requested.
if (appParam === "quest3") {
  root.style.position = "fixed";
  root.style.inset = "0";
  void import("./quest3-showcase").then(({ mountQuest3Showcase }) => mountQuest3Showcase(root))
    .catch((error: unknown) => showStartupError(root, error));
} else if (appParam === "vr-lab") {
  root.style.position = "fixed";
  root.style.inset = "0";
  void import("./vr-lab-app").then(({ mountVrLab }) => mountVrLab(root))
    .catch((error: unknown) => showStartupError(root, error));
} else if (mode === "previews" && import.meta.env.DEV) {
  // Restoration-only preview index. The DEV guard removes its archive subtree from builds.
  root.style.position = "fixed";
  root.style.inset = "0";
  void Promise.all([import("./styles.css"), import("./preview-host")]).then(([, { mountPreviewHost }]) => {
    Object.assign(window, { __GRAPHYSX_PREVIEW_HOST__: mountPreviewHost(root) });
  }).catch((error: unknown) => showStartupError(root, error));
} else {
  // Default product: the clean PlatformHost. No param → welcome showroom; `?host=editor`
  // (or `standalone`) opens straight into the Scene Editor on the demo world.
  root.style.position = "fixed";
  root.style.inset = "0";
  const editorFirst = mode === "editor" || mode === "standalone";
  void Promise.all([
    import("./platform-host"),
    import("./showroom-scene"),
    import("./showroom-environment"),
    import("./showroom-welcome"),
    import("./showroom-interaction"),
    import("./showroom-nestor"),
  ]).then(async ([{ PlatformHost }, { composeShowroom }, { mountShowroomEnvironment }, { mountWelcome }, { mountShowroomInteraction }, { createNestorPresenter, isNestorCenterReady }]) => {
    // Declared up front so the host's exit callback can re-arm it; assigned once the
    // showroom is composed below.
    let interaction: ReturnType<typeof mountShowroomInteraction> | null = null;
    let welcome: ReturnType<typeof mountWelcome> | null = null;
    let nestor: ReturnType<typeof createNestorPresenter> | null = null;
    // The Center's end of the bridge to a host page; created once the host exists, framed only.
    let hostBridge: HostBridge | null = null;
    let livePresence: LiveAgentPresenceController | null = null;
    let liveMission: LiveMissionRuntimeController | null = null;
    let tourController: NestorTourController | null = null;
    // The showroom's terrain, water and key light are host-mounted objects rather than scene
    // entities, so loading a stored scene replaces the entities and leaves this behind —
    // a ported village would otherwise sit inside the showroom's hills. Kept so opening a
    // scene can take the showroom down with it.
    let showroomEnvironment: (() => void) | null = null;
    // A campaign race returns to the standings instead of dropping the player at the generic
    // front door. The flag is armed only by Archive Cup launchers and consumed on exit.
    let resumeArchiveCup = false;
    // Editors entered from Browse hold a different world. Their Showroom exit must rebuild
    // the GraphysX welcome scene instead of mounting Nestor's controls over unrelated scene targets.
    let restoreShowroomOnEditorExit = false;
    let editorReturnClock: { worldId: string | null; paused: boolean } | null = null;
    // DOM topics and physical consoles share this guard. A live client owns its operation
    // path and role checks, so Nestor cannot make an unbroadcast local commit while attached.
    let nestorBlockedByLiveSession = (): boolean => false;
    let reassertLiveAuthority: (() => Promise<number>) | null = null;
    let activeShelf: (() => void) | null = null;
    // Call sites express whether showroom interaction is wanted; this one predicate decides
    // whether it is actually legal. In particular, no late navigation callback can re-enable
    // canvas mutations while a live-session snapshot is authoritative.
    let showroomInteractionRequested = false;
    const syncShowroomInteraction = (): void => {
      interaction?.setEnabled(
        showroomInteractionRequested && host.mode === "scene" && !nestorBlockedByLiveSession(),
      );
    };
    const requestShowroomInteraction = (enabled: boolean): void => {
      showroomInteractionRequested = enabled;
      syncShowroomInteraction();
    };
    const dismissTransientShelf = (): void => {
      activeShelf?.();
      activeShelf = null;
    };
    const assertLocalWorldAuthority = (): void => {
      if (nestorBlockedByLiveSession()) {
        throw new Error("Leave the live session before changing worlds");
      }
    };
    type WelcomeVariant = "agentx" | "scene-resume" | "live-observer";
    let mountedWelcomeVariant: WelcomeVariant | null = null;
    const enterEditor = (): void => {
      if (nestorBlockedByLiveSession()) {
        syncFrontDoor();
        return;
      }
      if (host.mode !== "editor") {
        const clock = host.world.getClock(); editorReturnClock = { worldId: clock.worldId, paused: clock.paused };
      }
      restoreShowroomOnEditorExit = false;
      requestShowroomInteraction(false);
      void host.enterEditor().then(() => {
        if (host.mode !== "editor" || nestorBlockedByLiveSession()) return;
        host.api.pause(true); host.editor?.showStudio();
      });
    };
    const enterBrowsedEditor = (onReady?: () => void): void => {
      if (nestorBlockedByLiveSession()) {
        // A composed Browse row may have crossed the async join boundary. Restore the
        // server snapshot instead of leaving that late local composition on screen.
        void reassertLiveAuthority?.();
        syncFrontDoor();
        return;
      }
      restoreShowroomOnEditorExit = true;
      requestShowroomInteraction(false);
      void host.enterEditor().then(() => {
        if (host.mode !== "editor" || nestorBlockedByLiveSession()) return;
        host.api.pause(true);
        const destination = new URLSearchParams(window.location.search);
        if (destination.get("view") === "source" && !destination.has("studio")) host.editor?.setExperience("complete");
        else host.editor?.showStudio();
        onReady?.();
      });
    };
    const frameLoadedStudio = (): void => {
      const initial = host.api.state();
      if (!initial) return;
      void host.editorReady().then(editor => {
        const current = host.api.state();
        if (!editor || host.mode !== "editor" || nestorBlockedByLiveSession() || current?.world.id !== initial.world.id || current.revision !== initial.revision) return;
        editor.showViewport();
        if (current.world.id !== "archive-common-room") host.frameLoadedStudio();
      });
    };
    const personalSceneLocation = (name: string | null, draftKey: string | null = null, versionKey: string | null = null): void => {
      if (nestorBlockedByLiveSession()) return;
      const target = new URL(import.meta.env.BASE_URL, window.location.href);
      target.searchParams.set("host", "editor"); target.searchParams.set("studio", host.editor?.uiState().experience ?? "simple"); target.searchParams.set("paused", "1");
      if (name) target.searchParams.set("localScene", name);
      if (draftKey) target.searchParams.set("localDraft", draftKey);
      if (versionKey) target.searchParams.set("localVersion", versionKey);
      const explicitStore = new URLSearchParams(window.location.search).get("store");
      if (explicitStore) target.searchParams.set("store", explicitStore);
      window.history.replaceState(null, "", target); document.title = (name || (versionKey ? "Autre version" : "Brouillon")) + " · GraphysX";
      returnFromApplicationStudio = true;
    };
    const openPersonalLibrary = (): void => {
      if (nestorBlockedByLiveSession()) { syncFrontDoor(); return; }
      stopNestorTour();
      const fromEditor = host.mode === "editor";
      requestShowroomInteraction(false);
      if (!fromEditor) { welcome?.dispose(); welcome = null; }
      let cancelled = false, opened = false;
      personalLibraryOpen = true; activeShelf = () => { cancelled = true; personalLibraryOpen = false; };
      void import("./personal-scenes-view").then(({ mountPersonalScenes }) => {
        if (cancelled) return;
        const close = mountPersonalScenes(root, {
          onOpen: async (entry, isCurrent) => {
            const initial = host.api.state(), mode = host.mode;
            const ownsOpening = (): boolean => {
              const current = host.api.state();
              return isCurrent() && host.mode === mode && !nestorBlockedByLiveSession() && !sceneBrowser?.session() && current?.world.id === initial?.world.id && current?.revision === initial?.revision;
            };
            const editor = await host.editorReady();
            if (!isCurrent() || !editor) return "L’ouverture a été interrompue.";
            if (nestorBlockedByLiveSession()) return "Quitte la session partagée avant de changer de scène.";
            if (sceneBrowser?.session()) return "Une scène du serveur est ouverte. Ferme-la dans le panneau du serveur avant d’ouvrir une scène locale.";
            if (!ownsOpening()) return "Le monde a changé pendant l’ouverture. Ton travail actuel est conservé.";
            const error = await editor.openPersonalScene(entry, ownsOpening);
            if (error) return error;
            opened = true; personalWorld = true; sceneBrowser?.setEnabled(false);
            welcome?.dispose(); welcome = null; showroomEnvironment?.(); showroomEnvironment = null;
            host.applyEnvironment(); restoreShowroomOnEditorExit = true;
            const loaded = host.api.state();
            await host.enterEditor();
            if (host.mode !== "editor" || nestorBlockedByLiveSession() || host.api.state()?.world.id !== loaded?.world.id || host.api.state()?.revision !== loaded?.revision) return null;
            editor.showStudio(); editor.showViewport(); host.frameLoadedStudio();
            const versionKey = entry.key.startsWith("graphysx.legacy-scene.v1.") ? entry.key : null;
            personalSceneLocation(entry.kind === "scene" && !versionKey ? entry.name : null, entry.kind === "draft" ? entry.key : null, versionKey);
            requestShowroomInteraction(false);
            return null;
          },
          onClose: () => {
            personalLibraryOpen = false; activeShelf = null;
            if (!opened && !fromEditor) remountFrontDoor(".gx-go-personal");
          },
          server: sceneBrowser ? { label: new URL(storeUrl, window.location.href).host, onOpen: () => {
            host.editor?.setExperience("complete"); sceneBrowser?.setEnabled(true);
            const toggle = sceneBrowser?.element.querySelector<HTMLButtonElement>("[data-action=collapse]");
            if (toggle?.getAttribute("aria-expanded") === "false") toggle.click();
          } } : undefined,
        });
        activeShelf = () => { cancelled = true; close(); };
      }).catch((error: unknown) => { personalLibraryOpen = false; if (!cancelled) showStartupError(root, error); });
    };
    /**
     * Asking Nestor for a capability now composes a proposal instead of committing.
     *
     * Both routes go through here — the DOM buttons and clicking a physical console in 3D —
     * so there is exactly one path from "a human asked" to "the scene changed", and it always
     * passes a human decision. Two routes with different safety properties would make "no
     * hidden mutation" a claim about one of them rather than about the product.
     */
    const presentNestor = (topic: NestorConsoleTopic): void => {
      if (nestorBlockedByLiveSession() || !isNestorCenterReady(host.api)) {
        syncFrontDoor();
        return;
      }
      stopNestorTour();
      const showLocally = (): void => {
        const proposal = nestor?.propose(topic);
        welcome?.showOutcome(null);
        if (proposal) welcome?.showProposal(proposal, nestor?.state().proposalStale ?? false);
      };

      const provider = proposalProvider();
      if (!provider) {
        showLocally();
        return;
      }
      // With a provider configured the composing is remote, and everything after it is
      // unchanged: the same card, the same per-line narrowing, the same accept at the same
      // revision. A provider gets no path around the human gate because there is no second
      // path to give it.
      void (async () => {
        const state = host.api.state();
        const observedRevision = state?.revision ?? 0;
        const result = await provider.propose({
          request: nestorTopicRequest(topic),
          revision: observedRevision,
          scene: {
            id: state?.world.id ?? "",
            label: state?.world.label ?? "",
            entities: summarizeSceneForProvider(host.api.query(), 60, [...(state?.selectedIds ?? []), nestor?.state().targetId ?? ""]),
          },
        });
        // A provider that refuses, times out or answers with nonsense must not leave the
        // Center unable to demonstrate itself. Nestor composes locally instead, which is what
        // the product does with no provider at all — the fallback is the default, not a
        // degraded mode.
        if (!result.ok) {
          console.warn(`Proposal provider declined: ${result.reason}`);
          showLocally();
          return;
        }
        const proposal = nestor?.proposeExternal(topic, result.proposal.intent, result.proposal.commands, { expectedRevision: observedRevision });
        welcome?.showOutcome(null);
        if (proposal) welcome?.showProposal(proposal, nestor?.state().proposalStale ?? false);
      })();
    };
    /**
     * A request in the person's own words. Only a provider can answer it — there is no local
     * composition for an arbitrary sentence — so this exists only when one is configured, and
     * a refusal is shown as the provider's sentence rather than falling back to a demonstration
     * nobody asked for. Everything after the reply is the topic path: the same card, the same
     * narrowing, the same accept at the same revision.
     */
    const meshContextTarget = (): { id: string; label: string } | null => {
      const selected = host.world.getSelectedIds();
      const ids = selected.length ? selected : [nestor?.state().targetId ?? ""];
      const entity = host.api.query({ ids }).find(entry => entry.type === "mesh");
      return entity ? { id: entity.id, label: entity.label } : null;
    };
    const focusedMeshContext = (sharedMeshContextId?: string) => {
      if (!sharedMeshContextId) return {};
      const target = meshContextTarget();
      if (target?.id !== sharedMeshContextId) return {};
      const entity = target && host.api.exportDocument()?.entities.find(entry => entry.id === target.id);
      const focus = entity ? meshProposalFocus(entity) : undefined;
      return focus ? { focus } : {};
    };
    const requestNestor = (request: string, sharedMeshContextId?: string): void => {
      const provider = proposalProvider();
      if (!provider) return;
      if (nestorBlockedByLiveSession() || !isNestorCenterReady(host.api)) {
        syncFrontDoor();
        return;
      }
      stopNestorTour();
      welcome?.showOutcome(null);
      welcome?.setRequestBusy(true);
      void (async () => {
        const state = host.api.state();
        const observedRevision = state?.revision ?? 0;
        const result = await provider.propose({
          request,
          revision: observedRevision,
          scene: {
            id: state?.world.id ?? "",
            label: state?.world.label ?? "",
            entities: summarizeSceneForProvider(host.api.query(), 60, [...(state?.selectedIds ?? []), nestor?.state().targetId ?? ""]),
            ...focusedMeshContext(sharedMeshContextId),
          },
        });
        welcome?.setRequestBusy(false);
        if (!result.ok) {
          welcome?.showNotice(result.reason);
          return;
        }
        // Re-checked after the wait: a live session may have attached meanwhile.
        if (nestorBlockedByLiveSession() || !isNestorCenterReady(host.api)) {
          syncFrontDoor();
          return;
        }
        const proposal = nestor?.proposeExternal("request", result.proposal.intent, result.proposal.commands, { expectedRevision: observedRevision });
        if (proposal) welcome?.showProposal(proposal, nestor?.state().proposalStale ?? false);
      })();
    };
    /**
     * A decision on a proposal Core pushed goes back up to the host under the push id the
     * proposal carried, once: Core learns "accepted at revision N" or "discarded" instead of
     * only "shown", and Nestor can say so. A locally composed proposal, or a typed request's
     * reply, carries no push id and is nobody's business upstream. `lastOutcome` outlives the
     * decision (it is what the panel shows), so the same outcome read again is not reported twice.
     */
    let reportedPushId: string | null = null;
    const reportPushOutcome = (outcome: CoauthorOutcome | null): void => {
      const pushId = outcome?.proposal.pushId;
      if (!outcome || !pushId || !hostBridge || pushId === reportedPushId) return;
      reportedPushId = pushId;
      const currentRevision = host.api.state()?.revision ?? 0;
      hostBridge.reportOutcome({
        pushId,
        status: outcome.status,
        proposalId: outcome.proposal.id,
        revision: outcome.status === "accepted" ? outcome.commit?.revision ?? currentRevision : currentRevision,
        ...(outcome.status === "accepted" && outcome.commit ? { commitId: outcome.commit.id } : {}),
        ...(outcome.status === "rejected" ? { reason: outcome.error } : {}),
      });
    };
    const acceptNestorProposal = (): void => {
      // Re-checked at the moment of the decision, not when the card was drawn: a live session
      // may have attached while the person was reading, and that path owns scene operations.
      if (nestorBlockedByLiveSession() || !isNestorCenterReady(host.api)) {
        nestor?.discard();
        reportPushOutcome(nestor?.state().lastOutcome ?? null);
        welcome?.showProposal(null);
        syncFrontDoor();
        return;
      }
      const next = nestor?.accept();
      const outcome = nestor?.state().lastOutcome ?? null;
      reportPushOutcome(outcome);
      welcome?.showProposal(null);
      welcome?.showOutcome(outcome);
      if (next && outcome?.status === "accepted") welcome?.present(next);
    };
    /**
     * Narrowing the proposal redraws it from the presenter rather than from the checkbox that
     * was clicked: the dependency cascade may have taken other rows with it, and the checkbox
     * only knows about itself.
     */
    const toggleNestorProposalCommand = (index: number): void => {
      const updated = nestor?.toggleProposalCommand(index);
      if (updated) welcome?.showProposal(updated, nestor?.state().proposalStale ?? false);
    };
    /**
     * The tour owns the camera while it runs, so anything that would fight it for the camera —
     * asking for a change, leaving the front door — ends it first. It is a guided read of the
     * room, not a mode to get stuck in.
     */
    const startNestorTour = (): void => {
      if (nestorBlockedByLiveSession() || !isNestorCenterReady(host.api)) {
        syncFrontDoor();
        return;
      }
      discardNestorProposal();
      tourController ??= createNestorTourController({
        entityExists: (id) => host.api.query({ ids: [id] }).length === 1,
        focusEntity: (id, stop) => {
          if (!stop.camera) { interaction?.focusEntity(id, true); return; }
          const { position, target, via = [] } = stop.camera;
          host.framePath([...via.map((point) => ({ position: point, target })), { position, target }], motionIsReduced() ? 0 : 2.8);
        },
        // `api.select` sets selectedIds and nothing else — no revision, no history, no export.
        // A tour that authored anything would be a tour that changed the room it is describing.
        highlight: (ids) => { host.api.select(ids); },
        reducedMotion: motionIsReduced,
        onChange: (state) => welcome?.showTour(state),
      });
      welcome?.showTour(tourController.start(GRAPHYSX_DISCOVERY_TOUR));
    };
    const stopNestorTour = (): void => {
      if (!tourController || tourController.state().status !== "running") return;
      host.cancelCameraMove();
      welcome?.showTour(tourController.cancel());
    };
    const discardNestorProposal = (): void => {
      nestor?.discard();
      const outcome = nestor?.state().lastOutcome ?? null;
      reportPushOutcome(outcome);
      welcome?.showProposal(null);
      welcome?.showOutcome(outcome);
    };
    const desiredWelcomeVariant = (): WelcomeVariant => {
      if (nestorBlockedByLiveSession()) return "live-observer";
      return isNestorCenterReady(host.api) ? "agentx" : "scene-resume";
    };
    /**
     * Open one application surface instead of the front door.
     *
     * Loads the starter, frames it, and mounts that application's own controls. The scene is
     * loaded through the ordinary `api.loadStarter`; framing is a host concern and happens here
     * rather than inside the API, which is why calling `loadStarter` from a probe leaves the
     * camera where it was.
     *
     * Keyed by id rather than a boolean because this is the seam a second application uses, not
     * a special case for EV3.
     */
    let appSurface: TenWorkshopApplication | KidxApplication | LlmXApplication | DiskxApplication | EcosystemApplication | NetxApplication | IslandApplication | FirstCreationApplication | DnaCreationApplication | CubzMenuApplication | ImprezaApplication | FlightxApplication | MaisonApplication | ArchiveRevivalApplication | null = null;
    // Application surfaces own the whole play viewport. Keep this separate from the lazy
    // surface module so later host chrome (notably the asynchronously mounted scene browser)
    // can respect the route before the application's import has finished.
    let applicationOpen = false;
    let personalWorld = false;
    let personalLibraryOpen = false;
    let returnFromApplicationStudio = false;
    let sceneBrowser: SceneBrowser | null = null;
    const openApplication = (id: string, initialProfile?: string): boolean => {
      if (id !== "make-ten" && id !== "ev3-lab" && id !== "llmx" && id !== "diskx" && id !== "ecosystem" && id !== "netx" && id !== "island" && id !== "creation" && id !== "dna" && id !== "cubx" && id !== "impreza" && id !== "flightx" && id !== "maison" && id !== "playground" && id !== "dominus" && id !== "tracks" && id !== "ring-field" && id !== "xml-worlds" && id !== "ballz18" && id !== "impact" && id !== "harbor" && id !== "fronde" && id !== "decale" && id !== "arcade" && id !== "sillage" && id !== "rebond" && id !== "duo" && id !== "zombiekiller" && id !== "sky-selector" && id !== "car-selector" && id !== "blender-level1" && id !== "spline-flight" && id !== "gate-studies" && id !== "device-lab" && id !== "native-particles" && id !== "native-games") return false;
      if (applicationOpen) return true;
      applicationOpen = true;
      requestShowroomInteraction(false);
      if (id === "device-lab") {
        showroomEnvironment?.(); showroomEnvironment = null;
        const destination = new URL(import.meta.env.BASE_URL, location.href); destination.searchParams.set("app", id);
        const profile = new URLSearchParams(location.search).get("profile");
        if (profile) destination.searchParams.set("profile", profile);
        if (explicitStore) destination.searchParams.set("store", explicitStore);
        if (profile === "atmel-rtc" && /^#cubx=\d{4}(,\d{4}){4}$/.test(location.hash)) destination.hash = location.hash;
        history.replaceState(null, "", destination.pathname + destination.search + destination.hash);
        void import("./device-lab-app").then(({ mountDeviceLab }) => {
          if (nestorBlockedByLiveSession()) { applicationOpen = false; syncFrontDoor(); return; }
          appSurface = mountDeviceLab(root, host, () => {
            appSurface?.dispose(); appSurface = null; applicationOpen = false; window.location.assign(import.meta.env.BASE_URL);
          }, () => {
            appSurface?.dispose(); appSurface = null; applicationOpen = false; returnFromApplicationStudio = true;
            const destination = new URL(import.meta.env.BASE_URL, location.href); destination.searchParams.set("host", "editor");
            if (explicitStore) destination.searchParams.set("store", explicitStore);
            history.replaceState(null, "", destination.pathname + destination.search);
            sceneBrowser?.setEnabled(!nestorBlockedByLiveSession()); host.applyEnvironment(); enterBrowsedEditor();
            void host.editorReady().then(editor => { if (host.mode === "editor" && matchMedia("(max-width:700px)").matches) editor?.showViewport(); });
          });
        }).catch((error: unknown) => showStartupError(root, error));
        return true;
      }
      if (id === "native-games") {
        // Games can open after the store browser has already mounted on Home.
        // Cede both its chrome and session authority before the app loads its world.
        sceneBrowser?.setEnabled(false);
        showroomEnvironment?.(); showroomEnvironment = null;
        const destination = new URL(import.meta.env.BASE_URL, location.href); destination.searchParams.set("app", id);
        const requested = new URLSearchParams(location.search);
        const profile = initialProfile ?? requested.get("profile"); if (profile) destination.searchParams.set("profile", profile);
        if (profile === "scene3d-suzanne2" && requested.get("gate") === "animated") destination.searchParams.set("gate", "animated");
        if (explicitStore) destination.searchParams.set("store", explicitStore);
        history.replaceState(null, "", destination.pathname + destination.search);
        void import("./native-games-app").then(({ mountNativeGames }) => {
          if (nestorBlockedByLiveSession()) { applicationOpen = false; syncFrontDoor(); return; }
          appSurface = mountNativeGames(root, host, () => {
            appSurface?.dispose(); appSurface = null; applicationOpen = false; window.location.assign(import.meta.env.BASE_URL);
          }, () => {
            appSurface?.dispose(); appSurface = null; applicationOpen = false; returnFromApplicationStudio = true;
            const destination = new URL(import.meta.env.BASE_URL, location.href); destination.searchParams.set("host", "editor");
            if (explicitStore) destination.searchParams.set("store", explicitStore);
            history.replaceState(null, "", destination.pathname + destination.search);
            sceneBrowser?.setEnabled(!nestorBlockedByLiveSession()); host.applyEnvironment(); enterBrowsedEditor();
            frameLoadedStudio();
          });
        }).catch((error: unknown) => showStartupError(root, error));
        return true;
      }
      if (id === "native-particles") {
        showroomEnvironment?.(); showroomEnvironment = null;
        const destination = new URL(import.meta.env.BASE_URL, location.href); destination.searchParams.set("app", id);
        const effect = new URLSearchParams(location.search).get("effect"); if (effect) destination.searchParams.set("effect", effect);
        if (explicitStore) destination.searchParams.set("store", explicitStore);
        history.replaceState(null, "", destination.pathname + destination.search);
        void import("./native-particles-app").then(({ mountNativeParticles }) => {
          if (nestorBlockedByLiveSession()) { applicationOpen = false; syncFrontDoor(); return; }
          appSurface = mountNativeParticles(root, host, () => {
            appSurface?.dispose(); appSurface = null; applicationOpen = false; window.location.assign(import.meta.env.BASE_URL);
          }, () => {
            appSurface?.dispose(); appSurface = null; applicationOpen = false; returnFromApplicationStudio = true;
            const destination = new URL(import.meta.env.BASE_URL, location.href); destination.searchParams.set("host", "editor");
            if (explicitStore) destination.searchParams.set("store", explicitStore);
            history.replaceState(null, "", destination.pathname + destination.search);
            sceneBrowser?.setEnabled(!nestorBlockedByLiveSession()); host.applyEnvironment(); enterBrowsedEditor();
            void host.editorReady().then(editor => { if (host.mode === "editor" && matchMedia("(max-width:700px)").matches) editor?.showViewport(); });
          });
        }).catch((error: unknown) => showStartupError(root, error));
        return true;
      }
      if (id === "gate-studies") {
        showroomEnvironment?.(); showroomEnvironment = null;
        const destination = new URL(import.meta.env.BASE_URL, location.href); destination.searchParams.set("app", id);
        const study = params.get("study"); if (study) destination.searchParams.set("study", study);
        if (explicitStore) destination.searchParams.set("store", explicitStore);
        history.replaceState(null, "", destination.pathname + destination.search);
        void import("./archive-gate-studies-app").then(({ mountGateStudies }) => {
          if (nestorBlockedByLiveSession()) { applicationOpen = false; syncFrontDoor(); return; }
          appSurface = mountGateStudies(root, host, () => {
            appSurface?.dispose(); appSurface = null; applicationOpen = false; window.location.assign(import.meta.env.BASE_URL);
          }, () => {
            appSurface?.dispose(); appSurface = null; applicationOpen = false; returnFromApplicationStudio = true;
            const destination = new URL(import.meta.env.BASE_URL, location.href); destination.searchParams.set("host", "editor");
            if (explicitStore) destination.searchParams.set("store", explicitStore);
            history.replaceState(null, "", destination.pathname + destination.search);
            sceneBrowser?.setEnabled(!nestorBlockedByLiveSession()); host.applyEnvironment(); enterBrowsedEditor(); frameLoadedStudio();
          });
        }).catch((error: unknown) => showStartupError(root, error));
        return true;
      }
      if (id === "blender-level1" || id === "spline-flight") {
        showroomEnvironment?.(); showroomEnvironment = null;
        const destination = new URL(import.meta.env.BASE_URL, location.href); destination.searchParams.set("app", id);
        if (explicitStore) destination.searchParams.set("store", explicitStore);
        history.replaceState(null, "", destination.pathname + destination.search);
        void import("./archive-prototypes-app").then(({ mountArchivePrototypes }) => {
          if (nestorBlockedByLiveSession()) { applicationOpen = false; syncFrontDoor(); return; }
          appSurface = mountArchivePrototypes(root, host, id, () => {
            appSurface?.dispose(); appSurface = null; applicationOpen = false; window.location.assign(import.meta.env.BASE_URL);
          }, () => {
            appSurface?.dispose(); appSurface = null; applicationOpen = false; returnFromApplicationStudio = true;
            const destination = new URL(import.meta.env.BASE_URL, location.href); destination.searchParams.set("host", "editor");
            if (explicitStore) destination.searchParams.set("store", explicitStore);
            history.replaceState(null, "", destination.pathname + destination.search);
            sceneBrowser?.setEnabled(!nestorBlockedByLiveSession()); host.applyEnvironment(); enterBrowsedEditor();
            void host.editorReady().then(editor => { if (host.mode === "editor" && matchMedia("(max-width:700px)").matches) editor?.showViewport(); });
          });
        }).catch((error: unknown) => showStartupError(root, error));
        return true;
      }
      if (id === "sky-selector" || id === "car-selector") {
        showroomEnvironment?.(); showroomEnvironment = null;
        const destination = new URL(import.meta.env.BASE_URL, location.href); destination.searchParams.set("app", id);
        const sky = params.get("sky"); if (sky) destination.searchParams.set("sky", sky);
        if (id === "car-selector" && params.get("terrain") === "tv3d") destination.searchParams.set("terrain", "tv3d");
        if (explicitStore) destination.searchParams.set("store", explicitStore);
        history.replaceState(null, "", destination.pathname + destination.search);
        void import("./archive-selectors-app").then(({ mountArchiveSelectors }) => {
          if (nestorBlockedByLiveSession()) { applicationOpen = false; syncFrontDoor(); return; }
          appSurface = mountArchiveSelectors(root, host, id, () => {
            appSurface?.dispose(); appSurface = null; applicationOpen = false; window.location.assign(import.meta.env.BASE_URL);
          }, () => {
            appSurface?.dispose(); appSurface = null; applicationOpen = false; returnFromApplicationStudio = true;
            const destination = new URL(import.meta.env.BASE_URL, location.href); destination.searchParams.set("host", "editor");
            if (explicitStore) destination.searchParams.set("store", explicitStore);
            history.replaceState(null, "", destination.pathname + destination.search);
            sceneBrowser?.setEnabled(!nestorBlockedByLiveSession()); host.applyEnvironment(); enterBrowsedEditor();
            void host.editorReady().then(editor => { if (host.mode === "editor" && matchMedia("(max-width:700px)").matches) editor?.showViewport(); });
          });
        }).catch((error: unknown) => showStartupError(root, error));
        return true;
      }
      if (id === "impact" || id === "harbor" || id === "fronde" || id === "decale" || id === "arcade" || id === "sillage" || id === "rebond" || id === "duo") {
        showroomEnvironment?.(); showroomEnvironment = null;
        const destination = new URL(import.meta.env.BASE_URL, location.href); destination.searchParams.set("app", id);
        const table = new URLSearchParams(location.search).get("table");
        if (id === "impact" && (table === "banks" || table === "bridge")) destination.searchParams.set("table",table);
        const voyage = new URLSearchParams(location.search).get("voyage");
        if (id === "harbor" && (voyage === "wreck" || voyage === "convoy")) destination.searchParams.set("voyage",voyage);
        const flight = new URLSearchParams(location.search).get("flight");
        if (id === "arcade") {
          const query = new URLSearchParams(location.search);
          for (const key of ["cup", "leg"]) if (query.has(key)) destination.searchParams.set(key, query.get(key)!);
        }
        if (id === "sillage" && flight) destination.searchParams.set("flight", flight);
        if (id === "duo") {
          const params = new URLSearchParams(location.search);
          for (const key of ["deck", "duel"]) if (params.has(key)) destination.searchParams.set(key, params.get(key)!);
        }
        const board = new URLSearchParams(location.search).get("board");
        if (id === "decale" && board) destination.searchParams.set("board", board);
        const mission = new URLSearchParams(location.search).get("mission");
        if (id === "fronde" && mission) destination.searchParams.set("mission",mission);
        if (explicitStore) destination.searchParams.set("store", explicitStore);
        history.replaceState(null, "", destination.pathname + destination.search);
        try {
          const mount = id === "arcade" ? mountArcade : id === "sillage" ? mountSillage : id === "rebond" ? mountRebond : id === "duo" ? mountDuo : id === "decale" ? mountDecale : id === "fronde" ? mountOrbitalShot : id === "impact" ? mountImpact : mountHarbor;
          appSurface = mount(root, host, () => {
            appSurface?.dispose(); appSurface = null; applicationOpen = false; window.location.assign(import.meta.env.BASE_URL);
          }, () => {
            appSurface?.dispose(); appSurface = null; applicationOpen = false; returnFromApplicationStudio = true;
            const destination = new URL(import.meta.env.BASE_URL, location.href); destination.searchParams.set("host", "editor");
            if (explicitStore) destination.searchParams.set("store", explicitStore);
            history.replaceState(null, "", destination.pathname + destination.search);
            sceneBrowser?.setEnabled(!nestorBlockedByLiveSession()); host.applyEnvironment(); enterBrowsedEditor();
            void host.editorReady().then(editor => { if (host.mode === "editor" && matchMedia("(max-width:700px)").matches) editor?.showViewport(); });
          });
        } catch (error) { showStartupError(root, error); }
        return true;
      }
      if (id === "zombiekiller") {
        showroomEnvironment?.(); showroomEnvironment = null;
        const destination = new URL(import.meta.env.BASE_URL, location.href); destination.searchParams.set("app", "zombiekiller");
        const hunt = new URLSearchParams(location.search).get("hunt");
        if (hunt === "breach" || hunt === "siege") destination.searchParams.set("hunt", hunt);
        if (explicitStore) destination.searchParams.set("store", explicitStore);
        history.replaceState(null, "", destination.pathname + destination.search);
        void import("./zombiekiller-app").then(({ mountZombieKiller }) => {
          if (nestorBlockedByLiveSession()) { applicationOpen = false; syncFrontDoor(); return; }
          appSurface = mountZombieKiller(root, host, () => {
            appSurface?.dispose(); appSurface = null; applicationOpen = false; window.location.assign(import.meta.env.BASE_URL);
          }, () => {
            appSurface?.dispose(); appSurface = null; applicationOpen = false; returnFromApplicationStudio = true;
            const destination = new URL(import.meta.env.BASE_URL, location.href); destination.searchParams.set("host", "editor");
            if (explicitStore) destination.searchParams.set("store", explicitStore);
            history.replaceState(null, "", destination.pathname + destination.search);
            sceneBrowser?.setEnabled(!nestorBlockedByLiveSession()); host.applyEnvironment(); enterBrowsedEditor();
            void host.editorReady().then(editor => { if (host.mode === "editor" && matchMedia("(max-width:700px)").matches) editor?.showViewport(); });
          });
        }).catch((error: unknown) => showStartupError(root, error));
        return true;
      }
      if (id === "ballz18") {
        showroomEnvironment?.(); showroomEnvironment = null;
        const destination = new URL(import.meta.env.BASE_URL, location.href); destination.searchParams.set("app", "ballz18");
        if (explicitStore) destination.searchParams.set("store", explicitStore);
        history.replaceState(null, "", destination.pathname + destination.search);
        void import("./ballz18-app").then(({ mountBallz18 }) => {
          if (nestorBlockedByLiveSession()) { applicationOpen = false; syncFrontDoor(); return; }
          appSurface = mountBallz18(root, host, () => {
            appSurface?.dispose(); appSurface = null; applicationOpen = false; window.location.assign(import.meta.env.BASE_URL);
          }, () => {
            appSurface?.dispose(); appSurface = null; applicationOpen = false; returnFromApplicationStudio = true;
            const destination = new URL(import.meta.env.BASE_URL, location.href); destination.searchParams.set("host", "editor");
            if (explicitStore) destination.searchParams.set("store", explicitStore);
            history.replaceState(null, "", destination.pathname + destination.search);
            sceneBrowser?.setEnabled(!nestorBlockedByLiveSession()); host.applyEnvironment(); enterBrowsedEditor();
            void host.editorReady().then(editor => { if (host.mode === "editor" && matchMedia("(max-width:700px)").matches) editor?.showViewport(); });
          });
        }).catch((error: unknown) => showStartupError(root, error));
        return true;
      }
      if (id === "xml-worlds") {
        showroomEnvironment?.(); showroomEnvironment = null;
        void import("./archive-xml-worlds-app").then(({ mountXmlWorlds }) => {
          if (nestorBlockedByLiveSession()) { applicationOpen = false; syncFrontDoor(); return; }
          appSurface = mountXmlWorlds(root, host, () => {
            appSurface?.dispose(); appSurface = null; applicationOpen = false; window.location.assign(import.meta.env.BASE_URL);
          }, () => {
            appSurface?.dispose(); appSurface = null; applicationOpen = false; returnFromApplicationStudio = true;
            const destination = new URL(import.meta.env.BASE_URL, location.href); destination.searchParams.set("host", "editor");
            if (explicitStore) destination.searchParams.set("store", explicitStore);
            history.replaceState(null, "", destination.pathname + destination.search);
            sceneBrowser?.setEnabled(!nestorBlockedByLiveSession()); host.applyEnvironment(); enterBrowsedEditor();
            void host.editorReady().then(editor => { if (host.mode === "editor" && matchMedia("(max-width:700px)").matches) editor?.showViewport(); });
          });
        }).catch((error: unknown) => showStartupError(root, error));
        return true;
      }
      if (id === "tracks" || id === "ring-field") {
        showroomEnvironment?.(); showroomEnvironment = null;
        const load = id === "ring-field"
          ? import("./archive-ring-field-app").then(module => module.mountRingField)
          : import("./archive-tracks-app").then(module => module.mountArchiveTracks);
        void load.then(mount => {
          if (nestorBlockedByLiveSession()) { applicationOpen = false; syncFrontDoor(); return; }
          appSurface = mount(root, host, () => {
            appSurface?.dispose(); appSurface = null; applicationOpen = false; window.location.assign(import.meta.env.BASE_URL);
          }, () => {
            appSurface?.dispose(); appSurface = null; applicationOpen = false; returnFromApplicationStudio = true;
            const destination = new URL(import.meta.env.BASE_URL, location.href); destination.searchParams.set("host", "editor");
            if (explicitStore) destination.searchParams.set("store", explicitStore);
            history.replaceState(null, "", destination.pathname + destination.search);
            sceneBrowser?.setEnabled(!nestorBlockedByLiveSession()); host.applyEnvironment(); enterBrowsedEditor();
            void host.editorReady().then(editor => { if (host.mode === "editor" && matchMedia("(max-width:700px)").matches) editor?.showViewport(); });
          });
        }).catch((error: unknown) => showStartupError(root, error));
        return true;
      }
      if (id === "playground" || id === "dominus") {
        showroomEnvironment?.(); showroomEnvironment = null;
        void import("./archive-revival-app").then(({ mountArchiveRevival }) => {
          if (nestorBlockedByLiveSession()) { applicationOpen = false; syncFrontDoor(); return; }
          appSurface = mountArchiveRevival(root, host, id, () => {
            appSurface?.dispose(); appSurface = null; applicationOpen = false;
            window.location.assign(import.meta.env.BASE_URL);
          }, () => {
            appSurface?.dispose(); appSurface = null; applicationOpen = false; returnFromApplicationStudio = true;
            const destination = new URL(import.meta.env.BASE_URL, location.href); destination.searchParams.set("host", "editor");
            if (explicitStore) destination.searchParams.set("store", explicitStore);
            history.replaceState(null, "", destination.pathname + destination.search);
            sceneBrowser?.setEnabled(!nestorBlockedByLiveSession()); host.applyEnvironment(); enterBrowsedEditor();
            void host.editorReady().then(editor => { if (host.mode === "editor" && matchMedia("(max-width: 700px)").matches) editor?.showViewport(); });
          });
        }).catch((error: unknown) => showStartupError(root, error));
        return true;
      }
      if (id === "make-ten") {
        showroomEnvironment?.();
        showroomEnvironment = null;
        void import("./ten-workshop-app").then(({ mountTenWorkshop }) => {
          appSurface = mountTenWorkshop(root, host, () => {
            appSurface?.dispose();
            appSurface = null;
            applicationOpen = false;
            window.location.href = import.meta.env.BASE_URL;
          });
        }).catch((error: unknown) => showStartupError(root, error));
        return true;
      }
      if (id === "cubx") {
        showroomEnvironment?.(); showroomEnvironment = null;
        const cubxView = new URLSearchParams(location.search).get("view");
        const sourceAtmel = cubxView === "atmel", workshop = cubxView === "atelier";
        const launchRevision = host.api.state()?.revision;
        const exitCubx = () => {
            appSurface?.dispose(); appSurface = null;
            window.location.assign(import.meta.env.BASE_URL);
        };
        const studioCubx = () => {
            appSurface?.dispose(); appSurface = null; applicationOpen = false;
            returnFromApplicationStudio = true;
            const studioLocation = new URL(import.meta.env.BASE_URL, window.location.href);
            studioLocation.searchParams.set("host", "editor");
            if (explicitStore) studioLocation.searchParams.set("store", explicitStore);
            history.replaceState(null, "", studioLocation.pathname + studioLocation.search);
            sceneBrowser?.setEnabled(!nestorBlockedByLiveSession());
            host.applyEnvironment();
            enterBrowsedEditor();
            if (workshop || (sourceAtmel && host.api.state()?.world.id === "archive-cubx-atmel-pose")) frameLoadedStudio();
        };
        const mounted = workshop
          ? import("./cubx-workshop-app").then(({ mountCubxWorkshop }) => {
              const current = () => !nestorBlockedByLiveSession() && applicationOpen && host.api.state()?.revision === launchRevision;
              if (!current()) throw new DOMException("World changed before workshop loading", "AbortError");
              return mountCubxWorkshop(root, host, exitCubx, studioCubx, current);
            })
          : sourceAtmel
          ? import("./cubx-atmel-app").then(({ mountCubxAtmel }) => {
              if (nestorBlockedByLiveSession() || !applicationOpen || host.api.state()?.revision !== launchRevision) throw new DOMException("World changed before archive loading", "AbortError");
              return mountCubxAtmel(root, host, exitCubx, studioCubx, () => !nestorBlockedByLiveSession() && applicationOpen);
            })
          : import("./cubz-menu-app").then(({ mountCubzMenu }) => mountCubzMenu(root, host, exitCubx, studioCubx));
        void mounted.then(surface => { appSurface = surface; }).catch((error: unknown) => {
          if (error instanceof DOMException && error.name === "AbortError") { applicationOpen = false; syncFrontDoor(); return; }
          showStartupError(root, error);
        });
        return true;
      }
      if (id === "maison") {
        showroomEnvironment?.(); showroomEnvironment = null;
        if (new URLSearchParams(location.search).get("view") === "source") {
          void Promise.all([import("./archive-worlds"), import("./archive-workbench")]).then(([{ buildArchiveWorld }, { mountArchiveWorkbench }]) => {
            if (nestorBlockedByLiveSession()) { applicationOpen = false; syncFrontDoor(); return; }
            const result = host.api.create(buildArchiveWorld("maison"));
            if (!result.ok) throw new Error(result.error ?? "Impossible d’ouvrir la composition source.");
            applicationOpen = false; returnFromApplicationStudio = true; host.applyEnvironment(); enterBrowsedEditor();
            mountArchiveWorkbench(root, host, "maison");
            void host.editorReady().then(editor => { if (host.mode === "editor" && matchMedia("(max-width: 700px)").matches) editor?.showViewport(); });
          }).catch((error: unknown) => showStartupError(root, error));
        } else {
          void import("./maison-app").then(({ mountMaison }) => {
            if (nestorBlockedByLiveSession()) { applicationOpen = false; syncFrontDoor(); return; }
            appSurface = mountMaison(root, host, () => {
              appSurface?.dispose(); appSurface = null; applicationOpen = false; window.location.assign(import.meta.env.BASE_URL);
            }, () => {
              const selectedModel = host.api.query({ ids: ["maison-kitchen"] })[0]?.visible ? "cuisine-model" : "maison-source-model";
              appSurface?.dispose(); appSurface = null; applicationOpen = false; returnFromApplicationStudio = true;
              const studioLocation = new URL(import.meta.env.BASE_URL, window.location.href); studioLocation.searchParams.set("host", "editor");
              if (explicitStore) studioLocation.searchParams.set("store", explicitStore);
              history.replaceState(null, "", studioLocation.pathname + studioLocation.search);
              sceneBrowser?.setEnabled(!nestorBlockedByLiveSession()); host.applyEnvironment(); enterBrowsedEditor();
              void host.editorReady().then(editor => { if (host.mode !== "editor") return; if (matchMedia("(max-width: 700px)").matches) editor?.showViewport(); else editor?.selectEntity(selectedModel); });
            });
          }).catch((error: unknown) => showStartupError(root, error));
        }
        return true;
      }
      if (id === "flightx" && new URLSearchParams(location.search).get("view") !== "source") {
        showroomEnvironment?.(); showroomEnvironment = null;
        void import("./flightx-app").then(({ mountFlightx }) => {
          appSurface = mountFlightx(root, host, () => {
            appSurface?.dispose(); appSurface = null; applicationOpen = false;
            window.location.assign(import.meta.env.BASE_URL);
          }, () => {
            appSurface?.dispose(); appSurface = null; applicationOpen = false;
            returnFromApplicationStudio = true;
            const studioLocation = new URL(import.meta.env.BASE_URL, window.location.href);
            studioLocation.searchParams.set("host", "editor");
            if (explicitStore) studioLocation.searchParams.set("store", explicitStore);
            history.replaceState(null, "", studioLocation.pathname + studioLocation.search);
            sceneBrowser?.setEnabled(!nestorBlockedByLiveSession());
            host.applyEnvironment(); enterBrowsedEditor();
            if (host.world.getClock().worldId === "archive-flightx") void import("./archive-workbench").then(({ mountArchiveWorkbench }) => {
              if (host.mode === "editor" && host.world.getClock().worldId === "archive-flightx") mountArchiveWorkbench(root, host, "flightx");
            });
            void host.editorReady().then(editor => {
              if (host.mode === "editor" && host.api.query({ ids: ["flight-plane-model"] }).length) {
                if (matchMedia("(max-width: 700px)").matches) editor?.showViewport();
                else editor?.selectEntity("flight-plane-model");
              }
            });
          });
        }).catch((error: unknown) => showStartupError(root, error));
        return true;
      }
      if (id === "flightx") {
        showroomEnvironment?.(); showroomEnvironment = null;
        void Promise.all([import("./archive-worlds"), import("./archive-workbench")]).then(([{ buildArchiveWorld }, { mountArchiveWorkbench }]) => {
          const result = host.api.create(buildArchiveWorld("flightx"));
          if (!result.ok) throw new Error(result.error ?? "Could not open FlightX");
          applicationOpen = false;
          returnFromApplicationStudio = true;
          host.applyEnvironment();
          enterBrowsedEditor(() => {
            if (host.world.getClock().worldId !== "archive-flightx") return;
            const pilot = new URLSearchParams(location.search).get("pilot");
            mountArchiveWorkbench(root, host, "flightx", pilot === "atmel" ? "atmel" : "visit");
            if (pilot === "atmel" || matchMedia("(max-width: 700px)").matches) host.editor?.showViewport();
            else host.editor?.selectEntity("flight-plane-model");
          });
        }).catch((error: unknown) => showStartupError(root, error));
        return true;
      }
      if (id === "impreza") {
        showroomEnvironment?.(); showroomEnvironment = null;
        void import("./impreza-app").then(async ({ mountImpreza }) => {
          appSurface = await mountImpreza(root, host, () => {
            appSurface?.dispose(); appSurface = null;
            window.location.assign(import.meta.env.BASE_URL);
          }, () => {
            appSurface?.dispose(); appSurface = null; applicationOpen = false;
            returnFromApplicationStudio = true;
            const studioLocation = new URL(import.meta.env.BASE_URL, window.location.href);
            studioLocation.searchParams.set("host", "editor");
            if (explicitStore) studioLocation.searchParams.set("store", explicitStore);
            history.replaceState(null, "", studioLocation.pathname + studioLocation.search);
            sceneBrowser?.setEnabled(!nestorBlockedByLiveSession());
            host.applyEnvironment(); enterBrowsedEditor();
            void host.editorReady().then(editor => {
              if (host.mode === "editor" && host.api.query({ ids: ["impreza-player"] }).length) editor?.selectEntity("impreza-player");
            });
          });
        }).catch((error: unknown) => showStartupError(root, error));
        return true;
      }
      if (id === "dna") {
        showroomEnvironment?.();
        showroomEnvironment = null;
        const launchRevision = host.api.state()?.revision;
        void import("./dna-creation-app").then(async ({ mountDnaCreation }) => {
          appSurface = await mountDnaCreation(root, host, () => {
            appSurface?.dispose();
            appSurface = null;
            window.location.assign(import.meta.env.BASE_URL);
          }, params.get("resume") === "1", () => applicationOpen && !nestorBlockedByLiveSession() && host.api.state()?.revision === launchRevision);
        }).catch((error: unknown) => showStartupError(root, error));
        return true;
      }
      if (id === "creation") {
        showroomEnvironment?.();
        showroomEnvironment = null;
        const launchRevision = host.api.state()?.revision;
        void import("./first-creation-app").then(async ({ mountFirstCreation }) => {
          appSurface = await mountFirstCreation(root, host, () => {
            appSurface?.dispose();
            appSurface = null;
            window.location.assign(import.meta.env.BASE_URL);
          }, params.get("resume") === "1", () => applicationOpen && !nestorBlockedByLiveSession() && host.api.state()?.revision === launchRevision);
        }).catch((error: unknown) => showStartupError(root, error));
        return true;
      }
      if (id === "netx") {
        showroomEnvironment?.();
        showroomEnvironment = null;
        void import("./netx-app").then(({ mountNetxApp }) => {
          appSurface = mountNetxApp(root, host, () => {
            appSurface?.dispose();
            appSurface = null;
            applicationOpen = false;
            window.location.search = "";
          });
        }).catch((error: unknown) => showStartupError(root, error));
        return true;
      }
      if (id === "island") {
        showroomEnvironment?.();
        showroomEnvironment = null;
        void import("./island-app").then(({ mountIslandApp }) => {
          appSurface = mountIslandApp(root, host, () => {
            appSurface?.dispose();
            appSurface = null;
            applicationOpen = false;
            window.location.search = "";
          });
        }).catch((error: unknown) => showStartupError(root, error));
        return true;
      }
      if (id === "ecosystem") {
        showroomEnvironment?.();
        showroomEnvironment = null;
        void import("./ecosystem-app").then(({ mountEcosystemApp }) => {
          appSurface = mountEcosystemApp(root, host, () => {
            appSurface?.dispose();
            appSurface = null;
            applicationOpen = false;
            window.location.search = "";
          });
        }).catch((error: unknown) => showStartupError(root, error));
        return true;
      }
      if (id === "diskx") {
        showroomEnvironment?.();
        showroomEnvironment = null;
        void import("./diskx-app").then(({ mountDiskxApp }) => {
          appSurface = mountDiskxApp(root, host, () => {
            appSurface?.dispose();
            appSurface = null;
            applicationOpen = false;
            window.location.search = "";
          });
        }).catch((error: unknown) => showStartupError(root, error));
        return true;
      }
      if (id === "llmx") {
        showroomEnvironment?.();
        showroomEnvironment = null;
        void import("./llmx-app").then(({ mountLlmXApp }) => {
          appSurface = mountLlmXApp(root, host, () => {
            appSurface?.dispose();
            appSurface = null;
            applicationOpen = false;
            window.location.search = "";
          });
        }).catch((error: unknown) => showStartupError(root, error));
        return true;
      }
      void import("./kidx-app").then(({ mountKidxApp }) => {
        appSurface = mountKidxApp(root, host.api, () => {
          appSurface?.dispose();
          appSurface = null;
          applicationOpen = false;
          window.location.search = "";
        }, {
          subscribeFrame: host.subscribeFrame.bind(host),
          frameView: (position, target, seconds) => host.frameView(position, target, seconds),
        });
      }).catch((error: unknown) => showStartupError(root, error));
      return true;
    };

    const mountFrontDoor = (): void => {
      if (appSurface) return;
      welcome?.dispose();
      const variant = desiredWelcomeVariant();
      const agentxDoor = variant === "agentx";
      welcome = mountWelcome(
        root,
        variant === "live-observer" ? undefined : enterEditor,
        agentxDoor ? openGames : undefined,
        agentxDoor ? openBrowse : undefined,
        agentxDoor ? presentNestor : undefined,
        variant,
        agentxDoor
          ? {
            creation: true,
            onOpenKidX: () => { window.location.search = "?app=ev3-lab"; },
            onOpenLlmX: () => { window.location.search = "?app=llmx"; },
            onOpenDiskX: () => { window.location.search = "?app=diskx"; },
            onOpenEcosystem: () => { window.location.search = "?app=ecosystem"; },
            onOpenNetX: () => { window.location.search = "?app=netx"; },
            onOpenIsland: () => { window.location.search = "?app=island"; },
            onOpenArchive: () => openBrowse("archive"),
            onOpenPersonalScenes: openPersonalLibrary,
            onNextGeneration: () => {
              if (nestorBlockedByLiveSession()) return;
              const grove = host.api.query({ ids: ["showroom-dna-grove"] })[0];
              if (!grove) {
                welcome?.showDnaStatus("Le bosquet ADN a été retiré. Tu peux en ajouter un dans le Studio.");
                return;
              }
              const generation = (grove.dna?.generation ?? 1) + 1;
              if (generation > AGENT_WORLD_DNA_MAX_GENERATION) {
                welcome?.showDnaStatus("Cette lignée est arrivée à sa dernière génération. Le Studio permet de changer sa graine ou ses paramètres.", grove.dna?.generation);
                return;
              }
              const result = host.api.update(grove.id, { dna: { generation }, label: `Evolution Grove · generation ${generation}` });
              if (result.ok) welcome?.showDnaStatus(`ADN · génération ${generation}. Les mutations sont visibles et modifiables dans le Studio.`, generation);
            },
            coauthor: {
              onAccept: acceptNestorProposal,
              onDiscard: discardNestorProposal,
              onToggleCommand: toggleNestorProposalCommand,
              // Only with a provider: the field is otherwise disabled and says why. A host page
              // is a provider-to-be: the field exists and is enabled once the host says hello.
              onRequest: proposalProvider() || hostBridge ? requestNestor : undefined,
              requestEnabled: Boolean(proposalProvider()),
            },
            tour: {
              onStart: startNestorTour,
              onNext: () => welcome?.showTour(tourController?.next() ?? IDLE_TOUR_STATE),
              onPrevious: () => welcome?.showTour(tourController?.previous() ?? IDLE_TOUR_STATE),
              onStop: stopNestorTour,
            },
          }
          : undefined,
      );
      mountedWelcomeVariant = variant;
      if (variant === "live-observer") {
        welcome.observeLiveActivity(livePresence?.state().activity ?? null);
        welcome.observeMission(liveMission?.state() ?? null);
        return;
      }
      if (variant !== "agentx") return;
      welcome.setRequestFocus(meshContextTarget());
      const nestorState = nestor?.state();
      const current = nestorState?.presentation;
      // Returning from the editor should keep the last demonstration's explanation beside
      // the still-inspectable scene change. A freshly recomposed showroom resets below.
      if (current?.topic || current?.error) welcome.present(current);
      // A proposal survives a front-door remount, because the person never answered it. It is
      // redrawn with freshly evaluated staleness: the round trip they just took is exactly the
      // kind of thing that moves the revision out from under it.
      if (nestorState?.proposal) welcome.showProposal(nestorState.proposal, nestorState.proposalStale);
    };
    const focusFrontDoor = (selector = ".gx-go-editor"): void => {
      queueMicrotask(() => document.querySelector<HTMLButtonElement>(selector)?.focus());
    };
    let observedProposalView = "";
    const syncFrontDoor = (): void => {
      if (host.mode === "editor" || !document.querySelector(".gx-welcome")) return;
      if (desiredWelcomeVariant() !== mountedWelcomeVariant) mountFrontDoor();
      welcome?.setRequestFocus(meshContextTarget());
      const current = nestor?.state();
      const view = current?.proposal ? `${current.proposal.id}:${current.proposalStale}` : "";
      if (view !== observedProposalView) {
        observedProposalView = view;
        if (current?.proposal) welcome?.showProposal(current.proposal, current.proposalStale);
      }
    };
    // Rebuild the front door from scratch. Playing a level REPLACES the world, so coming back
    // cannot just mean un-hiding chrome — the showroom's entities are gone and its host-mounted
    // set was torn down with them. Recomposing is the honest "back", and it is cheap because the
    // showroom is ordinary API calls rather than a retained scene.
    const restoreShowroom = (showWelcome = true): void => {
      if (nestorBlockedByLiveSession()) {
        void reassertLiveAuthority?.();
        syncFrontDoor();
        return;
      }
      // Callers can reach here with a welcome card already up (exitEditor mounts one);
      // recomposing must not stack a second card on top of it.
      restoreShowroomOnEditorExit = false;
      personalWorld = false;
      welcome?.dispose();
      welcome = null;
      composeShowroom(host.api);
      host.api.pause(false);
      nestor?.reset();
      host.applyEnvironment();
      showroomEnvironment?.();
      showroomEnvironment = mountShowroomEnvironment(host.scene, host.renderer);
      host.resetFraming();
      requestShowroomInteraction(showWelcome);
      // `?app=<id>` replaces the front door with one application surface. Checked here rather
      // than at boot so it survives the showroom composition that runs first — the app loads its
      // own starter over the top, exactly as a Browse row does.
      if (appParam && openApplication(appParam)) return;
      if (showWelcome) mountFrontDoor();
    };
    // A composed course may replace the world before a later asynchronous asset step fails.
    // Pause across the whole transaction and restore the showroom background (but keep the
    // Games shelf open with its actionable error) on any rejection.
    const loadComposedGame = async (load: () => void | Promise<void>): Promise<void> => {
      assertLocalWorldAuthority();
      host.api.pause(true);
      try {
        await load();
        if (nestorBlockedByLiveSession()) {
          throw new Error("The live session attached while that game was loading");
        }
      } catch (error) {
        if (nestorBlockedByLiveSession()) {
          await reassertLiveAuthority?.();
        } else {
          restoreShowroom(false);
        }
        throw error;
      } finally {
        host.api.pause(false);
      }
    };
    // Chrome only — for backing out of an overlay that never touched the world. The welcome
    // card disposes itself the moment a destination is clicked, so whoever dismisses that
    // destination must put it back or the front door is a dead end.
    const remountFrontDoor = (focusSelector = ".gx-go-editor"): void => {
      activeShelf = null;
      requestShowroomInteraction(true);
      mountFrontDoor();
      focusFrontDoor(focusSelector);
    };
    const openGamesShelf = (showArchiveCup = false): void => {
      stopNestorTour();
      if (nestorBlockedByLiveSession()) {
        mountFrontDoor();
        return;
      }
      requestShowroomInteraction(false);
      void import("./games-shelf").then(({ mountGamesShelf }) => {
        if (nestorBlockedByLiveSession()) {
          requestShowroomInteraction(true);
          mountFrontDoor();
          return;
        }
        const composed = [
          { id: "arcade-tour", label: "Tour arcade", meta: "7 jeux · 3 coupes · 21 défis · progression locale", play: (): Promise<void> => { openApplication("arcade"); return Promise.resolve(); } },
          { id: "archive-native-games", label: "Petits jeux · les versions d’origine", meta: "9 profils C++/C#/Unity · objectifs, HUD et caméras · accès au Studio", play: (): Promise<void> => { openApplication("native-games"); return Promise.resolve(); } },
          { id: "archive-sillage", label: "Sillage · Playground", meta: "Pilotage · 3 parcours · Studio", play: (): Promise<void> => { openApplication("sillage"); return Promise.resolve(); } },
          { id: "archive-rebond", label: "Rebond · Unity Arena", meta: "Palet · solo ou à deux · Studio", play: (): Promise<void> => { openApplication("rebond"); return Promise.resolve(); } },
          { id: "archive-duo", label: "Duo · Dominus", meta: "Jeu de mémoire · solo ou à deux · Studio", play: (): Promise<void> => { openApplication("duo"); return Promise.resolve(); } },
          { id: "archive-decale", label: "Décale · Common Room", meta: "10 casse-têtes · records · Studio", play: (): Promise<void> => { openApplication("decale"); return Promise.resolve(); } },
          { id: "archive-fronde", label: "Fronde · Voie Lactée", meta: "5 missions orbitales · records · Studio", play: (): Promise<void> => { openApplication("fronde"); return Promise.resolve(); } },
          { id: "archive-harbor", label: "Dominus · Courrier du port", meta: "3 tournées · navettes · records locaux · Studio", play: (): Promise<void> => { openApplication("harbor"); return Promise.resolve(); } },
          { id: "archive-impact", label: "Impact · La table Alien", meta: "3 plateaux · 20 cylindres · records locaux · Studio", play: (): Promise<void> => { openApplication("impact"); return Promise.resolve(); } },
          { id: "archive-zombiekiller", label: "ZombieKiller · La chasse retrouvée", meta: "Cage et textures C++ · trois chasses · records de sauvetage · Studio", play: (): Promise<void> => { openApplication("zombiekiller"); return Promise.resolve(); } },
          { id: "archive-ballz18-ai", label: "BallZ18 · Le circuit IA", meta: "Circuit Blender et cage FBX d’origine · trois tours avec BallAI · accès au Studio", play: (): Promise<void> => { openApplication("ballz18"); return Promise.resolve(); } },
          {
            id: "ballsy-slime",
            label: "Ballsy : la course du volcan",
            meta: "2 joueurs · 2 tours · un géant lance des ballons de slime · clavier, manettes et VR",
            play: () => {
              window.location.assign(`${import.meta.env.BASE_URL}ballsy.html`);
              return new Promise<void>(() => {});
            },
          },
          // Cyber Race 1992 is a separate page with its own renderer, so its row is a link,
          // not a world: it leaves the platform and the page keeps the row busy meanwhile.
          {
            id: "cyber-race-1992",
            label: "Cyber Race 1992",
            meta: "the two-player VR race from The Lawnmower Man  ·  9 boards  ·  story mode  ·  opens its own page",
            play: () => {
              window.location.assign(`${import.meta.env.BASE_URL}cyber-race.html`);
              return new Promise<void>(() => {});
            },
          },
          // Archive courses composed as whole scenes rather than grid levels. Same deal as
          // the garage row in Browse: main.ts supplies them because composing needs the host.
            {
              id: "archive-level3-v2",
              label: "Level 3: Alien Catwalks",
              meta: "exact 20×19 ASCII  ·  178 raised platforms  ·  20 checkpoints  ·  3 laps",
              play: () => loadComposedGame(async () => {
                const { composeArchiveLevel3, frameArchiveLevel3 } = await import("./archive-level3-scene");
                assertLocalWorldAuthority();
                const result = composeArchiveLevel3(host.api);
                if (!result.ok) throw new Error(result.error ?? "Could not compose Archive Level 3");
                host.applyEnvironment();
                frameArchiveLevel3(host);
              }),
            },
            {
              id: "archive-great-slide",
              label: "Great Slide: Gravity Run",
              meta: "Level 0 · 2 portes Web · essai C++ dans Petits jeux",
              play: () => loadComposedGame(async () => {
                  const loaded = host.api.loadStarter("archive-great-slide");
                  if (!loaded.ok) throw new Error(loaded.error ?? "Could not load Great Slide");
                  host.applyEnvironment();
                  await waitForExactCollider(host.api, "great-slide-terrain");
              }),
            },
            {
              id: "archive-suzanne-machinery",
              label: "Suzanne Machinery Run",
              meta: "8 exact recovered meshes  ·  3 moving obstacles  ·  12-point archive route",
              play: () => loadComposedGame(async () => {
                const { composeArchiveSuzanneMachinery, frameArchiveSuzanneMachinery } = await import("./archive-suzanne-machinery-scene");
                assertLocalWorldAuthority();
                const result = composeArchiveSuzanneMachinery(host.api);
                if (!result.ok) throw new Error(result.error ?? "Could not compose Suzanne Machinery Run");
                host.applyEnvironment();
                frameArchiveSuzanneMachinery(host);
                await waitForExactCollider(host.api, "suzanne-machinery-level");
              }),
            },
            {
              id: "archive-suzanne1",
              label: "Suzanne 1: The Pushable Maze",
              meta: "authored 40×40 arena  ·  208 dynamic walls  ·  3 pistons  ·  line gates  ·  3 laps",
              play: () => loadComposedGame(async () => {
                const { composeSuzanne1, frameSuzanne1 } = await import("./archive-suzanne1-scene");
                assertLocalWorldAuthority();
                const result = composeSuzanne1(host.api);
                if (!result.ok) throw new Error(result.error ?? "Could not compose Suzanne 1");
                host.applyEnvironment();
                frameSuzanne1(host);
              }),
            },
            {
              id: "archive-suzanne2",
              label: "Suzanne 2: Any Two Rings",
              meta: "authored 40×40 arena  ·  315 dynamic walls  ·  15 rings  ·  shipped any-two rule",
              play: () => loadComposedGame(async () => {
                const { composeSuzanne2, frameSuzanne2 } = await import("./archive-suzanne2-scene");
                assertLocalWorldAuthority();
                const result = composeSuzanne2(host.api);
                if (!result.ok) throw new Error(result.error ?? "Could not compose Suzanne 2");
                host.applyEnvironment();
                frameSuzanne2(host);
              }),
            },
            {
              id: "archive-map1",
              label: "Map 1: Gravity Descent",
              meta: "Map1.TVM · descente et porte de mi-parcours Web",
              play: () => loadComposedGame(async () => {
                const { composeArchiveMap1, frameArchiveMap1 } = await import("./archive-map1-scene");
                assertLocalWorldAuthority();
                const result = composeArchiveMap1(host.api);
                if (!result.ok) throw new Error(result.error ?? "Could not compose Map 1");
                host.applyEnvironment();
                frameArchiveMap1(host);
                await waitForExactCollider(host.api, "map1-terrain");
              }),
            },
            {
              id: "archive-level1-2011",
              label: "Level1 2011: The Long Canyon",
              meta: "Level1.TVM · échelle 1:1 · 2 portes Web",
              play: () => loadComposedGame(async () => {
                const { composeArchiveLevel12011, frameArchiveLevel12011 } = await import("./archive-level1-2011-scene");
                assertLocalWorldAuthority();
                const result = composeArchiveLevel12011(host.api);
                if (!result.ok) throw new Error(result.error ?? "Could not compose Level1 2011");
                host.applyEnvironment();
                frameArchiveLevel12011(host);
                await waitForExactCollider(host.api, "level1-terrain");
              }),
            },
            {
              id: "archive-skybox-spiral",
              label: "Skybox Spiral",
              meta: "archive course  ·  16 rings  ·  moving parts  ·  lostvalley sky",
              play: () => loadComposedGame(() => {
                const result = composeSkyboxSpiral(host.api);
                if (!result.ok) throw new Error(result.error ?? "Could not compose Skybox Spiral");
                host.applyEnvironment();
                frameSkyboxSpiral(host);
              }),
            },
            {
              id: "archive-world1",
              label: "World 1",
              meta: "Deux trous décalés · traversée sur l’ascenseur · géométrie TVM originale",
              play: () => loadComposedGame(async () => {
                const { composeArchiveWorld1, frameArchiveWorld1 } = await import("./archive-world1-scene");
                assertLocalWorldAuthority();
                const result = composeArchiveWorld1(host.api);
                if (!result.ok) throw new Error(result.error ?? "Could not compose World 1");
                host.applyEnvironment();
                frameArchiveWorld1(host);
                await waitForWorld1Assembly(host.api);
              }),
            },
          ];

        const composedRound = (id: string, recordId: string = id): ArchiveCupCourse => {
          const course = composed.find((candidate) => candidate.id === id);
          if (!course) throw new Error(`Archive Cup course ${id} is not registered`);
          return {
            ...course,
            recordId,
            referenceMs: archiveReferenceMs(recordId),
            play: async () => {
              resumeArchiveCup = true;
              try {
                await course.play();
              } catch (error) {
                resumeArchiveCup = false;
                throw error;
              }
            },
          };
        };
        const gridRound = (id: string, label: string, meta: string): ArchiveCupCourse => ({
          id,
          recordId: id,
          label,
          meta,
          referenceMs: archiveReferenceMs(id),
          play: () => {
            resumeArchiveCup = true;
            const result = host.api.levels.play(id);
            if (!result.ok) {
              resumeArchiveCup = false;
              throw new Error(result.error ?? `Could not play ${label}`);
            }
          },
        });
        const archiveCup: ArchiveCupCourse[] = [
          gridRound("archive-ballz-level1", "Level 1: Alien Landing", "Alien floor · 3 laps · 20 rings"),
          gridRound("archive-ballz-level2", "Level 2: Checkerboard Crowd", "Checkerboard · 3 laps · 20 rings"),
          composedRound("archive-level3-v2"),
          composedRound("archive-great-slide"),
          composedRound("archive-map1", "graphysx-archive-map1"),
          composedRound("archive-level1-2011", "graphysx-archive-level1-2011"),
          composedRound("archive-suzanne-machinery", "graphysx-archive-suzanne-machinery"),
          composedRound("archive-suzanne1"),
          composedRound("archive-suzanne2"),
        ];

        activeShelf = mountGamesShelf(root, {
          api: host.api,
          composed,
          archiveCup,
          canNavigate: () => !nestorBlockedByLiveSession(),
          openArchiveCup: showArchiveCup,
          // The level is already materialised by the time this fires; the host has switched to
          // play mode on its own. All that is left is taking the showroom's set down so a
          // course is not sitting inside the showroom's hills.
          onPlay: () => {
            activeShelf = null;
            showroomEnvironment?.();
            showroomEnvironment = null;
          },
          onClose: () => remountFrontDoor(".gx-go-games"),
        });
      });
    };
    const openGames = (): void => openGamesShelf(false);
    const openBrowse = (initialCollection: ContentCollection = "creations"): void => {
      stopNestorTour();
      if (nestorBlockedByLiveSession()) {
        mountFrontDoor();
        return;
      }
      requestShowroomInteraction(false);
      void import("./browse-shelf").then(({ mountBrowseShelf }) => {
        if (nestorBlockedByLiveSession()) {
          requestShowroomInteraction(true);
          mountFrontDoor();
          return;
        }
        activeShelf = mountBrowseShelf(root, {
          api: host.api,
          onOpenPersonalScenes: openPersonalLibrary,
          initialCollection,
          canNavigate: () => !nestorBlockedByLiveSession(),
          featuredComposed: {
            id: "nacre-quest3",
            eyebrow: "UNE EXPÉDITION À VIVRE",
            badges: ["Station 3D", "Écran, mobile et VR", "Mission guidée"],
          },
          // The recovered vehicle garage is composed, not a starter definition, so it comes in
          // as a composed row. main.ts supplies it because framing needs the host, which the
          // shelf deliberately does not have.
          composed: [
            {
              id: "nacre-quest3", label: "NACRE · Observatoire orbital",
              openLabel: "Explorer la station",
              summary: "Une station sci-fi à explorer sur écran ou dans votre Quest. Galerie vitrée, réacteur et belvédère planétaire.",
              meta: "Création originale · WebXR · Quest 3",
              open: () => { window.location.assign(import.meta.env.BASE_URL + "?app=quest3"); },
            },
            {
              id: "archive-native-intro",
              label: "ArduinoGUI · Intro Physics",
              openLabel: "Ouvrir l’accueil",
              summary: "Regarde tomber les deux piles sous SkyX. Choisis une capture pour jouer à BallZ, passe aux maths ou ouvre la scène dans le Studio.",
              meta: "C# · 3 niveaux BallZ · Math · 20 corps",
              open: () => { openApplication("native-games", "arduino-intro"); },
            },
            {
              id: "archive-day-night-rig",
              label: "Archive Day / Night Observatory",
              summary: "The recovered atmosphere equations driving two scene-authored sky and HDRI looks over an editable celestial instrument.",
              meta: "12-second cycle  ·  recovered curves  ·  BallZ18 Clear Sky ↔ NightSky",
              open: async () => {
                const { composeArchiveDayNight, frameArchiveDayNight } = await import("./archive-day-night-scene");
                if (nestorBlockedByLiveSession()) return;
                showroomEnvironment?.();
                showroomEnvironment = null;
                const result = composeArchiveDayNight(host.api);
                if (!result.ok) throw new Error(result.error ?? "Could not compose Archive Day / Night Observatory");
                host.applyEnvironment();
                frameArchiveDayNight(host);
                enterBrowsedEditor();
              },
            },
            {
              id: "archive-shadow-room2",
              label: "Salle d’ombres Room2",
              summary: "Explore la salle et la théière du démonstrateur TV3D avec sa caméra d’origine.",
              meta: "HLSL #23 · orbite A/D · scène éditable",
              open: async () => {
                const { composeShadowRoom2, frameShadowRoom2 } = await import("./archive-shadow-room2-scene");
                if (nestorBlockedByLiveSession()) return;
                showroomEnvironment?.();
                showroomEnvironment = null;
                const result = composeShadowRoom2(host.api);
                if (!result.ok) throw new Error(result.error ?? "Could not compose the Room2 shadow scene");
                host.applyEnvironment();
                frameShadowRoom2(host);
                enterBrowsedEditor();
              },
            },
            {
              id: "archive-meshlight-lab",
              label: "Archive meshlight.shade Lab",
              summary: "The recovered parallax, Lyon-specular and diffuse-floor equations beside the platform material reference, using Room 2's exact DDS maps.",
              meta: "source HLSL vendored  ·  selectable v2 material  ·  shadow-kernel adaptation disclosed",
              open: async () => {
                const { composeArchiveMeshlight, frameArchiveMeshlight } = await import("./archive-meshlight-scene");
                if (nestorBlockedByLiveSession()) return;
                showroomEnvironment?.();
                showroomEnvironment = null;
                const result = composeArchiveMeshlight(host.api);
                if (!result.ok) throw new Error(result.error ?? "Could not compose Archive meshlight.shade Lab");
                host.applyEnvironment();
                frameArchiveMeshlight(host);
                enterBrowsedEditor();
              },
            },
            {
              id: "archive-ppl-lab",
              label: "Archive ppl.shade Ring Lab",
              summary: "The recovered ZRing sphere binding with its exact normal/height map, source parallax default and active BallZ tuning.",
              meta: "source HLSL + normal vendored  ·  selectable v2 material  ·  active Anneaux binding",
              open: async () => {
                const { composeArchivePpl, frameArchivePpl } = await import("./archive-ppl-scene");
                if (nestorBlockedByLiveSession()) return;
                showroomEnvironment?.();
                showroomEnvironment = null;
                const result = composeArchivePpl(host.api);
                if (!result.ok) throw new Error(result.error ?? "Could not compose Archive ppl.shade Ring Lab");
                host.applyEnvironment();
                frameArchivePpl(host);
                enterBrowsedEditor();
              },
            },
            // The recovered Nature Lab playgrounds. They open in the editor like any browsed
            // scene, so their simulation vocabulary is selectable and editable.
            // The recovered Voie Lactee vignette. Same shape as the playgrounds: it opens in the
            // editor like any browsed scene.
            {
              id: "archive-scene3d-editor", label: "Scene3D · L’atelier orbital", openLabel: "Ouvrir l’atelier",
              summary: "Fais tomber le cube sur le damier, explore les planètes et assemble les XML de StockRoom dans le Studio.",
              meta: "EditorScreen C++ · cinq scènes à combiner · lumière et relief",
              open: async () => {
                const { scene3dEditorWorld, editorViews } = await import("./scene3d-editor");
                assertLocalWorldAuthority();
                showroomEnvironment?.(); showroomEnvironment = null;
                const result = host.api.create(scene3dEditorWorld());
                if (!result.ok) throw new Error(result.error ?? "Could not open Scene3D");
                host.api.pause(true); host.applyEnvironment();
                host.frameView(editorViews.drop.eye, editorViews.drop.target, 0);
                enterBrowsedEditor();
              },
            },
            {
              id: "archive-world1-studio", label: "World1 · l’assemblage retrouvé",
              openLabel: "Modifier World1",
              summary: "Examine les cinq pièces TVM et les deux trous. Compare la pose d’origine de l’ascenseur au quai, puis simule le trajet adapté et sauvegarde ton parcours.",
              meta: "528 triangles · deux textures originales · ascenseur physique",
              open: async () => {
                const { composeArchiveWorld1, frameArchiveWorld1 } = await import("./archive-world1-scene");
                assertLocalWorldAuthority();
                showroomEnvironment?.(); showroomEnvironment = null;
                host.api.pause(true);
                const result = composeArchiveWorld1(host.api);
                if (!result.ok) throw new Error(result.error ?? "Could not compose World 1");
                host.api.pause(true); host.applyEnvironment();
                await waitForWorld1Assembly(host.api);
                assertLocalWorldAuthority();
                frameArchiveWorld1(host);
                enterBrowsedEditor(); frameLoadedStudio();
              },
            },
            {
              id: "archive-world1-tvm",
              label: "World1 · les cinq pièces TVM",
              openLabel: "Voir les poses TVM",
              summary: "Inspecte les cinq pièces à leur emplacement d’origine, avec l’ascenseur à sa pose de départ. Pour essayer le trajet Web, ouvre Modifier World1.",
              meta: "528 triangles · positions TV3D · scène éditable",
              open: async () => {
                const { buildWorld1TvmAssembly } = await import("./archive-world1-scene");
                assertLocalWorldAuthority();
                showroomEnvironment?.(); showroomEnvironment = null;
                const result = host.api.create(buildWorld1TvmAssembly());
                if (!result.ok) throw new Error(result.error ?? "Could not open World1 TVMs");
                host.api.pause(true); host.applyEnvironment();
                enterBrowsedEditor(); frameLoadedStudio();
              },
            },
            // Complete source-backed archive applications share the Studio world.
            ...([
              { app: "sky-selector", id: "archive-sky-selector", label: "Les cinq ciels · le sélecteur retrouvé", openLabel: "Choisir un ciel", summary: "Cinq cubes tournants et leurs panoramas d’origine. Entre dans un ciel, retrouve le garage sous cette ambiance puis conserve ta scène dans le Studio.", meta: "Clear Blue · SkyX · Clear Night · Lost Valley · Winter" },
              { app: "car-selector", id: "archive-car-selector", label: "Garage Impreza · le sélecteur retrouvé", openLabel: "Inspecter le garage", summary: "Une Impreza, ses quatre roues, son terrain et l’eau du sélecteur C++. Inspecte les modèles, rejoue la chute d’origine puis ouvre ta version dans le Studio.", meta: "Géométrie TVM · relief et médias d’origine · physique et reflets adaptés" },
              { app: "blender-level1", id: "archive-blender-level1", label: "Level1 · le prototype Blender", openLabel: "Explorer Level1", summary: "La surface complète du fichier Blender, sa lampe et sa caméra d’origine. Visite cette maquette puis conserve ta version dans le Studio.", meta: "11 328 triangles évalués · maquette distincte des jeux Level1" },
              { app: "gate-studies", id: "archive-gate-studies", label: "Les portes de Suzanne · études Blender", openLabel: "Rejouer les animations", summary: "Retrouve les trois maquettes avec Suzanne, la fontaine, les obstacles et les mouvements de GateBlock. Visite la caméra Blender et modifie les objets dans le Studio.", meta: "3 scènes · 32 placements · 552 images animées" },
              { app: "spline-flight", id: "archive-spline-flight", label: "Spline · le trajet retrouvé", openLabel: "Suivre l’avion", summary: "L’avion TVM suit les sept points du trajet historique. Compare la ligne d’origine et la boucle actuelle, puis modifie la scène dans le Studio.", meta: "7 points XML · AirplaneLP d’origine · contrôleur et caméra adaptés" },
              { app: "device-lab", id: "archive-device-lab", label: "Laboratoire · entrées et appareils", openLabel: "Explorer les commandes", summary: "Rejoue un échange série dans les deux scènes Unity ou essaie les huit alarmes Atmel. Six profils simulés et un banc 3D à conserver dans le Studio.", meta: "PhysX Robot · BallZ18 · Scene3D · MeArm · AtmelCubx · simulation" },
              { app: "native-games", id: "archive-native-games", label: "Petits jeux · règles et caméras d’origine", openLabel: "Rejouer les sources", summary: "Retrouve les versions C++, C# et Unity : objectifs, compteurs, caméras et formules. Compare les comportements attestés, puis garde ta scène dans le Studio.", meta: "9 profils sources · règles et caméra sauvegardées · adaptations signalées" },
              { app: "native-particles", id: "archive-native-particles", label: "Effets TV3D · la bibliothèque retrouvée", openLabel: "Explorer les effets", summary: "Explosions, traces et animation des émetteurs : compare les sources et les reconstructions, puis conserve tes effets dans le Studio.", meta: "34 variantes · 64 émetteurs · 14 images d’origine · 3 reconstructions explicites" },
              { app: "sillage", id: "archive-sillage", label: "Sillage · Playground", openLabel: "Jouer à Sillage", summary: "Pilote l’avion du Playground dans les astéroïdes. Enchaîne les portes, accélère et vise le centre pour battre ton record.", meta: "3 parcours Web · portes mobiles · Studio" },
              { app: "rebond", id: "archive-rebond", label: "Rebond · Unity Arena", openLabel: "Jouer à Rebond", summary: "Défends ta ligne et dévie le palet autour du pilier. Marque cinq buts contre la machine ou un ami sur le même écran.", meta: "Octogone Unity · jeu Web · Studio" },
              { app: "duo", id: "archive-duo", label: "Duo · Dominus", openLabel: "Jouer à Duo", summary: "Retrouve deux vues du même modèle 3D du port, du camp ou du village. Joue en solo ou à deux sur le même écran.", meta: "18 modèles · 3 plateaux Web · Studio" },
              { app: "decale", id: "archive-decale", label: "Décale · Common Room", openLabel: "Jouer à Décale", summary: "Guide le robot et pousse chaque caisse sur un cercle vert. Trouve le chemin le plus court sur le sol de la salle TV3D.", meta: "10 casse-têtes Web · indices · Studio" },
              { app: "fronde", id: "archive-fronde", label: "Fronde · Voie Lactée", openLabel: "Jouer à Fronde", summary: "Règle l’angle et la puissance de la sonde. Sers-toi de la gravité pour franchir les balises et rejoindre le portail.", meta: "5 missions Web · cartes planétaires d’origine · Studio" },
              { app: "harbor", id: "archive-harbor", label: "Dominus · Courrier du port", openLabel: "Jouer au Courrier du port", summary: "Pilote le remorqueur orange entre les quais de Dominus. Évite les épaves et les navettes pour livrer à temps.", meta: "3 tournées Web · jour et nuit · records locaux" },
              { app: "impact", id: "archive-impact", label: "Impact · La table Alien", openLabel: "Jouer à Impact", summary: "Éjecte les cylindres sans tomber. Les deux piles de l’intro ArduinoGUI deviennent trois défis physiques à ouvrir dans le Studio.", meta: "3 plateaux Web · 20 cylindres C# · records locaux" },
              { app: "zombiekiller", id: "archive-zombiekiller", label: "ZombieKiller · La chasse retrouvée", openLabel: "Jouer à ZombieKiller", summary: "Protège les humains dans les cryptes ou relève deux défis Web dans l’octogone Unity. Conserve ton arène dans le Studio.", meta: "3 chasses · tir, contact, infection · records locaux" },
              { app: "ballz18", id: "archive-ballz18-ai", label: "BallZ18 · Le circuit IA", openLabel: "Rejouer avec BallAI", summary: "Le circuit Blender, la vraie cage de bille et le rival retrouvent le moteur actuel. Boucle trois tours, puis garde ton circuit dans le Studio.", meta: "8 objets d’origine · 7 points Raceline · défi actuel de 3 tours" },
              { app: "xml-worlds", id: "archive-xml-worlds", label: "MyWorld · TestWorld · StockRoom", openLabel: "Explorer les mondes XML", summary: "Explore MyWorld, sa copie, TestWorld et les cinq scènes StockRoom, puis ouvre leurs modèles, corps physiques et animations dans le Studio.", meta: "8 documents d’origine · 47 enregistrements · placements natifs" },
              { app: "ring-field", id: "archive-ring-field", label: "Anneaux · les tracés de BallZ", openLabel: "Explorer les anneaux", summary: "Compare le tracé chargé par BallZ2015 et les deux tables XML retrouvées. Cadre chaque anneau puis ouvre le tracé dans le Studio.", meta: "12 sommets OBJ · deux tables XML · positions d’origine" },
              { app: "tracks", id: "archive-ballz-tracks", label: "BallZ · pistes et maquettes retrouvées", openLabel: "Explorer les pistes", summary: "Neuf descentes jouables sur les maquettes retrouvées. Prends les anneaux, bats ton temps ou compose ta version dans le Studio.", meta: "TVM d’origine · poses natives conservées · défis Web" },
              { app: "playground", id: "archive-threejs-playground", label: "Three.js Playground · la scène retrouvée", openLabel: "Explorer le Playground", summary: "L’avion GLB, trois planètes, les sphères déformées et le terrain du projet d’origine. Ajuste les réglages puis ouvre ta version dans le Studio.", meta: "9 fichiers d’origine · 16 réglages · animations et sauvegarde dans le même moteur" },
              { app: "dominus", id: "archive-dominus", label: "Dominus · les modèles retrouvés", openLabel: "Explorer Dominus", summary: "Explore le port, la bibliothèque de l’éditeur et la galerie des 65 modèles. Emporte la scène dans le Studio.", meta: "Bibliothèque de 61 entrées · 49 objets sources · 10 variantes archivées" },
            ] as const).map(entry => ({ ...entry, open: () => {
              const destination = new URL(import.meta.env.BASE_URL, location.href); destination.searchParams.set("app", entry.app);
              if (explicitStore) destination.searchParams.set("store", explicitStore);
              window.location.assign(destination.href); return new Promise<void>(() => {});
            } })),
            {
              id: "archive-cubz-menu", label: "CubZ · le menu retrouvé",
              openLabel: "Ouvrir le menu 3D",
              summary: "Explore le menu CubZ et l’accueil Atmel. Dans l’atelier CubX, choisis parmi 16 animations et compose ton texte 3D pour le Studio.",
              meta: "CubZ : 3 acteurs TVA · accueil CubX Atmel accessible depuis le menu · géométrie et pivots sources · navigation adaptée",
              open: () => {
                window.location.assign(import.meta.env.BASE_URL + "?app=cubx");
                return new Promise<void>(() => {});
              },
            },
            {
              id: "archive-impreza-worlds", label: "Impreza · les mondes retrouvés",
              openLabel: "Prendre le volant",
              summary: "Conduis l’Impreza dans Atmel et RacinX. Défie un rival ou le chrono sur la Piste Ovale, les tremplins et dans la vallée.",
              meta: "2 CarScene C++ · 3 parcours Web · 5 véhicules · Studio",
              open: () => {
                const destination = new URL(import.meta.env.BASE_URL, window.location.href);
                destination.searchParams.set("app", "impreza");
                if (explicitStore) destination.searchParams.set("store", explicitStore);
                window.location.assign(destination.href);
                return new Promise<void>(() => {});
              },
            },
            ...([
              { world: "maison", id: "archive-maison", label: "Maison & Cuisine", openLabel: "Visiter les deux scènes", summary: "Les volumes Blender retrouvés : deux compositions à visiter, une balade caméra et deux ambiances. La composition brute reste accessible à côté du Studio.", meta: "100 pièces d’origine · deux scènes indépendantes · visite et éclairage actuels" },
              { world: "ballz2015-early", id: "archive-ballz2015-early", label: "BallZ2015 · le premier banc C++", openLabel: "Ouvrir le banc dans le Studio", summary: "Pilote la bille, ramasse les anneaux et touche la plaque Finish pour boucler un tour. Explore les piles, les huit flyers, les planètes et le vol AirplaneLP.", meta: "Prototype C++ · jeu libre et édition" },
              { world: "arena", id: "archive-unity-arena", label: "Unity Arena", summary: "L’arène octogonale et son atlas peint à la main. La scène d’origine ne contenait aucun jeu ni script.", meta: "OBJ + atlas d’origine · caméra source · aucun gameplay inventé" },
              { world: "common-room", id: "archive-common-room", label: "Common Room · salle et ciel", summary: "Explore séparément la salle room.tvm et le dôme sky.tvm avec leurs textures DDS d’origine. Les deux composants sont éditables dans le Studio.", meta: "250 triangles dans la salle · 1 200 dans le ciel · 5 textures DDS" },
              { world: "notes", id: "archive-notes", label: "Notes 3D · CubX", summary: "Le bloc spatial de 50 plaques et son ajout séquentiel. Le gestionnaire de texte n’a jamais été retrouvé.", meta: "Composition native · 50 emplacements · ajout, annulation et reprise dans le Studio" },
              { world: "cubz", id: "archive-cubz-tracks", label: "CubZ · étude des pistes TVA", summary: "L’ancienne étude : sept rotations et trois charnières sur des volumes de remplacement. Le menu complet est dans Archives.", meta: "Étude de laboratoire · clés sources · géométrie et pivots adaptés" },
              { world: "flightx", id: "archive-flightx", label: "FlightX · l’avion retrouvé", openLabel: "Choisir un vol", summary: "Pilote le biplan TVM entre les tremplins du garage et les crêtes de RacinX. Essaie les loopings, le Pipe Loop ou le vol libre. Chaque parcours s’ouvre dans le Studio.", meta: "Sept modes actuels · modèles et textures d’origine · source C++ accessible" },
            ] as const).map((entry) => ({
              ...entry,
              open: async () => {
                if (entry.world === "maison" || entry.world === "flightx") {
                  if (nestorBlockedByLiveSession()) return;
                  // Enter through the app route so refresh and the initial camera policy
                  // match a direct visit, rather than retaining the showroom host/options.
                  const destination = new URL(import.meta.env.BASE_URL, window.location.href);
                  destination.searchParams.set("app", entry.world);
                  if (explicitStore) destination.searchParams.set("store", explicitStore);
                  window.location.assign(destination.href);
                  return new Promise<void>(() => {});
                }
                const [{ buildArchiveWorld }, { mountArchiveWorkbench }] = await Promise.all([import("./archive-worlds"), import("./archive-workbench")]);
                if (nestorBlockedByLiveSession()) return;
                if (entry.world === "ballz2015-early") host.api.pause(true);
                const result = host.api.create(buildArchiveWorld(entry.world));
                if (!result.ok) throw new Error(result.error ?? "Could not open archive world");
                if (entry.world === "ballz2015-early") host.api.pause(true);
                showroomEnvironment?.(); showroomEnvironment = null;
                host.applyEnvironment(); enterBrowsedEditor();
                if (entry.world === "ballz2015-early") {
                  const { frameBallz2015Early, BALLZ2015_EARLY_ID } = await import("./ballz2015-early-scene");
                  if (host.mode === "editor" && host.world.getClock().worldId === BALLZ2015_EARLY_ID) frameBallz2015Early(host, "bench");
                } else if (entry.world !== "common-room") mountArchiveWorkbench(root, host, entry.world);
              },
            })),
            // The Math Lab page: a person types the blocks Nestor writes in AgentX and sees the same
            // Math Game picture, with no assistant. It replaced the recovered Math Game screen
            // (archive-math-lab) on 2026-11-07; `formula-field` stays world vocabulary.
            // A separate page, so its row is a link.
            {
              id: "math-lab",
              openLabel: "Ouvrir l’atelier 3D",
              label: "Math Lab",
              summary: "Écris tes formules, de la droite à la surface, et vois-les en 3D avec des curseurs. Sans IA.",
              meta: "lines, tangents, areas, curves c(t), surfaces z = f(x, y)  ·  opens its own page",
              open: () => {
                window.location.assign(`${import.meta.env.BASE_URL}math-lab.html`);
                return new Promise<void>(() => {});
              },
            },
            ...archiveMilkyWayBrowseRows(host.api, () => {
              showroomEnvironment?.();
              showroomEnvironment = null;
              host.applyEnvironment();
              enterBrowsedEditor();
            }),
            ...archivePlaygroundBrowseRows(host.api, () => {
              showroomEnvironment?.();
              showroomEnvironment = null;
              host.applyEnvironment();
              enterBrowsedEditor();
            }),
            {
              id: "family-iss-live",
              label: "ISS Live",
              summary: "The station over the Earth, propagated from the live TLE — geometric track, honest epoch and age, no visibility claims.",
              meta: "real TLE  ·  SGP4 orbit + ground track  ·  Family Earth3D",
              open: async () => {
                const { composeIssLive, mountIssLive, frameIssLive } = await import("./family-iss-scene");
                if (nestorBlockedByLiveSession()) return;
                showroomEnvironment?.();
                showroomEnvironment = null;
                composeIssLive(host.api);
                host.applyEnvironment();
                mountIssLive(host);
                frameIssLive(host);
              },
            },
            {
              id: "archive-garage",
              label: "Archive Garage",
              summary: "Galerie des anciens exports 3DS : Impreza, Cobra et maquette de la Piste Ovale. Pour conduire dans les scènes C++, ouvre Impreza · les mondes retrouvés.",
              meta: "25 entités · galerie statique · distincte des mondes Atmel / RacinX",
              open: async () => {
                const { composeArchiveVehicles, frameArchiveVehicles } = await import("./archive-vehicles-scene");
                if (nestorBlockedByLiveSession()) return;
                showroomEnvironment?.();
                showroomEnvironment = null;
                composeArchiveVehicles(host.api);
                host.applyEnvironment();
                frameArchiveVehicles(host);
                enterBrowsedEditor();
              },
            },
            {
              id: "surfaces-showcase",
              label: "Generative Surfaces",
              summary: "Live Canvas2D sketches — waveform, grid-pulse and plasma — running on in-world screens, a billboard and a curved display, under bloom.",
              meta: "6 entities  ·  5 live surfaces  ·  one shared loop",
              open: async () => {
                const { composeGenerativeSurfaces, frameGenerativeSurfaces } = await import("./surfaces-showcase");
                if (nestorBlockedByLiveSession()) return;
                showroomEnvironment?.();
                showroomEnvironment = null;
                composeGenerativeSurfaces(host.api);
                host.applyEnvironment();
                frameGenerativeSurfaces(host);
                enterBrowsedEditor();
              },
            },
          ],
          // A starter replaces the world, so take the showroom's host-mounted set down with it,
          // then open the loaded scene in the editor — Browse is "load a scene to work on it".
          onOpen: () => {
            activeShelf = null;
            showroomEnvironment?.();
            showroomEnvironment = null;
            host.frameWorld();
            enterBrowsedEditor();
          },
          onClose: () => remountFrontDoor(initialCollection === "archive" ? ".gx-go-archive" : ".gx-go-browse"),
        });
      });
    };
    // These applications own their scene from the first frame. Avoid booting the showroom
    // and its cubemap only to discard them when the app mounts.
    const directSceneApp = (appParam === "make-ten" || appParam === "ev3-lab" || appParam === "creation" || appParam === "dna" || appParam === "cubx" || appParam === "impact" || appParam === "harbor" || appParam === "fronde" || appParam === "decale" || appParam === "arcade" || appParam === "sillage" || appParam === "rebond" || appParam === "duo" || appParam === "impreza" || appParam === "flightx" || appParam === "maison" || appParam === "sky-selector" || appParam === "car-selector" || appParam === "blender-level1" || appParam === "spline-flight" || appParam === "gate-studies" || appParam === "device-lab" || appParam === "native-particles" || appParam === "native-games" || appParam === "ring-field") && !editorFirst && !storeScene && !liveSessionRequested;
    const atelier = editorFirst && params.get("atelier") === "scene3d" && !appParam && !localScene && !localDraft && !localVersion && !storeScene && !liveSessionRequested
      ? await import("./scene3d-editor") : null;
    const host = new PlatformHost(root, {
      world: atelier ? atelier.scene3dEditorWorld() : directSceneApp ? {
        schema: "graphysx.agent-world/v2", id: appParam + "-startup", label: appParam === "make-ten" || appParam === "ev3-lab" ? "KidX" : "GraphysX",
        environment: { background: "#142d38", sky: null }, entities: [],
      } : undefined,
      autoOrbit: appParam !== "impact" && appParam !== "harbor" && appParam !== "fronde" && appParam !== "decale" && appParam !== "arcade" && appParam !== "sillage" && appParam !== "rebond" && appParam !== "duo" && appParam !== "maison" && appParam !== "flightx" && appParam !== "impreza" && appParam !== "cubx" && appParam !== "make-ten" && !motionIsReduced() && !editorFirst && appParam !== "creation" && appParam !== "dna" && appParam !== "ev3-lab" && appParam !== "llmx" && appParam !== "diskx" && appParam !== "ecosystem" && appParam !== "netx",
      autoOrbitSpeed: 0.2,
      editorVisible: editorFirst,
      editorExperience: editorFirst && params.get("studio") !== "simple" ? "complete" : "simple",
      onOpenPersonalScenes: openPersonalLibrary,
      onLocalSceneSaved: name => personalSceneLocation(name),
      // CubX and its living shell are the focal point; the shore and physics stay below.
      framing: atelier ? { position: atelier.editorViews.drop.eye, target: atelier.editorViews.drop.target } : editorFirst ? undefined : { position: [9, 8, 21], target: [0, 4.6, -6.2] },
      // The entry move belongs to the front door only: arriving in the editor or via a
      // screenshot harness should put you where you asked to be, immediately. `?intro=0`
      // opts out. The default welcome approaches slowly; application entry keeps its
      // existing short move. Both use the host's interruptible focus mechanism.
      intro: appParam !== "impact" && appParam !== "harbor" && appParam !== "fronde" && appParam !== "decale" && appParam !== "arcade" && appParam !== "sillage" && appParam !== "rebond" && appParam !== "duo" && appParam !== "maison" && appParam !== "flightx" && appParam !== "impreza" && appParam !== "cubx" && appParam !== "make-ten" && !motionIsReduced() && !editorFirst && appParam !== "creation" && appParam !== "dna" && appParam !== "llmx" && appParam !== "diskx" && appParam !== "ecosystem" && appParam !== "netx" && new URLSearchParams(window.location.search).get("intro") !== "0"
        ? appParam ? true : { durationSeconds: 10, distanceScale: 2.15, azimuthDegrees: 18 }
        : false,
      // `?post=bloom` turns the demo post stack on for any route (bloom + SMAA through the
      // composer). Scenes whose documents carry their own `environment.post` keep their
      // tuning either way; this is the demo/preview switch, not a scene setting.
      post: params.get("post") === "bloom",
      // Leaving the editor restores the welcome overlay and hands the pointer back to the
      // showroom, so it is a place you can come back to rather than a one-way door.
      onExitEditor: editorFirst
        ? (localScene || localDraft || localVersion ? () => window.location.assign(import.meta.env.BASE_URL) : undefined)
        : () => {
            const returnClock = editorReturnClock; editorReturnClock = null;
            // A same-page app-to-Studio copy must not replay the captured startup
            // ?app route when the editor's Home action rebuilds the front door.
            if (returnFromApplicationStudio) {
              window.location.assign(import.meta.env.BASE_URL);
              return;
            }
            if (restoreShowroomOnEditorExit) {
              restoreShowroom();
              focusFrontDoor();
              return;
            }
            if (returnClock?.worldId === host.world.getClock().worldId && !nestorBlockedByLiveSession()) host.api.pause(returnClock.paused);
            requestShowroomInteraction(true);
            // Door selection is authoritative: center, live observer, or preserved scene.
            mountFrontDoor();
            focusFrontDoor();
          },
      // Leaving a game returns to the front door rather than to a chrome-less view of the level
      // you just finished, which would be a dead end with no way onward.
      onExitPlay: editorFirst
        ? undefined
        : () => {
            const returnToCup = resumeArchiveCup;
            resumeArchiveCup = false;
            restoreShowroom(!returnToCup);
            if (!returnToCup) focusFrontDoor();
            if (returnToCup) openGamesShelf(true);
          },
      playExitLabel: () => resumeArchiveCup ? "← Archive Cup" : "← GraphysX",
    });
    connectLocalGraphysXAgent(host);
    host.renderer.domElement.addEventListener("pointerdown", stopNestorTour);
    host.renderer.domElement.addEventListener("wheel", stopNestorTour, { passive: true });
    if (framedByHost) {
      hostBridge = createHostBridge({
        selfOrigin: window.location.origin,
        allowedOrigins: hostOriginAllowList,
        // A loopback host is development: the dev server says so; a build decides by whether
        // the Center itself is on loopback, so the public build answers no local page.
        ...(import.meta.env.DEV ? { allowLoopback: true } : {}),
        hostSource: window.parent,
        post: (message, targetOrigin) => window.parent.postMessage(message, targetOrigin),
        // The revision and a bounded summary: ids, types and labels, never the document — the
        // same thing a typed request sends to a provider.
        readState: () => {
          const state = host.api.state();
          if (!state) return null;
          return {
            revision: state.revision,
            scene: { id: state.world.id, label: state.world.label, entities: summarizeSceneForProvider(host.api.query(), 60, [...state.selectedIds, nestor?.state().targetId ?? ""]) },
          };
        },
        onHost: () => {
          // The host composes on its own origin; it takes precedence over a baked-in URL.
          if (hostBridge) setProposalProvider(hostBridge.provider);
          welcome?.setRequestEnabled(true);
          syncFrontDoor();
        },
        /**
         * A proposal Core pushed because Nestor announced an intention in a conversation. The
         * same gate as a typed request's reply — `proposeExternal`, the card, Apply — with two
         * refusals of its own: a Center that is not showing Nestor, and a card already waiting.
         * Replacing a proposal a person is reading with one they did not ask for is not a
         * notification, it is a hijack; the receipt says so and Core tells Nestor.
         */
        onPush: (pushed) => {
          if (!nestor || !welcome || !isNestorCenterReady(host.api)) {
            return { status: "refused", reason: "The Center is not showing Nestor right now." };
          }
          if (nestorBlockedByLiveSession()) {
            return { status: "refused", reason: "A live session owns this scene; Nestor cannot propose here." };
          }
          if (nestor.state().proposal) {
            return { status: "refused", reason: "A proposal is already waiting for a decision." };
          }
          stopNestorTour();
          welcome.showOutcome(null);
          const proposal = nestor.proposeExternal("request", pushed.intent, pushed.commands, {
            actor: pushed.actor,
            expectedRevision: pushed.expectedRevision,
            // Kept with the card so the decision on it can be reported under Core's id.
            pushId: pushed.id,
          });
          const stale = proposal.expectedRevision !== (host.api.state()?.revision ?? 0);
          welcome.showProposal(proposal, stale);
          return { status: "shown", proposalId: proposal.id, stale };
        },
      });
      const bridge = hostBridge;
      window.addEventListener("message", (event) => {
        bridge.receive({ origin: event.origin, source: event.source, data: event.data });
      });
    }
    let welcomeSyncQueued = false;
    let stopRival: (() => void) | undefined;
    let disposeRoom2Camera: (() => void) | undefined;
    let disposeBallWorkbench: (() => void) | undefined;
    let ballWorkbenchGeneration = 0;
    let ballWorkbenchRequested: "ballz2015-early" | "racinx-physics" | "world1" | "common-room" | null = null;
    host.world.subscribeEvents(event => {
      if (event.type === "world.loaded") {
        stopRival?.();
        stopRival = undefined;
        if (["oval", "valley", "ramps"].some(track => event.data.worldId === duelId(track))) {
          stopRival = host.subscribeFrame(() => {
            if (!host.world.getClock().paused) driveGarageRival(host);
          });
        }
        const workbenchId = event.data.worldId === "archive-ballz2015-early" ? "ballz2015-early"
          : event.data.worldId === "archive-racinx-ballz-physics" ? "racinx-physics"
          : event.data.worldId === "archive-world1" || event.data.worldId === "archive-world1-tvm" ? "world1"
          : event.data.worldId === "archive-common-room" ? "common-room" : null;
        if (ballWorkbenchRequested !== workbenchId || event.data.reason === "replace") {
          ballWorkbenchGeneration++;
          disposeBallWorkbench?.();
          disposeBallWorkbench = undefined;
          ballWorkbenchRequested = workbenchId;
        }
        if (workbenchId && !disposeBallWorkbench) {
          const generation = ballWorkbenchGeneration, id = event.data.worldId;
          void import("./archive-workbench").then(({ mountArchiveWorkbench }) => {
            if (!disposeBallWorkbench && generation === ballWorkbenchGeneration &&
              host.world.getClock().worldId === id) {
              disposeBallWorkbench = mountArchiveWorkbench(root, host, workbenchId, workbenchId === "common-room" ? "visit" : "keep");
            }
          }).catch((error: unknown) => showStartupError(root, error));
        }
        const isRoom2 = event.data.worldId === "archive-shadow-room2";
        if (!isRoom2 || event.data.reason === "replace") {
          disposeRoom2Camera?.();
          disposeRoom2Camera = undefined;
        }
        if (isRoom2 && !disposeRoom2Camera) {
          void import("./archive-shadow-room2-scene").then(({ SHADOW_ROOM2_ID, mountShadowRoom2Camera }) => {
            if (!disposeRoom2Camera && host.world.getClock().worldId === SHADOW_ROOM2_ID) disposeRoom2Camera = mountShadowRoom2Camera(root, host);
          }).catch((error: unknown) => showStartupError(root, error));
        }
      }
      if (welcomeSyncQueued) return;
      welcomeSyncQueued = true;
      queueMicrotask(() => {
        welcomeSyncQueued = false;
        syncFrontDoor();
        // The host keeps Core's picture of the scene current, so a pushed proposal is composed
        // against the revision on screen.
        hostBridge?.announce();
      });
    });
    // Selection is ephemeral and intentionally emits no authored world event. Observe it
    // through the existing host loop; never serialize the scene on each frame.
    let observedSelection: string | null = null;
    host.subscribeAfterRender(() => {
      if (!welcome || host.mode === "editor") return;
      const selection = host.world.getSelectedIds().join("\0");
      if (selection === observedSelection) return;
      observedSelection = selection;
      syncFrontDoor();
      hostBridge?.announce();
    });
    Object.assign(window, {
      __GRAPHYSX_HOST__: host,
      __GRAPHYSX__: host.api,
      __GRAPHYSX_AGENT_BRIDGE__: host.bridge,
      // Deterministic, concise game-facing hooks. The full authoring state remains on the API;
      // this projection is biased toward what a player or browser driver needs right now.
      render_game_to_text: () => JSON.stringify({
        coordinateSystem: "right-handed; +x east, +y up, -z north",
        mode: host.mode,
        studio: host.mode === "editor" ? host.editor?.uiState() ?? null : null,
        world: host.api.state()?.world ?? null,
        paused: host.api.state()?.paused ?? false,
        joints: host.api.state()?.joints ?? [],
        run: host.api.rules.status(),
        archiveCup: getArchiveCupRuntimeState(),
        archiveMotion: host.api.query({ tag: "archive-motion" }).map(entity => ({ id: entity.id, position: entity.position, rotationDegrees: entity.rotationDegrees, behaviors: entity.behaviors })),
        personalGhost: getPersonalGhostState(),
        discovery: { tour: tourController?.state() ?? IDLE_TOUR_STATE,
          dnaGeneration: host.api.query({ ids: ["showroom-dna-grove"] })[0]?.dna?.generation ?? null,
          cameraMoving: host.focusing },
        proposalSource: describeProposalSource(),
        nestor: host.api.query({ ids: ["showroom-nestor"] }).length > 0
          ? nestor?.state() ?? null : null,
        livePresence: livePresence?.state() ?? null,
        liveMission: liveMission?.state() ?? null,
        application: appSurface?.state() ?? null,
        atmosphere: host.dayNightState,
        players: host.api.query({ tag: host.api.rules.get()?.presentation?.sourceId === "ballz2015-early" ? "early-bench-player" : "player" }).map((entity) => ({
          id: entity.id,
          position: entity.position,
          velocity: entity.physics?.linearVelocity ?? null,
        })),
      }),
      advanceTime: (milliseconds: number) => {
        if (!Number.isFinite(milliseconds) || milliseconds < 0) {
          throw new RangeError("advanceTime requires non-negative milliseconds");
        }
        if (appSurface) return appSurface.advanceTime(milliseconds);
        // Zero means zero. Positive sub-frame requests intentionally advance the runtime's
        // minimum 1/60 quantum, matching the public `api.step()` contract.
        if (milliseconds === 0) return { ok: true, revision: host.api.state()?.revision ?? 0, value: 0 };
        // Honour the product pause gate (notably while an exact collider is loading).
        // Explicit authoring tests can still call `api.step()` when they intend to override it.
        if (host.api.state()?.paused) return { ok: true, revision: host.api.state()?.revision ?? 0, value: 0 };
        return host.api.step(milliseconds / 1000);
      },
    });

    // Seed the recovered archive levels into the level library on every platform-host route,
    // not just when the Games shelf opens: they are content the whole app should know about, so
    // an agent on ?host=standalone finds them exactly as a visitor browsing Games does. The seed
    // is idempotent and never overwrites a level a visitor has edited.
    seedArchiveBallzLevels(host.api);
    // Provenance is a feature (§11) and the platform is agent-native (§7): what was recovered,
    // what was faithful vs inferred, and what was deliberately NOT revived are all discoverable
    // rather than buried in a source comment. An agent can read why a record was skipped.
    Object.assign(window, {
      __GRAPHYSX_CONTENT__: {
        levels: ARCHIVE_BALLZ_LEVELS,
        buildings: ARCHIVE_BUILDINGS,
        buildBuilding: buildArchiveBuilding,
        composeBuilding: composeArchiveBuilding,
        milkyway: ARCHIVE_MILKYWAY_SCENES,
        buildMilkyWay: buildArchiveMilkyWay,
        composeMilkyWay: composeArchiveMilkyWay,
        playgrounds: ARCHIVE_PLAYGROUNDS,
        buildPlayground: buildArchivePlayground,
        composePlayground: composeArchivePlayground,
        // The first §14.5 course port. Published so an agent (and the smoke) can compose
        // it directly, with its provenance beside it.
        composeSkyboxSpiral: () => composeSkyboxSpiral(host.api),
        // Suzanne 1 — the 40×40 ASCII arena as a composed scene (complement to the
        // machinery run: same family, different record). Lazy like World 1, so the 200 KB
        // decoded arena stays off the boot path until someone opens it.
        // ISS Live — the Family Earth3D adapter over the real TLE. `options` lets a smoke
        // inject {tleText, nowMs} so the gate never touches the network; the returned
        // handle carries setNow/refresh/state for deterministic driving.
        composeIssLive: (options?: import("./family-iss-scene").IssLiveOptions) =>
          import("./family-iss-scene").then(({ composeIssLive, mountIssLive, ISS_PROVENANCE }) => {
            const result = composeIssLive(host.api);
            const live = mountIssLive(host, options);
            return { ...result, live, provenance: ISS_PROVENANCE };
          }),
        composeSuzanne1: () => import("./archive-suzanne1-scene").then(({ composeSuzanne1 }) => composeSuzanne1(host.api)),
        // Suzanne 2 — distinct authored arena and its source-shaped any-two-of-fifteen rule.
        composeSuzanne2: () => import("./archive-suzanne2-scene").then(({ composeSuzanne2, SUZANNE2_PROVENANCE }) => {
          const result = composeSuzanne2(host.api);
          return { ...result, provenance: SUZANNE2_PROVENANCE };
        }),
        // Level 3 — its exact M/r/$ catwalk alphabet, lower Alien02 floor and endpoint LINE
        // gates as a composed v2 race rather than a lossy modern-grid transcription.
        composeArchiveLevel3: () => import("./archive-level3-scene").then(({ composeArchiveLevel3, ARCHIVE_LEVEL3_PROVENANCE }) => {
          const result = composeArchiveLevel3(host.api);
          host.applyEnvironment();
          return { ...result, provenance: ARCHIVE_LEVEL3_PROVENANCE };
        }),
        // The archived atmosphere equations as ordinary scene vocabulary, with the image
        // endpoints and modern observatory adaptation disclosed beside the composer.
        composeArchiveDayNight: () => import("./archive-day-night-scene").then(({ composeArchiveDayNight, DAY_NIGHT_PROVENANCE }) => {
          const result = composeArchiveDayNight(host.api);
          host.applyEnvironment();
          return { ...result, provenance: DAY_NIGHT_PROVENANCE };
        }),
        composeArchiveMeshlight: () => import("./archive-meshlight-scene").then(({ composeArchiveMeshlight, MESHLIGHT_SCENE_PROVENANCE }) => {
          const result = composeArchiveMeshlight(host.api);
          host.applyEnvironment();
          return { ...result, provenance: MESHLIGHT_SCENE_PROVENANCE };
        }),
        composeArchivePpl: () => import("./archive-ppl-scene").then(({ composeArchivePpl, PPL_SCENE_PROVENANCE }) => {
          const result = composeArchivePpl(host.api);
          host.applyEnvironment();
          return { ...result, provenance: PPL_SCENE_PROVENANCE };
        }),
        // World 1 — the first true mesh-world port. Lazy, so the manifest's slab table
        // stays off the boot path until someone actually opens the world.
        composeArchiveWorld1: () => import("./archive-world1-scene").then(({ composeArchiveWorld1, WORLD1_PROVENANCE }) => {
          const result = composeArchiveWorld1(host.api);
          return { ...result, provenance: WORLD1_PROVENANCE };
        }),
        // Map 1 — exact recovered geometry wrapped in an explicitly adapted gravity run.
        composeArchiveMap1: () => import("./archive-map1-scene").then(({ composeArchiveMap1, MAP1_PROVENANCE }) => {
          const result = composeArchiveMap1(host.api);
          return { ...result, provenance: MAP1_PROVENANCE };
        }),
        // Level1 2011 — the largest recovered mesh at 1:1, gameplay explicitly adapted
        // because no archived runtime source loads it.
        composeArchiveLevel12011: () => import("./archive-level1-2011-scene").then(({ composeArchiveLevel12011, LEVEL1_2011_PROVENANCE }) => {
          const result = composeArchiveLevel12011(host.api);
          return { ...result, provenance: LEVEL1_2011_PROVENANCE };
        }),
        skyboxSpiralProvenance: SKYBOX_SPIRAL_PROVENANCE,
        toPlatformRows,
        seed: seedArchiveBallzLevels,
      },
    });
    if (editorFirst && params.get("studio") === "simple" && params.get("paused") !== "0" && !liveSessionRequested && !storeScene) host.api.pause(true);
    if (editorFirst && (localDraft || localVersion) && !liveSessionRequested && !storeScene) {
      personalWorld = true;
      const initial = host.api.state();
      const ownsOpening = (): boolean => host.mode === "editor" && !nestorBlockedByLiveSession() && host.api.state()?.world.id === initial?.world.id && host.api.state()?.revision === initial?.revision;
      void host.editorReady().then(async editor => {
        if (host.mode !== "editor" || nestorBlockedByLiveSession()) return;
        if (!editor || !ownsOpening()) return;
        const error = await editor.openPersonalScene((localDraft || localVersion)!, ownsOpening);
        if (error) { if (!ownsOpening()) return; throw new Error(error); }
        const loaded = host.api.state();
        await host.enterEditor();
        if (host.mode !== "editor" || nestorBlockedByLiveSession() || host.api.state()?.world.id !== loaded?.world.id || host.api.state()?.revision !== loaded?.revision) return;
        editor.showStudio(); editor.showViewport(); host.frameLoadedStudio();
      }).catch((error: unknown) => showStartupError(root, error));
    } else if (editorFirst && localScene && !liveSessionRequested && !storeScene) {
      personalWorld = true;
      const initial = host.api.state();
      const ownsOpening = (): boolean => host.mode === "editor" && !nestorBlockedByLiveSession() && host.api.state()?.world.id === initial?.world.id && host.api.state()?.revision === initial?.revision;
      void host.editorReady().then(async editor => {
        if (!editor || !ownsOpening()) return;
        const error = await editor.openPersonalScene("graphysx.agent-world.v2." + localScene, ownsOpening);
        if (error) { if (!ownsOpening()) return; throw new Error(error); }
        // Loading a player-tagged document activates the shared Play surface. A
        // personal Studio URL explicitly owns the opening surface, just as the
        // Mes créations callback does after loading the same saved document.
        const loaded = host.api.state();
        await host.enterEditor();
        if (host.mode !== "editor" || nestorBlockedByLiveSession() || host.api.state()?.world.id !== loaded?.world.id || host.api.state()?.revision !== loaded?.revision) return;
        document.title = localScene + " · GraphysX";
        host.api.pause(params.get("paused") === "1" ? true : params.get("paused") === "0" ? false : initial?.paused ?? true);
        editor.showStudio(); editor.showViewport();
        if (loaded?.world.id !== "archive-common-room") host.frameLoadedStudio();
      }).catch((error: unknown) => showStartupError(root, error));
    } else if (directSceneApp) {
      openApplication(appParam);
    } else if (!editorFirst) {
      composeShowroom(host.api);
      host.applyEnvironment();
      showroomEnvironment = mountShowroomEnvironment(host.scene, host.renderer);
      interaction = mountShowroomInteraction({
        renderer: host.renderer,
        camera: host.camera,
        scene: host.scene,
        world: host.world,
        api: host.api,
        onNestorTopic: presentNestor,
        // §5's click-to-focus. The host owns the camera and orbit controls, so it does the
        // easing; the interaction layer only decides what is worth looking at.
        focusOn: (point, radius, direction) => host.focusOn(point, radius, 1.5, 46, direction),
      });
      nestor = createNestorPresenter({
        api: host.api,
        focusEntity: (id) => interaction?.focusEntity(id, true) ?? false,
      });
      requestShowroomInteraction(true);
      Object.assign(window, { __GRAPHYSX_NESTOR__: nestor });
      // Other applications retain their existing showroom-backed entry. KidX starts above
      // from its own empty world; a rejected lazy import uses the accessible startup recovery.
      if (!appParam || !openApplication(appParam)) mountFrontDoor();
    }
    if (!editorFirst && !appParam && !liveSessionRequested && params.get("library") === "local") openPersonalLibrary();

    // Mounted after the showroom composes so there is always something on screen, and only
    // when a store actually answers: the production deploy is static with no store behind
    // it, and a permanently offline panel on the front door would be noise.
    if (wantsStore) void Promise.all([import("./scene-store-client"), import("./scene-browser")]).then(
      async ([{ createSceneStoreClient }, { mountSceneBrowser }]) => {
        const client = createSceneStoreClient(storeUrl);
        try {
          await client.list();
        } catch {
          if (storeScene) console.warn(`[graphysx] no scene store at ${storeUrl}; staying in the showroom`);
          return;
        }
        // The same server fronts the media library. Pull its manifest now so imported
        // textures/models are registered before anyone opens the editor's library — the
        // refresh is idempotent and the editor re-pulls on demand anyway.
        void import("./agent-world-media").then(({ configureAgentWorldMedia }) => {
          configureAgentWorldMedia(storeUrl, client.token);
          void host.api.media.refresh();
        });
        // Best times, leaderboards and shared ghosts. Configured here and nowhere else:
        // until this runs the results client makes no request at all, which is what keeps a
        // storeless production visitor's console clean. `?actor=` names the player on the
        // board; without one they are anonymous-<n> rather than silently colliding with
        // every other anonymous player on the same board.
        void Promise.all([
          import("./results-client"),
          import("./leaderboard-panel"),
          import("./level-ghosts"),
        ]).then(([resultsClient, { buildLeaderboardPanel }, { createPersonalGhostSession }]) => {
          const player = params.get("actor") ?? randomPlayerName();
          resultsClient.configureResultsClient(storeUrl, client.token, player);
          // Exposed on the same footing as the scene browser and the live-session panel:
          // leaderboards are public read data, so an agent can ask for one, and a smoke can
          // drive the real code rather than guessing a hashed chunk filename. Both globals
          // exist only when a store answered — their absence IS the storeless contract.
          Object.assign(window, {
            __GRAPHYSX_RESULTS__: resultsClient,
            __GRAPHYSX_RESULTS_UI__: { buildLeaderboardPanel, createGhostSession: createPersonalGhostSession },
          });
        });
        const browser = mountSceneBrowser(root, {
          api: host.api,
          client,
          initialScene: liveSessionRequested || personalWorld ? null : storeScene,
          startCollapsed: !editorFirst && !storeScene,
          actor: "browser",
          resetUndoHistory: () => host.world.resetUndoHistory(),
          onSceneOpened: () => {
            restoreShowroomOnEditorExit = true;
            // A stored scene replaces the showroom entirely: take down the host-mounted
            // showroom set, hand the pointer back, and apply the environment the incoming
            // document asked for. The welcome card is showroom copy and does not describe
            // whatever just loaded, so it goes too.
            showroomEnvironment?.();
            showroomEnvironment = null;
            welcome?.dispose();
            welcome = null;
            requestShowroomInteraction(true);
            host.applyEnvironment();
            host.frameWorld();
          },
          // Closing a stored scene is "back to the front door" — the exit that opening
          // took away. The standalone editor routes keep their world; the tab has simply
          // stopped following the store.
          onSceneClosed: () => {
            if (editorFirst) return;
            // When the editor is up its exit callback consumes the stored-scene return flag;
            // otherwise there is no callback to rebuild the showroom for us.
            if (host.mode === "editor") host.exitEditor();
            else restoreShowroom();
          },
        });
        // A play/application route is one coherent surface, not an editor with game controls
        // layered over it. The store can answer after the application is already open, so the
        // browser must cede its chrome here at mount time as well as live-session authority.
        sceneBrowser = browser;
        if (liveSessionRequested || applicationOpen || personalWorld || personalLibraryOpen) browser.setEnabled(false);
        Object.assign(window, { __GRAPHYSX_SCENE_BROWSER__: browser, __GRAPHYSX_SCENE_STORE__: { client, browser } });

        // Live sessions: identity, roles, presence and incremental operations on top of the
        // same store. Loaded only when one was asked for — the panel is meaningless without
        // a session, and the production deploy has no store behind it at all.
        const [
          { createLiveSessionClient, consumeInviteFromLocation },
          { mountLiveSessionPanel },
          { mountLiveMissionPanel },
          { createLiveAgentPresenceController },
          { createLiveMissionRuntime },
        ] = await Promise.all([
          import("./live-session-client"),
          import("./live-session-panel"),
          import("./live-mission-panel"),
          import("./live-agent-presence"),
          import("./live-mission-runtime"),
        ]);
        const invitation = consumeInviteFromLocation(window.location, window.history);
        const joiningSession = invitation?.sessionId ?? sessionParam;
        if (joiningSession) {
          const reflectLivePresence = (state: LiveAgentPresenceState): void => {
            if (mountedWelcomeVariant === "live-observer") welcome?.observeLiveActivity(state.activity);
          };
          const reflectLiveMission = (state: LiveMissionRuntimeState): void => {
            if (mountedWelcomeVariant === "live-observer") welcome?.observeMission(state);
          };
          livePresence = createLiveAgentPresenceController({
            runtime: host.world,
            subscribeFrame: host.subscribeFrame.bind(host),
            onState: reflectLivePresence,
          });
          liveMission = createLiveMissionRuntime({
            runtime: host.world,
            presence: livePresence,
            focusEntity: (id) => interaction?.focusEntity(id, true) ?? false,
            qualityProfile: () => host.qualityProfile.name,
            subscribeFrame: host.subscribeFrame.bind(host),
            onState: reflectLiveMission,
          });
          const liveClient = createLiveSessionClient({
            baseUrl: storeUrl,
            api: host.api,
            events: {
              onStatus: (status) => {
                panel?.setStatus(status);
                missionPanel?.setStatus(status);
                livePresence?.setSession(status.sessionId);
                livePresence?.setConnection(status.connection);
                liveMission?.setSession(status.sessionId);
                liveMission?.setConnection(status.connection);
                liveMission?.syncMissions(status.missions);
                const attached = status.sessionId !== null;
                browser.setEnabled(!attached);
                if (attached) {
                  dismissTransientShelf();
                  restoreShowroomOnEditorExit = false;
                  resumeArchiveCup = false;
                  // A join can resolve after someone entered Editor or Play. Switch surfaces
                  // without their ordinary exit callbacks, which would rebuild a local world.
                  if (host.mode !== "scene") host.setMode("scene");
                  requestShowroomInteraction(true);
                  // Entering Editor consumes the old door. A later public rejoin has no boot
                  // continuation to remount it, so attach itself must restore observer chrome.
                  if (!document.querySelector(".gx-welcome")) mountFrontDoor();
                  else queueMicrotask(syncFrontDoor);
                } else {
                  syncShowroomInteraction();
                  queueMicrotask(syncFrontDoor);
                }
              },
              onMembers: (members) => {
                livePresence?.syncMembers(members);
                liveMission?.syncMembers(members);
              },
              onOperation: (operation) => {
                panel?.recordOperation(operation);
                livePresence?.recordOperation(operation);
                liveMission?.recordOperation(operation);
              },
              onMissions: (missions) => liveMission?.syncMissions(missions),
              onMission: (event) => {
                liveMission?.recordEvent(event);
                // Catch-up events are cached while reconnecting. Announce only after the
                // terminal presence cut marks this session live and its projection valid.
                if (liveMission?.state().connection !== "live") return;
                const directorMessage = liveMission.state().director.message
                  ?? `${event.mission.title} is ${event.mission.status}`;
                missionPanel?.announce(`${directorMessage}. Mission ${event.mission.status}, server sequence ${event.seq}`);
              },
              onResync: (revision) => panel?.announce(`Resynced to revision ${revision}`),
              onError: (error) => console.warn(`[graphysx] live session: ${error.message}`),
            },
          });
          nestorBlockedByLiveSession = () => liveClient.status.sessionId !== null;
          reassertLiveAuthority = () => liveClient.resync();
          const panel = mountLiveSessionPanel(root, liveClient);
          const missionPanel = mountLiveMissionPanel(root, liveClient, {
            focusMission: (missionId) => { liveMission?.focusMission(missionId); },
            inspectEvidence: (_missionId, evidenceId) => { liveMission?.inspectEvidence(evidenceId); },
          });
          Object.assign(window, {
            __GRAPHYSX_LIVE_SESSION__: liveClient,
            __GRAPHYSX_LIVE_PANEL__: panel,
            __GRAPHYSX_LIVE_MISSION_PANEL__: missionPanel,
            __GRAPHYSX_LIVE_PRESENCE__: livePresence,
            __GRAPHYSX_LIVE_MISSION__: liveMission,
          });
          const actorId = params.get("actor") ?? randomPlayerName();
          try {
            if (invitation) {
              await liveClient.join(invitation.sessionId, invitation.code, { id: actorId, label: actorId, kind: "human" });
            }
            // Without an invitation the tab has no credential of its own; `?session=` alone
            // is the owner's own route, and the owner attaches with the credential it was
            // issued at creation. A tab with neither stays in the showroom rather than
            // silently pretending to be in a session.
            const attached = liveClient.status.sessionId !== null;
            browser.setEnabled(!attached);
            if (attached) {
              dismissTransientShelf();
              restoreShowroomOnEditorExit = false;
              resumeArchiveCup = false;
              if (host.mode !== "scene") host.setMode("scene");
              requestShowroomInteraction(true);
              showroomEnvironment?.();
              showroomEnvironment = null;
              welcome?.dispose();
              welcome = null;
              host.applyEnvironment();
              mountFrontDoor();
            } else {
              syncShowroomInteraction();
            }
          } catch (error) {
            // A public rejoin can supersede the boot invitation while its request is in
            // flight. That old promise must not leave (and thereby revoke) the newer claim.
            if ((error as { code?: unknown } | null)?.code === "session-authority-revoked") return;
            await liveClient.leave();
            browser.setEnabled(true);
            syncShowroomInteraction();
            if (!welcome && host.mode === "scene") mountFrontDoor();
            panel.announce(`Could not join the live session: ${error instanceof Error ? error.message : String(error)}`);
          }
        }
      },
    );
  }).catch((error: unknown) => showStartupError(root, error));
}
