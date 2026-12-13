"""幂等初始化：已有会议时不覆盖数据；不提供破坏性的自动重置。"""

import os
import sys

from sqlalchemy import select

from . import config
from .db import Base, SessionLocal, engine
from .models import (
    Assignment,
    ConferenceSetting,
    ContentItem,
    ExpertKeyword,
    Paper,
    StoredFile,
    Talk,
    Topic,
    User,
    now,
)
from .schemas import PaperInput
from .security import hash_password
from .services import update_paper


def sample_pdf(title):
    # 使用 PDF 的标准字体生成真实、可预览的轻量演示附件，不依赖第三方文件。
    stream = f"BT /F1 20 Tf 60 760 Td ({title}) Tj 0 -40 Td /F1 12 Tf (Conference system - demonstration document) Tj 0 -24 Td (Replace this sample with your own academic manuscript.) Tj ET".encode(
        "ascii"
    )
    objects = [
        b"<< /Type /Catalog /Pages 2 0 R >>",
        b"<< /Type /Pages /Kids [3 0 R] /Count 1 >>",
        b"<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Resources << /Font << /F1 4 0 R >> >> /Contents 5 0 R >>",
        b"<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>",
        b"<< /Length "
        + str(len(stream)).encode()
        + b" >>\nstream\n"
        + stream
        + b"\nendstream",
    ]
    result = b"%PDF-1.4\n"
    offsets = [0]
    for i, obj in enumerate(objects, 1):
        offsets.append(len(result))
        result += f"{i} 0 obj\n".encode() + obj + b"\nendobj\n"
    xref = len(result)
    result += f"xref\n0 {len(objects) + 1}\n0000000000 65535 f \n".encode()
    result += b"".join(f"{offset:010} 00000 n \n".encode() for offset in offsets[1:])
    result += f"trailer\n<< /Size {len(objects) + 1} /Root 1 0 R >>\nstartxref\n{xref}\n%%EOF".encode()
    return result


def seed(demo=True):
    Base.metadata.create_all(engine)
    with SessionLocal() as db:
        if db.get(ConferenceSetting, 1):
            print("会议已初始化，保留现有数据。")
            return
        db.add(
            ConferenceSetting(
                id=1,
                data={
                    "name": "全国数据科学与智能计算学术会议",
                    "short_name": "知会 · DSCI 2027",
                    "english_name": "Conference on Data Science & Intelligent Computing",
                    "description": "让数据连接思想，让研究走向未来。会议聚焦数据科学与智能计算的前沿问题，邀请学者、研究人员与产业实践者相聚广州，分享研究成果，探索跨学科合作。",
                    "theme": "数据库系统与数据管理\n人工智能与机器学习\n大数据分析与知识发现\n分布式计算与云原生技术\n数据安全、隐私与可信计算",
                    "requirements": "论文须为未公开发表的原创成果，请使用会议论文模板。\n正文建议 6–10 页，提供中英文标题、摘要和 3–5 组关键词。\n请完整填写所有作者及二级署名单位，明确共同第一作者和通讯次序。\n正文支持 PDF、DOC、DOCX，每个正文或补充附件不超过 10 MiB。\n录用论文需根据评审意见修改，并在定稿截止前提交最终版本。",
                    "submission_deadline": "2027-03-15",
                    "notification_date": "2027-04-10",
                    "final_deadline": "2027-04-25",
                    "start_date": "2027-05-14",
                    "end_date": "2027-05-16",
                    "location": "中国 · 广州",
                    "venue": "广州国际学术交流中心 · 学术报告厅（演示场地）",
                    "accommodation": "建议选择会场周边酒店。参会报名时可勾选住宿协助，组委会将统一联系；系统不处理酒店预订和费用。",
                    "contact_email": "contact@dsci.example.com",
                    "reviewers_per_paper": 2,
                },
            )
        )
        admin_password = (
            os.getenv("ADMIN_PASSWORD", "Admin123!")
            if demo
            else os.environ["ADMIN_PASSWORD"]
        )
        admin = User(
            email=os.getenv("ADMIN_EMAIL", "admin@conference.example.com"),
            name="会议管理员",
            role="admin",
            password_hash=hash_password(admin_password),
        )
        db.add(admin)
        db.flush()
        if not demo:
            db.commit()
            print("已初始化会议与管理员；未生成演示账号。")
            return
        author = User(
            email="author@conference.example.com",
            name="林知远",
            role="author",
            password_hash=hash_password("Author123!"),
            gender="男",
            education="硕士研究生",
            title="学生",
            phone="13800138000",
            organization="南方科技大学（示例）",
            department="计算机科学学院",
            postal_code="518055",
        )
        experts = []
        for i, (name, unit, area) in enumerate(
            [
                ("陈明远", "岭南理工大学（示例）", "数据库系统"),
                ("周若宁", "东海大学（示例）", "机器学习"),
                ("吴思齐", "江城大学（示例）", "数据安全"),
            ],
            1,
        ):
            expert = User(
                email=f"expert{i}@conference.example.com",
                name=name,
                role="expert",
                password_hash=hash_password("Expert123!"),
                gender="女" if i == 2 else "男",
                education="博士",
                title="教授",
                organization=unit,
                department="计算机学院",
                postal_code="510000",
                is_reviewer=True,
                capacity=6,
                homepage="https://example.com",
                biography=f"长期从事{area}、数据管理与智能计算研究。本信息为课程演示资料。",
            )
            expert.keywords = [
                ExpertKeyword(zh="数据库", en="Database"),
                ExpertKeyword(zh="机器学习", en="Machine Learning"),
                ExpertKeyword(zh="数据挖掘", en="Data Mining"),
            ]
            experts.append(expert)
            db.add(expert)
        db.add(author)
        db.flush()
        notice = sample_pdf("DSCI 2027 - Call for Papers")
        path = config.UPLOAD_DIR / "demo-call-for-papers.pdf"
        path.write_bytes(notice)
        resource = StoredFile(
            owner_id=admin.id,
            kind="asset",
            name="会议征文与投稿指南.pdf",
            storage_name=path.name,
            size=len(notice),
            mime="application/pdf",
        )
        db.add(resource)
        db.flush()
        db.add_all(
            [
                ContentItem(
                    kind="notice",
                    title="DSCI 2027 论文征集正式启动",
                    body="欢迎围绕数据管理、机器学习与智能计算投稿。请在提交前核对作者信息与通讯次序。",
                    metadata_={
                        "urgent": True,
                        "valid_until": "2027-05-16",
                        "unit": "DSCI 2027 组委会",
                    },
                    file_id=resource.id,
                ),
                ContentItem(
                    kind="notice",
                    title="关于论文模板与补充材料的说明",
                    body="请使用会议模板撰写论文，补充材料可为 Word、图片或 PDF。每个文件不超过 10 MiB。",
                    metadata_={"valid_until": "2027-05-16", "unit": "学术工作组"},
                ),
                ContentItem(
                    kind="resource",
                    title="会议征文与投稿指南",
                    body="PDF · 投稿说明与论文要求",
                    metadata_={},
                    file_id=resource.id,
                ),
                ContentItem(
                    kind="sponsor",
                    title="岭南理工大学",
                    body="数据科学与工程学院",
                    metadata_={"role": "主办单位", "url": "https://example.com"},
                ),
                ContentItem(
                    kind="sponsor",
                    title="南方数据科学学会",
                    body="学术交流委员会",
                    metadata_={"role": "主办单位", "url": "https://example.com"},
                ),
                ContentItem(
                    kind="sponsor",
                    title="广州智能计算研究院",
                    body="智能计算联合实验室",
                    metadata_={"role": "协办单位", "url": "https://example.com"},
                ),
                ContentItem(
                    kind="schedule",
                    title="会议报到与资料领取",
                    body="领取参会证件与会议资料，完成现场签到。",
                    metadata_={
                        "time": "2027-05-14 14:00–18:00",
                        "location": "交流中心一层大厅",
                    },
                ),
                ContentItem(
                    kind="schedule",
                    title="开幕式与大会主题报告",
                    body="大会开幕式、学术报告与现场问答。",
                    metadata_={
                        "time": "2027-05-15 09:00–12:00",
                        "location": "主报告厅",
                    },
                ),
                ContentItem(
                    kind="schedule",
                    title="专题交流与论文研讨",
                    body="按专题进行论文交流与讨论。",
                    metadata_={
                        "time": "2027-05-15 14:00–17:30",
                        "location": "分论坛 A / B 厅",
                    },
                ),
                ContentItem(
                    kind="schedule",
                    title="青年学者论坛与闭幕",
                    body="青年研究者分享、优秀论文交流与闭幕。",
                    metadata_={
                        "time": "2027-05-16 09:00–12:00",
                        "location": "主报告厅",
                    },
                ),
            ]
        )
        for i, expert in enumerate(experts):
            db.add(
                ContentItem(
                    kind="committee",
                    title=expert.name,
                    body=expert.biography,
                    metadata_={
                        "role": "主席" if i == 0 else "委员会成员",
                        "expert_id": expert.id,
                        "url": expert.homepage,
                    },
                    sort_order=i,
                )
            )
        topic = Topic(
            name="数据与智能的交汇",
            introduction="从可靠的数据系统，到可解释的智能应用。",
            max_talks=4,
        )
        db.add(topic)
        db.flush()
        for i, expert in enumerate(experts):
            db.add(
                Talk(
                    topic_id=topic.id,
                    expert_id=expert.id,
                    title=[
                        "面向智能时代的数据系统",
                        "从数据中发现知识",
                        "可信计算与数据治理",
                    ][i],
                    abstract="探讨数据科学与智能计算的新进展，结合研究案例分享关键问题、方法与未来方向。",
                    scheduled_at=f"2027-05-15 {9 + i:02}:00",
                    location="主报告厅",
                )
            )
        for i, title in enumerate(
            [
                "面向学术场景的多维数据检索方法",
                "基于图结构的知识发现研究",
                "分布式数据管理中的一致性优化",
            ],
            1,
        ):
            paper = Paper(number=f"CONF-2027-DEMO000{i}", owner_id=author.id)
            db.add(paper)
            payload = PaperInput(
                title_zh=title,
                title_en=f"Data Science Research: Demonstration {i}",
                abstract_zh="本文研究学术数据管理中的关键问题，提出一种结合结构化存储与关键词匹配的处理方法，并讨论系统设计与实验验证。此内容为演示数据。",
                abstract_en="This demonstration paper studies data management and keyword matching for academic systems. The design and evaluation methodology are discussed.",
                keywords=[
                    {"zh": "数据库", "en": "Database"},
                    {"zh": "机器学习", "en": "Machine Learning"},
                    {"zh": "数据挖掘", "en": "Data Mining"},
                ],
                authors=[
                    {
                        "name": author.name,
                        "pinyin": "Lin Zhiyuan",
                        "email": author.email,
                        "postal_code": "518055",
                        "is_first": True,
                        "corresponding_order": 1,
                        "affiliations": [
                            {
                                "organization": author.organization,
                                "department": author.department,
                                "postal_code": author.postal_code,
                            }
                        ],
                    }
                ],
            )
            update_paper(db, paper, payload)
            db.flush()
            content = sample_pdf(f"Sample Research Paper {i}")
            filename = f"demo-paper-{i}.pdf"
            (config.UPLOAD_DIR / filename).write_bytes(content)
            db.add(
                StoredFile(
                    owner_id=author.id,
                    paper_id=paper.id,
                    kind="manuscript",
                    name=f"示例论文{i}.pdf",
                    storage_name=filename,
                    mime="application/pdf",
                    size=len(content),
                )
            )
            if i != 2:
                paper.status = "submitted" if i == 1 else "reviewing"
                paper.submitted_at = now()
            if i == 3:
                for expert in experts[:2]:
                    db.add(
                        Assignment(
                            paper_id=paper.id,
                            expert_id=expert.id,
                            published=True,
                            score=3,
                        )
                    )
        db.commit()
        print(
            "初始化完成：管理员、作者、3 位专家、3 篇论文和会议内容。演示账号见 README。"
        )


if __name__ == "__main__":
    seed(demo="--no-demo" not in sys.argv)
