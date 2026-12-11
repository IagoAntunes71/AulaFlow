import re
import zlib
def stream(obj):
 s=obj.split(b'stream\n',1)[1]
 return zlib.decompress(s) if b'/FlateDecode' in obj.split(b'stream\n',1)[0] else s.split(b'endstream')[0]
import sys
import json
import unicodedata
from pathlib import Path


def normal(text):
    return ''.join(c for c in unicodedata.normalize('NFD', text.lower()) if not unicodedata.combining(c))

def read_pdf(path):
    content = Path(path).read_bytes()
    objects = {int(m[1]): m[2] for m in re.finditer(rb'(?m)^(\d+) 0 obj\r?\n(.*?)\r?\nendobj', content, re.S)}
    def cmap(font):
        source = stream(objects[int(re.search(rb'/ToUnicode (\d+)', objects[font])[1])])
        mapping = {}
        for section in re.finditer(rb'begin(bfchar|bfrange)(.*?)end\1', source, re.S):
            for line in section[2].splitlines():
                codes = re.findall(rb'<([0-9A-Fa-f]+)>', line)
                if len(codes) == 2:
                    mapping[int(codes[0],16)] = bytes.fromhex(codes[1].decode()).decode('utf-16-be')
                elif len(codes) == 3:
                    start, end, value = [int(code,16) for code in codes]
                    mapping.update((i, chr(value+i-start)) for i in range(start, end+1))
        return mapping

    headers = ['horario', 'dia', 'duracao', 'paciente', 'profissional', 'servico',
               'status de atendimento', 'acompanhamento', 'observacao', 'unidade', 'sala', 'convenio']
    wanted = [0,1,2,3,4,5,6,10,11]
    rows = []
    expected = 0
    for page, obj in enumerate((obj for obj in objects.values() if re.search(rb'/Type /Page\b', obj)), 1):
        fonts = {key: cmap(int(ref)) for key,ref in re.findall(rb'(/F\d+) (\d+) 0 R', obj)}
        data = stream(objects[int(re.search(rb'/Contents (\d+)', obj)[1])])
        points = []
        data = re.sub(rb'/Artifact\s[^\n]*BDC\s.*?EMC', b'', data, flags=re.S)
        for block in re.findall(rb'\bBT\s+(.*?)\s+ET\b', data, re.S):
            font = re.search(rb'(/F\d+) [\d.]+ Tf',block)
            xy = re.search(rb'1 0 0 -1 ([\d.]+) ([\d.]+) Tm',block)
            if not font or not xy:
                continue
            mapping = fonts[font[1]]
            value = ''.join(mapping.get(int(h[i:i+4],16), '\ufffd') for h in re.findall(rb'<([0-9A-Fa-f]+)> Tj',block) for i in range(0,len(h),4))
            if value.strip():
                points.append((float(xy[1]),float(xy[2]),value))
        header = next((y for x,y,v in points if normal(v) == 'horario'), None)
        if header is None:
            raise ValueError(f'Cabeçalho ausente na página {page}')
        columns = sorted(set(x for x,y,v in points if y == header))
        if len(columns) != len(headers):
            raise ValueError(f'Colunas incompatíveis na página {page}')
        labels = {x: normal(v) for x,y,v in points if y == header}
        if any(not title.startswith(labels[x]) for x,title in zip(columns, headers)):
            raise ValueError(f'Ordem de colunas incompatível na página {page}')
        if page == 1:
            expected = int(next(v for x,y,v in points if y < header and v.isdecimal()))
        starts = sorted(y for x,y,v in points if abs(x-columns[0]) < 0.5 and re.fullmatch(r'\d\d:\d\d',v))
        for start, stop in zip(starts, starts[1:]+[starts[-1]+55] if starts else []):
            row = {}
            for i in wanted:
                parts = sorted((y,v) for x,y,v in points if columns[i]-0.5 <= x < (columns[i+1]-0.5 if i+1 < len(columns) else columns[i]+80) and start <= y < stop)
                row[headers[i]] = ' '.join(v for y,v in parts).strip()
            rows.append(row)
    if not rows or len(rows) != expected:
        raise ValueError(f'PDF declara {expected} linhas, mas foram lidas {len(rows)}')
    return rows

if __name__ == '__main__':
    print(json.dumps(read_pdf(sys.argv[1]), ensure_ascii=True))



