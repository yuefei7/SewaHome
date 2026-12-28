import csv
import io
from datetime import UTC, datetime, time, timedelta

import pytest
from sqlalchemy import update

from app.models import Booking, BookingStatusHistory
from app.services import revenue_service
from app.utils.nepal_time import nepal_datetime
from tests.conftest import start_in

THIS_MONTH = revenue_service.this_month()
LAST_MONTH = revenue_service.last_month(THIS_MONTH)


@pytest.fixture
def finish_at(db, finished):
    """Move the end of the work, and give the job a commission of Rs 60."""

    def finish_at(moment, paid_at=None):
        db.execute(
            update(BookingStatusHistory)
            .where(BookingStatusHistory.to_status == "completed")
            .values(created_at=moment)
        )
        db.execute(update(Booking).values(commission_paisa=6000, commission_paid_at=paid_at))
        db.commit()

    return finish_at


def _report(client, headers, month=None):
    params = {"month": f"{month:%Y-%m}"} if month else {}
    response = client.get("/admin/reports/monthly", headers=headers, params=params)
    assert response.is_success, response.text
    return response.json()


def test_revenue(client, finish_at, admin_headers):
    finish_at(datetime.now(UTC))
    numbers = client.get("/admin/revenue", headers=admin_headers).json()
    assert (numbers["commission_paisa"], numbers["owed_paisa"]) == (6000, 6000)
    assert (numbers["received_paisa"], numbers["test_paisa"]) == (0, 0)
    assert len(numbers["months"]) == 12
    assert numbers["months"][-1] == {
        "month": THIS_MONTH.isoformat(),
        "finished_jobs": 1,
        "value_paisa": 60000,
        "commission_paisa": 6000,
    }
    assert [row["service"] for row in numbers["services"]] == ["Cooking"]

    finish_at(datetime.now(UTC), paid_at=datetime.now(UTC))
    numbers = client.get("/admin/revenue", headers=admin_headers).json()
    assert (numbers["received_paisa"], numbers["owed_paisa"]) == (6000, 0)


def test_months_follow_the_clock_in_nepal(client, finish_at, admin_headers):
    midnight = nepal_datetime(THIS_MONTH, time())
    finish_at(midnight)
    assert _report(client, admin_headers)["totals"]["finished_jobs"] == 1
    finish_at(midnight - timedelta(seconds=1))
    report = _report(client, admin_headers)
    assert report["totals"]["finished_jobs"] == 0
    assert report["previous"]["finished_jobs"] == 1
    months = client.get("/admin/revenue", headers=admin_headers).json()["months"]
    assert [month["finished_jobs"] for month in months[-2:]] == [1, 0]
    assert _report(client, admin_headers, LAST_MONTH)["workers"][0]["value_paisa"] == 60000


def test_monthly_report(client, finish_at, admin_headers):
    finish_at(datetime.now(UTC), paid_at=datetime.now(UTC))
    report = _report(client, admin_headers)
    totals = report["totals"]
    assert (totals["requests"], totals["finished_jobs"], totals["cancelled"]) == (1, 1, 0)
    assert (totals["new_customers"], totals["new_workers"]) == (1, 1)
    assert totals["commission_received_paisa"] == 6000
    assert report["statuses"]["completed"] == 1
    assert report["services"] == [
        {
            "service": "Cooking",
            "requests": 1,
            "finished_jobs": 1,
            "value_paisa": 60000,
            "commission_paisa": 6000,
        }
    ]
    assert report["workers"][0]["worker"] == "Bikash Rai"
    assert report["previous"]["requests"] == 0


def test_test_payments_are_kept_apart(
    client, booking, act, pay, admin_headers, customer_headers, db
):
    act(booking, "accept", "provider")
    payment = pay(booking, "test").json()
    url = f"/payments/test/{payment['id']}/finish"
    client.post(url, headers=customer_headers, json={"succeed": True})
    start_in(db, booking, timedelta(minutes=5))
    act(booking, "start", "provider")
    act(booking, "complete", "provider")
    db.execute(update(Booking).values(commission_paisa=6000, commission_paid_at=datetime.now(UTC)))
    db.commit()

    numbers = client.get("/admin/revenue", headers=admin_headers).json()
    assert (numbers["test_paisa"], numbers["received_paisa"]) == (6000, 0)
    report = _report(client, admin_headers)
    assert report["totals"]["commission_received_paisa"] == 0
    assert report["payments"] == [{"method": "test", "payments": 1, "amount_paisa": 60000}]


@pytest.mark.parametrize("month", ["2026-13", "2026", "0000-01", "2026-12-01", "x"])
def test_a_bad_month_is_refused(client, admin_headers, month):
    for path in ("/admin/reports/monthly", "/admin/reports/monthly/csv"):
        response = client.get(path, headers=admin_headers, params={"month": month})
        assert response.status_code == 422


def test_csv(client, finish_at, admin_headers):
    finish_at(datetime.now(UTC))
    [worker] = client.get("/admin/users?role=provider", headers=admin_headers).json()["items"]
    name = {"full_name": "=HYPERLINK(1)"}
    client.patch(f"/admin/users/{worker['id']}", headers=admin_headers, json=name)

    response = client.get("/admin/reports/monthly/csv", headers=admin_headers)
    assert f"sewa-home-report-{THIS_MONTH:%Y-%m}.csv" in response.headers["content-disposition"]
    assert response.content.startswith(b"\xef\xbb\xbf")
    rows = list(csv.reader(io.StringIO(response.content.decode("utf-8-sig"))))
    assert ["Value of finished jobs (Rs)", "600.00", "0.00"] in rows
    assert ["Cooking", "1", "1", "600.00", "60.00"] in rows
    # A name that a spreadsheet would run as a formula stays text.
    assert ["'=HYPERLINK(1)", "1", "600.00", "60.00"] in rows


def test_analytics_for_other_periods(client, booking, admin_headers):
    def analytics(days):
        return client.get("/admin/analytics", headers=admin_headers, params={"days": days})

    assert len(analytics(7).json()["days"]) == 7
    assert (analytics(90).json()["new_customers"], analytics(90).json()["new_workers"]) == (1, 1)
    assert analytics(6).status_code == analytics(91).status_code == 422
