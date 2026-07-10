export default async function handler(request: { method?: string; body?: unknown }, response: { status: (code: number) => { json: (body: unknown) => void } }) {
  const endpoint = process.env.MANGROVE_CLASSIFIER_ENDPOINT;
  if (request.method !== "POST") return response.status(405).json({ message: "Use POST with an image." });
  if (endpoint) {
    try { const result = await fetch(endpoint,{method:"POST",headers:{"content-type":"application/json","authorization":process.env.MANGROVE_CLASSIFIER_API_KEY?`Bearer ${process.env.MANGROVE_CLASSIFIER_API_KEY}`:""},body:JSON.stringify(request.body)}); if(result.ok) return response.status(200).json(await result.json()); } catch { /* fallback remains explicit */ }
  }
  return response.status(501).json({
    mode: "manual",
    message: "AI model not trained yet. Manual annotation mode active.",
    topCandidates: [],
    visualClues: [],
    warning: "Connect a trained MangroScan or Roboflow species model before enabling automatic species predictions.",
  });
}
