import {
  createContext,
  createElement,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react";

// The desktop app's updater (`window.lingerDesktop.update`), shared across the
// account menu, the floating update capsule, and the release notes dialog.
export type DesktopUpdateChannel = "stable" | "beta" | "canary";
export type DesktopUpdateScope = "web" | "backend" | "shell";
export type DesktopUpdateActionKind =
  | "reload-page"
  | "restart-services"
  | "restart-app"
  | "download-shell";

export type DesktopChangelogIcon =
  | "sparkles"
  | "zap"
  | "message"
  | "cpu"
  | "shield"
  | "wrench"
  | "layout"
  | "plug";

export interface DesktopChangelogHighlight {
  readonly icon: DesktopChangelogIcon;
  readonly title: string;
  readonly summary: string;
  readonly image?: string;
}

export interface DesktopChangelogLocaleBlock {
  readonly headline: string;
  readonly highlights: readonly DesktopChangelogHighlight[];
  readonly fixes: readonly string[];
}

export interface DesktopChangelogEntry {
  readonly version: string;
  readonly publishedAt: string;
  readonly zh: DesktopChangelogLocaleBlock;
  readonly en: DesktopChangelogLocaleBlock;
}

export interface DesktopChangelogFeed {
  readonly schema: 1;
  readonly generatedAt: string;
  readonly releases: readonly DesktopChangelogEntry[];
}

export interface DesktopRollbackNotice {
  readonly fromVersion: string;
  readonly toVersion: string;
  readonly reason: string;
}

export interface DesktopVersionInfo {
  readonly shellVersion: string;
  readonly appVersion: string;
  readonly channel: DesktopUpdateChannel;
  readonly lastSeenChangelogVersion?: string;
  readonly rollbackNotice?: DesktopRollbackNotice;
}

export interface DesktopUpdateProgress {
  readonly bytesDownloaded: number;
  readonly bytesTotal: number;
  readonly changedModules: readonly string[];
}

export type DesktopUpdateState =
  | { readonly kind: "idle" }
  | { readonly kind: "checking" }
  | {
      readonly kind:
        | "downloading"
        | "ready"
        | "waiting"
        | "installing"
        | "available";
      readonly version: string;
      readonly scope?: DesktopUpdateScope;
      readonly action?: DesktopUpdateActionKind;
      readonly progress?: DesktopUpdateProgress;
    }
  | { readonly kind: "failed"; readonly error: string };

export interface DesktopUpdateBridge {
  getState(): Promise<DesktopUpdateState>;
  getInfo?(): Promise<Partial<DesktopVersionInfo>>;
  onState(callback: (state: DesktopUpdateState) => void): () => void;
  install(): Promise<void>;
  check(): Promise<void>;
  reloadPage?(): Promise<void>;
  dismissRollbackNotice?(): Promise<void>;
  getChangelog?(): Promise<DesktopChangelogFeed | null>;
  markChangelogSeen?(version: string): Promise<Partial<DesktopVersionInfo>>;
}

interface DesktopShellApi {
  readonly version?: string;
  readonly update?: DesktopUpdateBridge;
}

export interface DesktopUpdate {
  readonly version: string;
  readonly info: Partial<DesktopVersionInfo> | undefined;
  readonly state: DesktopUpdateState | undefined;
  readonly bridge: DesktopUpdateBridge | undefined;
  readonly changelogOpen: boolean;
  readonly initialChangelogVersion: string | undefined;
  readonly canOpenChangelog: boolean;
  readonly isPostUpdateUnseen: boolean;
  readonly capsuleVisible: boolean;
  install(): void;
  check(): void;
  openChangelog(version?: string): void;
  closeChangelog(): void;
  dismissCapsule(): void;
  markChangelogSeen(version: string): void;
  dismissRollbackNotice(): void;
}

const SEMVER_RE = /^\d+\.\d+\.\d+(-[0-9A-Za-z][0-9A-Za-z.-]*)?$/;

function desktopShellApi(): DesktopShellApi | undefined {
  return typeof window === "undefined"
    ? undefined
    : (window as { lingerDesktop?: DesktopShellApi }).lingerDesktop;
}

function capsuleKeyFor(
  state: DesktopUpdateState | undefined,
  info: Partial<DesktopVersionInfo> | undefined,
  version: string,
  changelogOpen: boolean,
): string | null {
  if (info?.rollbackNotice) {
    return `rb:${info.rollbackNotice.fromVersion}:${info.rollbackNotice.toVersion}`;
  }
  const kind = state?.kind;
  if (!kind || kind === "checking") return null;
  if (kind === "idle") {
    return info?.lastSeenChangelogVersion &&
      info.lastSeenChangelogVersion !== version
      ? `seen:${version}`
      : null;
  }
  if (kind === "failed") return `fail:${state.error}`;
  if (kind === "installing")
    return changelogOpen ? null : `inst:${state.version}`;
  return `${kind}:${state.version}:${state.action ?? ""}`;
}

const DesktopUpdateContext = createContext<DesktopUpdate | null | undefined>(
  undefined,
);

function useDesktopUpdateStore(
  hosted: boolean,
  enabled: boolean,
): DesktopUpdate | undefined {
  const [shell] = useState(() => (enabled ? desktopShellApi() : undefined));
  const [state, setState] = useState<DesktopUpdateState>();
  const [info, setInfo] = useState<Partial<DesktopVersionInfo>>();
  const [changelogOpen, setChangelogOpen] = useState(false);
  const [initialChangelogVersion, setInitialChangelogVersion] =
    useState<string>();
  const [dismissedKey, setDismissedKey] = useState<string | null>(null);
  const seededRef = useRef(false);
  const api = shell?.update;

  useEffect(() => {
    if (!enabled || !api) return;
    let active = true;
    const refreshInfo = () => {
      void api
        .getInfo?.()
        .then((next) => {
          if (!active || !next) return;
          setInfo(next);
          const appVer = next.appVersion ?? next.shellVersion;
          if (
            !seededRef.current &&
            !next.lastSeenChangelogVersion &&
            !next.rollbackNotice &&
            appVer &&
            api.markChangelogSeen &&
            SEMVER_RE.test(appVer)
          ) {
            seededRef.current = true;
            void api
              .markChangelogSeen(appVer)
              .then((updated) => {
                if (active && updated) setInfo(updated);
              })
              .catch(() => undefined);
          }
        })
        .catch(() => undefined);
    };
    void api
      .getState()
      .then((next) => {
        if (active) setState(next);
      })
      .catch(() => undefined);
    refreshInfo();
    const off = api.onState((next) => {
      setState(next);
      if (next.kind === "idle") refreshInfo();
    });
    return () => {
      active = false;
      off();
    };
  }, [api, enabled]);

  const version = info?.appVersion ?? shell?.version ?? "";
  const isPostUpdateUnseen = Boolean(
    state?.kind === "idle" &&
    !info?.rollbackNotice &&
    info?.lastSeenChangelogVersion &&
    info.lastSeenChangelogVersion !== version,
  );
  const noticeKey = capsuleKeyFor(state, info, version, changelogOpen);
  const capsuleVisible = Boolean(
    hosted && api && noticeKey !== null && dismissedKey !== noticeKey,
  );

  const markChangelogSeen = useCallback(
    (seenVersion: string) => {
      setInfo((prev) =>
        prev ? { ...prev, lastSeenChangelogVersion: seenVersion } : prev,
      );
      if (!api?.markChangelogSeen || !SEMVER_RE.test(seenVersion)) return;
      void api
        .markChangelogSeen(seenVersion)
        .then((updated) => {
          if (updated) setInfo(updated);
        })
        .catch(() => undefined);
    },
    [api],
  );

  const dismissRollbackNotice = useCallback(() => {
    setInfo((prev) => (prev ? { ...prev, rollbackNotice: undefined } : prev));
    void api?.dismissRollbackNotice?.().catch(() => undefined);
  }, [api]);

  const openChangelog = useCallback((targetVersion?: string) => {
    setInitialChangelogVersion(targetVersion);
    setChangelogOpen(true);
  }, []);

  const closeChangelog = useCallback(() => {
    if (state?.kind === "installing") return;
    setChangelogOpen(false);
    if (isPostUpdateUnseen) markChangelogSeen(version);
  }, [isPostUpdateUnseen, markChangelogSeen, state?.kind, version]);

  const dismissCapsule = useCallback(() => {
    if (state?.kind === "installing") return;
    if (noticeKey) setDismissedKey(noticeKey);
    if (isPostUpdateUnseen) markChangelogSeen(version);
  }, [isPostUpdateUnseen, markChangelogSeen, noticeKey, state?.kind, version]);

  const install = useCallback(() => {
    void api?.install().catch(() => undefined);
  }, [api]);

  const check = useCallback(() => {
    void api?.check().catch(() => undefined);
  }, [api]);

  return useMemo(() => {
    if (!shell?.version) return undefined;
    return {
      version,
      info,
      state,
      bridge: api,
      changelogOpen,
      initialChangelogVersion,
      canOpenChangelog: Boolean(hosted && api),
      isPostUpdateUnseen,
      capsuleVisible,
      install,
      check,
      openChangelog,
      closeChangelog,
      dismissCapsule,
      markChangelogSeen,
      dismissRollbackNotice,
    };
  }, [
    api,
    capsuleVisible,
    changelogOpen,
    check,
    closeChangelog,
    dismissCapsule,
    dismissRollbackNotice,
    hosted,
    info,
    initialChangelogVersion,
    install,
    isPostUpdateUnseen,
    markChangelogSeen,
    openChangelog,
    shell?.version,
    state,
    version,
  ]);
}

/** Shares one desktop updater subscription across the shell, menu, capsule, and changelog modal. */
export function DesktopUpdateProvider({ children }: { children: ReactNode }) {
  const value = useDesktopUpdateStore(true, true) ?? null;
  return createElement(DesktopUpdateContext.Provider, { value }, children);
}

/**
 * The desktop app's version and update, or undefined in a browser. Uses the
 * shared `DesktopUpdateProvider` when mounted inside the shell, or subscribes
 * standalone in isolated component renders.
 */
export function useDesktopUpdate(): DesktopUpdate | undefined {
  const fromContext = useContext(DesktopUpdateContext);
  const standalone = useDesktopUpdateStore(false, fromContext === undefined);
  if (fromContext !== undefined) {
    return fromContext ?? undefined;
  }
  return standalone;
}
