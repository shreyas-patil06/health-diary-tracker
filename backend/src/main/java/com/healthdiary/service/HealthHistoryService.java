package com.healthdiary.service;

import com.healthdiary.dto.ReminderDtos;
import com.healthdiary.dto.ReportDtos;
import com.healthdiary.dto.VitalDtos;
import com.healthdiary.entity.User;
import com.healthdiary.repository.MedicationHistoryRepository;
import com.healthdiary.repository.VitalSignRepository;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.LocalDate;
import java.time.LocalTime;
import java.util.List;

@Service
public class HealthHistoryService {

    private final VitalSignRepository vitalSignRepository;
    private final MedicationHistoryRepository medicationHistoryRepository;

    public HealthHistoryService(
            VitalSignRepository vitalSignRepository,
            MedicationHistoryRepository medicationHistoryRepository
    ) {
        this.vitalSignRepository = vitalSignRepository;
        this.medicationHistoryRepository = medicationHistoryRepository;
    }

    @Transactional(readOnly = true)
    public ReportDtos.HistoryDto getCombinedHistory(User user, LocalDate from, LocalDate to) {
        return new ReportDtos.HistoryDto(
                getVitalHistory(user, from, to),
                getMedicationHistory(user, from, to)
        );
    }

    @Transactional(readOnly = true)
    public List<VitalDtos.VitalDto> getVitalHistory(User user, LocalDate from, LocalDate to) {
        if (from != null && to != null) {
            return vitalSignRepository.findByUserIdAndMeasuredAtBetweenOrderByMeasuredAtAsc(
                            user.getId(), from.atStartOfDay(), to.atTime(LocalTime.MAX)
                    )
                    .stream()
                    .map(VitalDtos.VitalDto::from)
                    .toList();
        }
        return vitalSignRepository.findByUserIdOrderByMeasuredAtDesc(user.getId())
                .stream()
                .map(VitalDtos.VitalDto::from)
                .toList();
    }

    @Transactional(readOnly = true)
    public List<ReminderDtos.MedicationHistoryDto> getMedicationHistory(User user, LocalDate from, LocalDate to) {
        LocalDate start = from != null ? from : LocalDate.now().minusDays(90);
        LocalDate end = to != null ? to : LocalDate.now();
        return medicationHistoryRepository
                .findByUserIdAndScheduledDateBetweenOrderByScheduledDateDescScheduledTimeDesc(user.getId(), start, end)
                .stream()
                .map(ReminderDtos.MedicationHistoryDto::from)
                .toList();
    }
}
