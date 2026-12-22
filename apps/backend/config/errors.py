from rest_framework.views import exception_handler

CODES = {
    401: "denied",
    403: "denied",
    404: "not_found",
    405: "method_not_allowed",
    415: "unsupported_media",
    429: "rate_limited",
}


def handler(exc, context):
    """Give every API error one string `code`; bad input also lists its `fields`."""
    response = exception_handler(exc, context)
    if response is None:
        return None
    data = response.data if isinstance(response.data, dict) else {}
    code = data.get("code")
    if isinstance(code, list) and code:
        code = code[0]
    if code:
        response.data = {**data, "code": code}
    elif response.status_code == 400 and "detail" not in data:
        response.data = {"code": "invalid_fields", "fields": response.data}
    else:
        fallback = "invalid_input" if response.status_code == 400 else "error"
        response.data = {**data, "code": CODES.get(response.status_code, fallback)}
    return response
