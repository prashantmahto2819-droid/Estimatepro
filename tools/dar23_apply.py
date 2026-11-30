import json
o=json.load(open('/tmp/darchk/full.json')); P='/home/claude/estimatepro/cpwd23.json'; d=json.load(open(P)); A=d['an']
def okLines(x):
    okAmt=all(l[2] is None or abs(l[2]*l[5]-l[6])<=max(0.06,abs(l[6])*0.002) for l in x['L'])
    W=x['tot'][0] if x['tot'] else None; sumL=sum(l[6] for l in x['L'])
    return okAmt and (W is None or abs(sumL-W)<=max(0.6,W*0.0015))
same=[];diff=[];rescued=[];left=[]
def entry(x,old):
    L=[l[:] for l in x['L']]; have={l[0] for l in L}
    for l in (old or {}).get('L',[]):
        if l[2]==0 and str(l[0]).startswith('22') and l[0] not in have: L.append(l)
    e=dict(old or {}); e.update({'s':x['say'],'b':x['b'],'bu':(x['bu'] or '')[:200],'L':L,'A':x['A'],'chk':'pdf'}); return e
for c,a in A.items():
    if a.get('chk')=='pdf': continue
    x=o.get(c)
    if not x: left.append(c); continue
    if not x['ok']:
        if okLines(x) and x['say'] and x['calc']>0 and a.get('b'):
            bb=x['calc']/x['say']
            if abs(a['b']-bb)<=max(0.002*bb,0.0005) and abs(a['s']-x['say'])<0.051: x['b']=a['b']; x['ok']=True; rescued.append(c)
        if not x['ok']: left.append(c); continue
    k=lambda L:sorted((str(l[0]),round(l[5] or 0,3),round(l[2] or 0,2)) for l in L if (l[2] or 0)!=0)
    if k(a['L'])==k(x['L']) and abs((a.get('b') or 1)-x['b'])<1e-6: a['chk']='pdf'; same.append(c)
    else: A[c]=entry(x,a); diff.append(c)
json.dump(d,open(P,'w'),ensure_ascii=False,separators=(',',':'))
print('same',len(same),'corrected',len(diff),'rescued',len(rescued),'left',len(left),'verified',sum(1 for c in A if A[c].get('chk')=='pdf'),'of',len(A))
json.dump({'diff2':diff,'same2':same,'left':left},open('/tmp/darchk/final2.json','w'))
print(diff)
