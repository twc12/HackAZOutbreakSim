// Edge function: generate a short AI explanation of the current outbreak risk.
const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers":
    "authorization, x-client-info, apikey, content-type, x-supabase-client-platform, x-supabase-client-platform-version, x-supabase-client-runtime, x-supabase-client-runtime-version",
};

interface DiseaseStat {
  disease: string;
  count: number;
  avgDistanceMi: number;
  contributionPct: number;
}

interface Payload {
  score: number;
  band: string;
  radiusMi: number;
  totalNearby: number;
  diseases: DiseaseStat[];
  severityCounts: { low: number; medium: number; high: number };
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: corsHeaders });

  try {
    const body = (await req.json()) as Payload;
    const LOVABLE_API_KEY = Deno.env.get("LOVABLE_API_KEY");
    if (!LOVABLE_API_KEY) throw new Error("LOVABLE_API_KEY is not configured");

    const summary = JSON.stringify(body, null, 2);

    const systemPrompt = `You are a public-health style risk explainer for a SIMULATION dashboard about Arizona disease outbreaks.
Write ONE sentence (max 25 words) that explains the current personal risk score in plain English.
- Mention the dominant driver (disease type, proximity, severity, or count).
- Use phrases like "Low", "Moderate", "Elevated", or "High" risk.
- Be factual, not alarmist. Never give medical advice or diagnose.
- Do not mention you are an AI. Do not use markdown.
- If totalNearby is 0, say something like "No nearby reports — risk is minimal."`;

    const response = await fetch("https://ai.gateway.lovable.dev/v1/chat/completions", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${LOVABLE_API_KEY}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        model: "google/gemini-3-flash-preview",
        messages: [
          { role: "system", content: systemPrompt },
          { role: "user", content: `Risk data:\n${summary}\n\nWrite the one-sentence explanation now.` },
        ],
      }),
    });

    if (!response.ok) {
      if (response.status === 429) {
        return new Response(
          JSON.stringify({ error: "Rate limit exceeded. Try again shortly." }),
          { status: 429, headers: { ...corsHeaders, "Content-Type": "application/json" } },
        );
      }
      if (response.status === 402) {
        return new Response(
          JSON.stringify({ error: "AI credits exhausted. Add credits in your Lovable workspace." }),
          { status: 402, headers: { ...corsHeaders, "Content-Type": "application/json" } },
        );
      }
      const text = await response.text();
      console.error("AI gateway error", response.status, text);
      return new Response(JSON.stringify({ error: "AI gateway error" }), {
        status: 500,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    const data = await response.json();
    const explanation: string = data.choices?.[0]?.message?.content?.trim() ?? "";

    return new Response(JSON.stringify({ explanation }), {
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  } catch (e) {
    console.error("analyze-risk error", e);
    return new Response(
      JSON.stringify({ error: e instanceof Error ? e.message : "Unknown error" }),
      { status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" } },
    );
  }
});
