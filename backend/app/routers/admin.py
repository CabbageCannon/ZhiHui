import csv
from io import StringIO
from pathlib import Path
from typing import Literal

from fastapi import APIRouter, Depends, File, Query, UploadFile
from pydantic import ValidationError
from sqlalchemy import func, select
from sqlalchemy.orm import Session

from .. import config
from ..ai_service import analyze_reviews, review_analysis_input
from ..db import get_db
from ..matching import (
    MIN_SIMILARITY,
    EmbeddingUnavailable,
    cosine,
    embed,
    expert_text,
    paper_text,
)
from ..models import (
    Assignment,
    ConferenceSetting,
    ContentItem,
    Outbox,
    Paper,
    Registration,
    StoredFile,
    Talk,
    Topic,
    User,
)
from ..schemas import (
    ContentInput,
    DecisionInput,
    ExpertInput,
    MappingInput,
    ReviewAnalysis,
    Settings,
    TalkInput,
    TopicInput,
)
from ..security import admin_user
from ..services import (
    assignment_data,
    conflict,
    content_data,
    deliver_mail,
    fail,
    fields,
    file_data,
    match_score,
    new_user,
    paper_data,
    queue_mail,
    require_asset,
    save_upload,
    settings,
    update_profile,
    user_data,
    validate_mapping,
    workload,
)

router = APIRouter(
    prefix="/admin", tags=["后台管理"], dependencies=[Depends(admin_user)]
)


@router.get("/stats")
def stats(db: Session = Depends(get_db)):
    counts = dict(
        db.execute(
            select(Paper.status, func.count(Paper.id)).group_by(Paper.status)
        ).all()
    )
    return {
        "papers": sum(counts.values()),
        "by_status": counts,
        "experts": db.scalar(select(func.count(User.id)).where(User.role == "expert")),
        "registrations": db.scalar(select(func.count(Registration.id))),
        "pending_mails": db.scalar(
            select(func.count(Outbox.id)).where(Outbox.status == "failed")
        ),
    }


@router.get("/settings")
def get_settings(db: Session = Depends(get_db)):
    return settings(db)


@router.put("/settings")
def put_settings(payload: Settings, db: Session = Depends(get_db)):
    row = db.get(ConferenceSetting, 1)
    if not row:
        row = ConferenceSetting(id=1)
        db.add(row)
    row.data = payload.model_dump(mode="json")
    db.commit()
    return row.data


@router.get("/experts")
def experts(db: Session = Depends(get_db)):
    return [
        {**user_data(u), "workload": workload(db, u.id)}
        for u in db.scalars(
            select(User).where(User.role == "expert").order_by(User.id)
        ).all()
    ]


@router.post("/experts", status_code=201)
def create_expert(payload: ExpertInput, db: Session = Depends(get_db)):
    expert = new_user(db, payload.email, role="expert")
    update_profile(expert, payload)
    db.commit()
    deliver_mail(db)
    return user_data(expert)


@router.put("/experts/{expert_id}")
def edit_expert(expert_id: int, payload: ExpertInput, db: Session = Depends(get_db)):
    expert = db.get(User, expert_id)
    if not expert or expert.role != "expert":
        fail("专家不存在", 404)
    if str(payload.email).lower() != expert.email:
        fail("账号邮箱不可在资料编辑中修改")
    load = workload(db, expert.id)
    if payload.capacity < load or (load and not payload.is_reviewer):
        fail("不能将容量降到已分配数量以下，已有任务也不能退出评审库", 409)
    update_profile(expert, payload)
    db.commit()
    return user_data(expert)


@router.post("/experts/{expert_id}/photo")
async def expert_photo(
    expert_id: int,
    file: UploadFile = File(...),
    user=Depends(admin_user),
    db: Session = Depends(get_db),
):
    expert = db.get(User, expert_id)
    if not expert or expert.role != "expert":
        fail("专家不存在", 404)
    item = await save_upload(db, file, user.id, "photo")
    expert.photo_file_id = item.id
    db.commit()
    return user_data(expert)


@router.post("/experts/import")
async def import_experts(file: UploadFile = File(...), db: Session = Depends(get_db)):
    data = await file.read(1024 * 1024 + 1)
    if len(data) > 1024 * 1024:
        fail("CSV 不能超过 1 MiB")
    try:
        reader = csv.DictReader(StringIO(data.decode("utf-8-sig")))
        mapping = {
            "姓名": "name",
            "邮箱": "email",
            "工作单位": "organization",
            "二级单位": "department",
            "性别": "gender",
            "学历": "education",
            "职称": "title",
            "联系电话": "phone",
            "通讯地址": "address",
            "邮编": "postal_code",
            "个人网址": "homepage",
            "专家简介": "biography",
            "可评审论文数": "capacity",
            "关键词": "keywords",
        }
        validated = []
        seen = set()
        for line, row in enumerate(reader, 2):
            if line > 1001:
                fail("每次最多导入 1000 位专家")
            values = {
                mapping.get(k, k): v
                for k, v in row.items()
                if k and v is not None and v.strip()
            }
            raw = values.pop("keywords", "")
            values["keywords"] = [
                {"zh": pair.split("|")[0].strip(), "en": pair.split("|")[1].strip()}
                for pair in raw.split(";")
                if pair.strip()
            ]
            payload = ExpertInput(**values)
            email = str(payload.email).lower()
            if email in seen or db.scalar(select(User.id).where(User.email == email)):
                fail(f"第 {line} 行邮箱重复：{email}", 409)
            seen.add(email)
            validated.append(payload)
    except (
        UnicodeDecodeError,
        csv.Error,
        ValidationError,
        IndexError,
        ValueError,
    ) as exc:
        fail(
            f"CSV 格式错误：请使用 UTF-8；关键词格式为 中文|English;中文|English。{str(exc)[:250]}"
        )
    if not validated:
        fail("CSV 中没有可导入的专家")
    for payload in validated:
        expert = new_user(db, payload.email, role="expert")
        update_profile(expert, payload)
    db.commit()
    deliver_mail(db)
    return {
        "message": f"已导入 {len(validated)} 位专家，账户邮件已处理",
        "count": len(validated),
    }


@router.get("/papers")
def papers(
    q: str = "",
    status: str = "",
    offset: int = Query(0, ge=0),
    limit: int = Query(50, ge=1, le=100),
    user=Depends(admin_user),
    db: Session = Depends(get_db),
):
    query = select(Paper)
    if q:
        query = query.where(
            Paper.title_zh.contains(q)
            | Paper.title_en.contains(q)
            | Paper.number.contains(q)
        )
    if status:
        query = query.where(Paper.status == status)
    total = db.scalar(select(func.count()).select_from(query.subquery()))
    rows = db.scalars(query.order_by(Paper.id.desc()).offset(offset).limit(limit)).all()
    return {"items": [paper_data(p, user) for p in rows], "total": total}


@router.post("/papers/{paper_id}/ai-analysis", response_model=ReviewAnalysis)
def ai_analysis(paper_id: int, db: Session = Depends(get_db)):
    paper = db.get(Paper, paper_id)
    if not paper:
        fail("论文不存在", 404)
    if paper.status != "reviewed":
        fail("论文须处于评审意见已返回、待录用决定的状态", 409)
    assignments = [assignment for assignment in paper.assignments if assignment.published]
    if not assignments or not all(a.review and a.review.submitted for a in assignments):
        fail("须等待所有已分配专家提交评审后再生成分析", 409)
    payload = review_analysis_input(paper, assignments, db.get(User, paper.owner_id))
    db.close()
    return analyze_reviews(payload)


@router.post("/papers/{paper_id}/decision")
def decision(paper_id: int, payload: DecisionInput, db: Session = Depends(get_db)):
    paper = db.get(Paper, paper_id)
    if not paper:
        fail("论文不存在", 404)
    if paper.status != "reviewed":
        fail("须等待全部评审意见返回后再决定录用", 409)
    paper.status = "accepted" if payload.accepted else "rejected"
    paper.decision_note = payload.note
    owner = db.get(User, paper.owner_id)
    queue_mail(
        db,
        owner.email,
        f"论文录用结果 · {paper.number}",
        f"您的论文《{paper.title_zh}》：{'已录用' if payload.accepted else '未录用'}。\n{payload.note}\n请登录系统查看匿名评审意见。",
    )
    db.commit()
    deliver_mail(db)
    return {"message": "结果已发布，通知邮件已处理"}


@router.get("/assignments")
def assignments(db: Session = Depends(get_db)):
    return [
        assignment_data(a)
        for a in db.scalars(select(Assignment).order_by(Assignment.id)).all()
    ]


@router.post("/assignments/auto")
def auto_assign(
    strategy: Literal["keyword", "vector"] = "keyword", db: Session = Depends(get_db)
):
    papers = db.scalars(
        select(Paper)
        .where(Paper.status == "submitted")
        .order_by(Paper.submitted_at, Paper.id)
    ).all()
    experts = db.scalars(
        select(User).where(User.role == "expert", User.is_reviewer.is_(True))
    ).all()
    required = settings(db)["reviewers_per_paper"]
    papers = [paper for paper in papers if len(paper.assignments) < required]
    loads = {expert.id: workload(db, expert.id) for expert in experts}
    experts = [expert for expert in experts if loads[expert.id] < expert.capacity]
    warnings = []
    paper_vectors = {}
    expert_vectors = {}
    if strategy == "vector" and papers:
        vector_experts = [expert for expert in experts if expert.keywords]
        if vector_experts:
            try:
                vectors = iter(
                    embed(
                        [paper_text(paper) for paper in papers]
                        + [expert_text(expert) for expert in vector_experts]
                    )
                )
                paper_vectors = {paper.id: next(vectors) for paper in papers}
                expert_vectors = {expert.id: next(vectors) for expert in vector_experts}
            except EmbeddingUnavailable:
                strategy = "keyword"
                warnings.append(
                    f"无法使用本地向量模型 {config.OLLAMA_EMBEDDING_MODEL}，本次已改用关键词匹配。"
                )

    created = []
    for paper in papers:
        existing = {a.expert_id for a in paper.assignments}
        candidates = []
        for expert in experts:
            if (
                expert.id in existing
                or loads[expert.id] >= expert.capacity
                or conflict(paper, expert, db)
            ):
                continue
            hits = match_score(paper, expert)
            similarity = None
            if strategy == "vector":
                if expert.id not in expert_vectors:
                    continue
                similarity = cosine(paper_vectors[paper.id], expert_vectors[expert.id])
                if similarity < MIN_SIMILARITY:
                    continue
            elif hits == 0:
                continue
            candidates.append((similarity, hits, expert))
        candidates.sort(
            key=lambda row: (
                -row[0] if row[0] is not None else 0,
                -row[1],
                loads[row[2].id],
                row[2].id,
            )
        )
        need = required - len(existing)
        chosen = candidates[:need]
        for similarity, hits, expert in chosen:
            item = Assignment(paper_id=paper.id, expert_id=expert.id, score=hits)
            db.add(item)
            created.append((item, similarity))
            loads[expert.id] += 1
        if len(chosen) < need:
            criteria = "语义相似度" if strategy == "vector" else "关键词"
            warnings.append(
                f"{paper.number}：还缺 {need - len(chosen)} 位专家，请检查{criteria}、利益冲突或评审容量，或手动调整。"
            )
    db.commit()
    label = "向量" if strategy == "vector" else "关键词"
    return {
        "message": f"{label}匹配新增 {len(created)} 条未发布映射，已有映射保留。",
        "warnings": warnings,
        "strategy": strategy,
        "similarities": {
            item.id: round(score, 3) for item, score in created if score is not None
        },
    }


@router.post("/assignments", status_code=201)
def add_assignment(payload: MappingInput, db: Session = Depends(get_db)):
    paper = db.get(Paper, payload.paper_id)
    expert = db.get(User, payload.expert_id)
    if not paper:
        fail("论文不存在", 404)
    if db.scalar(
        select(Assignment.id).where(
            Assignment.paper_id == paper.id, Assignment.expert_id == payload.expert_id
        )
    ):
        fail("此映射已存在", 409)
    validate_mapping(db, paper, expert)
    if len(paper.assignments) >= settings(db)["reviewers_per_paper"]:
        fail("该论文已达到要求评审人数，请先删除草案中要替换的映射")
    item = Assignment(
        paper_id=paper.id, expert_id=expert.id, score=match_score(paper, expert)
    )
    db.add(item)
    db.commit()
    return assignment_data(item)


@router.delete("/assignments/{assignment_id}")
def delete_assignment(assignment_id: int, db: Session = Depends(get_db)):
    item = db.get(Assignment, assignment_id)
    if not item:
        fail("映射不存在", 404)
    if item.published:
        fail("已发布映射不可删除", 409)
    db.delete(item)
    db.commit()
    return {"message": "草案映射已删除"}


@router.post("/assignments/publish")
def publish(db: Session = Depends(get_db)):
    draft = db.scalars(select(Assignment).where(Assignment.published.is_(False))).all()
    if not draft:
        fail("没有可发布的草案")
    required = settings(db)["reviewers_per_paper"]
    paper_ids = {a.paper_id for a in draft}
    for paper_id in paper_ids:
        paper = db.get(Paper, paper_id)
        if paper.status != "submitted" or len(paper.assignments) != required:
            fail(f"{paper.number}：需恰好 {required} 位专家才能发布", 409)
        for item in paper.assignments:
            if (
                not item.expert.is_reviewer
                or conflict(paper, item.expert, db)
                or workload(db, item.expert_id) > item.expert.capacity
            ):
                fail(f"{paper.number}：存在利益冲突、禁用专家或容量超限，请调整", 409)
    for item in draft:
        item.published = True
        paper = db.get(Paper, item.paper_id)
        paper.status = "reviewing"
        queue_mail(
            db,
            item.expert.email,
            f"新的评审任务 · {paper.number}",
            f"请登录专家工作台评审《{paper.title_zh}》。",
        )
    db.commit()
    deliver_mail(db)
    return {"message": f"已发布 {len(draft)} 条评审任务"}


@router.get("/contents")
def contents(db: Session = Depends(get_db)):
    return [
        content_data(c)
        for c in db.scalars(
            select(ContentItem).order_by(ContentItem.sort_order, ContentItem.id)
        ).all()
    ]


def set_content(db, row, payload):
    suffixes = {
        "notice": {".pdf"},
        "sponsor": {".jpg", ".jpeg", ".png"},
        "committee": {".jpg", ".jpeg", ".png"},
    }
    require_asset(db, payload.file_id, suffixes.get(payload.kind))
    if payload.metadata.get("expert_id"):
        expert = db.get(User, payload.metadata["expert_id"])
        if not expert or expert.role != "expert":
            fail("委员会成员绑定的专家不存在")
    for key, value in payload.model_dump(exclude={"metadata"}).items():
        setattr(row, key, value)
    row.metadata_ = payload.metadata


@router.post("/contents", status_code=201)
def create_content(payload: ContentInput, db: Session = Depends(get_db)):
    row = ContentItem()
    set_content(db, row, payload)
    db.add(row)
    db.commit()
    return content_data(row)


@router.put("/contents/{item_id}")
def edit_content(item_id: int, payload: ContentInput, db: Session = Depends(get_db)):
    row = db.get(ContentItem, item_id)
    if not row:
        fail("内容不存在", 404)
    set_content(db, row, payload)
    db.commit()
    return content_data(row)


@router.delete("/contents/{item_id}")
def delete_content(item_id: int, db: Session = Depends(get_db)):
    row = db.get(ContentItem, item_id)
    if not row:
        fail("内容不存在", 404)
    db.delete(row)
    db.commit()
    return {"message": "内容已删除"}


@router.post("/files", status_code=201)
async def upload_asset(
    file: UploadFile = File(...),
    user=Depends(admin_user),
    db: Session = Depends(get_db),
):
    item = await save_upload(db, file, user.id, "asset")
    db.commit()
    return file_data(item)


@router.get("/files")
def assets(db: Session = Depends(get_db)):
    return [
        file_data(f)
        for f in db.scalars(
            select(StoredFile)
            .where(StoredFile.kind == "asset")
            .order_by(StoredFile.id.desc())
        ).all()
    ]


@router.get("/topics")
def topics(db: Session = Depends(get_db)):
    return [
        fields(t, "id name introduction max_talks")
        for t in db.scalars(select(Topic)).all()
    ]


@router.post("/topics", status_code=201)
def create_topic(payload: TopicInput, db: Session = Depends(get_db)):
    row = Topic(**payload.model_dump())
    db.add(row)
    db.commit()
    return fields(row, "id name introduction max_talks")


@router.put("/topics/{topic_id}")
def edit_topic(topic_id: int, payload: TopicInput, db: Session = Depends(get_db)):
    row = db.get(Topic, topic_id)
    if not row:
        fail("专题不存在", 404)
    if payload.max_talks < len(row.talks):
        fail("报告数量上限不能小于已有报告数")
    for key, value in payload.model_dump().items():
        setattr(row, key, value)
    db.commit()
    return fields(row, "id name introduction max_talks")


@router.delete("/topics/{topic_id}")
def delete_topic(topic_id: int, db: Session = Depends(get_db)):
    row = db.get(Topic, topic_id)
    if not row:
        fail("专题不存在", 404)
    db.delete(row)
    db.commit()
    return {"message": "专题及其报告已删除"}


def set_talk(db, row, payload):
    topic = db.get(Topic, payload.topic_id)
    expert = db.get(User, payload.expert_id)
    if not topic or not expert or expert.role != "expert":
        fail("请选择存在的专题及报告专家")
    if len([t for t in topic.talks if t.id != row.id]) >= topic.max_talks:
        fail("该专题报告数已达上限")
    require_asset(db, payload.file_id, {".ppt", ".pptx", ".pdf"})
    for key, value in payload.model_dump().items():
        setattr(row, key, value)


@router.get("/talks")
def talks(db: Session = Depends(get_db)):
    return [
        fields(t, "id topic_id expert_id title abstract scheduled_at location file_id")
        for t in db.scalars(select(Talk)).all()
    ]


@router.post("/talks", status_code=201)
def create_talk(payload: TalkInput, db: Session = Depends(get_db)):
    row = Talk()
    set_talk(db, row, payload)
    db.add(row)
    db.commit()
    return fields(
        row, "id topic_id expert_id title abstract scheduled_at location file_id"
    )


@router.put("/talks/{talk_id}")
def edit_talk(talk_id: int, payload: TalkInput, db: Session = Depends(get_db)):
    row = db.get(Talk, talk_id)
    if not row:
        fail("报告不存在", 404)
    set_talk(db, row, payload)
    db.commit()
    return fields(
        row, "id topic_id expert_id title abstract scheduled_at location file_id"
    )


@router.delete("/talks/{talk_id}")
def delete_talk(talk_id: int, db: Session = Depends(get_db)):
    row = db.get(Talk, talk_id)
    if not row:
        fail("报告不存在", 404)
    db.delete(row)
    db.commit()
    return {"message": "报告已删除"}


@router.get("/registrations")
def registrations(db: Session = Depends(get_db)):
    return [
        fields(r, "id name email organization phone accommodation created_at")
        for r in db.scalars(select(Registration).order_by(Registration.id.desc())).all()
    ]


@router.get("/outbox")
def outbox(db: Session = Depends(get_db)):
    rows = db.scalars(select(Outbox).order_by(Outbox.id.desc()).limit(200)).all()
    return {
        "mode": config.MAIL_MODE,
        "items": [
            {
                **fields(m, "id recipient subject status error created_at"),
                "body": m.body
                if config.MAIL_MODE == "local" or not m.sensitive
                else "凭据邮件正文仅在本地演示模式可查看。",
            }
            for m in rows
        ],
    }


@router.post("/outbox/{mail_id}/retry")
def retry_mail(mail_id: int, db: Session = Depends(get_db)):
    item = db.get(Outbox, mail_id)
    if not item:
        fail("邮件不存在", 404)
    if item.status not in ["failed", "local"]:
        fail("此邮件不需要重试")
    item.status = "pending"
    db.commit()
    deliver_mail(db)
    return {"message": "邮件已重新处理", "status": item.status}
