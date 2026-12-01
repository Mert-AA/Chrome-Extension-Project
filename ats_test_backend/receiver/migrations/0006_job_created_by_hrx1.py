from django.conf import settings
from django.db import migrations


def set_jobs_created_by_hrx1(apps, schema_editor):
    app_label, model_name = settings.AUTH_USER_MODEL.split(".")
    AuthUser = apps.get_model(app_label, model_name)
    Job = apps.get_model("receiver", "Job")
    hrx1 = AuthUser.objects.filter(username="HRX1").first()
    if hrx1 is None:
        return
    Job.objects.all().update(created_by_id=hrx1.pk)


class Migration(migrations.Migration):

    dependencies = [
        ("receiver", "0005_tenant_company_id"),
        migrations.swappable_dependency(settings.AUTH_USER_MODEL),
    ]

    operations = [
        migrations.RunPython(set_jobs_created_by_hrx1, migrations.RunPython.noop),
    ]
