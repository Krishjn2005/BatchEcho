"""Extract fixed historical CDSCO snapshots. Errors go to the review file."""
import re, json, csv, hashlib, pathlib, calendar
from urllib.parse import quote
import pdfplumber
root = pathlib.Path(__file__).resolve().parents[1]
public = root/'public'
docs = {
 'april':'CDSCO NSQ ALERT FOR THE MONTH OF APRIL-2025.pdf',
 'may':'NSQ ALERT MAY-2025.pdf',
 'spurious-may':'md Vaccine and Cosmetics declared as Spurious for the Month of May-2025.pdf',
 'june':'CDSCO NSQ june25.pdf',
 'spurious-june':'List of spurious Drugs June-2025.pdf'}
base='https://cdsco.gov.in/opencms/resources/UploadCDSCOWeb/2018/UploadAlertsFiles/'
def date(s):
 s=re.sub(r'\s','',s.strip()).replace('-','/')
 p=s.split('/')
 if len(p)<2:return ''
 m,y=p[-2:]
 if m.title() in calendar.month_abbr:m=str(list(calendar.month_abbr).index(m.title()))
 if m.isdigit() and 1<=int(m)<=12 and len(y)==4 and y.isdigit():return f'{int(m):02}/{y}'
 return ''
def clean(s):return ' '.join((s or '').split())
def rows(pdf):
 result=[]
 for pg in pdf.pages:
  for table in pg.extract_tables():
   for raw in table:
    row=list(map(clean,raw))
    if len(row)<8: continue
    if len(row)>10:row=[row[0],clean(' '.join(row[1:-8])),*row[-8:]]
    if re.fullmatch(r'\d+\.?',row[0]):
     result.append([pg.page_number,row[:8]])
    elif result and not row[0] and not row[2]:
     prev=result[-1][1]
     for i,t in enumerate(row[:8]):prev[i]=clean(prev[i]+' '+t)
 return result
data=[];sources={};skipped=[]
for doc,path in docs.items():
 pdf=public/'docs'/(doc+'.pdf')
 with pdfplumber.open(pdf) as d:
  rr=rows(d)
  sources[doc]={'url':base+quote(path),'sha256':hashlib.sha256(pdf.read_bytes()).hexdigest(),'rows':len(rr)}
  for page,(no,drug,batch,mfg,exp,maker,reason,lab) in rr:
   codes=re.sub(r'(?i)^b\.no:\s*','',batch).replace(' ','').split(',')
   for code in codes:
    item=dict(doc=doc,page=page,row=int(no.rstrip('.')),name=drug,code=code.upper(),exp=date(exp),made=date(mfg),maker=re.sub(r'^M/s\.\s*','',maker),reason=reason,lab=lab)
    if code.lower() in ('','notmentioned','nm','na'):skipped.append(item)
    else:data.append(item)
  print(doc,len(rr),'missing row numbers',set(range(1,max(int(r[0].strip('.')) for _,r in rr)+1))-{int(r[0].strip('.')) for _,r in rr})
def dump(path,obj):path.write_text(json.dumps(obj,ensure_ascii=False,indent=2)+'\n')
dump(public/'data'/'sources.json',sources)
dump(root/'evaluation'/'review.json',skipped)
dump(root/'evaluation'/'ledger.json',data)
print('indexed',len(data),'excluded',len(skipped))
for x in data:
 if not x['exp'] or 'spurious' in x['doc']:print(x['doc'],x['row'],x['code'],x['name'][:50],x['exp'])
gold=(root/'evaluation/gold.txt').read_text().splitlines()
errors=[]
for i,line in enumerate(gold,1):
 r=next((x for x in data if x['doc']=='april' and x['row']==i),{})
 for key,t in zip(['code','made','exp'],line.split()):
  expected=t if key=='code' else t[:2]+'/20'+t[2:]
  if r.get(key)!=expected:errors.append((i,key,expected,r.get(key)))
print('April',len(gold)*3,'fields',errors)
dump(public/'data/accuracy.json',{'fields':len(gold)*3,'errors':errors})
