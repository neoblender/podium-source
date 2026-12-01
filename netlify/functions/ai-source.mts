import type { Config, Context } from "@netlify/functions";
import Anthropic from "@anthropic-ai/sdk";
import { ensureSourceTables, getCurrentUser, jsonResponse } from "./_lib/auth.mts";

function extractJson(rawText: string): Record<string, unknown> {
  const trimmed = rawText.trim();
  const fence = /```(?:json)?\s*([\s\S]*?)```/i.exec(trimmed);
  const cand = fence ? fence[1].trim() : trimmed;
  const first = cand.indexOf("{");
  const last = cand.lastIndexOf("}");
  if (first === -1 || last <= first) throw new Error("AI did not return valid JSON.");
  return JSON.parse(cand.slice(first, last + 1)) as Record<string, unknown>;
}

export default async (req: Request, _context: Context) => {
  if (req.method !== "POST") return jsonResponse({ error: "Method not allowed" }, 405);
  await ensureSourceTables();
  const user = await getCurrentUser(req);
  if (!user) return jsonResponse({ error: "Unauthorized" }, 401);

  if (!Netlify.env.get("ANTHROPIC_API_KEY") && !Netlify.env.get("ANTHROPIC_BASE_URL")) {
    return jsonResponse({ aiPowered: false, error: "Netlify AI Gateway not configured yet." }, 503);
  }

  try {
    const body = (await req.json()) as {
      mode?: "digitize_usdm" | "amendment_diff" | "ask";
      payload?: Record<string, unknown>;
    };

    const mode = body.mode;
    const payload = body.payload || {};
    const anthropic = new Anthropic();
    const encoder = new TextEncoder();

    if (mode === "ask") {
      const question = String(payload.question || "").trim();
      const systemPrompt = [
        "You are the Podium Source AI Analyst (Claude Opus 5.5) by Cadence Clinical — an expert in CDISC USDM v3.0, TransCelerate Digital Data Flow (DDF), Protocol & Investigator's Brochure (IB) digitization, Reference Safety Information (RSI), EDC/eCRF specs, and SAP Estimands.",
        "Ground every answer strictly in the live Study Definitions Repository (SDR) snapshot below.",
        "",
        "LIVE USDM / SDR SNAPSHOT:",
        JSON.stringify(payload.studyContext || {}),
      ].join("\n");

      const readable = new ReadableStream({
        async start(controller) {
          try {
            const stream = anthropic.messages.stream({
              model: "claude-opus-5-5",
              max_tokens: 3000,
              system: systemPrompt,
              messages: [{ role: "user", content: question }],
            });
            for await (const ev of stream) {
              if (ev.type === "content_block_delta" && ev.delta.type === "text_delta") {
                controller.enqueue(encoder.encode(`data: ${JSON.stringify({ type: "delta", text: ev.delta.text })}\n\n`));
              }
            }
            controller.enqueue(encoder.encode(`data: ${JSON.stringify({ type: "done" })}\n\n`));
            controller.close();
          } catch (err) {
            controller.enqueue(encoder.encode(`data: ${JSON.stringify({ type: "error", error: err instanceof Error ? err.message : "AI error" })}\n\n`));
            controller.close();
          }
        },
      });
      return new Response(readable, { status: 200, headers: { "content-type": "text/event-stream; charset=utf-8", "cache-control": "no-cache" } });
    }

    let statusLabel = "Claude Opus 5.5 is digitizing source documents into CDISC USDM v3.0...";
    let systemPrompt = "";

    if (mode === "digitize_usdm") {
      statusLabel = "Claude Opus 5.5 is extracting TransCelerate DDF / CDISC USDM Study Definitions & IB Reference Safety Info...";
      systemPrompt = [
        "You are an elite Clinical Data Standards & Medical Informatics Architect (Claude Opus 5.5) implementing the TransCelerate Digital Data Flow (DDF) / CDISC Unified Study Definitions Model (USDM v3.0).",
        "Digitize the uploaded Protocol and/or Investigator's Brochure (IB) text into a structured USDM Study Definitions object.",
        "Return ONLY valid JSON matching this exact structure:",
        JSON.stringify({
          title: "Full official study title",
          phase: "Phase I|Phase II|Phase III|Phase IV",
          indication: "Target indication",
          interventionalModel: "Parallel|Crossover|Sequential|Single Group",
          blinding: "Open-Label|Double-Blind|Single-Blind",
          randomizationRatio: "e.g. 1:1",
          sampleSizeN: 300,
          targetSites: 50,
          objectivesAndEstimands: [
            {
              level: "Primary|Secondary",
              objective: "To evaluate...",
              endpoint: "Specific measure and timepoint",
              estimandPopulation: "ITT / FAS population...",
              intercurrentEventStrategy: "Treatment policy / Composite / Hypothetical...",
              summaryMeasure: "Hazard Ratio / Difference in proportions..."
            }
          ],
          arms: [
            { name: "Experimental Arm", type: "Experimental", regimen: "Dose, route, frequency" }
          ],
          epochs: ["Screening (Up to 28d)", "Treatment", "Safety Follow-Up"],
          biomedicalConcepts: [
            { code: "C105585", domain: "TU/RS", name: "Tumor Response (RECIST v1.1)", specimenOrModality: "CT/MRI" }
          ],
          ibIntelligence: {
            ibVersion: "Edition X",
            mechanismAndPkSummary: "Concise MoA, half-life, metabolism/CYP DDI profile",
            ipStorageAndPreparation: "Storage temperature, stability, pharmacy handling",
            prohibitedConMedsFromDdi: ["Strong CYP3A4 inhibitors..."],
            icfCoreRiskSummary: "Patient-facing risk language for Master ICF",
            rsiExpectedSars: [
              { soc: "Respiratory disorders", preferredTerm: "Pneumonitis / ILD", expectedRate: "4.8%", managementRule: "Hold Grade 1; permanently discontinue Grade >=2" }
            ]
          }
        }),
      ].join("\n");
    } else if (mode === "amendment_diff") {
      statusLabel = "Claude Opus 5.5 is computing structured USDM version diffs & downstream ripple effects...";
      systemPrompt = [
        "You are a Clinical Protocol Amendment & IB Update Impact Engine (Claude Opus 5.5).",
        "Compare the previous USDM baseline against the newly uploaded Protocol Amendment or IB update and identify every downstream system/document ripple effect.",
        "Return ONLY valid JSON matching:",
        '{"summary":"2 crisp sentences","structuredDiffs":[{"domain":"Schedule of Activities|Eligibility|Endpoints & SAP|IB Reference Safety Info|Dosing & IP","before":"Previous rule/value","after":"Updated rule/value","changeType":"Modified|Added|Removed"}],"downstreamImpacts":[{"targetSystem":"EDC / eCRF Build|Master ICF & IRB Re-Consent|Statistical Analysis Plan (SAP)|Podium Activate SSU Gates|Central Lab / Pharmacy Manual|ClinicalTrials.gov Registry","severity":"high|medium|low","actionRequired":"Exact action downstream owner must take"}]}',
      ].join("\n");
    } else {
      return jsonResponse({ error: "Invalid mode" }, 400);
    }

    const readable = new ReadableStream({
      async start(controller) {
        const send = (o: Record<string, unknown>) => controller.enqueue(encoder.encode(`data: ${JSON.stringify(o)}\n\n`));
        send({ type: "status", message: statusLabel });
        let sec = 0;
        const hb = setInterval(() => {
          sec += 3;
          try { send({ type: "status", message: `${statusLabel} (${sec}s)` }); } catch { /* ignore */ }
        }, 3000);

        try {
          const stream = anthropic.messages.stream({
            model: "claude-opus-5-5",
            max_tokens: 3600,
            system: systemPrompt,
            messages: [{ role: "user", content: JSON.stringify(payload).slice(0, 90000) }],
          });
          let full = "";
          for await (const ev of stream) {
            if (ev.type === "content_block_delta" && ev.delta.type === "text_delta") full += ev.delta.text;
          }
          clearInterval(hb);
          send({ type: "result", aiPowered: true, result: extractJson(full) });
          controller.close();
        } catch (err) {
          clearInterval(hb);
          send({ type: "fallback", aiPowered: false, reason: err instanceof Error ? err.message : "AI unavailable" });
          controller.close();
        }
      },
    });

    return new Response(readable, {
      status: 200,
      headers: { "content-type": "text/event-stream; charset=utf-8", "cache-control": "no-cache, no-transform" },
    });
  } catch (err) {
    return jsonResponse({ error: err instanceof Error ? err.message : "AI Source error" }, 500);
  }
};

export const config: Config = {
  path: "/api/ai/source",
  method: ["POST"],
};
