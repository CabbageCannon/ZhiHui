import secrets
from datetime import date

from fastapi import APIRouter, Depends, File, Query, UploadFile
from sqlalchemy import func, select
from sqlalchemy.orm import Session

from .. import config
from ..db import get_db
from ..models import Paper, now
from ..schemas import PaperInput
from ..security import current_user
from ..services import (
    fail,
    file_data,
    get_paper,
    paper_data,
    queue_mail,
    deliver_mail,
    save_upload,
    settings,
    update_paper,
    validate_submission,
)

router = APIRouter(prefix="/papers", tags=["作者投稿"])


@router.get("")
def list_papers(
    q: str = "",
    status: str = "",
    offset: int = Query(0, ge=0),
    limit: int = Query(50, ge=1, le=100),
    user=Depends(current_user),
    db: Session = Depends(get_db),
):
    filters = [Paper.owner_id == user.id]
    if q:
        filters.append(
            Paper.title_zh.contains(q)
            | Paper.title_en.contains(q)
            | Paper.number.contains(q)
        )
    if status:
        filters.append(Paper.status == status)
    total = db.scalar(select(func.count(Paper.id)).where(*filters))
    rows = db.scalars(
        select(Paper)
        .where(*filters)
        .order_by(Paper.id.desc())
        .offset(offset)
        .limit(limit)
    ).all()
    return {"items": [paper_data(p, user) for p in rows], "total": total}


@router.post("", status_code=201)
def create_paper(
    payload: PaperInput, user=Depends(current_user), db: Session = Depends(get_db)
):
    if user.role != "author":
        fail("请使用作者账号投稿", 403)
    paper = Paper(
        number=f"CONF-{date.today().year}-{secrets.token_hex(4).upper()}",
        owner_id=user.id,
    )
    db.add(paper)
    update_paper(db, paper, payload)
    db.commit()
    return paper_data(paper, user)


@router.get("/{paper_id}")
def detail(paper_id: int, user=Depends(current_user), db: Session = Depends(get_db)):
    return paper_data(get_paper(db, paper_id, user), user)


@router.put("/{paper_id}")
def edit_paper(
    paper_id: int,
    payload: PaperInput,
    user=Depends(current_user),
    db: Session = Depends(get_db),
):
    paper = get_paper(db, paper_id, user, owner=True)
    if paper.status != "draft":
        fail("已提交论文不可修改元信息", 409)
    if payload.version != paper.version:
        fail("论文已被更新，请刷新后再编辑", 409)
    update_paper(db, paper, payload)
    db.commit()
    return paper_data(paper, user)


@router.delete("/{paper_id}")
def delete_paper(
    paper_id: int, user=Depends(current_user), db: Session = Depends(get_db)
):
    paper = get_paper(db, paper_id, user, owner=True)
    if paper.status != "draft":
        fail("仅允许删除草稿", 409)
    paths = [config.UPLOAD_DIR / f.storage_name for f in paper.files]
    db.delete(paper)
    db.commit()
    for path in paths:
        path.unlink(missing_ok=True)
    return {"message": "草稿已删除"}


@router.post("/{paper_id}/submit")
def submit_paper(
    paper_id: int, user=Depends(current_user), db: Session = Depends(get_db)
):
    paper = get_paper(db, paper_id, user, owner=True)
    if paper.status != "draft":
        fail("论文已提交，请勿重复操作", 409)
    validate_submission(db, paper, user)
    paper.status = "submitted"
    paper.submitted_at = now()
    queue_mail(
        db,
        user.email,
        f"投稿成功 · {paper.number}",
        f"论文《{paper.title_zh}》已提交送审，请等待评审结果。",
    )
    db.commit()
    deliver_mail(db)
    return paper_data(paper, user)


@router.post("/{paper_id}/files")
async def upload(
    paper_id: int,
    kind: str = Query("supplement", pattern="^(manuscript|supplement|final)$"),
    file: UploadFile = File(...),
    user=Depends(current_user),
    db: Session = Depends(get_db),
):
    paper = get_paper(db, paper_id, user, owner=True)
    if kind == "final":
        if paper.status != "accepted":
            fail("仅已录用论文可提交定稿", 409)
        if date.today().isoformat() > settings(db)["final_deadline"]:
            fail("已超过定稿提交截止日期", 409)
    elif paper.status != "draft":
        fail("提交后不可修改送审附件", 409)
    item = await save_upload(db, file, user.id, kind, paper.id)
    # 正文只保留一个当前送审文件；定稿使用独立 kind 保留送审版本。
    removed = []
    if kind == "manuscript":
        for old in list(paper.files):
            if old.kind == "manuscript" and old.id != item.id:
                removed.append(config.UPLOAD_DIR / old.storage_name)
                db.delete(old)
    if kind == "final":
        paper.status = "final_submitted"
        queue_mail(
            db, user.email, "定稿提交成功", f"论文 {paper.number} 的定稿已收到。"
        )
    paper.updated_at = now()
    db.commit()
    for path in removed:
        path.unlink(missing_ok=True)
    if kind == "final":
        deliver_mail(db)
    return file_data(item)


@router.delete("/{paper_id}/files/{file_id}")
def remove_file(
    paper_id: int,
    file_id: int,
    user=Depends(current_user),
    db: Session = Depends(get_db),
):
    paper = get_paper(db, paper_id, user, owner=True)
    if paper.status != "draft":
        fail("提交后不可删除附件", 409)
    item = next((f for f in paper.files if f.id == file_id), None)
    if not item:
        fail("附件不存在", 404)
    path = config.UPLOAD_DIR / item.storage_name
    db.delete(item)
    paper.updated_at = now()
    db.commit()
    path.unlink(missing_ok=True)
    return {"message": "附件已删除"}
