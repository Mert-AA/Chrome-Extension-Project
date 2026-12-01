from django.apps import AppConfig


class ReceiverConfig(AppConfig):
    default_auto_field = "django.db.models.BigAutoField"
    name = "receiver"
    default = True

    def ready(self):
        from . import signals  # noqa: F401
