import type { NextRequest } from "next/server";
import { extractInvoice } from "@/lib/openai";
import { todayISO } from "@/lib/schema";

export const runtime = "nodejs";
export const maxDuration = 60;

export async function POST(request: NextRequest) {
  try {
    const body = await request.json();
    const transcript = body?.transcript;

    if (!transcript || typeof transcript !== "string" || !transcript.trim()) {
      return Response.json(
        { error: "No transcript provided." },
        { status: 400 }
      );
    }

    const today =
      typeof body?.today === "string" && body.today ? body.today : todayISO();

    const invoice = await extractInvoice(transcript, today);
    return Response.json({ invoice });
  } catch (err) {
    console.error("[extract]", err);
    const message = err instanceof Error ? err.message : "Extraction failed.";
    return Response.json({ error: message }, { status: 500 });
  }
}
