import csv
import io
import json
import re

import httpx

from app import ai_service, config
from app.seed import sample_pdf


def assert_ok(response, status=200):
    assert response.status_code == status, response.text
    return response.json()


def draft_payload(paper):
    names = [
        "version",
        "type",
        "title_zh",
        "title_en",
        "abstract_zh",
        "abstract_en",
        "keywords",
        "authors",
    ]
    payload = {k: paper[k] for k in names}
    payload["authors"] = [
        {k: v for k, v in a.items() if k not in ["id", "position"]}
        for a in payload["authors"]
    ]
    return payload


def review_payload():
    return {
        "conformity": "very_well",
        "coverage": "comprehensive",
        "innovation": "sufficiently",
        "integrality": "good",
        "presentation": "mostly",
        "depth": "knowledgeable",
        "english": "satisfactory",
        "organization": "satisfactory",
        "recommendation": "accept",
        "reject_reasons": [],
        "comments": "研究方向符合会议主题，实验设计合理。建议进一步补充消融实验与相关工作对比。",
        "submit": True,
    }


def test_registration_password_cookie_and_roles(clients):
    visitor, admin = clients(), clients("admin")
    assert assert_ok(visitor.get("/api/auth/session")) is None
    result = assert_ok(
        visitor.post("/api/auth/register", json={"email": "newauthor@example.com"}), 201
    )
    assert "password" not in result
    mails = assert_ok(admin.get("/api/admin/outbox"))["items"]
    mail = next(m for m in mails if m["recipient"] == "newauthor@example.com")
    assert mail["status"] == "local"
    password = re.search(r"初始密码：(\S+)", mail["body"]).group(1)
    assert_ok(
        visitor.post(
            "/api/auth/login",
            json={"email": "newauthor@example.com", "password": password},
        )
    )
    assert visitor.get("/api/admin/outbox").status_code == 403
    assert (
        visitor.post(
            "/api/auth/register", json={"email": "NEWAUTHOR@example.com"}
        ).status_code
        == 409
    )
    assert_ok(visitor.post("/api/auth/logout"))
    assert visitor.get("/api/auth/me").status_code == 401


def test_password_change_revokes_other_session(clients):
    one, two = clients("author"), clients("author")
    assert_ok(
        one.post(
            "/api/auth/password",
            json={"old_password": "Author123!", "new_password": "Changed123!"},
        )
    )
    assert one.get("/api/auth/me").status_code == 200
    assert two.get("/api/auth/me").status_code == 401
    assert (
        two.post(
            "/api/auth/login",
            json={"email": "author@conference.example.com", "password": "Author123!"},
        ).status_code
        == 401
    )


def test_draft_validation_version_and_isolation(clients):
    author, expert, visitor = clients("author"), clients("expert1"), clients()
    paper = assert_ok(author.post("/api/papers", json={}), 201)
    assert paper["number"].startswith("CONF-")
    assert author.post(f"/api/papers/{paper['id']}/submit").status_code == 422
    assert expert.get(f"/api/papers/{paper['id']}").status_code == 403
    assert visitor.get("/api/papers").status_code == 401
    payload = draft_payload(paper)
    payload["title_zh"] = "第一版"
    updated = assert_ok(author.put(f"/api/papers/{paper['id']}", json=payload))
    assert updated["version"] > paper["version"]
    assert author.put(f"/api/papers/{paper['id']}", json=payload).status_code == 409
    assert_ok(author.delete(f"/api/papers/{paper['id']}"))
    assert author.get(f"/api/papers/{paper['id']}").status_code == 404


def test_author_order_multiple_affiliations_and_correspondents(clients):
    author = clients("author")
    paper = assert_ok(author.get("/api/papers/2"))
    payload = draft_payload(paper)
    second = {
        **payload["authors"][0],
        "name": "第二作者",
        "email": "second@example.com",
        "corresponding_order": 2,
    }
    second["affiliations"] = [
        *second["affiliations"],
        {"organization": "合作大学", "department": "信息学院", "postal_code": "100000"},
    ]
    payload["authors"] = [second, payload["authors"][0]]
    saved = assert_ok(author.put("/api/papers/2", json=payload))
    assert saved["authors"][0]["name"] == "第二作者"
    assert saved["authors"][0]["corresponding_order"] == 2
    assert len(saved["authors"][0]["affiliations"]) == 2
    assert_ok(author.post("/api/papers/2/submit"))
    assert author.put("/api/papers/2", json=draft_payload(saved)).status_code == 409
    assert author.delete("/api/papers/2").status_code == 409


def test_duplicate_corresponding_email_and_keyword_rules(clients):
    author = clients("author")
    paper = assert_ok(author.get("/api/papers/2"))
    payload = draft_payload(paper)
    payload["authors"].append({**payload["authors"][0], "corresponding_order": 2})
    saved = assert_ok(author.put("/api/papers/2", json=payload))
    response = author.post("/api/papers/2/submit")
    assert response.status_code == 422 and "相同邮箱" in response.text
    payload = draft_payload(saved)
    payload["authors"] = payload["authors"][:1]
    payload["keywords"][1] = payload["keywords"][0]
    assert_ok(author.put("/api/papers/2", json=payload))
    assert "关键词不能重复" in author.post("/api/papers/2/submit").text


def test_files_signature_limit_and_access(clients):
    author, expert, visitor = clients("author"), clients("expert1"), clients()
    assert (
        author.post(
            "/api/papers/2/files?kind=manuscript",
            files={"file": ("bad.pdf", b"not a pdf", "application/pdf")},
        ).status_code
        == 422
    )
    assert (
        author.post(
            "/api/papers/2/files?kind=supplement",
            files={
                "file": (
                    "huge.pdf",
                    b"%PDF-" + b"x" * (10 * 1024 * 1024),
                    "application/pdf",
                )
            },
        ).status_code
        == 422
    )
    uploaded = assert_ok(
        author.post(
            "/api/papers/2/files?kind=supplement",
            files={
                "file": ("中文附件.pdf", sample_pdf("Supplement"), "application/pdf")
            },
        )
    )
    url = uploaded["url"]
    assert author.get(url).status_code == 200
    assert visitor.get(url).status_code == 401
    assert expert.get(url).status_code == 403
    assert_ok(author.delete(f"/api/papers/2/files/{uploaded['id']}"))
    assert author.get(url).status_code == 404
    assert expert.get("/api/files/4").status_code == 200  # 已发布论文 3 的正文


def test_assignment_drafts_are_private_and_publish_requires_completeness(clients):
    admin, expert = clients("admin"), clients("expert1")
    before = len(assert_ok(expert.get("/api/reviews")))
    experts = assert_ok(admin.get("/api/admin/experts"))
    assert_ok(
        admin.post(
            "/api/admin/assignments",
            json={"paper_id": 1, "expert_id": experts[0]["id"]},
        ),
        201,
    )
    assert len(assert_ok(expert.get("/api/reviews"))) == before
    assert admin.post("/api/admin/assignments/publish").status_code == 409
    assert_ok(admin.post("/api/admin/assignments/auto"))
    mappings = assert_ok(admin.get("/api/admin/assignments"))
    assert len([m for m in mappings if m["paper_id"] == 1]) == 2
    assert_ok(admin.post("/api/admin/assignments/publish"))
    assert len(assert_ok(expert.get("/api/reviews"))) == before + 1


def test_conflicts_capacity_and_unmatched_warning(clients):
    admin = clients("admin")
    expert = assert_ok(admin.get("/api/admin/experts"))[0]
    payload = {
        k: expert[k]
        for k in [
            "email",
            "name",
            "gender",
            "education",
            "title",
            "phone",
            "organization",
            "department",
            "address",
            "postal_code",
            "homepage",
            "biography",
            "is_reviewer",
            "keywords",
            "capacity",
        ]
    }
    payload["capacity"] = 1
    assert_ok(admin.put(f"/api/admin/experts/{expert['id']}", json=payload))
    full = admin.post(
        "/api/admin/assignments", json={"paper_id": 1, "expert_id": expert["id"]}
    )
    assert full.status_code == 422 and "上限" in full.text
    payload["capacity"] = 6
    payload["organization"] = "南方科技大学（示例）"
    assert_ok(admin.put(f"/api/admin/experts/{expert['id']}", json=payload))
    assert (
        admin.post(
            "/api/admin/assignments", json={"paper_id": 1, "expert_id": expert["id"]}
        ).status_code
        == 422
    )
    # 移除其他专家关键词，自动方案必须明确提示无法找到匹配。
    for item in assert_ok(admin.get("/api/admin/experts")):
        data = {k: item[k] for k in payload}
        data["keywords"] = []
        assert_ok(admin.put(f"/api/admin/experts/{item['id']}", json=data))
    generated = assert_ok(admin.post("/api/admin/assignments/auto"))
    assert generated["warnings"]


def test_vector_assignment_finds_related_expert_without_exact_keyword(
    clients, monkeypatch
):
    import json
    from io import BytesIO

    from app import matching
    from app.schemas import ExpertInput

    admin = clients("admin")
    experts = assert_ok(admin.get("/api/admin/experts"))
    keywords = [
        ("同单位", "Conflict"),
        ("海洋物理", "Ocean Physics"),
        ("关系查询优化", "Relational Query Optimization"),
    ]
    for expert, (zh, en) in zip(experts, keywords, strict=True):
        data = {key: expert[key] for key in ExpertInput.model_fields}
        data["keywords"] = [{"zh": zh, "en": en}]
        if zh == "同单位":
            data["organization"] = "南方科技大学（示例）"
        assert_ok(admin.put(f"/api/admin/experts/{expert['id']}", json=data))

    def local_embeddings(request, timeout):
        assert request.full_url == "http://127.0.0.1:11434/api/embed"
        texts = json.loads(request.data)["input"]
        assert texts[0].startswith("Instruct:") and "数据检索" in texts[0]
        assert not any("@conference.example.com" in text for text in texts)
        vectors = [
            [0, 3]
            if "海洋物理" in text
            else [3, 0.3]
            if "关系查询优化" in text
            else [2, 0]
            for text in texts
        ]
        return BytesIO(json.dumps({"embeddings": vectors}).encode())

    monkeypatch.setattr(matching, "urlopen", local_embeddings)
    result = assert_ok(admin.post("/api/admin/assignments/auto?strategy=vector"))
    assignments = assert_ok(admin.get("/api/admin/assignments"))
    draft = [item for item in assignments if item["paper_id"] == 1]
    assert [item["expert_id"] for item in draft] == [experts[2]["id"]]
    assert draft[0]["score"] == 0 and not draft[0]["published"]
    assert result["strategy"] == "vector" and result["warnings"]
    assert result["similarities"][str(draft[0]["id"])] > 0.99
    assert assert_ok(clients("expert3").get("/api/reviews")) == []


def test_vector_assignment_falls_back_when_ollama_is_unavailable(clients, monkeypatch):
    from urllib.error import URLError

    from app import matching

    def unavailable(request, timeout):
        raise URLError("local service unavailable")

    monkeypatch.setattr(matching, "urlopen", unavailable)
    admin = clients("admin")
    result = assert_ok(admin.post("/api/admin/assignments/auto?strategy=vector"))
    assert result["strategy"] == "keyword" and not result["similarities"]
    assert any("改用关键词匹配" in warning for warning in result["warnings"])
    assigned = assert_ok(admin.get("/api/admin/assignments"))
    assert (
        len([item for item in assigned if item["paper_id"] == 1 and item["score"] > 0])
        == 2
    )


def test_complete_review_decision_and_final_workflow(clients):
    admin, author = clients("admin"), clients("author")
    assert (
        admin.post(
            "/api/admin/papers/3/decision", json={"accepted": True, "note": "提前决定"}
        ).status_code
        == 409
    )
    first, second = clients("expert1"), clients("expert2")
    tasks1, tasks2 = (
        assert_ok(first.get("/api/reviews")),
        assert_ok(second.get("/api/reviews")),
    )
    id1, id2 = tasks1[0]["id"], tasks2[0]["id"]
    assert first.put(f"/api/reviews/{id2}", json=review_payload()).status_code == 404
    bad = review_payload()
    bad["innovation"] = "arbitrary"
    assert first.put(f"/api/reviews/{id1}", json=bad).status_code == 422
    draft = review_payload()
    draft["submit"] = False
    assert_ok(first.put(f"/api/reviews/{id1}", json=draft))
    assert assert_ok(author.get("/api/papers/3"))["status"] == "reviewing"
    assert_ok(first.put(f"/api/reviews/{id1}", json=review_payload()))
    assert first.put(f"/api/reviews/{id1}", json=review_payload()).status_code == 409
    assert assert_ok(author.get("/api/papers/3"))["reviews"] == []
    assert_ok(second.put(f"/api/reviews/{id2}", json=review_payload()))
    assert assert_ok(author.get("/api/papers/3"))["status"] == "reviewed"
    assert assert_ok(author.get("/api/papers/3"))["reviews"] == []
    assert_ok(
        admin.post(
            "/api/admin/papers/3/decision",
            json={"accepted": True, "note": "请补充实验对比后提交定稿。"},
        )
    )
    result = assert_ok(author.get("/api/papers/3"))
    assert result["status"] == "accepted" and len(result["reviews"]) == 2
    assert all(
        not ({"expert_id", "expert_name", "expert_email"} & set(r))
        for r in result["reviews"]
    )
    final = assert_ok(
        author.post(
            "/api/papers/3/files?kind=final",
            files={
                "file": ("final.pdf", sample_pdf("Final version"), "application/pdf")
            },
        )
    )
    result = assert_ok(author.get("/api/papers/3"))
    assert result["status"] == "final_submitted"
    assert {f["kind"] for f in result["files"]} == {"manuscript", "final"}
    assert first.get(final["url"]).status_code == 403


def test_ai_review_analysis_workflow(clients, monkeypatch):
    admin, author, first, second = (
        clients("admin"),
        clients("author"),
        clients("expert1"),
        clients("expert2"),
    )
    path = "/api/admin/papers/3/ai-analysis"
    first_task, second_task = [
        assert_ok(expert.get("/api/reviews"))[0]["id"] for expert in (first, second)
    ]
    paper = assert_ok(admin.get("/api/papers/3"))
    expert_name = assert_ok(first.get("/api/auth/me"))["name"]
    author_name = paper["authors"][0]["name"]
    payload = review_payload()
    payload["comments"] += f"联系{expert_name}和{author_name}，邮箱 lab@example.org。"
    assert_ok(first.put(f"/api/reviews/{first_task}", json=payload))
    assert_ok(
        second.put(
            f"/api/reviews/{second_task}",
            json={**review_payload(), "submit": False, "comments": "未提交的评审草稿"},
        )
    )
    assert clients().post(path).status_code == 401
    assert author.post(path).status_code == first.post(path).status_code == 403
    assert admin.post("/api/admin/papers/9999/ai-analysis").status_code == 404
    assert admin.post(path).status_code == 409
    assert_ok(second.put(f"/api/reviews/{second_task}", json=review_payload()))
    before = assert_ok(admin.get("/api/papers/3"))
    assert before["status"] == "reviewed"
    monkeypatch.setattr(config, "DEEPSEEK_API_KEY", "")
    assert admin.post(path).status_code == 503

    expected = {
        "summary": "两位专家认可论文与会议主题的契合度。",
        "strengths": ["实验设计合理。"],
        "weaknesses": ["缺少消融实验。"],
        "disagreements": [],
        "suggestions": ["核查实验对比是否充分。"],
    }
    outputs = iter([None, "", "{}", json.dumps(expected)])
    calls = []

    def deepseek(request):
        body = json.loads(request.content)
        calls.append(body)
        assert request.url.path == "/chat/completions"
        assert body["response_format"] == {"type": "json_object"}
        content = next(outputs)
        if content is None:
            raise httpx.ReadTimeout("simulated timeout", request=request)
        return httpx.Response(
            200,
            json={"choices": [{"finish_reason": "stop", "message": {"content": content}}]},
        )

    real_openai = ai_service.OpenAI

    def client_factory(**kwargs):
        transport = httpx.MockTransport(deepseek)
        return real_openai(**kwargs, http_client=httpx.Client(transport=transport))

    monkeypatch.setattr(config, "DEEPSEEK_API_KEY", "test-key")
    monkeypatch.setattr(config, "DEEPSEEK_BASE_URL", "https://deepseek.example")
    monkeypatch.setattr(ai_service, "OpenAI", client_factory)
    assert admin.post(path).status_code == 504
    assert admin.post(path).status_code == 502
    assert admin.post(path).status_code == 502
    assert assert_ok(admin.post(path)) == expected
    assert len(calls) == 4  # Each manual attempt made exactly one request.
    model_input = calls[-1]["messages"][1]["content"]
    data = json.loads(model_input)
    assert set(data) == {"keywords", "reviews"}
    assert [r["reviewer"] for r in data["reviews"]] == ["专家 1", "专家 2"]
    assert all(r["recommendation"] == "accept" for r in data["reviews"])
    for hidden in (expert_name, author_name, "lab@example.org", "未提交的评审草稿"):
        assert hidden not in model_input
    assert assert_ok(admin.get("/api/papers/3")) == before


def test_expert_import_atomic_and_template(clients):
    admin = clients("admin")
    csv_file = "姓名,邮箱,工作单位,二级单位,性别,学历,职称,联系电话,邮编,可评审论文数,关键词\n新专家,import@example.com,示例大学,信息学院,女,博士,教授,13800138001,510000,5,数据库|Database\n"
    result = assert_ok(
        admin.post(
            "/api/admin/experts/import",
            files={"file": ("experts.csv", csv_file.encode("utf-8-sig"), "text/csv")},
        )
    )
    assert result["count"] == 1
    mixed = (
        csv_file.replace("import@example.com", "notcreated@example.com")
        + "重名,expert1@conference.example.com,示例大学,信息学院,男,博士,教授,13800138001,510000,5,数据库|Database\n"
    )
    assert (
        admin.post(
            "/api/admin/experts/import",
            files={"file": ("experts.csv", mixed.encode(), "text/csv")},
        ).status_code
        == 409
    )
    assert len(assert_ok(admin.get("/api/admin/experts"))) == 4


def test_dynamic_content_expiry_public_file_and_registration(clients):
    admin, visitor = clients("admin"), clients()
    file = assert_ok(
        admin.post(
            "/api/admin/files",
            files={"file": ("notice.pdf", sample_pdf("Notice"), "application/pdf")},
        ),
        201,
    )
    assert visitor.get(file["url"]).status_code == 403
    item = assert_ok(
        admin.post(
            "/api/admin/contents",
            json={
                "kind": "notice",
                "title": "测试通知",
                "body": "通知正文",
                "metadata": {"valid_until": "2099-12-31", "unit": "组委会"},
                "file_id": file["id"],
            },
        ),
        201,
    )
    assert visitor.get(file["url"]).status_code == 200
    assert any(
        c["title"] == "测试通知"
        for c in assert_ok(visitor.get("/api/public/conference"))["contents"]
    )
    assert_ok(
        admin.put(
            f"/api/admin/contents/{item['id']}",
            json={
                "kind": "notice",
                "title": "已过期通知",
                "metadata": {"valid_until": "2000-01-01"},
                "file_id": file["id"],
            },
        )
    )
    assert visitor.get(file["url"]).status_code == 403
    assert not any(
        c["title"] == "已过期通知"
        for c in assert_ok(visitor.get("/api/public/conference"))["contents"]
    )
    data = {
        "name": "参会者",
        "email": "attendee@example.com",
        "organization": "示例大学",
        "phone": "13800138000",
        "accommodation": True,
    }
    assert_ok(visitor.post("/api/public/registrations", json=data), 201)
    assert visitor.post("/api/public/registrations", json=data).status_code == 409
    assert len(assert_ok(admin.get("/api/admin/registrations"))) == 1


def test_topic_limit_and_cascade(clients):
    admin, visitor = clients("admin"), clients()
    topic = assert_ok(
        admin.post("/api/admin/topics", json={"name": "新专题", "max_talks": 1}), 201
    )
    expert_id = assert_ok(admin.get("/api/admin/experts"))[0]["id"]
    payload = {"topic_id": topic["id"], "expert_id": expert_id, "title": "新报告"}
    assert_ok(admin.post("/api/admin/talks", json=payload), 201)
    assert admin.post("/api/admin/talks", json=payload).status_code == 422
    assert_ok(admin.delete(f"/api/admin/topics/{topic['id']}"))
    assert not any(
        t["title"] == "新报告"
        for t in assert_ok(visitor.get("/api/public/conference"))["talks"]
    )


def test_origin_and_date_validation(clients):
    admin = clients("admin")
    response = admin.post(
        "/api/assignments", json={}, headers={"Origin": "https://evil.example.com"}
    )
    assert response.status_code == 403
    settings = assert_ok(admin.get("/api/admin/settings"))
    settings["submission_deadline"] = "2030-01-01"
    assert admin.put("/api/admin/settings", json=settings).status_code == 422


def test_submission_deadline_and_missing_body(clients):
    admin, author = clients("admin"), clients("author")
    paper = assert_ok(author.get("/api/papers/2"))
    body = next(f for f in paper["files"] if f["kind"] == "manuscript")
    assert_ok(author.delete(f"/api/papers/2/files/{body['id']}"))
    assert "请上传论文正文" in author.post("/api/papers/2/submit").text
    settings = assert_ok(admin.get("/api/admin/settings"))
    settings["submission_deadline"] = "2000-01-01"
    assert_ok(admin.put("/api/admin/settings", json=settings))
    assert author.post("/api/papers/2/submit").status_code == 409


def test_database_checks_reject_invalid_domain_values(clients):
    from sqlalchemy import text
    from sqlalchemy.exc import IntegrityError
    from app import seed as seed_module
    import pytest

    with seed_module.SessionLocal() as db:
        with pytest.raises(IntegrityError):
            db.execute(text("UPDATE papers SET status='invalid' WHERE id=1"))
        db.rollback()
        with pytest.raises(IntegrityError):
            db.execute(text("UPDATE users SET capacity=0 WHERE id=3"))
        db.rollback()
