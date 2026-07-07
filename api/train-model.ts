export default function handler(_request: unknown, response: { status: (code: number) => { json: (body: unknown) => void } }) {
  response.status(501).json({
    status: "blocked",
    message: "Training backend not connected. Export YOLO/COCO and train with a real YOLO pipeline before deployment.",
  });
}
