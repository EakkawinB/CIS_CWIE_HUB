"""Rate limiting helpers.

``SlidingWindowLimiter`` is an in-process sliding-window limiter. It is kept
for tests and for single-process fallback use; counters live in memory only
and are not shared between workers or hosts.

``RedisFixedWindowLimiter`` is the production path: counters live in Redis, so
every worker and host shares the same budget. A single Lua script performs
``INCR`` + ``TTL`` + ``EXPIRE`` atomically, so concurrent workers cannot race
the counter or its expiry. It returns the remaining window as ``Retry-After``
seconds.

Both limiters fail closed when the shared store is unavailable: callers turn
``RateLimitBackendUnavailable`` into HTTP 503 because OTP storage uses the same
Redis instance, so a Redis outage already means authentication cannot work.
"""

import math
import threading
import time
from collections import deque
from dataclasses import dataclass
from typing import Callable

from redis.exceptions import RedisError

from app.core.redis import get_redis


WindowClock = Callable[[], float]

# Atomic fixed-window counter: increment, read the remaining TTL, and repair a
# missing expiry in one Redis script. The marker is also used by the test fake.
_FIXED_WINDOW_SCRIPT = """
-- rate-limit-fixed-window
local current = redis.call('INCR', KEYS[1])
local ttl = redis.call('TTL', KEYS[1])
if ttl < 0 then
    redis.call('EXPIRE', KEYS[1], ARGV[1])
    ttl = tonumber(ARGV[1])
end
return {current, ttl}
"""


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

    One Lua script increments the counter, reads its TTL, and sets the expiry
    when the key is new or lost its TTL. The whole check-and-increment is
    atomic, so concurrent workers cannot overshoot the limit or extend the
    window.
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
            count, ttl = await redis.eval(
                _FIXED_WINDOW_SCRIPT,
                1,
                redis_key,
                self.window_seconds,
            )
        except (RedisError, OSError) as exc:
            raise RateLimitBackendUnavailable(str(exc)) from exc

        if ttl is None or int(ttl) < 0:
            # Defensive: the Lua script already repairs a missing TTL.
            ttl = self.window_seconds
        if int(count) > self.limit:
            return max(1, int(ttl))
        return None


@dataclass(frozen=True)
class LimitDecision:
    """Outcome of one ``RedisBurstLockLimiter.hit``."""

    allowed: bool
    remaining: int
    retry_after: int | None = None


class RedisBurstLockLimiter:
    """``limit`` events per ``window_seconds``; the next one locks the key.

    Unlike a fixed window, the lock lasts ``lock_seconds`` counted from the
    event that tripped it, and events during the lock are not counted. Both
    keys live in Redis so every worker shares the same budget.
    """

    def __init__(
        self,
        limit: int,
        window_seconds: int,
        lock_seconds: int,
        prefix: str,
    ) -> None:
        self.limit = limit
        self.window_seconds = window_seconds
        self.lock_seconds = lock_seconds
        self.prefix = prefix

    def _count_key(self, key: str) -> str:
        return f"ratelimit:{self.prefix}:{key}"

    def _lock_key(self, key: str) -> str:
        return f"ratelimit:{self.prefix}:lock:{key}"

    async def hit(self, key: str, client=None) -> LimitDecision:
        redis = client if client is not None else await get_redis()
        if redis is None:
            raise RateLimitBackendUnavailable("redis is not connected")

        try:
            lock_key = self._lock_key(key)
            lock_ttl = await redis.ttl(lock_key)
            if lock_ttl == -1:
                # A lock that lost its expiry would never end: repair it.
                await redis.expire(lock_key, self.lock_seconds)
                lock_ttl = self.lock_seconds
            if lock_ttl is not None and lock_ttl >= 0:
                return LimitDecision(False, 0, max(1, int(lock_ttl)))

            count, _ttl = await redis.eval(
                _FIXED_WINDOW_SCRIPT,
                1,
                self._count_key(key),
                self.window_seconds,
            )
            if int(count) > self.limit:
                await redis.set(lock_key, 1, ex=self.lock_seconds)
                await redis.delete(self._count_key(key))
                return LimitDecision(False, 0, self.lock_seconds)
            return LimitDecision(True, self.limit - int(count), None)
        except (RedisError, OSError) as exc:
            raise RateLimitBackendUnavailable(str(exc)) from exc
