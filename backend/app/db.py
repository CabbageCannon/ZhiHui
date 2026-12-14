from sqlalchemy import create_engine, event
from sqlalchemy.orm import DeclarativeBase, sessionmaker

from .config import DATABASE_URL

# 继承父类提供的ORM映射和表结构管理能力
class Base(DeclarativeBase):
    pass

# 创建数据库引擎Engine
engine = create_engine(
    DATABASE_URL,
    connect_args={"check_same_thread": False}
    if DATABASE_URL.startswith("sqlite")
    else {},
    pool_pre_ping=True, # 从连接池取出连接时，会先检查这个连接是否仍然有效，失效就重新建立连接
)
if DATABASE_URL.startswith("sqlite"):

    # 这个引擎每建立一个新的底层数据库连接时，执行（监听）
    @event.listens_for(engine, "connect")
    def sqlite_foreign_keys(connection, _):
        connection.execute("PRAGMA foreign_keys=ON") # sqlite默认不开启外键约束，这里主动开启

# session工厂
SessionLocal = sessionmaker(bind=engine, expire_on_commit=False)


def get_db():
    with SessionLocal() as db:
        yield db
