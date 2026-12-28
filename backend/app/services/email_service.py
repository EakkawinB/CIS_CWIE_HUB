"""
Email service for sending OTP codes.

``EMAIL_TRANSPORT`` selects the delivery path:
  * ``resend`` (default) - production Resend HTTP API
  * ``smtp`` - local SMTP server such as Mailpit (development/tests)
"""

import asyncio
import html
import logging
import socket
import smtplib
from email.message import EmailMessage
from typing import Optional

from app.config import settings

logger = logging.getLogger(__name__)


def _minutes(seconds: int) -> int:
    """Whole minutes for e-mail text, never less than 1."""
    return max(1, -(-int(seconds) // 60))


class EmailService:
    """บริการส่ง email ผ่าน Resend API"""
   
    def __init__(self):
        self.api_key = settings.RESEND_API_KEY
        self.sender_email = settings.RESEND_FROM_EMAIL

    def _create_otp_email(self, recipient_email: str, otp: str, role: str) -> tuple[str, str, str]:
        """
        สร้าง email subject, HTML body และ plain text body สำหรับ OTP
        
        Args:
            recipient_email: อีเมลของผู้รับ
            otp: รหัส OTP
            role: บทบาทของผู้ใช้ (student, teacher, staff)
        
        Returns:
            tuple: (subject, html_body, text_body)
        """
        role_display = {
            "student": "นักศึกษา",
            "teacher": "อาจารย์",
            "staff": "เจ้าหน้าที่",
        }.get(role, role)
        
        subject = "🔐 รหัส OTP ของคุณ - CIS CWIE Hub"
        
        html_body = f"""
        <html dir="ltr">
            <head>
                <meta charset="UTF-8">
                <style>
                    body {{
                        font-family: ''Segoe UI'', Arial, sans-serif;
                        background-color: #f5f5f5;
                        margin: 0;
                        padding: 20px;
                    }}
                    .container {{
                        max-width: 600px;
                        margin: 0 auto;
                        background-color: white;
                        border-radius: 8px;
                        padding: 30px;
                        box-shadow: 0 2px 8px rgba(0,0,0,0.1);
                    }}
                    .header {{
                        text-align: center;
                        border-bottom: 2px solid #007bff;
                        padding-bottom: 20px;
                        margin-bottom: 20px;
                    }}
                    .header h1 {{
                        color: #007bff;
                        margin: 0;
                        font-size: 24px;
                    }}
                    .content {{
                        text-align: left;
                        line-height: 1.6;
                        color: #333;
                    }}
                    .content p {{
                        margin: 10px 0;
                    }}
                    .otp-box {{
                        background-color: #f8f9fa;
                        border: 2px solid #007bff;
                        border-radius: 8px;
                        padding: 20px;
                        margin: 20px 0;
                        text-align: center;
                    }}
                    .otp-code {{
                        font-size: 36px;
                        font-weight: bold;
                        color: #007bff;
                        letter-spacing: 4px;
                        font-family: ''Courier New'', monospace;
                    }}
                    .otp-label {{
                        font-size: 12px;
                        color: #666;
                        margin-top: 10px;
                    }}
                    .warning {{
                        background-color: #fff3cd;
                        border: 1px solid #ffc107;
                        border-radius: 4px;
                        padding: 12px;
                        margin: 20px 0;
                        text-align: left;
                        font-size: 12px;
                        color: #856404;
                    }}
                    .footer {{
                        text-align: center;
                        border-top: 1px solid #e0e0e0;
                        margin-top: 20px;
                        padding-top: 20px;
                        font-size: 12px;
                        color: #999;
                    }}
                    .role-badge {{
                        display: inline-block;
                        background-color: #e7f3ff;
                        color: #0066cc;
                        padding: 4px 12px;
                        border-radius: 20px;
                        font-size: 12px;
                        margin-top: 10px;
                    }}
                </style>
            </head>
            <body>
                <div class="container">
                    <div class="header">
                        <h1>📧 CIS CWIE Hub</h1>
                    </div>

                    <div class="content">
                        <p>สวัสดี,</p>

                        <p>คุณได้ขอรหัส OTP สำหรับการเข้าสู่ระบบ CIS CWIE Hub</p>

                        <div class="otp-box">
                            <div class="otp-code">{otp}</div>
                            <div class="otp-label">รหัส OTP จะหมดอายุภายใน {_minutes(settings.OTP_TTL_SECONDS)} นาที</div>
                        </div>

                        <p>
                            บัญชี: <strong>{recipient_email}</strong>
                            <div class="role-badge">{role_display}</div>
                        </p>

                        <div class="warning">
                            ⚠️ <strong>คำเตือน:</strong> อย่าแชร์รหัส OTP นี้กับใคร
                        </div>

                        <p>หากคุณไม่ได้ขอรหัส OTP นี้ กรุณาเพิกเฉยต่ออีเมลนี้</p>
                    </div>

                    <div class="footer">
                        <p>© 2026 CIS CWIE Hub. สงวนสิทธิ์ทั้งหมด</p>
                        <p>อีเมลนี้ถูกส่งโดยอัตโนมัติจากระบบ CIS CWIE Hub</p>
                    </div>
                </div>
            </body>
        </html>
        """

        text_body = f"""
สวัสดี,

คุณได้ขอรหัส OTP สำหรับการเข้าสู่ระบบ CIS CWIE Hub

รหัส OTP ของคุณ: {otp}

รหัส OTP จะหมดอายุภายใน {_minutes(settings.OTP_TTL_SECONDS)} นาที

บัญชี: {recipient_email}
บทบาท: {role}

⚠️ คำเตือน: อย่าแชร์รหัส OTP นี้กับใคร

หากคุณไม่ได้ขอรหัส OTP นี้ กรุณาเพิกเฉยต่ออีเมลนี้

© 2026 CIS CWIE Hub. สงวนสิทธิ์ทั้งหมด
"""

        return subject, html_body, text_body

    def _create_lockout_email(
        self, recipient_email: str, role: str
    ) -> tuple[str, str, str]:
        """Build the security notice sent when OTP verification is locked."""
        subject = (
            "แจ้งเตือนความปลอดภัย: บัญชีของคุณถูกล็อกชั่วคราว "
            "- CIS CWIE Hub"
        )
        safe_email = html.escape(recipient_email)

        html_body = f"""
        <html dir="ltr">
            <head>
                <meta charset="UTF-8">
                <style>
                    body {{
                        font-family: 'Segoe UI', Arial, sans-serif;
                        background-color: #f5f5f5;
                        margin: 0;
                        padding: 20px;
                    }}
                    .container {{
                        max-width: 600px;
                        margin: 0 auto;
                        background-color: white;
                        border-radius: 8px;
                        padding: 30px;
                        box-shadow: 0 2px 8px rgba(0,0,0,0.1);
                    }}
                    .header {{
                        text-align: center;
                        border-bottom: 2px solid #dc3545;
                        padding-bottom: 20px;
                        margin-bottom: 20px;
                    }}
                    .header h1 {{
                        color: #dc3545;
                        margin: 0;
                        font-size: 24px;
                    }}
                    .content {{
                        text-align: left;
                        line-height: 1.6;
                        color: #333;
                    }}
                    .warning {{
                        background-color: #f8d7da;
                        border: 1px solid #dc3545;
                        border-radius: 4px;
                        padding: 12px;
                        margin: 20px 0;
                        font-size: 14px;
                        color: #721c24;
                    }}
                    .footer {{
                        text-align: center;
                        border-top: 1px solid #e0e0e0;
                        margin-top: 20px;
                        padding-top: 20px;
                        font-size: 12px;
                        color: #999;
                    }}
                </style>
            </head>
            <body>
                <div class="container">
                    <div class="header">
                        <h1>🔒 แจ้งเตือนความปลอดภัย</h1>
                    </div>
                    <div class="content">
                        <p>สวัสดี,</p>
                        <p>
                            ระบบตรวจพบการป้อนรหัส OTP ผิด {settings.OTP_FAIL_LIMIT} ครั้งติดต่อกัน
                            สำหรับบัญชี <strong>{safe_email}</strong>
                        </p>
                        <div class="warning">
                            เพื่อความปลอดภัย บัญชีนี้ถูกล็อกชั่วคราว {_minutes(settings.OTP_LOCK_SECONDS)} นาที
                        </div>
                        <p>
                            หากคุณเป็นเจ้าของบัญชี กรุณารอ {_minutes(settings.OTP_LOCK_SECONDS)} นาที
                            แล้วลองเข้าสู่ระบบใหม่
                        </p>
                        <p>
                            หากคุณไม่ได้เป็นผู้พยายามเข้าสู่ระบบ
                            กรุณาติดต่อเจ้าหน้าที่ทันที
                        </p>
                    </div>
                    <div class="footer">
                        <p>© 2026 CIS CWIE Hub. สงวนสิทธิ์ทั้งหมด</p>
                        <p>อีเมลนี้ถูกส่งโดยอัตโนมัติจากระบบ CIS CWIE Hub</p>
                    </div>
                </div>
            </body>
        </html>
        """

        text_body = f"""
สวัสดี,

ระบบตรวจพบการป้อนรหัส OTP ผิด {settings.OTP_FAIL_LIMIT} ครั้งติดต่อกันสำหรับบัญชีนี้
เพื่อความปลอดภัย บัญชีนี้ถูกล็อกชั่วคราว {_minutes(settings.OTP_LOCK_SECONDS)} นาที

บัญชี: {recipient_email}

หากคุณเป็นเจ้าของบัญชี กรุณารอ {_minutes(settings.OTP_LOCK_SECONDS)} นาทีแล้วลองเข้าสู่ระบบใหม่
หากคุณไม่ได้เป็นผู้พยายามเข้าสู่ระบบ กรุณาติดต่อเจ้าหน้าที่ทันที

© 2026 CIS CWIE Hub. สงวนสิทธิ์ทั้งหมด
"""

        return subject, html_body, text_body

    async def _send_via_smtp(
        self,
        recipient_email: str,
        subject: str,
        html_body: str,
        text_body: str,
        otp: str | None = None,
    ) -> bool:
        """Send one prepared message through SMTP (Mailpit in development).

        On a developer machine (``APP_ENV=local``) with no SMTP server running,
        the OTP is printed to the console so sign-in still works. Everywhere else,
        and for a failure after the connection was made, this returns False.
        """
        message = EmailMessage()
        message["From"] = self.sender_email or "no-reply@cis-cwie.local"
        message["To"] = recipient_email
        message["Subject"] = subject
        message.set_content(text_body)
        message.add_alternative(html_body, subtype="html")

        def _connect() -> smtplib.SMTP:
            return smtplib.SMTP(
                settings.SMTP_HOST,
                settings.SMTP_PORT,
                timeout=10,
            )

        def _send(connection: smtplib.SMTP) -> None:
            with connection as smtp:
                smtp.send_message(message)

        try:
            try:
                connection = await asyncio.to_thread(_connect)
            except (
                ConnectionRefusedError,
                socket.gaierror,
                TimeoutError,
                smtplib.SMTPConnectError,
                smtplib.SMTPHeloError,
            ) as e:
                if not otp or settings.APP_ENV != "local":
                    raise
                logger.warning(
                    "SMTP server unreachable (%s): OTP for %s logged to console",
                    e,
                    recipient_email,
                )
                print(
                    f"\n{'=' * 60}\n"
                    f"[OTP DELIVERY FALLBACK] SMTP unavailable — "
                    f"OTP for {recipient_email}: {otp}\n"
                    f"{'=' * 60}\n"
                )
                return True
            await asyncio.to_thread(_send, connection)
            logger.info("Email sent via SMTP to %s", recipient_email)
            return True
        except Exception as e:
            # Never log the OTP itself.
            logger.error(
                "Error sending email to %s via SMTP: %s",
                recipient_email,
                e,
            )
            return False

    async def _send_via_resend(
        self,
        recipient_email: str,
        subject: str,
        html_body: str,
        text_body: str,
    ) -> bool:
        """Send through the Resend HTTP API (production path)."""
        # Never send without a configured API key and sender address
        if not self.api_key:
            logger.error("Resend is not configured: RESEND_API_KEY is missing")
            return False
        if not self.sender_email:
            logger.error("Resend is not configured: RESEND_FROM_EMAIL is missing")
            return False

        try:
            # Lazy import so the app can start even before the resend package is installed
            import resend  # type: ignore

            resend.api_key = self.api_key

            # The client is blocking; a thread keeps other requests moving meanwhile.
            response = await asyncio.to_thread(resend.Emails.send, {
                "from": self.sender_email,
                "to": [recipient_email],
                "subject": subject,
                "html": html_body,
                "text": text_body,
            })

            # Resend accepts the request when it returns an id (object attribute or dict key)
            accepted = bool(getattr(response, "id", None)) or (
                isinstance(response, dict) and bool(response.get("id"))
            )
            if not accepted:
                logger.error("Resend did not accept email to %s: %s", recipient_email, response)
                return False

            logger.info("✓ Email accepted by Resend to %s", recipient_email)
            return True
        except Exception as e:
            # Do not log the OTP or the API key; only a safe error summary
            logger.error("❌ Error sending email to %s via Resend: %s", recipient_email, e)
            return False

    async def _deliver(
        self,
        recipient_email: str,
        subject: str,
        html_body: str,
        text_body: str,
        otp: str | None = None,
    ) -> bool:
        """Route one prepared message through the configured transport."""
        transport = (settings.EMAIL_TRANSPORT or "resend").strip().lower()
        if transport == "smtp":
            return await self._send_via_smtp(
                recipient_email, subject, html_body, text_body, otp
            )
        if transport == "resend":
            return await self._send_via_resend(
                recipient_email, subject, html_body, text_body
            )

        logger.error("Unknown EMAIL_TRANSPORT value: %r", transport)
        return False

    async def send_otp_email(
        self,
        recipient_email: str,
        otp: str,
        role: str,
    ) -> bool:
        """Send the OTP through the configured transport.

        ``EMAIL_TRANSPORT=smtp`` is intended for a local Mailpit instance;
        ``resend`` remains the production default. Unknown transports fail
        closed instead of silently using Resend.
        """
        subject, html_body, text_body = self._create_otp_email(
            recipient_email, otp, role
        )
        return await self._deliver(
            recipient_email, subject, html_body, text_body, otp
        )

    async def send_registration_decision(
        self,
        recipient_email: str,
        name: str,
        *,
        approved: bool,
        reason: str | None,
    ) -> bool:
        """Tell a student what staff decided about their registration (R11)."""
        if approved:
            subject = "คำขอลงทะเบียนสหกิจศึกษาได้รับการอนุมัติ - CIS CWIE Hub"
            lines = [
                f"สวัสดี {name}",
                "คำขอลงทะเบียนสหกิจศึกษาของคุณได้รับการอนุมัติแล้ว",
                "เข้าสู่ระบบด้วยอีเมลมหาวิทยาลัยเพื่อใช้งาน CIS CWIE Hub",
            ]
        else:
            subject = "คำขอลงทะเบียนสหกิจศึกษาไม่ได้รับการอนุมัติ - CIS CWIE Hub"
            lines = [
                f"สวัสดี {name}",
                "คำขอลงทะเบียนสหกิจศึกษาของคุณไม่ได้รับการอนุมัติ",
                f"เหตุผล: {reason}",
                "แก้ไขแล้วส่งใหม่ได้ระหว่างช่วงเปิดรับลงทะเบียน",
            ]
        text_body = "\n\n".join(lines)
        # The name and the reason are typed text: never markup.
        html_body = (
            '<html><head><meta charset="UTF-8"></head><body>'
            + "".join(f"<p>{html.escape(line)}</p>" for line in lines)
            + "</body></html>"
        )
        return await self._deliver(recipient_email, subject, html_body, text_body)

    async def send_notice(
        self,
        recipient_email: str,
        subject: str,
        lines: list[str],
        link: tuple[str, str] | None = None,
        note: str | None = None,
    ) -> bool:
        """One short plain message, such as an interview appointment or a result (R11)."""
        # Names and places are typed text: never markup.
        html_body = (
            '<html><head><meta charset="UTF-8"></head><body>'
            + "".join(f"<p>{html.escape(line)}</p>" for line in lines)
            + (f'<p><a href="{html.escape(link[1])}">{html.escape(link[0])}</a></p>' if link else "")
            + (f"<p>{html.escape(note)}</p>" if note else "")
            + "</body></html>"
        )
        text_body = "\n\n".join(lines + ([f"{link[0]}: {link[1]}"] if link else []) + ([note] if note else []))
        return await self._deliver(recipient_email, subject, html_body, text_body)

    async def send_lockout_email(
        self, recipient_email: str, role: str
    ) -> bool:
        """Notify the account owner that OTP verification is locked."""
        subject, html_body, text_body = self._create_lockout_email(
            recipient_email, role
        )
        return await self._deliver(
            recipient_email, subject, html_body, text_body
        )


# Singleton instance
_email_service: Optional[EmailService] = None


def get_email_service() -> EmailService:
    """Get email service singleton"""
    global _email_service
    if _email_service is None:
        _email_service = EmailService()
    return _email_service