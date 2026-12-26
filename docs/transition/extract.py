"""Offline reconciliation only. Inputs: Clerk PDF, Senate XML, Class I and III HTML."""
import hashlib, html, json, re, subprocess, sys
from pathlib import Path
from xml.etree import ElementTree as ET

pdf, senate, class1, class3 = map(Path, sys.argv[1:])
assert hashlib.sha256(pdf.read_bytes()).hexdigest() == "024db226eabbe9009afd782d0c7846bc7e75bcf5152148255e65a889d1e64fe6"
states = {name.upper(): code for code, name in re.findall(r'([A-Z]{2}): "([A-Za-z ]+)"', Path("shared/casework.ts").read_text().split("export const STATES:")[1].split("};")[0])}
assert len(states)==56
house = {}
text = subprocess.check_output(["pdftotext","-layout",str(pdf),"-"],text=True)
for line in text.splitlines():
    if line.strip() in states:
        state = states[line.strip()]
    if ".." not in line:
        continue
    left = line.split("..",1)[0].strip()
    district, name = re.fullmatch(r"(?:(\d+)\s+)?(.+)",left).groups()
    seat = state + (district or "0").zfill(2)
    assert seat not in house and not re.search(r"\d|\.\.",name)
    house[seat] = name
assert len(house)==441 and len(set(house.values()))==441
for state in states.values():
    seats = sorted(int(k[2:]) for k in house if k.startswith(state))
    assert seats and (seats==[0] or seats==list(range(1,len(seats)+1)))
continuing = {}
pending = []
classes = {"I":class1.read_text(),"III":class3.read_text()}
for member in ET.parse(senate).getroot().findall("member"):
    state = member.findtext("state")
    term = member.findtext("class").split()[1]
    key = state+"-"+term
    if term=="II" or key in ("OH-III","FL-III"):
        pending.append(key)
        continue
    surname = member.findtext("last_name")
    matches = re.findall(r"<td><a [^>]+>([^<]+)</a> \(.-"+state+r"\)</td>",classes[term])
    assert any(html.unescape(m).startswith(surname+",") for m in matches), (key,surname,matches)
    continuing[key] = member.findtext("first_name")+" "+surname
assert len(continuing)==65 and len(set(pending))==35
print(json.dumps(dict(house=house,continuing=continuing,electionSeats=sorted(pending)),ensure_ascii=False,indent=2))
