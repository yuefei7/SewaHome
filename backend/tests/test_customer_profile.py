import re

from app.services import email_service
from tests.conftest import PASSWORD, picture

NEW_PASSWORD = "a-much-better-one-7"


def _log_in(client, email, password):
    return client.post("/auth/login", json={"email": email, "password": password})


def _upload(client, headers, content):
    files = {"file": ("me.png", content)}
    return client.post("/customers/me/photo", headers=headers, files=files)


def _fetch(client, url):
    return client.get(url.removeprefix("/api/v1"))


def test_a_new_photo_replaces_the_old_one(client, customer_headers):
    first = _upload(client, customer_headers, picture()).json()["photo_url"]
    assert _fetch(client, first).headers["content-type"] == "image/jpeg"
    second = _upload(client, customer_headers, picture("PNG")).json()["photo_url"]
    assert client.get("/customers/me", headers=customer_headers).json()["photo_url"] == second
    assert _fetch(client, second).status_code == 200
    assert _fetch(client, first).status_code == 404
    assert _upload(client, customer_headers, b"not a picture").status_code == 422


def test_the_worker_and_the_administrator_see_the_photo(
    client, customer_headers, booking, worker, admin_headers
):
    photo = _upload(client, customer_headers, picture()).json()["photo_url"]
    chat = f"/conversations/{booking['conversation_id']}"
    assert client.get(chat, headers=worker["headers"]).json()["other_photo_url"] == photo
    people = client.get("/admin/users", headers=admin_headers, params={"role": "customer"})
    [person] = people.json()["items"]
    assert person["photo_url"] == photo

    suspend = {"is_suspended": True, "reason": "Rude to workers"}
    url = f"/admin/users/{person['id']}/suspend"
    assert client.patch(url, headers=admin_headers, json=suspend).is_success
    assert _fetch(client, photo).status_code == 404


def test_changing_the_password_signs_out_other_places(client, make_client, customer_headers):
    other = _log_in(make_client(), "asha@example.com", PASSWORD).json()["access_token"]
    elsewhere = {"Authorization": f"Bearer {other}"}

    wrong = {"current_password": "not-my-password", "new_password": NEW_PASSWORD}
    refused = client.post("/customers/me/login", headers=customer_headers, json=wrong)
    assert refused.status_code == 422
    assert refused.json()["detail"][0]["loc"] == ["body", "current_password"]
    assert client.get("/customers/me", headers=elsewhere).status_code == 200

    data = {"current_password": PASSWORD, "new_password": NEW_PASSWORD}
    assert client.post("/customers/me/login", headers=customer_headers, json=data).is_success
    assert client.get("/customers/me", headers=elsewhere).status_code == 401
    assert client.get("/customers/me", headers=customer_headers).status_code == 200
    assert _log_in(client, "asha@example.com", PASSWORD).status_code == 401
    assert _log_in(client, "asha@example.com", NEW_PASSWORD).status_code == 200


def test_changing_the_email(client, customer_headers, provider_headers):
    taken = {"current_password": PASSWORD, "email": "bikash@example.com"}
    refused = client.post("/customers/me/login", headers=customer_headers, json=taken)
    assert refused.status_code == 409
    assert refused.json()["detail"][0]["loc"] == ["body", "email"]

    data = {"current_password": PASSWORD, "email": "Asha.New@Example.com"}
    changed = client.post("/customers/me/login", headers=customer_headers, json=data)
    assert changed.json()["email"] == "asha.new@example.com"
    assert _log_in(client, "asha.new@example.com", PASSWORD).status_code == 200
    assert _log_in(client, "asha@example.com", PASSWORD).status_code == 401


def test_changing_the_email_ends_reset_links_sent_to_the_old_one(
    client, customer_headers, monkeypatch
):
    sent = []
    monkeypatch.setattr(email_service, "send", lambda *args: sent.append(args))
    client.post("/auth/forgot-password", json={"email": "asha@example.com"})
    token = re.search(r"token=([\w-]+)", sent[0][2])[1]

    data = {"current_password": PASSWORD, "email": "asha.new@example.com"}
    assert client.post("/customers/me/login", headers=customer_headers, json=data).is_success
    reset = client.post("/auth/reset-password", json={"token": token, "password": NEW_PASSWORD})
    assert reset.status_code == 400


def test_guessing_the_current_password_is_limited(client, customer_headers):
    data = {"current_password": "guess", "new_password": NEW_PASSWORD}
    codes = [
        client.post("/customers/me/login", headers=customer_headers, json=data).status_code
        for _ in range(6)
    ]
    assert codes[-1] == 429
