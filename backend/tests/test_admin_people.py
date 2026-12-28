from sqlalchemy import select

from app.models import ProviderVerification
from tests.conftest import PASSWORD, picture


def _people(client, headers, **params):
    return client.get("/admin/users", headers=headers, params=params).json()["items"]


def test_lists_show_what_each_person_did(client, finished, admin_headers):
    [customer] = _people(client, admin_headers, role="customer")
    [worker] = _people(client, admin_headers, role="provider")
    for person in (customer, worker):
        numbers = (person["bookings"], person["finished_jobs"], person["finished_value_paisa"])
        assert numbers == (1, 1, 60000)
    assert customer["verification_status"] is None
    assert worker["verification_status"] == "approved"
    assert worker["jobs"] == ["Cooking", "Gardening"]
    assert worker["provider_id"] == finished["provider_id"]


def test_detail(client, finished, act, admin_headers, customer_headers):
    act(finished, "confirm", "customer")
    review = {"rating": 2, "comment": "Came late"}
    client.post(f"/bookings/{finished['id']}/review", headers=customer_headers, json=review)
    data = {"booking_id": finished["id"], "description": "The kitchen was left dirty."}
    client.post("/complaints", headers=customer_headers, json=data)
    [customer] = _people(client, admin_headers, role="customer")
    [worker] = _people(client, admin_headers, role="provider")

    def detail(person):
        return client.get(f"/admin/users/{person['id']}", headers=admin_headers).json()

    assert (detail(customer)["complaints_sent"], detail(customer)["complaints_about"]) == (1, 0)
    assert (detail(worker)["complaints_sent"], detail(worker)["complaints_about"]) == (0, 1)
    assert detail(worker)["rating_avg"] == 2
    assert detail(worker)["suspension_reason"] is None

    suspend = {"is_suspended": True, "reason": "Rude to people"}
    url = f"/admin/users/{worker['id']}/suspend"
    client.patch(url, headers=admin_headers, json=suspend)
    assert detail(worker)["suspension_reason"] == "Rude to people"

    for person in (customer, worker):
        for page in ("bookings", "reviews"):
            params = {"user_id": person["id"]}
            found = client.get(f"/admin/{page}", headers=admin_headers, params=params).json()
            assert found["total"] == 1
    nobody = {"user_id": "00000000-0000-4000-8000-000000000000"}
    for page in ("bookings", "reviews"):
        found = client.get(f"/admin/{page}", headers=admin_headers, params=nobody).json()
        assert found["total"] == 0


def test_admin_corrects_a_verified_workers_name(client, worker, admin_headers, provider_data):
    [person] = _people(client, admin_headers, role="provider")
    url = f"/admin/users/{person['id']}"
    changed = client.patch(url, headers=admin_headers, json={"full_name": "Bikash Kumar Rai"})
    assert changed.json()["full_name"] == "Bikash Kumar Rai"
    assert client.get(f"/providers/{worker['id']}").json()["full_name"] == "Bikash Kumar Rai"

    def latest():
        return client.get("/admin/logs", headers=admin_headers).json()

    assert latest()["items"][0]["action"] == "user.update"
    assert latest()["items"][0]["details"] == {"fields": ["full_name"]}
    # Saving the same thing again is not an action.
    total = latest()["total"]
    client.patch(url, headers=admin_headers, json={"full_name": "Bikash Kumar Rai"})
    assert latest()["total"] == total


def test_admin_cannot_give_out_a_taken_phone(client, worker, admin_headers, customer_headers):
    [person] = _people(client, admin_headers, role="provider")
    url = f"/admin/users/{person['id']}"
    response = client.patch(url, headers=admin_headers, json={"phone": "9841234567"})
    assert response.status_code == 409
    assert client.get(url, headers=admin_headers).json()["phone"] == person["phone"]


def test_reviews_can_be_searched(client, finished, act, admin_headers, customer_headers):
    act(finished, "confirm", "customer")
    review = {"rating": 2, "comment": "Came 100% late"}
    client.post(f"/bookings/{finished['id']}/review", headers=customer_headers, json=review)

    def total(**params):
        response = client.get("/admin/reviews", headers=admin_headers, params=params)
        return response.json()["total"]

    assert total(rating=2) == total(q="asha") == total(q="BIKASH") == total(q="100%") == 1
    assert total(rating=5) == total(q="wonderful") == 0


def test_category_images(client, admin_headers, categories):
    url = f"/admin/services/{categories['cooking']}/image"

    def shown():
        [cooking] = [row for row in client.get("/services").json() if row["slug"] == "cooking"]
        return cooking["image_url"]

    def fetch(image):
        return client.get(image.removeprefix("/api/v1"))

    assert shown() is None
    upload = {"file": ("a.jpg", picture())}
    assert client.post(url, headers=admin_headers, files=upload).json()["image_url"] == shown()
    first = shown()
    assert fetch(first).headers["content-type"] == "image/jpeg"
    client.post(url, headers=admin_headers, files={"file": ("b.png", picture("PNG"))})
    second = shown()
    assert fetch(first).status_code == 404
    assert fetch(second).status_code == 200
    text = client.post(url, headers=admin_headers, files={"file": ("a.jpg", b"hello")})
    assert text.status_code == 422

    assert client.delete(url, headers=admin_headers).json()["image_url"] is None
    assert shown() is None
    assert fetch(second).status_code == 404

    client.post(url, headers=admin_headers, files={"file": ("a.jpg", picture())})
    last = shown()
    client.delete(f"/admin/services/{categories['cooking']}", headers=admin_headers)
    assert fetch(last).status_code == 404


def test_an_id_document_is_never_a_picture(client, make_provider, categories, db):
    make_provider({categories["cooking"]: 30000}, password=PASSWORD)
    document = db.scalar(select(ProviderVerification.document_id))
    assert document is not None
    assert client.get(f"/photos/{document}").status_code == 404
