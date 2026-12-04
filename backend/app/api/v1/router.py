from fastapi import APIRouter

from app.api.v1.endpoints import audit, auth, expenses, health, leaves, users

api_v1_router = APIRouter()
api_v1_router.include_router(health.router)
api_v1_router.include_router(auth.router)
api_v1_router.include_router(users.router)
api_v1_router.include_router(leaves.router)
api_v1_router.include_router(expenses.router)
api_v1_router.include_router(audit.router)
