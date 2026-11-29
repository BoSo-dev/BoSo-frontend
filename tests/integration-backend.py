"""프론트 연동 검증 전용. 실제 FastAPI + 폐기 가능한 SQLite, 합성 정책/AI 분석 대역.

서버 원본·운영 DB·외부 Gemini에는 접근하지 않는다. 공개 HTTP API를 추가하지 않는다.
"""

import argparse
import json
import os
import secrets
import sys
from datetime import date, timedelta
from pathlib import Path

parser = argparse.ArgumentParser(description=__doc__)
parser.add_argument("command", choices=["serve", "publish", "end"])
parser.add_argument("--server", type=Path, required=True)
parser.add_argument("--db", type=Path, required=True)
parser.add_argument("--port", type=int, default=18181)
parser.add_argument("--origin", default="http://localhost:18180")
args = parser.parse_args()
server = args.server.resolve()
database = args.db.resolve()
frontend = Path(__file__).resolve().parents[1]
assert database.is_relative_to(frontend / "node_modules/.cache/boso-final")
assert database.name.endswith("_test.db")
assert (server / "app/main.py").is_file()
if (server / ".env").exists():
    raise RuntimeError("Use a clean backend snapshot without .env for integration tests")
os.environ.update(
    APP_ENV="test",
    DATABASE_URL="sqlite:///" + database.as_posix(),
    MIGRATION_DATABASE_URL="sqlite:///" + database.as_posix(),
    AUTH_JWT_KEY=secrets.token_urlsafe(48),
    AUTH_CSRF_KEY=secrets.token_urlsafe(48),
    CORS_ORIGINS=json.dumps([args.origin]),
    GEMINI_API_KEY="",
    GEMINI_MODEL="",
    PUBLIC_DATA_API_KEY="",
    POLICY_SCHEDULER_ENABLED="false",
    PYTHONDONTWRITEBYTECODE="1",
)
sys.dont_write_bytecode = True
sys.path[:0] = [str(server), str(server / "tests")]
os.chdir(server)  # 검증용 복사본에는 .env가 없다. 실제 저장소의 .env를 읽지 않는다.

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core.db import Base, make_engine
from app.models import Policy
from app.modules.policies.analysis_service import PolicyAnalysisSettings
from app.modules.policies.schemas import PolicyImportFile
from app.modules.policies.service import import_policies, today_kst
from test_policy_review_publication import analyze, approval_for, approve, detect, publish

engine = make_engine(os.environ["DATABASE_URL"])
examples = json.loads((server / "docs/contracts/policy-ai-analysis-v1.examples.json").read_text(encoding="utf-8"))["examples"]
template = json.loads((server / "examples/policies.example.json").read_text(encoding="utf-8"))["policies"][0]
settings = PolicyAnalysisSettings(_env_file=None, gemini_api_key="synthetic-test-only", gemini_model="gemini-3.5-flash-lite")


def publish_version(version):
    result = analyze(engine, detect(engine, examples, min(version - 1, 1)), examples, settings, [])
    approval = approval_for(result, template, version=version)
    policy = approval.policy
    policy.title = "[통합 테스트] 교통비 안내"
    policy.summary = "합성 정책입니다. 실제 교통 혜택이 아닙니다."
    policy.content = f"프론트·백엔드 연동 검증용 합성 원문 버전 {version}입니다."
    policy.change_summary = f"[통합 테스트] 버전 {version} 게시 — 실제 정책 변경이 아닙니다."
    policy.effective_from = date(2026, 1, 1)
    policy.effective_until = None
    policy.reviewed_on = today_kst()
    if version == 3:
        policy.lifecycle = "ended"
        policy.actions = []
        approval.action_sources = {}
    else:
        policy.actions[0].title = f"[통합 테스트] 신청 절차 v{version}"
        policy.actions[0].due_date = today_kst() + timedelta(days=version)
    return publish(engine, approve(engine, approval), approval)


if args.command == "serve":
    if database.exists():
        raise RuntimeError("Use a new disposable test DB path")
    database.parent.mkdir(parents=True, exist_ok=True)
    Base.metadata.create_all(engine)
    publish_version(1)
    # 목록·정보 부족·미충족 화면을 위한 합성 데이터. 실제 정책으로 보고하지 않는다.
    with Session(engine) as db, db.begin():
        for key, region, extra in [("integration-unknown", "seoul", True), ("integration-denied", "busan", False)]:
            item = json.loads(json.dumps(template))
            item.update(policy_key=key, is_example=False, title="[통합 테스트] " + ("추가 확인 정책" if extra else "다른 지역 정책"), effective_from="2026-01-01", effective_until=None)
            item["sources"][0].update(kind="official_page", title="합성 테스트 출처 — 공식 정책 아님")
            item["eligibility"].update(region_codes=[region], transport_cards=[], transport_modes=[], requires_confirmation=extra, additional_requirements=["소득 조건은 추가 확인이 필요합니다."] if extra else [])
            item["actions"] = []
            import_policies(db, PolicyImportFile.model_validate({"schema_version": 1, "policies": [item]}))
    import uvicorn
    from app.main import create_app

    uvicorn.run(create_app(), host="127.0.0.1", port=args.port, access_log=False, log_level="warning")
else:
    result = publish_version(2 if args.command == "publish" else 3)
    with Session(engine) as db:
        policy_id = db.scalar(select(Policy.id).where(Policy.policy_key == "publication-only-test"))
    print(json.dumps({"policy_id": str(policy_id), "version_id": result["version_id"], "created": result["created"], "impact": result.get("impact")}))
    engine.dispose()
