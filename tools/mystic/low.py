import sys;sys.path.insert(0,sys.argv[1]+'/py')
import numpy as np, fast_simplification as fs, xatlas, trimesh
z=np.load('mid.npz')
for ag in (7,10,12):
    v,f=fs.simplify(z['V'].astype(np.float32),z['F'].astype(np.int32),target_count=22000,agg=ag); print(ag,len(v),len(f))
    if len(f)<23500: break
m=trimesh.Trimesh(v,f,process=False); print('area',m.area)
at=xatlas.Atlas(); at.add_mesh(v,f.astype(np.uint32)); c=xatlas.ChartOptions(); c.max_cost=4; o=xatlas.PackOptions(); o.resolution=1024;o.padding=3;o.bilinear=True; at.generate(chart_options=c,pack_options=o); mp,ix,uv=at[0]; print('uv',len(mp),at.width,at.height,at.utilization,at.chart_count)
np.savez('low.npz',v=v,f=f,mp=mp,ix=ix,uv=uv); m.export('low.glb')
