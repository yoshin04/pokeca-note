"""Small, local-only cache from primary PokeAPI repositories. No full sprite clone."""
import csv,io,json,pathlib,urllib.request,hashlib
root=pathlib.Path(__file__).resolve().parents[1]/'.local-cache'/'pokemon'
root.mkdir(parents=True,exist_ok=True)
(root/'sprites').mkdir(exist_ok=True)
def get(url):
 req=urllib.request.Request(url,headers={'User-Agent':'pokeca-note-local-demo'})
 return urllib.request.urlopen(req,timeout=20).read()
def revision(repo):return json.loads(get('https://api.github.com/repos/'+repo+'/commits/master'))['sha']
manifest_path=root/'manifest.json'
if manifest_path.exists():manifest=json.loads(manifest_path.read_text())
else:manifest={'spritesRevision': 'd7b009d97244ac1454f6ef44ed808ad5b9f8edab', 'dataRevision': '8ad646541e6b13fd4a51734ea7444bfd4da224be'}
base='https://raw.githubusercontent.com/PokeAPI/pokeapi/'+manifest['dataRevision']+'/data/v2/csv/'
if not (root/'catalog.json').exists():
 rows=list(csv.DictReader(io.StringIO(get(base+'pokemon_species_names.csv').decode())))
 names={}
 for row in rows:
  if row['local_language_id'] in ('1','9'):
   item=names.setdefault(int(row['pokemon_species_id']),{})
   item['name' if row['local_language_id']=='1' else 'english']=row['name']
 catalog=[{'id':id,**value} for id,value in sorted(names.items()) if value.get('name')]
 (root/'catalog.json').write_text(json.dumps(catalog,ensure_ascii=False),encoding='utf-8')
for id in [887,1021,257,477,6,25,282,1000,249,658,133,197]:
 path=root/'sprites'/f'{id}.png'
 if path.exists():continue
 data=get(f"https://raw.githubusercontent.com/PokeAPI/sprites/{manifest['spritesRevision']}/sprites/pokemon/{id}.png")
 if not data.startswith(b'\x89PNG\r\n\x1a\n') or len(data)>262144:raise ValueError('invalid PNG')
 path.write_bytes(data)
manifest['source']='https://github.com/PokeAPI/sprites'
manifest['copyright']='Image contents: The Pokémon Company; repository CC0 does not guarantee third-party rights.'
manifest['cachedFiles']=[{'file':p.name,'sha256':hashlib.sha256(p.read_bytes()).hexdigest(),'bytes':p.stat().st_size} for p in sorted((root/'sprites').glob('*.png'))]
manifest_path.write_text(json.dumps(manifest,ensure_ascii=False,indent=2),encoding='utf-8')
(root/'SPRITES-LICENCE.txt').write_bytes(get(f"https://raw.githubusercontent.com/PokeAPI/sprites/{manifest['spritesRevision']}/LICENCE.txt"))
print('Local catalog:',len(json.loads((root/'catalog.json').read_text())),'species; PNG cache:',sum(v['bytes'] for v in manifest['cachedFiles']),'bytes;',len(manifest['cachedFiles']),'files')
print('Pinned sprites revision:',manifest['spritesRevision'])
