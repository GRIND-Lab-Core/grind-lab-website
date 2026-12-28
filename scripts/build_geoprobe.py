"""Rebuild browser assets from the GeoProbe Figshare ZIP and a Census county ZIP.

Usage: python3 scripts/build_geoprobe.py GeoProbe_IJGIS_Code_Data.zip cb_2024_us_county_500k.zip
Requires pdftotext, numpy, pyshp, pyproj and shapely >=2.1. Reads only CSV and
shapefile data from the archives. The website ships the two generated JSON files.
"""

import csv
import io
import json
import re
import subprocess
import sys
from collections import defaultdict
from pathlib import Path
from zipfile import ZipFile

import numpy as np
import pyproj
import shapefile
import shapely as geo
from shapely.geometry import shape

DEST = Path(__file__).resolve().parents[1] / "assets/research/geoprobe"
ROOT = "GeoProbe_IJGIS_Code_Data/"
FIG = ROOT + "figures_table/"
PROMPTS = ("0naive", "1simple", "2complex_prompt")


def rows(archive, path):
    with archive.open(path) as f:
        yield from csv.DictReader(io.TextIOWrapper(f, encoding="utf-8-sig"))


def write(name, data):
    path = DEST / (name + ".json")
    path.write_text(json.dumps(data, separators=(",", ":"), allow_nan=False) + "\n")
    print(path.name, path.stat().st_size, "bytes", flush=True)


def models_from_pdf():
    text = subprocess.check_output(
        ["pdftotext", "-layout", str(DEST / "geoprobe-paper.pdf"), "-"], text=True
    ).replace("−", "-")
    spec = text.split("Table 2. Open-weight models used")[1].split("4.1. Model selection")[0]
    models = []
    for line in spec.splitlines():
        m = re.match(r"^(\S+)\s+([\d.]+\s*[MB])\s+(\d+)\s+(\d+)\s+", line)
        if m:
            name, params, layers, hidden = m.groups()
            name = name.replace("Meta-", "").replace("llama3-70b", "Llama-3-70B").replace("bert-", "BERT-")
            models.append(dict(name=name, params=params.replace(" ", ""), layers=int(layers),
                               hidden=int(hidden), table=[], series=[]))
    assert len(models) == 20
    printed = text.split("Table 4. Peak-layer test scores:")[1].split("Gravity and LISA:")[0]
    for line in printed.splitlines():
        if not re.search(r"(?:-?0\.\d{3}\s*){8}", line):
            continue
        fields = line.split()
        if len(fields) == 10:
            model = next(m for m in models if m["name"].lower() == fields[0].lower())
        assert fields[-9] == ("Naïve", "Simple", "Complex")[len(model["table"])]
        model["table"].append([float(value) for value in fields[-8:]])
    assert all(len(m["table"]) == 3 for m in models)
    return models


def build_scores(archive):
    models = models_from_pdf()
    mlp = ZipFile(io.BytesIO(archive.read(ROOT + "experiment_result/probe_MLP.zip")))
    for model in models:
        name = model["name"].replace("BERT-", "bert-").replace("Llama-3-8B", "Meta-Llama-3-8B")
        k = min(1000, model["hidden"])
        for task in range(4):
            metric = "r2" if task < 2 else "balanced_accuracy"
            curves = []
            for probe in ("linear", "mlp"):
                src, directory = (archive, FIG + "probe_linear/" + name.replace("Llama-3-70B", "llama3-70b")) if probe == "linear" else (mlp, name)
                prompts = []
                for level in PROMPTS:
                    path = f"{directory}/Section{task+1}/{level}/results_pca_{k}.csv"
                    data = list(rows(src, path))
                    if len(data) != model["layers"] + 1:
                        # The 72B figure file here is a byte-for-byte duplicate of the
                        # 7B trace. The 72B experiment archive omits this file as well.
                        assert (name, task, probe, level) == ("Qwen2-72B", 2, "linear", PROMPTS[2])
                        assert src.read(path) == src.read(path.replace("Qwen2-72B", "Qwen2-7B"))
                        prompts.append(None)
                        continue
                    assert all(int(r["layer"]) == i and
                               abs(float(r["layer_depth"]) - i / model["layers"]) < .00001
                               for i, r in enumerate(data)), path
                    prompts.append([round(float(r[metric]), 7) for r in data])
                curves.append(prompts)
            model["series"].append(curves)
    pca = {}
    for k in (500, 1000, 2000, 5000):
        data = list(rows(archive, FIG + f"pre_experiment/results_pca_{k}.csv"))
        assert [int(r["layer"]) for r in data] == [0, 20, 40, 60, 80]
        pca[k] = [float(r["r2"]) for r in data]
    traces = [r for m in models for task in m["series"] for probe in task for r in probe if r]
    print(len(traces), "curves,", sum(map(len, traces)), "observations")
    write("scores", {"models": models, "pca": pca})


def boundaries(path):
    with shapefile.Reader(str(path)) as reader:
        areas = [(s.record.GEOID, f"{s.record.NAMELSAD}, {s.record.STUSPS}",
                  shape(s.shape.__geo_interface__)) for s in reader.iterShapeRecords()
                 if int(s.record.STATEFP) < 57 and s.record.STUSPS not in ("AK", "HI")]
    codes, names, geom = zip(*sorted(areas))
    # Join on the full-resolution boundary. Generalize only the display geometry.
    index = geo.STRtree(geom)
    transform = pyproj.Transformer.from_crs(4269, 5070, always_xy=True).transform
    projected = geo.transform(np.array(geom), transform, interleaved=False)
    xmin, ymin, xmax, ymax = geo.total_bounds(projected)
    unit = (xmax - xmin) / 3200
    simplified = geo.coverage_simplify(projected, tolerance=2400)

    def path_string(polygons):
        # Quantize to one part in 3,200. Use even-odd fill for county enclaves.
        paths = []
        for part in geo.get_parts(polygons):
            if part.area < unit * unit and part.area < polygons.area * .5:
                continue
            for ring in geo.get_rings(part):
                x, y = geo.get_coordinates(ring)[:-1].T
                pairs = np.rint(np.column_stack(((x-xmin)/unit, (ymax-y)/unit))).astype(int)
                paths.append("M" + " ".join(f"{i},{j}" for i, j in pairs) + "Z")
        return "".join(paths)

    counties = [[code, name, path_string(polygon)] for code, name, polygon
                in zip(codes, names, simplified)]
    assert all(c[2] for c in counties), [c for c in counties if not c[2]]
    return index, {"size": [3200, round((ymax-ymin)/unit)], "counties": counties}


def make_maps(archive, county_path):
    index, data = boundaries(county_path)
    codes = [r[0] for r in data["counties"]]
    cache = {}

    def county_means(points):
        # ArcGIS mean spatial join, performed once per unique coordinate list.
        coords = [(r["centroid longitude"], r["centroid latitude"]) for r in points]
        xy = np.asarray([(float(x or "nan"), float(y or "nan")) for x, y in coords])
        key = xy.tobytes()
        if key not in cache:
            cache[key] = index.query(geo.points(xy), predicate="intersects")
        places, areas = cache[key]
        values = np.array([float(r["abs_error"]) for r in points])
        if "Relation" in points[0]:
            # For task 3 this field is the indicator of a correct prediction.
            assert all(v == int(r["True"] == r["Predicted"]) for v, r in zip(values, points))
        counts = np.bincount(areas, minlength=len(codes))
        sums = np.bincount(areas, weights=values[places], minlength=len(codes))
        return [round(float(s / n), 5) if n else None for s, n in zip(sums, counts)]

    maps = defaultdict(list)
    for task in range(3):
        for model in ("Meta-Llama-3-8B", "Qwen3-8B", "llama3-70b", "Qwen2-72B"):
            short = dict(zip(("Meta-Llama-3-8B", "Qwen3-8B", "llama3-70b", "Qwen2-72B"),
                             ("llama_8b", "Qwen_8b", "llama_70b", "Qwen_72b")))[model]
            for prompt in ("naive", "simple", "complex"):
                if task == 0:
                    suffix = prompt if prompt != "complex" else "complex_prompt"
                    name = f"{model}_section1_{suffix}_error_by_county.csv"
                    by_code = {r["GEOID"]: round(float(r["mean_error"]), 5)
                               for r in rows(archive, FIG + "arcgis_data/" + name)}
                    values = [by_code.get(c) for c in codes]
                else:
                    suffix = "appended_abs_error_coords" if task == 1 else "processed"
                    name = f"{short}_section{task+1}_{prompt}_{suffix}.csv"
                    values = county_means(list(rows(archive, FIG + "arcgis_data/" + name)))
                assert len(values) == len(codes) and values.count(None) < 500
                maps[task].append(values)
        print("Task", task + 1, "counties with data", len(codes)-values.count(None), flush=True)
    data["maps"] = list(maps.values())
    write("counties", data)


if __name__ == "__main__":
    with ZipFile(sys.argv[1]) as archive:
        build_scores(archive)
        make_maps(archive, sys.argv[2])
