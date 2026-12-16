import csv
import io
import json
import math
import re
import zipfile
from collections import Counter, defaultdict
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
BMTC_ZIP = ROOT / '.tmp-gtfs' / 'bmtc.zip'
BMRCL_ZIP = ROOT / '.tmp-gtfs' / 'bmrcl.zip'
OUT_JSON = ROOT / 'src' / 'data' / 'bengaluru-gtfs.json'

TIERS = [
    'ordinary',
    'vajra_ac',
    'vayu_vajra',
    'metro_green',
    'metro_purple',
    'metro_yellow',
    'metro_pink',
]
TIER_INDEX = {t: i for i, t in enumerate(TIERS)}

LOCALITY_CENTROIDS = [
    ('Rajanukunte', 13.1754, 77.5656),
    ('Devanahalli / KIA', 13.2100, 77.7050),
    ('Yelahanka', 13.1005, 77.5880),
    ('Bagalur', 13.1320, 77.6650),
    ('Jakkur', 13.0785, 77.6069),
    ('Vidyaranyapura', 13.0750, 77.5580),
    ('Jalahalli / Peenya', 13.0350, 77.5200),
    ('Hebbal', 13.0420, 77.5914),
    ('Nagavara / Manyata', 13.0420, 77.6230),
    ('Kalyan Nagar', 13.0244, 77.6430),
    ('Hennur', 13.0350, 77.6460),
    ('KR Puram', 13.0010, 77.6850),
    ('Hoskote', 13.0700, 77.7980),
    ('Whitefield', 12.9760, 77.7350),
    ('ITPL / Kadugodi', 12.9890, 77.7520),
    ('Varthur', 12.9400, 77.7470),
    ('Marathahalli', 12.9592, 77.7010),
    ('HAL / Domlur', 12.9610, 77.6400),
    ('Indiranagar', 12.9786, 77.6388),
    ('Ulsoor', 12.9817, 77.6200),
    ('MG Road / CBD', 12.9755, 77.6068),
    ('Shivajinagar', 12.9855, 77.6055),
    ('Majestic / CBD', 12.9770, 77.5725),
    ('Malleswaram', 13.0050, 77.5690),
    ('Yeshwantpur', 13.0232, 77.5499),
    ('Rajajinagar', 12.9910, 77.5520),
    ('Vijayanagar', 12.9710, 77.5330),
    ('Nagarabhavi', 12.9600, 77.5080),
    ('Magadi Rd', 12.9760, 77.4900),
    ('Kengeri', 12.9080, 77.4820),
    ('RR Nagar', 12.9270, 77.5200),
    ('Basavanagudi', 12.9420, 77.5730),
    ('KR Market', 12.9630, 77.5760),
    ('Jayanagar', 12.9300, 77.5830),
    ('JP Nagar', 12.9070, 77.5850),
    ('Banashankari', 12.9250, 77.5470),
    ('Kanakapura Rd', 12.8750, 77.5450),
    ('Bannerghatta Rd', 12.8850, 77.5970),
    ('BTM Layout', 12.9166, 77.6101),
    ('Koramangala', 12.9352, 77.6245),
    ('HSR Layout', 12.9121, 77.6446),
    ('Silk Board', 12.9175, 77.6228),
    ('Bellandur', 12.9279, 77.6762),
    ('Sarjapur Rd', 12.9050, 77.6950),
    ('Electronic City', 12.8452, 77.6602),
    ('Bommasandra', 12.8150, 77.6880),
    ('Jigani', 12.7850, 77.6450),
    ('Attibele', 12.7780, 77.7700),
    ('Nelamangala', 13.0990, 77.3940),
    ('Bidadi', 12.7980, 77.3860),
]

CURATED_ANCHORS = [
    ('rajanukunte', 'Rajanukunte', 13.1731, 77.5643, 'North (Doddaballapura Rd)', 'Opposite Rajanukunte Bus Shelter & Railway Gate, Doddaballapura Main Rd', False),
    ('svit-gate', 'SVIT Gate (Sai Vidya Institute)', 13.1676, 77.5586, 'Rajanukunte', 'Main Sai Vidya Institute college arch gate on Doddaballapura Rd', False),
    ('yelahanka-new-town', 'Yelahanka New Town', 13.0959, 77.5791, 'Yelahanka', 'Beside Yelahanka New Town Shopping Complex & 5th Phase Bus Terminal', False),
    ('yelahanka-old-town', 'Yelahanka Old Town (NES)', 13.1005, 77.5949, 'Yelahanka', 'Near Yelahanka Police Station & NES Circle on Bellary Rd', False),
    ('kogilu-cross', 'Kogilu Cross', 13.1041, 77.6008, 'Yelahanka / NH-44', 'Below Kogilu Cross Flyover on Airport Rd (NH-44)', False),
    ('jakkur', 'Jakkur Aerodrome', 13.0785, 77.6069, 'Jakkur / NH-44', 'Opposite Jakkur Flying Club main gate on Bellary Rd (NH-44)', False),
    ('gkvk', 'GKVK / Byatarayanapura', 13.0731, 77.5930, 'Byatarayanapura / NH-44', 'Opposite GKVK University Main Gate & Jakkur Cross pedestrian underpass', False),
    ('hebbal', 'Hebbal / Esteem Mall', 13.0420, 77.5914, 'Hebbal (NH-44 x ORR)', 'Opposite Esteem Mall skywalk & below Hebbal Flyover bus bays', False),
    ('manyata-tech-park', 'Manyata Tech Park', 13.0448, 77.6221, 'Nagavara (ORR)', 'Opposite Manyata Embassy Business Park Gate 2 skywalk (ORR)', False),
    ('nagawara', 'Nagawara Junction', 13.0350, 77.6235, 'Nagavara (ORR)', 'Near Nagawara Signal & Elements Mall junction (ORR)', False),
    ('kalyan-nagar', 'Kalyan Nagar (Babusapalya)', 13.0244, 77.6430, 'Kalyan Nagar (ORR)', 'Below Kalyan Nagar ORR flyover bus bay', False),
    ('tin-factory', 'Tin Factory (KR Puram)', 12.9969, 77.6692, 'Dooravani Nagar / OMR', 'Below Tin Factory Flyover at Old Madras Rd x ORR junction', False),
    ('kr-puram-metro', 'KR Puram Metro', 13.0000, 77.6775, 'Krishnarajapura', 'Krishnarajapura Metro Station concourse & Railway footbridge', True),
    ('bel-circle', 'BEL Circle', 13.0464, 77.5567, 'Vidyaranyapura / Jalahalli', 'Near BEL Circle signal & Bharat Electronics main gate', False),
    ('yeshwantpur-metro', 'Yeshwantpur Metro / TTMC', 13.0232, 77.5499, 'Yeshwantpur', 'Yeshwantpur Green Line Metro entrance & adjacent TTMC Bus Terminal', True),
    ('iisc-sadashivanagar', 'IISc / Sadashivanagar', 13.0198, 77.5661, 'Malleswaram / Mathikere', 'Opposite IISc Main Gate at Prof. CNR Rao Circle', False),
    ('mantri-square-metro', 'Mantri Square Sampige Rd Metro', 12.9905, 77.5708, 'Malleswaram', 'Direct Metro exit beside Mantri Square Mall, Sampige Rd', True),
    ('mekhri-circle', 'Mekhri Circle', 13.0197, 77.5840, 'Sadashivanagar / Palace Grounds', 'Below Mekhri Circle underpass beside Palace Grounds gate', False),
    ('cantonment', 'Bengaluru Cantonment', 12.9937, 77.5980, 'Vasanth Nagar', 'Opposite Cantonment Railway Station main porch', False),
    ('shivajinagar', 'Shivajinagar Bus Station', 12.9855, 77.6055, 'Shivajinagar (CBD)', 'Shivajinagar TTMC bus bays near Russell Market', False),
    ('majestic-bus', 'Majestic Bus Stand (KBS)', 12.9782, 77.5722, 'Majestic (CBD)', 'Kempegowda Bus Station (KBS) Platforms 1–24 opposite City Railway', False),
    ('majestic-metro', 'Majestic Metro (Kempegowda)', 12.9757, 77.5728, 'Majestic (CBD)', 'Nadaprabhu Kempegowda Metro Station (Green / Purple Underground Hub)', True),
    ('cubbon-park-metro', 'Vidhana Soudha / Cubbon Park Metro', 12.9811, 77.5969, 'CBD / Raj Bhavan Rd', 'Cubbon Park Metro entrance near GPO & Vidhana Soudha', True),
    ('mg-road-metro', 'MG Road Metro', 12.9755, 77.6068, 'MG Road (CBD)', 'MG Road Metro entrance beside Boulevard & Anil Kumble Circle', True),
    ('indiranagar-metro', 'Indiranagar Metro', 12.9786, 77.6388, 'Indiranagar (East CBD)', 'Indiranagar Metro Station on CMH Rd near 100 Feet Rd junction', True),
]

BMRCL_ANCHOR_MATCH = {
    'Nadaprabhu Kempegowda Station, Majestic': 'majestic-metro',
    'Mahatma Gandhi Road': 'mg-road-metro',
    'Indiranagar': 'indiranagar-metro',
    'Yeshwantpur': 'yeshwantpur-metro',
    'Mantri Square Sampige Road': 'mantri-square-metro',
    'Cubbon Park': 'cubbon-park-metro',
    'Krishnarajapura': 'kr-puram-metro',
}

CURATED_BMTC_NAME_MATCH = {
    'rajanukunte': 'rajanukunte',
    'yelahanka satellite town': 'yelahanka-new-town',
    'yelahanka old town': 'yelahanka-old-town',
    'kogilu cross': 'kogilu-cross',
    'jakkur': 'jakkur',
    'gkvk': 'gkvk',
    'hebbala': 'hebbal',
    'manyatha tech park': 'manyata-tech-park',
    'manyata tech park': 'manyata-tech-park',
    'nagavara junction': 'nagawara',
    'nagawara junction': 'nagawara',
    'kalyan nagar': 'kalyan-nagar',
    'kalyananagara': 'kalyan-nagar',
    'tin factory': 'tin-factory',
    'bel circle': 'bel-circle',
    'iisc': 'iisc-sadashivanagar',
    'mekhri circle': 'mekhri-circle',
    'cantonment railway station': 'cantonment',
    'shivajinagara bus station': 'shivajinagar',
    'shivajinagar bus station': 'shivajinagar',
    'kempegowda bus station': 'majestic-bus',
}


def haversine_km(lat1, lon1, lat2, lon2):
    r = 6371.0
    p1 = math.radians(lat1)
    p2 = math.radians(lat2)
    dp = math.radians(lat2 - lat1)
    dl = math.radians(lon2 - lon1)
    a = math.sin(dp / 2) ** 2 + math.cos(p1) * math.cos(p2) * math.sin(dl / 2) ** 2
    return 2 * r * math.asin(min(1.0, math.sqrt(a)))


def infer_locality(lat, lng):
    best_name = 'Bengaluru'
    best_dist = 1e9
    for name, clat, clng in LOCALITY_CENTROIDS:
        d = (lat - clat) ** 2 + (lng - clng) ** 2
        if d < best_dist:
            best_dist = d
            best_name = name
    return best_name


def parse_gtfs_time_secs(t):
    if not t:
        return None
    parts = t.strip().split(':')
    if len(parts) != 3:
        return None
    try:
        return int(parts[0]) * 3600 + int(parts[1]) * 60 + int(parts[2])
    except ValueError:
        return None


def slugify(text):
    s = re.sub(r'[^a-z0-9]+', '-', text.lower()).strip('-')
    return s[:40] or 'stop'


def clean_bmtc_stop_name(raw_name):
    s = re.sub(r'\s+', ' ', raw_name).strip()
    if s.startswith('CS-'):
        s = s[3:].strip()
    return s


def classify_bmtc_tier(short_name, desc):
    d = (desc or '').lower()
    s = (short_name or '').upper()
    if 'vayu vajra' in d or s.startswith('KIA'):
        return 'vayu_vajra'
    if 'vajra' in d or s.startswith('V-') or s.startswith('AC'):
        return 'vajra_ac'
    return 'ordinary'


def main():
    stops_list = []
    stop_id_to_idx = {}
    used_stop_ids = set()

    def register_stop(stop_id, name, area, lat, lng, landmark, is_interchange, has_shelter, has_seating, has_lighting, is_metro, is_wheelchair):
        if stop_id in stop_id_to_idx:
            return stop_id_to_idx[stop_id]
        idx = len(stops_list)
        flags = (
            (1 if is_interchange else 0)
            | (2 if has_shelter else 0)
            | (4 if has_seating else 0)
            | (8 if has_lighting else 0)
            | (16 if is_metro else 0)
            | (32 if is_wheelchair else 0)
        )
        stops_list.append([
            stop_id,
            name,
            area,
            round(lat, 5),
            round(lng, 5),
            landmark,
            flags,
        ])
        stop_id_to_idx[stop_id] = idx
        used_stop_ids.add(stop_id)
        return idx

    for sid, name, lat, lng, area, landmark, is_metro in CURATED_ANCHORS:
        register_stop(
            sid,
            name,
            area,
            lat,
            lng,
            landmark,
            True,
            True,
            True,
            True,
            is_metro,
            is_metro or sid in ('yelahanka-new-town', 'yelahanka-old-town', 'hebbal', 'manyata-tech-park', 'cantonment', 'shivajinagar', 'majestic-bus'),
        )

    # 1. Parse BMRCL Metro GTFS
    bmrcl_raw_to_idx = {}
    bmrcl_routes_output = []
    with zipfile.ZipFile(BMRCL_ZIP) as z:
        with z.open('stops.txt') as f:
            rows = list(csv.DictReader(io.TextIOWrapper(f, 'utf-8-sig')))

        parent_by_id = {r['stop_id']: r for r in rows if r.get('location_type') == '1'}
        for pid, r in parent_by_id.items():
            name = r['stop_name'].strip()
            lat = float(r['stop_lat'])
            lng = float(r['stop_lon'])
            anchor_id = BMRCL_ANCHOR_MATCH.get(name)
            if anchor_id and anchor_id in stop_id_to_idx:
                idx = stop_id_to_idx[anchor_id]
            else:
                sid = f"metro-{slugify(name)}"
                if sid in used_stop_ids:
                    sid = f"{sid}-{pid.lower()}"
                idx = register_stop(
                    sid,
                    f"{name} Metro",
                    infer_locality(lat, lng),
                    lat,
                    lng,
                    f"Namma Metro station concourse at {name}",
                    True,
                    True,
                    True,
                    True,
                    True,
                    True,
                )
            bmrcl_raw_to_idx[pid] = idx

        for r in rows:
            raw_id = r['stop_id']
            parent = r.get('parent_station', '').strip()
            if parent and parent in bmrcl_raw_to_idx:
                bmrcl_raw_to_idx[raw_id] = bmrcl_raw_to_idx[parent]

        with z.open('routes.txt') as f:
            bmrcl_routes = {r['route_id']: r for r in csv.DictReader(io.TextIOWrapper(f, 'utf-8-sig'))}

        with z.open('trips.txt') as f:
            bmrcl_trips = list(csv.DictReader(io.TextIOWrapper(f, 'utf-8-sig')))

        trip_to_rd = {}
        for t in bmrcl_trips:
            trip_to_rd[t['trip_id']] = (t['route_id'], t.get('direction_id', '0') or '0')

        trip_stops = defaultdict(list)
        bmrcl_route_departures = defaultdict(set)
        with z.open('stop_times.txt') as f:
            for st in csv.DictReader(io.TextIOWrapper(f, 'utf-8-sig')):
                tid = st['trip_id']
                if tid not in trip_to_rd:
                    continue
                sidx = bmrcl_raw_to_idx.get(st['stop_id'])
                if sidx is None:
                    continue
                seq = int(st['stop_sequence'])
                tsec = parse_gtfs_time_secs(st.get('arrival_time') or st.get('departure_time'))
                if seq <= 1 and tsec is not None:
                    bmrcl_route_departures[trip_to_rd[tid][0]].add((tsec // 60) % 1440)
                trip_stops[tid].append((seq, sidx, tsec))

        best_trip_for_rd = {}
        for tid, st_list in trip_stops.items():
            rd = trip_to_rd[tid]
            prev = best_trip_for_rd.get(rd)
            if prev is None or len(st_list) > len(trip_stops[prev]):
                best_trip_for_rd[rd] = tid

        line_map = {
            'GREEN': ('metro-green', 'GREEN-LINE', 'metro_green', '#16A34A'),
            'PURPLE': ('metro-purple', 'PURPLE-LINE', 'metro_purple', '#7C3AED'),
            'YELLOW': ('metro-yellow', 'YELLOW-LINE', 'metro_yellow', '#CA8A04'),
            'PINK': ('metro-pink', 'PINK-LINE', 'metro_pink', '#DB2777'),
        }

        seen_metro_codes = set()
        for (rid, did), tid in sorted(best_trip_for_rd.items()):
            if rid in seen_metro_codes or rid not in line_map:
                continue
            rinfo = bmrcl_routes.get(rid)
            if not rinfo:
                continue
            seen_metro_codes.add(rid)
            route_id, code, tier, color = line_map[rid]
            seq_list = sorted(trip_stops[tid], key=lambda x: x[0])
            dedup = []
            for _, sidx, tsec in seq_list:
                if not dedup or dedup[-1][0] != sidx:
                    dedup.append((sidx, tsec))
            if len(dedup) < 2:
                continue

            base_t = dedup[0][1]
            cum_dist = 0.0
            formatted_stops = []
            for i, (sidx, tsec) in enumerate(dedup):
                if i > 0:
                    prev_s = stops_list[dedup[i - 1][0]]
                    cur_s = stops_list[sidx]
                    cum_dist += haversine_km(prev_s[3], prev_s[4], cur_s[3], cur_s[4]) * 1.15
                mins = round((tsec - base_t) / 60) if (tsec is not None and base_t is not None and tsec >= base_t) else round(cum_dist * 2.1)
                if i > 0 and mins <= formatted_stops[-1][1]:
                    mins = formatted_stops[-1][1] + 1
                formatted_stops.append([sidx, max(0, mins), round(cum_dist, 2)])

            bmrcl_deps = sorted(bmrcl_route_departures.get(rid, set()))
            if len(bmrcl_deps) < 10:
                bmrcl_deps = list(range(300, 1411, 6))

            bmrcl_routes_output.append([
                route_id,
                code,
                f"Namma Metro {rinfo['route_short_name']} Line ({rinfo['route_long_name']})",
                1,
                TIER_INDEX[tier],
                5,
                1,
                color,
                formatted_stops,
                bmrcl_deps,
            ])

    # 2. Parse BMTC Bus GTFS with true greedy <=350m same-name spatial clustering
    print('Parsing BMTC GTFS stops & routes...')
    bmtc_raw_to_idx = {}
    with zipfile.ZipFile(BMTC_ZIP) as z:
        with z.open('stops.txt') as f:
            raw_stops = list(csv.DictReader(io.TextIOWrapper(f, 'utf-8-sig')))

        by_name = defaultdict(list)
        for s in raw_stops:
            try:
                lat = float(s['stop_lat'])
                lng = float(s['stop_lon'])
            except ValueError:
                continue
            name = clean_bmtc_stop_name(s['stop_name'])
            if not name:
                continue
            by_name[name.lower()].append((s['stop_id'], name, lat, lng, s.get('wheelchair_boarding') == '1'))

        clusters = []
        for lname, members in by_name.items():
            # Greedy spatial clustering within 0.4 km for identical cleaned stop names
            local_clusters = []
            for m in members:
                placed = False
                for cl in local_clusters:
                    if haversine_km(m[2], m[3], cl['lat'], cl['lng']) <= 0.40:
                        cl['members'].append(m)
                        n = len(cl['members'])
                        cl['lat'] = sum(x[2] for x in cl['members']) / n
                        cl['lng'] = sum(x[3] for x in cl['members']) / n
                        placed = True
                        break
                if not placed:
                    local_clusters.append({'lname': lname, 'lat': m[2], 'lng': m[3], 'members': [m]})
            clusters.extend(local_clusters)

        for cl in clusters:
            lname = cl['lname']
            members = cl['members']
            avg_lat = cl['lat']
            avg_lng = cl['lng']
            display_name = members[0][1]
            wheelchair = any(m[4] for m in members)

            matched_idx = None
            curated_match_id = CURATED_BMTC_NAME_MATCH.get(lname)
            if not curated_match_id:
                for key_pat, cid in CURATED_BMTC_NAME_MATCH.items():
                    if key_pat in lname:
                        curated_match_id = cid
                        break
            if curated_match_id and curated_match_id in stop_id_to_idx:
                cs = stops_list[stop_id_to_idx[curated_match_id]]
                if haversine_km(avg_lat, avg_lng, cs[3], cs[4]) <= 1.2:
                    matched_idx = stop_id_to_idx[curated_match_id]

            if matched_idx is None:
                base_slug = slugify(display_name)
                sid = f"bmtc-{base_slug}"
                counter = 2
                while sid in used_stop_ids:
                    sid = f"bmtc-{base_slug}-{counter}"
                    counter += 1
                area = infer_locality(avg_lat, avg_lng)
                landmark = f"BMTC Bus Stop on {area} road corridor"
                matched_idx = register_stop(
                    sid,
                    display_name,
                    area,
                    avg_lat,
                    avg_lng,
                    landmark,
                    False,
                    True,
                    False,
                    True,
                    False,
                    wheelchair,
                )

            for raw_id, _, _, _, _ in members:
                bmtc_raw_to_idx[raw_id] = matched_idx

        with z.open('routes.txt') as f:
            bmtc_routes = {r['route_id']: r for r in csv.DictReader(io.TextIOWrapper(f, 'utf-8-sig'))}

        with z.open('trips.txt') as f:
            bmtc_trips = list(csv.DictReader(io.TextIOWrapper(f, 'utf-8-sig')))

        rd_trip_count = Counter()
        rd_selected_trips = defaultdict(list)
        trip_to_bmtc_rd = {}
        for t in bmtc_trips:
            rd = (t['route_id'], t.get('direction_id', '0') or '0')
            trip_to_bmtc_rd[t['trip_id']] = rd
            rd_trip_count[rd] += 1
            if len(rd_selected_trips[rd]) < 2:
                rd_selected_trips[rd].append(t['trip_id'])

        target_tids = set(tid for tids in rd_selected_trips.values() for tid in tids)
        print(f"Scanning stop_times.txt for {len(target_tids)} representative trips and all departure schedules across {len(rd_selected_trips)} route-directions...")

        trip_stops = defaultdict(list)
        bmtc_rd_departures = defaultdict(set)
        with z.open('stop_times.txt') as f:
            for st in csv.DictReader(io.TextIOWrapper(f, 'utf-8-sig')):
                tid = st['trip_id']
                seq_str = st['stop_sequence']
                if seq_str in ('1', '0'):
                    rd = trip_to_bmtc_rd.get(tid)
                    if rd:
                        tsec_dep = parse_gtfs_time_secs(st.get('departure_time') or st.get('arrival_time'))
                        if tsec_dep is not None:
                            bmtc_rd_departures[rd].add((tsec_dep // 60) % 1440)
                if tid not in target_tids:
                    continue
                sidx = bmtc_raw_to_idx.get(st['stop_id'])
                if sidx is None:
                    continue
                seq = int(seq_str)
                tsec = parse_gtfs_time_secs(st.get('arrival_time') or st.get('departure_time'))
                trip_stops[tid].append((seq, sidx, tsec))

        best_tid_for_rd = {}
        for rd, tids in rd_selected_trips.items():
            best_tid = max(tids, key=lambda x: len(trip_stops.get(x, [])))
            if len(trip_stops.get(best_tid, [])) >= 2:
                best_tid_for_rd[rd] = best_tid

        bmtc_routes_output = []
        seen_patterns = set()
        stop_route_degree = Counter()
        used_route_ids = set()

        for (rid, did), tid in sorted(best_tid_for_rd.items()):
            rinfo = bmtc_routes.get(rid)
            if not rinfo:
                continue
            code = (rinfo['route_short_name'] or rid).strip()
            long_name = (rinfo['route_long_name'] or code).strip()
            tier = classify_bmtc_tier(code, rinfo.get('route_desc', ''))
            color = '#0284C7' if tier in ('vajra_ac', 'vayu_vajra') else '#2563EB'

            seq_list = sorted(trip_stops[tid], key=lambda x: x[0])
            dedup = []
            for _, sidx, tsec in seq_list:
                if not dedup or dedup[-1][0] != sidx:
                    dedup.append((sidx, tsec))
            if len(dedup) < 2:
                continue

            pattern_sig = (code, tuple(x[0] for x in dedup))
            rev_sig = (code, tuple(reversed([x[0] for x in dedup])))
            if pattern_sig in seen_patterns:
                continue
            seen_patterns.add(pattern_sig)

            base_t = dedup[0][1]
            cum_dist = 0.0
            formatted_stops = []
            for i, (sidx, tsec) in enumerate(dedup):
                if i > 0:
                    prev_s = stops_list[dedup[i - 1][0]]
                    cur_s = stops_list[sidx]
                    cum_dist += haversine_km(prev_s[3], prev_s[4], cur_s[3], cur_s[4]) * 1.25
                if tsec is not None and base_t is not None and tsec > base_t:
                    mins = round((tsec - base_t) / 60)
                else:
                    mins = round(cum_dist * 3.0)
                if i > 0 and mins <= formatted_stops[-1][1]:
                    mins = formatted_stops[-1][1] + 1
                formatted_stops.append([sidx, max(0, mins), round(cum_dist, 2)])
                stop_route_degree[sidx] += 1

            trips_per_day = rd_trip_count[(rid, did)]
            headway = max(6, min(60, round(960 / max(1, trips_per_day))))

            route_id = f"bmtc-{slugify(code)}-{did}"
            c = 2
            while route_id in used_route_ids:
                route_id = f"bmtc-{slugify(code)}-{did}-{c}"
                c += 1
            used_route_ids.add(route_id)

            dep_mins = sorted(bmtc_rd_departures.get((rid, did), set()))

            bmtc_routes_output.append([
                route_id,
                code,
                long_name,
                0,
                TIER_INDEX[tier],
                headway,
                1 if rev_sig not in seen_patterns else 0,
                color,
                formatted_stops,
                dep_mins,
            ])

    # Ensure SVIT Gate corridor route 285-M is included cleanly if SVIT Gate had 0 GTFS routes
    svit_idx = stop_id_to_idx['svit-gate']
    if stop_route_degree[svit_idx] == 0:
        chain_ids = ['rajanukunte', 'svit-gate', 'yelahanka-new-town', 'yelahanka-old-town', 'kogilu-cross', 'jakkur', 'gkvk', 'hebbal', 'mekhri-circle', 'majestic-bus']
        cum = 0.0
        curated_285 = []
        for i, cid in enumerate(chain_ids):
            cidx = stop_id_to_idx[cid]
            if i > 0:
                p = stops_list[curated_285[-1][0]]
                c = stops_list[cidx]
                cum += haversine_km(p[3], p[4], c[3], c[4]) * 1.25
            curated_285.append([cidx, round(cum * 2.3), round(cum, 2)])
            stop_route_degree[cidx] += 1
        bmtc_routes_output.insert(0, [
            'bmtc-285m',
            '285-M',
            'Rajanukunte - Majestic (KBS)',
            0,
            TIER_INDEX['ordinary'],
            15,
            1,
            '#2563EB',
            curated_285,
            list(range(345, 1336, 20)),
        ])

    for sidx, deg in stop_route_degree.items():
        if deg >= 5:
            stops_list[sidx][6] |= 1

    used_stop_indices = set()
    for r in bmrcl_routes_output + bmtc_routes_output:
        for sidx, _, _ in r[8]:
            used_stop_indices.add(sidx)

    curated_count = len(CURATED_ANCHORS)
    old_to_new_idx = {}
    pruned_stops = []
    for old_idx, s in enumerate(stops_list):
        if old_idx < curated_count or old_idx in used_stop_indices:
            old_to_new_idx[old_idx] = len(pruned_stops)
            pruned_stops.append(s)

    all_routes = bmrcl_routes_output + bmtc_routes_output
    for r in all_routes:
        r[8] = [[old_to_new_idx[sidx], mins, dist] for sidx, mins, dist in r[8]]

    hub_walks = [
        ['majestic-bus', 'majestic-metro', 400, 6, 'Take the underground subway from KBS Platform 1–4 directly into Kempegowda Metro concourse.'],
        ['tin-factory', 'kr-puram-metro', 950, 11, 'Use the KR Puram skywalk/footpath east from Tin Factory Flyover to KR Puram Metro entrance.'],
    ]

    payload = {
        'tiers': TIERS,
        'stops': pruned_stops,
        'routes': all_routes,
        'hubWalks': hub_walks,
    }

    OUT_JSON.parent.mkdir(parents=True, exist_ok=True)
    with open(OUT_JSON, 'w', encoding='utf-8') as f:
        json.dump(payload, f, separators=(',', ':'), ensure_ascii=False)

    size_mb = OUT_JSON.stat().st_size / (1024 * 1024)
    print(f"Done! Wrote {len(pruned_stops)} stops and {len(all_routes)} routes ({len(bmrcl_routes_output)} metro + {len(bmtc_routes_output)} bus) -> {OUT_JSON} ({size_mb:.2f} MB)")


if __name__ == '__main__':
    main()
