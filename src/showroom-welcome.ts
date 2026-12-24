import type { NestorConsoleTopic, NestorPresentation } from "./showroom-nestor";
import { summarizeProposal } from "./coauthor-proposal";
import { readLibraryResume, subscribeSceneLibrary } from "./scene-library";
import "./showroom-center.css";
import { describeTourPosition } from "./nestor-tour";
import type { NestorTourState } from "./nestor-tour";
import type { CoauthorOutcome, CoauthorProposal } from "./coauthor-proposal";
import type { LiveAgentActivity } from "./live-agent-presence";
import type { LiveMissionRuntimeState } from "./live-mission-runtime";

/**
 * The welcome overlay for the showroom front door.
 *
 * Deliberately anchored to the lower-left rather than centred: the showroom exists to show
 * the engine at a glance, and a centred block sits exactly where the composed scene's
 * content is. The copy reads over a bottom scrim so the middle of the frame — the part
 * worth looking at — stays clear while the idle orbit moves through it.
 *
 * This is DOM chrome, not scene vocabulary, so it lives apart from `showroom-scene.ts`.
 * Class names are load-bearing: the headless smokes select `.gx-welcome` and its button.
 */
export type ShowroomWelcomeVariant = "agentx" | "scene-resume" | "live-observer";

export interface ShowroomWelcomeHandle {
  present: (presentation: NestorPresentation) => void;
  observeLiveActivity: (activity: LiveAgentActivity | null) => void;
  observeMission: (state: LiveMissionRuntimeState | null) => void;
  /** Show a change awaiting a human decision, or pass null to clear it. */
  showProposal: (proposal: CoauthorProposal | null, stale?: boolean) => void;
  /** Report what happened to the last decided proposal, including a discard. */
  showOutcome: (outcome: CoauthorOutcome | null) => void;
  /** A sentence about a request that produced no proposal — a provider's refusal — or null to clear it. */
  showNotice: (text: string | null) => void;
  /** A direct human DNA action has its own status, separate from Nestor's proposals. */
  showDnaStatus: (message: string, generation?: number) => void;
  /** While a provider is composing a request: the field waits and says so. */
  setRequestBusy: (busy: boolean) => void;
  /**
   * Whether the request field can send. A host page (docs/NESTOR_PROPOSALS.md) becomes the
   * provider only once it has said hello, which may be after this card mounted.
   */
  setRequestEnabled: (enabled: boolean) => void;
  setRequestFocus: (target: { id: string; label: string } | null) => void;
  /** Render the tour's current stop, or clear it when the tour is not running. */
  showTour: (state: NestorTourState) => void;
  reset: () => void;
  dispose: () => void;
}

export function mountWelcome(
  container: HTMLElement,
  onEnter?: () => void,
  onGames?: () => void,
  onBrowse?: () => void,
  onNestorTopic?: (topic: NestorConsoleTopic) => void,
  variant: ShowroomWelcomeVariant = onNestorTopic ? "agentx" : "scene-resume",
  hooks?: {
    creation?: boolean;
    onOpenKidX?: () => void;
    onOpenLlmX?: () => void;
    onOpenDiskX?: () => void;
    onOpenEcosystem?: () => void;
    onOpenNetX?: () => void;
    onOpenIsland?: () => void;
    onOpenArchive?: () => void;
    onOpenPersonalScenes?: () => void;
    onNextGeneration?: () => void;
    coauthor?: {
      onAccept?: () => void;
      onDiscard?: () => void;
      onToggleCommand?: (index: number) => void;
      /** A request in the person's own words. Absent when no provider is configured: the field then says so and sends nothing. */
      onRequest?: (request: string, sharedMeshId?: string) => void;
      /** Start with the field disabled although `onRequest` exists: a host page has not said hello yet. */
      requestEnabled?: boolean;
    };
    tour?: { onStart?: () => void; onNext?: () => void; onPrevious?: () => void; onStop?: () => void };
  },
): ShowroomWelcomeHandle {
  const nestorEnabled = variant === "agentx" && typeof onNestorTopic === "function";
  const center = nestorEnabled && Boolean(hooks?.creation);
  const welcomeLanguage = center ? "fr" : "en";
  const welcomeEyebrow = center ? "Un terrain de jeu vivant" : "GraphysX · Nestor online";
  const welcomeBriefing = center ? "Explore un monde, joue, ou construis le tien." : "Pick a demo or ask; nothing changes until you accept.";
  const welcomeStatus = center ? "Guide interactif · prêt" : "Scene-native guide · ready";
  const requestLabel = center ? "Demander" : "Ask";
  const style = document.createElement("style");
  style.textContent = `
    .gx-welcome{position:fixed;inset:0;z-index:30;box-sizing:border-box;pointer-events:none;font-family:var(--gx-font);display:flex;align-items:flex-end;justify-content:flex-start;padding:clamp(20px,4vw,54px)}
    .gx-welcome::before{content:"";position:absolute;inset:auto 0 0 0;height:46%;background:linear-gradient(180deg,rgba(3,12,20,0),rgba(3,12,20,.7));pointer-events:none}
    /*
     * The card is bounded and scrolls. It used to grow freely, which was fine while its
     * contents were fixed; expanding a nine-command proposal pushed the eyebrow and half the
     * title off the top of a 1280x800 viewport. Content that can vary in length needs a
     * ceiling, and one scroll region here is what lets the command list have none.
     */
    .gx-welcome-card{position:relative;box-sizing:border-box;width:min(500px,calc(100vw - 40px));max-height:calc(100dvh - 2*clamp(20px,4vw,54px));overflow-y:auto;display:flex;flex-direction:column;align-items:flex-start;gap:10px;text-align:left;padding:22px 24px 20px;border:1px solid rgba(111,233,255,.28);border-radius:20px;background:linear-gradient(145deg,rgba(6,23,34,.86),rgba(8,19,31,.62));box-shadow:0 24px 70px rgba(0,8,16,.48),inset 0 1px rgba(255,255,255,.06);backdrop-filter:blur(16px)}
    .gx-welcome .gx-eyebrow{display:flex;align-items:center;gap:8px;color:#91efff;font-size:11px;font-weight:800;letter-spacing:.18em;text-transform:uppercase}
    .gx-welcome .gx-online-dot{width:7px;height:7px;border-radius:50%;background:#76f0ae;box-shadow:0 0 0 4px rgba(118,240,174,.1),0 0 18px #76f0ae}
    .gx-welcome h1{margin:0;font-size:clamp(28px,4.2vw,46px);letter-spacing:.035em;font-weight:850;color:var(--gx-ink);line-height:.98;text-shadow:0 4px 38px rgba(70,220,235,.38)}
    .gx-welcome p{margin:0;color:var(--gx-ink-soft);font-size:14.5px;line-height:1.55;text-shadow:0 1px 12px rgba(3,12,20,.7)}
    .gx-create-entry{display:flex;align-items:center;gap:7px;flex-wrap:wrap;width:100%;pointer-events:auto}
    .gx-create-entry a{display:inline-flex;align-items:center;min-height:44px;padding:8px 12px;border-radius:9px;
      font:700 13px var(--gx-font);text-decoration:none;letter-spacing:.01em}
    .gx-create-entry a[hidden]{display:none}
    .gx-create-entry a:focus-visible{outline:2px solid white;outline-offset:2px}
    .gx-create-new{background:#7de8da;color:#0a2227;border:1px solid #96f2e6}
    .gx-create-new:hover{background:#a4f4e7}
    .gx-create-resume{color:#f4d8b4;border:1px solid #e4b88166;background:#422d1b85;min-width:0;max-width:100%;gap:6px}
    .gx-create-resume span{overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
    .gx-welcome--touring .gx-create-entry,.gx-welcome--proposing .gx-create-entry{display:none}
    .gx-welcome .gx-nestor-topics{display:flex;gap:8px;flex-wrap:wrap;pointer-events:auto}
    .gx-welcome .gx-actions{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:10px;width:100%;pointer-events:none}
    .gx-welcome button{background:linear-gradient(180deg,var(--gx-accent-deep),#1d7f96);color:#fff;border:1px solid var(--gx-accent-edge);border-radius:12px;padding:12px 24px;font:600 15px var(--gx-font);cursor:pointer;box-shadow:0 8px 30px rgba(30,127,150,.42)}
    .gx-welcome button:hover{filter:brightness(1.08)}
    .gx-welcome button:focus-visible{outline:2px solid #fff;outline-offset:3px;filter:brightness(1.1)}
    .gx-welcome .gx-actions button{width:100%;min-height:44px;padding-inline:16px;pointer-events:auto}
    .gx-welcome .gx-actions .gx-go-editor{grid-column:1 / -1}
    .gx-welcome .gx-nestor-topics button{padding:8px 13px;border-radius:999px;background:rgba(14,45,58,.8);border-color:rgba(116,223,241,.28);box-shadow:none;color:#bceef7;font-size:12px;letter-spacing:.04em}
    .gx-welcome .gx-nestor-topics button:hover,.gx-welcome .gx-nestor-topics button[aria-pressed="true"]{color:#fff;border-color:#77e9ff;background:rgba(35,117,139,.68);box-shadow:0 0 24px rgba(65,211,232,.22)}
    /*
     * The free-text request, one row under the topic pills. The card is bottom-anchored and grows
     * upward over the scene, and its interactive rows are what catch clicks meant for the
     * kinetic blocks behind it. The row costs 32px plus a gap, paid for twice over so the card's
     * top edge does not move: the card's gap went from 13px to 10px (nine gaps, 27px back) and
     * the ready briefing went from two lines to one (~22px). smoke-nestor-request holds the card
     * to its former height and smoke-showroom still clicks the play console and the blocks in
     * 3D. Without a provider the field is disabled and its placeholder is the one true sentence
     * about why; it never sends anything.
     */
    .gx-welcome .gx-nestor-ask{display:flex;gap:8px;width:100%;box-sizing:border-box;pointer-events:auto}
    .gx-welcome .gx-request-focus{display:flex;align-items:center;gap:8px;color:var(--gx-ink-soft);font-size:12px;line-height:1.3;pointer-events:auto}
    .gx-welcome .gx-request-focus[hidden]{display:none}
    .gx-welcome .gx-request-focus input{flex:none;width:18px;height:18px;accent-color:#77e9ff}
    .gx-welcome .gx-nestor-ask input{flex:1;min-width:0;box-sizing:border-box;min-height:32px;padding:6px 13px;border-radius:999px;border:1px solid rgba(116,223,241,.28);background:rgba(8,32,44,.72);color:var(--gx-ink);font:500 12.5px var(--gx-font)}
    .gx-welcome .gx-nestor-ask input::placeholder{color:rgba(188,238,247,.6)}
    .gx-welcome .gx-nestor-ask input:focus-visible{outline:2px solid #fff;outline-offset:2px;border-color:#77e9ff}
    .gx-welcome .gx-nestor-ask input:disabled{opacity:.75;cursor:not-allowed}
    .gx-welcome .gx-nestor-ask button{flex:none;min-height:32px;padding:6px 14px;border-radius:999px;background:rgba(14,45,58,.8);border-color:rgba(116,223,241,.28);box-shadow:none;color:#bceef7;font-size:12px;letter-spacing:.04em}
    .gx-welcome .gx-nestor-ask button:disabled{opacity:.45;cursor:not-allowed;filter:none}
    .gx-welcome--asking .gx-nestor-ask input{color:var(--gx-ink-soft)}
    .gx-welcome--proposing .gx-nestor-ask,.gx-welcome--touring .gx-nestor-ask{opacity:.42;pointer-events:none}
    .gx-welcome .gx-go-games{background:linear-gradient(180deg,#2f9e7f,#1d6f5a);border-color:var(--gx-life);box-shadow:0 8px 30px rgba(29,111,90,.42)}
    .gx-welcome .gx-go-browse{background:linear-gradient(180deg,#5a6fb0,#3a4a80);border-color:var(--gx-violet);box-shadow:0 8px 30px rgba(58,74,128,.42)}
    .gx-welcome .gx-commit{min-height:15px;color:#69ddec;font:600 10px/1.4 var(--gx-font);letter-spacing:.08em;text-transform:uppercase}
    /*
     * The tour. A visitor was previously told "click Nestor or a glowing console in 3D" and
     * left to find them; this is the guided read of the same room.
     *
     * Warm amber against the cyan the rest of the centre uses, because a tour is a different
     * kind of act from asking for a change — nothing is being proposed and nothing will be
     * committed, and the colour is the fastest way to say so.
     */
    /*
     * The tour affordance rides in the eyebrow row, which had free width, rather than as a
     * fourth capability pill.
     *
     * That is not a layout preference. As a pill it wrapped the topics row to two lines, and
     * the card is bottom-anchored — so growing pushed its top edge up by ~37px, over a kinetic
     * block that a visitor could previously click. The showroom smoke caught it as a physics
     * impulse that never happened; the real cost was a scene object going dead behind chrome.
     * Anything added here must not change the card's height.
     */
    .gx-welcome .gx-eyebrow{justify-content:flex-start}
    .gx-welcome .gx-tour-start{margin-left:auto;padding:3px 10px;border-radius:999px;font:800 9.5px var(--gx-font);letter-spacing:.12em;text-transform:uppercase;pointer-events:auto;border:1px solid rgba(255,206,122,.36);color:#ffdba4;background:rgba(58,42,16,.72);box-shadow:none}
    .gx-welcome .gx-tour-start:hover{color:#fff;border-color:#ffce7a;background:rgba(120,84,26,.72);box-shadow:0 0 18px rgba(255,206,122,.24)}
    .gx-welcome .gx-tour{display:none;width:100%;box-sizing:border-box;flex-direction:column;gap:8px;padding:12px 14px;border:1px solid rgba(255,206,122,.3);border-left:3px solid #ffce7a;border-radius:13px;background:rgba(38,28,12,.62);pointer-events:auto}
    .gx-welcome--touring .gx-tour{display:flex}
    /* While a tour is running the topic pills stand down; the tour owns the camera. */
    .gx-welcome--touring .gx-nestor-topics{opacity:.42;pointer-events:none}
    .gx-welcome .gx-tour-head{display:flex;align-items:center;justify-content:space-between;gap:10px}
    .gx-welcome .gx-tour-position{color:#ffdba4;font:800 10.5px var(--gx-font);letter-spacing:.13em;text-transform:uppercase}
    .gx-welcome .gx-tour-dots{display:flex;gap:5px}
    .gx-welcome .gx-tour-dots i{width:6px;height:6px;border-radius:50%;background:rgba(255,219,164,.28)}
    .gx-welcome .gx-tour-dots i.is-current{background:#ffce7a;box-shadow:0 0 10px rgba(255,206,122,.7)}
    .gx-welcome .gx-tour-dots i.is-done{background:rgba(255,219,164,.62)}
    .gx-welcome .gx-tour-line{margin:0;color:var(--gx-ink);font-size:13.5px;line-height:1.5}
    .gx-welcome .gx-tour-actions{display:flex;gap:8px;flex-wrap:wrap}
    .gx-welcome .gx-tour-actions button{padding:8px 15px;border-radius:10px;font-size:13px;min-height:38px;box-shadow:none;background:rgba(20,40,50,.9);border-color:rgba(140,170,185,.4);color:#cfe6ee}
    .gx-welcome [data-tour-next]{background:linear-gradient(180deg,#b5822f,#8a5f18)!important;border-color:#ffce7a!important;color:#fff!important}
    .gx-welcome [data-tour-previous]:disabled{opacity:.4;cursor:not-allowed}
    /*
     * The co-author card: what an agent is about to do, before it does it.
     *
     * Deliberately inside the welcome card rather than a floating dialog. This is not an
     * interruption to dismiss — it is the answer to the button the person just pressed, and it
     * belongs where they are already looking. A modal would also fight the 3D scene for
     * attention, which §5 says stays visually dominant.
     */
    .gx-welcome .gx-proposal{display:none;width:100%;box-sizing:border-box;flex-direction:column;gap:9px;padding:13px 14px;border:1px solid rgba(120,233,255,.34);border-left:3px solid #77e9ff;border-radius:13px;background:rgba(8,32,44,.72);pointer-events:auto}
    .gx-welcome--proposing .gx-proposal{display:flex}
    .gx-welcome--proposing .gx-nestor-topics{opacity:.42;pointer-events:none}
    .gx-welcome .gx-proposal-head{display:flex;align-items:baseline;justify-content:space-between;gap:10px;flex-wrap:wrap}
    .gx-welcome .gx-proposal-actor{color:#9df3ff;font:800 10.5px var(--gx-font);letter-spacing:.15em;text-transform:uppercase}
    .gx-welcome .gx-proposal-meta{color:var(--gx-ink-soft);font:600 10.5px var(--gx-font);letter-spacing:.06em}
    .gx-welcome .gx-proposal-intent{margin:0;color:var(--gx-ink);font-size:14px;line-height:1.45}
    .gx-welcome .gx-proposal-stale{display:none;margin:0;color:#ffce7a;font-size:12.5px;line-height:1.45}
    .gx-welcome--proposal-stale .gx-proposal-stale{display:block}
    .gx-welcome--proposal-stale .gx-proposal{border-left-color:#ffce7a}
    .gx-welcome--proposal-stale [data-proposal-accept]{opacity:.5;pointer-events:none}
    .gx-welcome .gx-proposal-detail summary{color:#8fe6f6;font-size:12px;cursor:pointer;list-style:none;padding:2px 0}
    .gx-welcome .gx-proposal-detail summary::-webkit-details-marker{display:none}
    .gx-welcome .gx-proposal-detail summary::before{content:"▸ ";opacity:.8}
    .gx-welcome .gx-proposal-detail[open] summary::before{content:"▾ "}
    .gx-welcome .gx-proposal-detail summary:focus-visible{outline:2px solid #fff;outline-offset:2px;border-radius:4px}
    /*
     * No max-height here on purpose. Capping the list made it a scroller nested inside the
     * card's own scroller, and the first thing that produced was a command clipped through
     * the middle of its text — which reads as a rendering fault rather than as "there is
     * more below". One scroll region, on the card.
     */
    .gx-welcome .gx-proposal-lines{margin:6px 0 0;padding-left:2px;list-style:none;color:var(--gx-ink-soft);font-size:12.5px;line-height:1.5}
    .gx-welcome .gx-proposal-lines li{margin:0 0 2px}
    .gx-welcome .gx-proposal-lines label{display:flex;align-items:flex-start;gap:8px;padding:3px 4px;border-radius:6px;cursor:pointer}
    .gx-welcome .gx-proposal-lines label:hover{background:rgba(120,233,255,.08)}
    .gx-welcome .gx-proposal-lines input{accent-color:#4fd6ee;margin:2px 0 0;flex:none;width:14px;height:14px;cursor:pointer}
    .gx-welcome .gx-proposal-lines input:focus-visible{outline:2px solid #fff;outline-offset:2px}
    /* Struck through and dimmed, not removed: seeing what you took out is part of deciding. */
    .gx-welcome .gx-proposal-lines li.is-excluded span{text-decoration:line-through;opacity:.5}
    .gx-welcome [data-proposal-accept]:disabled{opacity:.45;cursor:not-allowed;filter:grayscale(.5)}
    .gx-welcome .gx-proposal-actions{display:flex;gap:8px;flex-wrap:wrap}
    .gx-welcome .gx-proposal-actions button{padding:9px 16px;border-radius:10px;font-size:13px;min-height:40px;box-shadow:none}
    .gx-welcome [data-proposal-discard]{background:rgba(14,38,50,.9);border-color:rgba(140,170,185,.4);color:#cfe6ee}
    /* The outcome line: what happened, including when the answer was "nothing". */
    .gx-welcome .gx-proposal-outcome{min-height:0;color:#9fe9c4;font-size:12.5px;line-height:1.45;margin:0}
    .gx-welcome .gx-proposal-outcome:empty{display:none}
    /*
     * While a proposal is open, the announcement stays in the accessibility tree and out of
     * the picture. Sighted readers already have the card — printing "Nestor proposes 9
     * changes" directly beneath a panel that says exactly that is noise, and on a phone it
     * was noise that cost two lines of a viewport the 3D scene is supposed to dominate.
     */
    .gx-welcome .gx-proposal-outcome[data-outcome="pending"]{position:absolute;width:1px;height:1px;padding:0;margin:-1px;overflow:hidden;clip-path:inset(50%);white-space:nowrap}
    .gx-welcome .gx-proposal-outcome[data-outcome="discarded"]{color:var(--gx-ink-soft)}
    .gx-welcome .gx-proposal-outcome[data-outcome="stale"],.gx-welcome .gx-proposal-outcome[data-outcome="rejected"],.gx-welcome .gx-proposal-outcome[data-outcome="declined"]{color:#ffce7a}
    .gx-welcome .gx-hint{color:var(--gx-ink-soft);font-size:12px;line-height:1.45;text-shadow:0 1px 10px rgba(3,12,20,.8)}
    /*
     * The title treatment, staged against the host's 2.6s entry move: each line rises and
     * fades in slightly after the one above it, so the card assembles while the camera is
     * still settling rather than being fully present over a moving shot.
     *
     * Staggered with a delay per child rather than one animation on the card, because the
     * point is the cascade -- a card that fades in as a block reads as a loading state.
     * The last line lands at 1.5s, comfortably before the camera stops at 2.6s, so the
     * visitor is never waiting on chrome.
     */
    @keyframes gx-welcome-rise{from{opacity:0;transform:translateY(14px)}to{opacity:1;transform:none}}
    .gx-welcome-card > *{flex-shrink:0;animation:gx-welcome-rise .72s cubic-bezier(.22,.68,.32,1) both}
    .gx-welcome-card > .gx-eyebrow{animation-delay:.18s}
    .gx-welcome-card > h1{animation-delay:.32s}
    .gx-welcome-card > p{animation-delay:.48s}
    .gx-welcome-card > .gx-nestor-topics{animation-delay:.65s}
    .gx-welcome-card > .gx-actions{animation-delay:.82s}
    .gx-welcome-card > .gx-hint{animation-delay:1.05s}
    /*
     * Anyone who has asked the OS for less motion gets the card immediately and unanimated.
     * A decorative entrance is exactly the kind of thing this setting exists to suppress.
     */
    @media (prefers-reduced-motion:reduce){
      .gx-welcome-card > *{animation:none}
    }
    @media (max-width:899px){
      .gx-welcome{justify-content:center;align-items:flex-end;padding:14px 14px calc(58px + env(safe-area-inset-bottom))}
      .gx-welcome-card{align-items:center;text-align:center;max-height:min(30dvh,260px);overflow-y:auto;padding:14px 16px;backdrop-filter:none;pointer-events:auto}
      .gx-welcome{padding-bottom:calc(90px + env(safe-area-inset-bottom))}
      .gx-welcome .gx-actions{position:fixed;left:14px;right:88px;bottom:calc(14px + env(safe-area-inset-bottom));width:auto;display:flex;gap:8px;overflow-x:auto;padding:4px 0}
      .gx-welcome .gx-actions button{flex:0 0 138px;padding-inline:10px;font-size:12px;min-height:52px}
      .gx-welcome .gx-hint{display:none}
      .gx-welcome--presenting{align-items:flex-start;justify-content:flex-start;padding:8px}
      .gx-welcome--presenting .gx-welcome-card{width:min(310px,calc(100vw - 72px));max-height:min(46vh,380px);align-items:flex-start;text-align:left;gap:7px;padding:13px 14px;border-radius:14px}
      .gx-welcome--presenting h1{font-size:clamp(22px,7vw,27px);line-height:1.02}
      .gx-welcome--presenting p{font-size:12.5px;line-height:1.38}
      .gx-welcome--presenting .gx-nestor-topics{gap:5px}
      .gx-welcome--presenting .gx-nestor-topics button{padding:6px 9px;font-size:10px}
      .gx-welcome--presenting .gx-actions{gap:6px}
      .gx-welcome--presenting .gx-actions button{min-height:36px;padding:7px 6px;font-size:11px}
      .gx-welcome--presenting .gx-hint{display:none}
      /*
       * A phone deciding on a proposal: the proposal IS the subject, so the standing briefing
       * and the interaction hint stand down for it. Without this the card grew to fill a
       * 390px viewport and left the scene as a sliver at the edges — and §5 says the 3D scene
       * stays dominant, which is not a rule that bends for my own new panel.
       */
      /*
       * A tour on a phone collapses to the tour itself.
       *
       * This is a *camera* feature — the whole point is watching the scene move — so a card
       * that fills a 390px viewport does not merely crowd the subject, it defeats the thing
       * the person pressed the button for. The title, briefing, hint, destinations and topic
       * pills all stand down; they come back the moment the tour ends. Anchored to the bottom
       * so the upper frame, where the camera puts the subject, stays clear.
       */
      .gx-welcome--touring{align-items:flex-end;padding:10px calc(10px + env(safe-area-inset-left)) calc(12px + env(safe-area-inset-bottom))}
      .gx-welcome--touring .gx-welcome-card{width:100%;max-height:44vh;gap:0;padding:0;border:0;background:none;box-shadow:none;backdrop-filter:none}
      .gx-welcome--touring .gx-eyebrow,
      .gx-welcome--touring h1,
      .gx-welcome--touring .gx-nestor-briefing,
      .gx-welcome--touring .gx-nestor-topics,
      .gx-welcome--touring .gx-commit,
      .gx-welcome--touring .gx-actions,
      .gx-welcome--touring .gx-hint,
      .gx-welcome--touring .gx-proposal-outcome{display:none}
      .gx-welcome--touring .gx-tour{background:rgba(20,15,6,.9);backdrop-filter:blur(14px)}
      .gx-welcome--proposing .gx-nestor-briefing{display:none}
      .gx-welcome--proposing .gx-hint{display:none}
      .gx-welcome--proposing .gx-welcome-card{gap:9px}
      .gx-welcome--proposing .gx-proposal{padding:11px 12px}
      .gx-welcome--proposing .gx-proposal-intent{font-size:13px}
      .gx-welcome--live-observer{align-items:flex-start;justify-content:flex-start;padding:8px}
      .gx-welcome--live-observer .gx-welcome-card{width:min(300px,calc(100vw - 72px));max-height:min(38vh,260px);align-items:flex-start;text-align:left;gap:7px;padding:13px 14px;border-radius:14px}
      .gx-welcome--live-observer h1{font-size:clamp(20px,7vw,27px);line-height:1.05}
      .gx-welcome--live-observer p{font-size:12.5px;line-height:1.4}
      .gx-welcome--live-observer .gx-hint{display:none}
    }
    @media (max-height:600px) and (min-width:900px){
      .gx-welcome{align-items:flex-start;padding:12px}
      .gx-welcome-card{max-height:calc(100dvh - 24px);overflow-y:auto;padding:18px 20px}
    }
    @media (min-width:641px) and (max-width:899px) and (max-height:480px){
      .gx-welcome:not(.gx-welcome--touring):not(.gx-welcome--presenting):not(.gx-welcome--live-observer){align-items:flex-start;justify-content:flex-start;padding:12px}
      .gx-welcome:not(.gx-welcome--touring):not(.gx-welcome--presenting):not(.gx-welcome--live-observer) .gx-welcome-card{width:300px;max-height:calc(100dvh - 112px);align-items:flex-start;text-align:left;padding:12px}
    }
    /*
     * Application destinations must not grow the welcome card over the kinetic stage.
     * On a desktop, keep the introduction above the stage and the destinations in one
     * bottom row. The card's blur must stand down here: a backdrop filter establishes a
     * containing block for fixed descendants and would pin this dock inside the card.
     * Phones keep a short scrolling card and a horizontally scrollable destination row.
     */
    @media (min-width:900px){
      .gx-welcome{align-items:flex-start;padding:24px}
      .gx-welcome-card{width:430px;max-height:calc(100dvh - 160px);backdrop-filter:none;padding:18px 20px;gap:8px}
      .gx-welcome h1{font-size:36px}
      .gx-welcome p{font-size:13px}
      .gx-welcome .gx-nestor-topics{gap:6px}
      .gx-welcome .gx-nestor-topics button{font-size:10.5px;padding:8px 10px}
      .gx-welcome .gx-actions{position:fixed;left:24px;right:88px;bottom:24px;width:auto;display:flex;gap:8px}
      .gx-welcome .gx-actions button{flex:1 1 0;min-width:0;min-height:64px;padding:10px;font-size:13px;line-height:1.3}
    }
    .gx-welcome .gx-actions button{background:rgba(12,25,35,.9);border-color:rgba(139,181,199,.4);box-shadow:none;color:#d4e1e7}
    .gx-welcome .gx-actions .gx-go-editor{background:rgba(23,60,73,.94);border-color:#67b8ca}
  `;
  const overlay = document.createElement("div");
  overlay.className = "gx-welcome";
  overlay.innerHTML = `
    <div class="gx-welcome-card">
      <div class="gx-eyebrow"><span class="gx-online-dot"></span><span data-nestor-eyebrow lang="${welcomeLanguage}">${welcomeEyebrow}</span><button type="button" class="gx-tour-start" data-tour-start lang="${welcomeLanguage}">${center ? "Visite guidée" : "Show me around"}</button></div>
      <h1 data-nestor-title>GraphysX</h1>
      <p class="gx-nestor-briefing" data-nestor-briefing aria-live="polite" lang="${welcomeLanguage}">${welcomeBriefing}</p>
      <div class="gx-nestor-topics" lang="${welcomeLanguage}" aria-label="${center ? "Démonstrations de Nestor" : "Ask Nestor to show a capability"}">
        <button type="button" data-nestor-topic="build" aria-pressed="false">${center ? "Construire" : "Build something"}</button>
        <button type="button" data-nestor-topic="play" aria-pressed="false">${center ? "Tester la physique" : "Wake the physics"}</button>
        <button type="button" data-nestor-topic="explore" aria-pressed="false">${center ? "Animer le monde" : "Reveal living systems"}</button>
      </div>
      <label class="gx-request-focus" data-request-focus hidden><input type="checkbox" data-request-focus-check><span data-request-focus-label></span></label>
      <form class="gx-nestor-ask" data-nestor-ask autocomplete="off" lang="${welcomeLanguage}">
        <input type="text" name="request" data-nestor-request maxlength="2000" aria-label="${center ? "Demander une modification à Nestor" : "Ask Nestor for a change in your own words"}" placeholder="${center ? "Ex. : ajoute un lac au coucher du soleil" : "Or ask in your own words: add a lake with a flock of birds at sunset"}">
        <button type="submit" data-nestor-request-send>${requestLabel}</button>
      </form>
      <div class="gx-tour" data-nestor-tour role="group" aria-labelledby="gx-tour-position">
        <div class="gx-tour-head">
          <span class="gx-tour-position" id="gx-tour-position" data-tour-position></span>
          <div class="gx-tour-dots" data-tour-dots aria-hidden="true"></div>
        </div>
        <p class="gx-tour-line" data-tour-line></p>
        <div class="gx-tour-actions">
          <button type="button" data-tour-previous aria-label="Previous stop">Back</button>
          <button type="button" data-tour-next>Next</button>
          <button type="button" data-tour-stop>End tour</button>
        </div>
      </div>
      <div class="gx-proposal" data-nestor-proposal role="group" aria-labelledby="gx-proposal-actor">
        <div class="gx-proposal-head">
          <span class="gx-proposal-actor" id="gx-proposal-actor" data-proposal-actor>Nestor proposes</span>
          <span class="gx-proposal-meta" data-proposal-meta></span>
        </div>
        <p class="gx-proposal-intent" data-proposal-intent></p>
        <p class="gx-proposal-stale" data-proposal-stale>The scene changed while this was waiting, so these commands no longer apply. Ask again to compose a fresh proposal.</p>
        <details class="gx-proposal-detail">
          <summary data-proposal-toggle>Show the exact commands</summary>
          <ol class="gx-proposal-lines" data-proposal-lines></ol>
        </details>
        <div class="gx-proposal-actions">
          <button type="button" data-proposal-accept>Apply change</button>
          <button type="button" data-proposal-discard>Discard</button>
        </div>
      </div>
      <p class="gx-proposal-outcome" data-proposal-outcome aria-live="polite"></p>
      <div class="gx-commit" data-nestor-commit lang="${welcomeLanguage}">${welcomeStatus}</div>
      <div class="gx-actions"><button type="button" class="gx-go-editor">Enter Scene Editor</button></div>
      <div class="gx-hint" lang="${welcomeLanguage}">${center ? "Glisse pour regarder autour de toi. Clique au sol pour lâcher une balle." : "click Nestor or a glowing console in 3D · click the ground to drop a ball · drag to look around"}</div>
    </div>
  `;
  if (!nestorEnabled) {
    const liveObserver = variant === "live-observer";
    overlay.classList.add(liveObserver ? "gx-welcome--live-observer" : "gx-welcome--scene-resume");
    overlay.querySelector(".gx-online-dot")?.remove();
    const eyebrow = overlay.querySelector<HTMLElement>("[data-nestor-eyebrow]");
    const title = overlay.querySelector<HTMLElement>("[data-nestor-title]");
    const briefing = overlay.querySelector<HTMLElement>("[data-nestor-briefing]");
    const commit = overlay.querySelector<HTMLElement>("[data-nestor-commit]");
    const hint = overlay.querySelector<HTMLElement>(".gx-hint");
    if (eyebrow) eyebrow.textContent = liveObserver ? "GraphysX · live session attached" : "Scene workspace · draft preserved";
    if (title) title.textContent = liveObserver ? "NESTOR IS OBSERVING." : "YOUR WORLD IS STILL HERE.";
    if (briefing) {
      briefing.textContent = liveObserver
        ? "This live session owns scene operations. Nestor's local demonstrations are paused so every collaborator sees the same history."
        : "Your in-memory scene is preserved. Re-enter the editor to keep building; the GraphysX welcome scene stays separate from this world.";
      // The mission panel owns the live announcement channel in observer mode; this visual
      // copy mirrors it without creating a second, conflicting screen-reader announcement.
      if (liveObserver) briefing.setAttribute("aria-live", "off");
    }
    if (commit) commit.textContent = liveObserver ? "Live operation path active" : "No scene was replaced";
    if (hint) hint.textContent = liveObserver
      ? "use the live session panel for shared activity"
      : "your scene remains loaded · re-enter when you are ready";
    overlay.querySelector(".gx-nestor-topics")?.remove();
    // The request field is a scene operation path too; a live session owns those.
    overlay.querySelector("[data-nestor-ask]")?.remove();
    // The co-author card and the tour panel go with it.
    //
    // Both are siblings of the topics row rather than children, so removing that row left
    // their five buttons in the DOM — hidden by CSS, but present. CI caught it: the observer
    // boundary check counts *buttons*, not visible buttons, and it is right to. A control that
    // exists is reachable, and this variant's whole contract is that a live session owns scene
    // operations and the local paths are not merely styled away.
    overlay.querySelector("[data-nestor-proposal]")?.remove();
    overlay.querySelector("[data-proposal-outcome]")?.remove();
    overlay.querySelector("[data-nestor-tour]")?.remove();
    // Separately, because this one lives in the eyebrow rather than in the tour panel — it
    // moved there so it would stop making the card taller, and moving it took it outside the
    // subtree the line above removes. The guard caught that within one run of adding it.
    overlay.querySelector("[data-tour-start]")?.remove();
  }
  let updateResume: (() => void) | undefined;
  let unsubscribeResume: (() => void) | undefined;
  let resumeGeneration = 0;
  if (center) {
    overlay.classList.add("gx-welcome--center");
    const entry = document.createElement("div");
    entry.className = "gx-create-entry";
    entry.lang = "fr";
    const create = document.createElement("a");
    create.className = "gx-create-garden";
    create.href = import.meta.env.BASE_URL + "?app=creation";
    create.textContent = "✦ Créer une scène";
    const dna = document.createElement("a");
    dna.className = "gx-create-new";
    dna.href = import.meta.env.BASE_URL + "?app=dna";
    dna.textContent = "Créer une variante ADN ↗";
    const dnaResume = document.createElement("a");
    dnaResume.className = "gx-create-resume gx-dna-resume";
    dnaResume.href = import.meta.env.BASE_URL + "?app=dna&resume=1";
    const resume = document.createElement("a");
    resume.className = "gx-create-resume";
    resume.href = import.meta.env.BASE_URL + "?app=creation&resume=1";
    const name = document.createElement("span");
    resume.append("Reprendre · ", name);
    resume.hidden = dnaResume.hidden = true;
    updateResume = () => {
      const generation = ++resumeGeneration;
      void Promise.all([readLibraryResume("creation"), readLibraryResume("dna")]).then(([saved, dnaSaved]) => {
        if (generation !== resumeGeneration || !overlay.isConnected) return;
        resume.hidden = !saved;
        name.textContent = saved?.name ?? "";
        dnaResume.hidden = !dnaSaved;
        dnaResume.textContent = dnaSaved ? "Reprendre l’ADN · " + dnaSaved.name : "";
      });
    };
    updateResume();
    window.addEventListener("pageshow", updateResume);
    unsubscribeResume = subscribeSceneLibrary(updateResume);
    entry.append(dna, dnaResume, create, resume);
    if (hooks?.onOpenPersonalScenes) {
      const personal = document.createElement("a"); personal.className = "gx-create-resume gx-go-personal";
      personal.href = import.meta.env.BASE_URL + "?library=local"; personal.textContent = "Mes créations";
      personal.title = "Retrouver mes scènes enregistrées dans ce navigateur";
      personal.addEventListener("click", event => {
        if (event.ctrlKey || event.metaKey || event.shiftKey || event.altKey || event.button !== 0) return;
        event.preventDefault(); hooks.onOpenPersonalScenes?.(); dispose();
      });
      entry.append(personal);
    }
    overlay.querySelector("[data-nestor-briefing]")?.after(entry);
  }
  const dispose = () => {
    resumeGeneration += 1; unsubscribeResume?.();
    if (updateResume) {
      window.removeEventListener("pageshow", updateResume);
    }
    overlay.remove();
    style.remove();
  };
  /** The topic button or request field that asked for the pending proposal, for focus restoration. */
  let proposalOrigin: HTMLElement | null = null;
  const askInput = overlay.querySelector<HTMLInputElement>("[data-nestor-request]");
  if (center && !hooks?.coauthor?.onRequest) overlay.querySelector<HTMLElement>("[data-nestor-ask]")?.setAttribute("hidden", "");
  const askSend = overlay.querySelector<HTMLButtonElement>("[data-nestor-request-send]");
  const focusRow = overlay.querySelector<HTMLElement>("[data-request-focus]")!;
  const focusCheck = overlay.querySelector<HTMLInputElement>("[data-request-focus-check]")!;
  let focusId: string | null = null;
  const setRequestFocus = (target: { id: string; label: string } | null): void => {
    if (!requestEnabled) target = null;
    if (focusId !== (target?.id ?? null)) {
      focusId = target?.id ?? null; focusCheck.checked = false;
    }
    focusRow.hidden = !target;
    overlay.querySelector<HTMLElement>("[data-request-focus-label]")!.textContent = target ? `Include geometry of ${target.label} in this request` : "";
  };
  // Whether the field can send. False without a provider, and false while a host page has yet to
  // say hello; `setRequestEnabled` flips it once one does.
  let requestEnabled = false;
  const askPlaceholder = askInput?.placeholder ?? "";
  const noProvider = center ? "Demande libre · aucun modèle connecté" : "No model provider is configured, so Nestor composes the three demonstrations locally.";
  /** The disabled field says why, in the place the person would have typed; the enabled one invites. */
  const applyRequestEnabled = (): void => {
    if (!askInput || !askSend) return;
    askInput.disabled = !requestEnabled;
    askSend.disabled = !requestEnabled;
    focusCheck.disabled = !requestEnabled;
    askInput.placeholder = requestEnabled ? askPlaceholder : noProvider;
    if (requestEnabled) askInput.removeAttribute("title");
    else askInput.title = noProvider;
  };
  let liveMissionState: LiveMissionRuntimeState | null = null;
  let liveActivityState: LiveAgentActivity | null = null;
  const observeLiveActivity = (activity: LiveAgentActivity | null): void => {
    if (variant !== "live-observer") return;
    liveActivityState = activity;
    if (liveMissionState && liveMissionState.director.mode !== "neutral") return;
    const eyebrow = overlay.querySelector<HTMLElement>("[data-nestor-eyebrow]");
    const title = overlay.querySelector<HTMLElement>("[data-nestor-title]");
    const briefing = overlay.querySelector<HTMLElement>("[data-nestor-briefing]");
    const commit = overlay.querySelector<HTMLElement>("[data-nestor-commit]");
    if (!activity) {
      delete overlay.dataset.liveAgentActor;
      delete overlay.dataset.liveAgentRevision;
      if (eyebrow) eyebrow.textContent = "GraphysX · live session attached";
      if (title) title.textContent = "NESTOR IS OBSERVING.";
      if (briefing) briefing.textContent = "This live session owns scene operations. Nestor's local demonstrations are paused so every collaborator sees the same history.";
      if (commit) commit.textContent = "Live operation path active";
      return;
    }
    overlay.dataset.liveAgentActor = activity.actorId;
    if (activity.revision === null) delete overlay.dataset.liveAgentRevision;
    else overlay.dataset.liveAgentRevision = String(activity.revision);
    if (eyebrow) eyebrow.textContent = activity.kind === "joined"
      ? `GraphysX · ${activity.actorLabel} online`
      : `GraphysX · accepted ${activity.actorLabel}`;
    if (title) title.textContent = activity.kind === "joined"
      ? `${activity.actorLabel.toUpperCase()} IS HERE.`
      : "NESTOR ACKNOWLEDGED IT.";
    if (briefing) briefing.textContent = activity.intent;
    if (commit) commit.textContent = activity.revision === null
      ? `${activity.actorKind} presence · online`
      : `${activity.actorKind} operation · revision ${activity.revision}`;
  };
  const observeMission = (state: LiveMissionRuntimeState | null): void => {
    if (variant !== "live-observer") return;
    liveMissionState = state;
    const mission = state?.mission ?? null;
    const director = state?.director ?? null;
    if (!mission || !director || director.mode === "neutral") {
      delete overlay.dataset.mission;
      delete overlay.dataset.missionAction;
      delete overlay.dataset.missionStage;
      delete overlay.dataset.missionState;
      liveMissionState = null;
      const terminal = mission?.status === "completed" || mission?.status === "cancelled";
      if (terminal) liveActivityState = null;
      observeLiveActivity(state?.connection !== "live" || terminal ? null : liveActivityState);
      return;
    }
    const stage = director.stageId
      ? mission.stages.find((entry) => entry.stageId === director.stageId) ?? null
      : null;
    const participants = [...new Set(mission.stages.map((entry) => entry.assignment?.actorLabel).filter((label): label is string => Boolean(label)))];
    const eyebrow = overlay.querySelector<HTMLElement>("[data-nestor-eyebrow]");
    const title = overlay.querySelector<HTMLElement>("[data-nestor-title]");
    const briefing = overlay.querySelector<HTMLElement>("[data-nestor-briefing]");
    const commit = overlay.querySelector<HTMLElement>("[data-nestor-commit]");
    overlay.dataset.mission = mission.missionId;
    overlay.dataset.missionState = mission.status;
    if (director.action) overlay.dataset.missionAction = director.action;
    else delete overlay.dataset.missionAction;
    if (director.stageId) overlay.dataset.missionStage = director.stageId;
    else delete overlay.dataset.missionStage;
    if (director.actorId) overlay.dataset.liveAgentActor = director.actorId;
    else delete overlay.dataset.liveAgentActor;
    if (director.revision >= 0) overlay.dataset.liveAgentRevision = String(director.revision);
    if (eyebrow) eyebrow.textContent = `Nestor · ${director.mode} · sequence ${director.seq}`;
    if (title) title.textContent = director.mode === "briefing" ? "MISSION BRIEFED."
      : director.mode === "blocked" ? "MISSION NEEDS DIRECTION."
        : director.mode === "paused" ? "MISSION PAUSED."
          : director.mode === "completed" ? "MISSION COMPLETE."
            : director.mode === "failed" ? "MISSION NEEDS REVIEW."
              : `${(director.actorLabel ?? "AgentX").toUpperCase()} ${director.stageStatus === "completed" ? "DELIVERED." : "AT WORK."}`;
    if (briefing) briefing.textContent = director.mode === "briefing"
      ? participants.length > 0
        ? `${mission.title}. ${participants.join(" and ")} ${participants.length === 1 ? "is" : "are"} assigned across Analyze, Build, and Validate.`
        : `${mission.title}. Awaiting two eligible AgentX actors across Analyze, Build, and Validate.`
      : director.message;
    if (commit) commit.textContent = `${stage?.title ?? mission.title} · ${mission.status} · seq ${director.seq} · revision ${director.revision}`;
  };
  const reset = (): void => {
    if (!nestorEnabled) {
      observeMission(null);
      return;
    }
    overlay.classList.remove("gx-welcome--presenting");
    const eyebrow = overlay.querySelector<HTMLElement>("[data-nestor-eyebrow]");
    const title = overlay.querySelector<HTMLElement>("[data-nestor-title]");
    const briefing = overlay.querySelector<HTMLElement>("[data-nestor-briefing]");
    const commit = overlay.querySelector<HTMLElement>("[data-nestor-commit]");
    if (eyebrow) { eyebrow.lang = welcomeLanguage; eyebrow.textContent = welcomeEyebrow; }
    if (title) title.textContent = "GraphysX";
    if (briefing) { briefing.lang = welcomeLanguage; briefing.textContent = welcomeBriefing; }
    if (commit) { commit.lang = welcomeLanguage; commit.textContent = welcomeStatus; }
    overlay.querySelectorAll<HTMLButtonElement>("[data-nestor-topic]").forEach((button) => button.setAttribute("aria-pressed", "false"));
  };
  const present = (presentation: NestorPresentation): void => {
    if (!nestorEnabled) return;
    overlay.classList.toggle("gx-welcome--presenting", presentation.topic !== null && !presentation.error);
    const eyebrow = overlay.querySelector<HTMLElement>("[data-nestor-eyebrow]");
    const title = overlay.querySelector<HTMLElement>("[data-nestor-title]");
    const briefing = overlay.querySelector<HTMLElement>("[data-nestor-briefing]");
    const commit = overlay.querySelector<HTMLElement>("[data-nestor-commit]");
    for (const line of [eyebrow, briefing, commit]) if (line) line.lang = "en";
    if (eyebrow) eyebrow.textContent = presentation.eyebrow;
    if (title) title.textContent = presentation.title;
    if (briefing) briefing.textContent = presentation.message;
    if (commit) commit.textContent = presentation.commit
      ? `Agent commit ${presentation.commit.id} · revision ${presentation.commit.revision}`
      : presentation.error ? "Agent commit rejected" : "Scene-native guide · ready";
    overlay.querySelectorAll<HTMLButtonElement>("[data-nestor-topic]").forEach((button) => {
      button.setAttribute("aria-pressed", String(button.dataset.nestorTopic === presentation.topic));
    });
  };
  /**
   * Renders the pending change, or clears it.
   *
   * `textContent` throughout, never `innerHTML`: every string here — intent, entity ids,
   * command descriptions — originates in a command set that an agent composed, and an agent
   * is not a trusted author of markup.
   */
  const showProposal = (proposal: CoauthorProposal | null, stale = false): void => {
    if (!nestorEnabled) return;
    const card = overlay.querySelector<HTMLElement>("[data-nestor-proposal]");
    // Closing the card removes whatever the keyboard was on. Without this the focus ring is
    // simply gone and the next Tab restarts from the top of the document — which is a long
    // way back for someone who just pressed Discard.
    const hadFocus = card !== null && card.contains(document.activeElement);
    overlay.classList.toggle("gx-welcome--proposing", proposal !== null);
    overlay.classList.toggle("gx-welcome--proposal-stale", proposal !== null && stale);
    if (!proposal) {
      delete overlay.dataset.proposalId;
      if (hadFocus) {
        const back = proposalOrigin ?? overlay.querySelector<HTMLButtonElement>("[data-nestor-topic]");
        back?.focus();
      }
      proposalOrigin = null;
      return;
    }
    overlay.dataset.proposalId = proposal.id;
    // The request that produced this card has been answered; the field is free for the next one.
    if (proposalOrigin === askInput && askInput) askInput.value = "";
    const actor = overlay.querySelector<HTMLElement>("[data-proposal-actor]");
    const meta = overlay.querySelector<HTMLElement>("[data-proposal-meta]");
    const intent = overlay.querySelector<HTMLElement>("[data-proposal-intent]");
    const toggle = overlay.querySelector<HTMLElement>("[data-proposal-toggle]");
    const lines = overlay.querySelector<HTMLOListElement>("[data-proposal-lines]");
    if (actor) actor.textContent = `${proposal.actor.label} proposes`;
    if (meta) meta.textContent = summarizeProposal(proposal);
    // The intent is the sentence the agent wrote about its own change; it is the headline.
    if (intent) intent.textContent = proposal.intent;
    if (toggle) {
      toggle.textContent = proposal.commandCount === 1
        ? "Show the exact command"
        : `Show all ${proposal.commandCount} commands`;
    }
    if (lines) {
      const focused = lines.contains(document.activeElement) ? (document.activeElement as HTMLElement).dataset.proposalCommand : undefined;
      // A real checkbox per command, not a styled div: it is a genuine choice, and the
      // keyboard, the screen reader and the label-click target all come free from the element
      // that already means this. The list carries the checked state, so nothing here needs to
      // know how the dependency cascade decided it.
      lines.replaceChildren(...proposal.lines.map((line, index) => {
        const item = document.createElement("li");
        const label = document.createElement("label");
        const box = document.createElement("input");
        box.type = "checkbox";
        box.checked = !proposal.excluded.includes(index);
        box.dataset.proposalCommand = String(index);
        const text = document.createElement("span");
        text.textContent = line;
        label.append(box, text);
        item.append(label);
        item.classList.toggle("is-excluded", !box.checked);
        return item;
      }));
      if (focused !== undefined) lines.querySelectorAll<HTMLInputElement>("input")[Number(focused)]?.focus({ preventScroll: true });
    }
    const accept = overlay.querySelector<HTMLButtonElement>("[data-proposal-accept]");
    if (accept) {
      const empty = proposal.excluded.length >= proposal.commandCount;
      // Nothing left to apply is not an error to explain after the fact; the button says so.
      accept.disabled = empty || stale;
      accept.textContent = empty ? "Nothing selected" : "Apply change";
    }
    // Announced on arrival rather than only on decision: the proposal *is* the notification,
    // and a screen-reader user should not have to go looking for it.
    const outcome = overlay.querySelector<HTMLElement>("[data-proposal-outcome]");
    if (outcome) {
      outcome.textContent = stale
        ? `${proposal.actor.label}'s proposal is out of date — the scene moved.`
        : `${proposal.actor.label} proposes ${proposal.commandCount} change${proposal.commandCount === 1 ? "" : "s"}. Review and apply or discard.`;
      outcome.dataset.outcome = stale ? "stale" : "pending";
    }
  };

  /**
   * A request that produced no proposal. The provider's own sentence, so "that asks for a
   * dragon" reaches the person as those words rather than as a status code. Shares the outcome
   * line: both are the answer to the last thing the person asked for.
   */
  const showNotice = (text: string | null): void => {
    if (!nestorEnabled) return;
    const outcome = overlay.querySelector<HTMLElement>("[data-proposal-outcome]");
    if (!outcome) return;
    if (!text) {
      if (outcome.dataset.outcome === "declined") {
        outcome.textContent = "";
        delete outcome.dataset.outcome;
      }
      return;
    }
    outcome.textContent = `Not proposed — ${text}`;
    outcome.dataset.outcome = "declined";
  };

  const showDnaStatus = (message: string, generation?: number): void => {
    const briefing = overlay.querySelector<HTMLElement>("[data-nestor-briefing]");
    if (briefing) briefing.textContent = message;
    const button = overlay.querySelector<HTMLButtonElement>(".gx-dna-next");
    if (!button) return;
    button.title = message;
    if (generation !== undefined) {
      button.textContent = `ADN · génération ${generation} ↗`;
      button.setAttribute("aria-label", `Faire évoluer le bosquet ADN · génération actuelle ${generation}`);
    }
  };

  /** While a provider composes: the field reads as waiting and cannot send twice. */
  const setRequestBusy = (busy: boolean): void => {
    if (!nestorEnabled || !askInput || !askSend) return;
    overlay.classList.toggle("gx-welcome--asking", busy);
    askInput.disabled = busy || !requestEnabled;
    askSend.disabled = busy || !requestEnabled;
    askSend.textContent = busy ? (center ? "Préparation…" : "Composing…") : requestLabel;
    askInput.setAttribute("aria-busy", String(busy));
  };

  const setRequestEnabled = (enabled: boolean): void => {
    requestEnabled = enabled && typeof hooks?.coauthor?.onRequest === "function";
    applyRequestEnabled();
  };

  /** What actually happened — including "nothing", which is a real and reportable answer. */
  const showOutcome = (result: CoauthorOutcome | null): void => {
    if (!nestorEnabled) return;
    const outcome = overlay.querySelector<HTMLElement>("[data-proposal-outcome]");
    if (!outcome) return;
    if (!result) {
      outcome.textContent = "";
      delete outcome.dataset.outcome;
      return;
    }
    outcome.dataset.outcome = result.status;
    if (result.status === "accepted") {
      outcome.textContent = result.commit
        ? `Applied as revision ${result.commit.revision}. Undo in the editor reverses it.`
        : "Applied.";
    } else if (result.status === "discarded") {
      // Said plainly, because "nothing happened" is the property the person was promised.
      outcome.textContent = "Discarded. The scene was not changed.";
    } else if (result.status === "stale") {
      outcome.textContent = `Not applied — the scene moved to revision ${result.currentRevision} while this was waiting.`;
    } else {
      outcome.textContent = `Not applied — ${result.error}`;
    }
  };

  /**
   * Renders the tour's current stop, or clears it.
   *
   * `textContent` throughout. The narration is authored copy today, but the stop list is data
   * and data eventually comes from somewhere else.
   */
  const showTour = (state: NestorTourState): void => {
    if (!nestorEnabled) return;
    const running = state.status === "running" && state.stop !== null;
    const tour = overlay.querySelector<HTMLElement>("[data-nestor-tour]");
    const start = overlay.querySelector<HTMLButtonElement>("[data-tour-start]");
    const wasInTour = tour?.contains(document.activeElement);
    const fromStart = running && start === document.activeElement;
    overlay.classList.toggle("gx-welcome--touring", running);
    const position = overlay.querySelector<HTMLElement>("[data-tour-position]");
    const line = overlay.querySelector<HTMLElement>("[data-tour-line]");
    const dots = overlay.querySelector<HTMLElement>("[data-tour-dots]");
    const previous = overlay.querySelector<HTMLButtonElement>("[data-tour-previous]");
    const next = overlay.querySelector<HTMLButtonElement>("[data-tour-next]");
    if (!running) {
      // `tourStopId`, not `tourStop`: the End-tour button already owns `data-tour-stop`, and
      // one attribute meaning both "which stop is showing" and "the control that ends it"
      // makes `[data-tour-stop]` resolve to two unrelated elements.
      delete overlay.dataset.tourStopId;
      // The button that started it takes the keyboard back, exactly as the proposal card does.
      if (wasInTour) start?.focus();
      return;
    }
    overlay.dataset.tourStopId = state.stop!.id;
    if (position) position.textContent = describeTourPosition(state);
    if (line) line.textContent = state.stop!.line;
    if (previous) previous.disabled = state.index === 0;
    // The last stop ends the tour rather than pretending there is somewhere else to go.
    if (next) {
      next.textContent = state.atLast ? "Finish" : "Next";
      if (fromStart) next.focus({ preventScroll: true });
    }
    if (dots) {
      dots.replaceChildren(...Array.from({ length: state.total }, (_, index) => {
        const dot = document.createElement("i");
        if (index === state.index) dot.className = "is-current";
        else if (index < state.index) dot.className = "is-done";
        return dot;
      }));
    }
  };

  overlay.querySelector<HTMLButtonElement>("[data-tour-start]")?.addEventListener("click", () => hooks?.tour?.onStart?.());
  overlay.querySelector<HTMLButtonElement>("[data-tour-next]")?.addEventListener("click", () => hooks?.tour?.onNext?.());
  overlay.querySelector<HTMLButtonElement>("[data-tour-previous]")?.addEventListener("click", () => hooks?.tour?.onPrevious?.());
  overlay.querySelector<HTMLButtonElement>("[data-tour-stop]")?.addEventListener("click", () => hooks?.tour?.onStop?.());
  overlay.querySelector<HTMLElement>("[data-nestor-tour]")?.addEventListener("keydown", (event) => {
    if ((event as KeyboardEvent).key !== "Escape") return;
    event.stopPropagation();
    hooks?.tour?.onStop?.();
  });

  // The request field. Without a provider it is disabled and says so — one true sentence in the
  // place the person would have typed, and a form that cannot submit: the page makes no request.
  const onRequest = hooks?.coauthor?.onRequest;
  requestEnabled = typeof onRequest === "function" && hooks?.coauthor?.requestEnabled !== false;
  applyRequestEnabled();
  overlay.querySelector<HTMLFormElement>("[data-nestor-ask]")?.addEventListener("submit", (event) => {
    event.preventDefault();
    const request = askInput?.value.trim() ?? "";
    if (!onRequest || !askInput || askInput.disabled || request.length === 0) return;
    proposalOrigin = askInput;
    onRequest(request, focusCheck.checked ? focusId ?? undefined : undefined);
    focusCheck.checked = false;
  });

  overlay.querySelectorAll<HTMLButtonElement>("[data-nestor-topic]").forEach((button) => {
    button.disabled = !onNestorTopic;
    button.addEventListener("click", () => {
      const topic = button.dataset.nestorTopic;
      if (topic !== "build" && topic !== "play" && topic !== "explore") return;
      // Remembered so answering the proposal returns the keyboard to the button that asked
      // for it, rather than to wherever the DOM happens to start.
      proposalOrigin = button;
      onNestorTopic?.(topic);
    });
  });
  // Delegated: the rows are rebuilt on every render, so per-row listeners would have to be
  // re-attached each time and would leak the ones they replaced.
  overlay.querySelector<HTMLElement>("[data-proposal-lines]")?.addEventListener("change", (event) => {
    const box = event.target as HTMLInputElement | null;
    const index = Number(box?.dataset.proposalCommand);
    if (!Number.isInteger(index)) return;
    hooks?.coauthor?.onToggleCommand?.(index);
  });
  overlay.querySelector<HTMLButtonElement>("[data-proposal-accept]")?.addEventListener("click", () => {
    hooks?.coauthor?.onAccept?.();
  });
  overlay.querySelector<HTMLButtonElement>("[data-proposal-discard]")?.addEventListener("click", () => {
    hooks?.coauthor?.onDiscard?.();
  });
  // Escape discards, matching every other dismissible surface in the product. Bound on the
  // card rather than the document so it cannot swallow Escape from the editor or a dialog.
  overlay.querySelector<HTMLElement>("[data-nestor-proposal]")?.addEventListener("keydown", (event) => {
    if ((event as KeyboardEvent).key !== "Escape") return;
    event.stopPropagation();
    hooks?.coauthor?.onDiscard?.();
  });
  const editor = overlay.querySelector(".gx-go-editor");
  if (onEnter) {
    editor?.addEventListener("click", () => { onEnter(); dispose(); });
  } else {
    editor?.remove();
  }
  // The second destination from §5. Added only when a caller supplies it, so the button can
  // never be a dead control — the front door should not advertise a room that is not there.
  if (onGames) {
    const games = document.createElement("button");
    games.type = "button";
    games.className = "gx-go-games";
    games.textContent = "Games & Playgrounds";
    games.addEventListener("click", () => { onGames(); dispose(); });
    overlay.querySelector(".gx-actions")?.append(games);
  }
  // §5's third destination. Same rule: added only when wired, so it is never a dead button.
  if (onBrowse) {
    const browse = document.createElement("button");
    browse.type = "button";
    browse.className = "gx-go-browse";
    browse.textContent = "Browse Scenes";
    browse.addEventListener("click", () => { onBrowse(); dispose(); });
    overlay.querySelector(".gx-actions")?.append(browse);
  }
  if (hooks?.onOpenKidX) {
    const kidX = document.createElement("button");
    kidX.type = "button";
    kidX.className = "gx-go-kidx";
    // Share the existing application row. Growing this bottom-anchored card would
    // move its actions over the showroom's clickable physics bodies.
    if (!hooks.onOpenLlmX) kidX.style.gridColumn = "1 / -1";
    kidX.textContent = "KidX · First Drive";
    kidX.addEventListener("click", hooks.onOpenKidX);
    overlay.querySelector(".gx-actions")?.append(kidX);
  }
  if (hooks?.onOpenLlmX) {
    const llmx = document.createElement("button");
    llmx.type = "button";
    llmx.className = "gx-go-llmx";
    if (!hooks.onOpenKidX) llmx.style.gridColumn = "1 / -1";
    llmx.textContent = "LLMx · Forge nocturne";
    llmx.addEventListener("click", hooks.onOpenLlmX);
    overlay.querySelector(".gx-actions")?.append(llmx);
  }
  if (hooks?.onOpenDiskX) {
    const diskx = document.createElement("button");
    diskx.type = "button";
    diskx.className = "gx-go-diskx";
    // A third application takes its own full row under the KidX/LLMx pair.
    diskx.style.gridColumn = "1 / -1";
    diskx.textContent = "DiskX · Vos disques en ville";
    diskx.addEventListener("click", hooks.onOpenDiskX);
    overlay.querySelector(".gx-actions")?.append(diskx);
  }
  if (hooks?.onOpenEcosystem) {
    const ecosystem = document.createElement("button");
    ecosystem.type = "button";
    ecosystem.className = "gx-go-ecosystem";
    ecosystem.style.gridColumn = "1 / -1";
    ecosystem.textContent = "La maison connectée · visite 3D par Nestor";
    ecosystem.addEventListener("click", hooks.onOpenEcosystem);
    overlay.querySelector(".gx-actions")?.append(ecosystem);
  }
  if (hooks?.onOpenNetX) {
    const netx = document.createElement("button");
    netx.type = "button";
    netx.className = "gx-go-netx";
    netx.style.gridColumn = "1 / -1";
    netx.textContent = "NetX · Le réseau de la maison en 3D";
    netx.addEventListener("click", hooks.onOpenNetX);
    overlay.querySelector(".gx-actions")?.append(netx);
  }
  const dock = overlay.querySelector<HTMLElement>(".gx-actions");
  if (dock && center) {
    dock.lang = "fr";
    const label = (selector: string, title: string, subtitle: string): void => {
      const button = dock.querySelector(selector);
      const hint = document.createElement("small");
      hint.textContent = subtitle;
      button?.replaceChildren(title, hint);
    };
    label(".gx-go-editor", "Studio", "Modifier simplement");
    label(".gx-go-browse", "Créations", "Mondes à explorer");
    label(".gx-go-games", "Jouer", "Jeux et défis");
    const browse = dock.querySelector(".gx-go-browse");
    if (browse) dock.querySelector(".gx-go-editor")?.after(browse);
    const apps = document.createElement("details");
    apps.className = "gx-center-apps";
    apps.innerHTML = '<summary>Ateliers <small>Robots, mondes, données</small></summary><div class="gx-center-apps-list"><span>À découvrir</span></div>';
    const list = apps.querySelector(".gx-center-apps-list")!;
    const dna = document.createElement("a");
    dna.href = import.meta.env.BASE_URL + "?app=dna";
    dna.textContent = "ADN × physique · Créer une variante";
    list.append(dna);
    const math = document.createElement("a");
    math.className = "gx-go-ten-workshop";
    math.href = import.meta.env.BASE_URL + "math-lab.html?level=numbers";
    math.textContent = "Math Lab · Nombres et calculs";
    list.append(math);
    const vr = document.createElement("a");
    vr.className = "gx-go-vr";
    vr.href = import.meta.env.BASE_URL + "?app=vr-lab";
    vr.textContent = "Atelier VR · Mains et manettes";
    list.append(vr);
    const quest3 = document.createElement("a");
    quest3.className = "gx-go-quest3";
    quest3.href = import.meta.env.BASE_URL + "?app=quest3";
    quest3.textContent = "NACRE · Observatoire sur écran ou en VR";
    list.append(quest3);
    // Nestor VR's station is a page of its own: a plain link, so it opens the same way on the Quest.
    const station = document.createElement("a");
    station.className = "gx-go-station";
    station.href = import.meta.env.BASE_URL + "station.html";
    station.textContent = "Nestor VR · La station de la maison";
    list.append(station);
    if (hooks?.onOpenIsland) {
      const island = document.createElement("button");
      island.type = "button";
      island.className = "gx-go-island";
      island.textContent = "L’île d’Eko · monde vivant";
      island.addEventListener("click", hooks.onOpenIsland);
      list.append(island);
    }
    for (const button of dock.querySelectorAll(".gx-go-kidx,.gx-go-llmx,.gx-go-diskx,.gx-go-ecosystem,.gx-go-netx")) list.append(button);
    const pick = (selector: string): HTMLElement | null => list.querySelector<HTMLElement>(selector);
    const groups: [string, (HTMLElement | null)[]][] = [
      ["Créer et apprendre", [dna, math, pick(".gx-go-kidx")]],
      ["Explorer en 3D", [station, quest3, vr, pick(".gx-go-llmx"), pick(".gx-go-island")]],
      ["Données AgentX", [pick(".gx-go-diskx"), pick(".gx-go-ecosystem"), pick(".gx-go-netx")]],
    ];
    list.replaceChildren();
    for (const [name, entries] of groups) {
      const actions = entries.filter((entry): entry is HTMLElement => entry !== null);
      if (!actions.length) continue;
      const heading = document.createElement("h3"); heading.textContent = name;
      list.append(heading, ...actions);
    }
    apps.addEventListener("keydown", (event) => {
      if (event.key !== "Escape" || !apps.open) return;
      event.stopPropagation();
      apps.open = false;
      apps.querySelector("summary")?.focus();
    });
    dock.append(apps);
    if (hooks?.onOpenArchive) {
      const archive = document.createElement("button");
      archive.type = "button";
      archive.className = "gx-go-archive";
      archive.append("Archives & labo");
      const hint = document.createElement("small");
      hint.textContent = "Reprises et prototypes";
      archive.append(hint);
      archive.addEventListener("click", () => { hooks.onOpenArchive?.(); dispose(); });
      dock.append(archive);
    }
    overlay.append(dock);
  }
  if (center && hooks?.onNextGeneration) {
    const life = document.createElement("button");
    life.type = "button";
    life.className = "gx-dna-next";
    life.textContent = "ADN · génération suivante";
    life.title = "Faire évoluer le bosquet visible, puis l’examiner dans le Studio";
    life.addEventListener("click", hooks.onNextGeneration);
    overlay.querySelector(".gx-nestor-topics")?.append(life);
  }
  if (!dock?.children.length) dock?.remove();
  container.append(style, overlay);
  return { present, observeLiveActivity, observeMission, showProposal, showOutcome, showNotice, showDnaStatus, setRequestBusy, setRequestEnabled, setRequestFocus, showTour, reset, dispose };
}
