export default function handler(_request: unknown, response: { status: (code: number) => { json: (body: unknown) => void } }) {
  response.status(501).json({
    mode: "manual",
    message: "AI model not trained yet. Manual annotation mode active.",
    topCandidates: [],
    visualClues: [],
    warning: "Connect a trained MangroScan or Roboflow species model before enabling automatic species predictions.",
  });
}
