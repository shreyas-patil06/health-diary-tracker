package com.healthdiary.service;

import com.healthdiary.dto.ReminderDtos;
import com.healthdiary.entity.Medication;
import com.healthdiary.entity.MedicationHistory;
import com.healthdiary.entity.MedicationReminder;
import com.healthdiary.entity.User;
import com.healthdiary.exception.BadRequestException;
import com.healthdiary.exception.ConflictException;
import com.healthdiary.exception.ResourceNotFoundException;
import com.healthdiary.repository.MedicationHistoryRepository;
import com.healthdiary.repository.MedicationReminderRepository;
import com.healthdiary.repository.MedicationRepository;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.Clock;
import java.time.LocalDate;
import java.time.LocalTime;
import java.util.List;
import java.util.Map;
import java.util.stream.Collectors;

@Service
public class ReminderService {

    private static final Logger log = LoggerFactory.getLogger(ReminderService.class);

    private final MedicationReminderRepository reminderRepository;
    private final MedicationRepository medicationRepository;
    private final MedicationHistoryRepository historyRepository;
    private final ActivityLogService activityLogService;
    private final Clock clock;

    public ReminderService(
            MedicationReminderRepository reminderRepository,
            MedicationRepository medicationRepository,
            MedicationHistoryRepository historyRepository,
            ActivityLogService activityLogService,
            Clock clock
    ) {
        this.reminderRepository = reminderRepository;
        this.medicationRepository = medicationRepository;
        this.historyRepository = historyRepository;
        this.activityLogService = activityLogService;
        this.clock = clock;
    }

    @Transactional(readOnly = true)
    public List<ReminderDtos.ReminderDto> list(User user) {
        return reminderRepository.findByUserIdOrderByReminderTimeAsc(user.getId())
                .stream()
                .map(ReminderDtos.ReminderDto::from)
                .toList();
    }

    @Transactional
    public ReminderDtos.ReminderDto create(User user, ReminderDtos.ReminderRequest req) {
        Medication med = medicationRepository.findByIdAndUserId(req.medicationId(), user.getId())
                .orElseThrow(() -> new ResourceNotFoundException("Medication not found."));

        if (reminderRepository.existsByMedicationIdAndReminderTime(med.getId(), req.reminderTime())) {
            throw new ConflictException("A reminder for this medication already exists at that time.");
        }

        MedicationReminder reminder = new MedicationReminder();
        reminder.setUser(user);
        reminder.setMedication(med);
        reminder.setReminderTime(req.reminderTime());
        reminder.setDaysLabel(orDefault(req.daysLabel(), "Daily"));
        reminder.setEnabled(req.enabled() == null || req.enabled());
        MedicationReminder saved = reminderRepository.save(reminder);

        activityLogService.record(user, "REMINDER_ADDED", "REMINDERS", "Added medication reminder schedule.");
        return ReminderDtos.ReminderDto.from(saved);
    }

    @Transactional
    public ReminderDtos.ReminderDto update(User user, Long id, ReminderDtos.ReminderRequest req) {
        MedicationReminder reminder = reminderRepository.findByIdAndUserId(id, user.getId())
                .orElseThrow(() -> new ResourceNotFoundException("Reminder not found."));

        Medication med = medicationRepository.findByIdAndUserId(req.medicationId(), user.getId())
                .orElseThrow(() -> new ResourceNotFoundException("Medication not found."));

        if (reminderRepository.existsByMedicationIdAndReminderTimeAndIdNot(med.getId(), req.reminderTime(), id)) {
            throw new ConflictException("A reminder for this medication already exists at that time.");
        }

        reminder.setMedication(med);
        reminder.setReminderTime(req.reminderTime());
        reminder.setDaysLabel(orDefault(req.daysLabel(), "Daily"));
        if (req.enabled() != null) {
            reminder.setEnabled(req.enabled());
        }
        MedicationReminder saved = reminderRepository.save(reminder);

        activityLogService.record(user, "REMINDER_UPDATED", "REMINDERS", "Updated medication reminder schedule.");
        return ReminderDtos.ReminderDto.from(saved);
    }

    @Transactional
    public void delete(User user, Long id) {
        MedicationReminder reminder = reminderRepository.findByIdAndUserId(id, user.getId())
                .orElseThrow(() -> new ResourceNotFoundException("Reminder not found."));
        reminderRepository.delete(reminder);
        activityLogService.record(user, "REMINDER_DELETED", "REMINDERS", "Deleted medication reminder.");
    }

    @Transactional(readOnly = true)
    public List<ReminderDtos.ScheduleItemDto> getTodaySchedule(User user) {
        LocalDate today = LocalDate.now(clock);
        LocalTime nowTime = LocalTime.now(clock);

        List<MedicationReminder> active = reminderRepository.findActiveForUser(user.getId())
                .stream()
                .filter(r -> isWithinMedicationDates(r.getMedication(), today))
                .toList();

        Map<Long, MedicationHistory.Status> loggedStatuses = historyRepository
                .findByUserIdAndScheduledDateOrderByScheduledTimeAsc(user.getId(), today)
                .stream()
                .filter(h -> h.getReminder() != null)
                .collect(Collectors.toMap(
                        h -> h.getReminder().getId(),
                        MedicationHistory::getStatus,
                        (a, b) -> b
                ));

        return active.stream().map(r -> {
            MedicationHistory.Status logged = loggedStatuses.get(r.getId());
            String status;
            if (logged != null) {
                status = logged.name();
            } else if (r.getReminderTime().isBefore(nowTime.minusHours(1))) {
                status = "MISSED";
            } else {
                status = "PENDING";
            }
            Medication m = r.getMedication();
            return new ReminderDtos.ScheduleItemDto(
                    r.getId(),
                    m.getId(),
                    m.getName(),
                    m.getDosage(),
                    m.getDosageUnit(),
                    m.getInstructions(),
                    today,
                    r.getReminderTime(),
                    r.getDaysLabel(),
                    status
            );
        }).toList();
    }

    @Transactional
    public ReminderDtos.MedicationHistoryDto logDose(
            User user,
            Long reminderId,
            MedicationHistory.Status status,
            ReminderDtos.LogDoseRequest req
    ) {
        if (status == null) {
            throw new BadRequestException("Dose status is required.");
        }
        MedicationReminder reminder = reminderRepository.findByIdAndUserId(reminderId, user.getId())
                .orElseThrow(() -> new ResourceNotFoundException("Reminder not found."));

        LocalDate date = (req != null && req.scheduledDate() != null) ? req.scheduledDate() : LocalDate.now(clock);
        String notes = (req != null && req.notes() != null) ? req.notes().trim() : "";

        MedicationHistory history = historyRepository.findByReminderIdAndScheduledDate(reminderId, date)
                .orElseGet(() -> {
                    MedicationHistory h = new MedicationHistory();
                    h.setUser(user);
                    h.setMedication(reminder.getMedication());
                    h.setReminder(reminder);
                    h.setScheduledDate(date);
                    h.setScheduledTime(reminder.getReminderTime());
                    return h;
                });

        history.setStatus(status);
        history.setNotes(notes);
        MedicationHistory saved = historyRepository.save(history);

        activityLogService.record(user, "DOSE_" + status.name(), "MEDICATIONS", "Logged scheduled dose status.");
        return ReminderDtos.MedicationHistoryDto.from(saved);
    }

    @Transactional(readOnly = true)
    public Page<ReminderDtos.MedicationHistoryDto> getHistory(
            User user,
            MedicationHistory.Status status,
            LocalDate from,
            LocalDate to,
            String search,
            Pageable pageable
    ) {
        return historyRepository.searchForUser(user.getId(), status, from, to, clean(search), pageable)
                .map(ReminderDtos.MedicationHistoryDto::from);
    }

    /**
     * Periodically records unlogged reminders that are more than 2 hours past due as MISSED.
     */
    @Scheduled(cron = "0 0 * * * *")
    @Transactional
    public void recordOverdueMissedDoses() {
        LocalDate today = LocalDate.now(clock);
        LocalTime cutoff = LocalTime.now(clock).minusHours(2);
        List<MedicationReminder> active = reminderRepository.findAllActiveWithMedicationAndUser();

        int recorded = 0;
        for (MedicationReminder r : active) {
            if (!isWithinMedicationDates(r.getMedication(), today)) continue;
            if (!r.getReminderTime().isBefore(cutoff)) continue;
            if (historyRepository.existsByReminderIdAndScheduledDate(r.getId(), today)) continue;

            MedicationHistory h = new MedicationHistory();
            h.setUser(r.getUser());
            h.setMedication(r.getMedication());
            h.setReminder(r);
            h.setScheduledDate(today);
            h.setScheduledTime(r.getReminderTime());
            h.setStatus(MedicationHistory.Status.MISSED);
            h.setNotes("Automatically marked missed after scheduled window.");
            historyRepository.save(h);
            recorded++;
        }
        if (recorded > 0) {
            log.info("Recorded {} overdue missed medication reminder(s).", recorded);
        }
    }

    private boolean isWithinMedicationDates(Medication med, LocalDate date) {
        if (med.getStartDate() != null && date.isBefore(med.getStartDate())) return false;
        return med.getEndDate() == null || !date.isAfter(med.getEndDate());
    }

    private String orDefault(String value, String fallback) {
        return (value == null || value.isBlank()) ? fallback : value.trim();
    }

    private String clean(String value) {
        return value == null ? "" : value.trim();
    }
}
