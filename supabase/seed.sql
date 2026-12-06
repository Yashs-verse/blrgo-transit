-- Local Public Transportation Information & Route Assistance System (1BCP308)
-- Phase 2 Idempotent Seed Data
-- Exact mirror of src/data/transitData.ts: 25 stops, 12 routes, 65 route_stops, 2 hub_walks.

BEGIN;

-- ============================================================================
-- 1. public.stops (25 rows)
-- ============================================================================
INSERT INTO public.stops (id, name, area, lat, lng, landmark, aliases, is_interchange, has_shelter, has_seating, has_lighting, is_metro_interchange, is_wheelchair_accessible)
VALUES
  ('rajanukunte', 'Rajanukunte', 'North (Doddaballapura Rd)', 13.1754, 77.5656, 'Opposite Rajanukunte Bus Shelter & Railway Gate, Doddaballapura Main Rd', ARRAY['rajanakunte', 'doddaballapura road', 'rajanukunte railway gate']::text[], false, true, true, true, false, false),
  ('svit-gate', 'SVIT Gate (Sai Vidya Institute)', 'Rajanukunte', 13.1676, 77.5586, 'Main Sai Vidya Institute college arch gate on Doddaballapura Rd', ARRAY['svit', 'sai vidya', 'sai vidya institute', 'svit college']::text[], false, true, false, true, false, false),
  ('yelahanka-new-town', 'Yelahanka New Town', 'Yelahanka', 13.0957, 77.579, 'Beside Yelahanka New Town Shopping Complex & 5th Phase Bus Terminal', ARRAY['yelahanka', 'ynt', '5th phase', 'yelahanka satellite town']::text[], true, true, true, true, false, true),
  ('yelahanka-old-town', 'Yelahanka Old Town (NES)', 'Yelahanka', 13.101, 77.5948, 'Near Yelahanka Police Station & NES Circle on Bellary Rd', ARRAY['yelahanka', 'nes', 'nes circle', 'yelahanka circle', 'old town']::text[], true, true, true, true, false, true),
  ('kogilu-cross', 'Kogilu Cross', 'Yelahanka / NH-44', 13.1041, 77.6008, 'Below Kogilu Cross Flyover on Airport Rd (NH-44)', ARRAY['kogilu', 'airport road', 'nh44', 'yelahanka air force']::text[], false, true, false, true, false, false),
  ('jakkur', 'Jakkur Aerodrome', 'Jakkur / NH-44', 13.0785, 77.6069, 'Opposite Jakkur Flying Club main gate on Bellary Rd (NH-44)', ARRAY['jakkur', 'flying club', 'jakkur cross', 'bellary road']::text[], false, true, false, true, false, false),
  ('gkvk', 'GKVK / Byatarayanapura', 'Byatarayanapura / NH-44', 13.0731, 77.593, 'Opposite GKVK University Main Gate & Jakkur Cross pedestrian underpass', ARRAY['gkvk', 'byatarayanapura', 'uas', 'agricultural university', 'sahakara nagar']::text[], false, true, true, true, false, false),
  ('hebbal', 'Hebbal / Esteem Mall', 'Hebbal (NH-44 x ORR)', 13.0324, 77.5992, 'Opposite Esteem Mall skywalk & below Hebbal Flyover bus bays', ARRAY['hebbal', 'esteem mall', 'hebbal flyover', 'kempapura']::text[], true, true, true, true, false, true),
  ('manyata-tech-park', 'Manyata Tech Park', 'Nagavara (ORR)', 13.0448, 77.6221, 'Opposite Manyata Embassy Business Park Gate 2 skywalk (ORR)', ARRAY['manyata', 'embassy manyata', 'tech park', 'nagavara orr']::text[], false, true, true, true, false, true),
  ('nagawara', 'Nagawara Junction', 'Nagavara (ORR)', 13.035, 77.6235, 'Near Nagawara Signal & Elements Mall junction (ORR)', ARRAY['nagawara', 'elements mall', 'hbr layout']::text[], true, true, true, true, false, false),
  ('kalyan-nagar', 'Kalyan Nagar (Babusapalya)', 'Kalyan Nagar (ORR)', 13.0244, 77.643, 'Below Kalyan Nagar ORR flyover bus bay', ARRAY['kalyan nagar', 'babusapalya', 'kammanahalli', 'hrbr layout']::text[], false, true, true, true, false, false),
  ('tin-factory', 'Tin Factory (KR Puram)', 'Dooravani Nagar / OMR', 12.9969, 77.6692, 'Below Tin Factory Flyover at Old Madras Rd x ORR junction', ARRAY['tin factory', 'kr puram', 'old madras road', 'benninganahalli']::text[], true, true, true, true, false, false),
  ('kr-puram-metro', 'KR Puram Metro', 'Krishnarajapura', 13, 77.6775, 'Krishnarajapura Metro Station concourse & Railway footbridge', ARRAY['kr puram', 'krishnarajapura', 'purple line east', 'kr puram railway']::text[], true, true, true, true, true, true),
  ('bel-circle', 'BEL Circle', 'Vidyaranyapura / Jalahalli', 13.0464, 77.5567, 'Near BEL Circle signal & Bharat Electronics main gate', ARRAY['bel', 'bel circle', 'bharat electronics', 'vidyaranyapura', 'ms palya']::text[], false, true, true, true, false, false),
  ('yeshwantpur-metro', 'Yeshwantpur Metro / TTMC', 'Yeshwantpur', 13.0232, 77.5499, 'Yeshwantpur Green Line Metro entrance & adjacent TTMC Bus Terminal', ARRAY['yeshwantpur', 'yeshwanthpur', 'ttmc', 'govardhan', 'green line north']::text[], true, true, true, true, true, true),
  ('iisc-sadashivanagar', 'IISc / Sadashivanagar', 'Malleswaram / Mathikere', 13.0198, 77.5661, 'Opposite IISc Main Gate at Prof. CNR Rao Circle', ARRAY['iisc', 'tata institute', 'cnr rao circle', 'mathikere', 'sadashivanagar']::text[], false, true, true, true, false, false),
  ('mantri-square-metro', 'Mantri Square Sampige Rd Metro', 'Malleswaram', 12.9905, 77.5708, 'Direct Metro exit beside Mantri Square Mall, Sampige Rd', ARRAY['mantri square', 'sampige road', 'malleshwaram', 'malleswaram']::text[], false, true, true, true, true, true),
  ('mekhri-circle', 'Mekhri Circle', 'Sadashivanagar / Palace Grounds', 13.0197, 77.584, 'Below Mekhri Circle underpass beside Palace Grounds gate', ARRAY['mekhri', 'palace grounds', 'ramana maharshi road', 'sadashivanagar']::text[], true, true, true, true, false, false),
  ('cantonment', 'Bengaluru Cantonment', 'Vasanth Nagar', 12.9937, 77.598, 'Opposite Cantonment Railway Station main porch', ARRAY['cantonment', 'bnc', 'vasanth nagar', 'miller road']::text[], false, true, true, true, false, true),
  ('shivajinagar', 'Shivajinagar Bus Station', 'Shivajinagar (CBD)', 12.9855, 77.6055, 'Shivajinagar TTMC bus bays near Russell Market', ARRAY['shivajinagar', 'russell market', 'commercial street', 'ttmc']::text[], true, true, true, true, false, true),
  ('majestic-bus', 'Majestic Bus Stand (KBS)', 'Majestic (CBD)', 12.9782, 77.5722, 'Kempegowda Bus Station (KBS) Platforms 1–24 opposite City Railway', ARRAY['majestic', 'kbs', 'kempegowda bus station', 'ksrtc', 'city railway', 'sbc']::text[], true, true, true, true, false, true),
  ('majestic-metro', 'Majestic Metro (Kempegowda)', 'Majestic (CBD)', 12.9757, 77.5728, 'Nadaprabhu Kempegowda Metro Station (Green / Purple Underground Hub)', ARRAY['majestic metro', 'kempegowda metro', 'nadaprabhu kempegowda', 'green purple interchange']::text[], true, true, true, true, true, true),
  ('cubbon-park-metro', 'Vidhana Soudha / Cubbon Park Metro', 'CBD / Raj Bhavan Rd', 12.9811, 77.5969, 'Cubbon Park Metro entrance near GPO & Vidhana Soudha', ARRAY['cubbon park', 'vidhana soudha', 'gpo', 'high court', 'brv ground']::text[], false, true, true, true, true, true),
  ('mg-road-metro', 'MG Road Metro', 'MG Road (CBD)', 12.9755, 77.6068, 'MG Road Metro entrance beside Boulevard & Anil Kumble Circle', ARRAY['mg road', 'mahatma gandhi road', 'brigade road', 'church street', 'anil kumble circle']::text[], true, true, true, true, true, true),
  ('indiranagar-metro', 'Indiranagar Metro', 'Indiranagar (East CBD)', 12.9786, 77.6388, 'Indiranagar Metro Station on CMH Rd near 100 Feet Rd junction', ARRAY['indiranagar', 'cmh road', '100 feet road', '100ft road']::text[], false, true, true, true, true, true)
ON CONFLICT (id) DO NOTHING;

-- ============================================================================
-- 2. public.routes (12 rows)
-- ============================================================================
INSERT INTO public.routes (id, code, name, mode, service_tier, headway_mins, is_bidirectional, color_hex)
VALUES
  ('bmtc-285m', '285-M', 'Rajanukunte - Majestic (KBS)', 'bus', 'ordinary', 15, true, '#2563EB'),
  ('bmtc-284', '284', 'Yelahanka Old Town - Majestic (KBS)', 'bus', 'ordinary', 12, true, '#2563EB'),
  ('bmtc-kia9', 'KIA-9', 'Airport Corridor - Majestic Vayu Vajra AC', 'bus', 'vayu_vajra', 18, true, '#0284C7'),
  ('bmtc-401k', '401-K', 'Yelahanka - Yeshwantpur TTMC', 'bus', 'ordinary', 15, true, '#2563EB'),
  ('bmtc-276', '276', 'Yelahanka New Town - Majestic via IISc', 'bus', 'ordinary', 15, true, '#2563EB'),
  ('bmtc-500d', '500-D', 'Hebbal - Tin Factory (ORR)', 'bus', 'ordinary', 10, true, '#2563EB'),
  ('bmtc-v500d', 'V-500D', 'Yelahanka New Town - Tin Factory Vajra AC', 'bus', 'vajra_ac', 14, true, '#0284C7'),
  ('bmtc-290e', '290-E', 'Yelahanka - Shivajinagar via Nagawara', 'bus', 'ordinary', 15, true, '#2563EB'),
  ('bmtc-282', '282', 'Hebbal - MG Road via Shivajinagar', 'bus', 'ordinary', 16, true, '#2563EB'),
  ('bmtc-315', '315', 'Majestic - Tin Factory via MG Road', 'bus', 'ordinary', 10, true, '#2563EB'),
  ('metro-green', 'GREEN-LINE', 'Namma Metro Green Line (Yeshwantpur - Majestic)', 'metro', 'metro_green', 5, true, '#16A34A'),
  ('metro-purple', 'PURPLE-LINE', 'Namma Metro Purple Line (Majestic - KR Puram)', 'metro', 'metro_purple', 5, true, '#7C3AED')
ON CONFLICT (id) DO NOTHING;

-- ============================================================================
-- 3. public.route_stops (65 rows)
-- ============================================================================
INSERT INTO public.route_stops (route_id, stop_id, stop_sequence, mins_from_start, distance_from_start_km)
VALUES
  ('bmtc-285m', 'rajanukunte', 1, 0, 0.00),
  ('bmtc-285m', 'svit-gate', 2, 4, 1.40),
  ('bmtc-285m', 'yelahanka-new-town', 3, 20, 9.80),
  ('bmtc-285m', 'yelahanka-old-town', 4, 25, 11.80),
  ('bmtc-285m', 'kogilu-cross', 5, 28, 12.70),
  ('bmtc-285m', 'jakkur', 6, 34, 15.80),
  ('bmtc-285m', 'gkvk', 7, 38, 17.50),
  ('bmtc-285m', 'hebbal', 8, 48, 22.10),
  ('bmtc-285m', 'mekhri-circle', 9, 54, 24.40),
  ('bmtc-285m', 'majestic-bus', 10, 68, 29.50),
  ('bmtc-284', 'yelahanka-old-town', 1, 0, 0.00),
  ('bmtc-284', 'kogilu-cross', 2, 4, 0.90),
  ('bmtc-284', 'jakkur', 3, 11, 4.00),
  ('bmtc-284', 'gkvk', 4, 16, 5.70),
  ('bmtc-284', 'hebbal', 5, 26, 10.30),
  ('bmtc-284', 'mekhri-circle', 6, 33, 12.60),
  ('bmtc-284', 'majestic-bus', 7, 48, 17.70),
  ('bmtc-kia9', 'kogilu-cross', 1, 0, 0.00),
  ('bmtc-kia9', 'jakkur', 2, 6, 3.10),
  ('bmtc-kia9', 'hebbal', 3, 18, 9.40),
  ('bmtc-kia9', 'mekhri-circle', 4, 25, 11.70),
  ('bmtc-kia9', 'majestic-bus', 5, 40, 16.80),
  ('bmtc-401k', 'yelahanka-old-town', 1, 0, 0.00),
  ('bmtc-401k', 'yelahanka-new-town', 2, 7, 2.00),
  ('bmtc-401k', 'bel-circle', 3, 24, 8.80),
  ('bmtc-401k', 'yeshwantpur-metro', 4, 38, 13.20),
  ('bmtc-276', 'yelahanka-new-town', 1, 0, 0.00),
  ('bmtc-276', 'bel-circle', 2, 18, 6.80),
  ('bmtc-276', 'yeshwantpur-metro', 3, 31, 11.20),
  ('bmtc-276', 'iisc-sadashivanagar', 4, 37, 13.10),
  ('bmtc-276', 'majestic-bus', 5, 52, 18.20),
  ('bmtc-500d', 'hebbal', 1, 0, 0.00),
  ('bmtc-500d', 'manyata-tech-park', 2, 8, 3.00),
  ('bmtc-500d', 'nagawara', 3, 13, 4.20),
  ('bmtc-500d', 'kalyan-nagar', 4, 21, 6.80),
  ('bmtc-500d', 'tin-factory', 5, 35, 11.20),
  ('bmtc-v500d', 'yelahanka-new-town', 1, 0, 0.00),
  ('bmtc-v500d', 'hebbal', 2, 16, 8.30),
  ('bmtc-v500d', 'manyata-tech-park', 3, 23, 11.30),
  ('bmtc-v500d', 'nagawara', 4, 28, 12.50),
  ('bmtc-v500d', 'kalyan-nagar', 5, 35, 15.10),
  ('bmtc-v500d', 'tin-factory', 6, 48, 19.50),
  ('bmtc-290e', 'yelahanka-old-town', 1, 0, 0.00),
  ('bmtc-290e', 'kogilu-cross', 2, 4, 0.90),
  ('bmtc-290e', 'nagawara', 3, 24, 9.20),
  ('bmtc-290e', 'cantonment', 4, 42, 14.80),
  ('bmtc-290e', 'shivajinagar', 5, 50, 16.40),
  ('bmtc-282', 'hebbal', 1, 0, 0.00),
  ('bmtc-282', 'mekhri-circle', 2, 8, 2.30),
  ('bmtc-282', 'cantonment', 3, 18, 5.60),
  ('bmtc-282', 'shivajinagar', 4, 24, 7.20),
  ('bmtc-282', 'mg-road-metro', 5, 32, 8.80),
  ('bmtc-315', 'majestic-bus', 1, 0, 0.00),
  ('bmtc-315', 'cubbon-park-metro', 2, 11, 3.00),
  ('bmtc-315', 'mg-road-metro', 3, 17, 4.40),
  ('bmtc-315', 'indiranagar-metro', 4, 29, 8.20),
  ('bmtc-315', 'tin-factory', 5, 42, 12.40),
  ('metro-green', 'yeshwantpur-metro', 1, 0, 0.00),
  ('metro-green', 'mantri-square-metro', 2, 8, 4.30),
  ('metro-green', 'majestic-metro', 3, 14, 6.40),
  ('metro-purple', 'majestic-metro', 1, 0, 0.00),
  ('metro-purple', 'cubbon-park-metro', 2, 6, 2.80),
  ('metro-purple', 'mg-road-metro', 3, 10, 4.10),
  ('metro-purple', 'indiranagar-metro', 4, 19, 7.80),
  ('metro-purple', 'kr-puram-metro', 5, 28, 12.60)
ON CONFLICT (route_id, stop_sequence) DO NOTHING;

-- ============================================================================
-- 4. public.hub_walks (2 rows)
-- ============================================================================
INSERT INTO public.hub_walks (from_stop_id, to_stop_id, distance_meters, walk_mins, guidance)
VALUES
  ('majestic-bus', 'majestic-metro', 400, 6, 'Take the underground subway from KBS Platform 1–4 directly into Kempegowda Metro concourse.'),
  ('tin-factory', 'kr-puram-metro', 950, 11, 'Use the KR Puram skywalk/footpath east from Tin Factory Flyover to KR Puram Metro entrance.')
ON CONFLICT (from_stop_id, to_stop_id) DO NOTHING;

COMMIT;
