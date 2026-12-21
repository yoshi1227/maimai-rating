# 期待値の独立計算（ブックマークレットとは別実装）
import json, sys, math
from decimal import Decimal
T=[(Decimal('100.5'),Decimal('22.4')),(Decimal('100.4999'),Decimal('22.2')),(Decimal('100'),Decimal('21.6')),(Decimal('99.9999'),Decimal('21.4')),(Decimal('99.5'),Decimal('21.1')),(Decimal('99'),Decimal('20.8')),(Decimal('98.9999'),Decimal('20.6')),(Decimal('98'),Decimal('20.3')),(Decimal('97'),Decimal('20.0')),(Decimal('96.9999'),Decimal('17.6')),(Decimal('94'),Decimal('16.8')),(Decimal('0'),Decimal('0'))]
ex=json.load(open(sys.argv[1]))
mx=max(int(x['ver']) for x in ex)//100
rs={True:[],False:[]}
for e in ex:
    a=min(Decimal(e['ach']),Decimal('100.5'))
    c=Decimal(e['c']) if e['c'] else Decimal(int(e['lv'].rstrip('+')))+(Decimal('0.6') if e['lv'].endswith('+') else 0)
    f=next(f for t,f in T if a>=t)
    rs[int(e['ver'])//100==mx].append(math.floor(c*f*a/100))
n=sum(sorted(rs[True],reverse=True)[:15]);o=sum(sorted(rs[False],reverse=True)[:35])
print('expected total',n+o,'new',n,'old',o)
