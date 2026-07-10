import { readFile, writeFile } from "node:fs/promises";
import path from "node:path";
const root=path.resolve("dataset/mangrove-classification");
const uncertain={rhizophora_apiculata:new Set([28,30,48,52]),avicennia_marina:new Set([9,28,38]),sonneratia_caseolaris:new Set([25,26,27,28,29,30,31,70])};
function feature(label,n){
 if(label==="rhizophora_apiculata"){if(n>=31&&n<=50)return "root";if([8,22,23,24,45,57,60,65,66,67].includes(n))return n===57||n>=60?"flower":"fruit_propagule";if(n<=19||n>=58)return "leaf";return "whole_tree"}
 if(label==="avicennia_marina"){if([15,31].includes(n))return "root";if(n>=51&&n<=66)return "flower";if([22,35,36,37,48].includes(n))return "fruit_propagule";if([4,5,8,9,12,13,16,20,21,28,29,32,34,38,39,40,43,46,47,54,55,58,64,68,69].includes(n))return "whole_tree";return "leaf"}
 if((n>=2&&n<=6)||(n>=32&&n<=34)||(n>=43&&n<=49)||(n>=53&&n<=54)||(n>=57&&n<=58)||(n>=61&&n<=65)||[12,20,21,67,69].includes(n))return "fruit_propagule";
 if((n>=13&&n<=18)||(n>=22&&n<=24)||(n>=35&&n<=42)||(n>=55&&n<=56)||(n>=59&&n<=60)||[45,50,68].includes(n))return "flower";
 if([7,8].includes(n))return "root";if(n>=25&&n<=31||[1,9,16,19,52,66,70].includes(n))return "whole_tree";return "leaf";
}
for(const label of Object.keys(uncertain)){const file=path.join(root,label,"manifest.json");const rows=JSON.parse(await readFile(file,"utf8"));for(const row of rows){const n=Number(row.file_name.match(/-(\d+)\./)?.[1]);row.visible_feature=feature(label,n);row.verification_status=uncertain[label].has(n)?"uncertain":"verified";row.review_notes=uncertain[label].has(n)?"Visual review: source-supported but not sufficiently diagnostic; excluded from training-ready count.":"Visual review: subject and visible morphology are consistent with the source-supported species label; curator verification, not botanical expert certification.";row.reviewed_at=new Date().toISOString()}await writeFile(file,JSON.stringify(rows,null,2))}
