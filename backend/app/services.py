import mimetypes
import os
import secrets
import smtplib
import zipfile
from datetime import date
from email.message import EmailMessage
from io import BytesIO
from pathlib import Path

from fastapi import HTTPException, UploadFile
from sqlalchemy import func, select

from . import config
from .models import (
    Affiliation,
    Assignment,
    ConferenceSetting,
    ContentItem,
    ExpertKeyword,
    Outbox,
    Paper,
    PaperAuthor,
    PaperKeyword,
    StoredFile,
    Talk,
    User,
    now,
)
from .security import hash_password

STATUS_LABELS = {
    "draft": "保存",
    "submitted": "已提交送审稿",
    "reviewing": "送审中",
    "reviewed": "评审意见已返回",
    "accepted": "已录用",
    "rejected": "未录用",
    "final_submitted": "已提交定稿",
}


def fail(message, status=422):
    raise HTTPException(status, message)


def fields(obj, names):
    return {name: getattr(obj, name) for name in names.split()}


def user_data(user, public=False):
    data = fields(
        user,
        "id name gender title organization department address postal_code homepage biography photo_file_id",
    )
    if not public:
        data.update(fields(user, "email role education phone is_reviewer capacity"))
        data["keywords"] = [fields(k, "zh en") for k in user.keywords]
    return data


def file_data(file):
    return {
        **fields(file, "id kind name mime size created_at"),
        "url": f"/api/files/{file.id}",
    }


def review_data(review):
    return fields(
        review,
        "conformity coverage innovation integrality presentation depth english organization recommendation reject_reasons comments submitted updated_at",
    )


def paper_data(paper, user):
    data = fields(
        paper,
        "id number type title_zh title_en abstract_zh abstract_en status version created_at updated_at submitted_at decision_note",
    )
    data["status_label"] = STATUS_LABELS[paper.status]
    data["keywords"] = [fields(k, "zh en") for k in paper.keywords]
    data["authors"] = [
        {
            **fields(
                a,
                "id name pinyin email postal_code is_first corresponding_order position",
            ),
            "affiliations": [
                fields(f, "organization department postal_code") for f in a.affiliations
            ],
        }
        for a in paper.authors
    ]
    data["files"] = [
        file_data(f)
        for f in paper.files
        if f.kind != "final" or user.role == "admin" or paper.owner_id == user.id
    ]
    can_see_reviews = user.role == "admin" or (
        user.id == paper.owner_id
        and paper.status in ["accepted", "rejected", "final_submitted"]
    )
    data["reviews"] = (
        [
            review_data(a.review)
            for a in paper.assignments
            if a.review and a.review.submitted
        ]
        if can_see_reviews
        else []
    )
    if user.role == "admin":
        data["owner_id"] = paper.owner_id
        data["assignments"] = [assignment_data(a) for a in paper.assignments]
    return data


def assignment_data(a):
    return {
        **fields(a, "id paper_id expert_id published score"),
        "expert_name": a.expert.name,
        "expert_email": a.expert.email,
        "submitted": bool(a.review and a.review.submitted),
    }


def content_data(item):
    return {
        **fields(item, "id kind title body file_id sort_order updated_at"),
        "metadata": item.metadata_,
    }


def settings(db):
    row = db.get(ConferenceSetting, 1)
    if not row:
        fail("请先运行 python -m app.seed 初始化会议", 503)
    return row.data


def queue_mail(db, recipient, subject, body, sensitive=False):
    db.add(Outbox(recipient=recipient, subject=subject, body=body, sensitive=sensitive))


def deliver_mail(db):
    for item in db.scalars(select(Outbox).where(Outbox.status == "pending")).all():
        if config.MAIL_MODE == "local":
            item.status = "local"
            item.error = ""
            continue
        try:
            host = os.getenv("SMTP_HOST", "")
            if not host:
                raise ValueError("尚未配置 SMTP_HOST")
            message = EmailMessage()
            message["From"] = os.getenv("SMTP_FROM", "conference@example.com")
            message["To"] = item.recipient
            message["Subject"] = item.subject
            message.set_content(item.body)
            with smtplib.SMTP(
                host, int(os.getenv("SMTP_PORT", "587")), timeout=8
            ) as smtp:
                if os.getenv("SMTP_STARTTLS", "true").lower() == "true":
                    smtp.starttls()
                if os.getenv("SMTP_USER"):
                    smtp.login(os.environ["SMTP_USER"], os.getenv("SMTP_PASSWORD", ""))
                smtp.send_message(message)
            item.status = "sent"
            item.error = ""
            if item.sensitive:
                item.body = "初始凭据邮件已发送，正文已清除。"
        except Exception as exc:
            item.status = "failed"
            item.error = f"发送失败：{type(exc).__name__}；请检查 SMTP 配置后重试"
    db.commit()


def new_user(db, email, role="author", **kwargs):
    email = str(email).lower()
    if db.scalar(select(User).where(User.email == email)):
        fail(f"邮箱已存在：{email}", 409)
    password = secrets.token_urlsafe(10)
    user = User(email=email, role=role, password_hash=hash_password(password), **kwargs)
    db.add(user)
    db.flush()
    queue_mail(
        db,
        email,
        "会议系统账户已创建",
        f"您好，您的会议系统账号：{email}\n初始密码：{password}\n请登录后补充资料并修改密码。",
        sensitive=True,
    )
    return user


def update_profile(user, payload):
    values = payload.model_dump(exclude={"keywords", "email", "capacity"})
    if user.role != "expert":
        values.pop("is_reviewer", None)
    for key, value in values.items():
        setattr(user, key, value)
    if user.role == "expert":
        user.keywords = [ExpertKeyword(**k.model_dump()) for k in payload.keywords]
        if hasattr(payload, "capacity"):
            user.capacity = payload.capacity


def get_paper(db, paper_id, user, owner=False):
    paper = db.get(Paper, paper_id)
    if not paper:
        fail("论文不存在", 404)
    permitted = paper.owner_id == user.id or (not owner and user.role == "admin")
    if not owner and user.role == "expert":
        permitted |= bool(
            db.scalar(
                select(Assignment.id).where(
                    Assignment.paper_id == paper_id,
                    Assignment.expert_id == user.id,
                    Assignment.published.is_(True),
                )
            )
        )
    if not permitted:
        fail("无权访问这篇论文", 403)
    return paper


def update_paper(db, paper, payload):
    for key, value in payload.model_dump(
        exclude={"version", "keywords", "authors"}
    ).items():
        setattr(paper, key, value)
    paper.keywords = [PaperKeyword(**k.model_dump()) for k in payload.keywords]
    paper.authors.clear()
    for position, item in enumerate(payload.authors, 1):
        author = PaperAuthor(
            position=position, **item.model_dump(exclude={"affiliations"})
        )
        seen = set()
        for affiliation in item.affiliations:
            key = (
                affiliation.organization,
                affiliation.department,
                affiliation.postal_code,
            )
            if key in seen:
                continue
            seen.add(key)
            unit = db.scalar(
                select(Affiliation).where(
                    Affiliation.organization == key[0],
                    Affiliation.department == key[1],
                    Affiliation.postal_code == key[2],
                )
            )
            if not unit:
                unit = Affiliation(**affiliation.model_dump())
                db.add(unit)
                db.flush()
            author.affiliations.append(unit)
        paper.authors.append(author)
    paper.updated_at = now()


def validate_submission(db, paper, user):
    missing = [
        label
        for key, label in [
            ("name", "姓名"),
            ("gender", "性别"),
            ("education", "学历"),
            ("title", "职称"),
            ("phone", "电话"),
            ("organization", "一级单位"),
            ("department", "二级单位"),
            ("postal_code", "邮编"),
        ]
        if not getattr(user, key)
    ]
    if missing:
        fail("请先补充个人资料：" + "、".join(missing))
    if date.today().isoformat() > settings(db)["submission_deadline"]:
        fail("已超过投稿截止日期", 409)
    if not all(
        [
            paper.title_zh.strip(),
            paper.title_en.strip(),
            paper.abstract_zh.strip(),
            paper.abstract_en.strip(),
        ]
    ):
        fail("中英文标题与摘要均为必填项")
    if not 3 <= len(paper.keywords) <= 5:
        fail("请提供 3–5 组中英文关键词")
    if len({k.zh.casefold() for k in paper.keywords}) != len(paper.keywords) or len(
        {k.en.casefold() for k in paper.keywords}
    ) != len(paper.keywords):
        fail("关键词不能重复")
    if not paper.authors:
        fail("至少填写一位作者")
    for author in paper.authors:
        if not all(
            [author.name, author.pinyin, author.postal_code, author.affiliations]
        ):
            fail("每位作者须填写姓名、拼音、邮编及署名单位")
        if any(
            not all([f.organization, f.department, f.postal_code])
            for f in author.affiliations
        ):
            fail("每个署名单位须包含一级单位、二级单位及邮编")
    correspondents = [a for a in paper.authors if a.corresponding_order is not None]
    if not correspondents or any(not a.email for a in correspondents):
        fail("至少设置一位通讯作者，且通讯作者必须填写邮箱")
    if len({a.email.casefold() for a in correspondents}) != len(correspondents):
        fail("不同通讯作者不能使用相同邮箱")
    if sorted(a.corresponding_order for a in correspondents) != list(
        range(1, len(correspondents) + 1)
    ):
        fail("通讯次序须从 1 开始且连续、不能重复")
    if not any(f.kind == "manuscript" for f in paper.files):
        fail("请上传论文正文")


def normalize(value):
    return "".join(value.casefold().split())


def conflict(paper, expert, db):
    if paper.owner_id == expert.id:
        return "投稿人与专家为同一用户"
    owner = db.get(User, paper.owner_id)
    if (
        owner
        and expert.organization
        and normalize(expert.organization) == normalize(owner.organization)
    ):
        return "专家与投稿人同单位"
    for author in paper.authors:
        if author.email and author.email.casefold() == expert.email.casefold():
            return "专家为论文作者"
        if expert.organization and any(
            normalize(f.organization) == normalize(expert.organization)
            for f in author.affiliations
        ):
            return "专家与论文作者同单位"
    return ""


def match_score(paper, expert):
    terms = {normalize(value) for k in expert.keywords for value in (k.zh, k.en)}
    return sum(bool({normalize(k.zh), normalize(k.en)} & terms) for k in paper.keywords)


def workload(db, expert_id):
    return (
        db.scalar(
            select(func.count(Assignment.id)).where(Assignment.expert_id == expert_id)
        )
        or 0
    )


def validate_mapping(db, paper, expert):
    if paper.status != "submitted":
        fail("只能为已提交送审稿分配专家", 409)
    if not expert or expert.role != "expert" or not expert.is_reviewer:
        fail("该用户不是启用的评审专家")
    reason = conflict(paper, expert, db)
    if reason:
        fail(reason)
    if workload(db, expert.id) >= expert.capacity:
        fail("该专家已达到可评审论文数上限")


EXTENSIONS = {
    "manuscript": {".pdf", ".doc", ".docx"},
    "supplement": {".pdf", ".doc", ".docx", ".png", ".jpg", ".jpeg"},
    "final": {".pdf", ".doc", ".docx"},
    "asset": {".pdf", ".doc", ".docx", ".png", ".jpg", ".jpeg", ".ppt", ".pptx"},
    "photo": {".png", ".jpg", ".jpeg"},
}


async def save_upload(db, upload: UploadFile, user_id, kind, paper_id=None):
    name = Path((upload.filename or "file").replace("\\", "/")).name
    if not name or len(name) > 255:
        fail("文件名须为 1–255 个字符")
    ext = Path(name).suffix.lower()
    if ext not in EXTENSIONS.get(kind, set()):
        fail("不支持此格式，允许：" + "、".join(sorted(EXTENSIONS.get(kind, set()))))
    data = await upload.read(config.MAX_FILE_SIZE + 1)
    if not data or len(data) > config.MAX_FILE_SIZE:
        fail("文件不能为空，且单个文件不得超过 10 MiB")
    valid = False
    if ext == ".pdf":
        valid = data.startswith(b"%PDF-")
    elif ext == ".png":
        valid = data.startswith(b"\x89PNG\r\n\x1a\n")
    elif ext in {".jpg", ".jpeg"}:
        valid = data.startswith(b"\xff\xd8\xff")
    elif ext in {".doc", ".ppt"}:
        valid = data.startswith(b"\xd0\xcf\x11\xe0\xa1\xb1\x1a\xe1")
    elif ext in {".docx", ".pptx"}:
        try:
            with zipfile.ZipFile(BytesIO(data)) as archive:
                valid = (
                    "word/document.xml" if ext == ".docx" else "ppt/presentation.xml"
                ) in archive.namelist()
        except zipfile.BadZipFile:
            pass
    if not valid:
        fail("文件内容与扩展名不符，请上传有效文档")
    stored = secrets.token_hex(20) + ext
    path = config.UPLOAD_DIR / stored
    path.write_bytes(data)
    file = StoredFile(
        owner_id=user_id,
        paper_id=paper_id,
        kind=kind,
        name=name,
        storage_name=stored,
        mime=mimetypes.guess_type(name)[0] or "application/octet-stream",
        size=len(data),
    )
    db.add(file)
    try:
        db.flush()
    except Exception:
        path.unlink(missing_ok=True)
        raise
    return file


def is_public_file(db, file):
    if file.paper_id:
        return False
    items = db.scalars(select(ContentItem).where(ContentItem.file_id == file.id)).all()
    for item in items:
        expiry = item.metadata_.get("valid_until", "")
        if item.kind != "notice" or not expiry or expiry >= date.today().isoformat():
            return True
    if db.scalar(select(Talk.id).where(Talk.file_id == file.id)):
        return True
    return bool(
        db.scalar(
            select(User.id).where(User.photo_file_id == file.id, User.role == "expert")
        )
    )


def require_asset(db, file_id, suffixes=None):
    if file_id is None:
        return
    file = db.get(StoredFile, file_id)
    if not file or file.paper_id is not None or file.kind != "asset":
        fail("请选择管理员上传的公共附件")
    if suffixes and Path(file.name).suffix.lower() not in suffixes:
        fail("该栏目附件格式应为：" + "、".join(sorted(suffixes)))
