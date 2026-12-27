package com.healthdiary.repository;

import com.healthdiary.entity.MedicationReminder;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.time.LocalTime;
import java.util.List;
import java.util.Optional;

public interface MedicationReminderRepository extends JpaRepository<MedicationReminder, Long> {

    Optional<MedicationReminder> findByIdAndUserId(Long id, Long userId);

    List<MedicationReminder> findByUserIdOrderByReminderTimeAsc(Long userId);

    List<MedicationReminder> findByMedicationIdAndUserIdOrderByReminderTimeAsc(Long medicationId, Long userId);

    boolean existsByMedicationIdAndReminderTime(Long medicationId, LocalTime reminderTime);

    boolean existsByMedicationIdAndReminderTimeAndIdNot(Long medicationId, LocalTime reminderTime, Long id);

    @Query("""
        SELECT r FROM MedicationReminder r
        JOIN FETCH r.medication m
        WHERE r.user.id = :userId
          AND r.isEnabled = true
          AND m.isActive = true
        ORDER BY r.reminderTime ASC
        """)
    List<MedicationReminder> findActiveForUser(@Param("userId") Long userId);

    @Query("""
        SELECT r FROM MedicationReminder r
        JOIN FETCH r.medication m
        JOIN FETCH r.user u
        WHERE r.isEnabled = true
          AND m.isActive = true
          AND u.isActive = true
        """)
    List<MedicationReminder> findAllActiveWithMedicationAndUser();

    long countByUserIdAndIsEnabledTrue(Long userId);
}
