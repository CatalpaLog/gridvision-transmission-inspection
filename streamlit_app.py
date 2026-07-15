from __future__ import annotations

import hashlib
import hmac
import io
import json
import os
import sys
import tempfile
from datetime import datetime
from pathlib import Path
from typing import Any

import cv2
import numpy as np
import pandas as pd
import streamlit as st
from PIL import Image, ImageDraw, ImageEnhance, ImageFilter, ImageFont

ROOT = Path(__file__).resolve().parent
DATASET_DIR = ROOT / "data" / "power-inspection-evidence-v2"
MANIFEST_PATH = DATASET_DIR / "manifest.json"
REGION_REPORT_PATH = ROOT / "mlops" / "artifacts" / "region-detector" / "training_report.json"
RISK_REPORT_PATH = ROOT / "mlops" / "artifacts" / "risk-baseline" / "training_report.json"
YOLO_REPORT_PATH = ROOT / "mlops" / "artifacts" / "yolo-detector" / "training_report.json"
ARCHITECTURE_SVG = ROOT / "docs" / "03_ARCHITECTURE" / "diagrams" / "system-architecture.svg"
COPYRIGHT_TEXT = "© 2026 CatalpaLog 版权所有 · 未经授权不得修改、复制、分发或商用"
AUTH_USERS_PATH = ROOT / "backend" / "data" / "auth-users.json"
DEMO_ACCOUNTS_PATH = ROOT / "config" / "demo-accounts.json"
ROLE_PAGE_ACCESS = {
    "inspector": ["产品总览", "数据与样本", "报告与工单"],
    "team_lead": ["产品总览", "数据与样本", "智能复核", "报告与工单"],
    "operations_manager": ["产品总览", "数据与样本", "智能复核", "模型验收", "报告与工单"],
    "ai_admin": ["产品总览", "数据与样本", "智能复核", "模型验收"],
    "auditor": ["产品总览", "报告与工单"],
}
ROLE_LABELS = {"inspector": "一线巡检员", "team_lead": "班组长", "operations_manager": "运维主管", "ai_admin": "AI管理员", "auditor": "安全审计员"}

sys.path.insert(0, str(ROOT / "inference_service"))
from infer import infer as run_region_inference  # noqa: E402

st.set_page_config(
    page_title="输电巡检智能运营平台",
    page_icon="⚡",
    layout="wide",
    initial_sidebar_state="expanded",
)

st.markdown(
    """
<style>
:root { --brand: #2563eb; --ink: #0f172a; --muted: #64748b; }
.stApp { background: #f4f7fb; color: var(--ink); }
.block-container { padding-top: 1.5rem; padding-bottom: 5rem; max-width: 1500px; }
[data-testid="stSidebar"] { background: #0f172a; }
[data-testid="stSidebar"] * { color: #e2e8f0; }
[data-testid="stSidebar"] .stRadio label { border-radius: 12px; padding: .45rem .6rem; }
.hero { background: linear-gradient(135deg,#0f172a,#1e3a8a); color: white; border-radius: 24px; padding: 28px 30px; margin-bottom: 18px; box-shadow: 0 18px 55px rgba(15,23,42,.18); }
.hero h1 { margin: 0 0 8px; font-size: 2rem; }
.hero p { margin: 0; color: #dbeafe; font-size: 1rem; }
.metric-card { background:white; border:1px solid #e2e8f0; border-radius:18px; padding:18px; min-height:126px; box-shadow:0 10px 30px rgba(15,23,42,.05); }
.metric-label { color:#64748b; font-size:.85rem; font-weight:700; }
.metric-value { font-size:1.85rem; font-weight:900; color:#0f172a; margin-top:8px; }
.metric-help { color:#64748b; font-size:.78rem; margin-top:5px; }
.flow { display:flex; gap:8px; flex-wrap:wrap; align-items:center; }
.flow span { background:#eff6ff; color:#1d4ed8; border:1px solid #bfdbfe; border-radius:999px; padding:8px 12px; font-weight:800; }
.flow b { color:#94a3b8; }
.panel { background:white; border:1px solid #e2e8f0; border-radius:20px; padding:20px; box-shadow:0 10px 30px rgba(15,23,42,.05); }
.status-ok { display:inline-block; padding:5px 10px; border-radius:999px; background:#dcfce7; color:#047857; font-weight:800; }
.status-block { display:inline-block; padding:5px 10px; border-radius:999px; background:#fee2e2; color:#b91c1c; font-weight:800; }
.status-warn { display:inline-block; padding:5px 10px; border-radius:999px; background:#ffedd5; color:#c2410c; font-weight:800; }
.copy-footer { position:fixed; left:18px; bottom:16px; z-index:999; width:max-content; max-width:calc(100vw - 36px); text-align:left; background:rgba(255,255,255,.96); border:1px solid rgba(148,163,184,.28); border-radius:999px; padding:9px 14px; color:#475569; font-size:.78rem; font-weight:800; box-shadow:0 12px 28px rgba(15,23,42,.12); backdrop-filter:blur(10px); }
.small-note { color:#64748b; font-size:.82rem; }
</style>
""",
    unsafe_allow_html=True,
)


def read_json(path: Path, default: Any) -> Any:
    try:
        return json.loads(path.read_text("utf-8"))
    except Exception:
        return default


def load_auth_users() -> list[dict[str, Any]]:
    demo = read_json(DEMO_ACCOUNTS_PATH, {})
    if demo.get("mode") == "public-demo":
        fixed = str(demo.get("commonPassword", ""))
        return [{**item, "active": True, "passwordPlain": fixed} for item in demo.get("accounts", [])]
    raw = os.environ.get("STREAMLIT_AUTH_USERS_JSON", "").strip()
    if not raw:
        try:
            raw = str(st.secrets.get("STREAMLIT_AUTH_USERS_JSON", "")).strip()
        except Exception:
            raw = ""
    if raw:
        try:
            users = json.loads(raw)
            return users if isinstance(users, list) else []
        except Exception:
            return []
    return read_json(AUTH_USERS_PATH, [])


def verify_password(password: str, record: dict[str, Any]) -> bool:
    if record.get("passwordPlain") is not None:
        return hmac.compare_digest(str(password), str(record.get("passwordPlain")))
    data = record.get("password") or {}
    if data.get("algorithm") != "pbkdf2-sha256":
        return False
    try:
        expected = bytes.fromhex(str(data.get("hash", "")))
        actual = hashlib.pbkdf2_hmac(
            "sha256",
            password.encode("utf-8"),
            str(data.get("salt", "")).encode("utf-8"),
            int(data.get("iterations", 210000)),
            dklen=len(expected),
        )
        return bool(expected) and hmac.compare_digest(actual, expected)
    except Exception:
        return False

def footer() -> None:
    """渲染页面底部说明。"""
    st.markdown(
        """
        <div style="
            margin-top: 32px;
            padding-top: 16px;
            border-top: 1px solid #e5e7eb;
            text-align: center;
            color: #94a3b8;
            font-size: 13px;
        ">
            GridVision 输电巡检智能运营平台 · 公开示例环境
        </div>
        """,
        unsafe_allow_html=True,
    )
def require_streamlit_login() -> dict[str, Any]:
    if st.session_state.get("auth_user"):
        return st.session_state.auth_user
    users = load_auth_users()
    demo = read_json(DEMO_ACCOUNTS_PATH, {})
    demo_password = str(demo.get('commonPassword', '123456'))
    st.markdown('<div class="hero"><h1>输电巡检智能运营平台</h1><p>身份认证、角色授权与高危操作留痕</p></div>', unsafe_allow_html=True)
    left, center, right = st.columns([1, 1.1, 1])
    with center:
        with st.form("secure_login"):
            username = st.text_input("用户名", max_chars=80)
            password = st.text_input("密码", type="password")
            submitted = st.form_submit_button("安全登录", type="primary", use_container_width=True)
        if submitted:
            user = next((item for item in users if str(item.get("username", "")).lower() == username.strip().lower() and item.get("active", True)), None)
            if user and verify_password(password, user):
                st.session_state.auth_user = {
                    "id": user.get("id"), "username": user.get("username"), "displayName": user.get("displayName"),
                    "roleKey": user.get("roleKey"), "role": ROLE_LABELS.get(user.get("roleKey"), user.get("roleKey")),
                    "team": user.get("team", ""), "region": user.get("region", ""),
                }
                st.session_state.login_failures = 0
                st.rerun()
            else:
                st.session_state.login_failures = int(st.session_state.get("login_failures", 0)) + 1
                st.error("用户名或密码错误。")
        st.info(f"固定体验密码：`{demo_password}`")
        st.caption("账号：inspector / teamlead / manager / aiadmin / auditor。不同账号对应不同角色权限。")
    footer()
    st.stop()


def role_can(*roles: str) -> bool:
    return st.session_state.get("auth_user", {}).get("roleKey") in roles


@st.cache_data(show_spinner=False)
def load_manifest() -> list[dict[str, Any]]:
    return read_json(MANIFEST_PATH, [])


@st.cache_data(show_spinner=False)
def load_reports() -> dict[str, Any]:
    return {
        "region": read_json(REGION_REPORT_PATH, {}),
        "risk": read_json(RISK_REPORT_PATH, {}),
        "yolo": read_json(YOLO_REPORT_PATH, {}),
    }


def sample_file(sample: dict[str, Any]) -> Path:
    return ROOT / str(sample.get("imageUrl", "")).lstrip("/")


def sample_display_name(sample: dict[str, Any]) -> str:
    source = sample.get("sourceName") or sample.get("source") or "系统数据"
    label = "风险候选" if sample.get("riskLabel") else "正常/困难负样本"
    return f"{sample.get('id')}｜{source}｜{label}"


def init_state() -> None:
    defaults = {
        "current_sample_id": "strong_dn_000",
        "uploaded_bytes": None,
        "uploaded_name": None,
        "inference": None,
        "issues": [],
        "final_level": "未定级",
        "report_status": "DRAFT",
        "work_order_status": "NOT_CREATED",
        "audit_log": [],
        "auth_user": None,
        "login_failures": 0,
    }
    for key, value in defaults.items():
        if key not in st.session_state:
            st.session_state[key] = value


init_state()
auth_user = require_streamlit_login()
manifest = load_manifest()
reports = load_reports()
manifest_by_id = {str(row.get("id")): row for row in manifest}


def current_image() -> tuple[Image.Image, dict[str, Any]]:
    if st.session_state.uploaded_bytes:
        img = Image.open(io.BytesIO(st.session_state.uploaded_bytes)).convert("RGB")
        meta = {
            "id": "uploaded-session-image",
            "sourceName": "会话上传素材",
            "labelStrength": "unreviewed",
            "split": "session",
            "riskLabel": None,
            "objects": [],
        }
        return img, meta
    sample = manifest_by_id.get(st.session_state.current_sample_id) or (manifest[0] if manifest else {})
    path = sample_file(sample)
    if not path.exists():
        return Image.new("RGB", (960, 540), "#111827"), sample
    return Image.open(path).convert("RGB"), sample


def cv_from_pil(image: Image.Image) -> np.ndarray:
    return cv2.cvtColor(np.asarray(image), cv2.COLOR_RGB2BGR)


def pil_from_cv(image: np.ndarray) -> Image.Image:
    return Image.fromarray(cv2.cvtColor(image, cv2.COLOR_BGR2RGB))


def transform_image(image: Image.Image, mode: str, darkness: int = 78) -> Image.Image:
    bgr = cv_from_pil(image)
    if mode == "原始图像":
        return image
    if mode == "红外伪彩":
        gray = cv2.cvtColor(bgr, cv2.COLOR_BGR2GRAY)
        return pil_from_cv(cv2.applyColorMap(gray, cv2.COLORMAP_INFERNO))
    if mode == "细节增强":
        lab = cv2.cvtColor(bgr, cv2.COLOR_BGR2LAB)
        l, a, b = cv2.split(lab)
        l = cv2.createCLAHE(clipLimit=2.3, tileGridSize=(8, 8)).apply(l)
        merged = cv2.cvtColor(cv2.merge((l, a, b)), cv2.COLOR_LAB2BGR)
        sharp = cv2.addWeighted(merged, 1.35, cv2.GaussianBlur(merged, (0, 0), 1.2), -0.35, 0)
        return pil_from_cv(sharp)
    if mode == "低照度增强":
        hsv = cv2.cvtColor(bgr, cv2.COLOR_BGR2HSV)
        h, s, v = cv2.split(hsv)
        v = cv2.createCLAHE(clipLimit=3.0, tileGridSize=(8, 8)).apply(v)
        enhanced = cv2.cvtColor(cv2.merge((h, s, v)), cv2.COLOR_HSV2BGR)
        gamma = np.power(np.clip(enhanced / 255.0, 0, 1), 0.72) * 255
        return pil_from_cv(gamma.astype(np.uint8))
    if mode == "夜间场景模拟":
        arr = np.asarray(image).astype(np.float32) / 255.0
        exposure = max(0.08, 1.0 - darkness / 100.0)
        arr *= exposure
        arr[..., 0] *= 0.72
        arr[..., 1] *= 0.88
        arr[..., 2] *= 1.25
        h, w = arr.shape[:2]
        yy, xx = np.mgrid[-1:1:complex(h), -1:1:complex(w)]
        vignette = np.clip(1 - 0.48 * (xx * xx + yy * yy), 0.35, 1.0)[..., None]
        rng = np.random.default_rng(20260714)
        noise = rng.normal(0, 0.012, arr.shape)
        arr = np.clip(arr * vignette + noise, 0, 1)
        return Image.fromarray((arr * 255).astype(np.uint8))
    return image


def run_inference_for_image(image: Image.Image) -> dict[str, Any]:
    suffix = ".jpg"
    with tempfile.NamedTemporaryFile(suffix=suffix, delete=False) as tmp:
        image.save(tmp.name, format="JPEG", quality=95)
        path = Path(tmp.name)
    try:
        return run_region_inference(path)
    finally:
        path.unlink(missing_ok=True)


def draw_boxes(image: Image.Image, boxes: list[dict[str, Any]], ground_truth: list[dict[str, Any]] | None = None) -> Image.Image:
    canvas = image.copy()
    draw = ImageDraw.Draw(canvas)
    w, h = canvas.size
    for box in ground_truth or []:
        pct = box.get("bboxPct", {})
        x1 = pct.get("x", 0) / 100 * w
        y1 = pct.get("y", 0) / 100 * h
        x2 = x1 + pct.get("w", 0) / 100 * w
        y2 = y1 + pct.get("h", 0) / 100 * h
        draw.rectangle((x1, y1, x2, y2), outline="#22c55e", width=max(2, w // 350))
    for box in boxes:
        x1 = box.get("x", 0) / 100 * w
        y1 = box.get("y", 0) / 100 * h
        x2 = x1 + box.get("w", 0) / 100 * w
        y2 = y1 + box.get("h", 0) / 100 * h
        draw.rectangle((x1, y1, x2, y2), outline="#ef4444", width=max(3, w // 280))
        label = f"{box.get('label','异常候选')} {box.get('confidence',0):.1f}%"
        top = max(0, y1 - 22)
        draw.rectangle((x1, top, min(w, x1 + max(120, len(label) * 10)), y1), fill="#ef4444")
        draw.text((x1 + 4, top + 3), label, fill="white")
    return canvas



def issue_is_complete(issue: dict[str, Any]) -> bool:
    required = [issue.get("问题名称", ""), issue.get("问题部位", ""), issue.get("风险原因", ""), issue.get("处置建议", "")]
    return all(str(value).strip() and not str(value).strip().startswith("待") for value in required)


def append_audit(action: str, detail: str) -> None:
    st.session_state.audit_log.insert(
        0,
        {"时间": datetime.now().strftime("%H:%M:%S"), "操作": action, "说明": detail},
    )


def footer() -> None:
    st.markdown(f'<div class="copy-footer">{COPYRIGHT_TEXT}</div>', unsafe_allow_html=True)


def hero(title: str, subtitle: str) -> None:
    st.markdown(f'<div class="hero"><h1>{title}</h1><p>{subtitle}</p></div>', unsafe_allow_html=True)


with st.sidebar:
    st.markdown("## ⚡ 输电巡检平台")
    st.caption("智能复核 · 模型验收 · 交付闭环")
    st.markdown(f"**{auth_user.get('displayName')}**")
    st.caption(f"{auth_user.get('role')}｜{auth_user.get('team') or auth_user.get('region')}")
    pages = ROLE_PAGE_ACCESS.get(auth_user.get("roleKey"), ["产品总览"])
    page = st.radio("导航", pages, label_visibility="collapsed")
    if st.button("安全退出", use_container_width=True):
        st.session_state.auth_user = None
        st.rerun()
    st.divider()
    st.markdown("**运行模式**")
    st.success("Streamlit 展示环境")
    st.caption("核心链路独立运行，不依赖 Node/Vite 服务。")


if page == "产品总览":
    hero("输电巡检智能运营平台", "连接巡检任务、视觉证据、模型输出、人工决策、报告签发与整改闭环")
    counts = {
        "独立公开图像": len([x for x in manifest if not x.get("parentId")]),
        "可浏览样本": len(manifest),
        "强框标注图像": len([x for x in manifest if x.get("labelStrength") == "strong_box"]),
        "业务核心节点": 8,
    }
    cols = st.columns(4)
    for col, (label, value) in zip(cols, counts.items()):
        col.markdown(
            f'<div class="metric-card"><div class="metric-label">{label}</div><div class="metric-value">{value}</div><div class="metric-help">当前系统基准工作区</div></div>',
            unsafe_allow_html=True,
        )
    st.markdown("### 端到端业务链")
    st.markdown(
        '<div class="flow"><span>任务创建</span><b>→</b><span>航线规划</span><b>→</b><span>素材入库</span><b>→</b><span>智能复核</span><b>→</b><span>报告门禁</span><b>→</b><span>工单派发</span><b>→</b><span>复验关闭</span><b>→</b><span>审计归档</span></div>',
        unsafe_allow_html=True,
    )
    st.markdown("### 三层决策机制")
    c1, c2, c3 = st.columns(3)
    c1.info("**模型原始输出**\n\n候选区域、原始分数、模型版本、输入 Hash 与耗时。")
    c2.warning("**规则与资产风险**\n\n设备台账、历史缺陷、SLA、环境与业务阈值。")
    c3.success("**人工最终结论**\n\n问题说明、责任角色、正式等级、报告与工单。")
    if ARCHITECTURE_SVG.exists():
        with st.expander("查看系统架构图"):
            st.image(str(ARCHITECTURE_SVG), width="stretch")

elif page == "数据与样本":
    hero("数据与样本工作区", "按数据版本、标注强度、数据切分和业务状态管理训练与验收证据")
    source_options = ["全部"] + sorted({str(x.get("sourceName") or x.get("source")) for x in manifest})
    c1, c2, c3 = st.columns([1.4, 1, 1])
    source_filter = c1.selectbox("数据组", source_options)
    strength_filter = c2.selectbox("标注强度", ["全部", "strong_box", "weak_image", "pending_review", "derived"])
    risk_filter = c3.selectbox("业务标签", ["全部", "风险候选", "正常/困难负样本"])
    rows = []
    for item in manifest:
        source = str(item.get("sourceName") or item.get("source"))
        strength = str(item.get("labelStrength"))
        risk = "风险候选" if item.get("riskLabel") else "正常/困难负样本"
        if source_filter != "全部" and source != source_filter:
            continue
        if strength_filter != "全部" and strength != strength_filter:
            continue
        if risk_filter != "全部" and risk != risk_filter:
            continue
        rows.append(
            {
                "样本ID": item.get("id"),
                "数据组": source,
                "切分": item.get("split"),
                "标注强度": strength,
                "业务标签": risk,
                "对象数": len(item.get("objects") or []),
                "复核状态": item.get("reviewStatus"),
            }
        )
    st.dataframe(pd.DataFrame(rows), width="stretch", hide_index=True, height=360)
    st.markdown("### 样本预览")
    selected_id = st.selectbox("选择样本", [x.get("id") for x in manifest], format_func=lambda x: sample_display_name(manifest_by_id[x]))
    selected = manifest_by_id[selected_id]
    img = Image.open(sample_file(selected)).convert("RGB")
    preview = draw_boxes(img, [], selected.get("objects"))
    c1, c2 = st.columns([1.6, 1])
    c1.image(preview, caption=f"{selected_id}｜绿色框为已登记标注", width="stretch")
    with c2:
        st.markdown('<div class="panel">', unsafe_allow_html=True)
        st.write("**数据版本**", "v2.0.0-public-evidence")
        st.write("**切分**", selected.get("split"))
        st.write("**标注强度**", selected.get("labelStrength"))
        st.write("**对象数量**", len(selected.get("objects") or []))
        st.write("**图像 Hash**", str(selected.get("sha256", ""))[:16] + "…")
        if st.button("送入智能复核", type="primary", width="stretch"):
            st.session_state.current_sample_id = selected_id
            st.session_state.uploaded_bytes = None
            st.session_state.inference = None
            st.session_state.issues = []
            append_audit("选择复核素材", selected_id)
            st.success("已载入智能复核工作区，请在左侧进入“智能复核”。")
        st.markdown('</div>', unsafe_allow_html=True)

elif page == "智能复核":
    hero("智能复核工作台", "模型候选、观察模式、人工问题说明与正式定级相互独立并完整留痕")
    top1, top2 = st.columns([1.25, 1])
    with top1:
        available_ids = [x.get("id") for x in manifest]
        default_index = available_ids.index(st.session_state.current_sample_id) if st.session_state.current_sample_id in available_ids else 0
        sample_id = st.selectbox("系统素材", available_ids, index=default_index, format_func=lambda x: sample_display_name(manifest_by_id[x]))
        if sample_id != st.session_state.current_sample_id:
            st.session_state.current_sample_id = sample_id
            st.session_state.uploaded_bytes = None
            st.session_state.inference = None
            st.session_state.issues = []
    with top2:
        uploaded = st.file_uploader("上传新素材（JPG/PNG）", type=["jpg", "jpeg", "png"])
        if uploaded is not None:
            payload = uploaded.getvalue()
            digest = hashlib.sha256(payload).hexdigest()
            if digest != st.session_state.get("uploaded_digest"):
                st.session_state.uploaded_bytes = payload
                st.session_state.uploaded_name = uploaded.name
                st.session_state.uploaded_digest = digest
                st.session_state.inference = None
                st.session_state.issues = []
                append_audit("上传素材", uploaded.name)
    image, meta = current_image()
    c1, c2 = st.columns([1, 1])
    mode = c1.radio("观察模式", ["原始图像", "红外伪彩", "细节增强", "低照度增强", "夜间场景模拟"], horizontal=True)
    darkness = c2.slider("夜间黑暗强度", 55, 95, 78, disabled=mode != "夜间场景模拟")
    transformed = transform_image(image, mode, darkness)
    show_gt = st.toggle("显示已登记标注（绿色框）", value=False, disabled=not bool(meta.get("objects")))
    boxes = (st.session_state.inference or {}).get("boxes", [])
    annotated = draw_boxes(transformed, boxes, meta.get("objects") if show_gt else None)
    left, right = st.columns([1.8, 1])
    with left:
        st.image(annotated, caption=f"{meta.get('id')}｜{mode}", width="stretch")
    with right:
        if st.button("运行当前素材推理", type="primary", width="stretch", disabled=not role_can("team_lead", "operations_manager", "ai_admin")):
            with st.spinner("正在执行图像推理…"):
                st.session_state.inference = run_inference_for_image(image)
                st.session_state.issues = [
                    {
                        "问题名称": box.get("label", "异常候选区域"),
                        "问题部位": "待人工确认",
                        "风险原因": "待补充异常现象及风险依据",
                        "处置建议": "安排人工复核",
                    }
                    for box in st.session_state.inference.get("boxes", [])
                ]
                append_audit("运行模型推理", meta.get("id", "uploaded"))
            st.rerun()
        result = st.session_state.inference
        if result:
            st.markdown('<span class="status-ok">推理已完成</span>', unsafe_allow_html=True)
            st.metric("模型原始分数", f"{result.get('confidence', 0):.1f}%")
            st.write("**预测结果**", result.get("prediction"))
            st.write("**候选框**", len(result.get("boxes", [])))
            st.write("**推理耗时**", f"{result.get('latencyMs', 0):.2f} ms")
            st.write("**输入 Hash**", str(result.get("input", {}).get("sha256", ""))[:16] + "…")
        else:
            st.info("运行推理后显示模型原始输出。")

    st.markdown("### 人工问题说明")
    if not st.session_state.inference:
        st.warning("请先运行推理，再填写人工问题说明。")
    else:
        issues = st.session_state.issues
        for index, issue in enumerate(issues):
            with st.expander(f"问题 {index + 1}｜{issue.get('问题名称')}", expanded=True):
                issue["问题名称"] = st.text_input("问题名称", issue.get("问题名称", ""), key=f"issue_name_{index}")
                issue["问题部位"] = st.text_input("问题部位", issue.get("问题部位", ""), key=f"issue_part_{index}")
                issue["风险原因"] = st.text_area("异常现象与风险原因", issue.get("风险原因", ""), key=f"issue_reason_{index}")
                issue["处置建议"] = st.text_area("处置建议", issue.get("处置建议", ""), key=f"issue_action_{index}")
        with st.expander("人工补充问题"):
            n = st.text_input("自定义问题名称")
            p = st.text_input("问题部位", key="manual_part")
            r = st.text_area("异常现象与风险原因", key="manual_reason")
            a = st.text_area("处置建议", key="manual_action")
            if st.button("添加人工问题", disabled=not role_can("team_lead", "operations_manager")):
                if all([n.strip(), p.strip(), r.strip(), a.strip()]):
                    st.session_state.issues.append({"问题名称": n, "问题部位": p, "风险原因": r, "处置建议": a})
                    append_audit("人工补充问题", n)
                    st.rerun()
                else:
                    st.error("问题名称、部位、风险原因和处置建议均需填写。")
        complete = bool(issues) and all(issue_is_complete(issue) for issue in issues)
        st.session_state.final_level = st.selectbox("人工最终等级", ["未定级", "一般", "严重", "危急"], index=["未定级", "一般", "严重", "危急"].index(st.session_state.final_level))
        high_risk_allowed = role_can("operations_manager") or st.session_state.final_level not in ["严重", "危急"]
        if complete and st.session_state.final_level != "未定级" and high_risk_allowed:
            st.success("问题说明完整，可进入报告门禁。")
            if st.button("确认结论并进入报告门禁", type="primary", disabled=not role_can("team_lead", "operations_manager")):
                st.session_state.report_status = "READY"
                append_audit("确认人工结论", st.session_state.final_level)
        else:
            if st.session_state.final_level in ["严重", "危急"] and not role_can("operations_manager"):
                st.warning("严重或危急缺陷必须由运维主管确认。")
            else:
                st.warning("需完成问题说明并选择正式等级，方可进入报告门禁。")

elif page == "模型验收":
    hero("模型验收中心", "以数据血缘、关键召回、场景覆盖、环境一致性和人工兜底共同决定模型准入")
    region = reports.get("region", {})
    yolo = reports.get("yolo", {})
    risk_runs = reports.get("risk", {}).get("runs", [])
    st.markdown("### 模型注册表")
    rows = []
    if risk_runs:
        run = risk_runs[-1]
        cross = run.get("crossSource", {})
        rows.append({"模型": "图像风险分类基线", "任务": "image_classification", "Precision": cross.get("precision"), "Recall": cross.get("recall"), "状态": "DRAFT"})
    rows.append({"模型": region.get("modelName", "区域候选检测"), "任务": "object_detection", "Precision": region.get("test", {}).get("precision"), "Recall": region.get("test", {}).get("recall"), "状态": "BLOCKED"})
    rows.append({"模型": yolo.get("modelName", "YOLO11n Detector"), "任务": "object_detection", "Precision": yolo.get("test", {}).get("precision"), "Recall": yolo.get("test", {}).get("recall"), "状态": yolo.get("status", "ARCHIVED")})
    st.dataframe(pd.DataFrame(rows), width="stretch", hide_index=True)
    st.markdown("### 准入门禁")
    gate_rows = [
        {"检查项": "关键缺陷 Recall", "阈值": "≥ 0.95", "当前": "未达到", "结果": "阻断"},
        {"检查项": "整体 Recall", "阈值": "≥ 0.90", "当前": "未达到", "结果": "阻断"},
        {"检查项": "数据与模型血缘", "阈值": "完整", "当前": "已登记", "结果": "通过"},
        {"检查项": "客户现场数据验证", "阈值": "完成", "当前": "未完成", "结果": "阻断"},
        {"检查项": "人工复核与回退", "阈值": "已配置", "当前": "已配置", "结果": "通过"},
    ]
    st.dataframe(pd.DataFrame(gate_rows), width="stretch", hide_index=True)
    st.markdown('<span class="status-block">准入结论：BLOCKED，不允许进入受控部署</span>', unsafe_allow_html=True)
    st.caption("模型失败结果作为数据缺口和治理门禁的真实输入，不自动包装为可发布能力。")
    curve = ROOT / "mlops" / "artifacts" / "yolo-detector" / "gridvision-yolo11n-v2" / "results.png"
    if curve.exists():
        with st.expander("查看训练曲线与制品"):
            st.image(str(curve), width="stretch")

elif page == "报告与工单":
    hero("报告与整改闭环", "只有证据、问题说明和人工等级完整时，报告才能发布并生成现场处置工单")
    ready = st.session_state.report_status == "READY"
    left, right = st.columns(2)
    with left:
        st.markdown("### 报告质量门禁")
        checks = [
            ("已运行模型推理", bool(st.session_state.inference)),
            ("问题说明完整", bool(st.session_state.issues) and all(issue_is_complete(x) for x in st.session_state.issues)),
            ("人工最终等级已确认", st.session_state.final_level != "未定级"),
            ("报告状态可发布", ready),
        ]
        for name, ok in checks:
            st.write(("✅" if ok else "⛔") + " " + name)
        if ready:
            if st.button("发布正式报告", type="primary", width="stretch", disabled=not role_can("operations_manager")):
                st.session_state.report_status = "PUBLISHED"
                append_audit("发布正式报告", st.session_state.final_level)
                st.rerun()
        if st.session_state.report_status == "PUBLISHED":
            st.markdown('<span class="status-ok">报告已发布</span>', unsafe_allow_html=True)
            report_payload = {
                "reportId": "RPT-DEMO-001",
                "material": st.session_state.current_sample_id if not st.session_state.uploaded_bytes else st.session_state.uploaded_name,
                "modelInference": st.session_state.inference,
                "issues": st.session_state.issues,
                "finalLevel": st.session_state.final_level,
                "status": "PUBLISHED",
                "generatedAt": datetime.now().isoformat(timespec="seconds"),
            }
            st.download_button("下载报告 JSON", json.dumps(report_payload, ensure_ascii=False, indent=2), file_name="inspection_report.json", mime="application/json", width="stretch")
    with right:
        st.markdown("### 整改工单")
        if st.session_state.report_status != "PUBLISHED":
            st.info("正式报告发布后方可派发工单。")
        else:
            team = st.selectbox("责任班组", ["输电运检一班", "输电运检二班", "应急抢修班"])
            sla = st.selectbox("整改时限", ["4小时", "24小时", "7日内"])
            can_dispatch = role_can("operations_manager") or (role_can("team_lead") and st.session_state.final_level not in ["严重", "危急"])
            if st.button("生成并派发工单", type="primary", width="stretch", disabled=not can_dispatch):
                st.session_state.work_order_status = "DISPATCHED"
                append_audit("派发整改工单", f"{team} / {sla}")
                st.rerun()
            if st.session_state.work_order_status == "DISPATCHED":
                st.markdown('<span class="status-ok">工单已派发</span>', unsafe_allow_html=True)
                st.write("**工单编号** WO-DEMO-001")
                st.write("**责任班组**", team)
                st.write("**整改时限**", sla)
                st.write("**复验要求** 上传整改前后对比图并由复核角色验收")
    st.markdown("### 审计记录")
    if st.session_state.audit_log:
        st.dataframe(pd.DataFrame(st.session_state.audit_log), width="stretch", hide_index=True)
    else:
        st.caption("尚无操作记录。")

footer()
