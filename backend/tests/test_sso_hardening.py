"""Module 2d (second part): KMUTNB SSO with PKCE S256, single-use state, nonce,
id_token verification (RS256 via JWKS) and matching by person key / student
code (CLAUDE.md R11, R23 point 8). Offline: all provider calls are mocked.
"""

import json
import time
import unittest
from urllib.parse import parse_qs, urlparse

from cryptography.hazmat.primitives import serialization
from cryptography.hazmat.primitives.asymmetric import rsa
from jose import jwk

from app.models.student import Student
from app.models.user_role import UserRole
from app.services import sso_service as sso
from tests.session_helpers import *  # noqa: F401,F403
from tests.session_helpers import Base2b, run  # noqa: F401
from app.routers import sso as sso_router  # noqa: E402,F811

ISSUER = "https://sso.kmutnb.ac.th"
CLIENT_ID = "client-123"


def make_key(kid="k1"):
    private = rsa.generate_private_key(public_exponent=65537, key_size=2048)
    private_pem = private.private_bytes(
        serialization.Encoding.PEM,
        serialization.PrivateFormat.PKCS8,
        serialization.NoEncryption(),
    ).decode()
    public_pem = private.public_key().public_bytes(
        serialization.Encoding.PEM,
        serialization.PublicFormat.SubjectPublicKeyInfo,
    ).decode()
    public_jwk = jwk.construct(public_pem, "RS256").to_dict()
    public_jwk.update({"kid": kid, "use": "sig", "alg": "RS256"})
    return private_pem, public_pem, public_jwk


KEY, PUBLIC_PEM, PUBLIC_JWK = make_key()
OTHER_KEY, _, _ = make_key("k1")


def id_token(nonce="n-1", key=KEY, kid="k1", alg="RS256", **override):
    now = int(time.time())
    claims = {
        "iss": ISSUER, "aud": CLIENT_ID, "sub": "somchai",
        "iat": now, "exp": now + 600, "nonce": nonce,
    }
    claims.update(override)
    claims = {k: v for k, v in claims.items() if v is not None}
    return jwt.encode(claims, key, algorithm=alg, headers={"kid": kid})


class SsoServiceBase(unittest.TestCase):
    def setUp(self):
        sso._jwks_cache.update(keys=None, fetched_at=0.0)
        for name, value in (
            ("KMUTNB_SSO_CLIENT_ID", CLIENT_ID),
            ("KMUTNB_SSO_CLIENT_SECRET", "secret"),
            ("KMUTNB_SSO_REDIRECT_URI", "http://localhost:8000/auth/sso/callback"),
            ("KMUTNB_SSO_BASE_URL", ISSUER),
        ):
            p = patch.object(settings, name, value)
            p.start()
            self.addCleanup(p.stop)
        self.fetches = []

        def fake_get(url, headers):
            self.fetches.append(url)
            return {"keys": [PUBLIC_JWK]}

        p = patch.object(sso, "_get_json", side_effect=fake_get)
        p.start()
        self.addCleanup(p.stop)


class PkceAndUrlTests(SsoServiceBase):
    def test_s256_challenge_matches_the_rfc_7636_vector(self):
        self.assertEqual(
            sso.pkce_challenge("dBjftJeZ4CVP-mB92K27uhbUJU1p1r_wW1gFWFOEjXk"),
            "E9Melhoa2OwvFrEMTJguCHaoeK1t8URWbuGJSstw-cM",
        )

    def test_verifier_is_long_random_and_url_safe(self):
        a, b = sso.new_code_verifier(), sso.new_code_verifier()
        self.assertNotEqual(a, b)
        self.assertGreaterEqual(len(a), 43)
        self.assertRegex(a, r"^[A-Za-z0-9_-]+$")

    def test_authorization_url_carries_pkce_nonce_and_state(self):
        url = sso.authorization_url("state-1", "nonce-1", sso.pkce_challenge("v" * 50))
        query = parse_qs(urlparse(url).query)
        self.assertEqual(query["state"], ["state-1"])
        self.assertEqual(query["nonce"], ["nonce-1"])
        self.assertEqual(query["code_challenge_method"], ["S256"])
        self.assertEqual(query["code_challenge"], [sso.pkce_challenge("v" * 50)])
        self.assertEqual(query["response_type"], ["code"])

    def test_scopes_follow_r11_and_never_include_pid(self):
        url = sso.authorization_url("s", "n", "c")
        scopes = parse_qs(urlparse(url).query)["scope"][0].split()
        for needed in ("openid", "profile", "email", "person_key", "student_info", "personnel_info"):
            self.assertIn(needed, scopes)
        self.assertNotIn("pid", scopes)
        with patch.object(settings, "KMUTNB_SSO_SCOPES", "openid profile pid email"):
            scopes = parse_qs(urlparse(sso.authorization_url("s", "n", "c")).query)["scope"][0].split()
        self.assertNotIn("pid", scopes)

    def test_the_code_verifier_goes_to_the_token_endpoint(self):
        sent = {}

        def fake_post(url, data, headers):
            sent.update(data)
            return {"access_token": "a", "id_token": "i"}

        with patch.object(sso, "_post_form", side_effect=fake_post):
            sso.exchange_code_for_token("the-code", "the-verifier")
        self.assertEqual(sent["code_verifier"], "the-verifier")
        self.assertEqual(sent["code"], "the-code")


class IdTokenTests(SsoServiceBase):
    def test_a_good_token_is_accepted(self):
        claims = sso.verify_id_token(id_token(), "n-1")
        self.assertEqual(claims["sub"], "somchai")

    def test_wrong_nonce_is_rejected(self):
        with self.assertRaises(sso.SSOError):
            sso.verify_id_token(id_token(nonce="other"), "n-1")

    def test_missing_nonce_claim_is_rejected(self):
        with self.assertRaises(sso.SSOError):
            sso.verify_id_token(id_token(nonce=None), "n-1")

    def test_wrong_audience_is_rejected(self):
        with self.assertRaises(sso.SSOError):
            sso.verify_id_token(id_token(aud="someone-else"), "n-1")

    def test_wrong_issuer_is_rejected(self):
        with self.assertRaises(sso.SSOError):
            sso.verify_id_token(id_token(iss="https://evil.example"), "n-1")

    def test_expired_token_is_rejected(self):
        with self.assertRaises(sso.SSOError):
            sso.verify_id_token(id_token(exp=int(time.time()) - 30), "n-1")

    def test_token_signed_by_another_key_is_rejected(self):
        with self.assertRaises(sso.SSOError):
            sso.verify_id_token(id_token(key=OTHER_KEY), "n-1")

    def test_hs256_with_the_public_key_as_secret_is_rejected(self):
        # python-jose refuses to sign this, so build it by hand (the classic
        # algorithm-confusion attack: HMAC keyed with the public key).
        import base64, hashlib, hmac

        def b64(data):
            return base64.urlsafe_b64encode(data).rstrip(b"=").decode()

        head = b64(json.dumps({"alg": "HS256", "typ": "JWT", "kid": "k1"}).encode())
        body = b64(json.dumps({"iss": ISSUER, "aud": CLIENT_ID, "sub": "x",
                               "exp": int(time.time()) + 600, "nonce": "n-1"}).encode())
        mac = hmac.new(PUBLIC_PEM.encode(), f"{head}.{body}".encode(), hashlib.sha256).digest()
        forged = f"{head}.{body}.{b64(mac)}"
        with self.assertRaises(sso.SSOError):
            sso.verify_id_token(forged, "n-1")

    def test_garbage_is_rejected(self):
        with self.assertRaises(sso.SSOError):
            sso.verify_id_token("not-a-jwt", "n-1")

    def test_the_key_set_is_cached_and_refetched_once_for_an_unknown_kid(self):
        sso.verify_id_token(id_token(), "n-1")
        sso.verify_id_token(id_token(), "n-1")
        self.assertEqual(len(self.fetches), 1)
        with self.assertRaises(sso.SSOError):
            sso.verify_id_token(id_token(kid="rotated"), "n-1")
        self.assertEqual(len(self.fetches), 2)
        self.assertTrue(self.fetches[0].endswith("/.well-known/jwks.json"))


class ClaimReaderTests(unittest.TestCase):
    def test_person_key_from_oidc_and_oauth_shapes(self):
        self.assertEqual(sso.person_key({"kmutnb_person_key": " 123 "}), "123")
        self.assertEqual(sso.person_key({"profile": {"person_key": "456"}}), "456")
        self.assertEqual(sso.person_key({"personnel_info": {"person_key": "789"}}), "789")
        self.assertIsNone(sso.person_key({}))

    def test_student_code_uses_stu_code(self):
        self.assertEqual(sso.student_code({"kmutnb_student_info": {"stu_code": "6901000000001"}}), "6901000000001")
        self.assertEqual(sso.student_code({"student_info": {"stu_code": "6901000000002"}}), "6901000000002")

    def test_null_student_or_personnel_info_is_handled(self):
        info = {"kmutnb_student_info": None, "kmutnb_personnel_info": None, "preferred_username": "somchai"}
        self.assertIsNone(sso.student_code(info))
        self.assertIsNone(sso.person_key(info))
        self.assertEqual(sso.icit_username(info), "somchai")

    def test_username_from_either_shape(self):
        self.assertEqual(sso.icit_username({"profile": {"username": "abc"}}), "abc")
        self.assertEqual(sso.icit_username({"username": "def"}), "def")


STUDENT_EMAIL = "s1@email.kmutnb.ac.th"


class CallbackBase(Base2b):
    def setUp(self):
        super().setUp()
        self.sso_state = {}
        for name, value in (
            ("KMUTNB_SSO_CLIENT_ID", CLIENT_ID),
            ("KMUTNB_SSO_CLIENT_SECRET", "secret"),
            ("KMUTNB_SSO_REDIRECT_URI", "http://localhost:8000/auth/sso/callback"),
            ("KMUTNB_SSO_BASE_URL", ISSUER),
            ("FRONTEND_URL", "http://localhost:3000"),
        ):
            p = patch.object(settings, name, value)
            p.start()
            self.addCleanup(p.stop)
        p = patch.object(sso_router, "get_redis", new=AsyncMock(return_value=self.redis))
        p.start()
        self.addCleanup(p.stop)
        sso._jwks_cache.update(keys=None, fetched_at=0.0)
        p = patch.object(sso, "_get_json", side_effect=lambda url, headers: {"keys": [PUBLIC_JWK]})
        p.start()
        self.addCleanup(p.stop)
        self.app.include_router(sso_router.router)
        self.client = TestClient(self.app, base_url="https://testserver", follow_redirects=False)
        p = patch.object(auth_router, "_profile_for_role", side_effect=lambda db, role, user: SimpleNamespace(
            id=1, student_id="6500000001", mentor_id="mentor-1"))
        p.start()
        self.addCleanup(p.stop)

    def start(self):
        res = self.client.get("/auth/sso/authorize")
        self.assertEqual(res.status_code, 200, res.text)
        query = parse_qs(urlparse(res.json()["authorization_url"]).query)
        return query["state"][0], query["nonce"][0], query["code_challenge"][0]

    def finish(self, state, nonce, user_info, token_response=None, code="the-code"):
        token_response = token_response if token_response is not None else {
            "access_token": "sso-access", "id_token": id_token(nonce=nonce, sub=user_info.get("preferred_username", "somchai")),
        }
        captured = {}

        def fake_exchange(c, verifier):
            captured["verifier"] = verifier
            return token_response

        with (
            patch.object(sso, "exchange_code_for_token", side_effect=fake_exchange),
            patch.object(sso, "fetch_user_info", return_value=user_info),
        ):
            res = self.client.get("/auth/sso/callback", params={"code": code, "state": state})
        return res, captured

    @staticmethod
    def error_of(res):
        fragment = res.headers["location"].split("#", 1)[1]
        return parse_qs(fragment).get("error", [None])[0]


from types import SimpleNamespace  # noqa: E402


class AuthorizeTests(CallbackBase):
    def test_authorize_stores_the_verifier_and_nonce_for_the_state(self):
        state, nonce, challenge = self.start()
        stored = json.loads(run(self.redis.get(f"sso:state:{state}")))
        self.assertEqual(sso.pkce_challenge(stored["verifier"]), challenge)
        self.assertEqual(stored["nonce"], nonce)
        self.assertEqual(run(self.redis.ttl(f"sso:state:{state}")), 600)

    def test_every_authorize_call_gets_a_fresh_state(self):
        self.assertNotEqual(self.start()[0], self.start()[0])

    def test_authorize_is_503_when_redis_is_down(self):
        self.redis.fail = True
        self.assertEqual(self.client.get("/auth/sso/authorize").status_code, 503)


class CallbackFlowTests(CallbackBase):
    def info(self, **extra):
        base = {"preferred_username": "somchai", "email": STUDENT_EMAIL, "sub": "somchai"}
        base.update(extra)
        return base

    def test_a_valid_login_creates_a_session_and_binds_the_person_key(self):
        state, nonce, _ = self.start()
        res, captured = self.finish(state, nonce, self.info(kmutnb_person_key="PK-1"))
        self.assertEqual(res.status_code, 302)
        self.assertIsNone(self.error_of(res), res.headers["location"])
        self.assertIn(settings.SESSION_COOKIE_NAME + "=", " ".join(res.headers.get_list("set-cookie")))
        stored_verifier = captured["verifier"]
        self.assertGreaterEqual(len(stored_verifier), 43)
        db = self.Session()
        self.assertEqual(db.query(User).filter(User.user_id == USER_ID).one().sso_person_key, "PK-1")
        db.close()

    def state_cookie(self, res):
        return next(c for c in res.headers.get_list("set-cookie") if c.startswith("cwie_sso_state="))

    def assert_refused_without_exchanging(self, state, nonce):
        res, captured = self.finish(state, nonce, self.info())
        self.assertEqual(self.error_of(res), "invalid_state")
        self.assertEqual(captured, {})
        self.assertNotIn(settings.SESSION_COOKIE_NAME + "=", " ".join(res.headers.get_list("set-cookie")))

    def test_the_state_cookie_reaches_an_api_on_another_site(self):
        with patch.object(settings, "COOKIE_SAMESITE", "none"):
            res = self.client.get("/auth/sso/authorize")
        self.assertIn("samesite=none", self.state_cookie(res).lower())

    def test_authorize_binds_the_flow_to_this_browser(self):
        with patch.object(settings, "COOKIE_SAMESITE", "strict"):
            res = self.client.get("/auth/sso/authorize")
        cookie = self.state_cookie(res).lower()
        # Lax whatever the session cookies use: the provider's redirect back is cross-site.
        for part in ("httponly", "secure", "samesite=lax", "path=/auth/sso", "max-age=600"):
            self.assertIn(part, cookie)

    def test_a_callback_opened_in_another_browser_is_refused(self):
        state, nonce, _ = self.start()
        self.client.cookies.clear()
        self.assert_refused_without_exchanging(state, nonce)

    def test_a_callback_from_another_flow_is_refused(self):
        state, nonce, _ = self.start()
        self.start()  # this browser now holds the cookie of its own flow
        self.assert_refused_without_exchanging(state, nonce)

    def test_the_browser_cookie_is_cleared_when_the_flow_ends(self):
        state, nonce, _ = self.start()
        done, _ = self.finish(state, nonce, self.info())
        self.assertIn("max-age=0", self.state_cookie(done).lower())
        state, nonce, _ = self.start()
        failed, _ = self.finish(state, nonce, self.info(), token_response={"access_token": "a"})
        self.assertIn("max-age=0", self.state_cookie(failed).lower())

    def test_the_state_works_only_once(self):
        state, nonce, _ = self.start()
        first, _ = self.finish(state, nonce, self.info())
        self.assertIsNone(self.error_of(first))
        second, _ = self.finish(state, nonce, self.info())
        self.assertEqual(self.error_of(second), "invalid_state")

    def test_an_unknown_state_is_refused(self):
        _, nonce, _ = self.start()
        res, _ = self.finish("made-up", nonce, self.info())
        self.assertEqual(self.error_of(res), "invalid_state")

    def test_a_missing_id_token_is_refused(self):
        state, nonce, _ = self.start()
        res, _ = self.finish(state, nonce, self.info(), token_response={"access_token": "a"})
        self.assertEqual(self.error_of(res), "invalid_response")

    def test_a_missing_id_token_is_allowed_only_when_the_flag_is_off(self):
        state, nonce, _ = self.start()
        with patch.object(settings, "SSO_REQUIRE_ID_TOKEN", False):
            res, _ = self.finish(state, nonce, self.info(), token_response={"access_token": "a"})
        self.assertIsNone(self.error_of(res), res.headers["location"])

    def test_a_forged_id_token_is_refused(self):
        state, nonce, _ = self.start()
        bad = {"access_token": "a", "id_token": id_token(nonce=nonce, key=OTHER_KEY)}
        res, _ = self.finish(state, nonce, self.info(), token_response=bad)
        self.assertEqual(self.error_of(res), "invalid_response")

    def test_an_id_token_with_the_wrong_nonce_is_refused(self):
        state, nonce, _ = self.start()
        bad = {"access_token": "a", "id_token": id_token(nonce="not-ours")}
        res, _ = self.finish(state, nonce, self.info(), token_response=bad)
        self.assertEqual(self.error_of(res), "invalid_response")

    def test_an_id_token_for_another_person_than_the_userinfo_is_refused(self):
        state, nonce, _ = self.start()
        mixed = {"access_token": "a", "id_token": id_token(nonce=nonce, sub="someone-else")}
        res, _ = self.finish(state, nonce, self.info(), token_response=mixed)
        self.assertEqual(self.error_of(res), "invalid_response")

    def test_provider_failure_is_reported_as_unavailable(self):
        state, nonce, _ = self.start()
        with patch.object(sso, "exchange_code_for_token", side_effect=sso.SSOError("down")):
            res = self.client.get("/auth/sso/callback", params={"code": "c", "state": state})
        self.assertEqual(self.error_of(res), "sso_unavailable")

    def test_redis_down_at_the_callback_is_reported_as_unavailable(self):
        state, nonce, _ = self.start()
        self.redis.fail = True
        res, _ = self.finish(state, nonce, self.info())
        self.assertEqual(self.error_of(res), "sso_unavailable")


class MatchingTests(CallbackBase):
    def login(self, **info):
        state, nonce, _ = self.start()
        user_info = {"preferred_username": "nobody", "sub": "nobody"}
        user_info.update(info)
        res, _ = self.finish(state, nonce, user_info)
        return res

    def set_key(self, user_id, key):
        db = self.Session()
        db.query(User).filter(User.user_id == user_id).update({"sso_person_key": key})
        db.commit()
        db.close()

    def test_a_known_person_key_matches_without_looking_at_the_email(self):
        self.set_key(USER_ID, "PK-9")
        res = self.login(kmutnb_person_key="PK-9", email="other@gmail.com")
        self.assertIsNone(self.error_of(res), res.headers["location"])

    def test_a_student_is_matched_by_student_code(self):
        db = self.Session()
        db.add(Student(student_id="6901000000001", user_id=USER_ID, email=STUDENT_EMAIL,
                       first_name="A", last_name="B", is_active=True,
                       academic_year_id=uuid4()))
        db.commit()
        db.close()
        res = self.login(kmutnb_student_info={"stu_code": "6901000000001"}, kmutnb_person_key="PK-S")
        self.assertIsNone(self.error_of(res), res.headers["location"])
        db = self.Session()
        self.assertEqual(db.query(User).filter(User.user_id == USER_ID).one().sso_person_key, "PK-S")
        db.close()

    def test_a_personnel_account_is_matched_by_username_on_a_university_domain(self):
        res = self.login(preferred_username="admin", sub="admin")
        self.assertIsNone(self.error_of(res), res.headers["location"])

    def test_null_student_info_is_not_an_error(self):
        res = self.login(kmutnb_student_info=None, kmutnb_personnel_info=None,
                         preferred_username="admin", sub="admin")
        self.assertIsNone(self.error_of(res), res.headers["location"])

    def test_nobody_matches_gives_the_generic_no_account_error(self):
        self.assertEqual(self.error_of(self.login()), "no_account")

    def test_an_account_bound_to_another_person_key_is_refused(self):
        self.set_key(USER_ID, "PK-OLD")
        res = self.login(preferred_username="s1", sub="s1", kmutnb_person_key="PK-NEW")
        self.assertEqual(self.error_of(res), "no_account")

    def test_a_person_key_already_used_by_another_account_does_not_bind(self):
        self.set_key(OTHER_ID, "PK-DUP")
        res = self.login(preferred_username="s1", sub="s1", kmutnb_person_key="PK-DUP")
        # PK-DUP belongs to s2: it matches that account, never s1.
        db = self.Session()
        owner = db.query(User).filter(User.sso_person_key == "PK-DUP").one()
        db.close()
        self.assertEqual(owner.user_id, OTHER_ID)

    def test_a_mentor_cannot_sign_in_with_sso(self):
        # R11: mentors are external and use e-mail OTP only, even if a mentor
        # happens to have a university address and an ICIT account.
        db = self.Session()
        mentor_id = uuid4()
        db.add_all([
            User(user_id=mentor_id, email="mentor@email.kmutnb.ac.th", role="mentor",
                 is_active=True, status="active"),
            UserRole(user_id=mentor_id, role="mentor"),
        ])
        db.commit()
        db.close()
        res = self.login(preferred_username="mentor", sub="mentor")
        self.assertEqual(self.error_of(res), "no_account")
        self.assertNotIn(settings.SESSION_COOKIE_NAME, " ".join(res.headers.get_list("set-cookie")))

    def test_a_disabled_account_cannot_sign_in(self):
        db = self.Session()
        db.query(User).filter(User.user_id == USER_ID).update({"is_active": False})
        db.commit()
        db.close()
        self.assertEqual(self.error_of(self.login(preferred_username="s1", sub="s1")), "no_account")


if __name__ == "__main__":
    unittest.main()
