#!/usr/bin/env python3
"""
Lager veiledningen til nye administratorer: A4, seks sider, som PDF.

    python3 verktoy/lag-adminveiledning.py

Havner i verktoy/adminveiledning/, og kopieres til web/vedlegg/, der
nettsiden henter den og legger den ved invitasjonen til nye administratorer.
Kopien må committes for at en ny utgave skal gå ut. Innholdet står i
verktoy/adminveiledning.html — endres appen, må teksten der følge med.

Krever det samme som lag-flygeblad.py: Google Chrome, segno, Pillow og pymupdf.
"""

import importlib.util
import shutil
import subprocess
import sys
from pathlib import Path

import pymupdf

HER = Path(__file__).resolve().parent
ROT = HER.parent
UT = HER / "adminveiledning"
VEDLEGG = ROT / "web" / "vedlegg"
SIDER = 6

# Måler i nettleseren om noe går ned i bunnteksten eller ut av siden. .side
# skjuler det som renner over, så ellers ville tekst forsvunnet i stillhet.
MAAL = """<script>addEventListener("load",()=>{const feil=[];
document.querySelectorAll(".side").forEach((s,i)=>{const grense=s.querySelector(".bunn").getBoundingClientRect().top;
let ned=0;s.querySelectorAll(":scope > :not(.bunn)").forEach(e=>ned=Math.max(ned,e.getBoundingClientRect().bottom));
if(ned>grense-4)feil.push(`side ${i+1}: ${Math.round((ned-grense)/3.78)} mm for lang`)});
document.documentElement.dataset.feil=feil.join("; ")||"ingen"})</script>"""


def main() -> None:
    spec = importlib.util.spec_from_file_location("lag_flygeblad", HER / "lag-flygeblad.py")
    f = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(f)

    html = (HER / "adminveiledning.html").read_text(encoding="utf-8")
    for navn, verdi in {
        "{{FONTER}}": (ROT / "node_modules" / "@expo-google-fonts").as_uri(),
        "{{BILDER}}": (HER / "adminveiledning-bilder").as_uri(),
        "{{MERKE}}": f.lag_merke(),
    }.items():
        html = html.replace(navn, verdi)

    UT.mkdir(parents=True, exist_ok=True)
    kilde = UT / "adminveiledning.html"
    kilde.write_text(html.replace("</body>", MAAL + "</body>"), encoding="utf-8")
    chrome = [f.CHROME, "--headless=new", "--disable-gpu", "--virtual-time-budget=5000"]

    dom = subprocess.run([*chrome, "--dump-dom", kilde.as_uri()], check=True, capture_output=True, text=True).stdout
    feil = dom.split('data-feil="', 1)[1].split('"', 1)[0] if 'data-feil="' in dom else "fikk ikke målt"

    pdf = UT / "skjold-veiledning-administratorer.pdf"
    subprocess.run([*chrome, "--no-pdf-header-footer", f"--print-to-pdf={pdf}", kilde.as_uri()],
                   check=True, capture_output=True)
    dok = pymupdf.open(pdf)
    for i, side in enumerate(dok, start=1):
        side.get_pixmap(dpi=90).save(UT / f"side-{i}.png")
    print(f"{pdf.relative_to(ROT)}  ({pdf.stat().st_size // 1024} kB, {dok.page_count} sider)")
    if feil != "ingen" or dok.page_count != SIDER:
        sys.exit(f"Noe renner over: {feil}")
    VEDLEGG.mkdir(exist_ok=True)
    shutil.copy(pdf, VEDLEGG / pdf.name)
    print(f"Kopiert til {VEDLEGG.relative_to(ROT)}/")


if __name__ == "__main__":
    main()
