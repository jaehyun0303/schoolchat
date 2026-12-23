# 은하의 별빛 나비 레제 리깅: 뼈가 없는 GLB에 뼈, 가중치, 걷기·서 있기·날갯짓을 넣어요
# 쓰는 법: python3 tools/rig-galaxy.py 원본.glb public/pop/reze_galaxy.glb   (numpy, Pillow 필요)
import io, json, struct, sys
import numpy as np
from PIL import Image
src, dst = sys.argv[1:3]
b = open(src, 'rb').read(); n = struct.unpack('<I', b[12:16])[0]; g = json.loads(b[20:20 + n]); o = 28 + n
def acc(i):
    a = g['accessors'][i]; v = g['bufferViews'][a['bufferView']]; t = {5126: '<f4', 5123: '<u2', 5125: '<u4'}[a['componentType']]; c = {'SCALAR': 1, 'VEC2': 2, 'VEC3': 3}[a['type']]
    return np.frombuffer(b, t, a['count'] * c, o + v.get('byteOffset', 0) + a.get('byteOffset', 0)).reshape(-1, c)
pr = g['meshes'][0]['primitives'][0]; P, N, U, I = acc(pr['attributes']['POSITION']), acc(pr['attributes']['NORMAL']), acc(pr['attributes']['TEXCOORD_0']), acc(pr['indices']).reshape(-1, 3)
# 이어진 조각끼리 묶기 (큰 것부터 0, 1, 2 …)
_, w = np.unique(np.round(P, 5), axis=0, return_inverse=True); w = w.ravel(); par = list(range(w.max() + 1))
def f(x):
    while par[x] != x: par[x] = par[par[x]]; x = par[x]
    return x
for t in w[I]:
    for q in t[1:]: par[f(q)] = f(t[0])
r = np.array([f(x) for x in w]); ids = sorted(set(r), key=lambda c: -(r == c).sum()); C = np.array([ids.index(x) for x in r])
M = 'mixamorig:'
B = [('Hips', None, (0, .40, .005)), ('Spine', 'Hips', (0, .45, 0)), ('Spine1', 'Spine', (0, .505, 0)), ('Spine2', 'Spine1', (0, .565, 0)), ('Neck', 'Spine2', (0, .645, -.01)), ('Head', 'Neck', (0, .69, 0)), ('HeadTop_End', 'Head', (0, 1, 0)),
     ('RightArm', 'Spine2', (-.095, .605, -.01)), ('RightForeArm', 'RightArm', (-.165, .515, .035)), ('RightHand', 'RightForeArm', (-.215, .605, .125)),
     ('LeftArm', 'Spine2', (.085, .60, -.025)), ('LeftForeArm', 'LeftArm', (.155, .49, -.042)), ('LeftHand', 'LeftForeArm', (.205, .40, -.035)),
     ('RightUpLeg', 'Hips', (-.06, .36, .01)), ('RightLeg', 'RightUpLeg', (-.078, .225, .022)), ('RightFoot', 'RightLeg', (-.075, .055, .015)),
     ('LeftUpLeg', 'Hips', (.045, .36, .01)), ('LeftLeg', 'LeftUpLeg', (.07, .235, .015)), ('LeftFoot', 'LeftLeg', (.095, .055, -.015)),
     ('Skirt', 'Hips', (0, .42, -.02)), ('WingR', 'Spine2', (-.035, .53, -.10)), ('WingL', 'Spine2', (.03, .53, -.10))]
J = {x[0]: i for i, x in enumerate(B)}; pos = np.array([x[2] for x in B], float); W = np.zeros((len(P), len(B)))
S = lambda a, c, v: (lambda q: q * q * (3 - 2 * q))(np.clip((v - a) / (c - a), 0, 1))
def put(cs, name): W[np.isin(C, cs), J[name]] = 1
put([1, 12, 13, 14, 30, 36, 37, 44, 45], 'Head'); put([2, 3, 21, 22, 24, 33, 34, 38, 39, 40], 'RightHand'); put([4], 'LeftHand'); put([9, 41, 46], 'RightArm'); put([11, 42, 43], 'LeftArm'); put([10, 19, 25, 27, 35], 'Spine2'); put([20], 'Spine1'); put([15], 'WingR'); put([17], 'WingL')
for c, a, h in ((8, 'RightForeArm', 'RightArm'), (7, 'LeftForeArm', 'LeftArm')): # 소매: 팔꿈치에서 섞기
    m = C == c; e, k, u = pos[J[a]], pos[J[a.replace('ForeArm', 'Hand')]], pos[J[h]]; d = (k - e) / np.linalg.norm(k - e) - (u - e) / np.linalg.norm(u - e); q = S(-.035, .035, (P[m] - e) @ (d / np.linalg.norm(d))); W[m, J[a]] = q; W[m, J[h]] = 1 - q
for leg, boot, s in ((18, [6, 23, 29, 31], 'Right'), (16, [5, 26, 28, 32], 'Left')):
    m = C == leg; q = S(pos[J[s + 'Leg']][1] + .04, pos[J[s + 'Leg']][1] - .04, P[m, 1]); W[m, J[s + 'Leg']] = q; W[m, J[s + 'UpLeg']] = 1 - q
    m = np.isin(C, boot); q = S(.085, .035, P[m, 1]); q[C[m] != boot[0]] = 0; W[m, J[s + 'Foot']] = q; W[m, J[s + 'Leg']] = 1 - q
m = C == 0; x, y, z = P[m].T; t = np.zeros((m.sum(), len(B))) # 몸통과 치마
s0, s1, s2, nk = S(.42, .47, y), S(.47, .53, y), S(.53, .59, y), S(.635, .665, y); t[:, J['Hips']] = 1 - s0; t[:, J['Spine']] = s0 * (1 - s1); t[:, J['Spine1']] = s1 * (1 - s2); t[:, J['Spine2']] = s2 * (1 - nk); t[:, J['Neck']] = nk
for sd, nm in ((-1, 'RightArm'), (1, 'LeftArm')): a = S(.07, .105, x * sd) * S(.50, .53, y); t *= (1 - a)[:, None]; t[:, J[nm]] += a
k = S(.41, .22, y); L = S(-.04, .04, x); t *= (1 - k * .85)[:, None]; t[:, J['Skirt']] += k * .55; t[:, J['LeftUpLeg']] += k * .3 * L; t[:, J['RightUpLeg']] += k * .3 * (1 - L); W[m] = t
miss = W.sum(1) < .5
if miss.any(): print('못 붙인 조각', sorted(set(C[miss]))); sys.exit(1)
o4 = np.argsort(-W, axis=1)[:, :4]; w4 = np.take_along_axis(W, o4, 1); w4 /= w4.sum(1, keepdims=True); o4[w4 == 0] = 0
# 동작: 뼈가 전부 안 돌아간 채로 시작해서, 적은 각도가 그대로 모델 기준 각도예요
def quat(rx, ry, rz):
    a, c, d = np.array([rx, ry, rz]) / 2; ca, sa, cb, sb, cc, sc = np.cos(a), np.sin(a), np.cos(c), np.sin(c), np.cos(d), np.sin(d)
    return [sa * cb * cc + ca * sb * sc, ca * sb * cc - sa * cb * sc, ca * cb * sc + sa * sb * cc, ca * cb * cc - sa * sb * sc]
sn, cs = np.sin, np.cos; bend = lambda t: max(0, sn(t))
idle = (2.8, {'Spine1': lambda t: (.02 + sn(t) * .02, 0, 0), 'Head': lambda t: (sn(t - .7) * .025, sn(t) * .05, 0), 'RightForeArm': lambda t: (sn(t) * -.05, 0, 0), 'LeftArm': lambda t: (0, 0, sn(t) * .04), 'Skirt': lambda t: (sn(t) * .03, 0, sn(t + 1) * .02),
              'WingR': lambda t: (0, -.12 - sn(t * 2) * .2, 0), 'WingL': lambda t: (0, .12 + sn(t * 2) * .2, 0)}, lambda t: (0, sn(t) * .003, 0))
run = (.64, {'Hips': lambda t: (.06, sn(t) * .1, 0), 'Spine1': lambda t: (.1, -sn(t) * .16, 0), 'Head': lambda t: (-.1, sn(t) * .05, 0), 'RightUpLeg': lambda t: (-.12 - sn(t) * .75, 0, 0), 'LeftUpLeg': lambda t: (-.12 + sn(t) * .75, 0, 0), 'RightLeg': lambda t: (.2 + bend(-t + 2.6) * .95, 0, 0), 'LeftLeg': lambda t: (.2 + bend(-t + 2.6 + np.pi) * .95, 0, 0),
             'RightFoot': lambda t: (-.05 + sn(t) * .2, 0, 0), 'LeftFoot': lambda t: (-.05 - sn(t) * .2, 0, 0), 'LeftArm': lambda t: (-sn(t) * .75, 0, .12), 'LeftForeArm': lambda t: (-.45, 0, 0), 'RightArm': lambda t: (sn(t) * .22, 0, 0), 'Skirt': lambda t: (.24 + sn(t * 2) * .07, 0, sn(t) * .05),
             'WingR': lambda t: (.1, -.3 - sn(t * 2) * .42, 0), 'WingL': lambda t: (.1, .3 + sn(t * 2) * .42, 0)}, lambda t: (0, abs(cs(t)) * .022 - .006, 0))
bin_, views, accs = bytearray(), [], []
def add(a, ct, ty, mm=False, target=None):
    a = np.ascontiguousarray(a); raw = a.tobytes(); bin_.extend(b'\0' * (-len(bin_) % 4)); views.append({'buffer': 0, 'byteOffset': len(bin_), 'byteLength': len(raw), **({'target': target} if target else {})}); bin_.extend(raw); q = {'bufferView': len(views) - 1, 'componentType': ct, 'count': len(a), 'type': ty}
    if mm: q['min'] = np.atleast_1d(a.min(0)).tolist(); q['max'] = np.atleast_1d(a.max(0)).tolist()
    accs.append(q); return len(accs) - 1
at = {'POSITION': add(P.astype('<f4'), 5126, 'VEC3', True, 34962), 'NORMAL': add(N.astype('<f4'), 5126, 'VEC3', False, 34962), 'TEXCOORD_0': add(U.astype('<f4'), 5126, 'VEC2', False, 34962), 'JOINTS_0': add(o4.astype('<u1'), 5121, 'VEC4', False, 34962), 'WEIGHTS_0': add(w4.astype('<f4'), 5126, 'VEC4', False, 34962)}
ix = add(I.reshape(-1).astype('<u2'), 5123, 'SCALAR', False, 34963); ib = np.tile(np.eye(4), (len(B), 1, 1)); ib[:, 3, :3] = -pos; ibm = add(ib.reshape(-1, 16).astype('<f4'), 5126, 'MAT4')
nodes = [{'name': M + nm if not nm.startswith(('Skirt', 'Wing')) else nm, 'translation': (pos[i] - (pos[J[p]] if p else 0)).tolist()} for i, (nm, p, _) in enumerate(B)]
for i, (nm, p, _) in enumerate(B):
    if p: nodes[J[p]].setdefault('children', []).append(i)
an = []
for name, (T, rot, mv) in (('run', run), ('idle', idle)):
    K = 24; ts = np.linspace(0, T, K + 1); ti = add(ts.astype('<f4'), 5126, 'SCALAR', True); ch, sm = [], []
    for nm, fn in [*rot.items(), (None, mv)]:
        v = np.array([(quat(*fn(q)) if nm else pos[0] + np.array(fn(q))) for q in np.linspace(0, 2 * np.pi, K + 1)]); sm.append({'input': ti, 'output': add(v.astype('<f4'), 5126, 'VEC4' if nm else 'VEC3'), 'interpolation': 'LINEAR'}); ch.append({'sampler': len(sm) - 1, 'target': {'node': J[nm] if nm else 0, 'path': 'rotation' if nm else 'translation'}})
    an.append({'name': name, 'channels': ch, 'samplers': sm})
iv = g['bufferViews'][g['images'][0]['bufferView']]; im = Image.open(io.BytesIO(b[o + iv.get('byteOffset', 0):o + iv.get('byteOffset', 0) + iv['byteLength']])).convert('RGB'); print('그림', im.size); out = io.BytesIO(); im.resize((1024, 1024), Image.LANCZOS).save(out, 'JPEG', quality=88); raw = out.getvalue()
bin_.extend(b'\0' * (-len(bin_) % 4)); views.append({'buffer': 0, 'byteOffset': len(bin_), 'byteLength': len(raw)}); bin_.extend(raw); bin_.extend(b'\0' * (-len(bin_) % 4)); nodes.append({'name': 'body', 'mesh': 0, 'skin': 0})
G = {'asset': {'version': '2.0', 'generator': 'rig-galaxy.py', 'extras': g['asset'].get('extras')}, 'scene': 0, 'scenes': [{'nodes': [0, len(nodes) - 1]}], 'nodes': nodes, 'meshes': [{'name': 'body', 'primitives': [{'attributes': at, 'indices': ix, 'material': 0}]}], 'skins': [{'joints': list(range(len(B))), 'inverseBindMatrices': ibm, 'skeleton': 0}], 'animations': an, 'materials': [{'pbrMetallicRoughness': {'baseColorTexture': {'index': 0}, 'metallicFactor': 0}, 'doubleSided': True}], 'textures': [{'source': 0}], 'images': [{'mimeType': 'image/jpeg', 'bufferView': len(views) - 1}], 'accessors': accs, 'bufferViews': views, 'buffers': [{'byteLength': len(bin_)}]}
js = json.dumps(G, separators=(',', ':')).encode(); js += b' ' * (-len(js) % 4)
open(dst, 'wb').write(struct.pack('<III', 0x46546C67, 2, 28 + len(js) + len(bin_)) + struct.pack('<II', len(js), 0x4E4F534A) + js + struct.pack('<II', len(bin_), 0x004E4942) + bytes(bin_)); print('완성', len(js) + len(bin_) + 28)
