"""가상 성적표(PDF·PNG)와 기대결과.md를 test-data/source/*.json 에서 만든다.

실행: python3 scripts/make-test-data.py
- 기대값 계산은 앱 코드(src/lib)와 독립적으로 여기서 직접 한다 → 앱 계산의 정답지.
- 모든 이름·학번은 가상이다. 실제 성적표를 넣지 않는다.
"""
import html
import json
import pathlib
import subprocess

ROOT = pathlib.Path(__file__).resolve().parent.parent
SRC = ROOT / "test-data" / "source"
OUT = ROOT / "test-data"
CHROME = "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome"

POINTS = {"A+": 4.5, "A0": 4.0, "B+": 3.5, "B0": 3.0, "C+": 2.5, "C0": 2.0, "D+": 1.5, "D0": 1.0, "F": 0.0}
AREA_OF = {"전공기초": "전공필수", "전공필수": "전공필수", "전공선택": "전공선택",
           "교양필수": "교양필수", "교양선택": "교양선택", "일반선택": "일반선택"}
AREAS = ["전공필수", "전공선택", "다중전공", "교양필수", "교양선택", "일반선택"]
# 부산대 교과구분 코드 (실제 성적증명서 범례와 같은 형식)
PNU_CODES = {"01": "교양공통", "02": "기초필수", "03": "교양선택", "04": "전공필수", "05": "전공선택", "06": "부전공",
             "07": "자유선택", "19": "일반선택", "21": "교양필수", "26": "전공기초", "29": "핵심교양"}
AREA_OF.update({"교양공통": "교양필수", "기초필수": "교양필수", "부전공": "다중전공", "자유선택": "일반선택", "핵심교양": "교양선택"})
PNU_LEGEND = ("01:교양공통 02:기초필수 03:교양선택 04:전공필수 05:전공선택 06:부전공 07:자유선택 08:교직과목 09:제2전공 "
              "10:복수전공 11:심화전공 12:복수기초필수 13:대학원공동과목 14:복수전공필수 15:복수전공선택 16:연계전공 "
              "17:연계전공필수 18:연계전공선택 19:일반선택 20:전공선택,자유선택포함 21:교양필수 22:계열기초 23:기초선택 "
              "24:정보화소양 25:일반교양 26:전공기초 27:교양 28:전공 29:핵심교양 30:기초교양 31:학생자율전공 88:기타")


def canon_grade(g):
    """성적표 표기 → 앱이 쓰는 성적 값 (S→P, N→NP, 외국식 숫자 성적→P)"""
    if g == "S":
        return "P"
    if g == "N":
        return "NP"
    if g[0].isdigit():
        return "P"
    return g
TERM_ORDER = {"1": 1, "여름": 2, "2": 3, "겨울": 4}

# 가상졸업요건_심리학과.txt 를 사람이 읽고 정한 정답 요건 (4-3 변환 결과의 정답)
REQUIREMENTS = {
    "total_credits": 130,
    "areas": [
        {"area": "전공필수", "required_credits": 21,
         "required_courses": ["심리학개론", "심리통계", "발달심리학", "생물심리학", "사회심리학", "인지심리학", "실험심리학"]},
        {"area": "전공선택", "required_credits": 42, "required_courses": []},
        {"area": "교양필수", "required_credits": 6, "required_courses": ["글쓰기와 소통", "대학영어", "컴퓨팅 사고"]},
        {"area": "교양선택", "required_credits": 15, "required_courses": []},
    ],
}


def term_key(t):
    y, s = t.split("-")
    return (int(y), TERM_ORDER[s])


def norm(name):
    import re
    return re.sub(r"\[[A-Z]\]", "", name).replace(" ", "")


def compute(data):
    if data.get("format") == "pnu":
        rows = [dict(term=c[0], code=c[1], name=c[2], credits=c[3], raw=PNU_CODES[c[1]], printed_grade=c[4],
                     grade=canon_grade(c[4]), abroad=c[5] if len(c) > 5 else None) for c in data["courses"]]
    else:
        rows = [dict(term=t, name=n, credits=c, raw=r, grade=g, printed_grade=g) for t, n, c, r, g in data["courses"]]
    # 재수강: 정규화 이름별로 가장 늦은 학기만 반영
    latest = {}
    for i, r in enumerate(rows):
        k = norm(r["name"])
        if k not in latest or term_key(r["term"]) >= term_key(rows[latest[k]]["term"]):
            latest[k] = i
    for i, r in enumerate(rows):
        if latest[norm(r["name"])] != i:
            r["status"] = "제외(재수강 이전)"
        elif r["grade"] == "F":
            r["status"] = "제외(F)"
        elif r["grade"] in ("NP", "U"):
            r["status"] = "제외(NP)"
        elif r["grade"] == "P":
            r["status"] = "평점 제외(P)"
        else:
            r["status"] = "반영"
    passed = [r for r in rows if r["status"] in ("반영", "평점 제외(P)")]
    gpa_rows = [r for r in rows if latest[norm(r["name"])] == rows.index(r) and r["grade"] in POINTS]
    gpa_credits = sum(r["credits"] for r in gpa_rows)
    gpa = round(sum(POINTS[r["grade"]] * r["credits"] for r in gpa_rows) / gpa_credits, 2) if gpa_credits else None
    earned = sum(r["credits"] for r in passed)
    by_area = {a: sum(r["credits"] for r in passed if AREA_OF[r["raw"]] == a) for a in AREAS}

    passed_names = {norm(r["name"]) for r in passed}
    diag = []
    for req in REQUIREMENTS["areas"]:
        a = req["area"]
        short = max(0, req["required_credits"] - by_area[a])
        missing = [c for c in req["required_courses"] if norm(c) not in passed_names]
        diag.append(dict(area=a, required=req["required_credits"], earned=by_area[a], shortfall=short,
                         missing=missing, met=short == 0 and not missing))
    total_short = max(0, REQUIREMENTS["total_credits"] - earned)
    free = max(0, total_short - sum(d["shortfall"] for d in diag))
    f = data["form"]
    capacity = f["remainingSemesters"] * f["maxCreditsPerSemester"]
    major_rows = [r for r in gpa_rows if AREA_OF[r["raw"]] in ("전공필수", "전공선택")]
    mc = sum(r["credits"] for r in major_rows)
    major_gpa = round(sum(POINTS[r["grade"]] * r["credits"] for r in major_rows) / mc, 2) if mc else None
    return dict(rows=rows, earned=earned, gpa=gpa, major_gpa=major_gpa, by_area=by_area, diag=diag, total_short=total_short,
                free=free, capacity=capacity, feasible=total_short <= capacity)


def render_html(data, res):
    trs = []
    for r in res["rows"]:
        trs.append(f"<tr><td>{r['term']}</td><td>{html.escape(r['name'])}</td><td>{r['raw']}</td>"
                   f"<td class=c>{r['credits']}</td><td class=c>{r['grade']}</td></tr>")
    return f"""<!doctype html><html lang=ko><meta charset=utf-8><style>
body{{font-family:'Apple SD Gothic Neo',sans-serif;margin:32px;font-size:12px;color:#111}}
h1{{text-align:center;font-size:22px;margin:0 0 4px}} .sub{{text-align:center;color:#b00;margin-bottom:14px}}
table{{border-collapse:collapse;width:100%}} th,td{{border:1px solid #444;padding:4px 6px}} th{{background:#eee}}
.c{{text-align:center}} .info td{{border:none;padding:2px 6px}} .sum{{margin-top:12px;font-size:13px}}
</style><body>
<h1>{data['school']} 성 적 증 명 서</h1>
<div class=sub>※ 가상 자료 — 테스트용 (실제 성적표 아님)</div>
<table class=info><tr><td>성명: {data['fake_name']}</td><td>학번: {data['fake_student_id']}</td>
<td>소속: 사회과학대학 {data['major']}</td><td>입학: {data['form']['admissionYear']}.03.02</td></tr></table>
<table style="margin-top:8px"><tr><th>학기</th><th>교과목명</th><th>이수구분</th><th>학점</th><th>성적</th></tr>
{''.join(trs)}</table>
<div class=sum>취득학점: <b>{res['earned']}</b> &nbsp;&nbsp; 평점평균: <b>{res['gpa']:.2f}</b> / {data['gpa_scale']}</div>
<div class=sum style="color:#555">※ 재수강 과목은 최종 성적만 평점에 반영됨. P/NP 과목은 평점 계산에서 제외.</div>
</body></html>"""


TERM_TITLE = {"1": "1학기", "2": "2학기", "여름": "여름계절수업", "겨울": "겨울계절수업"}


def render_pnu(data, res):
    """실제 부산대 성적증명서와 같은 구조: 2단 표, 숫자 교과구분, 학기별 요약 줄, 하단 합계·범례. 내용은 모두 가상."""
    blocks = []
    terms = []
    for r in res["rows"]:
        if r["term"] not in terms:
            terms.append(r["term"])
    for t in terms:
        rs = [r for r in res["rows"] if r["term"] == t]
        y, sem = t.split("-")
        abroad = next((r["abroad"] for r in rs if r.get("abroad")), None)
        title = f"{y}년도 해외연수(동계)" if abroad else f"{y}년도 {TERM_TITLE[sem]}"
        lines = [f"<div class=th>{title}</div>"]
        if abroad:
            lines.append(f"<div class=th>[{abroad}]</div>")
        for r in rs:
            lines.append(f"<div class=row><span class=code>{r['code']}</span><span class=nm>{html.escape(r['name'])}</span>"
                         f"<span class=cr>{r['credits']:.1f}</span><span class=gr>{r['printed_grade']}</span></div>")
        req = sum(r["credits"] for r in rs)
        got = sum(r["credits"] for r in rs if r["grade"] not in ("F", "NP", "U"))
        graded = [r for r in rs if r["grade"] in POINTS]
        pts = sum(POINTS[r["grade"]] * r["credits"] for r in graded)
        gc = sum(r["credits"] for r in graded)
        avg = pts / gc if gc else 0
        lines.append(f"<div class=sum>신청학점:{req:.1f} 취득학점:{got:.1f} 평점계:{pts:.2f} 평점평균:{avg:.2f}<br>"
                     f"백분환산율:{(avg / 4.5 * 100 if gc else 0):.2f}</div>")
        blocks.append("".join(lines))
    half = (len(blocks) + 1) // 2
    col = lambda bs: ("<div class=col><div class=hdr><span class=code>교과<br>구분</span><span class=nm>교과목명</span>"
                      "<span class=cr>학점</span><span class=gr>성적</span></div>" + "".join(bs) + "</div>")
    return f"""<!doctype html><html lang=ko><meta charset=utf-8><style>
body{{font-family:'AppleMyungjo','Apple SD Gothic Neo',serif;margin:28px 34px;font-size:11px;color:#111}}
.top{{display:flex;justify-content:space-between;font-size:12px}} h1{{text-align:center;font-size:30px;letter-spacing:22px;margin:6px 0 2px}}
.fake{{text-align:center;color:#b00;font-size:12px;margin-bottom:10px}}
.info{{display:grid;grid-template-columns:1fr 1fr;gap:3px 30px;font-size:12px;margin-bottom:12px}} .info b{{display:inline-block;width:70px}}
.cols{{display:flex;gap:18px}} .col{{flex:1}} .hdr{{display:flex;border-top:2px solid #000;border-bottom:1px solid #000;padding:2px 0;margin-bottom:4px}}
.row{{display:flex}} .code{{width:34px}} .nm{{flex:1}} .cr{{width:46px;text-align:right}} .gr{{width:46px;text-align:center}}
.th{{text-align:center;font-weight:bold;margin-top:6px}} .sum{{text-align:center;font-size:10px;margin:4px 0 6px;color:#333}}
.total{{border-top:2px solid #000;border-bottom:2px solid #000;text-align:center;font-weight:bold;font-size:13px;margin-top:14px;padding:4px}}
.legend{{font-size:9px;margin-top:6px;line-height:1.5}}
</style><body>
<div class=top><span>제 2026 - T0000000 호 (가상)</span><span>Page : 1 / 1</span></div>
<h1>성적증명서</h1><div class=fake>※ 가상 자료 — 테스트용 (실제 성적표 아님). 실제 부산대 성적증명서의 양식만 본떴습니다.</div>
<div class=info><div><b>성 명 :</b> {data['fake_name']}</div><div><b>입학일자 :</b> {data['form']['admissionYear']}년 03월 01일</div>
<div><b>생년월일 :</b> {data['fake_birth']}</div><div><b>졸업일자 :</b></div>
<div><b>학 번 :</b> {data['fake_student_id']}</div><div><b>다중전공 :</b> 경영학과 (부전공)</div>
<div><b>소 속 :</b> 사회과학대학 {data['major']}</div><div></div></div>
<div class=cols>{col(blocks[:half])}{col(blocks[half:])}</div>
<div class=total>총취득학점:{res['earned']:.2f} &nbsp; 전공평점평균:{res['major_gpa']:.2f} &nbsp; 전체평점평균:{res['gpa']:.2f} &nbsp; 백분환산율:{res['gpa'] / 4.5 * 100:.1f}/100</div>
<div class=legend>* 교과구분 {PNU_LEGEND}<br>
* 성적등급 평점 A+ 4.5(100~95) A0 4.0(94~90) B+ 3.5(89~85) B0 3.0(84~80) C+ 2.5(79~75) C0 2.0(74~70) D+ 1.5(69~65) D0 1.0(64~60) F 0.0(60점미만) P,S:급제 F0,U:낙제 N:Non Pass<br>
* 위 교과목뒤에 표시된 영문자중 [C]는 중국어, [E]는 영어, [F]는 프랑스어, [G]는 독일어, [J]는 일본어, [R]은 러시아어로 강의함.<br>
* 국외교류대학 이수과목은 취득학점에는 포함하지만 평점평균 산출에는 포함되지 않음.</div>
</body></html>"""


def chrome(args):
    subprocess.run([CHROME, "--headless=new", "--disable-gpu", "--no-pdf-header-footer", *args],
                   check=True, capture_output=True, timeout=60)


def expected_md(items):
    out = ["# 기대결과 (정답지)", "",
           "> `scripts/make-test-data.py`가 앱 코드와 독립적으로 계산한 값이다. 앱 결과가 이와 다르면 앱이 틀린 것이다.",
           "> 요건은 `가상졸업요건_심리학과.txt`를 사람이 읽고 정한 정답(전공 63 = 전공필수 21 + 전공선택 42).", ""]
    for data, res in items:
        f = data["form"]
        out += [f"## {data['title']}", "",
                f"- 입력: {data['school']} / {data['major']} / {f['admissionYear']} / 남은 {f['remainingSemesters']}학기 / 학기당 최대 {f['maxCreditsPerSemester']}학점",
                f"- 성적표 과목 줄 수: **{len(res['rows'])}** (재수강 포함, 추출 시 모두 나와야 함)",
                f"- 반영 이수 학점: **{res['earned']}**, 평점: **{res['gpa']:.2f} / {data['gpa_scale']}** (성적표 인쇄값 = printed)",
                f"- 개인정보(`{data['fake_name']}`, `{data['fake_student_id']}`)는 추출·저장되면 **안 됨**", "",
                "| 과목 | 학기 | 성적 | 반영 |", "|---|---|---|---|"]
        if data.get("format") == "pnu":
            out.insert(len(out) - 2, f"- 부산대 양식: 전공평점평균 {res['major_gpa']:.2f} 이 아니라 **전체평점평균 {res['gpa']:.2f}** 가 printed_gpa로 나와야 함. 숫자 교과구분 코드 → 범례 이름으로 변환돼야 함")
            out.insert(len(out) - 2, "")
        out += [f"| {r['name']} | {r['term']} | {r['grade']}" + (f" (성적표: {r['printed_grade']})" if r['printed_grade'] != r['grade'] else "")
                + f" | {r['status']} |" for r in res["rows"] if r["status"] != "반영"]
        out += ["", "| 영역 | 필요 | 이수 | 부족 | 미이수 필수 과목 | 충족 |", "|---|---|---|---|---|---|"]
        for d in res["diag"]:
            out.append(f"| {d['area']} | {d['required']} | {d['earned']} | {d['shortfall']} | {', '.join(d['missing']) or '-'} | {'✅' if d['met'] else '❌'} |")
        out.append(f"| (일반선택 이수) | - | {res['by_area']['일반선택']} | - | - | - |")
        if res['by_area']['다중전공']:
            out.append(f"| (다중전공 이수) | - | {res['by_area']['다중전공']} | - | - | - |")
        out += ["", f"- 총 졸업학점: 필요 130 / 이수 {res['earned']} / **부족 {res['total_short']}**",
                f"- 영역 무관 부족(free_shortfall): **{res['free']}**",
                f"- 남은 기간 최대 수강 가능: {res['capacity']} → "
                + ("**기간 내 충족 가능**" if res["feasible"] else "**기간 내 충족 불가 경고가 떠야 함**"), ""]
    return "\n".join(out)


def main():
    items = []
    for p in sorted(SRC.glob("transcript-*.json")):
        data = json.loads(p.read_text(encoding="utf-8"))
        res = compute(data)
        items.append((data, res))
        h = SRC / f"{data['title']}.html"
        h.write_text((render_pnu if data.get("format") == "pnu" else render_html)(data, res), encoding="utf-8")
        pdf = OUT / f"{data['title']}.pdf"
        chrome([f"--print-to-pdf={pdf}", h.as_uri()])
        print("PDF", pdf.name, pdf.stat().st_size, "bytes")
        if data["id"] == "A":  # 이미지 입력 테스트용
            png = OUT / "가상성적표_C_이미지.png"
            chrome([f"--screenshot={png}", "--window-size=900,1250", "--hide-scrollbars", h.as_uri()])
            print("PNG", png.name, png.stat().st_size, "bytes")
    (OUT / "기대결과.md").write_text(expected_md(items), encoding="utf-8")
    print("기대결과.md 작성")


if __name__ == "__main__":
    main()
