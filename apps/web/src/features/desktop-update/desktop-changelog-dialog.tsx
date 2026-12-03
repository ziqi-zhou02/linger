import {
  ArrowDown01Icon,
  ArrowUpRight01Icon,
  Cancel01Icon,
  Loading03Icon,
} from "@hugeicons/core-free-icons";
import { useEffect, useId, useMemo, useState } from "react";

import { BrandMark } from "@/components/ui/brand-mark";
import { Icon } from "@/components/ui/icon";
import { ModalDialog } from "@/components/ui/modal-dialog";
import { Skeleton } from "@/components/ui/skeleton";
import {
  type DesktopChangelogEntry,
  type DesktopChangelogFeed,
  type DesktopUpdateActionKind,
  type DesktopUpdateBridge,
  type DesktopUpdateState,
  useDesktopUpdate,
} from "@/features/auth/desktop-update";
import { commonMessages } from "@/i18n/common.messages";
import type { Language, Translate } from "@/i18n/language";
import { useTranslation } from "@/i18n/use-translation";

import { desktopChangelogMessages as m } from "./desktop-changelog.messages";
import "./desktop-update.css";

const GITHUB_RELEASES_URL = "https://github.com/simplexai-labs/linger/releases";
const EN_MONTHS = [
  "Jan",
  "Feb",
  "Mar",
  "Apr",
  "May",
  "Jun",
  "Jul",
  "Aug",
  "Sep",
  "Oct",
  "Nov",
  "Dec",
] as const;

type UpdatableState = Extract<
  DesktopUpdateState,
  { kind: "downloading" | "ready" | "waiting" | "installing" | "available" }
>;

interface RailVersionRow {
  readonly version: string;
  readonly publishedAt?: string;
  readonly entry?: DesktopChangelogEntry;
}

function isUpdatableState(
  state: DesktopUpdateState | undefined,
): state is UpdatableState {
  return (
    state?.kind === "ready" ||
    state?.kind === "waiting" ||
    state?.kind === "downloading" ||
    state?.kind === "installing" ||
    state?.kind === "available"
  );
}

function baseSemverOf(version: string): string {
  const dash = version.indexOf("-");
  return dash === -1 ? version : version.slice(0, dash);
}

function findChangelogEntry(
  releases: readonly DesktopChangelogEntry[],
  version: string,
): DesktopChangelogEntry | undefined {
  const exact = releases.find((entry) => entry.version === version);
  if (exact) return exact;
  if (version.includes("-")) {
    const base = baseSemverOf(version);
    return releases.find((entry) => entry.version === base);
  }
  return undefined;
}

function formatReleaseDate(
  isoDate: string,
  language: Language,
  short: boolean,
  t: Translate,
): string {
  const parts = isoDate.split("-").map(Number);
  const [year, month, day] = parts;
  if (
    !year ||
    !month ||
    !day ||
    month < 1 ||
    month > 12 ||
    day < 1 ||
    day > 31
  ) {
    return isoDate;
  }
  const isZh = language === "zh-CN";
  if (short) {
    return t(m.shortDate, {
      month: isZh ? String(month) : (EN_MONTHS[month - 1] ?? String(month)),
      day: String(day),
    });
  }
  return t(m.fullDate, {
    year: String(year),
    month: isZh
      ? String(month).padStart(2, "0")
      : (EN_MONTHS[month - 1] ?? String(month)),
    day: isZh ? String(day).padStart(2, "0") : String(day),
  });
}

function resolveUpdateAction(state: UpdatableState): DesktopUpdateActionKind {
  if (state.action) return state.action;
  if (state.kind === "available") return "download-shell";
  if (state.scope === "web") return "reload-page";
  if (state.scope === "backend") return "restart-services";
  return "restart-app";
}

function resolveScopeText(
  state: DesktopUpdateState | undefined,
  isViewingTarget: boolean,
  t: Translate,
): string {
  if (!state || state.kind === "idle" || state.kind === "checking") return "";
  if (state.kind === "failed") return t(m.scopeFailed);
  if (!isViewingTarget) return "";
  if (state.kind === "waiting") return t(m.scopeWaiting);
  if (state.kind === "downloading") return t(m.scopeDownloading);
  if (state.kind === "installing") return t(m.scopeInstalling);
  switch (resolveUpdateAction(state)) {
    case "reload-page":
      return t(m.scopeReloadPage);
    case "restart-services":
      return t(m.scopeRestartServices);
    case "download-shell":
      return t(m.scopeDownloadShell);
    default:
      return t(m.scopeRestartApp);
  }
}

function isInteractiveTarget(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false;
  return Boolean(
    target.closest("button, a, input, textarea, select, [role='button']"),
  );
}

const cachedFeedByBridge = new WeakMap<
  DesktopUpdateBridge,
  DesktopChangelogFeed | null
>();

/** Two-pane Swiss editorial monograph release notes and update dialog (v5.2). */
export function DesktopChangelogDialog() {
  const desktop = useDesktopUpdate();
  const { language, t } = useTranslation();
  const titleId = useId();

  const state = desktop?.state;
  const info = desktop?.info;
  const bridge = desktop?.bridge;
  const currentVersion = desktop?.version ?? "";
  const updatable = isUpdatableState(state) ? state : undefined;

  const [changelog, setChangelog] = useState<
    DesktopChangelogFeed | null | undefined
  >(() => (bridge ? cachedFeedByBridge.get(bridge) : undefined));
  const [changelogLoading, setChangelogLoading] = useState(false);

  const targetForFetch =
    desktop?.initialChangelogVersion ?? updatable?.version ?? currentVersion;

  useEffect(() => {
    if (!desktop?.changelogOpen) return;
    if (!bridge?.getChangelog) {
      setChangelog(null);
      return;
    }
    const cached = cachedFeedByBridge.get(bridge);
    const hasTarget =
      cached &&
      (!targetForFetch ||
        Boolean(findChangelogEntry(cached.releases, targetForFetch)));
    if (
      cached !== undefined &&
      (cached === null ? !targetForFetch : hasTarget)
    ) {
      setChangelog(cached);
      return;
    }
    let active = true;
    setChangelogLoading(true);
    void bridge
      .getChangelog()
      .then((feed) => {
        if (!active) return;
        const next = feed ?? null;
        cachedFeedByBridge.set(bridge, next);
        setChangelog(next);
      })
      .catch(() => {
        if (!active) return;
        setChangelog((previous) => previous ?? null);
      })
      .finally(() => {
        if (active) setChangelogLoading(false);
      });
    return () => {
      active = false;
    };
  }, [bridge, desktop?.changelogOpen, targetForFetch]);

  const releases = useMemo(
    () => changelog?.releases ?? [],
    [changelog?.releases],
  );

  const defaultSelectedVersion = useMemo(() => {
    if (desktop?.initialChangelogVersion) {
      return desktop.initialChangelogVersion;
    }
    if (info?.rollbackNotice) return info.rollbackNotice.toVersion;
    if (updatable) return updatable.version;
    return releases[0]?.version ?? currentVersion;
  }, [
    currentVersion,
    desktop?.initialChangelogVersion,
    info?.rollbackNotice,
    releases,
    updatable,
  ]);

  const rows: RailVersionRow[] = useMemo(() => {
    const items: RailVersionRow[] = releases.map((entry) => ({
      version: entry.version,
      publishedAt: entry.publishedAt,
      entry,
    }));
    const neededTop = updatable?.version ?? defaultSelectedVersion;
    if (neededTop && !items.some((row) => row.version === neededTop)) {
      const matched = findChangelogEntry(releases, neededTop);
      items.unshift({
        version: neededTop,
        publishedAt: matched?.publishedAt,
        entry: matched,
      });
    }
    if (items.length === 0 && currentVersion) {
      items.push({ version: currentVersion });
    }
    return items;
  }, [currentVersion, defaultSelectedVersion, releases, updatable?.version]);

  const [selectedVersion, setSelectedVersion] = useState(
    defaultSelectedVersion,
  );
  const [fixesOpen, setFixesOpen] = useState(false);
  const [waitingForceConfirm, setWaitingForceConfirm] = useState(false);
  const [failedImages, setFailedImages] = useState<ReadonlySet<string>>(
    () => new Set(),
  );

  const activeVersion = rows.some((row) => row.version === selectedVersion)
    ? selectedVersion
    : (rows[0]?.version ?? currentVersion);

  const activeRow = rows.find((row) => row.version === activeVersion);
  const activeEntry = activeRow?.entry;
  const isInstalling = state?.kind === "installing";
  const isViewingTarget = Boolean(
    updatable && activeVersion === updatable.version,
  );
  const isViewingCurrent = activeVersion === currentVersion;
  const isViewingJustUpdated = Boolean(
    isViewingCurrent && desktop?.isPostUpdateUnseen,
  );

  useEffect(() => {
    setSelectedVersion(defaultSelectedVersion);
    setFixesOpen(false);
    setWaitingForceConfirm(false);
  }, [defaultSelectedVersion]);

  useEffect(() => {
    if (state?.kind !== "waiting") {
      setWaitingForceConfirm(false);
    }
  }, [state?.kind]);

  useEffect(() => {
    if (!desktop?.changelogOpen) return;
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "ArrowDown" || event.key === "ArrowUp") {
        if (rows.length <= 1) return;
        const target = event.target;
        if (
          target instanceof HTMLElement &&
          target.closest("input, textarea, select")
        ) {
          return;
        }
        event.preventDefault();
        const currentIndex = rows.findIndex(
          (row) => row.version === activeVersion,
        );
        const nextIndex =
          event.key === "ArrowDown"
            ? Math.min(rows.length - 1, currentIndex + 1)
            : Math.max(0, currentIndex - 1);
        const nextVersion = rows[nextIndex]?.version;
        if (nextVersion && nextVersion !== activeVersion) {
          setSelectedVersion(nextVersion);
          setFixesOpen(false);
          setWaitingForceConfirm(false);
        }
        return;
      }
      if (
        event.key === "Enter" &&
        !event.isComposing &&
        event.keyCode !== 229 &&
        !event.metaKey &&
        !event.ctrlKey &&
        !event.altKey &&
        !event.shiftKey &&
        isViewingTarget &&
        state?.kind === "ready" &&
        !isInteractiveTarget(event.target)
      ) {
        event.preventDefault();
        desktop.install();
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [activeVersion, desktop, isViewingTarget, rows, state?.kind]);

  if (!desktop || !desktop.changelogOpen) return null;

  const localeBlock = activeEntry
    ? language === "zh-CN"
      ? activeEntry.zh
      : activeEntry.en
    : undefined;
  const highlights = localeBlock ? localeBlock.highlights.slice(0, 3) : [];
  const fixes = localeBlock?.fixes ?? [];

  const datePart = activeRow?.publishedAt
    ? formatReleaseDate(activeRow.publishedAt, language, false, t)
    : t(m.latestLabel);
  const scopePart = resolveScopeText(state, isViewingTarget, t);
  const eyebrow = scopePart ? `${datePart} · ${scopePart}` : datePart;

  let stateTag: {
    readonly tone: "bronze" | "sage" | "neutral" | "danger";
    readonly text: string;
  };
  if (state?.kind === "failed" && activeVersion === rows[0]?.version) {
    stateTag = { tone: "danger", text: t(m.tagFailed) };
  } else if (isViewingTarget && updatable) {
    if (updatable.kind === "waiting") {
      stateTag = { tone: "neutral", text: t(m.tagWaiting) };
    } else if (updatable.kind === "available") {
      stateTag = { tone: "bronze", text: t(m.tagInstaller) };
    } else if (updatable.kind === "downloading") {
      stateTag = { tone: "bronze", text: t(m.tagDownloading) };
    } else if (updatable.kind === "installing") {
      stateTag = { tone: "bronze", text: t(m.tagInstalling) };
    } else {
      stateTag = { tone: "bronze", text: t(m.tagAvailable) };
    }
  } else if (isViewingJustUpdated) {
    stateTag = { tone: "sage", text: t(m.tagJustUpdated) };
  } else if (isViewingCurrent) {
    stateTag = { tone: "sage", text: t(m.tagCurrent) };
  } else {
    stateTag = { tone: "neutral", text: t(m.tagArchive) };
  }

  const readyActionLabel = (() => {
    if (!updatable || updatable.kind !== "ready") return "";
    switch (resolveUpdateAction(updatable)) {
      case "reload-page":
        return t(m.reloadToUpdate);
      case "restart-services":
        return t(m.updateNow);
      default:
        return t(m.restartToUpdate);
    }
  })();

  const downloadProgress =
    isViewingTarget && state?.kind === "downloading"
      ? state.progress
      : undefined;
  const downloadPercent =
    downloadProgress && downloadProgress.bytesTotal > 0
      ? Math.min(
          100,
          Math.max(
            0,
            Math.round(
              (downloadProgress.bytesDownloaded / downloadProgress.bytesTotal) *
                100,
            ),
          ),
        )
      : null;

  return (
    <ModalDialog
      ariaLabel={t(m.dialogLabel)}
      className="du-dialog"
      closeOnBackdrop={!isInstalling}
      onClose={desktop.closeChangelog}
    >
      <div
        aria-labelledby={titleId}
        className="du-dialog-grid"
        data-testid="desktop-changelog-dialog"
      >
        {/* Left pure-typography version rail */}
        <aside className="du-rail">
          <div className="du-rail-header">
            <BrandMark className="du-rail-logo" decorative />
            <span>{t(m.releasesHeading)}</span>
          </div>

          <div className="du-versions">
            {rows.map((row) => {
              const isSelected = row.version === activeVersion;
              const isRowUpdate = Boolean(
                updatable && row.version === updatable.version,
              );
              const isRowCurrent = row.version === currentVersion;
              const isRowJustUpdated = Boolean(
                isRowCurrent && desktop.isPostUpdateUnseen,
              );
              const shortDate = row.publishedAt
                ? formatReleaseDate(row.publishedAt, language, true, t)
                : t(m.latestLabel);
              return (
                <button
                  aria-current={isSelected ? "true" : undefined}
                  className={`du-ver-btn ${isSelected ? "du-ver-btn--active" : ""}`}
                  key={row.version}
                  onClick={() => {
                    setSelectedVersion(row.version);
                    setFixesOpen(false);
                    setWaitingForceConfirm(false);
                  }}
                  type="button"
                >
                  <div className="du-ver-top">{row.version}</div>
                  <div className="du-ver-sub">
                    {shortDate}
                    {isRowUpdate ? (
                      <>
                        {" · "}
                        <span className="du-ver-status--update">
                          {t(m.railUpdateStatus)}
                        </span>
                      </>
                    ) : isRowJustUpdated ? (
                      <>
                        {" · "}
                        <span className="du-ver-status--current">
                          {t(m.railJustUpdatedStatus)}
                        </span>
                      </>
                    ) : isRowCurrent ? (
                      <>
                        {" · "}
                        <span className="du-ver-status--current">
                          {t(m.railCurrentStatus)}
                        </span>
                      </>
                    ) : null}
                  </div>
                </button>
              );
            })}
          </div>

          <div className="du-rail-footer">
            <kbd className="du-kbd">↑</kbd>
            <kbd className="du-kbd">↓</kbd>
            <span>{t(m.switchVersionHint)}</span>
          </div>
        </aside>

        {/* Right editorial monograph pane */}
        <section className="du-main">
          <header className="du-masthead">
            <div className="min-w-0">
              <p className="du-eyebrow">{eyebrow}</p>
              <div className="du-title-row">
                <h2 className="du-title" id={titleId}>
                  Linger {activeVersion}
                </h2>
                <span className={`du-state-tag du-state-tag--${stateTag.tone}`}>
                  {stateTag.text}
                </span>
              </div>
            </div>
            <button
              aria-label={t(commonMessages.close)}
              className="du-close"
              data-voice-close
              disabled={isInstalling}
              onClick={desktop.closeChangelog}
              type="button"
            >
              <Icon icon={Cancel01Icon} size={16} />
            </button>
          </header>

          <div className="du-body">
            {info?.rollbackNotice ? (
              <div className="du-banner du-banner--bronze" role="status">
                <div className="du-banner-body">
                  <div className="du-banner-title">
                    {t(m.rollbackBannerTitle, {
                      version: info.rollbackNotice.toVersion,
                    })}
                  </div>
                  <div className="du-banner-reason">
                    {info.rollbackNotice.reason}
                  </div>
                </div>
                <button
                  className="du-btn du-btn--sec du-btn--sm"
                  onClick={desktop.dismissRollbackNotice}
                  type="button"
                >
                  {t(m.gotIt)}
                </button>
              </div>
            ) : isViewingTarget && state?.kind === "waiting" ? (
              <div className="du-banner du-banner--neutral" role="status">
                <div className="du-banner-body">
                  <div className="du-banner-title">
                    {t(m.waitingBannerTitle)}
                  </div>
                  <div className="du-banner-reason">
                    {t(m.waitingBannerBody)}
                  </div>
                </div>
              </div>
            ) : state?.kind === "failed" ? (
              <div className="du-banner du-banner--danger" role="alert">
                <div className="du-banner-body">
                  <div className="du-banner-title">
                    {t(m.failedBannerTitle)}
                  </div>
                  <div className="du-banner-reason">{state.error}</div>
                </div>
              </div>
            ) : null}

            {changelogLoading && !localeBlock ? (
              <div
                aria-busy="true"
                aria-label={t(m.loadingNotes)}
                className="du-fallback flex flex-col gap-4"
                role="status"
              >
                <Skeleton className="h-5 w-44" />
                <Skeleton className="h-4 w-full" />
                <Skeleton className="h-5 w-52" />
                <Skeleton className="h-4 w-5/6" />
              </div>
            ) : !localeBlock ? (
              <div className="du-fallback">
                <div className="du-fallback-title">{t(m.fallbackTitle)}</div>
                <p className="du-fallback-body">{t(m.fallbackBody)}</p>
              </div>
            ) : (
              <>
                <div className="du-hl-list">
                  {highlights.map((highlight, index) => {
                    const num = String(index + 1).padStart(2, "0");
                    const imageKey = `${activeVersion}:${index}:${highlight.image ?? ""}`;
                    const showImage = Boolean(
                      highlight.image && !failedImages.has(imageKey),
                    );
                    if (showImage && highlight.image) {
                      return (
                        <article
                          className="du-hl-row du-hl-row--has-img"
                          key={`${activeVersion}-${index}`}
                        >
                          <div className="du-hl-img-frame">
                            <img
                              alt=""
                              onError={() => {
                                setFailedImages((previous) => {
                                  const next = new Set(previous);
                                  next.add(imageKey);
                                  return next;
                                });
                              }}
                              src={highlight.image}
                            />
                          </div>
                          <div className="du-hl-img-inner">
                            <span aria-hidden="true" className="du-hl-idx">
                              {num}
                            </span>
                            <div className="du-hl-copy">
                              <div className="du-hl-title">
                                {highlight.title}
                              </div>
                              <p className="du-hl-summary">
                                {highlight.summary}
                              </p>
                            </div>
                          </div>
                        </article>
                      );
                    }
                    return (
                      <article
                        className="du-hl-row"
                        key={`${activeVersion}-${index}`}
                      >
                        <span aria-hidden="true" className="du-hl-idx">
                          {num}
                        </span>
                        <div className="du-hl-copy">
                          <div className="du-hl-title">{highlight.title}</div>
                          <p className="du-hl-summary">{highlight.summary}</p>
                        </div>
                      </article>
                    );
                  })}
                </div>

                {fixes.length > 0 ? (
                  <div className="du-fixes">
                    <button
                      aria-expanded={fixesOpen}
                      className="du-fixes-toggle"
                      onClick={() => setFixesOpen((open) => !open)}
                      type="button"
                    >
                      <span>{t(m.fixesHeading)}</span>
                      <span className="du-fixes-count">{fixes.length}</span>
                      <span aria-hidden="true" className="du-fixes-chevron">
                        <Icon icon={ArrowDown01Icon} size={12} />
                      </span>
                    </button>
                    {fixesOpen ? (
                      <ul className="du-fixes-list">
                        {fixes.map((fix, index) => (
                          <li key={index}>{fix}</li>
                        ))}
                      </ul>
                    ) : null}
                  </div>
                ) : null}
              </>
            )}
          </div>

          <footer className="du-footer">
            {isViewingTarget && state?.kind === "downloading" ? (
              <div className="du-prog-box" role="status">
                <div className="du-prog-top">
                  <span>
                    {downloadProgress?.changedModules &&
                    downloadProgress.changedModules.length > 0
                      ? t(m.downloadingWithModules, {
                          modules: downloadProgress.changedModules.join(" + "),
                        })
                      : t(m.downloadingGeneric)}
                  </span>
                  {downloadPercent !== null ? (
                    <span className="du-prog-strong">{downloadPercent}%</span>
                  ) : null}
                </div>
                <div className="du-prog-track">
                  {downloadPercent !== null ? (
                    <div
                      className="du-prog-fill"
                      style={{ width: `${downloadPercent}%` }}
                    />
                  ) : (
                    <div className="du-prog-fill du-prog-fill--indeterminate" />
                  )}
                </div>
              </div>
            ) : isViewingTarget && state?.kind === "installing" ? (
              <div className="du-prog-box" role="status">
                <div className="du-prog-top">
                  <span className="du-prog-strong">
                    <Icon className="du-spin" icon={Loading03Icon} size={13} />
                    <span>{t(m.applyingProgress)}</span>
                  </span>
                </div>
                <div className="du-prog-track">
                  <div className="du-prog-fill" style={{ width: "100%" }} />
                </div>
              </div>
            ) : (
              <>
                <a
                  className="du-gh-link"
                  href={GITHUB_RELEASES_URL}
                  rel="noopener noreferrer"
                  target="_blank"
                >
                  <span>{t(m.githubLink)}</span>
                  <Icon icon={ArrowUpRight01Icon} size={13} />
                </a>

                <div className="du-footer-actions">
                  {state?.kind === "failed" ? (
                    <>
                      <button
                        className="du-btn du-btn--sec"
                        data-voice-close
                        onClick={desktop.closeChangelog}
                        type="button"
                      >
                        {t(commonMessages.close)}
                      </button>
                      <button
                        className="du-btn du-btn--pri"
                        onClick={desktop.check}
                        type="button"
                      >
                        {t(m.retryCheck)}
                      </button>
                    </>
                  ) : isViewingTarget && state?.kind === "waiting" ? (
                    waitingForceConfirm ? (
                      <>
                        <span className="du-force-prompt">
                          {t(m.forceApplyPrompt)}
                        </span>
                        <button
                          className="du-btn du-btn--sec"
                          onClick={() => setWaitingForceConfirm(false)}
                          type="button"
                        >
                          {t(commonMessages.cancel)}
                        </button>
                        <button
                          className="du-btn du-btn--pri"
                          data-voice-risk="confirm"
                          onClick={() => {
                            setWaitingForceConfirm(false);
                            desktop.install();
                          }}
                          type="button"
                        >
                          {t(m.confirmApplyNow)}
                        </button>
                      </>
                    ) : (
                      <>
                        <button
                          className="du-btn du-btn--ghost"
                          onClick={() => setWaitingForceConfirm(true)}
                          type="button"
                        >
                          {t(m.applyNow)}
                        </button>
                        <button
                          className="du-btn du-btn--sec"
                          disabled
                          type="button"
                        >
                          {t(m.waitingIdleButton)}
                        </button>
                      </>
                    )
                  ) : isViewingTarget && state?.kind === "available" ? (
                    <>
                      <button
                        className="du-btn du-btn--sec"
                        data-voice-close
                        onClick={desktop.closeChangelog}
                        type="button"
                      >
                        {t(m.later)}
                      </button>
                      <button
                        className="du-btn du-btn--pri"
                        onClick={() => {
                          desktop.install();
                          desktop.closeChangelog();
                        }}
                        type="button"
                      >
                        <span>{t(m.downloadInstaller)}</span>
                        <Icon icon={ArrowUpRight01Icon} size={13} />
                      </button>
                    </>
                  ) : isViewingTarget && state?.kind === "ready" ? (
                    <>
                      <button
                        className="du-btn du-btn--sec"
                        data-voice-close
                        onClick={desktop.closeChangelog}
                        type="button"
                      >
                        {t(m.later)}
                      </button>
                      <button
                        className="du-btn du-btn--pri"
                        data-voice-risk="confirm"
                        onClick={desktop.install}
                        type="button"
                      >
                        <span>{readyActionLabel}</span>
                        <span aria-hidden="true" className="du-keycap">
                          ↵
                        </span>
                      </button>
                    </>
                  ) : (
                    <button
                      className="du-btn du-btn--pri"
                      data-voice-close
                      onClick={() => {
                        desktop.markChangelogSeen(currentVersion);
                        desktop.closeChangelog();
                      }}
                      type="button"
                    >
                      {t(m.gotIt)}
                    </button>
                  )}
                </div>
              </>
            )}
          </footer>
        </section>
      </div>
    </ModalDialog>
  );
}
