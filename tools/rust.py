"""Generate ODbL map data from an OSM API 0.6 extract of bbox 7.712,48.258,7.732,48.274."""
import xml.etree.ElementTree as ET,math,json,sys
root=ET.parse(sys.argv[1]).getroot()
tags=lambda e:{t.get('k'):t.get('v') for t in e.findall('tag')}
nodes={e.get('id'):[round((float(e.get('lon'))-7.722)*74190,1),round((48.266-float(e.get('lat')))*111200,1)] for e in root.findall('node')}
ways={e.get('id'):[nodes[t.get('ref')] for t in e.findall('nd')] for e in root.findall('way')}
def center(ps):return [sum(p[i] for p in ps)/len(ps) for i in [0,1]]
boundary=ways['33076717']
def inside(x,z):
    return sum((b>z)!=(d>z) and x<(c-a)*(z-b)/(d-b)+a for (a,b),(c,d) in zip(boundary,boundary[1:]))%2
data=dict(boundary=boundary,buildings=[],paths=[],paving=[],water=[],tracks=[],trees=[],wood=[],parking=[],roads=[],rail=[])
rides={}
for e in root.findall('relation'):
    for m in e.findall('member'):
        if m.get('role')=='track':rides[m.get('ref')]=tags(e).get('name')
for e in root.findall('way'):
    k=e.get('id');p=ways[k];t=tags(e);name=t.get('name','')
    if len(p)<2:continue
    x,z=center(p)
    if name!='Voltron Nevera' and not inside(x,z) and not (-610<x<120 and -490<z<-300): continue
    closed=p[0]==p[-1] and len(p)>3
    if closed and 'building' in t and t['building'] not in ('no','roof','tent'):
        data['buildings'].append([k,name,p,t.get('height'),t.get('building:levels'),t.get('building')=='retail' or t.get('amenity') in ['cafe','restaurant','fast_food']])
    if closed and (t.get('natural')=='water' or t.get('amenity')=='fountain' or t.get('waterway')=='riverbank'):data['water'].append(p)
    if closed and (t.get('natural')=='wood' or t.get('landuse')=='forest'):data['wood'].append(p)
    if closed and t.get('amenity')=='parking':data['parking'].append(p)
    if t.get('roller_coaster') in ('track','water_track') or t.get('attraction')=='water_track' and k in rides:data['tracks'].append([rides.get(k) or name,p,t.get('layer','1')])
    if t.get('railway') in ('miniature','monorail','narrow_gauge') and t.get('tunnel')!='yes':data['rail'].append(p)
    h=t.get('highway')
    if h in ['pedestrian','footway','steps','path'] and t.get('access') not in ['private','no']:
        if closed and t.get('area')=='yes':data['paving'].append(p)
        else:
            width=t.get('width','')
            data['paths'].append([p,float(width) if width.replace('.','',1).isdigit() else 2 if t.get('footway')=='queue' else 6 if h=='pedestrian' else 3.8,t.get('bridge')=='yes',t.get('footway')=='queue'])
    elif h in ('residential','service','unclassified','tertiary','secondary','living_street'):data['roads'].append(p)
for e in root.findall('node'):
    p=nodes[e.get('id')]
    if tags(e).get('natural')=='tree' and inside(*p):data['trees'].append(p)
# Approximate the missing turntable link between the two Voltron mainline ways.
data['tracks'].append(['Voltron Nevera',[[-350.7,155.3],[-328.6,156.8]],'1'])
print({k:len(v) for k,v in data.items()})
data['source']='© OpenStreetMap contributors, ODbL 1.0, https://www.openstreetmap.org/copyright'
json.dump(data,open('src/assets/rust.json','w'),separators=(',',':'),ensure_ascii=False)
