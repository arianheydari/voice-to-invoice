import type { NextRequest } from "next/server";
import { transcribeAudio } from "@/lib/deepgram";

// Deepgram SDK needs Node APIs, so keep this off the Edge runtime.
export const runtime = "nodejs";
export const maxDuration = 60;

export async function POST(request: NextRequest) {
  try {
    const formData = await request.formData();
    const file = formData.get("audio");

    if (!file || typeof file === "string") {
      return Response.json({ error: "No audio file provided." }, { status: 400 });
    }

    const buffer = Buffer.from(await file.arrayBuffer());
    if (buffer.length === 0) {
      return Response.json({ error: "The audio file is empty." }, { status: 400 });
    }

    const transcript = await transcribeAudio(buffer);
    if (!transcript) {
      return Response.json(
        { error: "No speech was detected. Please try recording again." },
        { status: 422 }
      );
    }

    return Response.json({ transcript });
  } catch (err) {
    console.error("[transcribe]", err);
    const message =
      err instanceof Error ? err.message : "Transcription failed.";
    return Response.json({ error: message }, { status: 500 });
  }
}
