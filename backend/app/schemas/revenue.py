from datetime import date

from pydantic import BaseModel, Field

from app.models import BookingStatus, PaymentMethod


class Revenue(BaseModel):
    finished_jobs: int
    value_paisa: int = Field(description="What customers pay for the finished jobs")
    commission_paisa: int = Field(description="Sewa Home's share of that")


class MonthRevenue(Revenue):
    month: date = Field(description="The first day of the month")


class ServiceRevenue(Revenue):
    service: str


class RevenueOut(BaseModel):
    value_paisa: int
    commission_paisa: int = Field(description="Sewa Home's share of all finished jobs")
    received_paisa: int = Field(description="The part that workers have paid")
    owed_paisa: int = Field(description="The part that workers still have to pay")
    test_paisa: int = Field(description="The part from test payments, which move no real money")
    months: list[MonthRevenue] = Field(description="The last 12 months, by the finish of the job")
    services: list[ServiceRevenue]


class MonthTotals(Revenue):
    requests: int = Field(description="Bookings that customers asked for in the month")
    cancelled: int = Field(description="How many of those were declined or cancelled since")
    commission_received_paisa: int = Field(
        description="Paid by workers in the month, also for jobs of earlier months. "
        "Without test payments"
    )
    new_customers: int
    new_workers: int
    reviews: int
    rating_avg: float | None = Field(description="Of the month's reviews that are not hidden")
    complaints: int


class ServiceMonth(ServiceRevenue):
    requests: int


class WorkerMonth(Revenue):
    worker: str


class PaymentsMonth(BaseModel):
    method: PaymentMethod
    payments: int
    amount_paisa: int


class MonthlyReport(BaseModel):
    month: date
    totals: MonthTotals
    previous: MonthTotals = Field(description="The month before, to compare with")
    statuses: dict[BookingStatus, int] = Field(
        description="Where the bookings asked for in the month stand now"
    )
    services: list[ServiceMonth]
    workers: list[WorkerMonth] = Field(description="The 10 who earned the most")
    payments: list[PaymentsMonth]
