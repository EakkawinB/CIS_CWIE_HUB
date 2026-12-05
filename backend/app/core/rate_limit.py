"""Small in-process sliding-window rate limiter.

This is good enough for a single-process deployment (``uvicorn`` with one
worker). It is NOT shared between processes or hosts; production should put a
reverse proxy / WAF or a shared store (Redis) in front of the API. Counters are
kept in memory only and reset when the process restarts.
"""

import math
import threading
import time
from collections import deque
from typing import Callable

WindowClock = Callable[[], float]


class SlidingWindowLimiter:
    """Allow at most ``limit`` events per key in a sliding time window."""

    def __init__(
        self,
        limit: int,
        window_seconds: int,
        clock: WindowClock = time.monotonic,
    ) -> None:
        self.limit = limit
        self.window_seconds = window_seconds
        self._clock = clock
        self._events: dict[str, deque[float]] = {}
        self._lock = threading.Lock()

    def retry_after(self, key: str) -> int | None:
        """Record one event and return the Retry-After seconds when limited.

        Returns ``None`` when the event is allowed. The returned value is at
        least 1 second so it can be used directly in a ``Retry-After`` header.
        """
        now = self._clock()
        cutoff = now - self.window_seconds
        with self._lock:
            events = self._events.setdefault(key, deque())
            while events and events[0] <= cutoff:
                events.popleft()
            if len(events) >= self.limit:
                wait = events[0] + self.window_seconds - now
                return max(1, math.ceil(wait))
            events.append(now)
            return None

    def reset(self) -> None:
        """Clear all counters (used by tests and after a config change)."""
        with self._lock:
            self._events.clear()
