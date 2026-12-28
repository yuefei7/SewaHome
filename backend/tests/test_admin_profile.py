from app.services import user_service
from tests.conftest import PASSWORD, picture

NEW_PASSWORD = "a-much-better-one-7"


def _log_in(client, email, password):
    return client.post("/auth/login", json={"email": email, "password": password})


def test_admin_gives_a_name_and_phone(client, admin_headers):
    before = client.get("/admin/me", headers=admin_headers).json()
    assert (before["full_name"], before["photo_url"]) == (None, None)

    changes = {"full_name": "Sunita Shrestha", "phone": "9812345678"}
    changed = client.patch("/admin/me", headers=admin_headers, json=changes).json()
    assert (changed["full_name"], changed["phone"]) == ("Sunita Shrestha", "+9779812345678")
    assert client.get("/auth/me", headers=admin_headers).json()["full_name"] == "Sunita Shrestha"
    # The log shows the name instead of the email from now on.
    [entry] = client.get("/admin/logs", headers=admin_headers).json()["items"]
    assert (entry["admin_name"], entry["target"]) == ("Sunita Shrestha", "Sunita Shrestha")
    assert "9812345678" not in str(entry)


def test_admin_cannot_take_someone_elses_phone_or_email(
    client, admin_headers, customer_headers, customer_data
):
    phone = client.patch("/admin/me", headers=admin_headers, json={"phone": "9841234567"})
    assert phone.status_code == 409
    data = {"current_password": PASSWORD, "email": customer_data["email"]}
    email = client.post("/admin/me/login", headers=admin_headers, json=data)
    assert email.status_code == 409
    assert email.json()["detail"][0]["loc"] == ["body", "email"]
    assert client.get("/admin/me", headers=admin_headers).json()["email"] == "admin@example.com"


def test_a_new_photo_replaces_the_old_one(client, admin_headers):
    def upload(content):
        files = {"file": ("me.png", content)}
        return client.post("/admin/me/photo", headers=admin_headers, files=files)

    def fetch(url):
        return client.get(url.removeprefix("/api/v1"))

    first = upload(picture()).json()["photo_url"]
    assert fetch(first).headers["content-type"] == "image/jpeg"
    second = upload(picture("PNG")).json()["photo_url"]
    assert fetch(second).status_code == 200
    assert fetch(first).status_code == 404
    assert upload(b"not a picture").status_code == 422


def test_changing_the_password_signs_out_other_places(client, make_client, admin_headers):
    other = _log_in(make_client(), "admin@example.com", PASSWORD).json()["access_token"]
    elsewhere = {"Authorization": f"Bearer {other}"}
    assert client.get("/admin/me", headers=elsewhere).status_code == 200

    wrong = {"current_password": "not-my-password", "new_password": NEW_PASSWORD}
    refused = client.post("/admin/me/login", headers=admin_headers, json=wrong)
    assert refused.status_code == 422
    assert refused.json()["detail"][0]["loc"] == ["body", "current_password"]
    assert client.get("/admin/me", headers=elsewhere).status_code == 200

    data = {"current_password": PASSWORD, "new_password": NEW_PASSWORD}
    assert client.post("/admin/me/login", headers=admin_headers, json=data).is_success
    assert client.get("/admin/me", headers=elsewhere).status_code == 401
    assert client.get("/admin/me", headers=admin_headers).status_code == 200
    assert _log_in(client, "admin@example.com", PASSWORD).status_code == 401
    assert _log_in(client, "admin@example.com", NEW_PASSWORD).status_code == 200


def test_changing_the_email(client, admin_headers):
    nothing = {"current_password": PASSWORD}
    assert client.post("/admin/me/login", headers=admin_headers, json=nothing).status_code == 422
    data = {"current_password": PASSWORD, "email": "Owner@Example.com"}
    changed = client.post("/admin/me/login", headers=admin_headers, json=data)
    assert changed.json()["email"] == "owner@example.com"
    assert _log_in(client, "owner@example.com", PASSWORD).status_code == 200


def test_guessing_the_current_password_is_limited(client, admin_headers):
    data = {"current_password": "guess", "new_password": NEW_PASSWORD}
    codes = [
        client.post("/admin/me/login", headers=admin_headers, json=data).status_code
        for _ in range(6)
    ]
    assert codes[-1] == 429


def test_one_admin_cannot_change_another(client, admin_headers, db):
    other = user_service.create_admin(db, "second@example.com", "+9779700000001", PASSWORD)
    db.commit()
    url = f"/admin/users/{other.id}"
    changed = client.patch(url, headers=admin_headers, json={"full_name": "Someone Else"})
    assert changed.status_code == 409
