from fastapi import APIRouter, Depends
from sqlalchemy import select
from sqlalchemy.orm import Session

from ..db import get_db
from ..models import Assignment, Paper, Review, User, now
from ..schemas import REVIEW_OPTIONS, ReviewInput
from ..security import expert_user
from ..services import deliver_mail, fail, paper_data, queue_mail, review_data

router = APIRouter(prefix="/reviews", tags=["专家评审"])


@router.get("/options")
def options(user=Depends(expert_user)):
    return REVIEW_OPTIONS


@router.get("")
def tasks(user=Depends(expert_user), db: Session = Depends(get_db)):
    assignments = db.scalars(
        select(Assignment)
        .where(Assignment.expert_id == user.id, Assignment.published.is_(True))
        .order_by(Assignment.id.desc())
    ).all()
    return [
        {
            "id": a.id,
            "paper": paper_data(db.get(Paper, a.paper_id), user),
            "review": review_data(a.review) if a.review else None,
        }
        for a in assignments
    ]


@router.put("/{assignment_id}")
def save_review(
    assignment_id: int,
    payload: ReviewInput,
    user=Depends(expert_user),
    db: Session = Depends(get_db),
):
    assignment = db.get(Assignment, assignment_id)
    if not assignment or assignment.expert_id != user.id or not assignment.published:
        fail("评审任务不存在或尚未发布", 404)
    paper = db.get(Paper, assignment.paper_id)
    if paper.status != "reviewing":
        fail("该论文当前不处于送审中", 409)
    if assignment.review and assignment.review.submitted:
        fail("已提交的评审不可修改", 409)
    if not assignment.review:
        assignment.review = Review()
    for key, value in payload.model_dump(exclude={"submit"}).items():
        setattr(assignment.review, key, value)
    assignment.review.submitted = payload.submit
    assignment.review.updated_at = now()
    db.flush()
    if payload.submit:
        published = [a for a in paper.assignments if a.published]
        if all(a.review and a.review.submitted for a in published):
            paper.status = "reviewed"
            for admin in db.scalars(select(User).where(User.role == "admin")).all():
                queue_mail(
                    db,
                    admin.email,
                    f"评审意见已齐 · {paper.number}",
                    f"论文《{paper.title_zh}》的全部专家意见已返回，请决定录用结果。",
                )
    db.commit()
    deliver_mail(db)
    return review_data(assignment.review)
