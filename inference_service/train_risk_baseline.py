#!/usr/bin/env python3
from __future__ import annotations
import json, hashlib, pickle
from pathlib import Path
import cv2, numpy as np, time
from sklearn.linear_model import LogisticRegression
from sklearn.pipeline import Pipeline
from sklearn.preprocessing import StandardScaler
from sklearn.metrics import precision_recall_fscore_support, accuracy_score, confusion_matrix, roc_auc_score

ROOT=Path(__file__).resolve().parents[1]
DATA=ROOT/'data/power-inspection-evidence-v2'
OUT=ROOT/'mlops/artifacts/risk-baseline'
OUT.mkdir(parents=True,exist_ok=True)
manifest=json.loads((DATA/'manifest.json').read_text('utf-8'))

def path_for(x): return ROOT/x['imageUrl'].lstrip('/')
def feat(p):
    im=cv2.imread(str(p));
    if im is None: raise RuntimeError(f'cannot read {p}')
    im=cv2.resize(im,(128,128))
    gray=cv2.cvtColor(im,cv2.COLOR_BGR2GRAY)
    hog=cv2.HOGDescriptor((128,128),(16,16),(8,8),(8,8),9).compute(gray).ravel()
    hsv=cv2.cvtColor(im,cv2.COLOR_BGR2HSV)
    hist=[]
    for ch,bins,rng in [(0,18,[0,180]),(1,16,[0,256]),(2,16,[0,256])]:
        h=cv2.calcHist([hsv],[ch],None,[bins],rng).ravel(); h=h/(h.sum()+1e-8); hist.extend(h.tolist())
    edges=cv2.Canny(gray,80,160)
    stats=np.array([gray.mean()/255,gray.std()/128,edges.mean()/255,np.percentile(gray,10)/255,np.percentile(gray,90)/255],dtype=np.float32)
    return np.concatenate([hog.astype(np.float32),np.array(hist,dtype=np.float32),stats])

def rows_for(ids):
    rows=[x for x in manifest if x['id'] in ids]
    X=np.stack([feat(path_for(x)) for x in rows]); y=np.array([x['riskLabel'] for x in rows],dtype=int)
    return rows,X,y

def metrics(y,p,score):
    pr,rc,f1,_=precision_recall_fscore_support(y,p,average='binary',zero_division=0)
    tn,fp,fn,tp=confusion_matrix(y,p,labels=[0,1]).ravel()
    try: auc=roc_auc_score(y,score) if len(set(y))>1 else None
    except: auc=None
    return {'samples':len(y),'positives':int(y.sum()),'negatives':int((1-y).sum()),'tp':int(tp),'fp':int(fp),'tn':int(tn),'fn':int(fn),'accuracy':round(float(accuracy_score(y,p)),4),'precision':round(float(pr),4),'recall':round(float(rc),4),'f1':round(float(f1),4),'rocAuc':None if auc is None else round(float(auc),4)}

raw=[x for x in manifest if not x.get('parentId')]
# Fixed source-aware protocol: training sources are IDID-train + first 8 GZ; validation uses held IDID + last 4 GZ.
train_raw=[x['id'] for x in raw if (x['source']=='idid_strong' and x['split']=='train') or (x['source']=='roboflow_gz' and int(x['id'].split('_')[-1])<8)]
val=[x['id'] for x in raw if (x['source']=='idid_strong' and x['split'] in ('val','test')) or (x['source']=='roboflow_gz' and int(x['id'].split('_')[-1])>=8)]
cross=[x['id'] for x in raw if x['source'] in ('epri','broken','powerline') and x['riskLabel'] in (0,1)]
derived=[x['id'] for x in manifest if x.get('role')=='training_augmentation' and x.get('riskLabel') in (0,1)]

runs=[]
for name,train_ids in [('raw_only',train_raw),('scenario_augmented',train_raw+derived)]:
    tr,Xt,yt=rows_for(set(train_ids)); va,Xv,yv=rows_for(set(val)); cr,Xc,yc=rows_for(set(cross))
    model=Pipeline([('scale',StandardScaler()),('clf',LogisticRegression(max_iter=3000,class_weight='balanced',C=0.35,random_state=20260714))])
    model.fit(Xt,yt)
    def ev(rows,X,y):
        score=model.predict_proba(X)[:,1]; pred=(score>=0.5).astype(int)
        result=metrics(y,pred,score)
        latencies=[]
        for r in rows:
            start=time.perf_counter(); one=feat(path_for(r)); model.predict_proba(one.reshape(1,-1)); latencies.append((time.perf_counter()-start)*1000)
        result['meanLatencyMs']=round(float(np.mean(latencies)),2)
        result['p95LatencyMs']=round(float(np.percentile(latencies,95)),2)
        result['rows']=[{'sampleId':r['id'],'source':r['source'],'groundTruth':int(yy),'score':round(float(ss),4),'prediction':int(pp),'outcome':('TP' if yy==1 and pp==1 else 'TN' if yy==0 and pp==0 else 'FP' if yy==0 else 'FN')} for r,yy,ss,pp in zip(rows,y,score,pred)]
        return result
    val_result=ev(va,Xv,yv); cross_result=ev(cr,Xc,yc)
    model_path=OUT/f'{name}.pkl'; pickle.dump(model,open(model_path,'wb'))
    digest=hashlib.sha256(model_path.read_bytes()).hexdigest()
    runs.append({'runId':f'RUN-RISK-{name.upper().replace("_","-")}-001','name':name,'provider':'sklearn_local_real_training','model':'HOG+HSV+LogisticRegression','modelHash':'sha256:'+digest,'trainSamples':len(tr),'trainStrong':sum(x['labelStrength']=='strong_box' for x in tr),'trainWeak':sum(x['labelStrength']=='weak_image' for x in tr),'trainDerived':sum(bool(x.get('parentId')) for x in tr),'validation':val_result,'crossSource':cross_result,'threshold':0.5,'code':'inference_service/train_risk_baseline.py','limitations':['这是图片级巡检风险基线，不是目标检测模型','跨来源指标使用公开页面弱标签，只能作为探索性迁移证据','样本规模小，不能作为生产模型效果结论']})
report={'generatedAt':'2026-07-14','datasetVersion':'v2.0.0-public-evidence','protocol':{'train':'IDID train强标注 + GZ前8张弱标签；增强版仅增加train父样本派生图','validation':'IDID val/test + GZ后4张，未进入训练','crossSource':'EPRI + Broken Insulators + Powerline，共35张弱标签','leakage':'父样本与派生样本不跨集合'},'runs':runs}
(OUT/'training_report.json').write_text(json.dumps(report,ensure_ascii=False,indent=2),'utf-8')
# Public API copy
(ROOT/'backend/data/risk-baseline-report.json').write_text(json.dumps(report,ensure_ascii=False,indent=2),'utf-8')
print(json.dumps(report,ensure_ascii=False,indent=2))
