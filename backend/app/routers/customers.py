import uuid

from fastapi import APIRouter, Request, UploadFile, status

from app.core.rate_limit import LOGIN_LIMIT, UPLOAD_LIMIT, limiter
from app.dependencies.auth import CurrentSession, CustomerUser
from app.dependencies.database import DbSession
from app.models import User
from app.schemas.customer import AddressCreate, AddressOut, CustomerOut, CustomerUpdate
from app.schemas.user import LoginUpdate
from app.services import address_service, customer_service, login_service, user_service
from app.utils.files import MAX_UPLOAD_BODY
from app.websocket.manager import manager

router = APIRouter(prefix="/customers", tags=["Customers"])


def _to_out(user: User) -> CustomerOut:
    profile = user.customer_profile
    return CustomerOut(
        full_name=profile.full_name,
        email=user.email,
        phone=user.phone,
        photo_url=profile.photo_url,
    )


@router.get("/me")
def get_my_profile(user: CustomerUser) -> CustomerOut:
    return _to_out(user)


@router.patch("/me")
def update_my_profile(data: CustomerUpdate, user: CustomerUser, db: DbSession) -> CustomerOut:
    changes = data.model_dump(exclude_unset=True)
    user_service.update_profile(db, user, user.customer_profile, changes)
    return _to_out(user)


@router.post("/me/photo", max_body_size=MAX_UPLOAD_BODY)
@limiter.limit(UPLOAD_LIMIT)
def upload_my_photo(
    request: Request, file: UploadFile, user: CustomerUser, db: DbSession
) -> CustomerOut:
    """Set the profile photo: a JPEG or PNG of up to 5 MB."""
    customer_service.set_photo(db, user.customer_profile, file)
    return _to_out(user)


@router.post("/me/login")
@limiter.limit(LOGIN_LIMIT)
def change_my_login(
    request: Request,
    data: LoginUpdate,
    user: CustomerUser,
    session: CurrentSession,
    db: DbSession,
) -> CustomerOut:
    """Change the email or password for logging in. This signs you out everywhere else."""
    ended = login_service.change(db, user, session.id, data)
    db.commit()
    for session_id in ended:
        manager.close_session(session_id)
    return _to_out(user)


@router.get("/me/addresses")
def list_my_addresses(user: CustomerUser, db: DbSession) -> list[AddressOut]:
    """Saved addresses, newest first."""
    addresses = address_service.list_saved(db, user.customer_profile)
    return [AddressOut.model_validate(address) for address in addresses]


@router.post("/me/addresses", status_code=status.HTTP_201_CREATED)
def add_my_address(data: AddressCreate, user: CustomerUser, db: DbSession) -> AddressOut:
    return AddressOut.model_validate(address_service.add(db, user.customer_profile, data))


@router.delete("/me/addresses/{address_id}", status_code=status.HTTP_204_NO_CONTENT)
def remove_my_address(address_id: uuid.UUID, user: CustomerUser, db: DbSession) -> None:
    """Remove a saved address. Bookings made with it keep it."""
    address_service.remove(db, user.customer_profile, address_id)
