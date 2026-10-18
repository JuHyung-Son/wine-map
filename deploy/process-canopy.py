# /// script
# requires-python = ">=3.12"
# dependencies = ["laspy==2.7.0", "lazrs==0.8.2", "numpy==2.5.4", "pyproj==3.8.0", "pillow==13.0.0", "requests==2.34.2"]
# ///
"""Sequential, resumable local canopy processing. Never deploys.
Only the raw files downloaded into --work by this run are deleted after success.
"""
import argparse,importlib.util,json,shutil,time,urllib.parse
import requests
from pathlib import Path
from types import SimpleNamespace

def save(path,data):
    path.parent.mkdir(parents=True,exist_ok=True)
    part=path.with_suffix(path.suffix+".part")
    part.write_text(json.dumps(data,ensure_ascii=False,separators=(",",":"))+"\n")
    part.replace(path)

def download(url,path):
    if urllib.parse.urlsplit(url).hostname!="data.geopf.fr":
        raise ValueError("Unexpected IGN download host")
    if path.exists():return
    for attempt in range(3):
        try:
            with requests.get(url,stream=True,timeout=(10,120)) as source,path.with_suffix(".part").open("wb") as dest:
                source.raise_for_status()
                for chunk in source.iter_content(1024*1024):dest.write(chunk)
            path.with_suffix(".part").replace(path)
            return
        except Exception:
            path.with_suffix(".part").unlink(missing_ok=True)
            if attempt==2:raise
            time.sleep(2**attempt)

def run(a):
    if a.self_test:
        import tempfile
        with tempfile.TemporaryDirectory() as d:
            p=Path(d)/"status.json";save(p,{"ready":1});assert json.loads(p.read_text())=={"ready":1}
        try:download("https://example.com/file",Path("/unused"))
        except ValueError:pass
        else:raise AssertionError("Host guard")
        print("batch self-test passed");return
    spec=importlib.util.spec_from_file_location("canopy_builder",Path(__file__).with_name("build-canopy.py"))
    builder=importlib.util.module_from_spec(spec);spec.loader.exec_module(builder)
    catalog=json.loads(a.catalog.read_text())
    tiles={k:f for r in catalog["regions"].values() for k,f in r["available"].items()}
    a.work.mkdir(parents=True,exist_ok=True)
    # Never run two processors against the same output directory.
    a.output.mkdir(parents=True,exist_ok=True)
    lock=a.output/".processing"
    try:lock.mkdir()
    except FileExistsError:raise SystemExit(f"Another job or interrupted lock exists: {lock}")
    status={"scope":catalog.get("scope"),"total":len(tiles),"ready":[],"empty":[],"errors":{}}
    try:
        for key,feature in sorted(tiles.items()):
            props=feature["properties"];dest=a.output/f"{key}.json"
            try:
                data=json.loads(dest.read_text()) if dest.exists() else None
                if data and data["provenance"]["points"]==props["url_npl"] and data["provenance"]["ground"]==props["url_mnt"]:
                    pass
                else:
                    if shutil.disk_usage(a.work).free<3*1024**3:raise RuntimeError("Less than 3 GiB free; stopping downloads")
                    work=a.work/key;work.mkdir(exist_ok=True)
                    metadata=work/"metadata.json";save(metadata,{"features":[feature]})
                    print(f"{key}: downloading",flush=True)
                    points=work/"points.laz";ground=work/"ground.tif"
                    download(props["url_npl"],points);download(props["url_mnt"],ground)
                    temporary=work/"canopy.json"
                    builder.build(SimpleNamespace(metadata=metadata,points=points,ground=ground,output=temporary))
                    data=json.loads(temporary.read_text())
                    save(dest,data)
                    # Keep failed work for diagnosis/resume, delete only successful
                    # job-local downloads. Existing research samples are untouched.
                    shutil.rmtree(work)
                status["ready" if data["samples"] else "empty"].append(key)
                print(f"{key}: ready ({len(data['samples'])} samples)",flush=True)
            except Exception as e:
                status["errors"][key]=str(e)
                print(f"{key}: ERROR {e}",flush=True)
                save(a.output/"status.json",status)
                # Stop on failure instead of filling the disk with failed inputs.
                raise
            save(a.output/"status.json",status)
        status["complete"]=True;save(a.output/"status.json",status)
    finally:lock.rmdir()
if __name__=="__main__":
    p=argparse.ArgumentParser(description=__doc__)
    p.add_argument("--catalog",type=Path,default=Path(".data/build/canopy-grand-cru-catalog.json"))
    p.add_argument("--work",type=Path,default=Path(".tmp/canopy-grand-cru-work"))
    p.add_argument("--output",type=Path,default=Path(".data/build/canopy-grand-cru"))
    p.add_argument("--self-test",action="store_true")
    run(p.parse_args())
