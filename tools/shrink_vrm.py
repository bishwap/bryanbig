#!/usr/bin/env python3
"""Shrink a VRM0 file for the web: downscale textures to WebP, drop maps the unlit fallback never uses, drop morph targets."""
import io, json, struct, sys
from PIL import Image

src, dst = sys.argv[1], sys.argv[2]
d = open(src, 'rb').read()
jl = struct.unpack('<I', d[12:16])[0]
j = json.loads(d[20:20 + jl])
bo = 20 + jl + 8
bin_ = d[bo:bo + struct.unpack('<I', d[20 + jl:24 + jl])[0]]
views = j['bufferViews']
data = [bin_[v.get('byteOffset', 0):v.get('byteOffset', 0) + v['byteLength']] for v in views]

used = set()
for m in j['materials']:
    t = m.get('pbrMetallicRoughness', {}).get('baseColorTexture')
    if t is not None: used.add(j['textures'][t['index']]['source'])
for i, im in enumerate(j['images']):
    img = Image.open(io.BytesIO(data[im['bufferView']]))
    if i not in used: img = Image.new('RGBA', (1, 1), (255, 255, 255, 255))
    else:
        cap = 1024 if any(k in im.get('name', '') for k in ('Body', 'Tops', 'Face_00')) else 512
        if max(img.size) > cap: img = img.resize((cap * img.width // max(img.size), cap * img.height // max(img.size)), Image.LANCZOS)
    b = io.BytesIO(); img.save(b, 'WEBP', quality=82, method=6)
    data[im['bufferView']] = b.getvalue(); im['mimeType'] = 'image/webp'

# drop morph targets (not animated in game)
dead = set()
for me in j['meshes']:
    for p in me['primitives']:
        for t in p.pop('targets', []): dead.update(t.values())
        p.pop('extras', None)
    me.pop('weights', None); me.pop('extras', None)
live = set()
for me in j['meshes']:
    for p in me['primitives']:
        live.update(p['attributes'].values()); live.add(p['indices'])
for s in j.get('skins', []): live.add(s['inverseBindMatrices'])
deadviews = {j['accessors'][a]['bufferView'] for a in dead - live if 'bufferView' in j['accessors'][a]}
liveviews = {j['accessors'][a]['bufferView'] for a in live if 'bufferView' in j['accessors'][a]}
for v in deadviews - liveviews: data[v] = b''
j['extensions']['VRM'].pop('blendShapeMaster', None)
j['extensions']['VRM']['blendShapeMaster'] = {'blendShapeGroups': []}

out = bytearray()
for v, b in zip(views, data):
    while len(out) % 4: out.append(0)
    v['byteOffset'] = len(out); v['byteLength'] = len(b); out += b
while len(out) % 4: out.append(0)
j['buffers'][0]['byteLength'] = len(out)
js = json.dumps(j, separators=(',', ':')).encode()
js += b' ' * (-len(js) % 4)
open(dst, 'wb').write(b'glTF' + struct.pack('<II', 2, 28 + len(js) + len(out)) + struct.pack('<I', len(js)) + b'JSON' + js + struct.pack('<I', len(out)) + b'BIN\0' + bytes(out))
print(dst, (28 + len(js) + len(out)) >> 10, 'KB')
