package com.healthdiary.repository;

import com.healthdiary.entity.MedicationHistory;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.time.LocalDate;
import java.util.List;
import java.util.Optional;

public interface MedicationHistoryRepository extends JpaRepository<MedicationHistory, Long> {

    Optional<MedicationHistory> findByReminderIdAndScheduledDate(Long reminderId, LocalDate scheduledDate);

    boolean existsByReminderIdAndScheduledDate(Long reminderId, LocalDate scheduledDate);

    List<MedicationHistory> findByUserIdAndScheduledDateOrderByScheduledTimeAsc(Long userId, LocalDate scheduledDate);

    List<MedicationHistory> findByUserIdAndScheduledDateBetweenOrderByScheduledDateDescScheduledTimeDesc(
            Long userId, LocalDate start, LocalDate end
    );

    long countByUserIdAndStatusAndScheduledDateBetween(
            Long userId, MedicationHistory.Status status, LocalDate start, LocalDate end
    );

    @Query("""
        SELECT h FROM MedicationHistory h
        JOIN FETCH h.medication m
        WHERE h.user.id = :userId
          AND (:status IS NULL OR h.status = :status)
          AND (:from IS NULL OR h.scheduledDate >= :from)
          AND (:to IS NULL OR h.scheduledDate <= :to)
          AND (:search IS NULL OR :search = ''
               OR LOWER(m.name) LIKE LOWER(CONCAT('%', :search, '%'))
               OR LOWER(h.notes) LIKE LOWER(CONCAT('%', :search, '%')))
        ORDER BY h.scheduledDate DESC, h.scheduledTime DESC
        """)
    Page<MedicationHistory> searchForUser(
            @Param("userId") Long userId,
            @Param("status") MedicationHistory.Status status,
            @Param("from") LocalDate from,
            @Param("to") LocalDate to,
            @Param("search") String search,
            Pageable pageable
    );
}
