#!/usr/bin/env python3
"""Conciliação FCU ↔ setor ↔ agregados, somente leitura dos insumos.
Mapeie explicitamente os cabeçalhos segundo os dicionários oficiais.
Não calcula população exposta, não atribui população pela área.
"""
import argparse, csv, hashlib, json, re, sys, tempfile, unittest
from collections import defaultdict
from pathlib import Path

def sha(p):
    h=hashlib.sha256()
    with open(p,'rb') as f:
        for b in iter(lambda:f.read(1048576),b''): h.update(b)
    return h.hexdigest()

def rows(path, sheet=None, header=1, sep=';', encoding='utf-8-sig'):
    if path.suffix.lower()=='.xlsx':
        from openpyxl import load_workbook
        w=load_workbook(path,read_only=True,data_only=True)
        try:
            if sheet is None and len(w.sheetnames)!=1: raise ValueError(f'Escolha --sheet entre {w.sheetnames}')
            ws=w[sheet] if sheet else w.active
            it=ws.iter_rows(min_row=header,values_only=True)
            names=[str(x).strip() if x is not None else '' for x in next(it)]
            if len([x for x in names if x])!=len(set(x for x in names if x)): raise ValueError('Cabeçalhos duplicados')
            for r in it:
                if any(x is not None for x in r): yield dict(zip(names,r))
        finally: w.close()
    elif path.suffix.lower()=='.csv':
        with path.open(encoding=encoding,newline='') as f:
            for _ in range(header-1): next(f)
            reader=csv.DictReader(f,delimiter=sep)
            if not reader.fieldnames or len(set(reader.fieldnames))!=len(reader.fieldnames): raise ValueError('Cabeçalhos ausentes/duplicados')
            yield from reader
    else: raise ValueError('Use CSV ou XLSX')

def code(x, n=None):
    if isinstance(x,bool) or x is None: raise ValueError('Código ausente/inválido')
    if isinstance(x,float):
        if not x.is_integer(): raise ValueError('Código fracionário')
        x=int(x)
    s=str(x).strip()
    if not re.fullmatch(r'[0-9]+',s) or (n and len(s)!=n): raise ValueError(f'Código inválido: {s!r}; tamanho esperado {n}')
    return s

def count(x):
    if x is None or str(x).strip() in ('','-','..','...','X','x'): return None
    if isinstance(x,bool): raise ValueError('Contagem booleana')
    if isinstance(x,float) and x.is_integer(): x=int(x)
    s=str(x).strip()
    if not re.fullmatch(r'[0-9]+',s): raise ValueError(f'Contagem inválida: {s!r}; normalize conforme dicionário, sem imputação')
    return int(s)

def reconcile(geo, links, stats, muni='3306305'):
    if len(geo)!=len(set(geo)): raise ValueError('Código FCU duplicado na geometria')
    G=set(geo); L=defaultdict(set); S={}; dup=0
    for f,s in links:
        if not s.startswith(muni): continue
        if f in L[s]: dup+=1
        L[s].add(f)
    for s,p,d in stats:
        if not s.startswith(muni): continue
        if s in S: raise ValueError(f'Setor duplicado nos agregados: {s}')
        S[s]=(p,d)
    amb={s:sorted(f) for s,f in L.items() if len(f)>1}
    extra=sorted(set().union(*L.values())-G) if L else []
    out=[]
    for f in sorted(G):
        sectors=sorted(s for s,fs in L.items() if f in fs)
        missing=[s for s in sectors if s not in S]
        conflicts=[s for s in sectors if s in amb]
        incomplete={k:[s for s in sectors if s not in S or S[s][i] is None] for i,k in enumerate(('populacao','domicilios'))}
        vals={k:sum(S[s][i] for s in sectors) if sectors and not conflicts and not incomplete[k] else None for i,k in enumerate(('populacao','domicilios'))}
        out.append(dict(fcu=f,setores=len(sectors),codigos_setores=sectors,sem_agregado=missing,ambiguos=conflicts,campos_incompletos=incomplete,**vals))
    totals={k:sum(r[k] for r in out) if out and not extra and not amb and all(r[k] is not None for r in out) else None for k in ('populacao','domicilios')}
    return dict(municipio=muni,feicoes=len(G),setores_vinculados=len(L),pares_repetidos=dup,setores_ambiguos=amb,fcu_sem_geometria=extra,fcu_sem_setor=[r['fcu'] for r in out if not r['setores']],totais_condicionais=totals,comunidades=out,estado='PENDENTE_CONFERENCIA_EDICAO_UNIVERSO_SIDRA',nota='Totais condicionais não são homologação. Confirmar vínculo integral e exclusivo, edição e universo oficial. Sem imputação por área.')

class Tests(unittest.TestCase):
    def setUp(self): self.a='330630500000001'; self.b='330630500000002'
    def test_complete(self): self.assertEqual(reconcile(['01'],[('01',self.a),('01',self.b) ],[(self.a,10,3),(self.b,0,0)])['totais_condicionais'],{'populacao':10,'domicilios':3})
    def test_missing(self): self.assertIsNone(reconcile(['01'],[('01',self.a)],[])['comunidades'][0]['populacao'])
    def test_suppressed(self): self.assertIsNone(reconcile(['01'],[('01',self.a)],[(self.a,None,2)])['totais_condicionais']['populacao'])
    def test_ambiguous(self): self.assertIsNone(reconcile(['01','02'],[('01',self.a),('02',self.a)],[(self.a,10,3)])['totais_condicionais']['populacao'])
    def test_duplicate_link(self): self.assertEqual(reconcile(['01'],[('01',self.a)]*2,[(self.a,10,3)])['totais_condicionais']['populacao'],10)
    def test_duplicate_stats(self):
        with self.assertRaises(ValueError): reconcile(['01'],[('01',self.a)],[(self.a,1,1)]*2)
    def test_extra(self): self.assertIsNone(reconcile(['01'],[('01',self.a),('02',self.b)],[(self.a,1,1),(self.b,2,2)])['totais_condicionais']['populacao'])
    def test_code(self): self.assertEqual(code('001'),'001'); self.assertEqual(count('0'),0); self.assertIsNone(count('X'))
    def test_unlinked(self): self.assertIsNone(reconcile(['01','02'],[('01',self.a)],[(self.a,1,1)])['totais_condicionais']['populacao'])
    def test_geo_dup(self):
        with self.assertRaises(ValueError): reconcile(['01','01'],[],[])

def main():
    p=argparse.ArgumentParser(description=__doc__)
    p.add_argument('--self-test',action='store_true')
    p.add_argument('--geo',type=Path,help='CSV/XLSX com códigos das feições já recortadas')
    p.add_argument('--links',type=Path,help='Correspondência oficial FCU/setores')
    p.add_argument('--stats',type=Path,help='Agregados básicos oficiais por setor')
    p.add_argument('--out',type=Path)
    for k in ('geo-fcu','link-fcu','link-setor','stat-setor','pop','dom'): p.add_argument('--'+k)
    for k in ('geo','links','stats'):
        p.add_argument('--'+k+'-sheet'); p.add_argument('--'+k+'-header',type=int,default=1); p.add_argument('--'+k+'-sep',default=';'); p.add_argument('--'+k+'-encoding',default='utf-8-sig')
    a=p.parse_args()
    if a.self_test: return 0 if unittest.TextTestRunner(verbosity=2).run(unittest.defaultTestLoader.loadTestsFromTestCase(Tests)).wasSuccessful() else 1
    required=('geo','links','stats','out','geo_fcu','link_fcu','link_setor','stat_setor','pop','dom')
    if any(getattr(a,k) is None for k in required): p.error('Informe todos os insumos, cabeçalhos e --out; consulte --help')
    paths=[a.geo,a.links,a.stats]
    if a.out.exists() or a.out.resolve() in [x.resolve() for x in paths]: p.error('Saída deve ser nova; insumos não são sobrescritos')
    before={str(x):sha(x) for x in paths}
    def read(k): return rows(getattr(a,k),getattr(a,k+'_sheet'),getattr(a,k+'_header'),getattr(a,k+'_sep'),getattr(a,k+'_encoding'))
    g=[code(r[a.geo_fcu]) for r in read('geo')]
    l=[]
    for r in read('links'):
        s=code(r[a.link_setor],15)
        if s.startswith('3306305'): l.append((code(r[a.link_fcu]),s))
    st=[]
    for r in read('stats'):
        s=code(r[a.stat_setor],15)
        if s.startswith('3306305'): st.append((s,count(r[a.pop]),count(r[a.dom])))
    result=reconcile(g,l,st)
    if before!={str(x):sha(x) for x in paths}: raise ValueError('Insumo alterado durante a execução')
    result['insumos_sha256']=before; result['mapeamento_colunas']={k:getattr(a,k) for k in required[4:]}
    with a.out.open('x',encoding='utf-8') as f: json.dump(result,f,ensure_ascii=False,indent=2,allow_nan=False)
    print(f'Relatório: {a.out} — {result["estado"]}')
    return 0
if __name__=='__main__': sys.exit(main())
