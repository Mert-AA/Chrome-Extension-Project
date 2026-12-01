from django.db import migrations, models


class Migration(migrations.Migration):

    dependencies = [
        ("receiver", "0006_job_created_by_hrx1"),
    ]

    operations = [
        migrations.AddField(
            model_name="job",
            name="requirements",
            field=models.JSONField(blank=True, default=dict),
        ),
    ]
