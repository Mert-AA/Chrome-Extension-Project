from django.conf import settings
from django.db.models.signals import post_save, pre_save
from django.dispatch import receiver


# Yeni giriş hesabı açılınca users satırı da oluşsun (şirket sonra bağlanır).
@receiver(post_save, sender=settings.AUTH_USER_MODEL)
def ensure_company_user(sender, instance, created, **kwargs):
    if not created:
        return
    from .models import User

    User.objects.get_or_create(account=instance)


@receiver(pre_save, sender="receiver.Job")
def ensure_job_requirements(sender, instance, **kwargs):
    if not isinstance(getattr(instance, "requirements", None), dict):
        instance.requirements = {}
