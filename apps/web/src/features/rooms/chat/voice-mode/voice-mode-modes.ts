import type { TeamHubVoiceMediaPolicy } from "@/features/teamhub/teamhub-types";

import type { VoiceModeModes } from "./voice-mode-session";

/** The Voice Mode kinds a policy offers: dictation, a live conversation. */
export function voiceModes(
  policy: TeamHubVoiceMediaPolicy | undefined,
): VoiceModeModes {
  return {
    dictation: policy?.voice_media_supported === true,
    live: policy?.live_supported === true,
  };
}

/** Whether a policy offers any Voice Mode. */
export function voiceModeAvailable(policy: TeamHubVoiceMediaPolicy) {
  const modes = voiceModes(policy);
  return modes.dictation || modes.live;
}
