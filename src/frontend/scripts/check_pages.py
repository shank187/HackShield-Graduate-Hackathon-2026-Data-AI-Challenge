"""Checks the running screens: reviewer pages need a session, load, and show no broken values.

Needs the app running (docker compose up -d) and REVIEWER_PASSWORD, from the environment or .env.
Standard library only:
    python3 src/frontend/scripts/check_pages.py [frontend URL] [API URL]
"""

import json
import os
import re
import sys
import urllib.error
import urllib.request
from html.parser import HTMLParser
from pathlib import Path

BASE = sys.argv[1] if len(sys.argv) > 1 else "http://127.0.0.1:3000"
API = sys.argv[2] if len(sys.argv) > 2 else "http://127.0.0.1:8000"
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


class _Stay(urllib.request.HTTPRedirectHandler):
    def redirect_request(self, *args):  # a redirect is an answer we want to see
        return None


opener = urllib.request.build_opener(_Stay)


def get(path, token=None, base=BASE):
    request = urllib.request.Request(base + path)
    if token:
        request.add_header("Cookie", f"vc_reviewer={token}")
    try:
        with opener.open(request, timeout=60) as response:
            return response.status, response.read().decode()
    except urllib.error.HTTPError as error:
        return error.code, error.headers.get("location") or error.read().decode()


def password():
    if value := os.environ.get("REVIEWER_PASSWORD"):
        return value
    env = Path(__file__).resolve().parents[3] / ".env"
    lines = env.read_text("utf-8").splitlines() if env.is_file() else []
    found = [line.split("=", 1)[1] for line in lines if line.startswith("REVIEWER_PASSWORD=")]
    if not found or not found[-1]:
        sys.exit("Set REVIEWER_PASSWORD to check the reviewer pages.")
    return found[-1].strip().strip("\"'")


def sign_in():
    body = json.dumps({"password": password()}).encode()
    headers = {"Content-Type": "application/json"}
    request = urllib.request.Request(API + "/api/session", body, headers)
    with opener.open(request, timeout=30) as response:
        return json.load(response)["token"]


def expect(label, got, wanted):
    print("ok  " if got == wanted else "FAIL", label, got)
    return got != wanted


def check(path):
    """Return the problems of one page, and the claim pages it links to."""
    status, html = get(path, TOKEN)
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


# Without a session nothing of the review side answers.
failed = False
for path in ["/reviews", "/reviews?show=all", "/reviews/CLM-SYN-001"]:
    status, where = get(path)
    to_login = status in (303, 307) and where.startswith("/login")
    failed |= expect(f"signed out, {path} sends to sign in:", to_login, True)
failed |= expect("signed out, the API answers", get("/api/reviews", base=API)[0], 401)
status, _ = get("/reviews", "not-a-session")
failed |= expect("a made-up cookie is refused:", status in (303, 307), True)

TOKEN = sign_in()
_, claims = check("/reviews?show=all")
paths = ["/reviews", "/reviews?show=automatic", "/reviews?show=all", "/reviews?show=nonsense"]
for path in paths + sorted(set(claims)):
    problems, _ = check(path)
    failed |= bool(problems)
    print("FAIL" if problems else "ok  ", path, "; ".join(problems))

for path in ["/", "/claims/new", "/claims/track", "/login"]:
    status, _ = get(path)
    failed |= expect(f"{path} is open to anyone:", status, 307 if path == "/" else 200)
failed |= expect("an unknown claim page without its code:", get("/claims/CLM-NOPE")[0], 404)

status, _ = get("/reviews/NO-SUCH-CLAIM", TOKEN)
failed |= status != 404 or not claims
print("ok  " if status == 404 else "FAIL", "/reviews/NO-SUCH-CLAIM answers", status)
print(f"{len(set(claims))} claim pages checked")
sys.exit(failed)
