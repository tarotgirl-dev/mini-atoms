from uuid import UUID
from fastapi import APIRouter, Depends
from pydantic import BaseModel, StrictBool
from sqlalchemy import func, select
from sqlalchemy.ext.asyncio import AsyncSession
from core.database import get_db
from dependencies.auth import get_current_user
from schemas.auth import UserResponse
from models.mini_jobs import MiniJobs as Job
from services.mini_agent import Generation
from services.mini_store import begin, finish, snapshot

router = APIRouter(prefix='/api/v1/mini', tags=['Mini Atoms'])


class Project(BaseModel):
    projectId: UUID


class Review(Project):
    jobId: int
    passed: StrictBool


@router.post('/projects')
async def projects(user: UserResponse = Depends(get_current_user), db: AsyncSession = Depends(get_db)):
    latest = select(func.max(Job.id)).where(Job.user_id == user.id).group_by(Job.project)
    rows = (await db.scalars(select(Job).where(Job.user_id == user.id, Job.id.in_(latest)).order_by(Job.id.desc()).limit(100))).all()
    import json
    return [dict(id=j.project, updated=j.started*1000, title=json.loads(j.result)['title'] if j.status=='done' else json.loads(j.payload)['prompt'][:30]) for j in rows]


@router.post('/progress')
async def progress(data: Project, user: UserResponse = Depends(get_current_user), db: AsyncSession = Depends(get_db)):
    return await snapshot(db, user.id, data.projectId)


@router.post('/generate')
async def generate(data: Generation, user: UserResponse = Depends(get_current_user), db: AsyncSession = Depends(get_db)):
    await begin(db, user.id, data)
    return await snapshot(db, user.id, data.projectId)


@router.post('/review')
async def review(data: Review, user: UserResponse = Depends(get_current_user), db: AsyncSession = Depends(get_db)):
    await finish(db, user.id, data.projectId, data.jobId, data.passed)
    return await snapshot(db, user.id, data.projectId)
