import { DeepgramClient } from "@deepgram/sdk";

/**
 * Deepgram v5 client. The v5 SDK is resource-based:
 *   client.listen.v1.media.transcribeFile(uploadable, params)
 * (Very different from the v3/v4 `deepgram.listen.prerecorded` API.)
 */
function getDeepgram(): DeepgramClient {
  const apiKey = process.env.DEEPGRAM_API_KEY;
  if (!apiKey) {
    throw new Error("DEEPGRAM_API_KEY is not set. Add it to .env.local.");
  }
  return new DeepgramClient({ apiKey });
}

/** The Deepgram model to use. Nova-3 is the current top prerecorded model. */
const MODEL = process.env.DEEPGRAM_MODEL || "nova-3";

/**
 * Transcribe an audio buffer (webm/opus/wav/mp3 — container is auto-detected).
 * `smart_format` gives us digits, currency, and punctuation, which matters a lot
 * for invoices ("forty five pounds" -> "£45").
 */
export async function transcribeAudio(audio: Buffer): Promise<string> {
  const client = getDeepgram();
  const response = await client.listen.v1.media.transcribeFile(audio, {
    model: MODEL,
    smart_format: true,
    punctuate: true,
  });

  // transcribeFile returns a union: the synchronous result (with `results`) or
  // an async "accepted" response (only `request_id`) when a callback URL is set.
  // We never use callbacks, so we expect the synchronous result here.
  if (!("results" in response)) {
    throw new Error(
      "Deepgram returned an asynchronous response without a transcript."
    );
  }

  const transcript =
    response.results.channels?.[0]?.alternatives?.[0]?.transcript ?? "";
  return transcript.trim();
}
