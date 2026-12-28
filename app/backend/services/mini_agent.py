import json
import re
from html.parser import HTMLParser
from pathlib import Path
from typing import Annotated
from uuid import UUID

from pydantic import BaseModel, ConfigDict, Field, StringConstraints, model_validator
from schemas.aihub import ChatMessage, GenTxtRequest
from services.aihub import AIHubService

MODEL = 'gpt-5.4'
GUIDE = Path(__file__).with_name('guidance.txt').read_text() + '\n仅输出三个字符串字段：title,summary,html。使用双引号的合法 JSON，不要使用 Markdown。页面主标题请用 h1。'
Percent = Annotated[int, Field(strict=True, ge=0, le=100)]


class Area(BaseModel):
    x: Percent
    y: Percent
    width: Percent
    height: Percent

    @model_validator(mode='after')
    def bounds(self):
        if self.x + self.width > 101 or self.y + self.height > 101:
            raise ValueError('选区超出预览范围')
        return self


class Target(BaseModel):
    selector: str = Field(min_length=1, max_length=240)
    text: str = Field(max_length=100)


class Region(BaseModel):
    area: Area
    targets: list[Target] = Field(max_length=8)


class Generation(BaseModel):
    model_config = ConfigDict(extra='forbid')
    projectId: UUID
    baseRevision: int = Field(ge=0)
    prompt: Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=3000)]
    selection: Region | None = None
    restore: int | None = Field(default=None, ge=1)


class SinglePage(HTMLParser):
    def handle_starttag(self, tag, attrs):
        if tag in {'base', 'object', 'embed', 'frame', 'iframe', 'link', 'portal'}:
            raise ValueError('不支持外部文档')
        for key, value in attrs:
            if key in {'http-equiv', 'srcset', 'action', 'formaction', 'srcdoc', 'ping', 'download'}:
                raise ValueError('不支持外部操作')
            if key in {'src', 'href', 'xlink:href', 'poster'} and not (value or '').strip().startswith(('#', 'data:image/')):
                raise ValueError('不支持外部资源')


def validate(raw):
    if not isinstance(raw, str) or len(raw) > 280000:
        raise ValueError('输出异常')
    block = re.fullmatch(r'```(?:json)?\s*(.*?)\s*```', raw.strip(), re.S | re.I)
    obj = json.loads(block.group(1) if block else raw)
    if not isinstance(obj, dict) or set(obj) != {'title', 'summary', 'html'}:
        raise ValueError('字段不完整')
    for key, limit in [('title', 100), ('summary', 500), ('html', 60000)]:
        if not isinstance(obj[key], str) or not obj[key].strip() or len(obj[key]) > limit:
            raise ValueError('字段格式错误')
    html = obj['html'].strip()
    html.encode('utf-8')
    if not re.fullmatch(r'<!doctype html>\s*<html\b[^>]*>\s*<head\b[^>]*>.*?</head>\s*<body\b[^>]*>\s*\S.*?</body>\s*</html>', html, re.I | re.S):
        raise ValueError('文档结构错误')
    if any(len(re.findall(fr'<{tag}\b', html, re.I)) != 1 for tag in ('html','head','body')) or not re.search(r'<meta\b[^>]*viewport', html, re.I):
        raise ValueError('需要单一响应式文档')
    if re.search(r'\b(localStorage|sessionStorage|indexedDB|XMLHttpRequest|WebSocket|sendBeacon)\b|\b(fetch|eval|import|open)\s*\(|(?:window\.|document\.)?location\s*(?:=|\.)|@import|\x00', html, re.I):
        raise ValueError('包含不兼容操作')
    parser = SinglePage()
    parser.feed(html)
    parser.close()
    return obj


async def generate(data, current):
    context = {'prompt': data.prompt, 'currentHtml': current}
    if data.selection:
        context['selection'] = data.selection.model_dump()
    response = await AIHubService().gentxt(GenTxtRequest(
        model=MODEL, stream=False, max_tokens=16000,
        messages=[ChatMessage(role='system', content=GUIDE),
                  ChatMessage(role='user', content=json.dumps(context, ensure_ascii=False))]))
    try:
        return validate(response.content)
    except json.JSONDecodeError:
        # 仅本地修复外围说明，不追加未计费的请求。
        text = response.content.strip()
        return validate(text[text.find('{'):text.rfind('}') + 1])
