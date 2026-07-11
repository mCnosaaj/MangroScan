import { detectMangroves, DetectionError } from "./detectionService";
import { DATASET_SPECIES, type DatasetSpeciesId } from "./mangroveDatasetService";

export interface ClassificationResult { speciesLabel: DatasetSpeciesId; scientificName: string; confidence: number; mode: "api" | "mock_demo"; message: string; needsReview?: boolean; }
export interface VideoClassificationResult { final: ClassificationResult; averageConfidence: number; frames: Array<ClassificationResult & { time: number }>; }

const aliases: Record<string, DatasetSpeciesId> = {
  rhizophora_apiculata: "rhizophora_apiculata", "rhizophora apiculata": "rhizophora_apiculata", "r. apiculata": "rhizophora_apiculata",
  avicennia_marina: "avicennia_marina", "avicennia marina": "avicennia_marina", "a. marina": "avicennia_marina",
  sonneratia_caseolaris: "sonneratia_caseolaris", "sonneratia caseolaris": "sonneratia_caseolaris", "s. caseolaris": "sonneratia_caseolaris",
};
function speciesId(name: string) { const normalized=name.trim().toLowerCase(); return aliases[normalized.replace(/-/g,"_")]??aliases[normalized]; }

export async function classifyImage(blob: Blob): Promise<ClassificationResult> {
  let result;
  try { result=await detectMangroves(blob); } catch(error) { if(error instanceof DetectionError) throw error; throw new DetectionError("The trained inference service is unavailable."); }
  const supported=result.detections.map(detection=>({detection,id:speciesId(detection.class)})).filter((entry): entry is typeof entry & {id:DatasetSpeciesId}=>Boolean(entry.id)).sort((a,b)=>b.detection.confidence-a.detection.confidence);
  if(!supported.length) throw new DetectionError("No supported mangrove species was detected. Try a clearer image containing the leaves, roots, fruit, or whole tree.");
  const best=supported[0]; const species=DATASET_SPECIES.find(item=>item.id===best.id)!; const confidence=best.detection.confidence/100;
  return {speciesLabel:species.id,scientificName:species.scientificName,confidence,mode:"api",needsReview:confidence<.85,message:confidence<.65?"Inconclusive prediction — capture a clearer image or request expert review.":`Prediction from Roboflow model ${result.model}.`};
}

export async function classifyVideo(file: File, intervalSeconds=3): Promise<VideoClassificationResult> {
  const video=document.createElement("video"); video.muted=true; video.src=URL.createObjectURL(file);
  await new Promise<void>((resolve,reject)=>{video.onloadedmetadata=()=>resolve();video.onerror=()=>reject(new Error("Could not read video."))});
  const canvas=document.createElement("canvas");canvas.width=Math.min(video.videoWidth,960);canvas.height=Math.round(canvas.width*video.videoHeight/video.videoWidth);const frames:VideoClassificationResult["frames"]=[];
  for(let time=0;time<video.duration;time+=intervalSeconds){video.currentTime=time;await new Promise<void>(resolve=>{video.onseeked=()=>resolve()});canvas.getContext("2d")?.drawImage(video,0,0,canvas.width,canvas.height);const blob=await new Promise<Blob>((resolve,reject)=>canvas.toBlob(b=>b?resolve(b):reject(new Error("Frame extraction failed.")),"image/jpeg",.85));try{frames.push({...await classifyImage(blob),time})}catch{/* skip frames without a supported detection */}}
  URL.revokeObjectURL(video.src);if(!frames.length)throw new Error("No supported mangrove species was detected in the sampled video frames.");const counts=new Map<DatasetSpeciesId,number>();frames.forEach(frame=>counts.set(frame.speciesLabel,(counts.get(frame.speciesLabel)??0)+1));const winner=[...counts].sort((a,b)=>b[1]-a[1])[0][0];const winning=frames.filter(frame=>frame.speciesLabel===winner);
  return {final:{...winning[0],confidence:winning.reduce((sum,frame)=>sum+frame.confidence,0)/winning.length},averageConfidence:frames.reduce((sum,frame)=>sum+frame.confidence,0)/frames.length,frames};
}
