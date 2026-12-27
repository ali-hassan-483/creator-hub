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


def fmt_money(val) -> str:
    try:
        return f"${float(val or 0):,.2f}"
    except Exception:
        return "$0.00"


def generate_pdf(data: dict, out_pdf: str):
    # A4 at 150 DPI: 1240 x 1754
    W, H = 1240, 1754
    MARGIN = 55
    pages = []

    font_title = load_font(28, bold=True)
    font_sub = load_font(15, bold=False)
    font_card_lbl = load_font(11, bold=True)
    font_card_val = load_font(22, bold=True)
    font_section = load_font(16, bold=True)
    font_th = load_font(12, bold=True)
    font_td = load_font(12, bold=False)
    font_td_bold = load_font(12, bold=True)
    font_small = load_font(11, bold=False)

    is_range = bool(data.get("isRange"))
    report_title = data.get("reportTitle") or "Creator Hub — Daily User Activity Report"

    def new_page(page_num: int):
        img = Image.new("RGB", (W, H), "#FFFFFF")
        draw = ImageDraw.Draw(img)
        draw.rectangle([0, 0, W, 108], fill="#1E1B4B")
        draw.text((MARGIN, 22), report_title, fill="#FFFFFF", font=font_title)
        draw.text(
            (MARGIN, 64),
            f"Period (PKT): {data.get('dateLabel', '')}   |   Generated: {data.get('generatedAtPkt', '')}",
            fill="#C7D2FE",
            font=font_sub,
        )
        draw.text((W - MARGIN - 85, 42), f"Page {page_num}", fill="#A5B4FC", font=font_sub)
        pages.append(img)
        return img, draw

    img, draw = new_page(1)
    y = 132

    # Summary KPI cards
    totals = data.get("totals", {})
    cards = [
        ("TOTAL CHANNELS", str(totals.get("totalChannels", 0)), "#0EA5E9"),
        ("DEAD CHANNELS", str(totals.get("deadChannels", 0)), "#E11D48"),
        ("ADDED", f"+{totals.get('addedToday', 0)}", "#10B981"),
        ("REMOVED", f"-{totals.get('removedToday', 0)}", "#F97316"),
        ("UPLOADED VIDEOS", str(totals.get("totalUploadsToday", 0)), "#8B5CF6"),
        ("AVG UPLOAD %", f"{totals.get('averagePct', 0)}%", "#4F46E5"),
        ("TOTAL EARNINGS", fmt_money(totals.get("totalEarnings", 0)), "#059669"),
    ]
    gap = 10
    card_w = (W - 2 * MARGIN - gap * (len(cards) - 1)) // len(cards)
    card_h = 80
    for idx, (lbl, val, accent) in enumerate(cards):
        cx = MARGIN + idx * (card_w + gap)
        draw.rounded_rectangle([cx, y, cx + card_w, y + card_h], radius=8, fill="#F8FAFC", outline="#E2E8F0", width=2)
        draw.rectangle([cx, y, cx + card_w, y + 5], fill=accent)
        draw.text((cx + 10, y + 15), lbl, fill="#64748B", font=font_card_lbl)
        draw.text((cx + 10, y + 39), val, fill="#0F172A", font=font_card_val)

    y += card_h + 24
    users = data.get("users", [])

    if is_range:
        # Day-by-Day Table per user (Total width = 1130)
        day_cols = [
            ("Date (PKT)", 160),
            ("Total Ch", 110),
            ("Added", 100),
            ("Removed", 110),
            ("Uploaded (Ch / Videos)", 260),
            ("Upload %", 170),
            ("Earning", 220),
        ]

        def draw_day_header(cur_draw, cur_y):
            cur_draw.rectangle([MARGIN, cur_y, W - MARGIN, cur_y + 34], fill="#F1F5F9", outline="#CBD5E1")
            cx = MARGIN + 12
            for title, cw in day_cols:
                cur_draw.text((cx, cur_y + 10), title, fill="#334155", font=font_th)
                cx += cw
            return cur_y + 34

        if not users:
            draw.text((MARGIN + 10, y + 15), "No active users found.", fill="#64748B", font=font_sub)
        else:
            for u_idx, u in enumerate(users):
                daily_rows = u.get("dailyBreakdown") or []
                needed_h = 54 + 34 + min(len(daily_rows), 3) * 30 + 38
                if y + needed_h > H - 70:
                    img, draw = new_page(len(pages) + 1)
                    y = 132

                # User Banner
                draw.rounded_rectangle([MARGIN, y, W - MARGIN, y + 48], radius=8, fill="#EEF2FF", outline="#C7D2FE")
                draw.text(
                    (MARGIN + 14, y + 8),
                    f"{u.get('name') or 'User'}   ({u.get('email') or ''})",
                    fill="#1E1B4B",
                    font=font_section,
                )
                draw.text(
                    (MARGIN + 14, y + 29),
                    f"Current Total Channels: {u.get('totalChannels', 0)}   |   Dead Channels: {u.get('deadChannels', 0)}   |   Period Earnings: {fmt_money(u.get('earning', 0))}",
                    fill="#4338CA",
                    font=font_small,
                )
                y += 54
                y = draw_day_header(draw, y)

                for r_idx, dr in enumerate(daily_rows):
                    row_h = 30
                    if y + row_h > H - 75:
                        img, draw = new_page(len(pages) + 1)
                        y = 132
                        draw.text((MARGIN, y - 20), f"{u.get('name')} (continued)", fill="#4338CA", font=font_th)
                        y = draw_day_header(draw, y)

                    bg = "#FFFFFF" if r_idx % 2 == 0 else "#F8FAFC"
                    draw.rectangle([MARGIN, y, W - MARGIN, y + row_h], fill=bg, outline="#E2E8F0")
                    cx = MARGIN + 12

                    draw.text((cx, y + 8), str(dr.get("date", "")), fill="#0F172A", font=font_td)
                    cx += day_cols[0][1]

                    draw.text((cx, y + 8), str(dr.get("totalChannels", 0)), fill="#0F172A", font=font_td_bold)
                    cx += day_cols[1][1]

                    added_v = dr.get("added", 0)
                    draw.text((cx, y + 8), f"+{added_v}" if added_v > 0 else "0", fill="#059669" if added_v > 0 else "#64748B", font=font_td_bold)
                    cx += day_cols[2][1]

                    rem_v = dr.get("removed", 0)
                    draw.text((cx, y + 8), f"-{rem_v}" if rem_v > 0 else "0", fill="#EA580C" if rem_v > 0 else "#64748B", font=font_td_bold)
                    cx += day_cols[3][1]

                    up_ch = dr.get("uploadedChannels", 0)
                    up_vid = dr.get("uploadedVideos", 0)
                    up_txt = f"{up_ch} ch / {up_vid} videos" if up_vid > 0 else "0 ch / 0 videos"
                    draw.text((cx, y + 8), up_txt, fill="#7C3AED" if up_vid > 0 else "#64748B", font=font_td)
                    cx += day_cols[4][1]

                    pct = dr.get("uploadPct", 0)
                    draw.text((cx, y + 8), f"{pct}%", fill="#4F46E5" if pct > 0 else "#64748B", font=font_td_bold)
                    cx += day_cols[5][1]

                    earn_v = dr.get("earning", 0)
                    draw.text((cx, y + 8), fmt_money(earn_v), fill="#059669" if earn_v > 0 else "#64748B", font=font_td_bold)

                    y += row_h

                # End Totals Row for User
                if y + 36 > H - 65:
                    img, draw = new_page(len(pages) + 1)
                    y = 132
                    y = draw_day_header(draw, y)

                draw.rectangle([MARGIN, y, W - MARGIN, y + 36], fill="#F1F5F9", outline="#94A3B8", width=2)
                cx = MARGIN + 12
                draw.text((cx, y + 10), "TOTAL / AVG", fill="#0F172A", font=font_td_bold)
                cx += day_cols[0][1]
                draw.text((cx, y + 10), str(u.get("totalChannels", 0)), fill="#0F172A", font=font_td_bold)
                cx += day_cols[1][1]
                draw.text((cx, y + 10), f"+{u.get('addedToday', 0)}", fill="#059669", font=font_td_bold)
                cx += day_cols[2][1]
                draw.text((cx, y + 10), f"-{u.get('removedToday', 0)}", fill="#EA580C", font=font_td_bold)
                cx += day_cols[3][1]
                draw.text((cx, y + 10), f"{u.get('uploadedChannelsToday', 0)} ch / {u.get('totalUploadsToday', 0)} videos", fill="#7C3AED", font=font_td_bold)
                cx += day_cols[4][1]
                draw.text((cx, y + 10), f"Avg: {u.get('averagePct', 0)}%", fill="#4F46E5", font=font_td_bold)
                cx += day_cols[5][1]
                draw.text((cx, y + 10), fmt_money(u.get("earning", 0)), fill="#059669", font=font_td_bold)

                y += 54
    else:
        # Daily Summary Table across users (Total width = 1130)
        cols = [
            ("User", 200),
            ("Total", 65),
            ("Dead", 65),
            ("Added", 65),
            ("Removed", 75),
            ("Uploaded", 95),
            ("Upload %", 80),
            ("Earning", 95),
            ("Campaigns Uploaded To", 390),
        ]

        def draw_table_header(cur_draw: ImageDraw.ImageDraw, cur_y: int) -> int:
            cur_draw.rectangle([MARGIN, cur_y, W - MARGIN, cur_y + 38], fill="#F1F5F9", outline="#CBD5E1")
            cx = MARGIN + 8
            for title, cw in cols:
                cur_draw.text((cx, cur_y + 11), title, fill="#334155", font=font_th)
                cx += cw
            return cur_y + 38

        y = draw_table_header(draw, y)

        if not users:
            draw.text((MARGIN + 15, y + 20), "No active users found.", fill="#64748B", font=font_sub)
        else:
            for idx, u in enumerate(users):
                camp_list = u.get("campaigns", [])
                camp_str = ", ".join(f"{c['name']} ({c['count']})" for c in camp_list) if camp_list else "No uploads today"
                camp_lines = wrap_text(draw, camp_str, font_td, cols[8][1] - 16)
                row_h = max(46, 18 + len(camp_lines) * 18)

                if y + row_h > H - 90:
                    img, draw = new_page(len(pages) + 1)
                    y = 132
                    y = draw_table_header(draw, y)

                bg = "#FFFFFF" if idx % 2 == 0 else "#F8FAFC"
                draw.rectangle([MARGIN, y, W - MARGIN, y + row_h], fill=bg, outline="#E2E8F0")

                cx = MARGIN + 8
                draw.text((cx, y + 8), (u.get("name") or "User")[:24], fill="#0F172A", font=font_td_bold)
                draw.text((cx, y + 26), (u.get("email") or "")[:28], fill="#64748B", font=font_small)
                cx += cols[0][1]

                draw.text((cx, y + 14), str(u.get("totalChannels", 0)), fill="#0F172A", font=font_td_bold)
                cx += cols[1][1]

                dead_val = u.get("deadChannels", 0)
                draw.text((cx, y + 14), str(dead_val), fill="#E11D48" if dead_val > 0 else "#64748B", font=font_td_bold)
                cx += cols[2][1]

                added_val = u.get("addedToday", 0)
                draw.text((cx, y + 14), f"+{added_val}" if added_val > 0 else "0", fill="#059669" if added_val > 0 else "#64748B", font=font_td_bold)
                cx += cols[3][1]

                rem_val = u.get("removedToday", 0)
                draw.text((cx, y + 14), f"-{rem_val}" if rem_val > 0 else "0", fill="#EA580C" if rem_val > 0 else "#64748B", font=font_td_bold)
                cx += cols[4][1]

                up_ch = u.get("uploadedChannelsToday", 0)
                up_tot = u.get("totalUploadsToday", 0)
                up_txt = f"{up_ch} ({up_tot})" if up_tot > 0 else "0"
                draw.text((cx, y + 14), up_txt, fill="#7C3AED" if up_ch > 0 else "#64748B", font=font_td_bold)
                cx += cols[5][1]

                pct_val = u.get("uploadPct", 0)
                draw.text((cx, y + 14), f"{pct_val}%", fill="#4F46E5" if pct_val > 0 else "#64748B", font=font_td_bold)
                cx += cols[6][1]

                earn_val = u.get("earning", 0)
                draw.text((cx, y + 14), fmt_money(earn_val), fill="#059669" if earn_val > 0 else "#64748B", font=font_td_bold)
                cx += cols[7][1]

                cy = y + 10
                for line in camp_lines:
                    draw.text((cx, cy), line, fill="#1E293B" if camp_list else "#94A3B8", font=font_td)
                    cy += 18

                y += row_h

            # Totals row at end of daily table
            if y + 38 > H - 65:
                img, draw = new_page(len(pages) + 1)
                y = 132
                y = draw_table_header(draw, y)

            draw.rectangle([MARGIN, y, W - MARGIN, y + 38], fill="#F1F5F9", outline="#94A3B8", width=2)
            cx = MARGIN + 8
            draw.text((cx, y + 11), "TOTAL / AVERAGE", fill="#0F172A", font=font_td_bold)
            cx += cols[0][1]
            draw.text((cx, y + 11), str(totals.get("totalChannels", 0)), fill="#0F172A", font=font_td_bold)
            cx += cols[1][1]
            draw.text((cx, y + 11), str(totals.get("deadChannels", 0)), fill="#E11D48", font=font_td_bold)
            cx += cols[2][1]
            draw.text((cx, y + 11), f"+{totals.get('addedToday', 0)}", fill="#059669", font=font_td_bold)
            cx += cols[3][1]
            draw.text((cx, y + 11), f"-{totals.get('removedToday', 0)}", fill="#EA580C", font=font_td_bold)
            cx += cols[4][1]
            draw.text((cx, y + 11), f"{totals.get('uploadedChannelsToday', 0)} ({totals.get('totalUploadsToday', 0)})", fill="#7C3AED", font=font_td_bold)
            cx += cols[5][1]
            draw.text((cx, y + 11), f"{totals.get('averagePct', 0)}%", fill="#4F46E5", font=font_td_bold)
            cx += cols[6][1]
            draw.text((cx, y + 11), fmt_money(totals.get("totalEarnings", 0)), fill="#059669", font=font_td_bold)

    # Footer on last page
    draw.text((MARGIN, H - 40), "Creator Hub Automated Report — All dates & times in PKT (UTC+5)", fill="#94A3B8", font=font_small)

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
