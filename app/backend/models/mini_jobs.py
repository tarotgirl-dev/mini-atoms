from datetime import date, datetime, timezone
from typing import Any, Optional

import sqlalchemy as _sqlalchemy
from core.database import Base
from sqlalchemy import Boolean, Date, DateTime, Float, ForeignKey, JSON, String, Text
from sqlalchemy import Index
from sqlalchemy.orm import Mapped, mapped_column


class MiniJobs(Base):
    __tablename__ = 'mini_jobs'
    __table_args__ = (Index('ix_mini_jobs_user_id', 'user_id', unique=False), {'extend_existing': True})

    id: Mapped[int] = mapped_column(_sqlalchemy.Integer, primary_key=True, nullable=False, autoincrement=True)
    project: Mapped[str] = mapped_column(String, nullable=False)
    started: Mapped[int] = mapped_column(_sqlalchemy.BigInteger().with_variant(_sqlalchemy.Integer, "sqlite"), nullable=False)
    status: Mapped[str] = mapped_column(String, nullable=False)
    payload: Mapped[str] = mapped_column(Text, nullable=False)
    result: Mapped[str] = mapped_column(Text, nullable=False)
    version: Mapped[int] = mapped_column(_sqlalchemy.Integer, nullable=False)
    user_id: Mapped[str] = mapped_column(String, nullable=False)
    created_at: Mapped[Optional[datetime]] = mapped_column(DateTime(timezone=True), nullable=True, default=lambda: datetime.now(timezone.utc))
    updated_at: Mapped[Optional[datetime]] = mapped_column(DateTime(timezone=True), nullable=True, default=lambda: datetime.now(timezone.utc), onupdate=lambda: datetime.now(timezone.utc))
