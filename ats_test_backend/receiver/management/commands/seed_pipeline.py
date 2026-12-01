from django.core.management.base import BaseCommand

from receiver.models import Activity, Company, Job
from receiver.views import _depot_admin_user

JOBS = [
    "Backend Developer",
    "Frontend Developer",
    "Full Stack Developer",
    "Mobile Developer (Android / iOS)",
    "DevOps Engineer",
    "QA / Test Engineer",
    "Data Engineer",
    "Machine Learning Engineer",
    "Product Engineer",
    "Intern — Software Engineering",
]

ACTIVITIES = [
    "Başvuru alındı",
    "CV incelendi",
    "Telefon arandı",
    "Mail gönderildi",
    "Teknik mülakat",
    "HR mülakatı",
    "Case / ödev verildi",
    "Teklif sunuldu",
    "Hired",
    "Reddedildi",
    "Süreç durduruldu",
]


class Command(BaseCommand):
    help = "Job ve Activity tablolarına yazılım örnek verisi ekler (var olanları atlar)."

    # Örnek iş/aktivite ekler; işlerin sahibi Admin olur. Eski sahipsiz seed işleri de Admin’e bağlar.
    def handle(self, *args, **options):
        admin = _depot_admin_user()
        company = Company.default_company()
        job_created = 0
        for title in JOBS:
            _, was_created = Job.objects.get_or_create(
                title=title,
                company=company,
                defaults={"created_by": admin},
            )
            if was_created:
                job_created += 1
        owned = Job.objects.filter(
            title__in=JOBS, company=company, created_by__isnull=True
        ).update(created_by=admin)

        act_created = 0
        for name in ACTIVITIES:
            _, was_created = Activity.objects.get_or_create(name=name)
            if was_created:
                act_created += 1

        self.stdout.write(
            self.style.SUCCESS(
                f"Job: +{job_created} (toplam {Job.objects.count()}, "
                f"sahipsiz seed Admin’e bağlandı: {owned}) · "
                f"Activity: +{act_created} (toplam {Activity.objects.count()})"
            )
        )
