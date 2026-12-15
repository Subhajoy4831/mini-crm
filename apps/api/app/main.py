import logging
from contextlib import asynccontextmanager

import uvicorn
from fastapi import FastAPI

logger = logging.getLogger("uvicorn.error")

from app.ai import router as ai_router
from app.imports import router as imports_router
from app.knowledge import router as knowledge_router
from app.env import env
from app.media import router as media_router
from app.messages import router as messages_router
from app.team_api import router as team_router
from app.wa_templates import router as wa_templates_router
from app.whatsapp import router as whatsapp_router


@asynccontextmanager
async def lifespan(_app: FastAPI):
    logger.info("API running on http://localhost:%s", env.port)
    yield


app = FastAPI(title="Mini CRM API", lifespan=lifespan)
app.include_router(whatsapp_router, prefix="/webhooks/whatsapp")
app.include_router(messages_router)
app.include_router(media_router)
app.include_router(team_router)
app.include_router(wa_templates_router)
app.include_router(ai_router)
app.include_router(knowledge_router)
app.include_router(imports_router)


@app.get("/")
def root() -> dict:
    return {"ok": True, "service": "mini-crm-api"}


@app.get("/health")
def health() -> dict:
    return {"ok": True}


if __name__ == "__main__":
    uvicorn.run("app.main:app", host="127.0.0.1", port=env.port, reload=True)
