import json
from pathlib import Path

from django.conf import settings
from django.core.management.base import BaseCommand

from receiver.models import Candidate, Company
from receiver.profile_utils import (
    handle_from_record,
    display_name_from_record,
    email_from_record,
)


class Command(BaseCommand):
    help = "gelen_adaylar.json dosyasındaki adayları Candidate tablosuna aktarır."

    # Kaynak JSON yolu ve import öncesi tabloyu temizleme bayrağını tanımlar.
    def add_arguments(self, parser):
        parser.add_argument(
            "--file",
            default=str(Path(settings.BASE_DIR) / "gelen_adaylar.json"),
            help="Kaynak JSON dosyası yolu",
        )
        parser.add_argument(
            "--clear",
            action="store_true",
            help="Import öncesi mevcut Candidate kayıtlarını sil",
        )

    # JSON’daki adayları handle’a göre oluşturur veya günceller. Handle yoksa kaydı atlar.
    def handle(self, *args, **options):
        path = Path(options["file"])
        if not path.exists():
            self.stderr.write(self.style.ERROR(f"Dosya yok: {path}"))
            return

        raw = path.read_text(encoding="utf-8").strip()
        if not raw:
            self.stdout.write("Dosya boş.")
            return

        try:
            data = json.loads(raw)
        except json.JSONDecodeError as e:
            self.stderr.write(self.style.ERROR(f"JSON parse hatası: {e}"))
            return

        if isinstance(data, dict):
            records = [data]
        elif isinstance(data, list):
            records = data
        else:
            self.stderr.write(self.style.ERROR("Beklenen liste veya obje."))
            return

        if options["clear"]:
            deleted, _ = Candidate.objects.all().delete()
            self.stdout.write(f"Temizlendi: {deleted} kayıt")

        created = updated = skipped = 0
        company = Company.default_company()
        for rec in records:
            if not isinstance(rec, dict):
                skipped += 1
                continue
            handle = handle_from_record(rec)
            if not handle:
                skipped += 1
                self.stdout.write(self.style.WARNING("Handle yok, atlandı."))
                continue

            name = display_name_from_record(rec)
            email = email_from_record(rec)
            obj, was_created = Candidate.objects.update_or_create(
                linkedin_handle=handle,
                company=company,
                defaults={
                    "name": name,
                    "email": email,
                    "payload": rec,
                },
            )
            if was_created:
                created += 1
            else:
                updated += 1

        self.stdout.write(
            self.style.SUCCESS(
                f"Bitti: +{created} yeni, ~{updated} güncellendi, {skipped} atlandı. "
                f"Toplam DB: {Candidate.objects.count()}"
            )
        )
