# Overpass'a erişilemediğinde: aynı OSM verisini ve Microsoft bina tabanlarını Overture Maps'in herkese açık S3 kopyasından indirir.
#   pip install pyarrow shapely && python tools/fetch-overture.py && node tools/overture.mjs && node tools/fetch.mjs dem
import json, os, pathlib, urllib.parse
import pyarrow.compute as pc, pyarrow.dataset as ds, pyarrow.fs as fs, shapely.geometry, shapely.wkb

RELEASE = '2026-12-16.0'
W, S, E, N = 41.79, 41.13, 42.53, 41.385  # config.mjs BBOX ile aynı
OUT = pathlib.Path(__file__).resolve().parent.parent / 'data-src' / 'overture'
OUT.mkdir(parents=True, exist_ok=True)

opts = {'anonymous': True, 'region': 'us-west-2', 'request_timeout': 60, 'connect_timeout': 30}
if os.environ.get('HTTPS_PROXY'):
    p = urllib.parse.urlparse(os.environ['HTTPS_PROXY'])
    opts['proxy_options'] = {'scheme': p.scheme, 'host': p.hostname, 'port': p.port}
if os.environ.get('SSL_CERT_FILE'):
    opts['tls_ca_file_path'] = os.environ['SSL_CERT_FILE']
s3 = fs.S3FileSystem(**opts)

THEMES = [('transportation', 'segment'), ('divisions', 'division'), ('base', 'water'), ('base', 'land_use'), ('base', 'infrastructure'), ('buildings', 'building')]
for theme, kind in THEMES:
    data = ds.dataset(f'overturemaps-us-west-2/release/{RELEASE}/theme={theme}/type={kind}/', filesystem=s3, format='parquet')
    box = (pc.field('bbox', 'xmin') < E) & (pc.field('bbox', 'xmax') > W) & (pc.field('bbox', 'ymin') < N) & (pc.field('bbox', 'ymax') > S)
    want = ['id', 'geometry', 'names', 'class', 'subtype', 'road_surface', 'road_flags', 'sources', 'num_floors']
    table = data.to_table(filter=box, columns=[c for c in want if c in data.schema.names])
    with open(OUT / f'{kind}.jsonl', 'w', encoding='utf-8') as f:
        for row in table.to_pylist():
            row['geometry'] = shapely.geometry.mapping(shapely.wkb.loads(row['geometry']))
            f.write(json.dumps(row, default=str, ensure_ascii=False) + '\n')
    print(kind, table.num_rows, flush=True)
