import asyncio
import json
import os
import time
from uuid import UUID

from fastapi import HTTPException
from sqlalchemy import select, text, update, cast, JSON
from models.mini_jobs import MiniJobs as Job
from services import mini_agent

DAY = int(os.environ.get('MINI_DAILY', '20'))
MINUTE = int(os.environ.get('MINI_MINUTE', '3'))
PARALLEL = int(os.environ.get('MINI_PARALLEL', '1'))
ACTIVE = ('running', 'candidate')


async def lock(db, uid):
    await db.execute(text('SELECT pg_advisory_xact_lock(hashtextextended(:owner, 0))'), {'owner': str(uid)})
    now = int(time.time())
    await db.execute(update(Job).where(Job.user_id == uid, Job.status.in_(ACTIVE), Job.started < now - 540)
                     .values(status='failed', result='生成或预览检查超时，请重新生成。'))
    return now


def owned(uid, project):
    return select(Job).where(Job.user_id == uid, Job.project == str(project))


async def current(db, uid, project):
    stmt = owned(uid, project).where(Job.status == 'done').order_by(Job.version.desc()).limit(1)
    return await db.scalar(stmt)


async def snapshot(db, uid, project: UUID):
    await lock(db, uid)
    rows = (await db.scalars(owned(uid, project).order_by(Job.id).execution_options(populate_existing=True))).all()
    if not rows:
        raise HTTPException(404, '项目不存在或无权访问。')
    messages, versions = [], []
    active = None
    for row in rows:
        data = json.loads(row.payload)
        messages.append(dict(role='user', text=data['prompt'], selection=data.get('selection')))
        if row.status == 'done':
            item = json.loads(row.result)
            versions.append(dict(**item, created=row.started * 1000))
            messages.append(dict(role='assistant', text=item['summary'], number=row.version))
        elif row.status == 'failed':
            messages.append(dict(role='error', text=row.result))
        else:
            active = {'id': row.id, 'status': row.status}
            if row.status == 'candidate':
                active['artifact'] = json.loads(row.result)
    output = dict(id=str(project), title=versions[-1]['title'] if versions else messages[0]['text'][:18],
                  updated=rows[-1].started * 1000, versions=versions, messages=messages, active=active)
    await db.commit()
    return output


async def begin(db, uid, data):
    now = await lock(db, uid)
    pid = str(data.projectId)
    last = await current(db, uid, pid)
    if (last.version if last else 0) != data.baseRevision or (data.selection and not last):
        raise HTTPException(409, '版本已变化，请刷新后重试。')
    active = (await db.scalars(select(Job.project).where(Job.user_id == uid, Job.status.in_(ACTIVE)))).all()
    if len(active) >= PARALLEL or pid in active:
        raise HTTPException(429, '已有任务在生成或检查预览，请稍后再试。')
    artifact = None
    if data.restore:
        old = await db.scalar(owned(uid, pid).where(Job.version == data.restore, Job.status == 'done'))
        if not old:
            raise HTTPException(404, '版本不存在。')
        artifact = json.loads(old.result)
        artifact['summary'] = f'已从 V{data.restore} 恢复代码。'
    else:
        midnight = now - now % 86400
        starts = (await db.scalars(select(Job.started).where(Job.user_id == uid, Job.started >= min(midnight, now-60),
                   cast(Job.payload, JSON)['restore'].as_integer().is_(None)))).all()
        if sum(t >= midnight for t in starts) >= DAY:
            raise HTTPException(429, f'今日已达 {DAY} 次调用上限，UTC 零点重置。')
        if sum(t > now - 60 for t in starts) >= MINUTE:
            raise HTTPException(429, f'每分钟最多调用 {MINUTE} 次，请稍后重试。')
    source = json.loads(last.result)['html'] if last else ''
    job = Job(user_id=uid, project=pid, started=now, status='candidate' if artifact else 'running',
              payload=json.dumps(data.model_dump(mode='json', exclude_none=True)),
              result=json.dumps(artifact) if artifact else '', version=0)
    db.add(job)
    await db.commit()
    if artifact:
        return
    try:
        result = await asyncio.wait_for(mini_agent.generate(data, source), timeout=440)
        state, value = 'candidate', json.dumps(result)
    except ValueError:
        state, value = 'failed', '返回内容未通过单页校验，请重新生成。'
    except Exception:
        state, value = 'failed', 'gpt-5.4 调用失败或超时，请稍后重试。'
    await db.execute(update(Job).where(Job.id == job.id, Job.user_id == uid, Job.status == 'running')
                     .values(status=state, result=value))
    await db.commit()


async def finish(db, uid, project, job_id, passed):
    await lock(db, uid)
    job = await db.scalar(owned(uid, project).where(Job.id == job_id).execution_options(populate_existing=True))
    if not job:
        raise HTTPException(404, '任务不存在。')
    if job.status == 'candidate':
        last = await current(db, uid, project)
        base = json.loads(job.payload)['baseRevision']
        if passed and base == (last.version if last else 0):
            mini_agent.validate(job.result)
            job.status, job.version = 'done', base + 1
        else:
            job.status, job.result = 'failed', '预览启动检查未通过或版本已变化，请重新生成。'
    await db.commit()
