"""PDF investigation report generation (ReportLab)."""
from __future__ import annotations

import io
from datetime import datetime, timezone
from xml.sax.saxutils import escape

from reportlab.lib import colors
from reportlab.lib.enums import TA_LEFT
from reportlab.lib.pagesizes import A4
from reportlab.lib.styles import ParagraphStyle, getSampleStyleSheet
from reportlab.lib.units import mm
from reportlab.platypus import KeepTogether, Paragraph, SimpleDocTemplate, Spacer, Table, TableStyle

from .. import models as m

DISCLAIMER = ("Automated findings are preliminary analytical observations. They are not proof of wrongdoing "
              "and must be independently reviewed.")
NAVY = colors.HexColor("#0f172a")
BLUE = colors.HexColor("#2563eb")
GREY = colors.HexColor("#64748b")
LIGHT = colors.HexColor("#f1f5f9")
CATEGORY_LABEL = {
    "time": "Time mismatch", "date": "Date mismatch", "quantity": "Quantity difference", "object": "Object description",
    "state": "Status / condition", "sequence": "Event sequence", "action": "Conflicting action", "location": "Location mismatch",
    "insufficient_context": "Insufficient context",
}
STATUS_LABEL = {"pending": "Pending review", "reviewed": "Reviewed", "resolved": "Resolved", "needs_review": "Requires further review"}


def build_report(inv: m.Investigation) -> bytes:
    buf = io.BytesIO()
    doc = SimpleDocTemplate(buf, pagesize=A4, leftMargin=18 * mm, rightMargin=18 * mm, topMargin=18 * mm, bottomMargin=18 * mm,
                            title=f"FactLens report {inv.id}", author="FactLens")
    ss = getSampleStyleSheet()
    h1 = ParagraphStyle("h1", parent=ss["Title"], alignment=TA_LEFT, textColor=NAVY, fontSize=20, spaceAfter=2)
    h2 = ParagraphStyle("h2", parent=ss["Heading2"], textColor=NAVY, fontSize=13, spaceBefore=12, spaceAfter=6)
    body = ParagraphStyle("b", parent=ss["BodyText"], fontSize=9.5, leading=13)
    small = ParagraphStyle("s", parent=body, fontSize=8.5, textColor=GREY)
    quote = ParagraphStyle("q", parent=body, fontSize=9, leftIndent=6, textColor=colors.HexColor("#1e293b"), backColor=LIGHT, borderPadding=4)
    witness = {w.id: w for w in inv.witnesses}
    notes_by_finding: dict[str, list[m.InvestigationNote]] = {}
    for n in inv.notes:
        notes_by_finding.setdefault(n.finding_id or "", []).append(n)

    real = [f for f in inv.findings if f.category != "insufficient_context"]
    unclear = [f for f in inv.findings if f.category == "insufficient_context"]
    last = inv.history[0] if inv.history else None
    story = [
        Paragraph("FactLens · Investigation Report", small),
        Paragraph(escape(inv.title), h1),
        Paragraph(f"Case ID <b>{inv.id}</b> · Generated {datetime.now(timezone.utc).strftime('%d %b %Y %H:%M UTC')}", small),
        Spacer(1, 8),
        Table([[Paragraph(f"<b>Notice.</b> {DISCLAIMER}", ParagraphStyle('d', parent=body, textColor=colors.HexColor('#7c2d12')))]],
              colWidths=[doc.width], style=TableStyle([("BACKGROUND", (0, 0), (-1, -1), colors.HexColor("#fff7ed")),
                                                        ("BOX", (0, 0), (-1, -1), 0.6, colors.HexColor("#fdba74")),
                                                        ("LEFTPADDING", (0, 0), (-1, -1), 8), ("TOPPADDING", (0, 0), (-1, -1), 6),
                                                        ("BOTTOMPADDING", (0, 0), (-1, -1), 6)])),
        Paragraph("Investigation details", h2),
    ]
    details = [
        ["Case ID", inv.id], ["Title", inv.title], ["Incident date", inv.incident_date or "—"],
        ["Location", inv.location or "—"], ["Status", inv.status.replace("_", " ").title()],
        ["Statements", str(len(inv.statements))], ["Witnesses", ", ".join(w.label + (f" ({w.role})" if w.role else "") for w in inv.witnesses) or "—"],
        ["Last analysis", f"{last.completed_at:%d %b %Y %H:%M} · engine: {last.provider}" if last and last.completed_at else "Not analysed"],
    ]
    story.append(_kv_table(details, doc.width, body))
    if inv.description:
        story += [Spacer(1, 6), Paragraph(escape(inv.description), body)]

    story.append(Paragraph("Analysis summary", h2))
    by_cat: dict[str, int] = {}
    for f in real:
        by_cat[f.category] = by_cat.get(f.category, 0) + 1
    by_status: dict[str, int] = {}
    for f in real:
        by_status[f.review_status] = by_status.get(f.review_status, 0) + 1
    summary = (f"{len(real)} potential inconsistenc{'y' if len(real) == 1 else 'ies'} identified across {len(inv.statements)} statements"
               + (f"; {len(unclear)} comparison(s) flagged as insufficient context" if unclear else "") + ".")
    story.append(Paragraph(summary, body))
    if by_cat:
        rows = [["Category", "Count"]] + [[CATEGORY_LABEL.get(k, k), str(v)] for k, v in sorted(by_cat.items())]
        rows += [["Review status", ""]] + [[STATUS_LABEL.get(k, k), str(v)] for k, v in sorted(by_status.items())]
        t = Table(rows, colWidths=[doc.width * 0.7, doc.width * 0.3])
        t.setStyle(TableStyle([("FONT", (0, 0), (-1, 0), "Helvetica-Bold"), ("FONT", (0, len(by_cat) + 1), (-1, len(by_cat) + 1), "Helvetica-Bold"),
                               ("FONTSIZE", (0, 0), (-1, -1), 9), ("LINEBELOW", (0, 0), (-1, -1), 0.3, colors.HexColor("#e2e8f0")),
                               ("TOPPADDING", (0, 0), (-1, -1), 3), ("BOTTOMPADDING", (0, 0), (-1, -1), 3)]))
        story += [Spacer(1, 6), t]

    story.append(Paragraph("Potential inconsistencies", h2))
    if not real:
        story.append(Paragraph("No potential inconsistencies were identified by the automated comparison. This does not establish that the statements are accurate.", body))
    for f in real:
        wa, wb = witness.get(f.witness_a_id), witness.get(f.witness_b_id)
        block = [
            Paragraph(f"<b>{f.code} · {CATEGORY_LABEL.get(f.category, f.category)}</b> — {escape(f.subject)}", ParagraphStyle('fh', parent=body, fontSize=10.5, textColor=NAVY)),
            Paragraph(f"Comparison confidence: {f.confidence_label} ({f.confidence:.2f}) · Review status: <b>{STATUS_LABEL.get(f.review_status, f.review_status)}</b>", small),
            Spacer(1, 3),
            _kv_table([[f"{wa.label if wa else 'Witness'} value", f.value_a], [f"{wb.label if wb else 'Witness'} value", f.value_b]], doc.width, body),
            Spacer(1, 3),
            Paragraph(f"<b>{escape(wa.label if wa else '')} excerpt:</b>", small), Paragraph(f"“{escape(f.excerpt_a)}”", quote), Spacer(1, 3),
            Paragraph(f"<b>{escape(wb.label if wb else '')} excerpt:</b>", small), Paragraph(f"“{escape(f.excerpt_b)}”", quote), Spacer(1, 4),
            Paragraph(f"<b>Explanation.</b> {escape(f.explanation)}", body),
            Paragraph(f"<i>Uncertainty:</i> {escape(f.caveat)}", small),
        ]
        for n in notes_by_finding.get(f.id, []):
            block.append(Paragraph(f"<b>Reviewer note</b> ({escape(n.author)}, {n.created_at:%d %b %Y %H:%M}): {escape(n.text)}", body))
        block.append(Spacer(1, 10))
        story.append(KeepTogether(block))

    if unclear:
        story.append(Paragraph("Comparisons with insufficient context", h2))
        for f in unclear:
            story.append(Paragraph(f"<b>{f.code}</b> {escape(f.subject)}: {escape(f.explanation)}", body))

    general = notes_by_finding.get("", [])
    if general:
        story.append(Paragraph("Investigator notes", h2))
        for n in general:
            story.append(Paragraph(f"<b>{escape(n.author)}</b> · {n.created_at:%d %b %Y %H:%M}: {escape(n.text)}", body))

    story.append(Paragraph("Appendix · Original statements", h2))
    for st in inv.statements:
        w = witness.get(st.witness_id)
        story += [Paragraph(f"<b>{escape(w.label if w else 'Witness')}</b>{(' · ' + escape(w.role)) if w and w.role else ''} · source: {st.source_type}"
                            + (f" ({escape(st.filename)})" if st.filename else ""), body),
                  Paragraph(escape(st.original_text).replace("\n", "<br/>"), quote), Spacer(1, 6)]
    story += [Spacer(1, 10), Paragraph(DISCLAIMER, small),
              Paragraph("Confidence indicates how strongly the engine believes two facts refer to the same event and differ. It is not a probability that any witness is mistaken or untruthful.", small)]

    def _footer(canvas, d):
        canvas.saveState()
        canvas.setFont("Helvetica", 7.5)
        canvas.setFillColor(GREY)
        canvas.drawString(18 * mm, 10 * mm, f"FactLens · {inv.id} · Fictional demonstration data · Preliminary – requires human review")
        canvas.drawRightString(A4[0] - 18 * mm, 10 * mm, f"Page {d.page}")
        canvas.restoreState()

    doc.build(story, onFirstPage=_footer, onLaterPages=_footer)
    return buf.getvalue()


def _kv_table(rows, width, style):
    data = [[Paragraph(f"<b>{escape(str(k))}</b>", style), Paragraph(escape(str(v)), style)] for k, v in rows]
    t = Table(data, colWidths=[width * 0.28, width * 0.72])
    t.setStyle(TableStyle([("VALIGN", (0, 0), (-1, -1), "TOP"), ("LINEBELOW", (0, 0), (-1, -1), 0.3, colors.HexColor("#e2e8f0")),
                           ("TOPPADDING", (0, 0), (-1, -1), 3), ("BOTTOMPADDING", (0, 0), (-1, -1), 3)]))
    return t
