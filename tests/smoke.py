"""Opt-in Windows Zotero integration test. Uses a disposable profile and local HTTP stub."""
from pathlib import Path
import argparse
import json
import subprocess
import tempfile
import threading
import time
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from zipfile import ZipFile, ZIP_DEFLATED

ROOT = Path(__file__).resolve().parents[1]

def document():
    """Make a small, original two-page PDF with a text layer, without dependencies."""
    objects = [
        b'<< /Type /Catalog /Pages 2 0 R >>',
        b'<< /Type /Pages /Kids [4 0 R 6 0 R] /Count 2 >>',
        b'<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>',
    ]
    for i, sample in enumerate([b'Experiment: repeat the same motion.', b'Result: five trials were recorded.']):
        objects.append(b'<< /Type /Page /Parent 2 0 R /MediaBox [0 0 400 500] /Resources << /Font << /F1 3 0 R >> >> /Contents %d 0 R >>' % (5+i*2))
        data = b'BT /F1 16 Tf 35 425 Td ('+sample+b') Tj ET\n'
        objects.append(b'<< /Length %d >>\nstream\n' % len(data)+data+b'endstream')
    out=bytearray(b'%PDF-1.4\n')
    offsets=[]
    for num,obj in enumerate(objects,1):
        offsets.append(len(out))
        out += b'%d 0 obj\n'%num+obj+b'\nendobj\n'
    start=len(out)
    out += b'xref\n0 %d\n0000000000 65535 f \n'%(len(objects)+1)
    for offset in offsets: out+=b'%010d 00000 n \n'%offset
    out += b'trailer\n<< /Size %d /Root 1 0 R >>\nstartxref\n%d\n%%%%EOF\n'%(len(objects)+1,start)
    return out

class Stub(BaseHTTPRequestHandler):
    def log_message(self,*args): pass
    def emit(self, data):
        payload=json.dumps(data).encode()
        self.send_response(200)
        self.send_header("Content-Type","application/json")
        self.send_header("Content-Length",str(len(payload)))
        self.end_headers()
        self.wfile.write(payload)
    def do_GET(self):
        if self.path!='/v1/models': return self.send_error(404)
        self.emit({'data':[{'id':'demo-text'},{'id':'demo-vision'}]})
    def do_POST(self):
        if self.path!='/v1/chat/completions': return self.send_error(404)
        length=int(self.headers.get('content-length',0))
        if not (0<length<5_000_000) or self.headers.get('Authorization'): return self.send_error(400)
        body=json.loads(self.rfile.read(length))
        data=body['messages'][0]['content']
        if body['model']=='demo-vision':
            if not isinstance(data,list) or not data[-1]['image_url']['url'].startswith('data:image/png;base64,'): return self.send_error(400)
            reply="图像已收到 [p.2]"
        elif body['model']=='demo-text' and isinstance(data,str) and "five trials" in data:
            reply="五次试验 [p.2] [p.77]"
        else: return self.send_error(400)
        self.emit({'choices':[{'message':{'content':reply}}]})

def run(binary):
    work=ROOT/'work'
    work.mkdir(exist_ok=True)
    base=Path(tempfile.mkdtemp(dir=work,prefix='smoke-'))
    profile=base/'profile'
    data=base/'data'
    vault=base/'vault'
    for d in [profile/'extensions',data,vault/'.obsidian']: d.mkdir(parents=True)
    (data/'isolated-test').touch()
    (base/'sample.pdf').write_bytes(document())
    prefs={'extensions.zotero.useDataDir':True,'extensions.zotero.dataDir':str(data),
        'extensions.zotero.firstRun':False,'extensions.zotero.integration.skipInstallation':True,
        'extensions.zotero.httpServer.enabled':False,'extensions.zotero.sync.autoSync':False,
        'extensions.zotero.automaticRepositoryUpdates':False,'extensions.zotero.lastVersion':'10.0.10',
        'extensions.paperdesk.vault':str(vault),'extensions.update.enabled':False,
        'extensions.autoDisableScopes':14}  # Only this fresh test profile, with one fixture.
    (profile/'prefs.js').write_text(''.join('user_pref("'+k+'", '+json.dumps(v)+');\n' for k,v in prefs.items()),encoding='utf-8')
    server=ThreadingHTTPServer(('127.0.0.1',0),Stub)
    cfg={'dir':str(base),'api':'http://127.0.0.1:%s/v1'%server.server_port}
    with ZipFile(ROOT/'dist'/'paperdesk.xpi') as z:
        app_id=json.loads(z.read('manifest.json'))['applications']['zotero']['id']
        with ZipFile(profile/'extensions'/(app_id+'.xpi'),'w',ZIP_DEFLATED) as dest:
            for name in z.namelist():
                content=z.read(name)
                if name=='bootstrap.js':
                    content+=('\nconst fixture='+json.dumps(cfg)+';\n').encode()
                    content+=(ROOT/'tests'/'smoke.js').read_bytes()
                dest.writestr(name,content)
    threading.Thread(target=server.serve_forever,daemon=True).start()
    print(base,flush=True)
    log=base/'smoke.log'
    info=subprocess.STARTUPINFO()
    info.dwFlags|=subprocess.STARTF_USESHOWWINDOW
    info.wShowWindow=subprocess.SW_HIDE
    with (base/'out.log').open('wb') as f:
        subprocess.Popen([str(binary),'-no-remote','-profile',str(profile),'-ZoteroDebugText'],
                         cwd=base,stdout=f,stderr=subprocess.STDOUT,startupinfo=info)
    try:
        for _ in range(105):
            time.sleep(0.5)
            if log.is_file():
                status=log.read_text(encoding='utf-8')
                if 'PASS' in status or 'ERROR' in status:
                    print(status)
                    return 'PASS' in status
        print(log.read_text(encoding='utf-8') if log.exists() else 'Plugin did not start')
        return False
    finally:
        server.shutdown()
        server.server_close()

if __name__=='__main__':
    parser=argparse.ArgumentParser()
    parser.add_argument('--zotero',required=True,type=Path)
    raise SystemExit(0 if run(parser.parse_args().zotero.resolve(strict=True)) else 1)
