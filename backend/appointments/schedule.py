from collections import defaultdict
from datetime import datetime, time, timedelta, UTC
from zoneinfo import ZoneInfo

from django.utils import timezone

from .models import Appointment, AvailabilityException, CalendarSettings, WorkingHours

ZONE = ZoneInfo("Europe/Madrid")
DAY = timedelta(days=1)


def minutes(value):
    return timedelta(minutes=value)


def lock_calendar():
    return CalendarSettings.objects.select_for_update().get(pk=1)


def instant(day, clock=time.min):
    return datetime.combine(day, clock, ZONE).astimezone(UTC)


def merge(windows):
    result = []
    for start, end in sorted(windows):
        if result and start <= result[-1][1]:
            result[-1] = (result[-1][0], max(result[-1][1], end))
        else:
            result.append((start, end))
    return result


def working(first, last):
    week = defaultdict(list)
    for row in WorkingHours.objects.filter(is_deleted=False):
        week[row.weekday].append(row)
    exceptions = list(AvailabilityException.objects.filter(
        is_deleted=False, start_date__lte=last, end_date__gte=first))
    day = first
    while day <= last:
        opened = [(instant(day, r.start_time), instant(day, r.end_time)) for r in week[day.weekday()]]
        blocked = []
        for row in exceptions:
            if row.start_date <= day <= row.end_date:
                interval = (instant(day, row.start_time or time.min),
                            instant(day, row.end_time) if row.end_time else instant(day+DAY))
                (blocked if row.kind == "BLOCK" else opened).append(interval)
        windows = merge(opened)
        for left, right in blocked:
            windows = [(a, b) for start, end in windows for a, b in
                       [(start, min(left, end)), (max(right, start), end)] if a < b]
        yield day, windows
        day += DAY


def occupied(exclude=None):
    rows = Appointment.objects.filter(is_deleted=False, participant__is_deleted=False,
        participant__reservation__is_deleted=False).exclude(status="CANCELLED")
    if exclude:
        rows = rows.exclude(participant__reservation_id=exclude)
    groups = defaultdict(list)
    for key, start, duration, before, after in rows.values_list(
            "participant__reservation_id", "appointment_date", "estimated_duration",
            "participant__reservation__travel_before", "participant__reservation__travel_after"):
        groups[key, before, after].append((start, start + minutes(duration or 15)))
    return merge((left-minutes(before), right+minutes(after))
                 for (_, before, after), slots in groups.items() for left, right in merge(slots))


def free_slots(first, last, duration, outside, settings, owner=False):
    busy = occupied()
    threshold = timezone.now() + timedelta(hours=settings.minimum_notice)
    before = minutes(settings.travel_before if outside else 0)
    after = minutes(duration + (settings.travel_after if outside else 0))
    result = {}
    for day, windows in working(first, last):
        available = []
        conflicts = [(a, b) for a, b in busy if a < instant(day+DAY) and b > instant(day)]
        for left, right in windows:
            start = left
            while start + after <= right:
                if (owner or start >= threshold) and start-before >= left and not any(
                        a < start+after and b > start-before for a, b in conflicts):
                    available.append(start.astimezone(ZONE).isoformat())
                start += minutes(settings.slot_interval)
        result[day.isoformat()] = available
    return result


def schedule_warning(booking, changed):
    if not changed:
        return None
    slots = Appointment.objects.filter(participant__reservation=booking, is_deleted=False,
        participant__is_deleted=False).exclude(status="CANCELLED")
    current = {s.pk for s in changed}
    windows = [(s.pk, s.appointment_date, s.appointment_date+minutes(s.estimated_duration or 15)) for s in slots]
    conflict = "Hay citas que coinciden en horario. ¿Guardar de todas formas?"
    if any(i in current and i != j and a < y and b > x
           for i, a, b in windows for j, x, y in windows):
        return conflict
    others = occupied(booking.pk)
    configured = WorkingHours.objects.filter(is_deleted=False).exists() or AvailabilityException.objects.filter(is_deleted=False).exists()
    warning = None
    for start, end in merge((a, b) for _, a, b in windows):
        if not any(i in current and start <= a < end for i, a, _ in windows):
            continue
        left, right = start-minutes(booking.travel_before), end+minutes(booking.travel_after)
        if any(a < right and b > left for a, b in others):
            return conflict
        if configured:
            day = start.astimezone(ZONE).date()
            if not any(a <= left and b >= right for a, b in next(working(day, day))[1]):
                warning = "Fuera del horario disponible o en un bloqueo. ¿Guardar de todas formas?"
    return warning
