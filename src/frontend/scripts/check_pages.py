"""Checks the running reviewer screens: pages load, references lead somewhere, no broken values.

Needs the app running (docker compose up -d). Standard library only:
    python3 src/frontend/scripts/check_pages.py [http://127.0.0.1:3000]
"""

import re
import sys
import urllib.error
import urllib.request
from html.parser import HTMLParser

BASE = sys.argv[1] if len(sys.argv) > 1 else "http://127.0.0.1:3000"
BROKEN = re.compile(r"\b(NaN|undefined|Invalid Date)\b|\[object ")
VOID = {"br", "img", "input", "meta", "link", "hr", "wbr", "source", "path", "circle", "line"}


class Page(HTMLParser):
    def __init__(self, html):
        super().__init__()
        self.ids, self.links, self.text = [], [], []
        self.h1 = self.hidden = self.details = 0
        self.folded = set()
        self.feed(html)

    def handle_starttag(self, tag, attrs):
        attrs = dict(attrs)
        self.h1 += tag == "h1"
        self.hidden += tag in ("script", "style")
        self.details += tag == "details"
        if "id" in attrs:
            self.ids.append(attrs["id"])
            if self.details:
                self.folded.add(attrs["id"])
        if tag == "a" and attrs.get("href"):
            self.links.append(attrs["href"])

    def handle_endtag(self, tag):
        self.hidden -= tag in ("script", "style")
        self.details -= tag == "details"

    def handle_data(self, data):
        if not self.hidden:
            self.text.append(data)


def get(path):
    try:
        with urllib.request.urlopen(BASE + path, timeout=60) as response:
            return response.status, response.read().decode()
    except urllib.error.HTTPError as error:
        return error.code, error.read().decode()


def check(path):
    """Return the problems of one page, and the claim pages it links to."""
    status, html = get(path)
    if status != 200:
        return [f"status {status}"], []
    page = Page(html)
    problems = []
    if page.h1 != 1:
        problems.append(f"{page.h1} h1 headings")
    if repeated := sorted({i for i in page.ids if page.ids.count(i) > 1}):
        problems.append(f"repeated ids: {repeated}")
    for anchor in sorted({link[1:] for link in page.links if link.startswith("#")}):
        if anchor not in page.ids:
            problems.append(f"link to missing #{anchor}")
        elif anchor in page.folded:
            problems.append(f"link to #{anchor}, which is folded away")
    if found := BROKEN.search(" ".join(page.text)):
        problems.append(f"broken value on screen: {found.group().strip()!r}")
    claims = [link for link in page.links if re.fullmatch(r"/reviews/[A-Za-z0-9-]+", link)]
    return problems, claims


failed = False
_, claims = check("/reviews?show=all")
paths = ["/reviews", "/reviews?show=automatic", "/reviews?show=all", "/reviews?show=nonsense"]
for path in paths + sorted(set(claims)):
    problems, _ = check(path)
    failed |= bool(problems)
    print("FAIL" if problems else "ok  ", path, "; ".join(problems))

status, _ = get("/reviews/NO-SUCH-CLAIM")
failed |= status != 404 or not claims
print("ok  " if status == 404 else "FAIL", "/reviews/NO-SUCH-CLAIM answers", status)
print(f"{len(set(claims))} claim pages checked")
sys.exit(failed)
