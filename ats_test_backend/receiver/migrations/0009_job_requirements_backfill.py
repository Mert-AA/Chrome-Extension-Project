from django.db import migrations


def backfill_job_requirements(apps, schema_editor):
    Job = apps.get_model("receiver", "Job")
    empty = {"skills_mode": "and", "skills": [], "education": [], "work": []}
    Job.objects.filter(requirements__isnull=True).update(requirements=empty)


class Migration(migrations.Migration):

    dependencies = [
        ("receiver", "0008_job_requirements_null"),
    ]

    operations = [
        migrations.RunPython(backfill_job_requirements, migrations.RunPython.noop),
    ]
