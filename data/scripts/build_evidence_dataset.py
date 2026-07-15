#!/usr/bin/env python3
from __future__ import annotations
import hashlib, json, shutil
from pathlib import Path
from PIL import Image, ImageEnhance, ImageFilter, ImageOps, ImageDraw

ROOT = Path(__file__).resolve().parents[2]
DOWNLOAD = ROOT / 'data' / 'source-evidence-raw'
OUT = ROOT / 'data' / 'power-inspection-evidence-v2'
IMAGES = OUT / 'images'
DERIVED = OUT / 'derived'

SOURCES = {
 'idid_strong': {'name':'Insulator-Defect Detection公开预览','license':'CC BY 4.0','page':'https://datasetninja.com/insulator-defect-detection','strength':'strong_box','use':'框标注检测与域内评测'},
 'roboflow_idid': {'name':'Insulator Defect Detection Roboflow预览','license':'CC BY 4.0','page':'https://universe.roboflow.com/insulator-defect-detection/insulator-defect-detection','strength':'weak_review','use':'跨来源证据与人工复核'},
 'roboflow_gz': {'name':'GZ Insulator Roboflow预览','license':'CC BY 4.0','page':'https://universe.roboflow.com/insulator-defect-detection/gz','strength':'weak_image','use':'跨来源风险分类评测'},
 'epri': {'name':'Curated EPRI Insulator Dataset预览','license':'CC BY 4.0','page':'https://universe.roboflow.com/electric-power-research-institute/insulator-data-set','strength':'weak_image','use':'跨来源缺陷正样本'},
 'broken': {'name':'Broken Insulators Roboflow预览','license':'CC BY 4.0','page':'https://universe.roboflow.com/insulator-dataset/broken-insulators','strength':'weak_image','use':'跨来源破损正样本'},
 'faults': {'name':'Faults of Transmission Line Insulators预览','license':'CC BY 4.0','page':'https://universe.roboflow.com/insulator-defect-detection/faults-of-transmission-line-insulators','strength':'unreviewed','use':'困难样本池，默认不计入指标'},
 'powerline': {'name':'Powerline Fault Detection预览','license':'CC BY 4.0','page':'https://universe.roboflow.com/powerline-dataset/powerline-fault-detection','strength':'weak_image','use':'非绝缘子风险/困难负样本跨域评测'},
 'mpid': {'name':'MPID官方论文样例图裁剪','license':'CC BY 4.0（仓库说明）','page':'https://github.com/phd-benel/MPID','strength':'asset_only','use':'材质、视角与距离多样性，默认不计入缺陷指标'}
}

# Weak image labels are intentionally conservative and remain reviewable.
GZ_NORMAL={0,3,4,7,10}; POWER_NORMAL={4,8,9,11}

def sha256(p:Path)->str:
    h=hashlib.sha256(); h.update(p.read_bytes()); return h.hexdigest()

def save_copy(src:Path, dst:Path):
    dst.parent.mkdir(parents=True, exist_ok=True)
    Image.open(src).convert('RGB').save(dst, 'JPEG', quality=92, optimize=True)

def business(label, asset='insulator'):
    if label == 1:
        return {'assetType':asset,'defectType':'inspection_risk','riskLevel':'SERIOUS_CANDIDATE','isCritical':True,'requiresDualReview':True,'slaHours':4,'workOrderType':'DEFECT_REPAIR','responsibleTeam':'输电运检班','reinspectionRequired':True,'reportGate':'HUMAN_CONFIRM_REQUIRED'}
    if label == 0:
        return {'assetType':asset,'defectType':'normal_or_hard_negative','riskLevel':'NORMAL_CANDIDATE','isCritical':False,'requiresDualReview':False,'slaHours':None,'workOrderType':None,'responsibleTeam':'输电运检班','reinspectionRequired':False,'reportGate':'SAMPLE_QA_REQUIRED'}
    return {'assetType':asset,'defectType':'pending_review','riskLevel':'UNASSESSED','isCritical':False,'requiresDualReview':True,'slaHours':None,'workOrderType':None,'responsibleTeam':'待分配','reinspectionRequired':False,'reportGate':'LABEL_REVIEW_REQUIRED'}

def add_sample(rows, src, sid, source, label=None, split='evidence', role='cross_source', parent=None, objects=None, source_id=None):
    dst=IMAGES/f'{sid}.jpg'; save_copy(src,dst)
    w,h=Image.open(dst).size
    strength=SOURCES[source]['strength']
    item={'id':sid,'source':source,'sourceName':SOURCES[source]['name'],'sourcePage':SOURCES[source]['page'],'license':SOURCES[source]['license'],'labelStrength':strength,'reviewStatus':'VERIFIED' if strength=='strong_box' else ('WEAK_REVIEWED' if label in (0,1) else 'PENDING_DOMAIN_REVIEW'),'imageUrl':f'/data/power-inspection-evidence-v2/images/{sid}.jpg','width':w,'height':h,'sha256':sha256(dst),'parentId':parent,'sourceImageId':source_id or src.stem,'split':split,'role':role,'riskLabel':label,'hasDefect': bool(label) if label in (0,1) else None,'objects':objects or [],'businessLabels':business(label, 'powerline' if source=='powerline' else 'insulator')}
    rows.append(item)

def main():
    if OUT.exists(): shutil.rmtree(OUT)
    IMAGES.mkdir(parents=True); DERIVED.mkdir(parents=True)
    rows=[]
    # Strong box-labelled IDID samples.
    existing=json.loads((ROOT/'data/insulator-defect-detection-preview-v1/manifest.json').read_text('utf-8'))
    for x in existing:
        src=ROOT/x['imageUrl'].lstrip('/')
        label=1 if x['hasDefect'] else 0
        add_sample(rows,src,f"strong_{x['id']}",'idid_strong',label,x['split'],'box_labeled',objects=x['objects'],source_id=x['sourceImageId'])
    # Downloaded source previews.
    for source, folder in [('roboflow_idid','roboflow_idid'),('roboflow_gz','roboflow_gz'),('epri','epri'),('broken','broken'),('faults','faults'),('powerline','powerline')]:
        files=sorted((DOWNLOAD/folder).glob('*.jpg'))
        for idx,src in enumerate(files):
            label=None
            if source=='roboflow_gz': label=0 if idx in GZ_NORMAL else 1
            elif source in ('epri','broken'): label=1
            elif source=='powerline': label=0 if idx in POWER_NORMAL else 1
            add_sample(rows,src,f'{source}_{idx:02d}',source,label,'test_cross_source','cross_source_weak')
    # MPID 3x3 official figure crops, asset-only evidence.
    fig=Image.open(DOWNLOAD/'mpid/mpid_figure.png').convert('RGB')
    xs=[149,252,356,452]; ys=[32,130,234,331]
    for r in range(3):
        for c in range(3):
            crop=fig.crop((xs[c],ys[r],xs[c+1]-2,ys[r+1]-2))
            temp=OUT/f'_mpid_{r}_{c}.jpg'; crop.save(temp,'JPEG',quality=92)
            add_sample(rows,temp,f'mpid_{r}{c}','mpid',None,'test_cross_source','asset_diversity',parent='mpid_official_figure')
            temp.unlink()
    # Deterministic scenario variants ONLY from training parents.
    derived=[]
    train=[x for x in rows if x['source']=='idid_strong' and x['split']=='train']
    for x in train:
        src=ROOT/x['imageUrl'].lstrip('/') if x['imageUrl'].startswith('/data/insulator-defect-detection-preview-v1') else OUT/x['imageUrl'].replace('/data/power-inspection-evidence-v2/','')
        # actual copied source in evidence folder
        src=OUT/x['imageUrl'].replace('/data/power-inspection-evidence-v2/','')
        im=Image.open(src).convert('RGB')
        variants={
          'lowlight': ImageEnhance.Brightness(im).enhance(0.48),
          'blur': im.filter(ImageFilter.GaussianBlur(radius=1.6)),
          'glare': ImageEnhance.Contrast(ImageEnhance.Brightness(im).enhance(1.28)).enhance(1.18),
        }
        for name,v in variants.items():
            did=f"{x['id']}__{name}"; dst=DERIVED/f'{did}.jpg'; v.save(dst,'JPEG',quality=86)
            d={**x,'id':did,'imageUrl':f'/data/power-inspection-evidence-v2/derived/{did}.jpg','sha256':sha256(dst),'parentId':x['id'],'derivedType':name,'role':'training_augmentation','labelStrength':'derived_from_strong','sourceName':x['sourceName']+'（派生）'}
            derived.append(d)
    # integrity and source stats
    hashes={}; duplicates=[]
    for x in rows:
        if x['sha256'] in hashes: duplicates.append([hashes[x['sha256']],x['id']])
        else: hashes[x['sha256']]=x['id']
    stats={}
    for k in SOURCES:
        subset=[x for x in rows if x['source']==k]
        stats[k]={'rawImages':len(subset),'strongBox':sum(x['labelStrength']=='strong_box' for x in subset),'weakImage':sum(x['labelStrength']=='weak_image' for x in subset),'unreviewed':sum(x['riskLabel'] is None for x in subset),'normalWeakOrStrong':sum(x['riskLabel']==0 for x in subset),'riskWeakOrStrong':sum(x['riskLabel']==1 for x in subset)}
    all_rows=rows+derived
    summary={'datasetId':'PI-EVIDENCE-V2','version':'v2.0.0-public-evidence','generatedAt':'2026-07-14','rawIndependentImages':len(rows),'derivedScenarioImages':len(derived),'totalBrowsableSamples':len(all_rows),'boxLabeledImages':sum(x['labelStrength']=='strong_box' for x in rows),'weakImageLabeled':sum(x['labelStrength']=='weak_image' for x in rows),'pendingReview':sum(x['riskLabel'] is None for x in rows),'normalSamplesKnown':sum(x['riskLabel']==0 for x in rows),'riskSamplesKnown':sum(x['riskLabel']==1 for x in rows),'sourceCount':len([k for k,v in stats.items() if v['rawImages']]),'duplicateSha256':len(duplicates),'sourceStats':stats,'limitations':['仅17张样本具备强框标注','跨来源缩略样本为弱标签或待复核，不能与强标注指标混算','派生场景图不计作独立原始采集图片','公开数据不能替代客户现场验收集']}
    (OUT/'manifest.json').write_text(json.dumps(all_rows,ensure_ascii=False,indent=2),'utf-8')
    (OUT/'raw_manifest.json').write_text(json.dumps(rows,ensure_ascii=False,indent=2),'utf-8')
    (OUT/'source_registry.json').write_text(json.dumps({'policy':'按来源、许可、标注强度和用途隔离；弱标签不进入正式目标检测验收。','sources':SOURCES},ensure_ascii=False,indent=2),'utf-8')
    leakage={'status':'PASS' if not duplicates else 'FAIL','duplicateSha256':duplicates,'parentSplitPolicy':'派生样本只来自train父样本，并与父样本保持同一训练用途；跨来源证据全部保留在test_cross_source。','trainParentCount':len(train),'crossSourceRawCount':sum(x['split']=='test_cross_source' for x in rows)}
    (OUT/'leakage_report.json').write_text(json.dumps(leakage,ensure_ascii=False,indent=2),'utf-8')
    (OUT/'stats.json').write_text(json.dumps(summary,ensure_ascii=False,indent=2),'utf-8')
    print(json.dumps(summary,ensure_ascii=False,indent=2))
if __name__=='__main__': main()
