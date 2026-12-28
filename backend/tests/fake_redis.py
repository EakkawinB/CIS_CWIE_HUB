"""Tiny in-memory Redis stand-in for offline tests.

Implements only the commands the rate limiter and OTP service use. No real
Redis, network or extra dependency is involved.
"""

import math
import time

from redis.exceptions import ConnectionError


class FakeRedis:
    def __init__(self, clock=None, fail=False):
        self.clock = clock or time.monotonic
        self.fail = fail
        self.data = {}

    def _check(self):
        if self.fail:
            raise ConnectionError("fake redis is down")

    def _purge(self, key):
        entry = self.data.get(key)
        if entry is None:
            return
        expires_at = entry[1]
        if expires_at is not None and expires_at <= self.clock():
            del self.data[key]

    async def set(self, key, value, ex=None, nx=False):
        self._check()
        self._purge(key)
        if nx and key in self.data:
            return None
        expires_at = self.clock() + ex if ex is not None else None
        self.data[key] = [int(value), expires_at]
        return True

    async def incr(self, key):
        self._check()
        self._purge(key)
        entry = self.data.setdefault(key, [0, None])
        entry[0] += 1
        return entry[0]

    async def ttl(self, key):
        self._check()
        self._purge(key)
        entry = self.data.get(key)
        if entry is None:
            return -2
        if entry[1] is None:
            return -1
        return max(0, math.ceil(entry[1] - self.clock()))

    async def expire(self, key, seconds):
        self._check()
        self._purge(key)
        if key not in self.data:
            return False
        self.data[key][1] = self.clock() + seconds
        return True

    async def get(self, key):
        self._check()
        self._purge(key)
        entry = self.data.get(key)
        return None if entry is None else str(entry[0])

    async def getdel(self, key):
        """Atomic GET+DEL, mirroring Redis >= 6.2."""
        self._check()
        self._purge(key)
        entry = self.data.pop(key, None)
        return None if entry is None else str(entry[0])

    async def eval(self, script, numkeys, *args):
        """Run the two small Lua scripts used by the app."""
        self._check()
        if (
            "rate-limit-fixed-window" in script
            or "otp-failure-counter" in script
        ):
            key = args[0]
            window = int(args[1])
            self._purge(key)
            entry = self.data.setdefault(key, [0, None])
            entry[0] += 1
            if entry[1] is None or entry[1] <= self.clock():
                entry[1] = self.clock() + window
            ttl = max(0, math.ceil(entry[1] - self.clock()))
            return [entry[0], ttl]

        # OTP compare-and-delete.
        key, expected = args[0], args[1]
        self._purge(key)
        entry = self.data.get(key)
        if entry is not None and str(entry[0]) == str(expected):
            del self.data[key]
            return 1
        return 0

    async def setex(self, key, seconds, value):
        self._check()
        self.data[key] = [value, self.clock() + seconds]
        return True

    async def delete(self, *keys):
        self._check()
        removed = 0
        for key in keys:
            self._purge(key)
            if self.data.pop(key, None) is not None:
                removed += 1
        return removed

    async def scan_iter(self, match=None):
        import fnmatch

        self._check()
        for key in list(self.data):
            self._purge(key)
            if key in self.data and (match is None or fnmatch.fnmatchcase(key, match)):
                yield key

    async def ping(self):
        self._check()
        return True

    async def aclose(self):
        return None
