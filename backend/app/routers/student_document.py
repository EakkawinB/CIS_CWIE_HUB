from typing import Literal
from uuid import UUID

from fastapi import APIRouter, Depends, File, Request, UploadFile, status
from sqlalchemy.orm import Session

from app.core.dependencies import require_role
from app.database import get_db
from app.schemas.student_document import (
    ApproveDocument,
    DocumentLink,
    DocumentTypeCreate,
    DocumentTypeResponse,
    DocumentTypeUpdate,
    MyDocumentItem,
    MyDocuments,
    RejectDocument,
    StaffDocumentResponse,
)
from app.services import student_document_service as service

# One router, so the role-guard contract test counts every route here.
router = APIRouter(tags=["Documents"])
TYPES = "/staffs/document-types"
REVIEW = "/staffs/student-documents"


@router.get(TYPES, response_model=list[DocumentTypeResponse])
def list_types(db: Session = Depends(get_db), current_user: dict = Depends(require_role("staff"))):
    return service.list_types(db)


@router.post(TYPES, response_model=DocumentTypeResponse, status_code=status.HTTP_201_CREATED)
def create_type(data: DocumentTypeCreate, request: Request, db: Session = Depends(get_db),
                current_user: dict = Depends(require_role("staff"))):
    return service.create_type(db, current_user, request, data)


@router.patch(TYPES + "/{type_id}", response_model=DocumentTypeResponse)
def update_type(type_id: UUID, data: DocumentTypeUpdate, request: Request, db: Session = Depends(get_db),
                current_user: dict = Depends(require_role("staff"))):
    return service.update_type(db, current_user, request, type_id, data)


@router.post(TYPES + "/{type_id}/template", response_model=DocumentTypeResponse)
def set_template(type_id: UUID, request: Request, file: UploadFile = File(...), db: Session = Depends(get_db),
                 current_user: dict = Depends(require_role("staff"))):
    return service.set_template(db, current_user, request, type_id, file)


@router.delete(TYPES + "/{type_id}/template", response_model=DocumentTypeResponse)
def remove_template(type_id: UUID, request: Request, db: Session = Depends(get_db),
                    current_user: dict = Depends(require_role("staff"))):
    return service.remove_template(db, current_user, request, type_id)


@router.get(TYPES + "/{type_id}/template", response_model=DocumentLink)
def staff_template(type_id: UUID, db: Session = Depends(get_db),
                   current_user: dict = Depends(require_role("staff"))):
    return service.template_link(db, type_id, active_only=False)


@router.get("/me/document-types/{type_id}/template", response_model=DocumentLink)
def my_template(type_id: UUID, db: Session = Depends(get_db),
                current_user: dict = Depends(require_role("student"))):
    return service.template_link(db, type_id, active_only=True)


@router.get("/me/documents", response_model=MyDocuments)
def my_documents(db: Session = Depends(get_db), current_user: dict = Depends(require_role("student"))):
    return service.list_mine(db, current_user)


@router.post("/me/documents/{type_id}", response_model=MyDocumentItem, status_code=status.HTTP_201_CREATED)
def upload_document(type_id: UUID, file: UploadFile = File(...), db: Session = Depends(get_db),
                    current_user: dict = Depends(require_role("student"))):
    return service.upload(db, current_user, type_id, file)


@router.get("/me/documents/{document_id}/download", response_model=DocumentLink)
def my_download(document_id: UUID, db: Session = Depends(get_db),
                current_user: dict = Depends(require_role("student"))):
    return service.my_download(db, current_user, document_id)


@router.get(REVIEW, response_model=list[StaffDocumentResponse])
def review_list(status: Literal["submitted", "approved", "rejected"] = "submitted", db: Session = Depends(get_db),
                current_user: dict = Depends(require_role("staff"))):
    return service.list_for_review(db, status)


@router.get(REVIEW + "/{document_id}/download", response_model=DocumentLink)
def review_download(document_id: UUID, db: Session = Depends(get_db),
                    current_user: dict = Depends(require_role("staff"))):
    return service.staff_download(db, document_id)


@router.post(REVIEW + "/{document_id}/approve", response_model=StaffDocumentResponse)
def approve(document_id: UUID, data: ApproveDocument, request: Request, db: Session = Depends(get_db),
            current_user: dict = Depends(require_role("staff"))):
    return service.decide(db, current_user, request, document_id, data.uploaded_at, None)


@router.post(REVIEW + "/{document_id}/reject", response_model=StaffDocumentResponse)
def reject(document_id: UUID, data: RejectDocument, request: Request, db: Session = Depends(get_db),
           current_user: dict = Depends(require_role("staff"))):
    return service.decide(db, current_user, request, document_id, data.uploaded_at, data.reason)
