"""Read-only filename/container audit. Reports remain local; no archived program runs."""
import argparse
import hashlib
import io
import json
import os
from pathlib import Path
import shutil
import struct
import subprocess
import zipfile

TARGETS=('clumpy','flash3','e1impact')
EXTENSIONS={'.zip','.rar','.7z','.cab','.tar','.gz','.pak','.chm'}

def digest_file(file):
 h=hashlib.sha256()
 with file.open('rb') as stream:
  for data in iter(lambda:stream.read(1024*1024),b''):h.update(data)
 return h.hexdigest()

def pack_names(data):
 if data[:4]!=b'PACK':raise ValueError('No PACK directory')
 at,length=struct.unpack_from('<II',data,4)
 if length%64 or at<12 or at+length!=len(data):raise ValueError('Invalid PACK directory bounds')
 names=[]
 for pos in range(at,at+length,64):
  name=data[pos:pos+56].split(b'\0')[0].decode('ascii');start,size=struct.unpack_from('<II',data,pos+56)
  if start<12 or start+size>at:raise ValueError('PACK member outside data region')
  names.append(name)
 return names

def index_container(file,seven):
 if file.suffix.lower()=='.pak' and file.stat().st_size<64*1024*1024:
  data=file.read_bytes()
  if data[:4]==b'PACK':return pack_names(data),'PACK directory'
 if zipfile.is_zipfile(file):
  with zipfile.ZipFile(file) as z:return z.namelist(),'ZIP central directory'
 if not seven:raise RuntimeError('7-Zip is required for this container type')
 result=subprocess.run([seven,'l','-slt','-ba','-sccUTF-8','--',str(file)],capture_output=True,timeout=45)
 if result.returncode:raise RuntimeError(result.stderr.decode('utf8','replace')[:500])
 return [line[7:] for line in result.stdout.decode('utf8','replace').splitlines() if line.startswith('Path = ')],'7-Zip index'

def local_zip_headers(file,targets):
 """Best-effort names only; not a CRC-verified recovery or a central-directory substitute."""
 offset=0;carry=b'';seen=set();matches=[];count=0;h=hashlib.sha256()
 with file.open('rb') as stream:
  for chunk in iter(lambda:stream.read(8*1024*1024),b''):
   h.update(chunk);data=carry+chunk;base=offset-len(carry);at=0
   while True:
    pos=data.find(b'PK\x03\x04',at)
    if pos<0:break
    at=pos+4
    if pos+30>len(data) or base+pos in seen:continue
    values=struct.unpack_from('<4sHHHHHIIIHH',data,pos);version,flags,method=values[1:4];n,extra=values[-2:]
    if not(10<=version<=63 and method in (0,8,12,14,93,99) and 0<n<=4096 and extra<=65535 and pos+30+n<=len(data)):continue
    raw=data[pos+30:pos+30+n]
    if b'\0' in raw:continue
    name=raw.decode('utf8' if flags&2048 else 'cp437','replace');seen.add(base+pos);count+=1
    if any(t in name.lower() for t in targets):matches.append({'offset':base+pos,'name':name})
   offset+=len(chunk);carry=data[-8192:]
 return {'bytes':offset,'sha256':h.hexdigest(),'localHeaderNames':count,'matches':matches,'payloadsVerified':False}

def main():
 parser=argparse.ArgumentParser(description=__doc__)
 parser.add_argument('--archive',type=Path,default=Path('C:/Users/Yanik/codes/GraphysX'))
 parser.add_argument('--datalake',type=Path,default=Path('E:/Media/Datalake'))
 parser.add_argument('--root',action='append',type=Path,help='Explicit read-only search root, repeatable')
 parser.add_argument('--target',action='append',help='Case-insensitive name fragment, repeatable')
 parser.add_argument('--output',type=Path,default=Path('output/emitter-animation-revival/research-rerun'))
 parser.add_argument('--seven-zip',default=shutil.which('7z') or 'C:/Program Files/7-Zip/7z.exe')
 parser.add_argument('--local-header-scan',type=Path,help='Optional damaged ZIP, scanned without extraction')
 parser.add_argument('--nested-original',action='store_true',help='Read original nested ZIP members up to64MiB; retain CRC failures')
 args=parser.parse_args()
 roots=args.root or [args.archive,*[args.datalake/p for p in ['Codes','StockRoom','Shared Software','bckup','backups','temp 3d','blenderModel']]]
 targets=tuple(target.lower() for target in args.target) if args.target else TARGETS
 if any(args.output.resolve().is_relative_to(root.resolve()) for root in [args.archive,args.datalake,*roots]):
  parser.error('Audit output must stay outside the original archive and datalake')
 args.output.mkdir(parents=True,exist_ok=True)
 rows=[];matches=[];loose=[];errors=[];seen={};nested=[]
 for root in roots:
  if not root.exists():errors.append({'path':str(root),'error':'Root not found'});continue
  for base,dirs,names in os.walk(root,onerror=lambda e:errors.append({'path':e.filename,'error':str(e)})):
   dirs[:]=[d for d in dirs if d.lower() not in ('node_modules','.git','.venv','venv','__pycache__')]
   for name in names:
    file=Path(base)/name
    if any(t in name.lower() for t in targets):loose.append(str(file))
    installer=file.suffix.lower() in ('.exe','.msi') and any(t in name.lower() for t in ('tv3d','truevision','partsys','particle'))
    if file.suffix.lower() not in EXTENSIONS and not installer:continue
    row={'path':str(file),'bytes':file.stat().st_size}
    try:
     sha=digest_file(file);row['sha256']=sha
     if sha in seen:row['sameIndexAs']=seen[sha];rows.append(row);continue
     seen[sha]=str(file);members,method=index_container(file,args.seven_zip);row.update({'members':len(members),'method':method,'indexSha256':hashlib.sha256('\n'.join(members).encode()).hexdigest()})
     for member in members:
      if any(t in member.lower() for t in targets):matches.append({'container':str(file),'member':member,'sha256':sha})
      if args.nested_original and file.is_relative_to(args.archive) and Path(member).suffix.lower()=='.zip':
       item={'container':str(file),'member':member}
       try:
        with zipfile.ZipFile(file) as z:
         info=z.getinfo(member)
         if info.file_size>64*1024*1024:raise ValueError('Nested member exceeds64MiB limit')
         payload=z.read(info)
        with zipfile.ZipFile(io.BytesIO(payload)) as z:children=z.namelist()
        item.update({'sha256':hashlib.sha256(payload).hexdigest(),'members':len(children),'matches':[n for n in children if any(t in n.lower() for t in targets)]})
       except Exception as error:item['error']=str(error)
       nested.append(item)
    except Exception as error:row['error']=str(error)[:500];errors.append({'path':str(file),'error':str(error)[:500]})
    rows.append(row)
 report={'readOnly':True,'roots':[str(p) for p in roots],'targets':targets,'containers':rows,'uniqueHashes':len(seen),'looseMatches':loose,'memberMatches':matches,'errors':errors,'nestedOriginal':nested,'limitations':'Other nested/offline/remote copies remain outside this audit; never treat name matches as proof of original media identity.'}
 if args.local_header_scan:report['damagedZipLocalHeaderScan']=local_zip_headers(args.local_header_scan,targets)
 (args.output/'texture-audit.json').write_text(json.dumps(report,indent=2))
 print(json.dumps({'readOnly':True,'containers':len(rows),'members':sum(r.get('members',0) for r in rows),'looseMatches':len(loose),'memberMatches':len(matches),'errors':len(errors)}))

if __name__=='__main__':main()
