"""Inventory only; this does not train or claim model performance."""
from pathlib import Path
import argparse, hashlib, json
from PIL import Image

def main() -> None:
    parser=argparse.ArgumentParser()
    parser.add_argument("dataset",type=Path)
    args=parser.parse_args()
    rows=[]; hashes={}
    for path in sorted(p for p in args.dataset.rglob("*") if p.is_file()):
        record={"path":str(path),"class":path.parent.name,"valid":False}
        try:
            digest=hashlib.sha256(path.read_bytes()).hexdigest()
            with Image.open(path) as image: image.verify()
            record.update(valid=True,sha256=digest,duplicate_of=hashes.get(digest))
            hashes.setdefault(digest,str(path))
        except Exception as error: record["error"]=str(error)
        rows.append(record)
    print(json.dumps({"files":rows,"count":len(rows)},indent=2))
if __name__=="__main__": main()
