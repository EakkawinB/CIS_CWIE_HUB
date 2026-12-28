from typing import Literal

from pydantic import BaseModel, EmailStr, Field


class OTPRequest(BaseModel):

    email: EmailStr = Field(..., max_length=254)


class SwitchRoleRequest(BaseModel):

    role: Literal["student", "advisor", "mentor", "staff", "admin"]


class OTPVerify(BaseModel):

    email: EmailStr = Field(..., max_length=254)
    otp: str = Field(..., pattern=r"^[0-9]{6}$")
