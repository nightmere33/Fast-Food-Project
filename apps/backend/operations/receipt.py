from django.http import HttpResponse


def download(ticket):
    data = ticket["snapshot"]
    lang = data["language"]
    labels = (
        ["المجموع الفرعي", "التخفيض", "التوصيل", "المجموع", "مدفوع نقدا"]
        if lang == "ar"
        else ["Sous-total", "Remise", "Livraison", "Total", "Payé en espèces"]
    )
    lines = [
        data["restaurant"],
        data["branch"][lang],
        data["contact_number"],
        ticket["reference"],
        ticket["issued"],
        data["method"],
        "",
    ]
    for item in data["items"]:
        lines.append(
            f"{item['quantity']} × {item[lang]} @ {item['unit']} = {item['amount']} DZD"
        )
        choices = ([item["variant"]] if item["variant"] else []) + item["options"]
        lines.extend(
            f"  + {choice[lang]} ({choice['extra']} DZD)" for choice in choices
        )
    for label, key in zip(
        labels[:4], ["subtotal", "discount", "delivery", "total"], strict=True
    ):
        lines.append(f"{label}  {data[key]} DZD")
    lines.append(labels[4])
    return HttpResponse(
        "\n".join(lines),
        content_type="text/plain; charset=utf-8",
        headers={"Content-Disposition": 'attachment; filename="receipt.txt"'},
    )
