"""Writes meshes into one compact binary the game reads directly: 16-bit positions and UVs, 8-bit normals and colours."""
import json, numpy as np
class Pack:
    def __init__(s): s.buf = bytearray(); s.meta = {}
    def _put(s, a):
        while len(s.buf) % 4: s.buf += b'\0'
        o = len(s.buf); s.buf += a.tobytes(); return o
    def add(s, name, pos, nor, uv, col, idx, uvmax=None, **extra):
        pos = np.asarray(pos, np.float32); lo, hi = pos.min(0), pos.max(0); ext = np.maximum(hi - lo, 1e-6); idx = np.asarray(idx).ravel(); uv = np.asarray(uv, np.float32)
        ulo, uext = uv.min(0), np.maximum(uv.max(0) - uv.min(0), 1e-6); n = len(pos)
        p4 = np.zeros((n, 4), np.uint16); p4[:, :3] = np.round((pos - lo) / ext * 65535); n4 = np.zeros((n, 4), np.int8); n4[:, :3] = np.round(np.clip(nor, -1, 1) * 127)
        c4 = np.round(np.clip(np.asarray(col, np.float32), 0, 1) * 255).astype(np.uint8); c4 = c4 if c4.shape[1] == 4 else np.hstack([c4, np.full((n, 1), 255, np.uint8)])
        s.meta[name] = dict(n=n, i=len(idx), lo=lo.tolist(), ext=ext.tolist(), ulo=ulo.tolist(), uext=uext.tolist(), p=s._put(p4), nr=s._put(n4), uv=s._put(np.round((uv - ulo) / uext * 65535).astype(np.uint16)), c=s._put(c4), ix=s._put(idx.astype(np.uint16 if n < 65536 else np.uint32)), **extra)
    def save(s, path):
        open(path + '.bin', 'wb').write(s.buf); json.dump(s.meta, open(path + '.json', 'w'), separators=(',', ':')); print(path, len(s.meta), 'meshes', len(s.buf) // 1024, 'KB')
