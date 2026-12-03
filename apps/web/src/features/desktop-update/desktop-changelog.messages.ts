import { defineMessages } from "@/i18n/messages";

export const desktopChangelogMessages = defineMessages("desktopChangelog", {
  // Capsule labels & CTAs
  capsuleRegion: "App update notification",
  capsuleReadySuffix: "ready",
  capsuleReadyAction: "See changes",
  capsuleWaitingSuffix: "waiting",
  capsuleWaitingAction: "View",
  capsuleDownloadingPrefix: "Downloading ",
  capsuleDownloadingAction: "Progress",
  capsuleInstallingText: "Updating…",
  capsuleAvailablePrefix: "New ",
  capsuleAvailableAction: "Download",
  capsulePostUpdatePrefix: "Updated to ",
  capsulePostUpdateAction: "What's new",
  capsuleRollbackPrefix: "Rolled back to ",
  capsuleRollbackAction: "Details",
  capsuleFailedText: "Update failed",
  capsuleFailedAction: "Retry",
  capsuleDismiss: "Dismiss update notification",

  // Dialog frame & version rail
  dialogLabel: "Release notes",
  releasesHeading: "Releases",
  switchVersionHint: "Switch",
  railUpdateStatus: "Update",
  railJustUpdatedStatus: "Updated",
  railCurrentStatus: "Current",

  // Masthead scope & state tags
  shortDate: "{month} {day}",
  fullDate: "{month} {day}, {year}",
  scopeReloadPage: "Hot update · No restart",
  scopeRestartServices: "Service update · Brief restart",
  scopeRestartApp: "Full update · App restart",
  scopeDownloadShell: "New installer required",
  scopeWaiting: "Busy — updates when idle",
  scopeDownloading: "Downloading update…",
  scopeInstalling: "Applying update…",
  scopeFailed: "Update check failed",
  latestLabel: "Latest",
  tagAvailable: "Available",
  tagWaiting: "Waiting",
  tagDownloading: "Downloading",
  tagInstalling: "Updating",
  tagInstaller: "Installer",
  tagJustUpdated: "Just updated",
  tagCurrent: "Current",
  tagArchive: "Archive",
  tagFailed: "Failed",

  // Inline notices
  rollbackBannerTitle: "Rolled back to {version}",
  waitingBannerTitle: "Waiting for active task or voice",
  waitingBannerBody: "Applies automatically when idle.",
  failedBannerTitle: "Update check failed",

  // Editorial content & fallback
  fallbackTitle: "Detailed release notes unavailable",
  fallbackBody:
    "You can still install this update or open GitHub for full notes.",
  loadingNotes: "Loading release notes…",
  fixesHeading: "Fixes",
  githubLink: "GitHub",

  // Footer progress & actions
  downloadingWithModules: "Downloading ({modules})",
  downloadingGeneric: "Downloading update…",
  applyingProgress: "Applying update…",
  later: "Later",
  gotIt: "Got it",
  retryCheck: "Retry",
  reloadToUpdate: "Reload to update",
  updateNow: "Update now",
  restartToUpdate: "Restart to update",
  downloadInstaller: "Download",
  applyNow: "Apply now",
  waitingIdleButton: "Waiting…",
  forceApplyPrompt: "May interrupt task. Apply?",
  confirmApplyNow: "Apply now",
});
