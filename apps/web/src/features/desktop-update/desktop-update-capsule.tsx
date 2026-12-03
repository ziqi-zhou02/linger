import {
  AlertCircleIcon,
  ArrowTurnBackwardIcon,
  Cancel01Icon,
  Clock01Icon,
  Download04Icon,
  Loading03Icon,
  RefreshIcon,
  Tick02Icon,
} from "@hugeicons/core-free-icons";
import type { ReactNode } from "react";

import { Icon } from "@/components/ui/icon";
import { useDesktopUpdate } from "@/features/auth/desktop-update";
import { useT } from "@/i18n/use-translation";

import { desktopChangelogMessages as m } from "./desktop-changelog.messages";
import "./desktop-update.css";

interface CapsuleView {
  readonly tone?: "rollback" | "failed";
  readonly iconTone?: "sage" | "muted" | "danger";
  readonly icon: typeof RefreshIcon;
  readonly spin?: boolean;
  readonly text: ReactNode;
  readonly cta: string;
  readonly dismissible: boolean;
  readonly targetVersion?: string;
}

/** Single-layer porcelain update capsule anchored inside the active content stage. */
export function DesktopUpdateCapsule() {
  const desktop = useDesktopUpdate();
  const t = useT();

  if (!desktop || !desktop.capsuleVisible) return null;

  const { info, isPostUpdateUnseen, state, version } = desktop;
  let view: CapsuleView | null = null;

  if (info?.rollbackNotice) {
    const rb = info.rollbackNotice;
    view = {
      tone: "rollback",
      icon: ArrowTurnBackwardIcon,
      text: (
        <>
          {t(m.capsuleRollbackPrefix)}
          <span className="du-cap-ver">{rb.toVersion}</span>
        </>
      ),
      cta: t(m.capsuleRollbackAction),
      dismissible: true,
      targetVersion: rb.toVersion,
    };
  } else if (state?.kind === "failed") {
    view = {
      tone: "failed",
      iconTone: "danger",
      icon: AlertCircleIcon,
      text: t(m.capsuleFailedText),
      cta: t(m.capsuleFailedAction),
      dismissible: true,
    };
  } else if (state?.kind === "ready") {
    view = {
      icon: RefreshIcon,
      text: (
        <>
          <span className="du-cap-ver">{state.version}</span>
          <span className="du-cap-muted du-cap-long">
            {t(m.capsuleReadySuffix)}
          </span>
        </>
      ),
      cta: t(m.capsuleReadyAction),
      dismissible: true,
      targetVersion: state.version,
    };
  } else if (state?.kind === "waiting") {
    view = {
      icon: Clock01Icon,
      iconTone: "muted",
      text: (
        <>
          <span className="du-cap-ver">{state.version}</span>
          <span className="du-cap-muted du-cap-long">
            {t(m.capsuleWaitingSuffix)}
          </span>
        </>
      ),
      cta: t(m.capsuleWaitingAction),
      dismissible: true,
      targetVersion: state.version,
    };
  } else if (state?.kind === "downloading") {
    const percent =
      state.progress && state.progress.bytesTotal > 0
        ? Math.min(
            100,
            Math.max(
              0,
              Math.round(
                (state.progress.bytesDownloaded / state.progress.bytesTotal) *
                  100,
              ),
            ),
          )
        : null;
    view = {
      icon: Loading03Icon,
      iconTone: "muted",
      spin: true,
      text: (
        <>
          <span className="du-cap-long">{t(m.capsuleDownloadingPrefix)}</span>
          <span className="du-cap-ver">{state.version}</span>
          {percent !== null ? (
            <span className="du-cap-muted">{percent}%</span>
          ) : null}
        </>
      ),
      cta: t(m.capsuleDownloadingAction),
      dismissible: true,
      targetVersion: state.version,
    };
  } else if (state?.kind === "available") {
    view = {
      icon: Download04Icon,
      text: (
        <>
          <span className="du-cap-long">{t(m.capsuleAvailablePrefix)}</span>
          <span className="du-cap-ver">{state.version}</span>
        </>
      ),
      cta: t(m.capsuleAvailableAction),
      dismissible: true,
      targetVersion: state.version,
    };
  } else if (state?.kind === "installing") {
    view = {
      icon: Loading03Icon,
      iconTone: "muted",
      spin: true,
      text: t(m.capsuleInstallingText),
      cta: t(m.capsuleWaitingAction),
      dismissible: false,
      targetVersion: state.version,
    };
  } else if (isPostUpdateUnseen) {
    view = {
      icon: Tick02Icon,
      iconTone: "sage",
      text: (
        <>
          {t(m.capsulePostUpdatePrefix)}
          <span className="du-cap-ver">{version}</span>
        </>
      ),
      cta: t(m.capsulePostUpdateAction),
      dismissible: true,
      targetVersion: version,
    };
  }

  if (!view) return null;

  const capsuleClass = [
    "du-capsule",
    view.tone ? `du-capsule--${view.tone}` : "",
    view.dismissible ? "" : "du-capsule--has-no-dismiss",
  ]
    .filter(Boolean)
    .join(" ");

  const iconClass = [
    "du-cap-icon",
    view.iconTone ? `du-cap-icon--${view.iconTone}` : "",
  ]
    .filter(Boolean)
    .join(" ");

  return (
    <div className="du-capsule-layer">
      <div className="du-capsule-anchor">
        <div
          aria-label={t(m.capsuleRegion)}
          className={capsuleClass}
          data-testid="desktop-update-capsule"
          role="status"
        >
          <span className="du-cap-lead">
            <span aria-hidden="true" className={iconClass}>
              <Icon
                className={view.spin ? "du-spin" : undefined}
                icon={view.icon}
                size={14}
              />
            </span>
            <span className="du-cap-text">{view.text}</span>
          </span>
          <span aria-hidden="true" className="du-cap-divider" />
          <button
            className="du-cap-cta"
            onClick={() => desktop.openChangelog(view.targetVersion)}
            type="button"
          >
            {view.cta}
          </button>
          {view.dismissible ? (
            <button
              aria-label={t(m.capsuleDismiss)}
              className="du-cap-dismiss"
              data-voice-close
              onClick={desktop.dismissCapsule}
              type="button"
            >
              <Icon icon={Cancel01Icon} size={12} />
            </button>
          ) : null}
        </div>
      </div>
    </div>
  );
}
