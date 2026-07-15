#!/usr/bin/env python3
from __future__ import annotations
import argparse, hashlib, json, shutil
from collections import Counter
from pathlib import Path
import cv2
import numpy as np
from PIL import Image

ROOT = Path(__file__).resolve().parents[2]
parser = argparse.ArgumentParser(description='Rebuild the embedded public preview dataset from the bundled source previews.')
parser.add_argument('--source', default=str(ROOT / 'data' / 'source-previews'), help='Directory containing dn_*.jpg/webp and dn_*_mask.png files')
parser.add_argument('--output', default=str(ROOT / 'data' / 'insulator-defect-detection-preview-v1'))
args = parser.parse_args()
SRC = Path(args.source).expanduser().resolve()
OUT = Path(args.output).expanduser().resolve()
IMAGES = OUT / 'images'; MASKS = OUT / 'masks'; YOLO = OUT / 'annotations' / 'yolo'; LABELS = OUT / 'labels'; SPLITS = OUT / 'splits'
for p in [IMAGES, MASKS, YOLO, LABELS, SPLITS]: p.mkdir(parents=True, exist_ok=True)

COLORS = {
    (80, 227, 194): ('insulator', 0),
    (189, 16, 224): ('pollution-flashover', 1),
    (208, 2, 27): ('broken', 2),
}
IMAGE_IDS = list(range(484690, 484707))
SPLIT_MAP = {**{i:'train' for i in range(0,12)}, **{i:'val' for i in range(12,15)}, **{i:'test' for i in range(15,17)}}

records=[]; coco_images=[]; coco_annotations=[]; ann_id=1
class_counts=Counter(); image_class_counts=Counter(); defects=0
missing = [name for i in range(len(IMAGE_IDS)) for name in (f'dn_{i:03d}_mask.png',) if not (SRC / name).exists()]
if missing:
    raise SystemExit(f'源预览目录缺少文件: {missing[:5]}')

for i, image_id in enumerate(IMAGE_IDS):
    stem=f'dn_{i:03d}'
    src_img = SRC / (stem + '.jpg')
    if not src_img.exists(): src_img = SRC / (stem + '.webp')
    src_mask = SRC / (stem + '_mask.png')
    out_img = IMAGES / (stem + '.jpg')
    with Image.open(src_img) as im:
        im.convert('RGB').save(out_img, quality=92)
    shutil.copy2(src_mask, MASKS / src_mask.name)
    image = Image.open(out_img); iw, ih = image.size
    mask = cv2.imread(str(src_mask), cv2.IMREAD_COLOR)
    mh,mw = mask.shape[:2]
    objects=[]
    yolo_lines=[]
    for rgb,(label,class_id) in COLORS.items():
        # cv2 is BGR
        color=np.array(rgb[::-1], dtype=np.uint8)
        binary=np.all(mask==color,axis=2).astype(np.uint8)*255
        n, labels, stats, _ = cv2.connectedComponentsWithStats(binary, 8)
        found=0
        for idx in range(1,n):
            x,y,w,h,area=[int(v) for v in stats[idx]]
            if area < 20: continue
            xp=x/mw*100; yp=y/mh*100; wp=w/mw*100; hp=h/mh*100
            obj={
                'id':f'{stem}-{label}-{found+1}', 'classId':class_id, 'label':label,
                'bboxPct':{'x':round(xp,3),'y':round(yp,3),'w':round(wp,3),'h':round(hp,3)},
                'bboxMaskPx':[x,y,w,h], 'areaMaskPx':area,
            }
            objects.append(obj); found+=1; class_counts[label]+=1
            # COCO coordinates mapped to preview image
            bx=x/mw*iw; by=y/mh*ih; bw=w/mw*iw; bh=h/mh*ih
            coco_annotations.append({'id':ann_id,'image_id':i+1,'category_id':class_id+1,'bbox':[round(bx,2),round(by,2),round(bw,2),round(bh,2)],'area':round(bw*bh,2),'iscrowd':0})
            ann_id+=1
            xc=(x+w/2)/mw; yc=(y+h/2)/mh; nw=w/mw; nh=h/mh
            yolo_lines.append(f'{class_id} {xc:.6f} {yc:.6f} {nw:.6f} {nh:.6f}')
        if found: image_class_counts[label]+=1
    has_defect=any(o['label']!='insulator' for o in objects)
    defects += int(has_defect)
    split=SPLIT_MAP[i]
    raw=out_img.read_bytes(); sha=hashlib.sha256(raw).hexdigest()
    record={
        'id':stem, 'sourceImageId':image_id, 'split':split,
        'imageUrl':f'/data/insulator-defect-detection-preview-v1/images/{out_img.name}',
        'maskUrl':f'/data/insulator-defect-detection-preview-v1/masks/{src_mask.name}',
        'width':iw,'height':ih,'sha256':sha,'hasDefect':has_defect,
        'defectClasses':sorted({o['label'] for o in objects if o['label']!='insulator'}),
        'objects':objects,
        'sourcePage':'https://datasetninja.com/insulator-defect-detection',
        'sourcePreviewId':image_id,
    }
    records.append(record)
    coco_images.append({'id':i+1,'file_name':out_img.name,'width':iw,'height':ih,'split':split,'sha256':sha})
    label_text = '\n'.join(yolo_lines) + '\n'
    (YOLO/(stem+'.txt')).write_text(label_text,encoding='utf-8')
    (LABELS/(stem+'.txt')).write_text(label_text,encoding='utf-8')

for split in ['train','val','test']:
    (SPLITS/(split+'.txt')).write_text('\n'.join(r['imageUrl'].replace('/data/','data/') for r in records if r['split']==split)+'\n',encoding='utf-8')

coco={'info':{'description':'Insulator defect detection strong-annotation validation subset','version':'1.0.0'},
      'licenses':[{'id':1,'name':'CC BY 4.0','url':'https://creativecommons.org/licenses/by/4.0/'}],
      'categories':[{'id':i+1,'name':name,'supercategory':'power-inspection'} for name,i in [(v[0],v[1]) for v in COLORS.values()]],
      'images':coco_images,'annotations':coco_annotations}
(OUT/'annotations'/'instances.json').write_text(json.dumps(coco,ensure_ascii=False,indent=2),encoding='utf-8')
(OUT/'manifest.json').write_text(json.dumps(records,ensure_ascii=False,indent=2),encoding='utf-8')


dataset_yaml = '''# CC BY 4.0 public preview subset; not a production training set
path: ../../..
train: data/insulator-defect-detection-preview-v1/splits/train.txt
val: data/insulator-defect-detection-preview-v1/splits/val.txt
test: data/insulator-defect-detection-preview-v1/splits/test.txt
names:
  0: insulator
  1: pollution-flashover
  2: broken
'''
(OUT/'dataset.yaml').write_text(dataset_yaml, encoding='utf-8')

stats={
    'datasetId':'DS-IDID-PREVIEW','version':'v1.0.0-public-preview','generatedAt':'2026-07-14',
    'images':len(records),'annotatedImages':len(records),'reviewedInPlatform':0,'imagesWithDefect':defects,'normalImages':len(records)-defects,
    'objects':sum(class_counts.values()),'classObjectCounts':dict(class_counts),'classImageCounts':dict(image_class_counts),
    'splits':dict(Counter(r['split'] for r in records)),
    'integrity':{'missingImages':0,'missingMasks':0,'invalidBoxes':0,'duplicateSha256':len(records)-len({r['sha256'] for r in records})},
    'license':'CC BY 4.0','source':'Insulator-Defect Detection (Dataset Ninja / original Figshare source)',
    'limitations':['内置的是网页预览子集，不是1600张原始高分辨率全集','预览图片经过缩放压缩，仅用于产品数据链路和基线回归','上线验收仍需客户现场、设备型号和气象条件覆盖数据']
}
(OUT/'stats.json').write_text(json.dumps(stats,ensure_ascii=False,indent=2),encoding='utf-8')
print(json.dumps(stats,ensure_ascii=False,indent=2))
