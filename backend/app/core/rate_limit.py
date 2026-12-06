"""Rate limiting helpers.

``SlidingWindowLimiter`` is an in-process sliding-window limiter. It is kept
for tests and for single-process fallback use; counters live in memory only
and are not shared between workers or hosts.

``RedisFixedWindowLimiter`` is the production path: counters live in Redis, so
every worker and host shares the same budget. It uses a fixed window
(``SET NX EX`` for the first hit, then ``INCR`` + ``TTL``) and returns the
remaining window as ``Retry-After`` seconds.

Both limiters fail closed when the shared store is unavailable: callers turn
``RateLimitBackendUnavailable`` into HTTP 503 because OTP storage uses the same
Redis instance, so a Redis outage already means authentication cannot work.
"""

import math
import threading
import time
from collections import deque
from typing import Callable

from redis.exceptions import RedisError

from app.core.redis import get_redis


WindowClock = Callable[[], float]


class RateLimitBackendUnavailable(RuntimeError):
    """The shared counter store (Redis) is not connected or unreachable."""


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


class RedisFixedWindowLimiter:
    """Fixed-window limiter whose counters are shared through Redis.

    A window starts with ``SET key 1 EX window NX``. Later hits use ``INCR``
    and read ``TTL`` for ``Retry-After``. The first hit is atomic; the expiry
    repair below only runs when a key somehow lost its TTL, so concurrent
    requests cannot extend an existing window.
    """

    def __init__(self, limit: int, window_seconds: int, prefix: str) -> None:
        self.limit = limit
        self.window_seconds = window_seconds
        self.prefix = prefix

    def _key(self, key: str) -> str:
        return f"ratelimit:{self.prefix}:{key}"

    async def retry_after(self, key: str, client=None) -> int | None:
        """Record one event and return Retry-After seconds when limited.

        ``client`` is injectable for tests; production callers omit it and the
        shared Redis client from ``app.core.redis`` is used.
        """
        redis = client if client is not None else await get_redis()
        if redis is None:
            raise RateLimitBackendUnavailable("redis is not connected")

        redis_key = self._key(key)
        try:
            created = await redis.set(
                redis_key, 1, ex=self.window_seconds, nx=True
            )
            if created:
                return None

            count = await redis.incr(redis_key)
            ttl = await redis.ttl(redis_key)
            if ttl is None or ttl < 0:
                # The key exists without an expiry (e.g. the process died
                # between SET and EXPIRE in an older version). Repair it.
                await redis.expire(redis_key, self.window_seconds)
                ttl = self.window_seconds
        except (RedisError, OSError) as exc:
            raise RateLimitBackendUnavailable(str(exc)) from exc

        if count > self.limit:
            return max(1, int(ttl))
        return None
