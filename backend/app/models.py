from datetime import UTC, datetime

from sqlalchemy import (
    Boolean,
    CheckConstraint,
    Column,
    DateTime,
    ForeignKey,
    Integer,
    JSON,
    String,
    Text,
    UniqueConstraint,
)
from sqlalchemy.orm import relationship

from .db import Base


def now():
    return datetime.now(UTC).replace(tzinfo=None)


class User(Base):
    __tablename__ = "users"
    id = Column(Integer, primary_key=True)
    email = Column(String(254), unique=True, nullable=False, index=True)
    password_hash = Column(String(256), nullable=False)
    role = Column(String(16), nullable=False, default="author")
    name = Column(String(100), nullable=False, default="")
    gender = Column(String(20), default="")
    education = Column(String(100), default="")
    title = Column(String(100), default="")
    phone = Column(String(40), default="")
    organization = Column(String(200), default="")
    department = Column(String(200), default="")
    address = Column(String(300), default="")
    postal_code = Column(String(20), default="")
    homepage = Column(String(500), default="")
    biography = Column(Text, default="")
    photo_file_id = Column(
        Integer, ForeignKey("files.id", ondelete="SET NULL"), nullable=True
    )
    is_reviewer = Column(Boolean, default=False, nullable=False)
    capacity = Column(Integer, default=5, nullable=False)
    created_at = Column(DateTime, default=now, nullable=False)
    keywords = relationship(
        "ExpertKeyword", cascade="all, delete-orphan", order_by="ExpertKeyword.id"
    )
    __table_args__ = (
        CheckConstraint("role IN ('author','expert','admin')", name="ck_user_role"),
        CheckConstraint("capacity BETWEEN 1 AND 100", name="ck_expert_capacity"),
    )


class LoginSession(Base):
    __tablename__ = "sessions"
    id = Column(Integer, primary_key=True)
    token_hash = Column(String(64), unique=True, nullable=False)
    user_id = Column(
        Integer, ForeignKey("users.id", ondelete="CASCADE"), nullable=False
    )
    expires_at = Column(DateTime, nullable=False)


class ExpertKeyword(Base):
    __tablename__ = "expert_keywords"
    id = Column(Integer, primary_key=True)
    user_id = Column(
        Integer, ForeignKey("users.id", ondelete="CASCADE"), nullable=False, index=True
    )
    zh = Column(String(100), nullable=False)
    en = Column(String(100), nullable=False)


class Paper(Base):
    __tablename__ = "papers"
    id = Column(Integer, primary_key=True)
    number = Column(String(40), unique=True, nullable=False)
    owner_id = Column(Integer, ForeignKey("users.id"), nullable=False, index=True)
    type = Column(String(50), default="研究论文", nullable=False)
    title_zh = Column(String(500), default="", nullable=False)
    title_en = Column(String(500), default="", nullable=False)
    abstract_zh = Column(Text, default="", nullable=False)
    abstract_en = Column(Text, default="", nullable=False)
    status = Column(String(24), default="draft", nullable=False, index=True)
    version = Column(Integer, default=1, nullable=False)
    created_at = Column(DateTime, default=now, nullable=False)
    updated_at = Column(DateTime, default=now, onupdate=now, nullable=False)
    submitted_at = Column(DateTime, nullable=True)
    decision_note = Column(Text, default="")
    keywords = relationship(
        "PaperKeyword", cascade="all, delete-orphan", order_by="PaperKeyword.id"
    )
    authors = relationship(
        "PaperAuthor", cascade="all, delete-orphan", order_by="PaperAuthor.position"
    )
    files = relationship(
        "StoredFile", cascade="all, delete-orphan", foreign_keys="StoredFile.paper_id"
    )
    assignments = relationship("Assignment", cascade="all, delete-orphan")
    __table_args__ = (
        CheckConstraint(
            "status IN ('draft','submitted','reviewing','reviewed','accepted','rejected','final_submitted')",
            name="ck_paper_status",
        ),
    )
    __mapper_args__ = {"version_id_col": version}


class PaperKeyword(Base):
    __tablename__ = "paper_keywords"
    id = Column(Integer, primary_key=True)
    paper_id = Column(
        Integer, ForeignKey("papers.id", ondelete="CASCADE"), nullable=False
    )
    zh = Column(String(100), nullable=False)
    en = Column(String(100), nullable=False)


class PaperAuthor(Base):
    __tablename__ = "paper_authors"
    id = Column(Integer, primary_key=True)
    paper_id = Column(
        Integer, ForeignKey("papers.id", ondelete="CASCADE"), nullable=False
    )
    position = Column(Integer, nullable=False)
    name = Column(String(100), default="", nullable=False)
    pinyin = Column(String(150), default="")
    email = Column(String(254), default="")
    postal_code = Column(String(20), default="")
    is_first = Column(Boolean, default=False, nullable=False)
    corresponding_order = Column(Integer, nullable=True)
    affiliations = relationship(
        "Affiliation", secondary="author_affiliations", order_by="Affiliation.id"
    )
    __table_args__ = (
        CheckConstraint("position > 0", name="ck_author_position"),
        CheckConstraint(
            "corresponding_order IS NULL OR corresponding_order > 0",
            name="ck_corresponding_order",
        ),
    )


class Affiliation(Base):
    __tablename__ = "affiliations"
    id = Column(Integer, primary_key=True)
    organization = Column(String(200), nullable=False)
    department = Column(String(200), nullable=False)
    postal_code = Column(String(20), nullable=False)
    __table_args__ = (UniqueConstraint("organization", "department", "postal_code"),)


class AuthorAffiliation(Base):
    __tablename__ = "author_affiliations"
    author_id = Column(
        Integer, ForeignKey("paper_authors.id", ondelete="CASCADE"), primary_key=True
    )
    affiliation_id = Column(Integer, ForeignKey("affiliations.id"), primary_key=True)


class StoredFile(Base):
    __tablename__ = "files"
    id = Column(Integer, primary_key=True)
    owner_id = Column(Integer, ForeignKey("users.id"), nullable=False)
    paper_id = Column(
        Integer, ForeignKey("papers.id", ondelete="CASCADE"), nullable=True, index=True
    )
    kind = Column(String(20), nullable=False)
    name = Column(String(255), nullable=False)
    storage_name = Column(String(80), unique=True, nullable=False)
    mime = Column(String(100), nullable=False)
    size = Column(Integer, nullable=False)
    created_at = Column(DateTime, default=now, nullable=False)

    __table_args__ = (
        CheckConstraint("size > 0 AND size <= 10485760", name="ck_file_size"),
    )


class Assignment(Base):
    __tablename__ = "assignments"
    id = Column(Integer, primary_key=True)
    paper_id = Column(
        Integer, ForeignKey("papers.id", ondelete="CASCADE"), nullable=False, index=True
    )
    expert_id = Column(Integer, ForeignKey("users.id"), nullable=False, index=True)
    published = Column(Boolean, default=False, nullable=False)
    score = Column(Integer, default=0, nullable=False)
    created_at = Column(DateTime, default=now, nullable=False)
    expert = relationship("User")
    review = relationship("Review", cascade="all, delete-orphan", uselist=False)
    __table_args__ = (UniqueConstraint("paper_id", "expert_id"),)


class Review(Base):
    __tablename__ = "reviews"
    id = Column(Integer, primary_key=True)
    assignment_id = Column(
        Integer,
        ForeignKey("assignments.id", ondelete="CASCADE"),
        unique=True,
        nullable=False,
    )
    conformity = Column(String(40), default="")
    coverage = Column(String(40), default="")
    innovation = Column(String(40), default="")
    integrality = Column(String(40), default="")
    presentation = Column(String(40), default="")
    depth = Column(String(40), default="")
    english = Column(String(40), default="")
    organization = Column(String(40), default="")
    recommendation = Column(String(40), default="")
    reject_reasons = Column(JSON, default=list)
    comments = Column(Text, default="")
    submitted = Column(Boolean, default=False, nullable=False)
    updated_at = Column(DateTime, default=now, onupdate=now, nullable=False)


class ConferenceSetting(Base):
    __tablename__ = "conference_settings"
    id = Column(Integer, primary_key=True, default=1)
    data = Column(JSON, nullable=False)


class ContentItem(Base):
    __tablename__ = "content_items"
    id = Column(Integer, primary_key=True)
    kind = Column(String(30), nullable=False, index=True)
    title = Column(String(300), nullable=False)
    body = Column(Text, default="")
    metadata_ = Column("metadata", JSON, default=dict)
    file_id = Column(
        Integer, ForeignKey("files.id", ondelete="SET NULL"), nullable=True
    )
    sort_order = Column(Integer, default=0, nullable=False)
    updated_at = Column(DateTime, default=now, onupdate=now, nullable=False)


class Topic(Base):
    __tablename__ = "topics"
    id = Column(Integer, primary_key=True)
    name = Column(String(200), nullable=False)
    introduction = Column(Text, default="")
    max_talks = Column(Integer, default=3, nullable=False)
    talks = relationship("Talk", cascade="all, delete-orphan")


class Talk(Base):
    __tablename__ = "talks"
    id = Column(Integer, primary_key=True)
    topic_id = Column(
        Integer, ForeignKey("topics.id", ondelete="CASCADE"), nullable=False
    )
    expert_id = Column(Integer, ForeignKey("users.id"), nullable=False)
    title = Column(String(300), nullable=False)
    abstract = Column(Text, default="")
    scheduled_at = Column(String(100), default="")
    location = Column(String(200), default="")
    file_id = Column(
        Integer, ForeignKey("files.id", ondelete="SET NULL"), nullable=True
    )
    expert = relationship("User")


class Registration(Base):
    __tablename__ = "registrations"
    id = Column(Integer, primary_key=True)
    name = Column(String(100), nullable=False)
    email = Column(String(254), unique=True, nullable=False)
    organization = Column(String(250), nullable=False)
    phone = Column(String(40), nullable=False)
    accommodation = Column(Boolean, default=False, nullable=False)
    created_at = Column(DateTime, default=now, nullable=False)


class Outbox(Base):
    __tablename__ = "outbox"
    id = Column(Integer, primary_key=True)
    recipient = Column(String(254), nullable=False)
    subject = Column(String(300), nullable=False)
    body = Column(Text, nullable=False)
    sensitive = Column(Boolean, default=False, nullable=False)
    status = Column(String(20), default="pending", nullable=False)
    error = Column(Text, default="")
    created_at = Column(DateTime, default=now, nullable=False)
