"""只打包自己编写的源文件；从任意工作目录运行均可。"""

from pathlib import Path
from zipfile import ZIP_DEFLATED, ZipFile

ROOT = Path(__file__).resolve().parents[1]
OUTPUT = ROOT / "deliverables" / "会议系统源码.zip"


def source_files():
    roots = [
        "backend/app",
        "backend/tests",
        "frontend/src",
        "frontend/public",
        "scripts",
        "docs",
    ]
    allowed = {
        ".py",
        ".ts",
        ".tsx",
        ".css",
        ".json",
        ".html",
        ".md",
        ".txt",
        ".csv",
        ".sql",
        ".ps1",
        ".svg",
        ".png",
        ".jpg",
    }
    for name in [
        "README.md",
        ".gitignore",
        "backend/requirements.txt",
        "backend/requirements-lock.txt",
        "backend/.env.example",
        "frontend/package.json",
        "frontend/package-lock.json",
        "frontend/tsconfig.json",
        "frontend/vite.config.ts",
        "frontend/index.html",
    ]:
        yield ROOT / name
    for name in roots:
        for path in (ROOT / name).rglob("*"):
            if (
                path.is_file()
                and path.suffix.lower() in allowed
                and not any(
                    part in {"__pycache__", "node_modules", ".pytest_cache"}
                    for part in path.parts
                )
            ):
                yield path


if __name__ == "__main__":
    files = sorted(set(source_files()))
    missing = [str(path) for path in files if not path.is_file()]
    if missing:
        raise SystemExit("缺少交付文件：" + ", ".join(missing))
    OUTPUT.parent.mkdir(exist_ok=True)
    with ZipFile(OUTPUT, "w", ZIP_DEFLATED) as archive:
        for path in files:
            archive.write(path, path.relative_to(ROOT).as_posix())
    with ZipFile(OUTPUT) as archive:
        assert archive.testzip() is None
        assert not any(
            "/node_modules/" in name or "/data/" in name or name.endswith(".env")
            for name in archive.namelist()
        )
    print(
        f"已打包 {len(files)} 个文件，{OUTPUT.stat().st_size / 1024:.1f} KiB：{OUTPUT}"
    )
