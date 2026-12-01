from django.db import migrations, models
import django.db.models.deletion


def assign_company_x(apps, schema_editor):
    Company = apps.get_model("receiver", "Company")
    company = Company.objects.filter(name="Company X").order_by("id").first()
    if company is None:
        company = Company.objects.create(name="Company X")
    cid = company.id
    for name in ("Candidate", "Job", "Application", "ApplicationLog"):
        apps.get_model("receiver", name).objects.filter(company_id__isnull=True).update(
            company_id=cid
        )


class Migration(migrations.Migration):

    dependencies = [
        ("receiver", "0004_company_and_user"),
    ]

    operations = [
        migrations.AddField(
            model_name="candidate",
            name="company",
            field=models.ForeignKey(
                null=True,
                on_delete=django.db.models.deletion.PROTECT,
                related_name="candidates",
                to="receiver.company",
            ),
        ),
        migrations.AddField(
            model_name="job",
            name="company",
            field=models.ForeignKey(
                null=True,
                on_delete=django.db.models.deletion.PROTECT,
                related_name="jobs",
                to="receiver.company",
            ),
        ),
        migrations.AddField(
            model_name="application",
            name="company",
            field=models.ForeignKey(
                null=True,
                on_delete=django.db.models.deletion.PROTECT,
                related_name="applications",
                to="receiver.company",
            ),
        ),
        migrations.AddField(
            model_name="applicationlog",
            name="company",
            field=models.ForeignKey(
                null=True,
                on_delete=django.db.models.deletion.PROTECT,
                related_name="application_logs",
                to="receiver.company",
            ),
        ),
        migrations.RunPython(assign_company_x, migrations.RunPython.noop),
        migrations.AlterField(
            model_name="candidate",
            name="company",
            field=models.ForeignKey(
                on_delete=django.db.models.deletion.PROTECT,
                related_name="candidates",
                to="receiver.company",
            ),
        ),
        migrations.AlterField(
            model_name="job",
            name="company",
            field=models.ForeignKey(
                on_delete=django.db.models.deletion.PROTECT,
                related_name="jobs",
                to="receiver.company",
            ),
        ),
        migrations.AlterField(
            model_name="application",
            name="company",
            field=models.ForeignKey(
                on_delete=django.db.models.deletion.PROTECT,
                related_name="applications",
                to="receiver.company",
            ),
        ),
        migrations.AlterField(
            model_name="applicationlog",
            name="company",
            field=models.ForeignKey(
                on_delete=django.db.models.deletion.PROTECT,
                related_name="application_logs",
                to="receiver.company",
            ),
        ),
        migrations.AlterField(
            model_name="candidate",
            name="linkedin_handle",
            field=models.CharField(
                db_index=True,
                help_text="LinkedIn /in/ sonrası kısım, örn. selcukakarin",
                max_length=255,
            ),
        ),
        migrations.AddConstraint(
            model_name="candidate",
            constraint=models.UniqueConstraint(
                fields=("company", "linkedin_handle"),
                name="uniq_candidate_company_handle",
            ),
        ),
        migrations.AddConstraint(
            model_name="job",
            constraint=models.UniqueConstraint(
                fields=("company", "title"),
                name="uniq_job_company_title",
            ),
        ),
    ]
