from django.db import models

# Create your models here.

class BaseModel(models.Model):
    created_by = models.EmailField(null=True, blank=True)
    updated_by = models.EmailField(null=True, blank=True)
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)
    is_deleted = models.BooleanField(default=False)
    version = models.IntegerField(default=1)

    class Meta:
        abstract = True
