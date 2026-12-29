"""Refresh a small published, citable price report and its public RSS feed.
No list entries leave NaNákup; no scraping of product pages or flyer images.
"""
import json
import re
import sys
import urllib.request
import xml.etree.ElementTree as ET
from datetime import datetime
from pathlib import Path
from zoneinfo import ZoneInfo
from urllib.parse import urlparse

ROOT = Path(__file__).resolve().parents[1]
OUT = ROOT / "public" / "deals-data.json"
SOURCE = "https://letakovalupa.cz/cenovy-barometr"
RSS = "https://letakovalupa.cz/rss.xml"
today = datetime.now(ZoneInfo("Europe/Prague")).date().isoformat()
data = {"generatedOn": today, "reportOk": False, "flyersOk": False, "offers": [], "flyers": [], "week": "", "weekFrom": "", "weekTo": ""}

def fetch(url):
    request = urllib.request.Request(url, headers={"User-Agent": "NaNakup/1.0 (published price report and RSS reader)"})
    with urllib.request.urlopen(request, timeout=25) as res:
        raw = res.read(2_000_001)
        if len(raw) > 2_000_000:
            raise ValueError("Feed too large")
        return raw

def source_link(value):
    p = urlparse(value or "")
    return p.scheme == "https" and p.netloc == "letakovalupa.cz" and bool(p.path)

def iso_date(value):
    return isinstance(value, str) and bool(re.fullmatch(r"\d{4}-\d{2}-\d{2}", value))

def positive(value):
    return isinstance(value, (int, float)) and not isinstance(value, bool) and 0 < value < 100000

try:
    raw = json.loads(fetch(SOURCE + "/report.json"))
    if not isinstance(raw, list) or len(raw)>1000:
        raise ValueError("Unexpected report format")
    for r in raw:
        if not isinstance(r, dict) or r.get("source") != SOURCE or r.get("currency") != "CZK":
            continue
        if not all(isinstance(r.get(k), str) and r[k].strip() for k in ("product","store","lowestOffer","lowestPack")):
            continue
        if not (positive(r.get("lowest")) and positive(r.get("lowestPrice")) and r.get("unit") in ("kg", "l","ks") and source_link(r.get("scan"))):
            continue
        if not all(iso_date(r.get(k)) for k in ("date","lowestFrom","lowestTo")) or r["lowestFrom"] > r["lowestTo"]:
            continue
        # The publisher excludes prices conditional on loyalty or an app.
        data["offers"].append({"product":r["product"], "retailer":r["store"], "offer":r["lowestOffer"],
            "packageSize":r["lowestPack"], "priceCzk":r["lowestPrice"], "unitPriceCzk":r["lowest"], "unit":r["unit"],
            "validFrom":r["lowestFrom"], "validTo":r["lowestTo"], "sourceUrl":r["scan"], "verifiedOn":r["date"],
            "loyaltyRequired":False})
    if raw and isinstance(raw[0], dict):
        for k, field in (("week", "week"), ("from", "weekFrom"), ("to", "weekTo")):
            data[field] = raw[0].get(k, "") if isinstance(raw[0].get(k), str) else ""
    data["reportOk"] = True
except Exception as exc:
    print("Price report unavailable:", exc, file=sys.stderr)

try:
    doc = ET.fromstring(fetch(RSS))
    for item in doc.findall(".//item")[:100]:
        link = item.findtext("link", "")
        if not source_link(link):
            continue
        title = item.findtext("title", "").strip()
        validity = item.findtext("description", "").strip()
        if title:
            data["flyers"].append({"retailerId":urlparse(link).path.split("/")[1],
                "title":title, "validity":validity, "sourceUrl":link})
    data["flyersOk"] = True
except Exception as exc:
    print("Flyer RSS unavailable:", exc, file=sys.stderr)

OUT.write_text(json.dumps(data, ensure_ascii=False, separators=(",",":"))+"\n", encoding="utf-8")
print(f"Published {len(data['offers'])} price rows and {len(data['flyers'])} RSS links; {today}")
