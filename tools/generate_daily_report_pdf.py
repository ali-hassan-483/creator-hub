import json
import os
import sys
from PIL import Image, ImageDraw, ImageFont


def load_font(size: int, bold: bool = False):
    candidates = [
        "/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf" if bold else "/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf",
        "/usr/share/fonts/truetype/liberation/LiberationSans-Bold.ttf" if bold else "/usr/share/fonts/truetype/liberation/LiberationSans-Regular.ttf",
        "C:/Windows/Fonts/arialbd.ttf" if bold else "C:/Windows/Fonts/arial.ttf",
    ]
    for path in candidates:
        if os.path.isfile(path):
            try:
                return ImageFont.truetype(path, size)
            except Exception:
                pass
    try:
        return ImageFont.load_default(size=size)
    except Exception:
        return ImageFont.load_default()


def wrap_text(draw: ImageDraw.ImageDraw, text: str, font, max_width: int):
    if not text:
        return ["-"]
    words = str(text).split(" ")
    lines = []
    cur = ""
    for w in words:
        test = (cur + " " + w).strip()
        bbox = draw.textbbox((0, 0), test, font=font)
        if bbox[2] - bbox[0] <= max_width:
            cur = test
        else:
            if cur:
                lines.append(cur)
            cur = w
    if cur:
        lines.append(cur)
    return lines or ["-"]


def generate_pdf(data: dict, out_pdf: str):
    # A4 at 150 DPI: 1240 x 1754
    W, H = 1240, 1754
    MARGIN = 55
    pages = []

    font_title = load_font(30, bold=True)
    font_sub = load_font(16, bold=False)
    font_card_lbl = load_font(13, bold=True)
    font_card_val = load_font(26, bold=True)
    font_th = load_font(13, bold=True)
    font_td = load_font(13, bold=False)
    font_td_bold = load_font(13, bold=True)
    font_small = load_font(11, bold=False)

    is_range = bool(data.get("isRange"))
    report_title = data.get("reportTitle") or "Creator Hub — Daily User Activity Report"

    def new_page(page_num: int):
        img = Image.new("RGB", (W, H), "#FFFFFF")
        draw = ImageDraw.Draw(img)
        # Header bar
        draw.rectangle([0, 0, W, 110], fill="#1E1B4B")
        draw.text((MARGIN, 24), report_title, fill="#FFFFFF", font=font_title)
        draw.text((MARGIN, 66), f"Period (PKT): {data.get('dateLabel', '')}   |   Generated: {data.get('generatedAtPkt', '')}", fill="#C7D2FE", font=font_sub)
        draw.text((W - MARGIN - 90, 42), f"Page {page_num}", fill="#A5B4FC", font=font_sub)
        pages.append(img)
        return img, draw

    img, draw = new_page(1)
    y = 135

    # Summary KPI cards
    totals = data.get("totals", {})
    period_suffix = "PERIOD" if is_range else "TODAY"
    cards = [
        ("TOTAL USERS", str(totals.get("users", 0)), "#4F46E5"),
        ("TOTAL CHANNELS", str(totals.get("totalChannels", 0)), "#0EA5E9"),
        ("DEAD CHANNELS", str(totals.get("deadChannels", 0)), "#E11D48"),
        (f"ADDED ({period_suffix})", f"+{totals.get('addedToday', 0)}", "#10B981"),
        (f"REMOVED ({period_suffix})", f"-{totals.get('removedToday', 0)}", "#F97316"),
        (f"UPLOADED ({period_suffix})", str(totals.get("uploadedChannelsToday", 0)), "#8B5CF6"),
    ]
    gap = 14
    card_w = (W - 2 * MARGIN - gap * (len(cards) - 1)) // len(cards)
    card_h = 84
    for idx, (lbl, val, accent) in enumerate(cards):
        cx = MARGIN + idx * (card_w + gap)
        draw.rounded_rectangle([cx, y, cx + card_w, y + card_h], radius=10, fill="#F8FAFC", outline="#E2E8F0", width=2)
        draw.rectangle([cx, y, cx + card_w, y + 6], fill=accent)
        draw.text((cx + 12, y + 16), lbl, fill="#64748B", font=font_card_lbl)
        draw.text((cx + 12, y + 40), val, fill="#0F172A", font=font_card_val)

    y += card_h + 28

    # Table columns
    # Total width = 1240 - 110 = 1130
    cols = [
        ("User", 220),
        ("Total Ch", 85),
        ("Dead Ch", 85),
        ("Added", 75),
        ("Removed", 85),
        ("Uploaded", 95),
        ("Campaigns Uploaded To", 485),
    ]

    def draw_table_header(cur_draw: ImageDraw.ImageDraw, cur_y: int) -> int:
        cur_draw.rectangle([MARGIN, cur_y, W - MARGIN, cur_y + 38], fill="#F1F5F9", outline="#CBD5E1")
        cx = MARGIN + 10
        for title, cw in cols:
            cur_draw.text((cx, cur_y + 11), title, fill="#334155", font=font_th)
            cx += cw
        return cur_y + 38

    y = draw_table_header(draw, y)

    users = data.get("users", [])
    if not users:
        draw.text((MARGIN + 15, y + 20), "No active users found.", fill="#64748B", font=font_sub)
    else:
        for idx, u in enumerate(users):
            user_label = f"{u.get('name') or 'User'}\n{u.get('email') or ''}"
            camp_list = u.get("campaigns", [])
            if camp_list:
                camp_str = ", ".join(f"{c['name']} ({c['count']})" for c in camp_list)
            else:
                camp_str = "No uploads in period" if is_range else "No uploads today"

            camp_lines = wrap_text(draw, camp_str, font_td, cols[6][1] - 20)
            row_h = max(48, 18 + len(camp_lines) * 18)

            if y + row_h > H - 70:
                img, draw = new_page(len(pages) + 1)
                y = 135
                y = draw_table_header(draw, y)

            bg = "#FFFFFF" if idx % 2 == 0 else "#F8FAFC"
            draw.rectangle([MARGIN, y, W - MARGIN, y + row_h], fill=bg, outline="#E2E8F0")

            cx = MARGIN + 10
            # Col 0: User name + email
            draw.text((cx, y + 8), (u.get("name") or "User")[:26], fill="#0F172A", font=font_td_bold)
            draw.text((cx, y + 26), (u.get("email") or "")[:30], fill="#64748B", font=font_small)
            cx += cols[0][1]

            # Col 1: Total channels
            draw.text((cx, y + 15), str(u.get("totalChannels", 0)), fill="#0F172A", font=font_td_bold)
            cx += cols[1][1]

            # Col 2: Dead channels
            dead_val = u.get("deadChannels", 0)
            draw.text((cx, y + 15), str(dead_val), fill="#E11D48" if dead_val > 0 else "#64748B", font=font_td_bold)
            cx += cols[2][1]

            # Col 3: Added today
            added_val = u.get("addedToday", 0)
            draw.text((cx, y + 15), f"+{added_val}" if added_val > 0 else "0", fill="#059669" if added_val > 0 else "#64748B", font=font_td_bold)
            cx += cols[3][1]

            # Col 4: Removed today
            rem_val = u.get("removedToday", 0)
            draw.text((cx, y + 15), f"-{rem_val}" if rem_val > 0 else "0", fill="#EA580C" if rem_val > 0 else "#64748B", font=font_td_bold)
            cx += cols[4][1]

            # Col 5: Uploaded channels today
            up_ch = u.get("uploadedChannelsToday", 0)
            up_tot = u.get("totalUploadsToday", 0)
            up_txt = f"{up_ch} ch ({up_tot})" if up_tot > 0 else "0"
            draw.text((cx, y + 15), up_txt, fill="#7C3AED" if up_ch > 0 else "#64748B", font=font_td_bold)
            cx += cols[5][1]

            # Col 6: Campaigns
            cy = y + 10
            for line in camp_lines:
                draw.text((cx, cy), line, fill="#1E293B" if camp_list else "#94A3B8", font=font_td)
                cy += 18

            y += row_h

    # Footer on last page
    draw.text((MARGIN, H - 40), "Creator Hub Automated Daily Report — Generated at 11:00 PM PKT", fill="#94A3B8", font=font_small)

    os.makedirs(os.path.dirname(os.path.abspath(out_pdf)), exist_ok=True)
    pages[0].save(out_pdf, "PDF", resolution=150.0, save_all=True, append_images=pages[1:])


if __name__ == "__main__":
    if len(sys.argv) < 3:
        print("Usage: generate_daily_report_pdf.py <input.json> <output.pdf>", file=sys.stderr)
        sys.exit(1)
    with open(sys.argv[1], "r", encoding="utf-8") as f:
        payload = json.load(f)
    generate_pdf(payload, sys.argv[2])
    print(sys.argv[2])
