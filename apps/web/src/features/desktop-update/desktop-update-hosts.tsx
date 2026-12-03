import { lazy, Suspense } from "react";

import { useDesktopUpdate } from "@/features/auth/desktop-update";

// Kept off the initial JavaScript graph; only loaded when the desktop updater
// actually has a visible notification or the user opens Release notes.
const LazyDesktopUpdateCapsule = lazy(async () => ({
  default: (await import("./desktop-update-capsule")).DesktopUpdateCapsule,
}));

const LazyDesktopChangelogDialog = lazy(async () => ({
  default: (await import("./desktop-changelog-dialog")).DesktopChangelogDialog,
}));

/** Renders the lazy top-right porcelain update capsule only while an update notice is active. */
export function DesktopUpdateCapsuleHost() {
  const desktop = useDesktopUpdate();
  if (!desktop?.capsuleVisible) return null;
  return (
    <Suspense fallback={null}>
      <LazyDesktopUpdateCapsule />
    </Suspense>
  );
}

/** Renders the lazy editorial monograph release notes dialog only while open. */
export function DesktopChangelogDialogHost() {
  const desktop = useDesktopUpdate();
  if (!desktop?.changelogOpen) return null;
  return (
    <Suspense fallback={null}>
      <LazyDesktopChangelogDialog />
    </Suspense>
  );
}
