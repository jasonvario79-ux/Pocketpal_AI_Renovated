"""Offline DOCX/Markdown/TXT document generation for PocketPal Android.

Only structured document inputs are accepted. This module does not execute
arbitrary Python source supplied by the model or user.
"""
import json
import os
import re
import time
import zipfile
import xml.etree.ElementTree as ET

W = "http://schemas.openxmlformats.org/wordprocessingml/2006/main"
REL = "http://schemas.openxmlformats.org/package/2006/relationships"
CT = "http://schemas.openxmlformats.org/package/2006/content-types"
CORE = "http://schemas.openxmlformats.org/package/2006/metadata/core-properties"
DC = "http://purl.org/dc/elements/1.1/"
DCTERMS = "http://purl.org/dc/terms/"
XSI = "http://www.w3.org/2001/XMLSchema-instance"
ET.register_namespace("w", W)
ET.register_namespace("", REL)


def q(tag):
    return "{%s}%s" % (W, tag)


def clean(value):
    value = str(value or "")
    return "".join(ch for ch in value if ch in "\n\r\t" or ord(ch) >= 32)


def filename_for(value, extension):
    base = os.path.splitext(os.path.basename(str(value or "document")))[0]
    base = re.sub(r"[^A-Za-z0-9._-]+", "_", base).strip("._-")[:80] or "document"
    return "%s.%s" % (base, extension)


def unique_path(folder, filename):
    candidate = os.path.join(folder, filename)
    if not os.path.exists(candidate):
        return candidate
    root, ext = os.path.splitext(filename)
    suffix = 2
    while True:
        candidate = os.path.join(folder, "%s_%d%s" % (root, suffix, ext))
        if not os.path.exists(candidate):
            return candidate
        suffix += 1


def split_row(line):
    return [part.strip() for part in line.strip().strip("|").split("|")]


def table_separator(line):
    cells = split_row(line)
    return bool(cells) and all(re.match(r"^:?-{3,}:?$", c.replace(" ", "")) for c in cells)


def parse_markdown(content):
    lines = content.replace("\r\n", "\n").replace("\r", "\n").split("\n")
    result = []
    i = 0
    while i < len(lines):
        line = lines[i].strip()
        if not line:
            i += 1
            continue
        if line.startswith("|") and i + 1 < len(lines) and table_separator(lines[i + 1]):
            rows = [split_row(line)]
            i += 2
            while i < len(lines) and lines[i].strip().startswith("|"):
                rows.append(split_row(lines[i]))
                i += 1
            result.append({"kind": "table", "rows": rows})
            continue
        heading = re.match(r"^(#{1,3})\s+(.+)$", line)
        bullet = re.match(r"^[-*+]\s+(.+)$", line)
        numbered = re.match(r"^\d+[.)]\s+(.+)$", line)
        if heading:
            result.append({"kind": "heading", "level": len(heading.group(1)), "text": heading.group(2)})
            i += 1
        elif bullet:
            result.append({"kind": "bullet", "text": bullet.group(1)})
            i += 1
        elif numbered:
            result.append({"kind": "numbered", "text": line})
            i += 1
        elif line.startswith(">"):
            result.append({"kind": "quote", "text": line[1:].strip()})
            i += 1
        elif re.match(r"^(---+|\*\*\*+|___+)$", line):
            result.append({"kind": "rule"})
            i += 1
        else:
            para = [line]
            i += 1
            while i < len(lines) and lines[i].strip():
                nxt = lines[i].strip()
                if (re.match(r"^(#{1,3})\s+", nxt) or re.match(r"^[-*+]\s+", nxt)
                    or re.match(r"^\d+[.)]\s+", nxt) or nxt.startswith("|")
                    or nxt.startswith(">") or re.match(r"^(---+|\*\*\*+|___+)$", nxt)):
                    break
                para.append(nxt)
                i += 1
            result.append({"kind": "paragraph", "text": " ".join(para)})
    return result


def add_run(paragraph, value, bold=False, italic=False, code=False):
    run = ET.SubElement(paragraph, q("r"))
    if bold or italic or code:
        props = ET.SubElement(run, q("rPr"))
        if bold:
            ET.SubElement(props, q("b"))
        if italic:
            ET.SubElement(props, q("i"))
        if code:
            fonts = ET.SubElement(props, q("rFonts"))
            fonts.set(q("ascii"), "Consolas")
            fonts.set(q("hAnsi"), "Consolas")
    node = ET.SubElement(run, q("t"))
    node.set("{http://www.w3.org/XML/1998/namespace}space", "preserve")
    node.text = value


def add_inline(paragraph, value):
    pattern = re.compile(r"(\*\*[^*]+\*\*|\*[^*]+\*|`[^`]+`)")
    offset = 0
    for match in pattern.finditer(value):
        if match.start() > offset:
            add_run(paragraph, value[offset:match.start()])
        token = match.group(0)
        if token.startswith("**"):
            add_run(paragraph, token[2:-2], bold=True)
        elif token.startswith("*"):
            add_run(paragraph, token[1:-1], italic=True)
        else:
            add_run(paragraph, token[1:-1], code=True)
        offset = match.end()
    if offset < len(value):
        add_run(paragraph, value[offset:])


def add_paragraph(parent, value, style=None, indent=False, quote=False):
    p = ET.SubElement(parent, q("p"))
    if style or indent or quote:
        props = ET.SubElement(p, q("pPr"))
        if style:
            style_node = ET.SubElement(props, q("pStyle"))
            style_node.set(q("val"), style)
        if indent or quote:
            ind = ET.SubElement(props, q("ind"))
            ind.set(q("left"), "480" if quote else "360")
            if indent:
                ind.set(q("hanging"), "180")
    add_inline(p, clean(value))
    return p


def add_table(parent, rows):
    if not rows:
        return
    columns = max(len(row) for row in rows)
    table = ET.SubElement(parent, q("tbl"))
    borders = ET.SubElement(ET.SubElement(table, q("tblPr")), q("tblBorders"))
    for edge in ("top", "left", "bottom", "right", "insideH", "insideV"):
        border = ET.SubElement(borders, q(edge))
        border.set(q("val"), "single")
        border.set(q("sz"), "4")
        border.set(q("color"), "B7C3D0")
    grid = ET.SubElement(table, q("tblGrid"))
    for _ in range(columns):
        col = ET.SubElement(grid, q("gridCol"))
        col.set(q("w"), str(max(900, 9000 // columns)))
    for r, values in enumerate(rows):
        row = ET.SubElement(table, q("tr"))
        for c in range(columns):
            cell = ET.SubElement(row, q("tc"))
            props = ET.SubElement(cell, q("tcPr"))
            width = ET.SubElement(props, q("tcW"))
            width.set(q("w"), str(max(900, 9000 // columns)))
            width.set(q("type"), "dxa")
            if r == 0:
                shade = ET.SubElement(props, q("shd"))
                shade.set(q("fill"), "E8EEF5")
            p = ET.SubElement(cell, q("p"))
            add_run(p, clean(values[c] if c < len(values) else ""), bold=(r == 0))


def make_document_xml(title, content):
    doc = ET.Element(q("document"))
    body = ET.SubElement(doc, q("body"))
    add_paragraph(body, title, style="Title")
    for block in parse_markdown(content):
        kind = block["kind"]
        if kind == "heading":
            add_paragraph(body, block["text"], style="Heading%d" % block["level"])
        elif kind == "bullet":
            add_paragraph(body, "•  " + block["text"], indent=True)
        elif kind == "numbered":
            add_paragraph(body, block["text"], indent=True)
        elif kind == "quote":
            add_paragraph(body, block["text"], quote=True)
        elif kind == "table":
            add_table(body, block["rows"])
        elif kind == "paragraph":
            add_paragraph(body, block["text"])
        elif kind == "rule":
            p = ET.SubElement(body, q("p"))
            ppr = ET.SubElement(p, q("pPr"))
            pbdr = ET.SubElement(ppr, q("pBdr"))
            edge = ET.SubElement(pbdr, q("bottom"))
            edge.set(q("val"), "single")
            edge.set(q("sz"), "4")
            edge.set(q("color"), "B7C3D0")
    section = ET.SubElement(body, q("sectPr"))
    size = ET.SubElement(section, q("pgSz"))
    size.set(q("w"), "11906")
    size.set(q("h"), "16838")
    margins = ET.SubElement(section, q("pgMar"))
    for key in ("top", "right", "bottom", "left"):
        margins.set(q(key), "1440")
    return ET.tostring(doc, encoding="utf-8", xml_declaration=True)


def make_styles_xml():
    styles = ET.Element(q("styles"))
    for style_id, name, size, bold in (
        ("Normal", "Normal", 22, False), ("Title", "Title", 36, True),
        ("Heading1", "heading 1", 30, True), ("Heading2", "heading 2", 26, True),
        ("Heading3", "heading 3", 23, True),
    ):
        style = ET.SubElement(styles, q("style"))
        style.set(q("type"), "paragraph")
        style.set(q("styleId"), style_id)
        if style_id == "Normal":
            style.set(q("default"), "1")
        name_node = ET.SubElement(style, q("name"))
        name_node.set(q("val"), name)
        if style_id != "Normal":
            based = ET.SubElement(style, q("basedOn"))
            based.set(q("val"), "Normal")
        props = ET.SubElement(style, q("rPr"))
        if bold:
            ET.SubElement(props, q("b"))
        sz = ET.SubElement(props, q("sz"))
        sz.set(q("val"), str(size))
    return ET.tostring(styles, encoding="utf-8", xml_declaration=True)


def write_docx(path, title, content, author):
    types = ET.Element("{%s}Types" % CT)
    for ext, mime in (
        ("rels", "application/vnd.openxmlformats-package.relationships+xml"),
        ("xml", "application/xml"),
    ):
        item = ET.SubElement(types, "{%s}Default" % CT)
        item.set("Extension", ext)
        item.set("ContentType", mime)
    for part, mime in (
        ("/word/document.xml", "application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"),
        ("/word/styles.xml", "application/vnd.openxmlformats-officedocument.wordprocessingml.styles+xml"),
        ("/docProps/core.xml", "application/vnd.openxmlformats-package.core-properties+xml"),
    ):
        item = ET.SubElement(types, "{%s}Override" % CT)
        item.set("PartName", part)
        item.set("ContentType", mime)

    rels = ET.Element("{%s}Relationships" % REL)
    office = ET.SubElement(rels, "{%s}Relationship" % REL)
    office.set("Id", "rId1")
    office.set("Type", "http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument")
    office.set("Target", "word/document.xml")
    core_rel = ET.SubElement(rels, "{%s}Relationship" % REL)
    core_rel.set("Id", "rId2")
    core_rel.set("Type", "http://schemas.openxmlformats.org/package/2006/relationships/metadata/core-properties")
    core_rel.set("Target", "docProps/core.xml")

    doc_rels = ET.Element("{%s}Relationships" % REL)
    style_rel = ET.SubElement(doc_rels, "{%s}Relationship" % REL)
    style_rel.set("Id", "rId1")
    style_rel.set("Type", "http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles")
    style_rel.set("Target", "styles.xml")

    core = ET.Element("{%s}coreProperties" % CORE)
    title_node = ET.SubElement(core, "{%s}title" % DC)
    title_node.text = title
    creator = ET.SubElement(core, "{%s}creator" % DC)
    creator.text = author or "PocketPal AI"
    created = ET.SubElement(core, "{%s}created" % DCTERMS)
    created.set("{%s}type" % XSI, "dcterms:W3CDTF")
    created.text = time.strftime("%Y-%m-%dT%H:%M:%SZ", time.gmtime())

    with zipfile.ZipFile(path, "w", zipfile.ZIP_DEFLATED) as archive:
        archive.writestr("[Content_Types].xml", ET.tostring(types, encoding="utf-8", xml_declaration=True))
        archive.writestr("_rels/.rels", ET.tostring(rels, encoding="utf-8", xml_declaration=True))
        archive.writestr("word/document.xml", make_document_xml(title, content))
        archive.writestr("word/styles.xml", make_styles_xml())
        archive.writestr("word/_rels/document.xml.rels", ET.tostring(doc_rels, encoding="utf-8", xml_declaration=True))
        archive.writestr("docProps/core.xml", ET.tostring(core, encoding="utf-8", xml_declaration=True))


def generate_document(request_json, output_dir):
    request = json.loads(request_json)
    title = clean(request.get("title", "")).strip()
    content = clean(request.get("content", ""))
    author = clean(request.get("author", "")).strip() or "PocketPal AI"
    fmt = str(request.get("format") or "docx").lower().strip()
    if not title:
        raise ValueError("A document title is required.")
    if not content.strip():
        raise ValueError("Document content cannot be empty.")
    if len(title) > 200:
        raise ValueError("The document title is too long.")
    if len(content) > 60000:
        raise ValueError("Document content is limited to 60,000 characters.")
    if fmt not in ("docx", "pdf", "md", "txt"):
        raise ValueError("Unsupported format. Choose docx, pdf, md, or txt.")

    os.makedirs(output_dir, exist_ok=True)
    path = unique_path(output_dir, filename_for(request.get("filename") or title, fmt))
    if fmt == "docx":
        write_docx(path, title, content, author)
        mime = "application/vnd.openxmlformats-officedocument.wordprocessingml.document"
    elif fmt == "md":
        with open(path, "w", encoding="utf-8", newline="\n") as stream:
            stream.write("# " + title + "\n\n" + content.rstrip() + "\n")
        mime = "text/markdown"
    elif fmt == "txt":
        with open(path, "w", encoding="utf-8", newline="\n") as stream:
            stream.write(title + "\n" + ("=" * min(len(title), 72)) + "\n\n" + content.rstrip() + "\n")
        mime = "text/plain"
    else:
        # PDF is drawn by Android PdfDocument with the phone's Unicode fonts.
        mime = "application/pdf"

    result = {
        "title": title,
        "file_name": os.path.basename(path),
        "file_path": path,
        "format": fmt,
        "mime_type": mime,
        "size_bytes": os.path.getsize(path) if os.path.exists(path) else 0,
    }
    if fmt == "pdf":
        result["content"] = content
    return json.dumps(result, ensure_ascii=False)
