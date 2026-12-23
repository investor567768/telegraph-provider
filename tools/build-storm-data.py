# Builds lib/nsw-grid.json from the three Geoscience Australia downloads (Electricity_Infrastructure, 2026, CC BY 4.0).
# Usage: python3 tools/build-storm-data.py <folder with substations-nsw.json, powerstations-nsw.json, powerlines-nsw.json>
import json, sys, os
src = sys.argv[1]
rd = lambda n: json.load(open(os.path.join(src, n), encoding='utf-8'))['features']
r5 = lambda c: [round(c[0], 5), round(c[1], 5)]
# Corrections to the source, each one stated in the answer's notes. key: (name, fuel in source)
CLOSED = {'Liddell': 'closed 28 April 2023', 'Wallerawang C': 'closed 2014', 'Liddell Solar Thermal': 'left out with the closed Liddell site'}
NOT_STATIONS = {'Tomago Aluminium Smelter', 'Capral (Aluminium Smelter)'}
FUEL = {'Crudine Ridge Wind Farm': 'Wind', 'White Rock Solar Farm': 'Solar'}
stations = []
for f in rd('powerstations-nsw.json'):
    p = f['properties']; n = p['feature_name'].strip()
    if p['status'] != 'Operational' or n in CLOSED or n in NOT_STATIONS: continue
    stations.append([p['objectid'], ' '.join(n.split()), FUEL.get(n, p['primary_fuel_type']), p['generation_capacity_mw'], p['state'], *r5(f['geometry']['coordinates'])])
subs = [[p['objectid'], p['feature_name'].strip(), p['voltage_kv'], p['locality'] or '', p['state'], *r5(f['geometry']['coordinates'])]
        for f in rd('substations-nsw.json') for p in [f['properties']] if p['status'] == 'Operational']
lines = [[p['objectid'], p['feature_name'].strip(), p['capacity_kv'], p['feature_subtype'], p['state'], [[round(x, 4), round(y, 4)] for x, y in f['geometry']['coordinates']]]
         for f in rd('powerlines-nsw.json') for p in [f['properties']] if p['status'] == 'Operational']
json.dump({'source': 'Geoscience Australia, Electricity Infrastructure (2026), CC BY 4.0; many names and voltages from OpenStreetMap contributors',
  'source_url': 'https://services.ga.gov.au/gis/rest/services/Electricity_Infrastructure/MapServer',
  'stations': stations, 'substations': subs, 'lines': lines}, open('lib/nsw-grid.json', 'w', encoding='utf-8'), ensure_ascii=False, separators=(',', ':'))
print(len(stations), len(subs), len(lines))
