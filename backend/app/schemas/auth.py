from pydantic import BaseModel, EmailStr, Field


class OTPRequest(BaseModel):

    email: EmailStr = Field(..., max_length=254)


class OTPVerify(BaseModel):

    email: EmailStr = Field(..., max_length=254)
    otp: str = Field(..., pattern=r"^[0-9]{6}$")
