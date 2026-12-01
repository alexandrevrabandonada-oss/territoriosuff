import sys, json, hashlib
from pathlib import Path
sys.path.insert(0,str(Path(__file__).resolve().parent.parent.parent/'sprint33-raw'/'python-deps'))
import shapefile
from shapely.geometry import shape, mapping
raw=Path(__file__).resolve().parent.parent.parent/'sprint33-raw'
source=json.loads((raw/'volta-redonda-bairros.json').read_text(encoding='utf-8'))
bycode={x['code']:x for x in source['neighborhoods']}
reader=shapefile.Reader(str(raw/'RJ_bairros_CD2022.shp'),encoding='utf-8')
features=[]
for item in reader.iterShapeRecords():
 record=item.record.as_dict()
 if record['CD_MUN']!='3306305': continue
 code=record['CD_BAIRRO']
 if code not in bycode or int(record['v0001'])!=bycode[code]['population']: raise ValueError('population mismatch: '+code)
 geometry=shape(item.shape.__geo_interface__)
 if not geometry.is_valid or geometry.is_empty or geometry.geom_type not in ('Polygon','MultiPolygon'): raise ValueError('invalid geometry: '+code)
 features.append({'type':'Feature','properties':{'code':code,'name':record['NM_BAIRRO'],'population':bycode[code]['population']},'geometry':mapping(geometry)})
if len(features)!=58 or {f['properties']['code'] for f in features}!=set(bycode): raise ValueError('unmatched codes')
features.sort(key=lambda f:f['properties']['name'])
out={'type':'FeatureCollection','features':features}
target=Path(__file__).resolve().parent.parent/'src/data/volta-redonda-bairros-2022.json'
target.write_text(json.dumps(out,ensure_ascii=False,separators=(',',':'))+'\n',encoding='utf-8')
print('features',len(features),'bytes',target.stat().st_size,'sha256',hashlib.sha256(target.read_bytes()).hexdigest())
