import redis.asyncio as aioredis
from redis.backoff import ExponentialBackoff
from redis.retry import Retry

from app.config import settings


class RedisUnavailableError(RuntimeError):
    """Redis is not connected or a command failed."""


redis_client: aioredis.Redis = None


async def get_redis() -> aioredis.Redis:
    return redis_client


async def connect_redis():
    global redis_client
    redis_client = aioredis.from_url(
        settings.REDIS_URL,
        encoding="utf-8",
        decode_responses=True,
        socket_connect_timeout=settings.REDIS_CONNECT_TIMEOUT,
        socket_timeout=settings.REDIS_SOCKET_TIMEOUT,
        retry=Retry(
            ExponentialBackoff(base=settings.REDIS_RETRY_BACKOFF),
            retries=settings.REDIS_RETRY_ATTEMPTS,
        ),
    )
    try:
        await redis_client.ping()
        print("[redis] connected")
    except Exception as e:
        print("[redis] error:", e)


async def disconnect_redis():
    global redis_client
    if redis_client:
        await redis_client.aclose()
        print("Redis Disconnected")
