from django.conf import settings
from django.db import models, transaction


class Company(models.Model):
    """Kiracı şirket. Aday / iş / süreç bu kayda bağlanacak."""

    name = models.CharField(max_length=255, unique=True)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        db_table = "companies"
        ordering = ["name"]
        verbose_name_plural = "Companies"

    def __str__(self):
        return self.name

    # Test kiracısı: mevcut verinin bağlandığı şirket.
    @classmethod
    def default_company(cls):
        company = cls.objects.filter(name="Company X").order_by("id").first()
        if company is None:
            company = cls.objects.create(name="Company X")
        return company


# JWT hesabının users satırındaki şirketi; yoksa None.
def company_of_account(user):
    if not user or not getattr(user, "is_authenticated", False):
        return None
    row = getattr(user, "company_user", None)
    return row.company if row and row.company_id else None


class User(models.Model):
    """HR kullanıcısı: giriş hesabı + şirket. company_id kiracı anahtarı."""

    account = models.OneToOneField(
        settings.AUTH_USER_MODEL,
        on_delete=models.CASCADE,
        related_name="company_user",
    )
    company = models.ForeignKey(
        Company,
        on_delete=models.PROTECT,
        related_name="users",
        null=True,
        blank=True,
    )
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        db_table = "users"
        ordering = ["id"]
        verbose_name = "User"
        verbose_name_plural = "Users"

    def __str__(self):
        if self.company_id:
            return f"{self.account} ({self.company})"
        return str(self.account)


class Candidate(models.Model):
    """Aday kimliği (handle) + güncel form JSON. Unique: şirket + handle."""

    company = models.ForeignKey(
        Company,
        on_delete=models.PROTECT,
        related_name="candidates",
    )
    linkedin_handle = models.CharField(
        max_length=255,
        db_index=True,
        help_text="LinkedIn /in/ sonrası kısım, örn. selcukakarin",
    )
    name = models.CharField(max_length=255, blank=True, default="")
    email = models.CharField(max_length=255, blank=True, default="")
    payload = models.JSONField(default=dict)
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        ordering = ["-updated_at"]
        constraints = [
            models.UniqueConstraint(
                fields=["company", "linkedin_handle"],
                name="uniq_candidate_company_handle",
            ),
        ]

    # Admin ve loglarda kısa aday etiketi: isim varsa onu, yoksa handle’ı kullanır.
    def __str__(self):
        return f"{self.name or self.linkedin_handle} ({self.linkedin_handle})"

    # Handle’dan canonical LinkedIn profil URL’si üretir; eklenti kimliğiyle aynı biçimdir.
    @property
    def profile_url(self):
        return f"https://www.linkedin.com/in/{self.linkedin_handle}"


class Job(models.Model):
    company = models.ForeignKey(
        Company,
        on_delete=models.PROTECT,
        related_name="jobs",
    )
    title = models.CharField(max_length=255)
    created_by = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        null=True,
        blank=True,
        on_delete=models.SET_NULL,
        related_name="created_jobs",
    )
    requirements = models.JSONField(default=dict, blank=True, null=True)

    class Meta:
        ordering = ["title"]
        constraints = [
            models.UniqueConstraint(
                fields=["company", "title"],
                name="uniq_job_company_title",
            ),
        ]

    # İş ilanının görünen başlığını döner.
    def __str__(self):
        return self.title

    def save(self, *args, **kwargs):
        if not isinstance(self.requirements, dict):
            self.requirements = {}
        super().save(*args, **kwargs)

    # Admin ve depo listesinde kısa gereklilik özeti.
    def requirements_summary(self):
        from .job_requirements import normalize_job_requirements, requirements_are_empty

        req = normalize_job_requirements(self.requirements)
        if requirements_are_empty(req):
            return ""
        parts = []
        if req["skills"]:
            parts.append(", ".join(req["skills"]))
        for row in req["education"]:
            label = " · ".join(
                v for v in (row.get("institution"), row.get("area"), row.get("studyType")) if v
            )
            if label:
                parts.append(label)
        for row in req["work"]:
            label = " · ".join(v for v in (row.get("company"), row.get("position")) if v)
            if label:
                parts.append(label)
        if req["location"]:
            parts.append(req["location"])
        for row in req["languages"]:
            label = " · ".join(v for v in (row.get("language"), row.get("fluency")) if v)
            if label:
                parts.append(label)
        return " | ".join(parts)


class Activity(models.Model):
    name = models.CharField(max_length=255, unique=True)

    class Meta:
        ordering = ["name"]
        verbose_name_plural = "Activities"

    # Aktivitenin görünen adını döner.
    def __str__(self):
        return self.name


class Application(models.Model):
    """Bir adayın bir işteki güncel akışı."""

    company = models.ForeignKey(
        Company,
        on_delete=models.PROTECT,
        related_name="applications",
    )
    candidate = models.ForeignKey(
        Candidate,
        on_delete=models.CASCADE,
        related_name="applications",
    )
    job = models.ForeignKey(
        Job,
        on_delete=models.CASCADE,
        related_name="applications",
    )
    activity = models.ForeignKey(
        Activity,
        on_delete=models.PROTECT,
        related_name="applications",
    )
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ["-created_at"]
        constraints = [
            models.UniqueConstraint(
                fields=["candidate", "job"],
                name="uniq_application_candidate_job",
            ),
        ]

    # Aday × iş → aktivite kısayolu; admin listesinde okunur.
    def __str__(self):
        return f"{self.candidate_id} × {self.job_id} → {self.activity_id}"

    # Yeni kayıt veya aktivite değişiminde ApplicationLog satırı yazar. Aynı aktivite tekrar kaydedilirse log eklemez.
    def save(self, *args, **kwargs):
        is_create = self.pk is None
        old_activity_id = None
        if not is_create:
            old_activity_id = (
                Application.objects.filter(pk=self.pk)
                .values_list("activity_id", flat=True)
                .first()
            )

        if self.company_id is None and self.candidate_id:
            self.company_id = (
                Candidate.objects.filter(pk=self.candidate_id)
                .values_list("company_id", flat=True)
                .first()
            )
        if self.company_id is None and self.job_id:
            self.company_id = (
                Job.objects.filter(pk=self.job_id)
                .values_list("company_id", flat=True)
                .first()
            )

        with transaction.atomic():
            super().save(*args, **kwargs)
            if is_create or old_activity_id != self.activity_id:
                ApplicationLog.objects.create(
                    application=self,
                    job_id=self.job_id,
                    activity_id=self.activity_id,
                    company_id=self.company_id,
                )

    # Logda ve güncel adımda görünen aktivite id’leri; güncellemede bunlar tekrar seçilemez.
    @property
    def used_activity_ids(self):
        ids = {log.activity_id for log in self.logs.all()}
        if self.activity_id:
            ids.add(self.activity_id)
        return sorted(ids)

    # Son logu siler ve bir önceki aktiviteyi yükler. Tek adım kaldıysa başvuruyu kaldırır.
    # Application.save çağırılmaz; aksi halde geri alınan adım yeniden loglanır.
    def undo_last_step(self):
        logs = list(self.logs.order_by("-changed_at", "-id")[:2])
        if len(logs) < 2:
            self.delete()
            return False
        latest, previous = logs[0], logs[1]
        with transaction.atomic():
            latest.delete()
            Application.objects.filter(pk=self.pk).update(activity_id=previous.activity_id)
        return True


class ApplicationLog(models.Model):
    """Başvuru statü geçmişi."""

    company = models.ForeignKey(
        Company,
        on_delete=models.PROTECT,
        related_name="application_logs",
    )
    application = models.ForeignKey(
        Application,
        on_delete=models.CASCADE,
        related_name="logs",
    )
    job = models.ForeignKey(
        Job,
        on_delete=models.CASCADE,
        related_name="application_logs",
    )
    activity = models.ForeignKey(
        Activity,
        on_delete=models.PROTECT,
        related_name="application_logs",
    )
    changed_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ["-changed_at"]

    # Log satırını başvuru ve yeni aktivite ile özetler.
    def __str__(self):
        return f"log {self.pk}: app {self.application_id} → {self.activity_id}"
