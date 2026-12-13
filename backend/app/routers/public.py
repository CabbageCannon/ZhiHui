from datetime import date

from fastapi import APIRouter, Depends, Query
from fastapi.responses import FileResponse
from sqlalchemy import select
from sqlalchemy.orm import Session

from .. import config
from ..db import get_db
from ..models import ContentItem, Registration, StoredFile, Talk, Topic, User
from ..schemas import RegistrationInput
from ..security import optional_user
from ..services import (
    content_data,
    fail,
    fields,
    get_paper,
    is_public_file,
    settings,
    user_data,
)

router = APIRouter(tags=["会议门户与附件"])


@router.get("/public/conference")
def conference(db: Session = Depends(get_db)):
    contents = db.scalars(
        select(ContentItem).order_by(ContentItem.sort_order, ContentItem.id)
    ).all()
    contents = [
        c
        for c in contents
        if c.kind != "notice"
        or not c.metadata_.get("valid_until")
        or c.metadata_["valid_until"] >= date.today().isoformat()
    ]
    experts = db.scalars(select(User).where(User.role == "expert")).all()
    return {
        "settings": settings(db),
        "contents": [content_data(c) for c in contents],
        "experts": [user_data(u, public=True) for u in experts],
        "topics": [
            fields(t, "id name introduction max_talks")
            for t in db.scalars(select(Topic)).all()
        ],
        "talks": [
            {
                **fields(t, "id topic_id title abstract scheduled_at location file_id"),
                "expert": user_data(t.expert, public=True),
            }
            for t in db.scalars(select(Talk).order_by(Talk.scheduled_at)).all()
        ],
    }


@router.post("/public/registrations", status_code=201)
def registration(payload: RegistrationInput, db: Session = Depends(get_db)):
    email = str(payload.email).lower()
    if db.scalar(select(Registration.id).where(Registration.email == email)):
        fail("此邮箱已报名，请勿重复提交", 409)
    db.add(Registration(**{**payload.model_dump(), "email": email}))
    db.commit()
    return {"message": "报名成功，期待与您在会议相见"}


@router.get("/files/{file_id}")
def download(
    file_id: int,
    download: bool = Query(False),
    user=Depends(optional_user),
    db: Session = Depends(get_db),
):
    file = db.get(StoredFile, file_id)
    if not file:
        fail("附件不存在", 404)
    if file.paper_id:
        if not user:
            fail("请先登录", 401)
        paper = get_paper(db, file.paper_id, user)
        if file.kind == "final" and user.role != "admin" and paper.owner_id != user.id:
            fail("专家无权访问作者定稿", 403)
    elif not is_public_file(db, file) and (
        not user or (user.role != "admin" and user.id != file.owner_id)
    ):
        fail("无权访问此附件", 403)
    path = config.UPLOAD_DIR / file.storage_name
    if not path.is_file():
        fail("附件文件缺失，请联系管理员", 404)
    return FileResponse(
        path,
        filename=file.name,
        media_type=file.mime,
        content_disposition_type="attachment"
        if download or file.mime not in ["application/pdf", "image/png", "image/jpeg"]
        else "inline",
        headers={
            "X-Content-Type-Options": "nosniff",
            "Cache-Control": "private, no-store",
        },
    )
