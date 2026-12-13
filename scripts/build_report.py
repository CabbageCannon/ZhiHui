"""生成可编辑、可用浏览器打印为 PDF 的 A4 报告。额外依赖见 requirements-docs.txt。"""

from pathlib import Path
import re

import markdown

ROOT = Path(__file__).resolve().parents[1]
source = (ROOT / "docs/课程报告.md").read_text(encoding="utf-8")
body = markdown.markdown(source, extensions=["tables", "fenced_code"])
body = re.sub(r'<h2>(第[一二三四五]章.*?)</h2>', r'<h2 class="chapter">\1</h2>', body)
cover = """<section class="cover">
<p class="school">华南理工大学</p><h1>数据库系统课程报告</h1>
<h2>学术会议管理系统</h2><p class="subtitle">React 与 FastAPI 的设计与实现</p>
<table class="identity"><tr><th>学院</th><td>________________________</td></tr><tr><th>专业班级</th><td>________________________</td></tr><tr><th>姓名</th><td>________________________</td></tr><tr><th>学号</th><td>________________________</td></tr><tr><th>指导教师</th><td>________________________</td></tr></table>
<p class="date">2026 年 12 月</p></section>"""
css = """
@page { size:A4; margin:22mm 20mm 22mm; }
* { box-sizing:border-box; }
body { margin:0; color:#111; font-family:'SimSun','Songti SC','Microsoft YaHei',serif; font-size:11pt; line-height:1.8; }
main { max-width:170mm; margin:auto; }
h1,h2,h3 { font-family:'SimHei','Microsoft YaHei',sans-serif; color:#111; line-height:1.6; break-after:avoid; }
h1 { font-size:20pt; text-align:center; margin:0 0 8mm; }
main > h1 { display:none; }
h2 { font-size:16pt; margin:8mm 0 6mm; padding-top:0; }
h2.chapter { break-before:page; margin-top:0; }
h3 { font-size:12pt; margin:5mm 0 3mm; }
p { margin:0 0 3mm; text-align:justify; overflow-wrap:anywhere; orphans:3; widows:3; break-inside:avoid; }
table { border-collapse:collapse; width:100%; font-size:9pt; line-height:1.55; margin:4mm 0 6mm; table-layout:auto; }
th,td { border:1px solid #888; padding:1.5mm 2mm; text-align:left; overflow-wrap:anywhere; }
th:first-child,td:first-child { min-width:10mm; }
th { font-weight:bold; background:#f1f1f1; }
thead { display:table-header-group; }
tr { break-inside:avoid; }
img { display:block; max-width:100%; max-height:100mm; object-fit:contain; margin:5mm auto 2mm; break-inside:avoid; }
p:has(img) { break-inside:avoid; break-after:avoid; }
p:has(img) + p { text-align:center; font-size:10pt; break-before:avoid; margin-bottom:7mm; }
code { font-size:9pt; font-family:Consolas,monospace; overflow-wrap:anywhere; }
pre { white-space:pre-wrap; background:#f6f6f6; padding:4mm; }
.cover { min-height:250mm; text-align:center; padding-top:20mm; break-after:page; }
.cover .school { font-family:'SimHei','Microsoft YaHei',sans-serif; font-size:25pt; text-align:center; margin-bottom:20mm; }
.cover h1 { font-size:25pt; margin-bottom:15mm; }
.cover h2 { font-size:20pt; break-before:auto; margin-bottom:3mm; }
.cover .subtitle { text-align:center; font-size:12pt; margin-bottom:23mm; }
.identity { width:115mm; margin:0 auto 23mm; font-size:12pt; }
.identity th,.identity td { border:none; background:none; padding:3mm; }
.identity th { width:30mm; font-weight:normal; }
.cover .date { text-align:center; font-size:12pt; }
@media screen { body { background:#e9e9e9; } .cover, main { background:white; padding:20mm; max-width:210mm; margin:10mm auto; } h2 { padding-top:8mm; } }
"""
html = f'<!doctype html><html lang="zh-CN"><head><meta charset="UTF-8"><title>学术会议管理系统课程报告</title><style>{css}</style></head><body>{cover}<main>{body}</main></body></html>'
output = ROOT / "docs/课程报告.html"
output.write_text(html, encoding="utf-8")
print(output)
