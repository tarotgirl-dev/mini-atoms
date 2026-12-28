---
last_updated: 2026-12-27T06:13:55Z
---

# Architecture Design

## System Overview
沿用附件工作台和单页框选。模板提供 Web SDK、OIDC 回调、FastAPI 与 PostgreSQL，前端不持有模型密钥；服务端验证后提交。

## Tech Stack

## Module Design
按 user_id 与 project 分区的 mini_jobs 事件记录保存请求、框选、时间、状态和产物；成功记录的最大 version 是当前指针。按身份取得 PostgreSQL 事务锁，先提交配额，再调用模型；候选仅通过 iframe 启动检查后原子切换。关闭通用实体与模型代理路由。
| Module | Responsibility | Key Files |
|--------|---------------|-----------|

## Tech Decisions

原版默认一次性 Docker + QuickJS，禁网、只读、非特权，限制 CPU、内存、进程数和执行时间。开发预览为 dev；发布入口将请求交给同一 FastAPI 应用，不是项目沙箱。须先取得支持独立执行、禁网、凭据隔离、资源上限及强制终止的受权运行服务，再接入全栈并验证。
| Decision | Choice | Rationale |
|----------|--------|-----------|

## File Tree Plan

## Implementation Guide

