# /// script
# requires-python = ">=3.10"
# dependencies = ["osmium>=4", "shapely>=2", "networkx", "numpy"]
# ///
"""Map data for the Maps scenes: real OpenStreetMap geometry of Berlin (Kreuzberg / Friedrichshain /
Alt-Treptow, both banks of the Spree around the Oberbaumbrücke), projected to local metres.

    uv run zaeven-365-lyric-video/tools/osm_extract.py out/zaeven-365-lyric-video/models/Berlin.osm.pbf
-> zaeven-365-lyric-video/assets/map/city.json

Source: the BBBike Berlin extract (download.bbbike.org/osm/bbbike/Berlin/), © OpenStreetMap
contributors, ODbL. The film credits OSM on screen wherever a map is visible.

city.json (units: 0.25 m integers, x east, y south, origin = CENTER):
  water / green / plaza   [[ring, hole, ...], ...]     polygons, ring = flat [x0,y0,x1,y1,...]
  roads                   [[cls, flat, name_idx, bridge, tunnel], ...]   cls 0 motorway .. 5 service/path
  rail                    [flat, ...]
  buildings               [[h_dm, flat], ...]         h_dm = height in decimetres
  names                   string table for road names
  labels                  [[kind, text, x, y], ...]   districts, water, parks
  route                   flat polyline of the drive (A -> B, real streets, shortest time)
"""
import json
import math
import sys
from pathlib import Path

import networkx as nx
import osmium
from shapely.geometry import LineString, Polygon, box
from shapely.ops import unary_union

FILM = Path(__file__).resolve().parents[1]
S, N, W, E = 52.4875, 52.5215, 13.405, 13.480
LAT0, LON0 = 52.5010, 13.4430                    # near the Oberbaumbrücke
A = (52.51080, 13.45930)                          # pickup: Boxhagener Platz, Friedrichshain
B = (52.49720, 13.43420)                          # destination: Wrangelkiez, Kreuzberg
KX = math.cos(math.radians(LAT0)) * 111320.0
KY = 110574.0
Q = 4                                             # 0.25 m units


def xy(lat, lon):
    return ((lon - LON0) * KX, -(lat - LAT0) * KY)


BB = box(*xy(N, W), *xy(S, E)) if False else Polygon([xy(S, W), xy(S, E), xy(N, E), xy(N, W)])
ROAD = {"motorway": 0, "motorway_link": 0, "trunk": 0, "trunk_link": 0, "primary": 1, "primary_link": 1,
        "secondary": 2, "secondary_link": 2, "tertiary": 3, "tertiary_link": 3, "residential": 4,
        "unclassified": 4, "living_street": 4, "service": 5, "pedestrian": 5, "footway": 6, "cycleway": 6,
        "path": 6}
DRIVE = {"motorway": 100, "motorway_link": 60, "trunk": 70, "trunk_link": 50, "primary": 50, "primary_link": 40,
         "secondary": 45, "secondary_link": 35, "tertiary": 40, "tertiary_link": 30, "residential": 30,
         "unclassified": 30, "living_street": 10}
GREEN = {("leisure", "park"), ("leisure", "garden"), ("landuse", "grass"), ("landuse", "forest"),
         ("landuse", "recreation_ground"), ("landuse", "cemetery"), ("landuse", "meadow"),
         ("natural", "wood"), ("leisure", "playground"), ("landuse", "allotments"), ("natural", "scrub")}


def flat(coords):
    out = []
    for x, y in coords:
        out += [int(round(x * Q)), int(round(y * Q))]
    return out


def poly_out(geom, tol):
    res = []
    geoms = getattr(geom, "geoms", [geom])
    for g in geoms:
        if g.geom_type != "Polygon" or g.area < 4:
            continue
        g = g.simplify(tol, preserve_topology=True)
        if g.is_empty:
            continue
        rings = [flat(g.exterior.coords[:-1])] + [flat(r.coords[:-1]) for r in g.interiors if Polygon(r).area > 20]
        res.append(rings)
    return res


water, green, plaza, buildings, roads, rail, labels = [], [], [], [], [], [], []
names = []
name_idx = {}
G = nx.DiGraph()


def nm(s):
    if not s:
        return -1
    if s not in name_idx:
        name_idx[s] = len(names)
        names.append(s)
    return name_idx[s]


def inside(lat, lon, pad=0.004):
    return S - pad <= lat <= N + pad and W - pad <= lon <= E + pad


def levels_height(tags):
    h = tags.get("height")
    try:
        if h:
            return float(h.replace("m", "").replace(",", ".").strip())
    except ValueError:
        pass
    lv = tags.get("building:levels")
    try:
        if lv:
            return float(lv.replace(",", ".")) * 3.2 + 1.5
    except ValueError:
        pass
    b = tags.get("building", "yes")
    if b in ("garage", "garages", "shed", "kiosk", "hut", "roof", "carport"):
        return 3.5
    if b in ("church", "cathedral"):
        return 30
    return 17.5                                   # Berlin Altbau: five storeys


fp = (osmium.FileProcessor(sys.argv[1]).with_locations().with_areas()
      .with_filter(osmium.filter.KeyFilter("building", "highway", "natural", "waterway", "leisure", "landuse",
                                           "railway", "place", "amenity")))
for o in fp:
    t = o.tags
    if o.is_node():
        if "place" in t and t.get("place") in ("suburb", "quarter", "neighbourhood") and "name" in t:
            if inside(o.location.lat, o.location.lon, 0):
                labels.append(["place:" + t["place"], t["name"], *[round(v * Q) for v in xy(o.location.lat, o.location.lon)]])
        continue
    if o.is_way():
        try:
            pts = [(n.location.lat, n.location.lon) for n in o.nodes]
        except osmium.InvalidLocationError:
            continue
        if not pts or not any(inside(*p) for p in pts):
            continue
        hw = t.get("highway")
        if hw in ROAD and t.get("area") != "yes":
            line = LineString([xy(*p) for p in pts])
            cut = line.intersection(BB.buffer(150))
            for g in getattr(cut, "geoms", [cut]):
                if g.geom_type == "LineString" and g.length > 1:
                    g = g.simplify(0.8)
                    roads.append([ROAD[hw], flat(g.coords), nm(t.get("name")) if ROAD[hw] <= 4 else -1,
                                  1 if t.get("bridge") not in (None, "no") else 0,
                                  1 if t.get("tunnel") not in (None, "no") else 0])
            if hw in DRIVE and t.get("access") not in ("no", "private") and t.get("tunnel") in (None, "no"):
                ow = t.get("oneway") in ("yes", "1", "true") or hw.startswith("motorway") or t.get("junction") == "roundabout"
                rev = t.get("oneway") == "-1"
                ids = [n.ref for n in o.nodes]
                for i in range(len(ids) - 1):
                    p0, p1 = xy(*pts[i]), xy(*pts[i + 1])
                    d = math.dist(p0, p1)
                    w = d / (DRIVE[hw] / 3.6)
                    G.add_node(ids[i], p=p0)
                    G.add_node(ids[i + 1], p=p1)
                    if not rev:
                        G.add_edge(ids[i], ids[i + 1], w=w)
                    if not ow or rev:
                        G.add_edge(ids[i + 1], ids[i], w=w)
        rw = t.get("railway")
        if rw in ("rail", "light_rail", "subway") and t.get("tunnel") in (None, "no"):
            cut = LineString([xy(*p) for p in pts]).intersection(BB.buffer(150))
            for g in getattr(cut, "geoms", [cut]):
                if g.geom_type == "LineString" and g.length > 1:
                    rail.append(flat(g.simplify(1.0).coords))
        continue
    if o.is_area():
        try:
            polys = []
            for outer in o.outer_rings():
                ext = [xy(n.lat, n.lon) for n in outer]
                holes = [[xy(n.lat, n.lon) for n in inner] for inner in o.inner_rings(outer)]
                if len(ext) >= 3:
                    polys.append(Polygon(ext, [h for h in holes if len(h) >= 3]))
        except osmium.InvalidLocationError:
            continue
        if not polys:
            continue
        geom = unary_union([p.buffer(0) for p in polys])
        if not geom.intersects(BB):
            continue
        geom = geom.intersection(BB.buffer(150))
        if "building" in t and t.get("building") != "no" and t.get("location") != "underground":
            h = levels_height(t)
            if t.get("building:part"):
                continue
            for rings in poly_out(geom, 0.35):
                buildings.append([int(h * 10), rings[0]])
        elif t.get("natural") == "water" or t.get("waterway") == "riverbank" or t.get("landuse") in ("reservoir", "basin"):
            water.append(geom)
            if "name" in t and geom.area > 20000:
                c = geom.representative_point()
                labels.append(["water", t["name"], round(c.x * Q), round(c.y * Q)])
        elif any((k, t.get(k)) in GREEN for k in ("leisure", "landuse", "natural")):
            green.append(geom)
            if "name" in t and geom.area > 25000:
                c = geom.representative_point()
                labels.append(["park", t["name"], round(c.x * Q), round(c.y * Q)])
        elif t.get("highway") == "pedestrian" or t.get("place") == "square":
            plaza.append(geom)

water_g = unary_union(water).simplify(1.0)
green_g = unary_union(green).difference(water_g).simplify(1.0)
plaza_g = unary_union(plaza).simplify(0.8) if plaza else None

# drive: shortest time from A to B on the car graph (largest strongly connected part)
core = max(nx.strongly_connected_components(G), key=len)
H = G.subgraph(core)
def nearest(p):
    q = xy(*p)
    return min(H.nodes, key=lambda n: math.dist(H.nodes[n]["p"], q))
path = nx.shortest_path(H, nearest(A), nearest(B), weight="w")
route = [H.nodes[n]["p"] for n in path]
rl = LineString(route)
print(f"route {rl.length:.0f} m, {sum(H[a][b]['w'] for a, b in zip(path, path[1:])) / 60:.1f} min at limit speeds")

out = {
    "source": "OpenStreetMap contributors (ODbL), BBBike Berlin extract",
    "units": "0.25 m; x east, y south; origin lat %.4f lon %.4f" % (LAT0, LON0),
    "bounds": [round(v * Q) for v in (*xy(N, W), *xy(S, E))],
    "water": poly_out(water_g, 1.0), "green": poly_out(green_g, 1.0),
    "plaza": poly_out(plaza_g, 0.8) if plaza_g is not None else [],
    "roads": sorted(roads, key=lambda r: -r[0]), "rail": rail, "buildings": buildings,
    "names": names, "labels": labels, "route": flat(rl.simplify(0.5).coords),
    "A": [round(v * Q) for v in route[0]], "B": [round(v * Q) for v in route[-1]],
}
dst = FILM / "assets" / "map" / "city.json"
dst.parent.mkdir(parents=True, exist_ok=True)
dst.write_text(json.dumps(out, separators=(",", ":"), ensure_ascii=False))
print(f"{len(buildings)} buildings, {len(roads)} roads, {len(out['water'])} water, {len(out['green'])} green,"
      f" {len(labels)} labels -> {dst} ({dst.stat().st_size / 1e6:.1f} MB)")
for l in labels:
    print("  ", l)
