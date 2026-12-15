# 국세청 「2026 건물 기준시가 계산방법 해설」 PDF의 연도별 표(2009~2025)를 JSON으로 옮기는 스크립트.
# 사용: pdftotext -layout 책자.pdf bk.txt 로 만든 뒤, 연도별로 /tmp/yrs/YYYY.txt 로 나눠 두고 실행한다(README 참고).
import re, json, sys
def sec(t, a, b):
    i=t.find(a); j=t.find(b, i+1)
    return t[i:j] if i>=0 else ''
NOISE=re.compile(r'^\s*(-\s*\d+\s*-|번호.*지수.*|구\s*분.*|)\s*$')
def joinwrap(a,b):
    a=a.rstrip(); b=b.strip()
    if not a: return b
    if not b: return a
    last=a.split(',')[-1].strip()
    if a.endswith(',') or last.endswith('조') or last.endswith('건물') or last.endswith(')'): return a+' '+b
    return a+b
def structures(t):
    s=sec(t,'3. 구조지수','4. 용도지수').split('\n')[1:]
    ents=[]; pend=[]
    def flush_to_prev(lines):
        for x in lines: ents[-1]['label']=joinwrap(ents[-1]['label'],x)
    for l in s:
        if NOISE.match(l) or ('번호' in l): continue
        m=re.match(r'^\s*(\d{1,2})\s{2,}(.*?)\s*(\d{2,3})?\s*$', l) or re.match(r'^\s*(\d{1,2})\s*$', l)
        if m and int(m.group(1))<=20:
            no=int(m.group(1)); lab=((m.group(2) if m.lastindex and m.lastindex>=2 else '') or '').strip(); idx=m.group(3) if m.lastindex and m.lastindex>=3 else None
            if not lab:
                if ents and ents[-1]['open'] and len(pend)>=2:
                    flush_to_prev(pend[:1]); pend=pend[1:]
                lab2=''
                for x in pend: lab2=joinwrap(lab2,x)
                ents.append({'no':no,'label':lab2,'index':idx,'open':True}); pend=[]
            else:
                if pend and ents: flush_to_prev(pend)
                pend=[]
                ents.append({'no':no,'label':lab,'index':idx,'open':False})
        else:
            l=l.strip()
            m2=re.match(r'^(.*?)\s+(\d{2,3})$', l)
            if m2 and ents and ents[-1]['index'] is None:
                ents[-1]['index']=m2.group(2); l=m2.group(1)
            pend.append(l)
    if pend and ents: flush_to_prev(pend)
    for e in ents:
        e['label']=re.sub(r'\s+',' ',e['label']).strip(); e['index']=int(e['index']) if e['index'] else None; e.pop('open')
    return ents
def uses(t):
    s=sec(t,'4. 용도지수','5. 위치지수')
    out={}
    for l in s.split('\n'):
        m=re.search(r'(?:^|\s)(\d{1,2})\s*(?:∘|\s)\s*(.+?)\s+(\d{2,3})\s*$', l)
        if m:
            no=int(m.group(1)); 
            if 1<=no<=70 and no not in out: out[no]={'no':no,'first':m.group(2).strip()[:40],'index':int(m.group(3))}
    return [out[k] for k in sorted(out)]
def bands(t):
    s=sec(t,'5. 위치지수','6. 경과연수')
    s=re.sub(r'\s*~\s*','~',s)
    res=[]
    for m in re.finditer(r'(?<![\d,])(\d{1,2})\s+(?:([\d,]+)원\s*이상~\s*)?([\d,]+)원\s*(미만|이상)\s+(\d{2,3})(?![\d,])', s):
        no=int(m.group(1)); lo=m.group(2); x=int(m.group(3).replace(',','')); kind=m.group(4); idx=int(m.group(5))
        if kind=='미만': res.append({'no':no,'lo':int(lo.replace(',','')) if lo else 0,'hi':x,'index':idx})
        else: res.append({'no':no,'lo':x,'hi':None,'index':idx})
    return sorted(res,key=lambda r:r['no'])
def base(t):
    m=re.search(r'㎡당\s*([\d,]+)원으로', t); return int(m.group(1).replace(',',''))

def resid_params(t):
    s=sec(t,'가. 대상건물별 내용연수','나. 건물 신축연도별')
    life=[int(x) for x in re.findall(r'(\d{2})\s*년', s)][:4]
    R=[int(x)/100 for x in re.findall(r'(\d{2})\s*%', s)][:4]
    # membership: text after 'Ⅰ그룹' lines up to next group label
    lines=[l for l in s.split('\n') if l.strip()]
    start=[i for i,l in enumerate(lines) if re.match(r'^\s*Ⅰ그룹',l) and '내용' not in l and '적용' not in l]
    body=lines[start[-1]-2 if start else 0:]
    groups={}; cur=[]; text=''
    # collect text by group label positions; label line may have text or be alone with text above/below
    joined=[]
    for l in body:
        if re.search(r'-\s*\d+\s*-',l): continue
        joined.append(l)
    txt='\n'.join(joined)
    # split by group markers
    parts=re.split(r'\n?\s*(Ⅰ그룹|Ⅱ그룹|Ⅲ그룹|Ⅳ그룹)\s*', '\n'+txt)
    return life,R,parts
def resid_table(t, which):
    a='ⅰ-' if which=='t' else 'ⅱ-'; b='ⅱ-' if which=='t' else '▫ 리모델링'
    s=sec(t,a,b)
    tab={0:{},1:{},2:{},3:{}}
    for l in s.split('\n'):
        cells=re.findall(r'(\d{4})(이하)?\s+(\d\.\d+)', l)
        for k,(yr,le,v) in enumerate(cells):
            tab[k][(int(yr),bool(le))]=float(v)
    return tab
exec('\n'.join(open('/tmp/stdwork/parse.py').read().split("print(json.dumps(")[1].split('\n')[1:]))
def norm(s):
    s=re.sub(r'[\s･·․ㆍ]','',s); s=s.replace('블럭','블록').replace('프리케스트','프리캐스트').replace('P.C조','프리캐스트콘크리트조')
    s=s.replace('철골･철골철근콘크리트조','철골(철골철근)콘크리트조').replace('철골철골철근콘크리트조','철골(철골철근)콘크리트조')
    return s
def membership(t):
    s=sec(t,'가. 대상건물별 내용연수','나. 건물 신축연도별')
    s='\n'.join(l for l in s.split('\n') if not re.search(r'-\s*\d+\s*-',l))
    s=s[s.find('\n',s.rfind('정액법'))+1:]
    s=re.sub(r'^.*연\s*상\s*각\s*률.*$','',s,flags=re.M)
    lines=[l for l in s.split('\n') if l.strip()]
    out={}
    for i,l in enumerate(lines):
        m=re.match(r'^\s*(Ⅰ|Ⅱ|Ⅲ|Ⅳ)그룹\s*(.*)$',l)
        if m:
            rest=m.group(2).strip()
            a1=lines[i-1].strip(); a2=(lines[i+1].strip() if i+1<len(lines) else '')
            last=re.split(r'[･,]',a1)[-1].strip()
            sep='' if a1.endswith('･') or a1.endswith(',') else ('･' if (last.endswith('조') or last.endswith('건물')) else '')
            txt=rest if rest else a1+sep+a2
            txt=re.sub(r'의\s*모든\s*건물.*','',txt)
            out[m.group(1)]=[norm(x) for x in re.split(r'[･,]',txt) if x.strip()]
    return out
def materials(t):
    mem=membership(t); out=[]; unres=[]
    for row in structures(t):
        lab=row['label'].replace('철골･철골철근 콘크리트조','철골(철골철근)콘크리트조')
        if '조립식' in lab and '철골조 중' in lab:
            # '철골조 중 조립식패널(...)' 와 '조립식패널조'가 한 줄에 있을 수 있음
            names=[x.strip() for x in re.split(r',(?![^()]*\))',lab)]
        else:
            names=[x.strip() for x in re.split(r'[,･](?![^()]*\))',lab)]
        for n in names:
            if not n: continue
            key=norm(n); g=None; note=None
            if key.startswith('철골조중조립식'):
                key2='철골조'; note='EPS'
            else: key2=key
            for gg,lst in mem.items():
                if key2 in lst: g=gg
            if g is None: unres.append((row['no'],n))
            out.append({'row':row['no'],'name':n,'index':row['index'],'group':g,'note':note})
    return out,unres
def uses_full(t):
    s=sec(t,'4. 용도지수','5. 위치지수')
    lines=s.split('\n')[1:]
    ents=[]; col=None; grp_hist=[]
    cur=None
    for l in lines:
        if re.search(r'-\s*\d+\s*-\s*$',l) or re.match(r'^\s*구\s*분',l) or re.match(r'^\s*\d+\)\s',l) or not l.strip():
            if re.match(r'^\s*\d+\)\s',l): cur=None
            continue
        m=re.match(r'^(.*?\D)?(?<!\d)(\d{1,2})\s*(∘|ㆍ|-)\s*(.*)$',l)
        idxm=re.search(r'\s(\d{2,3})\s*$',l)
        if m and (m.group(3)=='∘' or (idxm)) and int(m.group(2))<=70 and (not ents or int(m.group(2))>=ents[-1]['no']):
            no=int(m.group(2)); left=(m.group(1) or ''); col=len(left)+len(m.group(2))
            body=m.group(3)+' '+m.group(4)
            idx=None
            mm=re.match(r'^(.*?)\s+(\d{2,3})\s*$',body)
            if mm: body,idx=mm.group(1),int(mm.group(2))
            if ents and ents[-1]['no']==no:  # same number continued on next page
                cur=ents[-1]; cur['text'].append(body.strip()); 
                if cur['index'] is None: cur['index']=idx
                continue
            cur={'no':no,'index':idx,'text':[body.strip()],'left':[left]}
            ents.append(cur)
        elif cur is not None and col is not None:
            body=l[col:] if len(l)>col else ''
            left=l[:col]
            mm=re.match(r'^(.*?)\s+(\d{2,3})\s*$',body)
            if mm and cur['index'] is None: body,cur['index']=mm.group(1),int(mm.group(2))
            if body.strip(): cur['text'].append(body.strip())
            cur['left'].append(left)
    for e in ents:
        txt=''
        for x in e['text']:
            if x.startswith('∘') or x.startswith('-'): txt+=('\n' if txt else '')+x
            else: txt=(txt+' '+x) if txt and not txt.endswith('\n') else txt+x
        e['full']=re.sub(r'[ \t]+',' ',txt).strip()
        bullets=[b.strip(' ∘-') for b in re.split(r'\n',e['full']) if b.strip()]
        e['bullets']=bullets
        e.pop('text'); e.pop('left')
    return ents
def clean(s):
    s=re.sub(r'(?<=[가-힣\)A-Za-z])\s?\d{1,2}\)(?=\s|$|,)','',s)
    s=re.sub(r'\s+',' ',s).strip()
    return s
years={}
for y in range(2009,2026):
    t=open(f'/tmp/yrs/{y}.txt').read()
    life,R,_=resid_params(t)
    mats,unres=materials(t); assert not unres
    us=[]
    for e in uses_full(t):
        if e['index'] is None: continue
        bl=[clean(b) for b in e['bullets']]
        bl=[b for b in bl if b]
        lab=bl[0]
        if len(lab)>70: lab=lab[:68]+'…'
        if len(bl)>1: lab+=f' 외 {len(bl)-1}'
        us.append({'no':e['no'],'index':e['index'],'label':lab,'text':' / '.join(bl)})
    bs=bands(t)
    years[y]={'year':y,'base':base(t),
      'structures':[{'no':s['no'],'label':s['label'],'index':s['index']} for s in structures(t)],
      'materials':[{'id':m['row']*100+k+1,'name':m['name'],'row':m['row'],'index':m['index'],'group':m['group'],**({'eps':True} if m['note'] else {})} for k,m in enumerate(mats)],
      'uses':us,'bands':[[b['lo'],b['index']] for b in bs],
      'life':dict(zip(['Ⅰ','Ⅱ','Ⅲ','Ⅳ'],life)),'final':dict(zip(['Ⅰ','Ⅱ','Ⅲ','Ⅳ'],R))}
json.dump(years,open('/tmp/stdwork/years.json','w'),ensure_ascii=False,indent=1)
print('ok')
