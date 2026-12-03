import { teamHubData } from "@/features/teamhub/teamhub-api";
import type { TeamHubClient } from "@/features/teamhub/teamhub-client";
import type {
  TeamHubVoiceMediaPolicy,
  TeamHubVoiceSettings,
} from "@/features/teamhub/teamhub-types";
import { waitForVoiceDelay } from "@/features/teamhub/voice-request-scope";
import { refreshVoiceMediaPolicy } from "@/features/voice-settings/voice-settings-queries";

const localSpeechWaitMs = 15_000;
const localSpeechPollMs = 1_000;

export interface LocalSpeechPolicyAnswer {
  /** The last policy read; undefined only when no read answered. */
  policy: TeamHubVoiceMediaPolicy | undefined;
  /**
   * The saved speech choice is local speech, so a policy that still offers
   * no voice means this computer's speech recognition is not ready, not that
   * a cloud key is missing.
   */
  savedLocalSpeech: boolean;
}

/**
 * The policy a voice click starts with when the one its control holds does
 * not offer that voice. Right after Linger starts, a control can read the
 * policy before the Computer reconnects and reports its local speech, so a
 * saved local speech choice reads as no voice at all and the click would ask
 * for a cloud key. This reads the policy again and, while the saved choice is
 * local speech, waits up to 15 seconds for the Computer to report it.
 */
export async function resolveLocalSpeechPolicy(input: {
  client: TeamHubClient;
  tenantId: string;
  /** Whether a policy offers what the click asked for. */
  ready: (policy: TeamHubVoiceMediaPolicy) => boolean;
  signal?: AbortSignal;
  /** Called once when the click starts waiting for local speech. */
  onWaitingForLocalSpeech?: () => void;
}): Promise<LocalSpeechPolicyAnswer> {
  const { client, ready, signal, tenantId } = input;
  let policy = await refreshVoiceMediaPolicy(client, tenantId);
  if (!policy || ready(policy) || policy.local_speech_enabled !== true)
    return { policy, savedLocalSpeech: false };
  const settings = await teamHubData(
    client.api.GET("/v0/tenants/{tenantId}/voice-settings", {
      params: { path: { tenantId } },
      signal,
    }),
  ).catch(() => undefined);
  if (!settings || !savedLocalSpeech(settings))
    return { policy, savedLocalSpeech: false };
  input.onWaitingForLocalSpeech?.();
  const deadline = Date.now() + localSpeechWaitMs;
  while (Date.now() < deadline && !signal?.aborted) {
    await waitForVoiceDelay(localSpeechPollMs, signal);
    policy = (await refreshVoiceMediaPolicy(client, tenantId)) ?? policy;
    if (ready(policy)) break;
  }
  return { policy, savedLocalSpeech: true };
}

/** Whether a policy offers transcription: meetings and dictation. */
export function transcriptionReady(policy: TeamHubVoiceMediaPolicy) {
  return policy.voice_media_supported;
}

function savedLocalSpeech(settings: TeamHubVoiceSettings): boolean {
  if (settings.speech_provider === "local") return true;
  return (
    settings.speech_provider === "auto" &&
    Boolean(settings.local_model_id || settings.local_computer_id)
  );
}
