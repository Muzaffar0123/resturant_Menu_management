from pathlib import Path
import tempfile
import textwrap

from PIL import Image, ImageDraw, ImageFont
from docx import Document
from docx.enum.section import WD_SECTION
from docx.enum.table import WD_CELL_VERTICAL_ALIGNMENT
from docx.enum.text import WD_ALIGN_PARAGRAPH
from docx.oxml import OxmlElement
from docx.oxml.ns import qn
from docx.shared import Inches, Pt, RGBColor

OUT = Path(__file__).resolve().parent
ASSETS = Path(tempfile.mkdtemp(prefix='mz-clouddine-asbuilt-'))
DOCX = OUT / 'MZ_CloudDine_As_Built_System_Documentation_v1.0.docx'

NAVY = '17324D'
TEAL = '087E8B'
INK = '263746'
MUTED = '5F7182'
PALE = 'EAF1F5'
PALE_TEAL = 'E6F3F3'
WHITE = 'FFFFFF'
LINE = 'CFD9E1'


def font(size, bold=False):
    candidates = [
        '/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf' if bold else '/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf',
        '/usr/share/fonts/truetype/liberation2/LiberationSans-Bold.ttf' if bold else '/usr/share/fonts/truetype/liberation2/LiberationSans-Regular.ttf',
    ]
    for path in candidates:
        if Path(path).exists():
            return ImageFont.truetype(path, size)
    return ImageFont.load_default()


def draw_arrow(draw, start, end, color='#087E8B', width=5, dashed=False):
    x1, y1 = start
    x2, y2 = end
    if dashed:
        dx, dy = x2 - x1, y2 - y1
        length = max(1, int((dx * dx + dy * dy) ** 0.5))
        for offset in range(0, length, 22):
            finish = min(offset + 12, length)
            sx = x1 + dx * offset / length
            sy = y1 + dy * offset / length
            ex = x1 + dx * finish / length
            ey = y1 + dy * finish / length
            draw.line((sx, sy, ex, ey), fill=color, width=width)
    else:
        draw.line((x1, y1, x2, y2), fill=color, width=width)
    angle = __import__('math').atan2(y2 - y1, x2 - x1)
    length = 18
    left = (x2 - length * __import__('math').cos(angle - 0.48), y2 - length * __import__('math').sin(angle - 0.48))
    right = (x2 - length * __import__('math').cos(angle + 0.48), y2 - length * __import__('math').sin(angle + 0.48))
    draw.polygon([(x2, y2), left, right], fill=color)


def draw_box(draw, box, title, body='', fill='#FFFFFF', outline='#55758C', title_color='#17324D', width=4):
    x, y, w, h = box
    draw.rounded_rectangle((x, y, x + w, y + h), radius=20, fill=fill, outline=outline, width=width)
    draw.text((x + 20, y + 15), title, font=font(27, True), fill=title_color)
    if body:
        lines = []
        for line in body.split('\n'):
            lines.extend(textwrap.wrap(line, width=max(16, int(w / 15))) or [''])
        for idx, line in enumerate(lines):
            draw.text((x + 20, y + 56 + idx * 31), line, font=font(20), fill='#405767')


def draw_label(draw, xy, text, fill='#F5F8FA'):
    x, y = xy
    box = draw.textbbox((x, y), text, font=font(18, True))
    draw.rounded_rectangle((box[0] - 8, box[1] - 4, box[2] + 8, box[3] + 4), radius=8, fill=fill)
    draw.text((x, y), text, font=font(18, True), fill='#405767')


def save_architecture(path):
    img = Image.new('RGB', (1800, 980), '#F8FAFC')
    d = ImageDraw.Draw(img)
    d.text((55, 24), 'CloudDine as-built topology', font=font(36, True), fill='#17324D')
    boxes = {
        'admin': (60, 110, 300, 150),
        'display': (60, 470, 300, 150),
        'front': (450, 260, 360, 190),
        'api': (930, 260, 360, 190),
        'db': (1420, 110, 320, 150),
        's3mock': (1420, 350, 320, 160),
        'cloud': (1420, 650, 320, 190),
        'host': (450, 650, 360, 190),
    }
    draw_box(d, boxes['admin'], 'Admin browser', 'React SPA / protected workspace', fill='#EAF1F5')
    draw_box(d, boxes['display'], 'Public display', '/display/:code / full-screen image', fill='#EAF1F5')
    draw_box(d, boxes['front'], 'Frontend Nginx :8080', 'Static Vite build; /api proxy to API', fill='#E6F3F3')
    draw_box(d, boxes['api'], 'Express API :5000', 'REST modules, SQL services, SSE', fill='#E6F3F3')
    draw_box(d, boxes['db'], 'PostgreSQL 16', 'Local Compose; persistent volume', fill='#FFFFFF')
    draw_box(d, boxes['s3mock'], 'S3Mock 5.2.3', 'Local S3-compatible object store', fill='#FFFFFF')
    draw_box(d, boxes['cloud'], 'AWS production config', 'External RDS + private S3\nConfigured; cloud resources not verified', fill='#FFF7E8', outline='#B28A45')
    draw_box(d, boxes['host'], 'Host Nginx / EC2', 'Deployment template; not part of local Compose', fill='#FFF7E8', outline='#B28A45')
    draw_arrow(d, (360, 185), (450, 315))
    draw_arrow(d, (360, 545), (450, 390))
    draw_arrow(d, (810, 355), (930, 355))
    draw_arrow(d, (1290, 315), (1420, 205))
    draw_arrow(d, (1290, 390), (1420, 430))
    draw_arrow(d, (1290, 430), (1435, 720), color='#B28A45', dashed=True)
    draw_arrow(d, (630, 650), (630, 450), color='#B28A45', dashed=True)
    draw_arrow(d, (1290, 300), (360, 500), color='#5C7A90', dashed=True)
    draw_label(d, (825, 322), 'HTTP /api')
    draw_label(d, (860, 565), 'SSE event path')
    d.text((60, 910), 'Solid: verified local Compose path. Dashed: configured/optional path, not cloud-verified.', font=font(18), fill='#5F7182')
    img.save(path)


def save_auth(path):
    img = Image.new('RGB', (1600, 900), '#F8FAFC')
    d = ImageDraw.Draw(img)
    d.text((45, 25), 'Administrator authentication sequence', font=font(34, True), fill='#17324D')
    xs = [190, 560, 960, 1370]
    labels = ['Browser', 'React app', 'Express auth', 'PostgreSQL']
    for x, label in zip(xs, labels):
        draw_box(d, (x - 130, 90, 260, 85), label, fill='#EAF1F5')
        d.line((x, 180, x, 820), fill='#AABBC7', width=3)
    steps = [
        (190, 560, 'Email + password'),
        (560, 960, 'POST /api/auth/login'),
        (960, 1370, 'SELECT admin by email'),
        (1370, 960, 'hash, role, is_active, token version'),
        (960, 1370, 'UPDATE last_login_at'),
        (960, 560, 'HS256 JWT + HttpOnly cookie'),
        (190, 960, 'Protected request: cookie or Bearer'),
        (960, 1370, 'Re-read admin; compare is_active + tokenVersion'),
        (960, 190, 'JSON response; no JWT in body'),
    ]
    ys = [245, 310, 375, 440, 505, 570, 635, 700, 765]
    for (x1, x2, label), y in zip(steps, ys):
        draw_arrow(d, (x1, y), (x2, y), color='#087E8B' if x2 > x1 else '#55758C')
        draw_label(d, ((x1 + x2) // 2 - 110, y - 28), label)
    d.text((45, 850), 'Logout increments auth_token_version and clears the cookie; email/password changes also revoke existing tokens.', font=font(17), fill='#5F7182')
    img.save(path)


def save_menu_flow(path):
    img = Image.new('RGB', (1700, 1050), '#F8FAFC')
    d = ImageDraw.Draw(img)
    d.text((45, 24), 'Menu lifecycle implemented in the current application', font=font(34, True), fill='#17324D')
    left = [
        ('Select image', 'JPG / PNG / WebP; browser preview'),
        ('Upload request', 'multipart field: image; <= configured 1-5 MB'),
        ('Validate', 'Multer memory; MIME + magic bytes + size'),
        ('Store object', 'Unique UTC timestamp + UUID key; S3 API'),
        ('Persist active version', 'Transaction: menu row + marker + restaurant timestamp'),
        ('Notify display', 'menu_updated SSE; poll fallback reads marker'),
    ]
    x, y, w, h, gap = 70, 105, 650, 112, 28
    centers = []
    for idx, (title, body) in enumerate(left):
        yy = y + idx * (h + gap)
        draw_box(d, (x, yy, w, h), title, body, fill='#E6F3F3' if idx in (0, 5) else '#FFFFFF')
        centers.append(yy + h)
        if idx < len(left) - 1:
            draw_arrow(d, (x + w // 2, yy + h), (x + w // 2, yy + h + gap - 4))
    right = [
        ('Replace active', 'New version becomes active; previous becomes inactive; retain newest 3 records'),
        ('Enable disabled', 'PUT is_active=true; other versions are disabled atomically'),
        ('Disable active', 'PUT is_active=false; public display has no active image'),
        ('Delete menu', 'Confirmation in UI; row and object removed; deleting active clears marker'),
    ]
    rx, ry, rw, rh = 900, 155, 700, 145
    for idx, (title, body) in enumerate(right):
        yy = ry + idx * (rh + 38)
        draw_box(d, (rx, yy, rw, rh), title, body, fill='#FFF7E8' if idx > 1 else '#FFFFFF', outline='#B28A45' if idx > 1 else '#55758C')
    draw_arrow(d, (720, 435), (900, 225), color='#55758C')
    draw_label(d, (760, 305), 'history action')
    d.text((70, 1000), 'No menu categories, individual menu items, drafts, scheduling, or separate publish step are present in the database/UI.', font=font(17), fill='#5F7182')
    img.save(path)


def save_display(path):
    img = Image.new('RGB', (1700, 980), '#F8FAFC')
    d = ImageDraw.Draw(img)
    d.text((45, 24), 'Public digital display request and refresh workflow', font=font(34, True), fill='#17324D')
    nodes = [
        ('Open /display/:code', 'React Display route; no admin auth'),
        ('Validate code', 'REST + at least 3 digits'),
        ('Poll version', 'GET /api/display/:code/version every 7 seconds'),
        ('Fetch display data', 'GET /api/display/:code when version changes'),
        ('Subscription / menu state', '403 inactive; 404 unknown; null image => coming soon'),
        ('Resolve and preload image', 'Private S3 signed URL; browser Image()'),
        ('Render latest menu', 'object-contain full screen; name and updated time'),
    ]
    x, y, w, h, gap = 520, 95, 690, 92, 24
    for idx, (title, body) in enumerate(nodes):
        yy = y + idx * (h + gap)
        draw_box(d, (x, yy, w, h), title, body, fill='#E6F3F3' if idx in (0, 6) else '#FFFFFF')
        if idx < len(nodes) - 1:
            draw_arrow(d, (x + w // 2, yy + h), (x + w // 2, yy + h + gap - 4))
    draw_box(d, (70, 220, 350, 170), 'SSE stream', 'connected event; 25s heartbeat; menu_updated and subscription_changed', fill='#EAF1F5')
    draw_box(d, (70, 560, 350, 185), 'Recovery', 'EventSource reconnect; version polling continues; last good image retained on transient error', fill='#EAF1F5')
    draw_arrow(d, (420, 290), (520, 300))
    draw_arrow(d, (420, 640), (520, 705), color='#55758C')
    d.text((70, 900), 'SSE is process-local; there is no shared broker for multi-instance fan-out.', font=font(18), fill='#5F7182')
    img.save(path)


def save_erd(path):
    img = Image.new('RGB', (1900, 1120), '#F8FAFC')
    d = ImageDraw.Draw(img)
    d.text((45, 22), 'Runtime PostgreSQL entities and verified foreign keys', font=font(34, True), fill='#17324D')
    admins = (60, 130, 470, 330)
    restaurants = (710, 100, 500, 300)
    menus = (1380, 100, 470, 390)
    markers = (760, 590, 470, 220)
    logs = (80, 650, 520, 280)
    migrations = (1400, 690, 440, 150)
    draw_box(d, admins, 'admins', 'PK id\nUQ lower(email)\npassword_hash; role; status/is_active\nauth_token_version; profile fields', fill='#EAF1F5')
    draw_box(d, restaurants, 'restaurants', 'PK id; UQ restaurant_code\nrestaurant_name + legacy name\nstatus; subscription_status\ncontacts; subscription dates', fill='#E6F3F3')
    draw_box(d, menus, 'menus', 'PK id; FK restaurant_id\nFK uploaded_by -> admins\nobject_key UQ; image metadata\nstatus/is_active; version; uploaded_at', fill='#E6F3F3')
    draw_box(d, markers, 'menu_update_markers', 'PK/FK restaurant_id\nFK active_menu_id (nullable)\nactive_version; last_updated_at', fill='#FFFFFF')
    draw_box(d, logs, 'activity_logs', 'PK id\nFK admin_id -> admins (SET NULL)\nFK restaurant_id -> restaurants (CASCADE)\naction; details JSONB; created_at', fill='#FFFFFF')
    draw_box(d, migrations, 'schema_migrations', 'PK migration_name\napplied_at', fill='#FFF7E8', outline='#B28A45')
    draw_arrow(d, (530, 250), (710, 250), color='#087E8B')
    draw_label(d, (560, 215), 'no FK: none', fill='#FFF7E8')
    draw_arrow(d, (1210, 245), (1380, 245))
    draw_label(d, (1230, 205), '1 to many')
    draw_arrow(d, (950, 400), (950, 590))
    draw_label(d, (970, 485), '1 to 1 marker')
    draw_arrow(d, (300, 460), (300, 650))
    draw_label(d, (320, 525), 'admin activity')
    draw_arrow(d, (830, 400), (560, 700))
    draw_label(d, (650, 515), 'restaurant activity')
    draw_arrow(d, (520, 320), (1380, 400), color='#55758C')
    draw_label(d, (980, 360), 'uploaded_by')
    d.text((65, 1010), 'No subscriptions, branches, menu categories/items, or administrator-to-restaurant ownership tables exist.', font=font(18), fill='#5F7182')
    img.save(path)


def save_services(path):
    img = Image.new('RGB', (1700, 900), '#F8FAFC')
    d = ImageDraw.Draw(img)
    d.text((45, 22), 'Compose service dependency map (local)', font=font(34, True), fill='#17324D')
    boxes = {
        'frontend': (90, 180, 400, 180),
        'api': (650, 180, 400, 180),
        'db': (1260, 70, 350, 160),
        's3': (1260, 340, 350, 160),
        'browser': (90, 570, 400, 150),
    }
    draw_box(d, boxes['frontend'], 'frontend container', 'Nginx 1.27.5; :8080 host loopback', fill='#E6F3F3')
    draw_box(d, boxes['api'], 'api container', 'Node 22.23.4 / Express 5.3.0; :5000 internal', fill='#E6F3F3')
    draw_box(d, boxes['db'], 'postgres container', 'PostgreSQL 16.15; internal :5432', fill='#FFFFFF')
    draw_box(d, boxes['s3'], 's3mock container', 'S3Mock 5.2.3; loopback :9090 / :9191', fill='#FFFFFF')
    draw_box(d, boxes['browser'], 'Browser', 'http://localhost:8080', fill='#EAF1F5')
    draw_arrow(d, (490, 260), (650, 260))
    draw_arrow(d, (1050, 220), (1260, 150))
    draw_arrow(d, (1050, 300), (1260, 420))
    draw_arrow(d, (290, 570), (290, 360))
    draw_label(d, (520, 225), 'HTTP /api')
    d.text((90, 800), 'Postgres and S3Mock use named volumes; all containers join menu-network. The production Compose file instead expects external RDS/S3.', font=font(18), fill='#5F7182')
    img.save(path)


FIGURES = [
    ('Figure 1. Verified local and configured production architecture', 'architecture.png'),
    ('Figure 2. Administrator authentication sequence', 'auth.png'),
    ('Figure 3. Menu upload, activation, replacement, and deletion lifecycle', 'menu.png'),
    ('Figure 4. Public display retrieval and refresh workflow', 'display.png'),
    ('Figure 5. PostgreSQL entities and verified relationships', 'erd.png'),
    ('Figure 6. Local Compose service dependencies', 'services.png'),
]


def set_cell_shading(cell, fill):
    tc_pr = cell._tc.get_or_add_tcPr()
    shade = OxmlElement('w:shd')
    shade.set(qn('w:fill'), fill)
    tc_pr.append(shade)


def set_cell_margins(cell, top=75, start=95, bottom=75, end=95):
    tc = cell._tc
    tc_pr = tc.get_or_add_tcPr()
    tc_mar = tc_pr.first_child_found_in('w:tcMar')
    if tc_mar is None:
        tc_mar = OxmlElement('w:tcMar')
        tc_pr.append(tc_mar)
    for margin, value in [('top', top), ('start', start), ('bottom', bottom), ('end', end)]:
        node = tc_mar.find(qn(f'w:{margin}'))
        if node is None:
            node = OxmlElement(f'w:{margin}')
            tc_mar.append(node)
        node.set(qn('w:w'), str(value))
        node.set(qn('w:type'), 'dxa')


def set_repeat_table_header(row):
    tr_pr = row._tr.get_or_add_trPr()
    tbl_header = OxmlElement('w:tblHeader')
    tbl_header.set(qn('w:val'), 'true')
    tr_pr.append(tbl_header)


def add_field(run, instruction):
    begin = OxmlElement('w:fldChar')
    begin.set(qn('w:fldCharType'), 'begin')
    instr = OxmlElement('w:instrText')
    instr.set(qn('xml:space'), 'preserve')
    instr.text = instruction
    separate = OxmlElement('w:fldChar')
    separate.set(qn('w:fldCharType'), 'separate')
    text = OxmlElement('w:t')
    text.text = '1'
    end = OxmlElement('w:fldChar')
    end.set(qn('w:fldCharType'), 'end')
    run._r.extend([begin, instr, separate, text, end])


def add_table(doc, caption, headers, rows, font_size=8.0):
    index = len(doc.tables) + 1
    p = doc.add_paragraph()
    p.paragraph_format.space_before = Pt(7)
    p.paragraph_format.space_after = Pt(3)
    r = p.add_run(f'Table {index}. {caption}')
    r.bold = True
    r.font.size = Pt(8.5)
    r.font.color.rgb = RGBColor.from_string(TEAL)
    table = doc.add_table(rows=1, cols=len(headers))
    table.style = 'Table Grid'
    table.autofit = True
    set_repeat_table_header(table.rows[0])
    for cell, heading in zip(table.rows[0].cells, headers):
        cell.text = str(heading)
        set_cell_shading(cell, NAVY)
        cell.vertical_alignment = WD_CELL_VERTICAL_ALIGNMENT.CENTER
        set_cell_margins(cell)
        for paragraph in cell.paragraphs:
            paragraph.paragraph_format.space_after = Pt(0)
            for run in paragraph.runs:
                run.bold = True
                run.font.name = 'Calibri'
                run.font.size = Pt(font_size)
                run.font.color.rgb = RGBColor.from_string(WHITE)
    for ridx, values in enumerate(rows):
        cells = table.add_row().cells
        for cell, value in zip(cells, values):
            cell.text = str(value)
            cell.vertical_alignment = WD_CELL_VERTICAL_ALIGNMENT.TOP
            set_cell_margins(cell)
            if ridx % 2 == 1:
                set_cell_shading(cell, 'F3F7F9')
            for paragraph in cell.paragraphs:
                paragraph.paragraph_format.space_after = Pt(1)
                paragraph.paragraph_format.line_spacing = 1.0
                for run in paragraph.runs:
                    run.font.name = 'Calibri'
                    run.font.size = Pt(font_size)
                    run.font.color.rgb = RGBColor.from_string(INK)
    doc.add_paragraph().paragraph_format.space_after = Pt(2)
    return index


def add_para(doc, text, style=None, after=5):
    p = doc.add_paragraph(style=style)
    p.paragraph_format.space_after = Pt(after)
    p.paragraph_format.line_spacing = 1.08
    p.add_run(text)
    return p


def add_bullets(doc, items):
    for item in items:
        p = doc.add_paragraph(style='List Bullet')
        p.paragraph_format.left_indent = Inches(0.22)
        p.paragraph_format.first_line_indent = Inches(-0.15)
        p.paragraph_format.space_after = Pt(2)
        p.paragraph_format.line_spacing = 1.0
        p.add_run(item)


def add_code(doc, text):
    p = doc.add_paragraph(style='Code Block')
    p.paragraph_format.keep_together = True
    p.add_run(text)


def add_figure(doc, figure_index, caption, filename, width=6.7):
    image_path = ASSETS / filename
    p = doc.add_paragraph()
    p.alignment = WD_ALIGN_PARAGRAPH.CENTER
    p.add_run().add_picture(str(image_path), width=Inches(width))
    cap = doc.add_paragraph()
    cap.alignment = WD_ALIGN_PARAGRAPH.CENTER
    cap.paragraph_format.space_after = Pt(8)
    r = cap.add_run(caption)
    r.italic = True
    r.font.size = Pt(8.5)
    r.font.color.rgb = RGBColor.from_string(MUTED)


def add_heading(doc, number, title):
    p = doc.add_heading(f'{number}. {title}', level=1)
    p.paragraph_format.keep_with_next = True
    return p


def add_subheading(doc, title):
    p = doc.add_heading(title, level=2)
    p.paragraph_format.keep_with_next = True
    return p


def add_source(doc, text):
    p = doc.add_paragraph()
    p.paragraph_format.space_before = Pt(1)
    p.paragraph_format.space_after = Pt(7)
    r = p.add_run('Evidence: ' + text)
    r.font.size = Pt(8)
    r.font.name = 'Consolas'
    r.font.color.rgb = RGBColor.from_string(MUTED)


def configure_document(doc):
    section = doc.sections[0]
    section.page_width = Inches(8.27)
    section.page_height = Inches(11.69)
    section.top_margin = Inches(0.72)
    section.bottom_margin = Inches(0.68)
    section.left_margin = Inches(0.72)
    section.right_margin = Inches(0.72)
    section.header_distance = Inches(0.32)
    section.footer_distance = Inches(0.32)
    section.different_first_page_header_footer = True

    styles = doc.styles
    normal = styles['Normal']
    normal.font.name = 'Calibri'
    normal.font.size = Pt(9.4)
    normal.font.color.rgb = RGBColor.from_string(INK)
    normal.paragraph_format.space_after = Pt(5)
    normal.paragraph_format.line_spacing = 1.08
    for name, size, color in [('Title', 29, NAVY), ('Heading 1', 17, NAVY), ('Heading 2', 11.5, TEAL), ('Heading 3', 10, NAVY)]:
        style = styles[name]
        style.font.name = 'Calibri'
        style.font.size = Pt(size)
        style.font.bold = True
        style.font.color.rgb = RGBColor.from_string(color)
        style.paragraph_format.space_before = Pt(10 if name != 'Title' else 0)
        style.paragraph_format.space_after = Pt(4)
    if 'Code Block' not in styles:
        code_style = styles.add_style('Code Block', 1)
    else:
        code_style = styles['Code Block']
    code_style.font.name = 'Consolas'
    code_style.font.size = Pt(8)
    code_style.font.color.rgb = RGBColor.from_string('284B63')
    code_style.paragraph_format.left_indent = Inches(0.15)
    code_style.paragraph_format.space_before = Pt(4)
    code_style.paragraph_format.space_after = Pt(7)

    header = section.header.paragraphs[0]
    header.alignment = WD_ALIGN_PARAGRAPH.RIGHT
    run = header.add_run('MZ CLOUDDINE  |  AS-BUILT v1.0')
    run.bold = True
    run.font.size = Pt(8)
    run.font.color.rgb = RGBColor.from_string(MUTED)

    footer = section.footer.paragraphs[0]
    footer.alignment = WD_ALIGN_PARAGRAPH.CENTER
    run = footer.add_run('MZ CloudDine  |  Current implementation baseline  |  Page ')
    run.font.size = Pt(8)
    run.font.color.rgb = RGBColor.from_string(MUTED)
    add_field(footer.add_run(), 'PAGE')
    run = footer.add_run(' of ')
    run.font.size = Pt(8)
    run.font.color.rgb = RGBColor.from_string(MUTED)
    add_field(footer.add_run(), 'NUMPAGES')


def add_cover(doc):
    p = doc.add_paragraph()
    p.paragraph_format.space_before = Pt(86)
    r = p.add_run('MZ CLOUDDINE')
    r.bold = True
    r.font.name = 'Calibri'
    r.font.size = Pt(15)
    r.font.color.rgb = RGBColor.from_string(TEAL)
    p = doc.add_paragraph()
    p.paragraph_format.space_before = Pt(12)
    p.paragraph_format.space_after = Pt(12)
    r = p.add_run('MZ CloudDine – As-Built System Documentation')
    r.bold = True
    r.font.name = 'Calibri'
    r.font.size = Pt(28)
    r.font.color.rgb = RGBColor.from_string(NAVY)
    p = doc.add_paragraph()
    p.paragraph_format.space_after = Pt(34)
    r = p.add_run('(Current Implementation v1.0)')
    r.font.size = Pt(16)
    r.font.color.rgb = RGBColor.from_string(MUTED)
    p = doc.add_paragraph()
    p.paragraph_format.space_before = Pt(30)
    for label, value in [
        ('Inspection date', '12 December 2026'),
        ('Baseline', 'Repository source + running local Docker Compose stack'),
        ('Document status', 'As-built technical audit; not an SRS/SDD compliance assessment'),
        ('Deliverables', 'DOCX and PDF'),
    ]:
        r = p.add_run(f'{label}: ')
        r.bold = True
        r.font.color.rgb = RGBColor.from_string(NAVY)
        p.add_run(value)
        p.add_run('\n')
    p = doc.add_paragraph()
    p.paragraph_format.space_before = Pt(90)
    r = p.add_run('Evidence-led description of the source and local runtime. Cloud-account resources and the approved SRS/SDD were not available for verification.')
    r.italic = True
    r.font.size = Pt(10)
    r.font.color.rgb = RGBColor.from_string(MUTED)
    doc.add_page_break()


def add_front_matter(doc):
    add_heading(doc, '0', 'Document Control and Evidence Basis')
    add_table(doc, 'Document control', ['Item', 'Value'], [
        ('Title', 'MZ CloudDine – As-Built System Documentation (Current Implementation v1.0)'),
        ('Inspection date', '12 December 2026'),
        ('Repository root', 'final_project'),
        ('Runtime evidence', 'Local Docker Compose: frontend, API, PostgreSQL, S3Mock all healthy; /health reports database and storage available.'),
        ('Schema evidence', 'All migrations 001–009 recorded in schema_migrations; public table/column/constraint/index metadata queried read-only.'),
        ('Source control', 'No .git metadata is present; commit history and blame could not be inspected.'),
        ('SRS / SDD', 'No files matching SRS or SDD were found in this workspace; requirements conformance is not assessed.'),
        ('Secrets', 'Root .env exists and was deliberately not read. No secret values are included.'),
    ], font_size=8.3)
    add_para(doc, 'Evidence policy: source code, SQL migrations, package manifests/lockfiles, Docker configuration, running Compose status, and safe test/build outputs are treated as primary evidence. Existing README and docs are treated as secondary and checked against source. “Configured” does not mean a cloud resource is deployed or operational.', after=9)
    add_para(doc, 'Scope limitation: this document describes the inspected snapshot only. It does not certify performance, availability, disaster recovery, security compliance, or alignment with an approved SRS/SDD.', after=9)
    doc.add_page_break()

    add_heading(doc, 'Contents', 'Contents')
    contents = [
        '1. Project Overview', '2. Technology Stack', '3. System Architecture', '4. Frontend Implementation',
        '5. User Roles and Permissions', '6. Authentication', '7. Restaurant Management', '8. Menu Management',
        '9. Public Digital Display', '10. Subscription Management', '11. Database Design', '12. API Documentation',
        '13. Services and Deployment Units', '14. Storage and File Management', '15. Security',
        '16. Deployment and Infrastructure', '17. Testing and Verification', '18. Current Implementation Issues',
        '19. Current Implementation Summary', '20. Evidence, Scope, and Document Quality',
    ]
    for item in contents:
        p = doc.add_paragraph()
        p.paragraph_format.left_indent = Inches(0.12)
        p.paragraph_format.space_after = Pt(3)
        p.add_run(item)
    doc.add_page_break()
    add_heading(doc, 'F', 'List of Figures')
    for caption, _ in FIGURES:
        add_para(doc, caption, after=2)
    doc.add_page_break()
    add_heading(doc, 'T', 'List of Tables')
    for item in [
        'Table 1. Verified technology inventory', 'Table 2. Frontend routes', 'Table 3. Frontend page capabilities and gaps',
        'Table 4. Role and access matrix', 'Table 5. Restaurant operations', 'Table 6. Runtime database entities',
        'Table 7. Verified foreign-key relationships', 'Table 8. Backend API inventory', 'Table 9. Local Compose services',
        'Table 10. Environment variable names (values omitted)', 'Table 11. Test suite and gate results',
        'Table 12. Named test case inventory', 'Table 13. Evidence-backed gaps and risks', 'Table 14. Implementation classification',
    ]:
        add_para(doc, item, after=2)
    doc.add_page_break()


def build_document():
    for fn, create in [
        ('architecture.png', save_architecture), ('auth.png', save_auth), ('menu.png', save_menu_flow),
        ('display.png', save_display), ('erd.png', save_erd), ('services.png', save_services),
    ]:
        create(ASSETS / fn)

    doc = Document()
    configure_document(doc)
    add_cover(doc)
    add_front_matter(doc)

    add_heading(doc, '1', 'Project Overview')
    add_subheading(doc, '1.1 Identity and purpose')
    add_para(doc, 'The user-requested project name is MZ CloudDine. The running UI brands itself “CloudDine”; README titles the project “Menu Cloud”; the root package is named “menu-system”. This documentation uses MZ CloudDine as its title and records the source naming inconsistency rather than treating those labels as proof of separate applications.')
    add_para(doc, 'The implemented application is a multi-restaurant digital menu administration system. Administrators manage restaurant records and subscription status, upload image-based menus, select which stored version is active, and expose a public full-screen display URL for each restaurant. A dashboard presents totals, recent menu updates, and restaurant/subscription activity.')
    add_subheading(doc, '1.2 Current implementation status')
    add_bullets(doc, [
        'The local Compose stack was running at inspection: PostgreSQL, S3Mock, Express API, and frontend Nginx containers reported healthy/started.',
        'The proxied /health response returned status=ok with database=available and storage=available.',
        'The current local stack uses the S3 storage provider against S3Mock. AWS EC2, RDS, private S3, DNS/TLS, and CloudWatch account resources were not verified.',
        'Core source-backed workflows include administrator login/profile, restaurant CRUD, menu upload/replacement/history/activation/deletion, and a public display with SSE plus polling.',
        'This is not a microservice system: one Express application owns the API and SQL. Compose splits runtime containers for web, API, database, and local object storage.',
    ])
    add_source(doc, 'README.md; frontend/src/App.jsx; backend/src/app.js; docker-compose.yml; runtime docker compose ps; GET /health.')

    add_heading(doc, '2', 'Technology Stack')
    add_para(doc, 'Versions below are reported only where package lockfiles, runtime commands, or container image tags provided evidence. Framework versions resolve from installed dependencies; OS/cloud service versions beyond the local containers are not asserted.')
    add_table(doc, 'Verified technology inventory', ['Area', 'Implemented technology', 'Verified version / evidence'], [
        ('Frontend framework', 'React, React DOM, React Router', 'React 19.3.1; Router 7.18.7'),
        ('Frontend language/build', 'JavaScript ES modules, JSX, Vite', 'Vite 8.4.0; Node build image node:22-alpine'),
        ('Styling/UI', 'Tailwind CSS, project CSS, Lucide React', 'Tailwind 4.3.5; Lucide 1.85.0'),
        ('Frontend HTTP', 'Axios with credentials and 401 redirect interceptor', 'Axios 1.21.1'),
        ('Backend runtime/framework', 'Node.js ES modules, Express', 'Node 22.23.4 in running API; Express 5.3.0'),
        ('Database access', 'PostgreSQL via pg; handwritten SQL and migrations', 'pg 8.23.1; PostgreSQL 16.15 in local container'),
        ('ORM', 'None found', 'No Prisma/Sequelize/TypeORM schema or runtime'),
        ('Authentication', 'bcryptjs, jsonwebtoken, cookie-parser, express-rate-limit', 'bcryptjs 3.0.3; JWT 9.0.3; rate-limit 8.7.5'),
        ('Uploads', 'Multer memory storage + signature validation', 'Multer 2.5.0; custom middleware'),
        ('Object storage', 'AWS SDK v3 S3 client + presigner; S3Mock locally', 'AWS SDK packages 3.1184.0; S3Mock image 5.2.3'),
        ('Realtime', 'Server-Sent Events (SSE) and polling', 'In-process EventSource/SseService; no broker'),
        ('HTTP server / reverse proxy', 'Nginx static frontend and proxy templates', 'nginx-unprivileged image 1.27.5 runtime; deployment templates'),
        ('Containerization', 'Dockerfiles and Docker Compose', 'Docker Compose 2.40.3; PostgreSQL image postgres:16-alpine'),
        ('Testing', 'node:test, Vitest, Supertest; Oxlint', 'Vitest 5.1.2; Supertest 7.3.2; Oxlint 1.96.0'),
        ('Cloud integrations', 'AWS S3 adapter; EC2/IAM/RDS/CloudWatch deployment instructions/config', 'S3 code present; AWS account resources not verified'),
    ], font_size=7.8)
    add_para(doc, 'Languages present in the application repository are JavaScript/JSX, SQL, CSS, shell scripts, and JSON/configuration. There is no message broker, no ORM, and no separate API Gateway product. Nginx is a reverse proxy, not a cloud API Gateway.')
    add_source(doc, 'backend/package-lock.json; frontend/package-lock.json; Dockerfiles; docker-compose.yml; deploy/docker-compose.yml; runtime version commands.')

    add_heading(doc, '3', 'System Architecture')
    add_subheading(doc, '3.1 Architecture style')
    add_para(doc, 'The application is a browser-based SPA backed by a modular monolithic Express API. Functional boundaries are expressed as routers/controllers/services and SQL repositories are present but not connected to the active controllers/services. Persistent state is in a single PostgreSQL database. The menu image store is behind a StorageService-compatible interface.')
    add_figure(doc, 1, FIGURES[0][0], FIGURES[0][1])
    add_subheading(doc, '3.2 Active, configured, and absent components')
    add_table(doc, 'Architecture implementation status', ['Classification', 'Observed components'], [
        ('Active and runtime-verified locally', 'React static app in frontend Nginx; Express API; PostgreSQL; S3Mock; named Compose network and volumes; frontend-to-API proxy; API health check.'),
        ('Implemented but not selected by current Compose', 'Local filesystem storage adapter; `nginx/default.conf` alternative proxy; direct Vite development server.'),
        ('Configured but not cloud-verified', 'AWS S3 SDK path, production Compose expecting external RDS and S3, EC2 IAM role guidance, host Nginx/Certbot setup, CloudWatch agent configuration.'),
        ('Not implemented / not present', 'Microservices, API Gateway product, message broker, Redis/pub-sub, service mesh, background worker, billing provider, event queue.'),
    ])
    add_para(doc, 'The frontend container serves the Vite build and proxies `/api/`, `/health`, and `/uploads/` to the API service. In local Compose, the API connects to PostgreSQL and S3Mock over `menu-network`. The public display uses the same frontend and an unauthenticated API namespace. SSE is emitted from the Express process to browser clients connected to that same process; no inter-process fan-out exists.')
    add_source(doc, 'backend/src/app.js; frontend/nginx.conf; docker-compose.yml; deploy/docker-compose.yml; nginx/default.conf; backend/src/services/sseService.js.')

    add_heading(doc, '4', 'Frontend Implementation')
    add_para(doc, 'The application uses BrowserRouter, a shared AuthProvider and ThemeProvider, a protected admin route group, Layout with desktop sidebar/mobile navigation, reusable controls, and page components. A 401 on a non-login/non-display route redirects the browser to `/login`. Admin layout page search filters three navigation destinations; profile is reached from the user menu rather than that search list.')
    add_table(doc, 'Frontend routes', ['Route', 'Protection', 'Page'], [
        ('/login', 'Public', 'Administrator sign-in'),
        ('/dashboard', 'Authenticated admin', 'Operations overview'),
        ('/restaurants', 'Authenticated admin', 'Restaurant list and CRUD'),
        ('/restaurants/:code', 'Authenticated admin', 'Restaurant detail, preview, menu upload/history'),
        ('/menu-management', 'Authenticated admin', 'Restaurant menu-status cards and display shortcuts'),
        ('/profile', 'Authenticated admin', 'Own profile, email/password, theme preference'),
        ('/display/:code', 'Public', 'Full-screen display'),
        ('*', 'Route fallback', 'Redirect to /dashboard; protected route then sends unauthenticated users to login'),
    ])
    add_table(doc, 'Frontend page capabilities and gaps', ['Page', 'Actual interactions / API', 'Loading/error and missing scope'], [
        ('Login', 'Email/password submit to POST /api/auth/login; password visibility toggle; ThemeToggle.', 'Field validation, loading, generic/API errors. No public registration, forgot-password, MFA, or self-service admin invitation.'),
        ('Dashboard', 'GET /api/dashboard/stats and GET /api/restaurants/activity; KPI tiles, recent menu updates, recent activity; links to restaurants/menu workspace.', 'Skeletons and Alert; no report export, admin application queue, notification center, or analytics filters.'),
        ('Restaurants', 'GET list with search/status/sort; create, edit, delete; subscription active/inactive toggle; details navigation.', 'Confirmations for deactivation/deletion; Toast/Alert; responsive table uses horizontal scroll. No branch hierarchy/ownership transfer.'),
        ('Restaurant detail', 'GET restaurant and menu history; first upload/replacement; local preview/progress; copy/open display URL; version actions enable/disable/delete; clear previous history.', 'Skeleton, upload progress, Alert/Toast, confirmation dialogs. Image menu only; no item/category editor or draft scheduler.'),
        ('Menu management', 'GET /api/restaurants; search/filter restaurants by menu state; Display shortcut; Manage/Add menu navigation.', 'Skeleton and Alert. It is an index/shortcut page, not a menu-item editor.'),
        ('Profile', 'PATCH own profile/email/password; theme toggle.', 'Field and API error/success display. No administrator management screen or global settings.'),
        ('Public display', 'GET display/version endpoints; EventSource stream; periodic polling; image preload and full-screen rendering.', 'Loading/not-found/no-menu/inactive/error/offline states; no public write actions.'),
    ])
    add_para(doc, 'The current layout standardizes page headings and form surfaces, retains the sidebar on laptop widths, and exposes three primary navigation tabs on mobile. Main admin views include Loading skeletons/Alert/Toast/Modal primitives. There is no dedicated “Admin Applications”, billing, notification inbox, or system configuration page.')
    add_source(doc, 'frontend/src/App.jsx; frontend/src/components/Layout.jsx; frontend/src/components/ui.jsx; frontend/src/pages/*.jsx; frontend/src/api/client.js.')

    add_heading(doc, '5', 'User Roles and Permissions')
    add_para(doc, 'The `admins` row includes a `role` string (default “Administrator”), but active middleware does not branch on role. All valid administrator sessions pass the same `requireAuth` gate. The code therefore implements one effective privileged class, not role-based authorization.')
    add_table(doc, 'Role and access matrix', ['Actor/state', 'Frontend access', 'Backend access evidenced'], [
        ('Unauthenticated visitor', 'Login page and `/display/:code` route.', 'POST login; optional logout; public `/api/display/*`; health endpoints outside /api. No restaurant/menu writes.'),
        ('Authenticated active administrator', 'All admin routes: dashboard, restaurants, menu management, detail, own profile.', 'Protected API routes after JWT and current admin checks. No permission distinction by role string.'),
        ('Inactive administrator account', 'Cannot establish/retain a normal authenticated route session.', 'Login rejects inactive account with 403; middleware rejects missing/inactive/version-mismatched admins with 401.'),
        ('Administrator with unknown role value', 'Still treated as authenticated if token/account checks pass.', 'No role allowlist or per-role authorization check found.'),
        ('Restaurant owner/staff/branch user', 'No separate UI role.', 'No owner/tenant role or per-restaurant ownership predicate found.'),
    ])
    add_para(doc, 'The account “status” is stored through synchronized `status` and `is_active` fields. Suspension is possible by changing that record in the database, but no admin-management API/UI for creating or suspending other administrators was found. Restaurant and subscription statuses are separate from administrator account status.')
    add_source(doc, 'backend/src/middleware/auth.js; backend/src/controllers/authController.js; backend/src/routes/*; migrations 005–006.')

    add_heading(doc, '6', 'Authentication')
    add_subheading(doc, '6.1 Actual workflow')
    add_figure(doc, 2, FIGURES[1][0], FIGURES[1][1])
    add_bullets(doc, [
        'No public administrator registration endpoint exists. `backend/scripts/createAdmin.js` is the bootstrap path and reads ADMIN_EMAIL, ADMIN_PASSWORD, ADMIN_NAME, and ADMIN_PHONE from process environment. The password is bcrypt-hashed with cost 12.',
        'Login validates email and password size/shape, queries admins by case-insensitive email, compares bcrypt hash (including a dummy hash for unknown accounts), rejects inactive account rows, and updates last_login_at.',
        'JWT uses HS256 with sub=admin id, email, tokenVersion, issuer `menu-cloud`, audience `menu-cloud-admin`, and an expiration (default 8h, configurable by JWT_EXPIRES_IN). Secret length must be at least 32 bytes.',
        'Token is set in `admin_token` HttpOnly, SameSite=Lax cookie; Secure is true by production default or COOKIE_SECURE override. Bearer tokens are also accepted by backend middleware.',
        'Each protected request verifies algorithm/issuer/audience/expiry/claims, loads the current admin, checks is_active and tokenVersion, then attaches admin identity to the request.',
        'Logout increments auth_token_version when a valid admin is attached and clears the cookie. Email and password changes also increment version and clear the cookie. Password change requires current password and 12–72 UTF-8 bytes for new password.',
        'Login is limited to 10 attempts per 15 minutes by express-rate-limit. The limiter uses the default process-local memory store; it is not shared across replicas.',
    ])
    add_para(doc, 'Cookie max-age is hard-coded to eight hours while JWT expiry is configurable. If JWT_EXPIRES_IN is changed, browser cookie duration and token expiration may diverge. Also, global `/api` authentication is followed by per-router authentication middleware on protected routers, causing a second admin lookup on those requests.')
    add_source(doc, 'backend/src/controllers/authController.js; backend/src/middleware/auth.js; backend/src/config/auth.js; backend/src/routes/auth.js; backend/scripts/createAdmin.js.')

    add_heading(doc, '7', 'Restaurant Management')
    add_table(doc, 'Restaurant operations', ['Operation', 'Implementation', 'Status / constraints'], [
        ('Create', 'POST /api/restaurants; transaction uses nextval(restaurant_code_seq), format REST plus zero-padded minimum 3 digits.', 'Implemented; uniqueness and code-format constraint; defaults subscription_status/status active.'),
        ('List', 'GET /api/restaurants; optional search, subscription filter, sort and pagination parameters.', 'Implemented; search is name/code; pagination added only when page/limit provided.'),
        ('Detail', 'GET /api/restaurants/:code; joins active menu metadata.', 'Implemented; accepts REST code or numeric DB id in admin API.'),
        ('Update', 'PATCH /api/restaurants/:code; allowlisted name, description, contacts, address, status, subscription dates/status.', 'Implemented with input validation and fixed column mapping.'),
        ('Subscription', 'PATCH /api/restaurants/:code/subscription; active/inactive and optional start/expiry timestamps.', 'Status update implemented; no billing plan, invoice, or scheduled expiry processor.'),
        ('Restaurant status', 'PATCH /api/restaurants/:code/status; separate active/inactive status field.', 'Implemented; distinct from subscription_status.'),
        ('Delete', 'DELETE /api/restaurants/:code; DB row deletion cascades menus and restaurant activity rows.', 'Implemented; storage object cleanup is not visibly coordinated in this service.'),
        ('Branches / ownership', 'No branch table, parent relation, owner/admin FK on restaurant, or assignment UI/API.', 'Not implemented.'),
    ])
    add_para(doc, 'Codes are sequence-generated and not based on restaurant count. The DB has a unique code constraint and a format check for REST plus at least three digits. There is no tenant boundary beyond using the restaurant code/id in SQL predicates; administrator access is global.')
    add_source(doc, 'backend/src/controllers/restaurantController.js; backend/src/services/restaurantService.js; backend/sql/migrations/001_initial_schema.sql; migrations 003–006.')

    add_heading(doc, '8', 'Menu Management')
    add_subheading(doc, '8.1 Data model and lifecycle')
    add_figure(doc, 3, FIGURES[2][0], FIGURES[2][1])
    add_para(doc, 'A menu is currently a validated image plus metadata, not a structured list of categories/items. A first upload is immediately active. Replacement inserts a new active version and turns the previous active row inactive in a PostgreSQL transaction. Menu update markers provide a monotonically changing display version. Up to three recent rows are retained; older inactive rows are pruned and their object keys are deleted after commit (object deletion failures in pruning are swallowed).')
    add_bullets(doc, [
        'Accepted image types: JPEG/JPG, PNG, WebP. Browser checks MIME and byte size; backend checks Multer limit, MIME agreement, magic signature, and configured size limit (1–5 MB, default 5 MB). Multer uses memory storage and one file.',
        'Object keys follow restaurants/<restaurant-code>/menus/<UTC timestamp>-<UUID>.<extension>. Original filename, MIME/content type, file size, upload time, version, uploader, active state/status, image URL/object key are stored.',
        'There is no draft status, separate publish action, scheduling, category/item schema, menu text editor, archive state, or approval workflow.',
        'History is paginated in the UI (5 per page); backend retention is at most three rows per restaurant. “Clear history” deletes inactive versions only. Per-version controls can enable, disable, or permanently delete; deletion is confirmed in the UI.',
        'Disabling leaves the row/object in history and removes the active menu association; public display then shows “Menu coming soon”. Deleting an active version removes the row and object and increments/clears the update marker.',
    ])
    add_para(doc, 'Backend storage rollback: failed first upload/replacement paths attempt to delete the newly uploaded object. Replacement preserves the old active record when its database operation fails. For explicit menu deletion, DB deletion commits before storage deletion; if storage deletion fails, the request can error after the row is gone, leaving an orphan object.')
    add_source(doc, 'frontend/src/pages/RestaurantDetail.jsx; backend/src/routes/menus.js; backend/src/services/menuService.js; backend/src/middleware/fileValidation.js; backend/src/storage/LocalStorageAdapter.js; backend/sql/migrations/006–008.')

    add_heading(doc, '9', 'Public Digital Display')
    add_figure(doc, 4, FIGURES[3][0], FIGURES[3][1])
    add_para(doc, 'Public frontend route is `/display/:code`; public backend paths are `/api/display/:code`, `/menu`, `/version`, `/stream`, and `/events` (alias). Display routes do not require administrator authentication. The server validates code format, checks restaurant/subscription status, joins the single active menu, and resolves a storage URL. The public response omits object keys and admin fields.')
    add_table(doc, 'Display states and refresh handling', ['State/event', 'Observed behavior'], [
        ('Loading', 'Spinner while initial version/display request resolves.'),
        ('Ready', 'Preloads image with browser Image(); then renders full-screen object-contain and restaurant/update metadata.'),
        ('No active menu', 'Returns no image; UI displays “Menu coming soon”.'),
        ('Inactive subscription/status', 'API 403; display clears image and shows inactive state.'),
        ('Unknown restaurant / invalid code', 'API 404 / 400; display shows not-found or error state.'),
        ('SSE', 'Initial connected event, 25-second heartbeat, menu_updated/subscription_changed event names; EventSource browser reconnect plus version polling.'),
        ('Polling', 'GET version every VITE_POLL_INTERVAL seconds (default 7); fetches display only when version changes.'),
        ('Transient network/image error', 'Keeps last good image when already ready and shows offline/reconnecting indicator; otherwise shows retryable error.'),
    ])
    add_para(doc, 'SSE channel membership is an in-memory Map keyed by restaurant code. This isolates clients in one process but does not broadcast across multiple API replicas. Polling is an independent fallback. README mentions a “D-key” connection indicator; no D-key handling exists in the inspected Display component.')
    add_source(doc, 'frontend/src/pages/Display.jsx; backend/src/routes/display.js; backend/src/services/sseService.js; backend/src/services/menuStorageService.js.')

    add_heading(doc, '10', 'Subscription Management')
    add_para(doc, 'The implemented subscription model is a pair of status fields on restaurants: restaurant `status` and `subscription_status`, each constrained to active/inactive. Subscription start and expiry timestamps exist, and API updates can write them. UI exposes manual active/inactive subscription changes and a confirmation for deactivation; no plan catalog, separate subscription table, billing provider, payment method, invoice, renewal workflow, usage limit, or scheduled expiration job exists.')
    add_bullets(doc, [
        'Public display and menu retrieval reject inactive subscription or restaurant state.',
        'The dashboard reports active/inactive subscription counts; changes are recorded in activity_logs and emit subscription_changed SSE notifications.',
        'Expiry timestamps are stored but code paths inspected do not compare them with current time or automatically suspend a restaurant.',
        'The separate `status` and `subscription_status` flags can diverge; public display treats either inactive value as unavailable.',
    ])
    add_source(doc, 'backend/src/controllers/restaurantController.js; backend/src/services/restaurantService.js; backend/src/routes/display.js; frontend/src/pages/Restaurants.jsx; migrations 004 and 006.')

    add_heading(doc, '11', 'Database Design')
    add_para(doc, 'The running PostgreSQL schema contains five application tables plus schema_migrations. The migration ledger confirms migrations 001–009 are applied. Direct SQL through `pg` is the persistence layer; there is no ORM. Column names and check/index definitions were read from PostgreSQL metadata without reading application rows.')
    add_figure(doc, 5, FIGURES[4][0], FIGURES[4][1])
    add_table(doc, 'Runtime database entities', ['Table', 'Principal columns / purpose'], [
        ('admins', 'id BIGINT identity PK; email TEXT; password_hash TEXT; legacy name/status; display_name, phone, role, last_login_at, is_active, auth_token_version; timestamps.'),
        ('restaurants', 'id BIGINT identity PK; unique restaurant_code; restaurant_name and legacy name; description/address/contact fields; status and subscription_status; subscription dates; last_menu_update; timestamps.'),
        ('menus', 'id BIGINT identity PK; restaurant_id FK; nullable image_url; object_key unique; original_name/original_file_name; mime_type/content_type; file_size; uploaded_at; is_active/status; version; uploaded_by FK.'),
        ('menu_update_markers', 'restaurant_id PK/FK; nullable active_menu_id FK; active_version; last_updated_at.'),
        ('activity_logs', 'id BIGINT identity PK; nullable admin_id and restaurant_id FKs; action; JSONB details; created_at.'),
        ('schema_migrations', 'migration_name TEXT PK; applied_at. Created by scripts/migrate.js.'),
    ])
    add_table(doc, 'Verified foreign-key relationships', ['From', 'To', 'Delete behavior'], [
        ('menus.restaurant_id', 'restaurants.id', 'ON DELETE CASCADE'),
        ('menus.uploaded_by', 'admins.id', 'ON DELETE SET NULL'),
        ('menu_update_markers.restaurant_id', 'restaurants.id', 'ON DELETE CASCADE'),
        ('menu_update_markers.active_menu_id', 'menus.id', 'ON DELETE SET NULL'),
        ('activity_logs.admin_id', 'admins.id', 'ON DELETE SET NULL'),
        ('activity_logs.restaurant_id', 'restaurants.id', 'ON DELETE CASCADE'),
    ])
    add_bullets(doc, [
        'Unique/partial indexes: case-insensitive lower(email); restaurant_code unique; object_key unique; one active menu per restaurant where status=active; timestamp/status indexes for restaurant/menu/activity access.',
        'Checks enforce nonblank names/action/object key, REST code format, active/inactive status values, and nonnegative auth token version; menu version is positive in migration/schema definitions.',
        'No subscriptions, branches, menu categories, menu items, restaurant ownership, or per-admin tenant tables exist.',
        'Migration 006 and follow-ups add legacy/canonical field synchronization triggers. The running DB was verified through migrations, not by executing the consolidated schema.sql.',
    ])
    add_para(doc, 'Schema artifact risk: `backend/sql/schema.sql` is not identical to the migration chain. It declares both `restaurant_name` and required `name` but does not define the restaurant name synchronization trigger used by migrations; the active create service inserts `restaurant_name` without `name`. Applying schema.sql alone on a fresh DB therefore appears incompatible with restaurant creation. The supported observed path is `backend/scripts/migrate.js` via ordered migrations.')
    add_source(doc, 'backend/sql/schema.sql; backend/sql/migrations/001–009; backend/scripts/migrate.js; runtime information_schema, pg_constraint, pg_indexes, and schema_migrations queries.')

    add_heading(doc, '12', 'API Documentation')
    add_para(doc, 'The API is mounted within the same Express process. `/api` is guarded globally except login, logout, and public display; individual protected routers also apply authentication middleware. JSON errors are centralized. Routes below use the browser-visible `/api` prefix.')
    api_rows = [
        ('POST /api/auth/login', 'Public + rate limit', 'email, password', '200 admin profile + HttpOnly cookie; 400 validation; 401 bad credentials; 403 inactive admin; 429 rate limit.'),
        ('POST /api/auth/logout', 'Optional auth', 'Cookie or bearer if available', '200 {message}; increments token version when authenticated and clears cookie.'),
        ('GET /api/auth/me', 'Admin', 'None', '200 id/email/displayName/phone/role/lastLoginAt.'),
        ('PATCH /api/auth/profile', 'Admin', 'displayName, phone', '200 updated admin profile; validates only allowed fields.'),
        ('PATCH /api/auth/email', 'Admin', 'email', '200 message; updates email, revokes token version, clears cookie.'),
        ('PATCH /api/auth/password', 'Admin', 'currentPassword, newPassword', '200 message; bcrypt hash; revokes tokens and clears cookie.'),
        ('GET /api/restaurants', 'Admin', 'Query: search, subscription, sort, optional page/limit', '200 array or {restaurants,pagination}.'),
        ('POST /api/restaurants', 'Admin', 'name plus optional description/address/contact/subscription_status', '201 restaurant; sequence-generated code.'),
        ('GET /api/restaurants/:code', 'Admin', 'Code or numeric id', '200 restaurant fields plus active menu metadata; 404 absent.'),
        ('PATCH /api/restaurants/:code', 'Admin', 'Allowlisted restaurant fields', '200 updated row; 400 invalid/empty update; 404 absent.'),
        ('PATCH /api/restaurants/:code/subscription', 'Admin', 'subscription_status and optional dates', '200 updated row; emits subscription_changed.'),
        ('PATCH /api/restaurants/:code/status', 'Admin', 'status only', '200 updated row; emits subscription_changed event.'),
        ('DELETE /api/restaurants/:code', 'Admin', 'Code or numeric id', '200 message/code; DB cascades related rows.'),
        ('GET /api/restaurants/activity', 'Admin', 'None', 'Recent activity rows, latest 20.'),
        ('GET /api/stats; /api/stats/stats; /api/dashboard; /api/dashboard/stats', 'Admin', 'None', 'Totals/status counts/menu counts/recent menu updates; UI uses /api/dashboard/stats.'),
        ('GET /api/restaurants/:code/menus', 'Admin', 'Code or numeric id', 'Menu rows plus resolved imageUrl.'),
        ('POST /api/restaurants/:code/menu (also /menus)', 'Admin', 'multipart image', '201 id/objectKey/uploadedAt/isActive; first upload immediately active.'),
        ('PUT /api/restaurants/:code/menu', 'Admin', 'multipart image', '200 replacement id/version/objectKey/uploadedAt/isActive.'),
        ('GET /api/restaurants/:code/menu/history', 'Admin', 'None', 'Array of menu versions, imageUrl, status, filename/type/size/time.'),
        ('GET /api/restaurants/:code/menu/version', 'Admin', 'None', 'activeMenuId/activeVersion/lastUpdatedAt.'),
        ('GET /api/restaurants/:code/menu; /menus/active', 'Admin', 'None', 'Active menu and resolved image URL; 404 none; 403 inactive subscription.'),
        ('PUT /api/restaurants/:code/menus/:menuId', 'Admin', 'JSON {is_active:boolean}', 'Enable/disable response with id/isActive/uploadedAt/version; emits menu_updated on change.'),
        ('DELETE /api/restaurants/:code/menus/:menuId', 'Admin', 'None', 'Deletes version and storage object; active deletion clears update marker and notifies.'),
        ('GET /api/display/:code; /menu', 'Public', 'REST code', 'Public restaurant/status/version/currentImageUrl; does not return object key.'),
        ('GET /api/display/:code/version', 'Public', 'REST code', 'Version/subscriptionStatus/updatedAt for polling.'),
        ('GET /api/display/:code/stream; /events', 'Public SSE', 'REST code', 'text/event-stream; connected, heartbeat, menu_updated, subscription_changed.'),
        ('GET /health; /health/database', 'Public', 'None', 'JSON readiness for DB + storage, or DB only; 503 when unhealthy.'),
    ]
    add_table(doc, 'Backend API inventory', ['Method and endpoint', 'Auth', 'Request', 'Observed response / behavior'], api_rows, font_size=7.0)
    add_para(doc, 'No separate API Gateway is configured. Frontend Nginx proxies `/api` to the API container; the production host Nginx template proxies to the frontend service, whose Nginx then proxies API calls. `nginx/default.conf` is an alternative proxy that routes API directly to backend containers.')
    add_source(doc, 'backend/src/app.js; backend/src/routes/*.js; backend/src/controllers/*.js; frontend/src/api/client.js.')

    add_heading(doc, '13', 'Services and Deployment Units')
    add_para(doc, 'Compose creates multiple deployment units, but only the Express API is an application backend service. They are not independently owned microservices and they share one application database.')
    add_figure(doc, 6, FIGURES[5][0], FIGURES[5][1])
    add_table(doc, 'Local Compose services', ['Unit', 'Technology / port', 'Responsibility / dependencies / state'], [
        ('frontend', 'nginx-unprivileged:1.27-alpine; container 8080, host 127.0.0.1:8080', 'Serves built SPA; proxies /api, /health, /uploads to api; depends on healthy API.'),
        ('api', 'Node 22-alpine; Express 5; internal 5000', 'Auth, restaurant, stats, menu, display, SSE; owns SQL access; depends on healthy postgres and s3mock; /health readiness.'),
        ('postgres', 'postgres:16-alpine; internal 5432', 'Single shared database; postgres-data named volume; pg_isready healthcheck.'),
        ('s3mock', 'adobe/s3mock:5.2.3; host loopback 9090 API / 9191 console', 'Local S3-compatible storage; s3mock-data volume; healthcheck against local endpoint.'),
    ])
    add_para(doc, 'Local network is `menu-network`; API and database ports are not published to the host in root Compose. Local published ports are frontend 8080 and S3Mock 9090/9191, bound to loopback by Compose. Production Compose contains only API and frontend; it expects an external managed PostgreSQL endpoint and AWS S3/IAM configuration. No worker, queue, cache, or separate admin service exists.')
    add_source(doc, 'docker-compose.yml; frontend/nginx.conf; backend/Dockerfile; frontend/Dockerfile; deploy/docker-compose.yml; current docker compose ps.')

    add_heading(doc, '14', 'Storage and File Management')
    add_bullets(doc, [
        'StorageService contract: upload(key, Buffer, contentType), delete(key), getReadUrl(key), checkHealth().',
        'S3 adapter uses AWS SDK v3 PutObject/GetObject presigning/DeleteObject/HeadBucket, AES256 server-side encryption, private cache-control, and the AWS credential chain. Signed read URL default lifetime is 900 seconds, accepted range 60–3600.',
        'Current local Compose provider is `s3`; its S3 endpoint is S3Mock. The local adapter stores under MENU_LOCAL_STORAGE_DIR and exposes static `/uploads/menus` URLs; it is implemented for direct development but not selected in current Compose.',
        'Azure and Google Cloud Storage providers are factory options that throw “not implemented yet”; no MinIO service or adapter is present.',
        'File validation verifies JPEG/PNG/WebP signatures and MIME agreement, with 1–5 MB configured upper bound. Uploaded files are memory-buffered, not streamed to storage.',
        'Object keys include restaurant code, UTC timestamp, UUID, and extension; they are not derived from the user filename.',
        'Rollback attempts remove newly uploaded objects after DB failure; retention pruning ignores deletion errors; explicit delete commits the DB deletion before deleting the object, so storage errors can leave orphan objects.',
    ])
    add_para(doc, 'Access model: S3 objects are intended to remain private and the API returns short-lived signed URLs. The local filesystem adapter uses a public static URL. Bucket policy, IAM, encryption behavior on actual AWS, and signed reads against AWS were not verified in this environment.')
    add_source(doc, 'backend/src/storage/*; backend/src/services/menuStorageService.js; backend/src/services/menuService.js; backend/src/middleware/fileValidation.js; root and production Compose files.')

    add_heading(doc, '15', 'Security')
    add_table(doc, 'Security controls and caveats', ['Area', 'Evidence-backed implementation', 'Caveat / verification boundary'], [
        ('Authentication', 'bcrypt cost 12; HS256 JWT; issuer/audience/expiry/algorithm checks; HttpOnly SameSite=Lax cookie; token-version revocation.', 'No MFA, SSO, recovery workflow, or role-specific auth.'),
        ('Authorization', 'Global /api guard plus protected routers; admin row must exist, be active, and match token version.', 'Role is not used for permission decisions; all active admins are global.'),
        ('Passwords/secrets', 'Bootstrap reads env; JWT secret minimum 32 bytes; env files ignored by repo patterns.', 'Root .env deliberately not inspected; Git history unavailable; secret manager not integrated in source.'),
        ('SQL/input', 'Parameterized values; controller allowlists and length/status validation; sort columns are fixed map.', 'No ORM. Dynamic SQL field names derive from fixed internal allowlists.'),
        ('Browser/API', 'Helmet, credentialed CORS allowlist, JSON body limit, cookie-parser; Nginx headers in deployment templates.', 'Production HTTPS/CORS/proxy trust depend on correct deployment configuration.'),
        ('Upload', 'Multer one-file memory upload; MIME/signature match; configured maximum 5MB.', 'No image dimension/pixel-count policy observed; memory use is bounded per request but concurrent request capacity is not tested.'),
        ('Tenant isolation', 'Queries scope by restaurant code/id; public display resolves one code; tests assert REST001/REST002 isolation.', 'No tenant ownership model or user-to-restaurant authorization.'),
        ('Abuse controls', 'Login rate limit 10 per 15 minutes.', 'express-rate-limit default process memory store; not distributed across API replicas.'),
        ('Storage', 'S3 signed reads; ServerSideEncryption AES256 request; private cache-control; unique keys.', 'Actual AWS bucket/IAM policy and cloud security posture not verified.'),
    ])
    add_para(doc, 'No compliance certification is claimed. Nginx deployment templates include SSE buffering/timeouts and some security headers, but actual TLS certificates, DNS, VM firewall, IAM, RDS ingress/TLS, and bucket policy must be verified in the target account.')
    add_source(doc, 'backend/src/config/auth.js; backend/src/middleware/auth.js; backend/src/config/env.js; backend/src/app.js; backend/src/controllers/authController.js; backend/src/middleware/fileValidation.js; deployment Nginx files.')

    add_heading(doc, '16', 'Deployment and Infrastructure')
    add_table(doc, 'Environment variable names (values omitted)', ['Group', 'Names found in configuration/example'], [
        ('Runtime/security', 'PORT, NODE_ENV, CORS_ORIGIN, TRUST_PROXY_HOPS, COOKIE_SECURE, JWT_SECRET, JWT_EXPIRES_IN'),
        ('Database', 'DATABASE_URL, DATABASE_SSL, DATABASE_SSL_REJECT_UNAUTHORIZED, DATABASE_POOL_MAX, DATABASE_IDLE_TIMEOUT_MS, DATABASE_CONNECTION_TIMEOUT_MS, POSTGRES_DB, POSTGRES_USER, POSTGRES_PASSWORD'),
        ('Storage/cloud', 'STORAGE_PROVIDER, AWS_REGION, AWS_S3_BUCKET, S3_ENDPOINT, S3_PUBLIC_ENDPOINT, S3MOCK_ACCESS_KEY, S3MOCK_SECRET_KEY, MENU_SIGNED_URL_TTL_SECONDS, MENU_LOCAL_STORAGE_DIR'),
        ('Bootstrap/upload/local ports', 'ADMIN_EMAIL, ADMIN_PASSWORD, ADMIN_NAME, ADMIN_PHONE, MAX_UPLOAD_MB, S3MOCK_API_PORT, S3MOCK_CONSOLE_PORT, FRONTEND_PORT'),
        ('Frontend build-time', 'VITE_API_URL, VITE_POLL_INTERVAL, VITE_MAX_UPLOAD_MB (read by frontend source; defaults apply when unset)'),
    ])
    add_para(doc, 'No variable values or secret material are reproduced. Root `.env` exists but was not read. `.env.example` names and source references were inspected without printing values.')
    add_subheading(doc, '16.1 Local deployment')
    add_bullets(doc, [
        'Root docker-compose.yml starts S3Mock, PostgreSQL, API, and frontend Nginx. PostgreSQL and S3Mock use named volumes; all join menu-network.',
        'API container runs `npm run migrate && npm start`, runs non-root, and exposes only internal 5000. Health check calls /health.',
        'Frontend is a multi-stage Vite build served by unprivileged Nginx on 8080; host binds 127.0.0.1:8080 by default.',
        'Observed current Compose services healthy; GET http://localhost:8080/health reported DB and storage available.',
    ])
    add_subheading(doc, '16.2 Production configuration (not verified as deployed)')
    add_bullets(doc, [
        'deploy/docker-compose.yml runs API and frontend only, maps frontend container 8080 to host loopback 3000, and expects external PostgreSQL (RDS) and AWS S3.',
        'deploy/nginx.conf is a host Nginx HTTP template with host/domain placeholder; deployment instructions add Certbot/TLS after DNS and certificate setup.',
        'deploy/setup.sh targets Ubuntu 22.04 EC2, installs Docker/Nginx/Certbot/UFW/CloudWatch agent, resets UFW to allow SSH/80/443, and installs agent config.',
        'CloudWatch agent JSON config collects CPU/memory/disk and Nginx/syslog/Docker logs; no alarm/SNS provisioning is present in Compose/scripts inspected.',
        'AWS RDS, EC2, IAM role, S3 bucket, DNS/TLS, CloudWatch metrics/log delivery, and alarm behavior are not runtime-verified here.',
    ])
    add_source(doc, 'docker-compose.yml; deploy/docker-compose.yml; deploy/nginx.conf; deploy/setup.sh; deploy/update.sh; deploy/cloudwatch-agent.json; frontend/nginx.conf.')

    add_heading(doc, '17', 'Testing and Verification')
    add_table(doc, 'Test suite and gate results', ['Command/check', 'Expected result', 'Observed result', 'Status'], [
        ('backend npm run test:all - Node test runner', 'All 52 assertions pass.', '52 pass, 0 fail.', 'PASS'),
        ('backend npm run test:all - Vitest test/api.test.js', 'API route assertions pass.', '1 file, 12 tests passed.', 'PASS'),
        ('frontend npm run build', 'Vite production build completes.', 'Vite 8.4.0 build completed.', 'PASS'),
        ('frontend npm run lint', 'Lint completes; warnings recorded.', 'Exit success with React hook/fast-refresh warnings.', 'PASS WITH WARNINGS'),
        ('docker compose ps', 'Local services healthy.', 'API/frontend/PostgreSQL/S3Mock reported healthy/started.', 'PASS'),
        ('GET /health via localhost:8080', 'DB and storage available.', 'status=ok, database=available, storage=available.', 'PASS'),
        ('Applied migration ledger', 'Expected nine numbered migrations recorded.', '001 through 009 found.', 'PASS'),
        ('Runtime schema metadata', 'Expected tables/columns/constraints/indexes discoverable.', 'Metadata SELECTs completed; no application rows queried.', 'PASS'),
        ('AWS/EC2/RDS/S3/CloudWatch end-to-end', 'Live cloud workflow.', 'No target AWS account deployment verification performed.', 'NOT TESTED'),
        ('Frontend unit/E2E/security scanning', 'Independent browser-level automated coverage.', 'No frontend test script/framework or end-to-end suite found.', 'NOT IMPLEMENTED / NOT TESTED'),
    ])
    add_para(doc, 'Test harnesses use Node’s built-in test runner, Vitest, and Supertest with test doubles. They are safe non-destructive tests and were run from the backend package. No production data was intentionally changed by this documentation task. Test output includes expected negative-case HttpError logs while assertions pass.')
    add_subheading(doc, '17.1 Named backend test inventory')
    test_names = [
        ('authentication.test.js', 'Valid credentials issue a scoped, expiring HttpOnly cookie without returning a token'),
        ('authentication.test.js', 'Incorrect password and unknown administrator return the same generic response'),
        ('authentication.test.js', 'Malformed login input is rejected without querying administrators'),
        ('authentication.test.js', 'Production login cookies include the Secure attribute'),
        ('authentication.test.js', 'COOKIE_SECURE can enable Secure cookies outside production'),
        ('authentication.test.js', 'Protected dashboard rejects missing and expired tokens, and accepts a valid token'),
        ('authentication.test.js', 'Logout revokes the active token and clears the browser cookie'),
        ('authentication.test.js', 'Logout clears an expired cookie without accepting it as an authenticated session'),
        ('authentication.test.js', 'Login rate limiter blocks requests beyond its configured threshold'),
        ('authentication.test.js', 'Unknown API routes remain protected by the global auth boundary'),
        ('authentication.test.js', 'Public display SSE remains accessible without an administrator token'),
        ('authentication.test.js', 'Credentialed CORS response allows the configured frontend origin'),
        ('database.test.js', 'Database pool requires a URL and configures verified SSL by default in production'),
        ('database.test.js', 'Database SSL can be explicitly disabled for local development'),
        ('database.test.js', 'Database pool rejects invalid SSL and connection pool settings'),
        ('database.test.js', 'Database health check executes a lightweight query'),
        ('displayRoute.test.js', 'SSE route sends no-cache headers and the initial connected event'),
        ('displayRoute.test.js', 'SSE route rejects invalid restaurant codes'),
        ('managementApi.test.js', 'Restaurant management routes reject unauthorized requests before querying the database'),
        ('managementApi.test.js', 'Restaurant creation delegates code generation to the PostgreSQL sequence'),
        ('managementApi.test.js', 'Two creates receive REST001 then REST002 in sequence order'),
        ('managementApi.test.js', 'Database uniqueness conflicts return a safe conflict response'),
        ('managementApi.test.js', 'Invalid restaurant input returns 400 without reaching PostgreSQL'),
        ('managementApi.test.js', 'Restaurant list and detail retrieval return database rows'),
        ('managementApi.test.js', 'Restaurant list accepts search, subscription filter, and sort parameters'),
        ('managementApi.test.js', 'Restaurant updates use fixed column mappings and parameterized values'),
        ('managementApi.test.js', 'Restaurant deletion returns a confirmation and restaurant code'),
        ('managementApi.test.js', 'Dashboard statistics and recent menu updates come from the database'),
        ('managementApi.test.js', '/health checks database connectivity and returns 503 JSON when unavailable'),
        ('managementApi.test.js', 'Dashboard stats endpoint returns database totals and five recent updates'),
        ('managementApi.test.js', 'Database health endpoint reports availability and hides connection details'),
        ('managementApi.test.js', 'Existing auth UI can log in, receive an HttpOnly cookie, and read its session'),
        ('managementApi.test.js', 'Invalid credentials use a generic unauthorized response'),
        ('menuDisplayRoute.test.js', 'Public display payload hides internal records and excludes inactive restaurants'),
        ('menuDisplayRoute.test.js', 'Updating REST001 does not change REST002 public display data'),
        ('menuDisplayRoute.test.js', 'Menu upload rejects bad file signatures and leaves no active menu'),
        ('menuDisplayRoute.test.js', 'Menu upload rejects oversized files and leaves no active menu'),
        ('menuDisplayRoute.test.js', 'Protected menu upload rejects unsupported file types before storage'),
        ('menuReplace.test.js', 'First menu upload conflicts when an active menu already exists'),
        ('menuReplace.test.js', 'Menu replacement succeeds and increments the active version'),
        ('menuReplace.test.js', 'Menu replacement prunes older inactive records and deletes their stored objects after commit'),
        ('menuReplace.test.js', 'First upload also prunes history beyond the retention limit'),
        ('menuReplace.test.js', 'Storage failure keeps the old menu active'),
        ('menuReplace.test.js', 'Replacing REST001 does not modify REST002'),
        ('sseService.test.js', 'Menu notifications only reach clients subscribed to that restaurant code'),
        ('sseService.test.js', 'Subscription events are isolated and only accept active or inactive status'),
        ('sseService.test.js', 'Removing the final subscriber clears its restaurant channel'),
        ('storageService.test.js', 'buildMenuObjectKey uses the restaurant menu key format'),
        ('storageService.test.js', 'Local storage adapter uploads, reads, and deletes an object'),
        ('storageService.test.js', 'S3 compatibility uploads persist the object key without an expiring read URL'),
        ('storageService.test.js', 'Storage factory selects local or S3 and leaves unused providers as clear stubs'),
        ('storageService.test.js', 'Production requires S3 and upload limits cannot exceed 5 MB'),
        ('api.test.js', 'Login succeeds with bcrypt credentials'),
        ('api.test.js', 'Login rejects wrong password'),
        ('api.test.js', 'Protected route rejects request without token'),
        ('api.test.js', 'Two creates return REST001 then REST002'),
        ('api.test.js', 'Bad content type and magic bytes are rejected'),
        ('api.test.js', 'Storage failure preserves old menu and causes no replacement insert'),
        ('api.test.js', 'Replacement increments version and affects only REST001'),
        ('api.test.js', 'Inactive subscription is not exposed with a menu'),
        ('api.test.js', 'Health returns 200 when database responds and 503 when it fails'),
        ('api.test.js', 'Active menu deletion clears the live marker and stored object'),
        ('api.test.js', 'Inactive menu deletion removes its stored object'),
        ('api.test.js', 'A menu can be disabled and enabled without deleting its history'),
    ]
    test_rows = [(name, title, 'Assertion-defined behavior', 'PASS') for name, title in test_names]
    add_table(doc, 'Named test case inventory (current run)', ['File', 'Test name', 'Expected', 'Actual'], test_rows, font_size=6.7)
    add_source(doc, 'backend/package.json scripts; backend/test/*.test.js; captured fresh execution of npm run test:all; frontend/package.json build/lint scripts.')

    add_heading(doc, '18', 'Current Implementation Issues')
    issue_rows = [
        ('Schema artifact drift', 'backend/sql/schema.sql vs migrations 006/009 and restaurantService.createRestaurant', 'Consolidated schema lacks name-sync trigger while restaurant insert omits required legacy name. Treat migrations as authoritative; schema.sql-alone path is not verified and appears incompatible.'),
        ('No authorization roles', 'backend/src/middleware/auth.js; admins.role', 'role is returned/stored but not used in authorization. Every active administrator gets global access.'),
        ('Duplicate auth checks', 'backend/src/app.js and protected route routers', 'Global /api middleware and per-router requireAuth both query the admin record on many protected requests.'),
        ('Process-local rate limit and SSE', 'backend/src/routes/auth.js; backend/src/services/sseService.js', 'No shared limiter store or broker; horizontal API replicas can have inconsistent rate limits and do not share SSE events.'),
        ('Subscription model is status-only', 'restaurants columns; restaurantController', 'No plan, billing, usage, renewal, or expiration enforcement despite stored date fields.'),
        ('Storage cleanup consistency', 'backend/src/services/menuService.js; backend/src/routes/menus.js', 'Explicit menu delete commits DB row before object deletion; prune cleanup suppresses storage deletion errors. Orphan objects are possible.'),
        ('Unused repository modules', 'backend/src/repositories/{admin,menu,restaurant}Repository.js', 'Definitions have no active imports; current controllers/services query database directly.'),
        ('Naming / compatibility duplication', 'admins.name/display_name/status/is_active; restaurants.name/restaurant_name; menus.status/is_active and filename/type aliases', 'Migration triggers preserve legacy and canonical aliases, increasing schema complexity and future drift risk.'),
        ('Activity logging is separate from main write', 'backend/src/controllers/restaurantController.js and restaurantService.js', 'Mutation and activity_logs insert are not one transaction; logging failure may return an error after the business write committed.'),
        ('Numeric ID edge on activation timestamp', 'backend/src/services/menuService.js setActiveMenu', 'Route accepts numeric restaurant IDs, but last_menu_update update uses restaurant_code only; numeric-ID activation may leave that timestamp stale.'),
        ('Frontend coverage gap', 'frontend/package.json', 'No frontend unit or browser E2E test command/framework; current responsive checks were manual/browser evaluation, not committed test cases.'),
        ('Documentation drift', 'README.md; docs/API_DOCUMENTATION.md; docs/DATABASE_DESIGN.md; docs/TESTING_REPORT.md', 'Older README claims a D-key connection indicator absent from Display.jsx; docs DB diagram invents an admin-to-restaurant relationship; historical test counts are not current.'),
        ('Cloud deployment unverified', 'deploy/*; AWS setup docs', 'No evidence in this workspace that AWS resources, public DNS/TLS, CloudWatch delivery, or production workload have been exercised.'),
        ('SRS/SDD and Git evidence absent', 'Workspace file inventory', 'No SRS/SDD files and no .git metadata found; no requirements comparison or commit-history audit can be made.'),
    ]
    add_table(doc, 'Evidence-backed gaps and risks', ['Finding', 'Evidence', 'As-built consequence'], issue_rows, font_size=7.0)
    add_para(doc, 'No confirmed failure of the local Compose health path or current test suites was observed during this documentation run. “Potentially incompatible” refers to static inspection of the standalone schema.sql artifact, not a destructive test against the running database.')

    add_heading(doc, '19', 'Current Implementation Summary')
    add_table(doc, 'Implementation classification', ['Category', 'As-built classification'], [
        ('Fully implemented', 'Admin login/session validation/logout revocation; own-profile updates; restaurant CRUD/search/sort/subscription status; sequence codes; image menu upload/replacement/history/enable-disable/delete; dashboard aggregates; public image display; process-local SSE and polling fallback; local Compose stack.'),
        ('Partially implemented', 'Subscription lifecycle (only active/inactive and dates); activity history (limited action coverage, latest 20); storage cleanup reliability; cloud-readiness (code/config exists but not cloud-verified); admin permissions (single global admin class only).'),
        ('Configured but not verified', 'AWS S3 against real bucket/IAM, EC2/RDS, host Nginx TLS, DNS, CloudWatch agent ingestion, production deployment. Local S3Mock is verified separately.'),
        ('Missing', 'Admin registration/UI administration, role-based permissions, branches/ownership, plans/billing, menu categories/items, drafts/scheduling, approvals, notification center, message broker, frontend unit/E2E suite.'),
        ('Broken or risky artifact', 'Standalone schema.sql appears incompatible with restaurant creation due omitted name-sync trigger; use migration chain. Storage deletion failure can orphan objects; numeric ID activation may not update last_menu_update.'),
        ('Legacy / compatibility', 'Synchronized aliases for administrator, restaurant, and menu fields; migrations 006/007/009 retain compatibility.'),
        ('Unused', 'Three repository modules are unreferenced by active source; direct SQL lives in services/controllers. Alternative nginx/default.conf is not mounted by root Compose.'),
        ('Planned / external', 'AWS deployment resources, alarms/alerts, TLS and account-side policies are setup guidance/configuration, not verified deployed components. Azure/GCS are TODO stubs, not implemented providers.'),
    ])
    add_para(doc, 'Bottom line: the inspected system currently performs administrator-managed, image-only digital menu operations for multiple restaurant records, with a public display that updates through SSE/polling. It is locally runnable and its backend tests/build pass. It is not a full restaurant POS/menu-item editor, subscription billing platform, multi-tenant owner portal, or verified cloud production deployment.')

    add_heading(doc, '20', 'Evidence, Scope, and Document Quality')
    add_subheading(doc, '20.1 Evidence boundary')
    add_bullets(doc, [
        'Inspected source areas: backend routes/controllers/services/middleware/config/storage/repositories, frontend routes/pages/components/context/styles, SQL schema and all migrations, package manifests/lockfiles, Dockerfiles/Compose/Nginx/deploy scripts, test files, and selected existing Markdown documentation.',
        'Runtime checks were read-only: Compose status, HTTP health, PostgreSQL version/schema metadata/migration names, and storage provider name. No application rows were queried for this report.',
        'Safe tests/build/lint were executed. Existing tests use test doubles; this run does not establish real AWS or production integration behavior.',
        'The root .env file was not opened and no password/token/key values appear in this document.',
        'No approved SRS or SDD was found, so this is not a compliance comparison. No Git history was available.'
    ])
    add_subheading(doc, '20.2 Source map')
    add_table(doc, 'Primary implementation references', ['Area', 'Source files'], [
        ('Frontend routing/layout', 'frontend/src/App.jsx; frontend/src/components/Layout.jsx; frontend/src/components/ProtectedRoute.jsx'),
        ('Frontend screens/API', 'frontend/src/pages/*.jsx; frontend/src/api/client.js; frontend/src/components/ui.jsx'),
        ('Backend route mounting', 'backend/src/app.js; backend/src/routes/*.js'),
        ('Auth/security', 'backend/src/controllers/authController.js; backend/src/middleware/auth.js; backend/src/config/auth.js; backend/src/config/env.js'),
        ('Restaurant/menu services', 'backend/src/controllers/restaurantController.js; backend/src/services/restaurantService.js; backend/src/services/menuService.js'),
        ('Realtime/storage', 'backend/src/services/sseService.js; backend/src/storage/*; backend/src/services/menuStorageService.js'),
        ('Schema/deployment/tests', 'backend/sql/migrations/001–009; backend/scripts/migrate.js; docker-compose.yml; deploy/*; backend/test/*.test.js'),
    ])
    add_para(doc, 'Document quality note: tables/figures are numbered, headings are numbered, headers/footers include document identity and page fields, and source references are included with each technical section. The PDF is generated from the DOCX with LibreOffice; page layout should be rechecked if the DOCX is edited later.')
    add_source(doc, 'Inspection performed 12 December 2026; source references are repository-relative.')

    doc.core_properties.title = 'MZ CloudDine – As-Built System Documentation (Current Implementation v1.0)'
    doc.core_properties.subject = 'Evidence-based current implementation audit'
    doc.core_properties.author = 'MZ CloudDine - As-Built Inspection'
    doc.core_properties.keywords = 'as-built, system documentation, implementation audit, CloudDine'
    doc.save(DOCX)
    print(f'Created {DOCX}')
    print(f'Embedded figures: {len(FIGURES)}')
    print(f'Named backend tests documented: {len(test_names)}')


if __name__ == '__main__':
    build_document()
