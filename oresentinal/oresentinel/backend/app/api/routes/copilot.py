from __future__ import annotations

import json
import secrets

from fastapi import APIRouter, Depends, Request
from fastapi.responses import StreamingResponse
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.api.deps import limit_copilot
from app.copilot.service import answer_stream
from app.core.config import get_settings
from app.core.db import SessionLocal, get_db
from app.core.errors import NotFound
from app.core.security import get_current_user
from app.models.entities import Conversation, Message, User, utcnow
from app.schemas.requests import ConversationCreate, CopilotMessageRequest

router = APIRouter(prefix="/copilot", tags=["copilot"])

SUGGESTIONS = [
    "Which equipment has the most recorded high-risk samples?",
    "Which incidents still need review?",
    "What supports the current CPIS?",
    "Which metrics are based on demo data?",
    "How has recorded downtime changed?",
    "What information is missing?",
]


def _conversation(db: Session, user: User, public_id: str) -> Conversation:
    row = db.execute(
        select(Conversation).where(
            Conversation.public_id == public_id, Conversation.user_id == user.id
        )
    ).scalar_one_or_none()
    if row is None:
        raise NotFound("Conversation", public_id)
    return row


@router.get("/suggestions")
def suggestions(_: User = Depends(get_current_user)) -> dict[str, object]:
    settings = get_settings()
    return {
        "suggestions": SUGGESTIONS,
        "mode": "provider" if settings.copilot_configured else "local-summarizer",
        "provider_configured": settings.copilot_configured,
        "notice": (
            "Connected to an OpenAI-compatible provider. Answers are grounded in read-only records."
            if settings.copilot_configured
            else "No AI provider is configured. Responses are deterministic summaries of stored records."
        ),
    }


@router.get("/conversations")
def list_conversations(
    db: Session = Depends(get_db), user: User = Depends(get_current_user)
) -> dict[str, object]:
    rows = list(
        db.execute(
            select(Conversation)
            .where(Conversation.user_id == user.id)
            .order_by(Conversation.updated_at.desc())
            .limit(40)
        ).scalars()
    )
    return {
        "conversations": [
            {
                "id": c.public_id,
                "title": c.title,
                "updated_at": c.updated_at.isoformat(),
                "created_at": c.created_at.isoformat(),
                "message_count": len(c.messages),
            }
            for c in rows
        ]
    }


@router.post("/conversations", status_code=201)
def create_conversation(
    payload: ConversationCreate,
    db: Session = Depends(get_db),
    user: User = Depends(get_current_user),
) -> dict[str, object]:
    conversation = Conversation(
        public_id=f"conv_{secrets.token_hex(6)}", user_id=user.id, title=payload.title[:160]
    )
    db.add(conversation)
    db.commit()
    return {"id": conversation.public_id, "title": conversation.title}


@router.get("/conversations/{public_id}")
def read_conversation(
    public_id: str,
    db: Session = Depends(get_db),
    user: User = Depends(get_current_user),
) -> dict[str, object]:
    conversation = _conversation(db, user, public_id)
    return {
        "id": conversation.public_id,
        "title": conversation.title,
        "messages": [
            {
                "id": m.id,
                "role": m.role,
                "content": m.content,
                "provider": m.provider,
                "status": m.status,
                "tool_calls": m.tool_calls,
                "sources": m.sources,
                "error": m.error,
                "created_at": m.created_at.isoformat(),
            }
            for m in conversation.messages
        ],
    }


@router.delete("/conversations/{public_id}")
def delete_conversation(
    public_id: str,
    db: Session = Depends(get_db),
    user: User = Depends(get_current_user),
) -> dict[str, object]:
    conversation = _conversation(db, user, public_id)
    db.delete(conversation)
    db.commit()
    return {"deleted": True}


@router.post("/conversations/{public_id}/messages")
def send_message(
    public_id: str,
    payload: CopilotMessageRequest,
    request: Request,
    db: Session = Depends(get_db),
    user: User = Depends(get_current_user),
) -> StreamingResponse:
    limit_copilot(request)
    conversation = _conversation(db, user, public_id)
    user_message = Message(conversation_id=conversation.id, role="user", content=payload.content.strip())
    db.add(user_message)
    if conversation.title in {"New conversation", ""}:
        conversation.title = payload.content.strip()[:70]
    conversation.updated_at = utcnow()
    db.commit()
    conversation_id = conversation.id
    question = payload.content.strip()
    user_id = user.id

    async def event_source():
        session = SessionLocal()
        try:
            conv = session.get(Conversation, conversation_id)
            actor = session.get(User, user_id)
            if conv is None or actor is None:
                yield f"data: {json.dumps({'type': 'error', 'message': 'Conversation no longer exists.'})}\n\n"
                return
            try:
                async for event in answer_stream(session, actor, conv, question):
                    yield f"data: {json.dumps(event, default=str)}\n\n"
            except Exception:  # noqa: BLE001
                yield f"data: {json.dumps({'type': 'error', 'message': 'The assistant stream stopped unexpectedly.'})}\n\n"
        finally:
            session.close()

    return StreamingResponse(
        event_source(),
        media_type="text/event-stream",
        headers={"Cache-Control": "no-store", "X-Accel-Buffering": "no"},
    )
