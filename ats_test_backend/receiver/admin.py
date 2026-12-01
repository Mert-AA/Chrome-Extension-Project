from django.contrib import admin
from .models import Activity, Application, ApplicationLog, Candidate, Company, Job, User


@admin.register(Company)
class CompanyAdmin(admin.ModelAdmin):
    list_display = ("id", "name", "created_at")
    search_fields = ("name",)
    readonly_fields = ("created_at",)


@admin.register(User)
class UserAdmin(admin.ModelAdmin):
    list_display = ("id", "account", "company", "created_at")
    list_filter = ("company",)
    search_fields = ("account__username", "account__email", "company__name")
    autocomplete_fields = ("account", "company")
    readonly_fields = ("created_at",)


@admin.register(Candidate)
class CandidateAdmin(admin.ModelAdmin):
    list_display = ("id", "name", "linkedin_handle", "company", "email", "updated_at")
    search_fields = ("name", "linkedin_handle", "email")
    list_filter = ("company",)
    readonly_fields = ("created_at", "updated_at")


@admin.register(Job)
class JobAdmin(admin.ModelAdmin):
    list_display = ("id", "title", "requirements", "company", "created_by")
    search_fields = ("title",)
    list_filter = ("created_by", "company")
    fields = ("title", "company", "created_by", "requirements")


@admin.register(Activity)
class ActivityAdmin(admin.ModelAdmin):
    list_display = ("id", "name")
    search_fields = ("name",)


class ApplicationLogInline(admin.TabularInline):
    model = ApplicationLog
    extra = 0
    readonly_fields = ("job", "activity", "changed_at")
    can_delete = False


@admin.register(Application)
class ApplicationAdmin(admin.ModelAdmin):
    list_display = ("id", "candidate", "job", "activity", "company", "created_at")
    list_filter = ("job", "activity", "company")
    search_fields = ("candidate__name", "candidate__linkedin_handle", "job__title")
    readonly_fields = ("created_at",)
    inlines = [ApplicationLogInline]


@admin.register(ApplicationLog)
class ApplicationLogAdmin(admin.ModelAdmin):
    list_display = ("id", "application", "job", "activity", "company", "changed_at")
    list_filter = ("job", "activity", "company")
    readonly_fields = ("application", "job", "activity", "changed_at")
