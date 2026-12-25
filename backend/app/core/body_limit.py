"""Refuse an oversized request body before anything reads it.

FastAPI parses a multipart form to temporary files before a route's
dependencies run, so the sign-in check alone does not stop a huge upload.
"""

from starlette.responses import JSONResponse


class MaxBodySizeMiddleware:
    def __init__(self, app, max_bytes: int):
        self.app = app
        self.max_bytes = max_bytes

    async def __call__(self, scope, receive, send):
        if scope["type"] != "http":
            return await self.app(scope, receive, send)

        refusal = JSONResponse({"detail": "Request body too large"}, status_code=413)
        length = dict(scope["headers"]).get(b"content-length", b"")
        if length.isdigit() and int(length) > self.max_bytes:
            return await refusal(scope, receive, send)

        # A chunked body declares no length: count it as it arrives.
        received = 0
        too_big = False

        async def counted_receive():
            nonlocal received, too_big
            message = await receive()
            if message["type"] == "http.request":
                received += len(message.get("body", b""))
                if received > self.max_bytes:
                    too_big = True
                    return {"type": "http.disconnect"}
            return message

        async def guarded_send(message):
            if not too_big:
                await send(message)

        try:
            await self.app(scope, counted_receive, guarded_send)
        except Exception:
            if not too_big:
                raise
        if too_big:
            await refusal(scope, receive, send)
