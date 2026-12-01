from django.db import migrations, models


class Migration(migrations.Migration):

    dependencies = [
        ("receiver", "0007_job_requirements"),
    ]

    operations = [
        migrations.AlterField(
            model_name="job",
            name="requirements",
            field=models.JSONField(blank=True, default=dict, null=True),
        ),
    ]
